// ───────────────────────── renderer: events → PCM, one video frame at a time (like a real sound driver)
const _now = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
const AYQ = g => { if (g <= .004) return 0; const n = Math.round(15 + 2 * Math.log2(g)); return n <= 0 ? 0 : Math.pow(2, (Math.min(15, n) - 15) / 2); };
const blep = (t, dt) => t < dt ? (t /= dt, t + t - t * t - 1) : t > 1 - dt ? (t = (t - 1) / dt, t * t + t + t + 1) : 0;

function* renderGen(song, budget) {
  budget = budget || 10;
  const fps = song.fps, TF = song.totalFrames, V = song.voices, post = song.post;
  const N = Math.round(TF * SR / fps);
  const L = new Float32Array(N), R = new Float32Array(N);
  const maxN = Math.ceil(SR / fps) + 4;
  const tmp = new Float32Array(maxN), bus = post.filt ? new Float32Array(maxN) : null;
  const act = V.map(() => new Uint8Array(TF));
  const lane = ev => ev && ev.length ? { ev, i: 0, cur: null } : null;
  const st = V.map((v, i) => {
    const pan = v.pan || 0, a = (pan + 1) * Math.PI / 4;
    return { ph: (i * .37) % 1, mph: 0, m2ph: 0, z: 0, lf: (0x2a51 + i * 977) | 1, nacc: 0, nval: 0, pos: 0, g: 0, last: null, l0: lane(v.ev), l1: lane(v.st), pl: Math.cos(a), pr: Math.sin(a) };
  });
  let flo = 0, fbd = 0;   // SID filter state
  let tick = _now();

  for (let fr = 0; fr < TF; fr++) {
    const s0 = Math.round(fr * SR / fps), n = Math.round((fr + 1) * SR / fps) - s0;
    if (bus) bus.fill(0, 0, n);
    for (let vi = 0; vi < V.length; vi++) {
      const s = st[vi];
      let ln = s.l0;
      if (ln) while (ln.i < ln.ev.length && ln.ev[ln.i].f <= fr) ln.cur = ln.ev[ln.i++];
      const l1 = s.l1;
      if (l1) { while (l1.i < l1.ev.length && l1.ev[l1.i].f <= fr) l1.cur = l1.ev[l1.i++]; if (l1.cur && fr < l1.cur.f + l1.cur.n) ln = l1; }
      const e = ln && ln.cur;
      let g = 0, I = null, freq = 440, t = 0, age = 0, p = 60;
      if (e) {
        I = e.i; age = fr - e.f; t = age / fps;
        const a = I.a || 0, d = I.d || 0, sus = I.s == null ? 1 : I.s;
        const held = tt => tt < a ? tt / a : d > 0 ? sus + (1 - sus) * Math.exp(-5 * (tt - a) / d) : sus;
        let lvl;
        if (age < e.n) lvl = held(t);
        else { const r = I.r == null ? .02 : I.r; lvl = r > 0 ? held(e.n / fps) * Math.exp(-5 * (age - e.n) / fps / r) : 0; if (lvl < .004) lvl = 0; }
        if (I.trem) lvl *= 1 - I.trem[1] * (.5 + .5 * Math.sin(TAU * I.trem[0] * t));
        let gq = lvl * e.v;
        if (I.q) gq = Math.round(gq * I.q) / I.q;
        else if (I.ql) { let b = 0; for (const x of I.ql) if (Math.abs(x - gq) < Math.abs(b - gq)) b = x; gq = b; }
        else if (I.qlog) gq = AYQ(gq);
        g = gq * I.g;
        act[vi][fr] = Math.min(255, gq * 255) | 0;
        p = e.p;
        if (e.arp) p += e.arp[Math.floor(age / (I.arpSp || 1)) % e.arp.length];
        if (I.pt) p += I.pt[age < I.pt.length ? age : I.pt.length - 1];
        if (I.pl) p += I.pl[Math.floor(age / (I.plSp || 1)) % I.pl.length];
        if (I.vib && I.vib[1] && t > I.vib[2]) p += I.vib[1] * Math.sin(TAU * I.vib[0] * (t - I.vib[2])) * Math.min(1, (t - I.vib[2]) * 4);
        freq = mtof(p);
      }
      if (g < 1e-4 && s.g < 1e-4) { s.g = 0; continue; }
      if (!I) { s.g = 0; continue; }
      const kn = I.ks ? I.ks[age < I.ks.length ? age : I.ks.length - 1] : I.k;
      const inc = Math.min(.49, freq / SR);
      switch (kn) {
        case 'pulse': {
          let du = I.duty == null ? .5 : I.duty;
          if (I.dl) du = I.dl[Math.floor(age / (I.dlSp || 1)) % I.dl.length];
          if (I.ds && age < I.ds.length) du = I.ds[age];
          if (I.pwm) { const x = (I.pwm[0] * fr / fps + vi * .31) % 1; du = I.pwm[2] + I.pwm[1] * (x < .5 ? 4 * x - 1 : 3 - 4 * x); }
          let ph = s.ph; const dc = 2 * du - 1;
          for (let i = 0; i < n; i++) {
            let d2 = ph - du; if (d2 < 0) d2 += 1;
            tmp[i] = (ph < du ? 1 : -1) + blep(ph, inc) - blep(d2, inc) - dc;
            ph += inc; if (ph >= 1) ph -= 1;
          }
          s.ph = ph; break;
        }
        case 'saw': { let ph = s.ph; for (let i = 0; i < n; i++) { tmp[i] = 2 * ph - 1 - blep(ph, inc); ph += inc; if (ph >= 1) ph -= 1; } s.ph = ph; break; }
        case 'ssaw': { let ph = s.ph; for (let i = 0; i < n; i++) { tmp[i] = ((ph * 16) | 0) / 7.5 - 1; ph += inc; if (ph >= 1) ph -= 1; } s.ph = ph; break; }
        case 'tri': { let ph = s.ph; for (let i = 0; i < n; i++) { tmp[i] = 4 * Math.abs(ph - .5) - 1; ph += inc; if (ph >= 1) ph -= 1; } s.ph = ph; break; }
        case 'ntri': { let ph = s.ph; for (let i = 0; i < n; i++) { const x = (ph * 32) | 0; tmp[i] = (x < 16 ? 15 - x : x - 16) / 7.5 - 1; ph += inc; if (ph >= 1) ph -= 1; } s.ph = ph; break; }
        case 'wt': { let ph = s.ph; const tb = I.tbl, tl = tb.length; for (let i = 0; i < n; i++) { tmp[i] = tb[(ph * tl) | 0]; ph += inc; if (ph >= 1) ph -= 1; } s.ph = ph; break; }
        case 'noise': {
          const rate = mtof(I.np != null ? I.np : p) / SR, tap = I.short ? 6 : 1, multi = I.multi;
          let acc = s.nacc, lf = s.lf, cur = s.nval;
          for (let i = 0; i < n; i++) {
            acc += rate;
            if (acc >= 1) {
              let k = acc | 0; acc -= k; if (k > 12) k = 12;
              let sum = 0;
              for (let j = 0; j < k; j++) { const bit = (lf ^ (lf >> tap)) & 1; lf = (lf >> 1) | (bit << 14); sum += multi ? (lf & 255) / 127.5 - 1 : (lf & 1 ? 1 : -1); }
              cur = sum / k;
            }
            tmp[i] = cur;
          }
          s.nacc = acc; s.lf = lf; s.nval = cur; break;
        }
        case 'smp': {
          const sm = I.smp, d = sm.d, end = d.length, ll = sm.ll, lin = sm.lin, rate = freq / sm.bf * sm.sr / SR;
          if (s.last !== e) { s.pos = 0; s.last = e; }
          let pos = s.pos;
          for (let i = 0; i < n; i++) {
            if (pos >= end) { if (ll > 0) { while (pos >= end) pos -= ll; } else { tmp[i] = 0; continue; } }
            const ip = pos | 0;
            if (lin) { const x = d[ip], y = ip + 1 < end ? d[ip + 1] : ll > 0 ? d[ip + 1 - ll] : 0; tmp[i] = x + (y - x) * (pos - ip); } else tmp[i] = d[ip];
            pos += rate;
          }
          s.pos = pos; break;
        }
        case 'fm': {
          const f = I.fm, dec = Math.exp(-5 * t / f.id), idx = f.i * (f.is + (1 - f.is) * dec), i2 = f.i2 ? f.i2 * dec : 0, fb = (f.fb || 0) * 1.6;
          let cp = s.ph, mp = s.mph, m2 = s.m2ph, z = s.z; const mi = inc * f.r, m2i = inc * (f.r2 || 0);
          for (let i = 0; i < n; i++) {
            const mo = Math.sin(TAU * mp + fb * z); z = (z + mo) * .5;
            let ph = TAU * cp + idx * mo; if (i2) ph += i2 * Math.sin(TAU * m2);
            tmp[i] = Math.sin(ph);
            cp += inc; if (cp >= 1) cp -= 1; mp += mi; if (mp >= 1) mp -= Math.floor(mp); m2 += m2i; if (m2 >= 1) m2 -= Math.floor(m2);
          }
          s.ph = cp; s.mph = mp; s.m2ph = m2; s.z = z; break;
        }
      }
      // mix with a ~1 ms gain ramp so volume steps don't click
      const g0 = s.g, rn = Math.min(n, 44), dg = (g - g0) / rn;
      if (V[vi].bus) {
        for (let i = 0; i < rn; i++) bus[i] += tmp[i] * (g0 + dg * i);
        for (let i = rn; i < n; i++) bus[i] += tmp[i] * g;
      } else {
        const pl = s.pl, pr = s.pr;
        for (let i = 0; i < rn; i++) { const x = tmp[i] * (g0 + dg * i); L[s0 + i] += x * pl; R[s0 + i] += x * pr; }
        for (let i = rn; i < n; i++) { const x = tmp[i] * g; L[s0 + i] += x * pl; R[s0 + i] += x * pr; }
      }
      s.g = g;
    }
    if (bus) {   // SID: resonant low-pass with a slow sweep
      const F0 = post.filt, fc = F0.base * Math.pow(2, F0.oct * Math.sin(TAU * fr / (F0.bars * 16 * song.speed)));
      const f = 2 * Math.sin(Math.PI * Math.min(6500, fc) / SR), q = 1 - F0.q;
      for (let i = 0; i < n; i++) { flo += f * fbd; const hi = bus[i] - flo - q * fbd; fbd += f * hi; const y = flo * .7071; L[s0 + i] += y; R[s0 + i] += y; }
    }
    if ((fr & 31) === 0 && _now() - tick > budget) { yield fr / TF * .9; tick = _now(); }
  }

  // ── output stage of the machine
  const one = (buf, fc, high) => {
    const k = 1 - Math.exp(-TAU * fc / SR); let y = 0;
    if (high) for (let i = 0; i < N; i++) { y += k * (buf[i] - y); buf[i] -= y; }
    else for (let i = 0; i < N; i++) { y += k * (buf[i] - y); buf[i] = y; }
  };
  for (const b of [L, R]) { one(b, post.hp || 30, true); if (post.lp) one(b, post.lp); if (post.lp2) one(b, post.lp2); }
  yield .93;
  if (post.drive) for (const b of [L, R]) for (let i = 0; i < N; i++) b[i] = Math.tanh(b[i] * post.drive);
  if (post.echo) {
    const E = post.echo, D = Math.max(64, Math.round(E.sec * SR)), bl = new Float32Array(D), br = new Float32Array(D), k = 1 - E.damp;
    let pp = 0, fl = 0, frr = 0;
    for (let i = 0; i < N; i++) {
      const el = bl[pp], er = br[pp];
      fl += k * (el - fl); frr += k * (er - frr);
      bl[pp] = L[i] + frr * E.fb; br[pp] = R[i] + fl * E.fb;
      L[i] += el * E.mix; R[i] += er * E.mix;
      if (++pp >= D) pp = 0;
    }
  }
  if (post.xfeed) { const x = post.xfeed, c = 1 / (1 + x); for (let i = 0; i < N; i++) { const l = L[i], r = R[i]; L[i] = (l + x * r) * c; R[i] = (r + x * l) * c; } }
  yield .96;
  let sq = 0, pk = 0, cnt = 0;
  for (let i = 0; i < N; i += 2) { const l = L[i], r = R[i], m = Math.max(Math.abs(l), Math.abs(r)); if (m > pk) pk = m; if (m > .002) { sq += l * l + r * r; cnt += 2; } }
  const rms = Math.sqrt(sq / Math.max(1, cnt));
  let gain = rms > 0 ? .17 / rms : 1;
  if (pk * gain > 1.5) gain = 1.5 / pk;
  const fadeN = Math.min(N, Math.round(.05 * SR));
  for (const b of [L, R]) {
    for (let i = 0; i < N; i++) { let y = b[i] * gain; const a = y < 0 ? -y : y; if (a > .7) y = (y < 0 ? -1 : 1) * (.7 + .3 * Math.tanh((a - .7) / .3)); b[i] = y; }
    for (let i = 0; i < fadeN; i++) b[N - 1 - i] *= i / fadeN;
    if (song.fade) {   // fade-out ending
      const end = Math.min(N, Math.round(song.musicFrames * SR / fps)), n0 = Math.max(0, end - Math.round(song.fade * SR));
      for (let i = n0; i < N; i++) { const x = i >= end ? 0 : 1 - (i - n0) / (end - n0); b[i] *= x * x; }
    }
  }
  yield 1;
  return { L, R, act, sr: SR, rms: rms * gain, peak: Math.min(1, pk * gain), gain };
}
function renderSync(song) { const g = renderGen(song, 1e9); let r; do { r = g.next(); } while (!r.done); return r.value; }

function wav(L, R, sr) {
  const n = L.length, buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
  const o = new Int16Array(buf, 44);
  for (let i = 0; i < n; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
  return buf;
}

const Engine = { SR, CHIPS, MOODS, NOTE, compose, renderGen, renderSync, wav, Rng, hashStr, mtof };
if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
