  // ───────────────────────── second wave of scenes (spliced into the Viewer closure at build time)
  const sym = a => a.map(h => h + h.split('').reverse().join(''));
  const POLYF = (p, f) => {
    let y0 = 1e9, y1 = -1e9; for (const v of p) { if (v[1] < y0) y0 = v[1]; if (v[1] > y1) y1 = v[1]; }
    y0 = Math.max(0, Math.ceil(y0)); y1 = Math.min(H - 1, y1);
    for (let y = y0; y <= y1; y++) {
      let a = 1e9, b = -1e9;
      for (let i = 0; i < p.length; i++) { const s = p[i], t = p[(i + 1) % p.length]; if ((s[1] <= y && t[1] > y) || (t[1] <= y && s[1] > y)) { const x = s[0] + (y - s[1]) / (t[1] - s[1]) * (t[0] - s[0]); if (x < a) a = x; if (x > b) b = x; } }
      const xa = Math.max(0, Math.round(a)), xb = Math.min(W - 1, Math.round(b));
      for (let x = xa; x <= xb; x++) { const c = f(x, y); if (c != null) fb[y * W + x] = c; }
    }
  };
  const unpack = c => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255];
  const smooth = u => (u = u < 0 ? 0 : u > 1 ? 1 : u, u * u * (3 - 2 * u));
  const wrap = (s, n) => { const out = []; let line = ''; for (const w of s.split(' ')) { if ((line + ' ' + w).trim().length > n) { out.push(line.trim()); line = w; } else line += ' ' + w; } out.push(line.trim()); return out; };
  const shadowTX = (x, y, s, c, sh) => { TX(x + 1, y + 1, s, sh); TX(x, y, s, c); };

  // ── C64: a PETSCII tunnel, built from 8x8 character cells
  const PET = [[0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 24, 24, 0, 0, 0], [0, 60, 66, 66, 66, 66, 60, 0], [170, 85, 170, 85, 170, 85, 170, 85], [0, 60, 126, 126, 126, 126, 60, 0], [255, 255, 255, 255, 255, 255, 255, 255], [136, 68, 34, 17, 136, 68, 34, 17]];
  const CHR = (c, r, pat, col) => { const x0 = c * 8, y0 = r * 8; for (let y = 0; y < 8; y++) { const b = pat[y]; if (!b) continue; const o = (y0 + y) * W + x0; for (let x = 0; x < 8; x++) if (b & (128 >> x)) fb[o + x] = col; } };
  function c64Petscii(e) {
    const C = C64, RA = [[6, 4, 14, 3], [9, 2, 10, 7], [11, 12, 15, 13], [6, 11, 5, 13]];
    fb.fill(C[0]);
    const cxp = 20 + sin(e.t * .6) * 7, cyp = 11 + cos(e.t * .8) * 4, spd = e.bpm / 22;
    for (let r = 0; r < 22; r++) for (let c = 0; c < 40; c++) {
      const dx = c + .5 - cxp, dy = r + .5 - cyp, len = Math.hypot(dx, dy);
      if (len < 3) continue;
      const depth = 70 / len, v = depth + e.t * spd * 1.6, u = Math.atan2(dy, dx) / PI * 4 + e.t * .4 + depth * .04;
      const ring = fl(v / 2.5), on = (ring + fl(u)) & 1, sh = Math.min(3, fl(Math.min(1, (len - 3) / 13) * 4 + e.kick * .8)), ra = RA[(ring >> 1) & 3];
      if (on) CHR(c, r, PET[[1, 2, 6, 4][sh]], C[ra[sh]]);
      else if (sh >= 2) CHR(c, r, PET[1], C[ra[sh - 2]]);
    }
    R(0, 176, 320, 1, C[14]);
    TX(8, 179, e.name.toUpperCase().slice(0, 38), C[1], 1, 8);
    TX(8, 189, (e.mood + ' / ' + e.bpm + ' BPM').toUpperCase(), C[15], 1, 8);
    return C[e.kick > .6 ? 14 : 6];
  }

  // ── C64: a SID player, the screen people stared at while these tunes played
  function c64Sid(e) {
    const C = C64, T = (x, y, s, c) => TX(x, y, s, c, 1, 8), VC = [13, 14, 10], PCW = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6], BLK = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
    fb.fill(C[0]);
    R(0, 0, 320, 45, C[11]); R(0, 45, 320, 1, C[12]);
    T(8, 2, 'ARPEGGEDDON SID PLAYER', C[1]); T(272, 2, 'V1.0', C[15]);
    T(8, 12, 'NAME', C[15]); T(80, 12, e.name.toUpperCase().slice(0, 29), C[7]);
    T(8, 22, 'TEMPO', C[15]); T(80, 22, (e.bpm + ' BPM  ' + e.mood).toUpperCase(), C[7]);
    T(8, 32, 'TIME', C[15]); T(80, 32, pad(e.t / 60, 2) + ':' + pad(e.t % 60, 2) + ' / ' + pad(e.dur / 60, 2) + ':' + pad(e.dur % 60, 2), C[7]);
    for (let v = 0; v < 3; v++) {
      const y0 = 50 + v * 44, n = e.notes[v], col = C[VC[v]], lv = e.act[v] || 0;
      T(8, y0, 'VOICE ' + (v + 1), C[15]);
      T(80, y0, n ? n.txt.slice(0, 6) : '---', n && n.age < 2 ? C[1] : col);
      for (let k = 0; k < 12; k++) R(152 + k * 13, y0 + 3, 11, 6, k < Math.round(lv * 12) ? C[k < 8 ? 5 : k < 11 ? 7 : 2] : C[11]);
      const kx = 13, ky = y0 + 13, p = n && n.p > 0 ? n.p : -1, oct = fl(p / 12) - 2, pc = ((p % 12) + 12) % 12, hit = p >= 24 && p < 108;
      for (let k = 0; k < 49; k++) R(kx + k * 6, ky, 5, 10, C[1]);
      if (hit && !BLK[pc]) R(kx + (oct * 7 + PCW[pc]) * 6, ky, 5, 10, col);
      for (let o = 0; o < 7; o++) for (const b of [0, 1, 3, 4, 5]) R(kx + (o * 7 + b) * 6 + 4, ky, 3, 6, C[0]);
      if (hit && BLK[pc]) R(kx + (oct * 7 + PCW[pc]) * 6 + 4, ky, 3, 6, col);
      // a sketch of the waveform: pulse, saw, triangle, noise for drums
      const per = p > 0 ? Math.max(5, Math.min(70, 70 * Math.pow(2, (48 - p) / 12))) : 6, amp = 6 * lv, base = y0 + 33;
      let py = base;
      for (let x = 0; x < 294; x += 2) {
        const f = ((x + e.wall * 40) / per) % 1, w = !n || n.p < 0 ? hsh(x, fl(e.wall * 30)) * 2 - 1 : v === 0 ? (f < .4 ? 1 : -1) : v === 1 ? 2 * f - 1 : 4 * Math.abs(f - .5) - 1;
        const y = Math.round(base - w * amp);
        LN(kx + x - 2, py, kx + x, y, col); py = y;
      }
    }
    const s = scroller(e), off = (e.t * 60) % (s.length * 8), cols = [2, 8, 7, 13, 3, 14, 4, 10];
    for (let k = 0; k < 41; k++) { const i = (fl(off / 8) + k) % s.length; T(k * 8 - (off % 8), 186, s[i], C[cols[(i + fl(e.wall * 10)) % 8]]); }
    return C[e.kick > .6 ? 12 : 11];
  }

  // ── ZX Spectrum: a Filmation-style isometric room, one ink colour per room
  function zxIso(e) {
    const room = (e.bar >> 3) + (e.seed & 7), ink = [13, 14, 12, 11, 15, 10][room % 6], OX = 128, OY = 50;
    const P = (i, j, z) => [OX + (i - j) * 10, OY + (i + j) * 5 - z * 10];
    fb.fill(0);
    const L = (a, b) => LN(a[0], a[1], b[0], b[1], ink);
    for (let k = 0; k <= 8; k++) { L(P(k, 0, 0), P(k, 8, 0)); L(P(0, k, 0), P(8, k, 0)); }
    for (let c = 0; c < 8; c++) for (const half of [0, 1]) {   // brick courses on the two back walls
      const z0 = c * .5 + half * .25, z1 = z0;
      if (half) continue;
      L(P(0, 0, z0 + .5), P(8, 0, z1 + .5)); L(P(0, 0, z0 + .5), P(0, 8, z1 + .5));
      for (let n = (c & 1) * .5; n < 8; n += 1) { L(P(n, 0, z0), P(n, 0, z0 + .5)); L(P(0, n, z0), P(0, n, z0 + .5)); }
    }
    L(P(8, 0, 0), P(8, 0, 4)); L(P(0, 8, 0), P(0, 8, 4));
    const door = [P(3.2, 0, 0), P(3.2, 0, 2.2), P(4, 0, 2.8), P(4.8, 0, 2.2), P(4.8, 0, 0)];
    POLY(door, 0); for (let i = 0; i < door.length - 1; i++) L(door[i], door[i + 1]);
    // blocks, never on the ring of tiles the ball walks
    const items = [], nb = 4 + fl(hsh(room, 1) * 4);
    for (let b = 0; b < nb; b++) { const i = 2 + fl(hsh(room * 13 + b, 2) * 4), j = 2 + fl(hsh(room * 13 + b, 3) * 4), hgt = hsh(room * 13 + b, 4) < .3 ? 2 : 1; for (let z = 0; z < hgt; z++) items.push({ i, j, z, d: i + j + z * .01 }); }
    const path = []; for (let k = 1; k < 7; k++) path.push([k, 1]); for (let k = 2; k < 7; k++) path.push([6, k]); for (let k = 5; k > 0; k--) path.push([k, 6]); for (let k = 5; k > 1; k--) path.push([1, k]);
    const k0 = fl(e.beat) % path.length, fr = e.beat % 1, a = path[k0], b2 = path[(k0 + 1) % path.length], bi = a[0] + (b2[0] - a[0]) * fr, bj = a[1] + (b2[1] - a[1]) * fr;
    items.push({ ball: true, i: bi, j: bj, z: Math.sin(PI * fr) * .7, d: bi + bj + .9 });
    items.sort((p, q) => p.d - q.d);
    const seen = new Set();
    for (const it of items) {
      if (it.ball) {
        const s = P(it.i + .5, it.j + .5, 0), c = P(it.i + .5, it.j + .5, it.z + .5);
        for (let y = -2; y <= 2; y++) for (let x = -7; x <= 7; x++) if ((x + y) & 1 && x * x / 49 + y * y / 4 <= 1) PX(s[0] + x, s[1] + y, ink);
        for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (x * x + y * y <= 25) PX(c[0] + x, c[1] + y - 2, x + y > 2 && ((x + y) & 1) ? 0 : ink);
        continue;
      }
      const key = it.i + ',' + it.j + ',' + it.z; if (seen.has(key)) continue; seen.add(key);
      const { i, j, z } = it;
      const top = [P(i, j, z + 1), P(i + 1, j, z + 1), P(i + 1, j + 1, z + 1), P(i, j + 1, z + 1)], lf = [P(i, j + 1, z + 1), P(i + 1, j + 1, z + 1), P(i + 1, j + 1, z), P(i, j + 1, z)], rt = [P(i + 1, j, z + 1), P(i + 1, j + 1, z + 1), P(i + 1, j + 1, z), P(i + 1, j, z)];
      POLY(top, 0); POLYF(lf, (x, y) => ((x + y) & 1) ? ink : 0); POLYF(rt, (x, y) => (x & 1) && (y & 1) ? ink : 0);
      for (const f of [top, lf, rt]) for (let n = 0; n < 4; n++) L(f[n], f[(n + 1) % 4]);
    }
    R(0, 150, 256, 1, 7);
    TX(0, 153, e.name.toUpperCase().slice(0, 26), 15, 1, 8); TX(0, 164, ('ROOM ' + (room % 64 + 1) + '  ' + e.mood).toUpperCase().slice(0, 26), ink, 1, 8);
    const day = (e.bar >> 2) & 1;
    if (day) { DISC(232, 168, 6, 14); for (let k = 0; k < 8; k++) PX(232 + cos(k * PI / 4) * 10, 168 + sin(k * PI / 4) * 10, 14); }
    else { DISC(232, 168, 7, 15); DISC(236, 165, 6, 0); }
    clash(); overlay(e, ZX[15], ZX[0], 100); return ZX[0];
  }

  // ── ZX Spectrum: an attribute tunnel, 32x24 cells of solid colour rushing outward
  function zxTunnel(e) {
    const cxp = 16 + sin(e.t * .7) * 5, cyp = 12 + cos(e.t * .5) * 3, spd = e.bpm / 30;
    for (let r = 0; r < 24; r++) for (let c = 0; c < 32; c++) {
      const dx = c + .5 - cxp, dy = (r + .5 - cyp) * 1.15, d = Math.max(Math.abs(dx), Math.abs(dy)) + .4;
      const v = 24 / d + e.t * spd, k = fl(v), br = (fl(v / 7) & 1) ? 8 : 0, pap = d < 2 ? 0 : br + 1 + (k % 7), ink = 9 + ((k + 3) % 7), edge = (v % 1) < .3;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) fb[(r * 8 + y) * W + c * 8 + x] = edge && ((x + y) & 1) ? ink : pap;
    }
    R(64, 80, 128, 32, 0);
    TXC(83, 'ARPEGGEDDON', 15, 1, 8); TXC(98, e.name.toUpperCase().replace(/\.\w+$/, '').slice(0, 16), 14, 1, 8);
    clash();
    if (e.idle && (e.wall * 2 | 0) % 2 === 0) { R(64, 120, 128, 16, ZX[0]); TXC(122, 'PRESS GENERATE', ZX[15], 1, 8); }
    return e.kick > .3 ? (y => ZX[(fl(y / 6 + e.wall * 20) & 1) ? 2 : 13]) : ZX[0];
  }

  // ── NES: a pseudo-3D road, drawn a scanline at a time
  const CAR = sym(['..........KKKKKK', '.........KCCCCCC', '........KCCCCCCC', '....KKKKKKKKKKKK', '...KRRRRRRRRRRRR', '..KRRRRRRRRRRRRR', '.KRLLRRRRRRRRRRR', '.KRLLRRRRRRWWWWW', '.KRRRRRRRRRKKKKK', '.KKKKKKKKKKKKKKK', '.KKKK...........', '.KKKK...........']);
  function nesRoad(e) {
    const RD = [
      { sky: N.sky, sky2: N.sky2, mt: N.g3, mt2: N.g1, g1: N.g1, g2: N.g3, rum: N.red, sun: N.yel, line: N.w, tree: N.g3, trunk: N.dk },
      { sky: N.dusk, sky2: N.red, mt: N.pur, mt2: N.pnk, g1: N.dk, g2: N.bd, rum: N.yel, sun: N.yel, line: N.w, tree: N.k, trunk: N.k },
      { sky: N.k, sky2: N.nav, mt: N.nav, mt2: N.blu, g1: N.nav, g2: N.k, rum: N.cy, sun: N.lg, line: N.cy, tree: N.blu, trunk: N.k, stars: 1 },
    ][(e.seed >> 1) % 3];
    const hz = 104, dist = e.t * e.bpm * 1.6, curve = sin(e.t * .23) * 1.1 + sin(e.t * .071) * .6, rows = H - hz;
    R(0, 0, W, hz, RD.sky); R(0, hz - 30, W, 30, RD.sky2);
    if (RD.stars) for (let i = 0; i < 30; i++) PX(hsh(i, 1) * W, 24 + hsh(i, 2) * 50, (e.wall * 2 + i | 0) % 5 ? N.w : N.gr);
    DISC(196 - curve * 40, 52, 13, RD.sun);
    for (let x = 0; x < W; x++) { const mx = x + curve * 90 + e.t * 3, h = 14 + 12 * Math.abs(sin(mx * .031)) + 6 * sin(mx * .09 + 1); R(x, hz - h, 1, h, RD.mt); PX(x, hz - h, RD.mt2); }
    const cxAt = d => 128 + curve * Math.pow(1 - d / rows, 2) * 110 - curve * 18;
    for (let y = hz; y < H; y++) {
      const d = y - hz + 1, z = 2400 / d, w = d * 1.35, cx0 = cxAt(d), band = fl((z + dist) / 60) & 1, o = y * W;
      for (let x = 0; x < W; x++) {
        const dx = Math.abs(x - cx0);
        fb[o + x] = dx < w ? (dx < w * .035 && band ? RD.line : N.gr) : dx < w * 1.12 ? (band ? RD.rum : N.w) : (band ? RD.g1 : RD.g2);
      }
    }
    for (let k = fl(dist / 300) + 9; k > fl(dist / 300); k--) {   // roadside trees, far to near
      const rel = k * 300 - dist; if (rel < 30) continue;
      const d = 2400 / rel, y = hz + d; if (y > H + 30) continue;
      const s = d / rows, side = k & 1 ? 1 : -1, x = cxAt(d) + side * d * 1.35 * 1.5, tw = Math.max(1, 6 * s), th = Math.max(2, 60 * s);
      R(x - tw / 2, y - th * .35, tw, th * .35, RD.trunk); POLY([[x, y - th], [x - th * .35, y - th * .3], [x + th * .35, y - th * .3]], RD.tree);
    }
    const lamp = e.kick > .5 ? N.yel : N.tan;
    SPR(CAR, 112 - curve * 14, 214 - (e.kick > .5 ? 1 : 0), { K: N.k, C: N.cy, R: N.red, L: lamp, W: N.w });
    R(0, 0, W, 18, N.k);
    TX(6, 3, 'SPEED ' + pad(e.bpm * 1.7, 3), N.w); TX(104, 3, 'STAGE ' + (e.si + 1), N.w); TX(186, 3, 'TIME ' + pad(Math.max(0, e.dur - e.t), 3), N.w);
    overlay(e, N.w, N.k, 140); return N.k;
  }

  // ── Game Boy: falling blocks. A small AI plays; each piece drops a row per eighth or sixteenth note.
  const TET = [[[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]], [[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 0], [1, 0], [2, 0], [0, 1]]].map(b => {
    const rots = []; let c = b;
    for (let k = 0; k < 4; k++) { const mx = Math.min(...c.map(p => p[0])), my = Math.min(...c.map(p => p[1])), nn = c.map(p => [p[0] - mx, p[1] - my]).sort((a, q) => a[1] - q[1] || a[0] - q[0]), key = JSON.stringify(nn); if (!rots.some(r => JSON.stringify(r) === key)) rots.push(nn); c = c.map(p => [-p[1], p[0]]); }
    return rots;
  });
  let BLK = null;
  function blocksAt(seed, tick) {
    if (!BLK || BLK.seed !== seed) BLK = { seed, items: [], board: new Array(180).fill(0), score: 0, lines: 0 };
    const S = BLK;
    while ((!S.items.length || S.items[S.items.length - 1].end <= tick) && S.items.length < 6000) {
      const n = S.items.length, type = fl(hsh(n, seed + 1) * 7), next = fl(hsh(n + 1, seed + 1) * 7), board = S.board, start = n ? S.items[n - 1].end : 0;
      let best = null;
      TET[type].forEach((cells, r) => {
        const w = Math.max(...cells.map(p => p[0])) + 1;
        const fits = (x, y) => cells.every(([a, b]) => { const yy = y + b; return yy < 18 && !board[yy * 10 + x + a]; });
        for (let x = 0; x <= 10 - w; x++) {
          if (!fits(x, 0)) continue;
          let y = 0; while (fits(x, y + 1)) y++;
          const b2 = board.slice(); cells.forEach(([a, b]) => { b2[(y + b) * 10 + x + a] = type + 1; });
          let full = 0, agg = 0, holes = 0, bump = 0, prev = -1;
          for (let rr = 0; rr < 18; rr++) { let f = 1; for (let c = 0; c < 10; c++) if (!b2[rr * 10 + c]) { f = 0; break; } full += f; }
          for (let c = 0; c < 10; c++) { let h = 0, seen = false; for (let rr = 0; rr < 18; rr++) { if (b2[rr * 10 + c]) { if (!seen) { h = 18 - rr; seen = true; } } else if (seen) holes++; } agg += h; if (prev >= 0) bump += Math.abs(h - prev); prev = h; }
          const sc = -.51 * agg + .76 * full * 4 - .36 * holes - .18 * bump + hsh(n * 97 + r * 11 + x, seed) * .9;
          if (!best || sc > best.sc) best = { sc, r, x, y, b2 };
        }
      });
      if (!best) { S.items.push({ start, end: start + 8, over: true, before: board, score: S.score, lines: S.lines, next }); S.board = new Array(180).fill(0); S.score = 0; S.lines = 0; continue; }
      const moves = best.r + Math.abs(best.x - 3), land = start + moves + Math.ceil((best.y + 1) / 2), clear = [];
      for (let rr = 0; rr < 18; rr++) { let f = true; for (let c = 0; c < 10; c++) if (!best.b2[rr * 10 + c]) { f = false; break; } if (f) clear.push(rr); }
      S.items.push({ start, type, r: best.r, x: best.x, y: best.y, land, end: land + 1 + (clear.length ? 6 : 0), before: board, after: best.b2, clear, next, score: S.score, lines: S.lines });
      let nb = best.b2;
      if (clear.length) { const keep = []; for (let rr = 0; rr < 18; rr++) if (!clear.includes(rr)) keep.push(nb.slice(rr * 10, rr * 10 + 10)); nb = new Array(clear.length * 10).fill(0).concat(...keep); S.lines += clear.length; S.score += [0, 40, 100, 300, 1200][clear.length]; }
      let top = 18; for (let i = 0; i < 180; i++) if (nb[i]) { top = fl(i / 10); break; }
      if (18 - top > 14) { S.board = new Array(180).fill(0); S.score = 0; S.lines = 0; } else S.board = nb;
    }
    let lo = 0, hi = S.items.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S.items[m].start <= tick) lo = m; else hi = m - 1; }
    return S.items[lo];
  }
  function gbBlocks(e) {
    const G = GB, tick = fl(e.beat / (e.bpm < 100 ? .5 : .25)), it = blocksAt(e.seed, tick), k = tick - it.start;
    const cell = (x, y, t) => {
      R(x, y, 8, 8, G[0]);
      switch (t % 4) {
        case 0: R(x + 1, y + 1, 6, 6, G[2]); R(x + 2, y + 2, 4, 4, G[1]); break;
        case 1: R(x + 1, y + 1, 6, 6, G[3]); R(x + 3, y + 3, 2, 2, G[0]); break;
        case 2: for (let yy = 1; yy < 7; yy++) for (let xx = 1; xx < 7; xx++) PX(x + xx, y + yy, (xx + yy) & 1 ? G[1] : G[2]); break;
        default: R(x + 1, y + 1, 6, 6, G[1]); R(x + 1, y + 1, 6, 1, G[2]); R(x + 1, y + 1, 1, 6, G[2]);
      }
    };
    fb.fill(G[3]);
    for (const [x0, w] of [[0, 16], [96, 8]]) { R(x0, 0, w, 144, G[1]); for (let y = 0; y < 144; y += 8) { R(x0, y, w, 1, G[0]); R(x0 + ((y >> 3) & 1) * 4, y, 1, 8, G[0]); } }
    R(104, 0, 56, 144, G[2]);
    let board = it.over ? it.before : tick < it.land ? it.before : it.after;
    for (let r = 0; r < 18; r++) for (let c = 0; c < 10; c++) if (board[r * 10 + c]) cell(16 + c * 8, r * 8, board[r * 10 + c] - 1);
    if (it.over) { const rows = Math.min(18, k * 3); for (let r = 18 - rows; r < 18; r++) for (let c = 0; c < 10; c++) cell(16 + c * 8, r * 8, 3); }
    else if (tick < it.land) {
      const rots = TET[it.type], ri = Math.min(k, it.r), steps = Math.max(0, k - it.r), px = 3 + Math.sign(it.x - 3) * Math.min(steps, Math.abs(it.x - 3)), py = Math.max(0, Math.min((k - it.r - Math.abs(it.x - 3)) * 2, it.y));
      for (const [a, b] of rots[ri % rots.length]) cell(16 + (px + a) * 8, (py + b) * 8, it.type);
    } else if (tick > it.land && it.clear.length) {
      const ph = tick - it.land - 1;
      for (const r of it.clear) R(16, r * 8, 80, 8, ph & 1 ? G[3] : G[0]);
    }
    const box = (y, h) => { R(106, y, 52, h, G[0]); R(107, y + 1, 50, h - 2, G[3]); };
    box(4, 28); TX(110, 5, 'SCORE', G[0]); TX(110, 17, pad(it.score, 6), G[1]);
    box(36, 28); TX(110, 37, 'LEVEL', G[0]); TX(110, 49, String(fl(it.lines / 10)), G[1]);
    box(68, 28); TX(110, 69, 'LINES', G[0]); TX(110, 81, String(it.lines), G[1]);
    box(100, 40); TX(110, 101, 'NEXT', G[0]);
    const nx = TET[it.next][0], nw = Math.max(...nx.map(p => p[0])) + 1;
    for (const [a, b] of nx) cell(132 - nw * 4 + a * 8, 118 + b * 8, it.next);
    if (e.idle && (e.wall * 2 | 0) % 2 === 0) { R(16, 60, 80, 16, G[0]); TX(20, 62, 'PRESS', G[3]); TX(58, 62, 'GEN', G[3]); }
    return G[3];
  }

  // ── Game Boy: a turn-based monster battle. Monsters are grown from the seed; moves are named after synth tricks.
  const MON = new Map();
  function monster(seed, w, h, front) {
    const key = seed + ':' + w + ':' + (front ? 1 : 0); if (MON.has(key)) return MON.get(key);
    let g, s = seed;
    for (let tries = 0; tries < 6; tries++, s += 101) {
      g = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const xm = Math.min(x, w - 1 - x), dx = 1 - xm / (w / 2), dy = (y - h * .55) / (h * .5); g[y * w + x] = hsh(xm * 31 + y * 7, s) < .8 - dx * dx * .55 - dy * dy * .45 ? 1 : 0; }
      for (let k = 0; k < 3; k++) { const n2 = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let c = 0; for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) { const X = x + xx, Y = y + yy; if (X >= 0 && Y >= 0 && X < w && Y < h) c += g[Y * w + X]; } n2[y * w + x] = c >= 5 ? 1 : 0; } g = n2; }
      if (g.reduce((a, b) => a + b, 0) > w * h * .22) break;
    }
    const out = new Int8Array(w * h).fill(-1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!g[y * w + x]) continue;
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || !g[y * w + x - 1] || !g[y * w + x + 1] || !g[(y - 1) * w + x] || !g[(y + 1) * w + x];
      out[y * w + x] = edge ? 0 : (y > h * .62 && ((x + y) & 1)) || y > h * .82 ? 1 : 2;
    }
    if (front) {
      const ey = fl(h * .36), ex = fl(w * .32);
      for (const c0 of [ex, w - 2 - ex]) { for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < 2; xx++) out[(ey + yy) * w + c0 + xx] = 0; out[ey * w + c0] = 3; }
      for (let x = (w >> 1) - 3; x < (w >> 1) + 3; x++) if (out[(ey + 6) * w + x] >= 0) out[(ey + 6) * w + x] = 0;
    } else for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (out[y * w + x] === 2 && y < h * .3 && ((x + y) & 1)) out[y * w + x] = 1;
    MON.set(key, out); return out;
  }
  const MOVES = ['PULSE WAVE', 'ARPEGGIO', 'NOISE BURST', 'PITCH BEND', 'VIBRATO', 'SWEEP', 'ECHO', 'BITCRUSH', 'TRIANGLE', 'DUTY CYCLE', 'PORTAMENTO', 'RING MOD'];
  const SYL = ['BLIP', 'ZAP', 'CHIP', 'BIT', 'BYTE', 'NIB', 'TRON', 'OCTO', 'SQUA', 'WAV', 'LO', 'FI', 'MON', 'GLI', 'PIX', 'BOO'];
  const monName = s => (SYL[fl(hsh(s, 1) * 16)] + SYL[fl(hsh(s, 2) * 16)]).slice(0, 8);
  function gbBattle(e) {
    const G = GB, cyc = fl(e.bar / 6), ph = ((e.bar % 6) + 6) % 6, fb2 = ((e.beat / e.BEATS) % 1 + 1) % 1;
    const es = (e.seed * 7 + cyc * 13) >>> 0, ps = (e.seed * 3 + 1) >>> 0, en = monName(es), pn = monName(ps), em = monster(es, 32, 32, true), pm = monster(ps, 40, 40, false);
    const prog = smooth((fb2 - .4) / .4), mv = MOVES[fl(hsh(cyc * 6 + ph, e.seed) * MOVES.length)];
    const hitsOnE = [1, 3, 5].filter(b => b < ph).length + (ph % 2 === 1 ? prog : 0), hitsOnP = [2, 4].filter(b => b < ph).length + (ph === 2 || ph === 4 ? prog : 0);
    const ehp = Math.max(0, 1 - hitsOnE / 3), php = Math.max(0, 1 - .3 * hitsOnP);
    let msg, ex = 112, ey = 6, px = 14, py = 50, showE = true;
    if (ph === 0) { ex = 112 + (1 - smooth(fb2 * 2)) * 60; msg = en + ' APPEARS!'; }
    else if (ph % 2 === 1) {
      msg = pn + ' PLAYS ' + mv + '!'; px += 6 * sin(PI * Math.min(1, fb2 * 4));
      if (fb2 > .25 && fb2 < .5 && (fl(fb2 * 32) & 1)) showE = false;
      if (ph === 5 && fb2 > .55) { msg = en + ' FADED OUT!'; ey += (fb2 - .55) / .45 * 40; }
      else if (fb2 > .6 && hsh(cyc, ph) < .4) msg = "IT'S LOUD! " + msg;
    } else { msg = en + ' PLAYS ' + mv + '!'; ex -= 6 * sin(PI * Math.min(1, fb2 * 4)); if (fb2 > .25 && fb2 < .45) px += (fl(fb2 * 40) & 1) ? 2 : -2; }
    fb.fill(G[3]);
    for (let x = -26; x <= 26; x++) for (let y = -5; y <= 5; y++) if (x * x / 676 + y * y / 25 <= 1 && ((x + y) & 1)) PX(128 + x, 40 + y, G[1]);
    for (let x = -30; x <= 30; x++) for (let y = -5; y <= 5; y++) if (x * x / 900 + y * y / 25 <= 1 && ((x + y) & 1)) PX(34 + x, 90 + y, G[1]);
    const blit = (spr, w, h, x0, y0, clipY) => { for (let y = 0; y < h; y++) { if (y0 + y > clipY) break; for (let x = 0; x < w; x++) { const v = spr[y * w + x]; if (v >= 0) PX(x0 + x, y0 + y, G[v]); } } };
    if (showE) blit(em, 32, 32, ex, ey, 44);
    blit(pm, 40, 40, px, py, 96);
    const bar = (x, y, v) => { R(x, y, 50, 5, G[0]); R(x + 1, y + 1, 48, 3, G[3]); R(x + 1, y + 1, Math.round(48 * v), 3, v < .3 ? G[0] : G[1]); };
    TX(4, 2, en, G[0]); TX(60, 2, 'L' + (20 + (es % 40)), G[0]); TX(4, 14, 'HP', G[0]); bar(22, 17, ehp); R(4, 26, 76, 1, G[0]); R(80, 14, 1, 13, G[0]);
    TX(84, 58, pn, G[0]); TX(84, 70, 'HP', G[0]); bar(102, 73, php); TX(96, 82, pad(php * 60, 2) + '/ 60', G[0]); R(80, 92, 76, 1, G[0]); R(80, 68, 1, 25, G[0]);
    R(0, 98, 160, 46, G[3]); R(1, 99, 158, 1, G[0]); R(1, 142, 158, 1, G[0]); R(1, 99, 1, 44, G[0]); R(158, 99, 1, 44, G[0]); R(3, 101, 154, 1, G[1]); R(3, 140, 154, 1, G[1]);
    const shown = fl(fb2 * 56), lines = wrap(msg, 20);
    let used = 0;
    lines.slice(0, 2).forEach((l, i) => { TX(8, 106 + i * 14, l.slice(0, Math.max(0, shown - used)), G[0]); used += l.length + 1; });
    if (shown > msg.length && (e.wall * 3 | 0) % 2) { R(146, 132, 5, 1, G[0]); R(147, 133, 3, 1, G[0]); PX(148, 134, G[0]); }
    if (e.idle && (e.wall * 2 | 0) % 2 === 0) { R(24, 44, 112, 14, G[0]); TXC(45, 'PRESS GENERATE', G[3]); }
    return G[3];
  }

  // ── Amiga: a texture-mapped tunnel from lookup tables, wobbling through a 640x480 table
  let TUN = null;
  function amiTunnel(e) {
    if (!TUN) {
      const A = new Uint8Array(640 * 480), D = new Uint8Array(640 * 480), Sh = new Uint8Array(640 * 480);
      for (let y = 0; y < 480; y++) for (let x = 0; x < 640; x++) { const dx = x - 320, dy = y - 240, r = Math.hypot(dx, dy) + .001, j = y * 640 + x; A[j] = fl((Math.atan2(dy, dx) / PI + 1) * 128) & 255; D[j] = fl(32 * 256 / r) & 255; Sh[j] = Math.min(7, fl(r / 20)); }
      TUN = { A, D, Sh, key: -1, tex: new Uint8Array(65536), pal: [] };
    }
    const T = TUN, sk = AMI[(e.seed >> 2) % 4], hue = [[255, 96, 64], [96, 200, 255], [255, 220, 96], [200, 96, 255]][(e.seed >> 4) % 4];
    if (T.key !== e.seed) {
      T.key = e.seed; const brick = (e.seed >> 1) & 1;
      for (let v = 0; v < 256; v++) for (let u = 0; u < 256; u++) {
        let idx;
        if (brick) { const row = v >> 4, off = (row & 1) * 16; idx = ((u + off) & 31) < 2 || (v & 15) < 2 ? 0 : 1 + ((((u + off) >> 5) * 5 + row * 3) % 15); }
        else idx = ((u >> 4) ^ (v >> 4)) & 1 ? 12 + ((u >> 6) & 3) : 1 + (((u + v) >> 4) % 11);
        T.tex[(v << 8) | u] = idx;
      }
      T.pal = []; for (let s = 0; s < 8; s++) { const row = []; for (let i = 0; i < 16; i++) { const base = i === 0 ? [0, 0, 0] : i >= 12 ? hue : ramp(sk, i / 11); row.push(qz(mix3([0, 0, 0], base, (s + 1) / 8), 4)); } T.pal.push(row); }
    }
    const ox = fl(160 + sin(e.t * .7) * 70), oy = fl(120 + cos(e.t * .9) * 50), rot = fl(e.t * 40) & 255, mv = fl(e.t * e.bpm * .6 + e.kick * 10) & 255, { A, D, Sh, tex, pal } = T;
    for (let y = 0; y < H; y++) { const src = (y + oy) * 640 + ox, o = y * W; for (let x = 0; x < W; x++) { const j = src + x; fb[o + x] = pal[Sh[j]][tex[(((D[j] + mv) & 255) << 8) | ((A[j] + rot) & 255)]]; } }
    const nm = e.name.toUpperCase();
    shadowTX((W - nm.length * 7) / 2, H - 18, nm, qz([255, 255, 255], 4), qz([0, 0, 0], 4));
    overlay(e, qz([255, 255, 255], 4), qz([0, 0, 32], 4)); return qz([0, 0, 0], 4);
  }

  // ── Amiga: 384 dots morphing between solids, once every two bars
  let DOTS = null;
  function dotShapes() {
    if (DOTS) return DOTS;
    const n = 384, mk = f => Array.from({ length: n }, (_, i) => f(i));
    DOTS = [
      mk(i => { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [cos(a) * r, y, sin(a) * r]; }),
      mk(i => { const u = (i % 24) / 24 * 2 * PI, v = fl(i / 24) / 16 * 2 * PI; return [(1 + .42 * cos(v)) * cos(u) * .8, .42 * sin(v) * .8, (1 + .42 * cos(v)) * sin(u) * .8]; }),
      mk(i => { const f = fl(i / 64), k = i % 64, a = (k % 8) / 7 * 2 - 1, b = fl(k / 8) / 7 * 2 - 1; return [[a, b, 1], [a, b, -1], [a, 1, b], [a, -1, b], [1, a, b], [-1, a, b]][f].map(v => v * .72); }),
      mk(i => { const k = i >> 1, a = k / (n / 2) * PI * 6 + (i & 1) * PI, y = k / (n / 2) * 2 - 1; return [cos(a) * .55, y * 1.1, sin(a) * .55]; }),
      mk(i => [(i % 24) / 23 * 2 - 1, 0, fl(i / 24) / 15 * 2 - 1]),
    ];
    return DOTS;
  }
  function amiDots(e) {
    const S = dotShapes(), per = e.BEATS * 2, k = e.beat / per, n = fl(k), f = k - n, ia = (n + e.seed) % 5, ib = (n + 1 + e.seed) % 5, m = f < .7 ? 0 : smooth((f - .7) / .3);
    for (let y = 0; y < H; y++) { let c = ramp([[0, 0, 0], [0, 0, 40], [24, 0, 56]], y / H); const d = Math.abs(y - (120 + sin(e.t * 1.2) * 70)); if (d < 6) c = mix3(c, [255, 120, 200], (1 - d / 6) * .6); fb.fill(qz(c, 4), y * W, y * W + W); }
    for (let i = 0; i < 60; i++) PX((hsh(i, 1) * W + e.t * (6 + (i % 3) * 8)) % W, hsh(i, 2) * H, qz([90 + (i % 3) * 60, 90 + (i % 3) * 60, 140 + (i % 3) * 50], 4));
    const ry = e.t * .9, rx = .45 + sin(e.t * .4) * .35, sc = 96 * (1 + e.kick * .08), cy = cos(ry), sy = sin(ry), cxr = cos(rx), sxr = sin(rx);
    const wave = (p, sh) => sh === 4 ? [p[0], sin(p[0] * 3 + e.t * 3) * cos(p[2] * 3) * .28, p[2]] : p;
    const near = [qz([80, 96, 200], 4), qz([120, 176, 255], 4), qz([190, 230, 255], 4), qz([255, 255, 255], 4)];
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 384; i++) {
      const a = wave(S[ia][i], ia), b = wave(S[ib][i], ib), x0 = a[0] + (b[0] - a[0]) * m, y0 = a[1] + (b[1] - a[1]) * m, z0 = a[2] + (b[2] - a[2]) * m;
      const x1 = x0 * cy - z0 * sy, z1 = x0 * sy + z0 * cy, y1 = y0 * cxr - z1 * sxr, z2 = y0 * sxr + z1 * cxr;
      if ((z2 > 0) !== (pass === 0)) continue;
      const d = 3.2 / (3.2 + z2), X = 160 + x1 * sc * d, Y = 120 + y1 * sc * d, l = Math.min(3, Math.max(0, fl((1 - z2) * 1.6)));
      if (d > .98) R(X - 1, Y - 1, 2, 2, near[l]); else PX(X, Y, near[l]);
    }
    const nm = e.name.toUpperCase();
    shadowTX((W - nm.length * 7) / 2, H - 18, nm, qz([255, 200, 120], 4), qz([0, 0, 0], 4));
    overlay(e, qz([255, 255, 255], 4), qz([0, 0, 32], 4)); return qz([0, 0, 0], 4);
  }

  // ── SNES: underwater, with translucent light shafts and a per-scanline wave on the background
  const WT = [
    { sky: [[96, 168, 248], [208, 240, 255]], w0: [40, 136, 216], w1: [8, 24, 88], sand: [216, 192, 128], rock: [24, 40, 96] },
    { sky: [[248, 120, 88], [255, 216, 144]], w0: [64, 96, 176], w1: [24, 8, 64], sand: [184, 136, 120], rock: [56, 16, 72] },
    { sky: [[8, 8, 40], [56, 72, 136]], w0: [16, 72, 120], w1: [0, 8, 32], sand: [88, 104, 120], rock: [8, 16, 40] },
  ];
  const FISH = ['..YYY....', '.YYYYY.Y.', 'YKYYYYYYY', '.YYYYY.Y.', '..YYY....'];
  let ROWBUF = null;
  function snesWater(e) {
    const T = WT[e.seed % 3], s0 = 52, q = c => qz(c, 5), WHITE = [255, 255, 255];
    const skyRow = [], watRow = [];
    for (let y = 0; y < H; y++) { skyRow.push(ramp(T.sky, y / s0)); watRow.push(ramp([T.w0, T.w1], Math.max(0, (y - s0) / (H - s0)))); }
    const sand = q(T.sand), sandHi = q(mix3(T.sand, WHITE, .3));
    for (let x = 0; x < W; x++) {
      const sy = s0 + sin(x * .06 + e.t * 2) * 2, rx = x + e.t * 6, rh = 150 + 22 * sin(rx * .02) + 10 * sin(rx * .07 + 1), fx = x + e.t * 18, fh = 196 + 8 * sin(fx * .03) + 4 * sin(fx * .11);
      for (let y = 0; y < H; y++) {
        let c;
        if (y < sy) c = q(skyRow[y]);
        else if (y > fh) c = vn(fx / 9, y / 4 + e.t * .8, 3) > .68 ? sandHi : sand;
        else {
          const dd = (y - sy) / (H - sy); let col = watRow[y];
          if (y > rh) col = mix3(col, T.rock, .55);
          const s = sin((x - y * .45) * .045 + e.t * .25 + sin(x * .01) * 2);
          if (s > .85) col = mix3(col, WHITE, (s - .85) / .15 * .3 * (1 - dd));
          c = Math.abs(y - sy) < 1.2 ? q([240, 248, 255]) : q(col);
        }
        fb[y * W + x] = c;
      }
    }
    if (!ROWBUF || ROWBUF.length < W) ROWBUF = new Uint32Array(512);
    for (let y = s0 + 3; y < H; y++) { const off = Math.round(sin(y * .09 + e.t * 2.4) * 1.6); if (!off) continue; const o = y * W; for (let x = 0; x < W; x++) ROWBUF[x] = fb[o + ((x + off + W) % W)]; fb.set(ROWBUF.subarray(0, W), o); }
    for (let k = 0; k < 7; k++) {   // seaweed
      const base = ((k * 47 - e.t * 18) % (W + 40) + W + 40) % (W + 40) - 20, hgt = 18 + hsh(k, 5) * 22, gnd = 200 + 8 * sin((base + e.t * 18) * .03);
      for (let s = 0; s < hgt; s++) { const x = base + sin(s * .15 + e.t * 2 + k) * s * .12; R(x, gnd - s, 3, 1, q(s & 4 ? [32, 120, 72] : [56, 168, 96])); }
    }
    for (let k = 0; k < 12; k++) { const x = (hsh(k, 7) * W + sin(e.t * 2 + k) * 3), y = H - ((e.t * 30 + k * 40) % (H - s0 - 6)); if (y < s0 + 4) continue; const c = q([220, 240, 255]); PX(x, y - 1, c); PX(x - 1, y, c); PX(x + 1, y, c); PX(x, y + 1, c); }
    const subx = 100 + sin(e.t * .4) * 30, suby = 138 + sin(e.t * .9) * 5;
    for (let x = 1; x < 70; x++) for (let y = -x * .35; y <= x * .35; y++) { const X = Math.round(subx + 26 + x), Y = Math.round(suby + y); if (X < 0 || X >= W || Y < 0 || Y >= H) continue; const j = Y * W + X, c = unpack(fb[j]), a = 1 - x / 70; fb[j] = q([c[0] + 70 * a, c[1] + 70 * a, c[2] + 40 * a]); }
    for (let y = -6; y <= 6; y++) { const w = Math.round(Math.sqrt(1 - y * y / 36) * 14); R(subx + 12 - w, suby + y, w * 2, 1, q(y < -3 ? [255, 232, 120] : y > 3 ? [184, 136, 24] : [248, 200, 48])); }
    R(subx + 9, suby - 12, 7, 6, q([248, 200, 48])); R(subx + 12, suby - 15, 1, 3, q([96, 96, 96]));
    for (const dx of [6, 14, 22]) { R(subx + dx - 1, suby - 2, 4, 4, q([24, 40, 88])); PX(subx + dx, suby - 1, q([160, 232, 255])); }
    R(subx - 4, suby - 4 + (fl(e.wall * 16) & 1) * 4, 3, 4, q([96, 96, 96]));
    const sx = W + 40 - ((e.t * 26) % (W + 120)) - e.kick * 8, sy2 = 76 + sin(e.t * .7) * 12;
    for (let k = 0; k < 8; k++) SPR(FISH, sx + (k % 4) * 14 + (k >> 2) * 7 + sin(e.t * 3 + k) * 2, sy2 + (k >> 2) * 10 + (k % 4) * 3 + cos(e.t * 2.5 + k) * 2, { Y: q(k & 1 ? [248, 184, 40] : [248, 120, 72]), K: q([0, 0, 0]) });
    shadowTX(8, 6, e.name.toUpperCase().slice(0, 34), q([255, 255, 255]), q([24, 40, 96]));
    overlay(e, q([255, 255, 255]), q([0, 0, 0]), 30); return q([0, 0, 0]);
  }

  let PCACHE = { key: null, buf: new Uint32Array(0) };
  // ── SNES: flat-shaded polygons at a coprocessor's 15 frames a second. A gate passes on every downbeat.
  function snesPoly(e) {
    const tq = fl(e.t * 15) / 15, q = c => qz(c, 5);
    const spd = 180 * e.bpm / 120, gap = spd * e.BEATS * 60 / e.bpm, camz = tq * spd, camx = sin(tq * .45) * 24, camy = 16 + sin(tq * .7) * 5, roll = -cos(tq * .45) * .28, f = 150, cr = cos(roll), sr = sin(roll);
    const prj = (x, y, z) => { const dz = z - camz; if (dz < 2) return null; const X = x - camx, Y = y - camy, rx = X * cr - Y * sr, ry = X * sr + Y * cr; return [128 + rx * f / dz, 104 - ry * f / dz, dz]; };
    const SK = [[[24, 40, 120], [200, 120, 168], [255, 208, 160]], [[8, 8, 40], [48, 32, 112], [120, 96, 200]], [[64, 128, 232], [160, 208, 255], [232, 248, 255]]][e.seed % 3], GR = [[[40, 120, 72], [24, 88, 56]], [[48, 40, 112], [32, 24, 80]], [[88, 160, 64], [56, 120, 40]]][e.seed % 3], hor = SK[2];
    if (PCACHE.key !== e.seed + ':' + tq + ':' + e.bpm) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const Y = -(x - 128) * sr + (104 - y) * cr;
      let c;
      if (Y >= -.5) c = ramp(SK, 1 - Math.min(1, Y / 140));
      else { const X = (x - 128) * cr + (104 - y) * sr, dz = camy * f / -Y, wz = camz + dz, wx = camx + X * dz / f; c = mix3(GR[(fl(wz / 40) + fl(wx / 40)) & 1], hor, Math.min(1, dz / 1400)); }
      fb[y * W + x] = q(c);
    }
    const ck = e.seed + ':' + tq + ':' + e.bpm;
    if (PCACHE.key === ck && PCACHE.buf.length === fb.length) fb.set(PCACHE.buf);
    else {
    const draw = [], kz = fl(camz / gap);
    const LIGHT = [-.45, .75, -.5];
    for (let k = kz; k < kz + 9; k++) {
      { const tk = k * gap / spd; draw.push({ z: k * gap, gate: true, gx: sin(tk * .45) * 24, gy: 18 + sin(tk * .7) * 5 }); }
      for (const side of [-1, 1]) if (hsh(k, side + 7) < .8) { const h = 30 + hsh(k, side + 3) * 60, x = side * (42 + hsh(k, side + 5) * 50); draw.push({ z: k * gap + gap * (side > 0 ? .5 : .25), box: [x - 6, 0, k * gap + gap * (side > 0 ? .5 : .25) - 6, x + 6, h, k * gap + gap * (side > 0 ? .5 : .25) + 6], col: [[200, 200, 216], [232, 168, 96], [120, 200, 232]][fl(hsh(k, side) * 3)] }); }
    }
    draw.sort((a, b) => b.z - a.z);
    for (const d of draw) {
      if (d.gate) {
        const pts = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * 2 * PI + PI / 8; pts.push([prj(d.gx + cos(a) * 26, d.gy + sin(a) * 26, d.z), prj(d.gx + cos(a) * 20, d.gy + sin(a) * 20, d.z)]); }
        for (let i = 0; i < 8; i++) { const [o0, i0] = pts[i], [o1, i1] = pts[i + 1]; if (o0 && i0 && o1 && i1) POLY([o0, o1, i1, i0], q(i & 1 ? [255, 216, 64] : [255, 144, 48])); }
        continue;
      }
      const [x0, y0, z0, x1, y1, z1] = d.box, faces = [
        { n: [0, 0, -1], v: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]] }, { n: [-1, 0, 0], v: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]] },
        { n: [1, 0, 0], v: [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]] }, { n: [0, 1, 0], v: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]] }];
      for (const fc of faces) {
        const c0 = fc.v[0], toCam = [camx - c0[0], camy - c0[1], camz - c0[2]];
        if (fc.n[0] * toCam[0] + fc.n[1] * toCam[1] + fc.n[2] * toCam[2] <= 0) continue;
        const p = fc.v.map(v => prj(v[0], v[1], v[2])); if (p.some(v => !v)) continue;
        const sh = .35 + .65 * Math.max(0, fc.n[0] * LIGHT[0] + fc.n[1] * LIGHT[1] + fc.n[2] * LIGHT[2]);
        POLY(p, q(mix3(mix3([0, 0, 0], d.col, sh), hor, Math.min(.8, p[0][2] / 1600))));
      }
    }
    PCACHE = { key: ck, buf: fb.slice() };
    }
    const rot = (x, y) => { const a = roll * .7, dx = x - 128, dy = y - 182; return [128 - roll * 30 + dx * cos(a) - dy * sin(a), 182 + dx * sin(a) + dy * cos(a)]; };
    POLY([[128, 170], [96, 190], [112, 186]].map(p => rot(...p)), q([168, 176, 200])); POLY([[128, 170], [160, 190], [144, 186]].map(p => rot(...p)), q([136, 144, 176]));
    POLY([[128, 164], [114, 188], [128, 184], [142, 188]].map(p => rot(...p)), q([232, 232, 248])); POLY([[128, 172], [123, 180], [133, 180]].map(p => rot(...p)), q([64, 144, 248]));
    const g = rot(128, 188); R(g[0] - 3, g[1], 6, 2 + (fl(e.wall * 20) & 1) * 2 + e.kick * 3, q([255, 200, 64]));
    R(8, 8, 62, 7, q([0, 0, 0])); R(9, 9, 60 * (.7 + .3 * (e.lv || 0)), 5, q([64, 232, 96]));
    shadowTX(W - 8 - e.name.length * 7, 6, e.name.toUpperCase(), q([255, 255, 255]), q([0, 0, 0]));
    overlay(e, q([255, 255, 255]), q([0, 0, 0]), 60); return q([0, 0, 0]);
  }

  // ── Mega Drive: a rainy neon city at night, the street reflecting it with line scroll
  const SIGNS = ['HOTEL', 'BAR', '24H', 'ARCADE', 'NOODLE', 'CLUB', 'DINER', 'TAXI', 'KARAOKE'];
  function genCity(e) {
    const q = c => qz(c, 3), sx = e.t * 60 * e.bpm / 120;
    for (let y = 0; y < 162; y++) fb.fill(q(ramp([[8, 0, 32], [64, 16, 96], [160, 64, 128]], y / 162)), y * W, y * W + W);
    for (let i = 0; i < 40; i++) PX(hsh(i, 1) * W, hsh(i, 2) * 70, q([200, 200, 255]));
    DISC(262, 34, 12, q([255, 240, 200])); DISC(257, 31, 10, q(ramp([[8, 0, 32], [64, 16, 96], [160, 64, 128]], 31 / 162)));
    const win = q([255, 224, 120]), winD = q([200, 120, 64]);
    for (let x = 0; x < W; x++) {   // far skyline
      const bx = x + sx * .1, i = fl(bx / 22), lx = bx - i * 22, h = 40 + hsh(i, 5) * 50, top = 150 - h;
      if (lx > 20) continue;
      R(x, top, 1, 150 - top, q([24, 16, 64]));
      if (lx > 3 && lx < 18 && ((lx - 3) % 4) < 2) for (let y = top + 4; y < 146; y += 6) if (hsh(i * 97 + fl(lx / 4) * 13 + y, 3) < .3) R(x, y, 1, 2, winD);
    }
    const signs = [];
    for (let x = 0; x < W; x++) {   // nearer buildings
      const bx = x + sx * .35, i = fl(bx / 56), lx = bx - i * 56, h = 60 + hsh(i, 8) * 50, top = 152 - h;
      if (lx > 50) continue;
      R(x, top, 1, 152 - top, q([48, 24, 96]));
      if (lx > 4 && lx < 46 && ((lx - 4) % 6) < 3) for (let y = top + 6; y < 140; y += 8) if (hsh(i * 131 + fl(lx / 6) * 7 + y, 4) < .45) R(x, y, 1, 3, win);
    }
    for (let i = fl(sx * .35 / 56) - 1; i < fl(sx * .35 / 56) + 7; i++) if (hsh(i, 9) < .6) { const h = 60 + hsh(i, 8) * 50; signs.push({ x: i * 56 - sx * .35 + 6, y: 152 - h + 10 + hsh(i, 10) * 30, t: SIGNS[fl(hsh(i, 11) * SIGNS.length)], c: [[255, 64, 200], [64, 255, 255], [255, 240, 64]][((i % 3) + 3) % 3], i }); }
    for (const s of signs) { const on = !(e.kick > .6 && hsh(s.i, fl(e.wall * 8)) < .4), w = s.t.length * 7 + 6, c = q(on ? s.c : mix3(s.c, [0, 0, 0], .7)); R(s.x, s.y, w, 16, q([16, 8, 32])); R(s.x, s.y, w, 1, c); R(s.x, s.y + 15, w, 1, c); R(s.x, s.y, 1, 16, c); R(s.x + w - 1, s.y, 1, 16, c); TX(s.x + 3, s.y + 2, s.t, c); }
    R(0, 150, W, 12, q([64, 56, 80])); R(0, 150, W, 1, q([120, 112, 144]));
    for (let k = fl(sx / 90) - 1; k < fl(sx / 90) + 5; k++) { const x = k * 90 - sx + 30; R(x, 104, 2, 48, q([24, 24, 40])); R(x - 4, 100, 10, 3, q([255, 240, 160])); for (let y = 103; y < 150; y++) { const w = (y - 103) * .5; for (let xx = -w; xx <= w; xx++) if (((xx + y) & 1) && hsh(xx, y) < .5) PX(x + 1 + xx, y, q([200, 160, 120])); } }
    const road = [24, 16, 40];
    for (let y = 162; y < H; y++) {
      const src = Math.max(0, Math.round(162 - (y - 162) * 1.6 - 1)), off = Math.round(sin(y * .5 + e.t * 5) * 2 * ((y - 162) / 62 + .3)), o = y * W, so = src * W;
      for (let x = 0; x < W; x++) { const c = unpack(fb[so + Math.min(W - 1, Math.max(0, x + off))]); fb[o + x] = q(mix3(c, road, .55)); }
    }
    for (let k = 0; k < 8; k++) { const x = ((k * 60 - sx * 2) % (W + 60) + W + 60) % (W + 60) - 30; R(x, 192, 28, 2, q([200, 200, 120])); }
    const cx0 = 110, cy0 = 166 + (e.kick > .5 ? 1 : 0);
    for (let x = 1; x < 70; x++) for (let y = -x * .18; y <= x * .18; y++) if (((x + Math.round(y)) & 1)) PX(cx0 + 58 + x, cy0 + 12 + y, q([255, 255, 200]));
    POLY([[cx0, cy0 + 8], [cx0 + 10, cy0 + 2], [cx0 + 18, cy0 - 4], [cx0 + 38, cy0 - 4], [cx0 + 46, cy0 + 2], [cx0 + 58, cy0 + 6], [cx0 + 58, cy0 + 16], [cx0, cy0 + 16]], q([200, 32, 64]));
    POLY([[cx0 + 20, cy0 - 2], [cx0 + 36, cy0 - 2], [cx0 + 42, cy0 + 3], [cx0 + 14, cy0 + 3]], q([96, 200, 255]));
    R(cx0, cy0 + 9, 3, 3, q([255, 32, 32])); R(cx0 + 55, cy0 + 9, 3, 3, q([255, 255, 200]));
    for (const wx of [cx0 + 12, cx0 + 46]) { DISC(wx, cy0 + 16, 5, q([16, 16, 16])); DISC(wx, cy0 + 16, 2, q([160, 160, 176])); const a = e.t * 20; PX(wx + cos(a) * 4, cy0 + 16 + sin(a) * 4, q([96, 96, 112])); }
    for (let i = 0; i < 90; i++) { const x = ((hsh(i, 1) * (W + 40) - e.t * 60) % (W + 40) + W + 40) % (W + 40), y = ((hsh(i, 2) * H + e.t * 300) % H); LN(x, y, x - 2, y + 5, q([140, 140, 210])); }
    shadowTX(8, 6, 'STAGE ' + (e.si + 1), q([255, 224, 64]), q([0, 0, 0])); shadowTX(W - 8 - e.name.length * 7, 6, e.name.toUpperCase(), q([255, 255, 255]), q([0, 0, 0]));
    overlay(e, q([255, 255, 255]), q([0, 0, 0]), 70); return q([0, 0, 0]);
  }

  // ── Mega Drive: a sunset sea, every row of water scrolling at its own speed
  const SEA = [
    { sky: [[40, 16, 96], [224, 96, 96], [255, 200, 96]], sun: [255, 240, 160], sea: [[200, 80, 96], [48, 16, 80]], cloud: [255, 160, 176], land: [32, 8, 48] },
    { sky: [[16, 48, 160], [96, 160, 255], [224, 240, 255]], sun: [255, 255, 224], sea: [[64, 160, 224], [0, 32, 96]], cloud: [255, 255, 255], land: [24, 64, 72] },
  ];
  function genSea(e) {
    const T = SEA[e.seed % 2], q = c => qz(c, 3), hz = 120, sunx = 212;
    for (let y = 0; y < hz; y++) fb.fill(q(ramp(T.sky, y / hz)), y * W, y * W + W);
    for (let y = hz - 32; y < hz; y++) { if (hz - y < 18 && ((y >> 1) & 3) === 0) continue; const w = Math.sqrt(Math.max(0, 900 - (y - hz + 6) * (y - hz + 6))); R(sunx - w, y, w * 2, 1, q(T.sun)); }
    for (let L = 0; L < 3; L++) { const y0 = 24 + L * 22, spd = 6 + L * 10; for (let x = 0; x < W; x++) { const v = vn((x + e.t * spd) / (40 - L * 8), L * 3.7, 9); if (v > .58) { const th = 2 + fl((v - .58) * 16); R(x, y0, 1, th, q(T.cloud)); PX(x, y0 + th, q(mix3(T.cloud, T.sky[0], .5))); } } }
    for (let x = 0; x < W; x++) { const ix = x + e.t * 2, h = Math.max(0, 9 * sin(ix * .02) + 6 * sin(ix * .05 + 2) - 3); if (h > 0) R(x, hz - h, 1, h, q(T.land)); }
    const bxs = ((W + 40) - (e.t * 5) % (W + 80)), ship = q(T.land);
    POLY([[bxs - 12, hz - 2], [bxs + 12, hz - 2], [bxs + 9, hz + 1], [bxs - 9, hz + 1]], ship); R(bxs, hz - 18, 1, 16, ship); POLY([[bxs + 1, hz - 18], [bxs + 10, hz - 4], [bxs + 1, hz - 4]], ship);
    for (let y = hz; y < H; y++) {
      const k = (y - hz) / (H - hz), base = q(ramp(T.sea, k)), hi = q(mix3(ramp(T.sea, k), [255, 255, 255], .35)), sun = q(T.sun), ph = e.t * (20 + k * 160), fr = .16 - k * .1, o = y * W, gw = 6 + k * 64;
      for (let x = 0; x < W; x++) {
        let c = sin((x + ph) * fr + y * 1.7) > .9 - k * .12 ? hi : base;
        if (Math.abs(x - sunx) < gw && hsh(x >> 1, y + fl(e.wall * 10)) < .3 + e.kick * .25) c = sun;
        fb[o + x] = c;
      }
    }
    for (let b = 0; b < 4; b++) { const bx = ((b * 70 + e.t * 22) % (W + 40)) - 20, by = 40 + b * 9 + sin(e.t + b) * 6, fl2 = sin(e.t * 8 + b) * 3, c = q([24, 8, 40]); LN(bx, by, bx - 5, by - fl2, c); LN(bx, by, bx + 5, by - fl2, c); }
    shadowTX(8, 6, e.name.toUpperCase(), q([255, 255, 255]), q(T.sky[0]));
    overlay(e, q([255, 255, 255]), q([0, 0, 0]), 140); return q(T.sky[0]);
  }

  // ── PC Engine: a warp tunnel of stars, with the section name zoomed in when each section begins
  function pceWarp(e) {
    const q = c => qz(c, 3), cx0 = 128 + sin(e.t * .5) * 20, cy0 = 112 + cos(e.t * .4) * 14;
    fb.fill(q([0, 0, 24]));
    DISC(cx0, cy0, 10 + e.kick * 8, q([48, 24, 96])); DISC(cx0, cy0, 5 + e.kick * 5, q([160, 96, 255]));
    const len = .05 + e.kick * .12;
    for (let i = 0; i < 180; i++) {
      const a = hsh(i, 1) * 2 * PI, z = 1 - ((hsh(i, 3) + e.t * .35 * e.bpm / 120) % 1), z2 = Math.min(1, z + len);
      const r1 = 10 / z, r2 = 10 / z2; if (r1 > 220) continue;
      const hue = [[160, 192, 255], [255, 160, 224], [255, 255, 255], [160, 255, 224]][i & 3], c = q(mix3([32, 32, 96], hue, Math.min(1, (1 - z) * 1.4)));
      LN(cx0 + cos(a) * r2, cy0 + sin(a) * r2, cx0 + cos(a) * r1, cy0 + sin(a) * r1, c);
    }
    const secs = e.secT || [], ts = secs.length ? e.t - secs[Math.min(e.si, secs.length - 1)] : e.wall % 8, lbl = (e.secName || 'ATTRACT').toUpperCase(), sc = Math.max(1, Math.min(4, 1 + fl(ts * 6), fl(W / (lbl.length * 7 + 4))));
    if (ts < 6 || e.idle) {
      const rb = [[255, 96, 96], [255, 176, 64], [255, 255, 96], [96, 255, 160], [96, 192, 255], [192, 128, 255]];
      TXC(cy0 - 6 * sc + 2, lbl, q([0, 0, 0]), sc); TXC(cy0 - 6 * sc, lbl, y => q(rb[(fl(y / 3) + fl(e.wall * 12)) % 6]), sc);
      if (sc === 4) TXC(cy0 + 32, 'STAGE ' + (e.si + 1), q([255, 255, 255]));
    }
    R(8, H - 14, 102, 8, q([96, 96, 160])); R(9, H - 13, 100 * Math.min(1, (e.lv || 0) * 1.6 + e.kick * .3), 6, q([255, 96, 160])); TX(116, H - 17, 'WARP', q([255, 255, 255]));
    TX(W - 8 - Math.min(18, e.name.length) * 7, 4, e.name.toUpperCase().slice(0, 18), q([255, 255, 255]));
    overlay(e, q([255, 255, 255]), q([96, 32, 160]), 170); return q([0, 0, 24]);
  }

  // ───────────────────────── scene rotation and per-machine transitions
  const TRANS = { c64: 'raster', zx: 'cells', nes: 'fade4', gb: 'white', amiga: 'blinds', snes: 'mosaic', genesis: 'fade7', pce: 'wipe' };
  function transition(kind, k) {
    if (k <= 0) return;
    if (kind === 'raster') { const rows = fl(k * H); R(0, 0, W, rows, C64[0]); if (rows < H) R(0, rows, W, 2, C64[14]); }
    else if (kind === 'cells') { for (let cy = 0; cy < H; cy += 8) for (let cx0 = 0; cx0 < W; cx0 += 8) if (hsh(cx0 >> 3, (cy >> 3) * 37) < k) R(cx0, cy, 8, 8, ZX[0]); }
    else if (kind === 'fade4' || kind === 'fade7') {
      const st = kind === 'fade4' ? 4 : 7, s = Math.round((1 - k) * st) / st;
      for (let i = 0; i < fb.length; i++) { const c = fb[i]; fb[i] = kind === 'fade4' ? U((c & 255) * s, ((c >>> 8) & 255) * s, ((c >>> 16) & 255) * s) : qz([(c & 255) * s, ((c >>> 8) & 255) * s, ((c >>> 16) & 255) * s], 3); }
    }
    else if (kind === 'white') { const sh = Math.round(k * 3), idx = new Map(GB.map((c, i) => [c, i])); for (let i = 0; i < fb.length; i++) { const j = idx.get(fb[i]); fb[i] = GB[Math.min(3, (j == null ? 3 : j) + sh)]; } }
    else if (kind === 'blinds') { const t = k * 16, bk = qz([0, 0, 0], 4); for (let y = 0; y < H; y++) if ((y % 16) < t) fb.fill(bk, y * W, y * W + W); }
    else if (kind === 'mosaic') {
      const bs = 1 + fl(k * 14), s = 1 - k * k;
      for (let by = 0; by < H; by += bs) for (let bx = 0; bx < W; bx += bs) { const c = fb[by * W + bx], d = qz([(c & 255) * s, ((c >>> 8) & 255) * s, ((c >>> 16) & 255) * s], 5); R(bx, by, bs, bs, d); }
    }
    else if (kind === 'wipe') { const lim = k * (W + H); for (let y = 0; y < H; y++) { const x1 = Math.min(W, Math.max(0, fl(lim - y))); if (x1 > 0) fb.fill(qz([0, 0, 0], 3), y * W, y * W + x1); } }
  }
  let SCH = { key: null, sw: [] }, skip = 0, skipAt = -9, skipKey = null, pinned = null;
  const SWITCH_MIN = 10, TR = .3;
  function pickScene(e, L) {
    if (pinned != null) return { idx: pinned % L, k: 0 };
    let n, k = 0;
    if (e.idle) { const per = 12, u = e.wall / per; n = fl(u); const d = (u - n) * per; k = d < TR ? 1 - d / TR : d > per - TR ? 1 - (per - d) / TR : 0; }
    else {
      const key = e.seed + ':' + e.dur;
      if (SCH.key !== key) { const sw = []; let last = 0; for (const s of (e.secT || []).slice(1)) if (s - last >= SWITCH_MIN) { sw.push(s); last = s; } SCH = { key, sw }; }
      n = 0; for (const s of SCH.sw) { if (s <= e.t) n++; const d = Math.abs(e.t - s); if (d < TR) k = Math.max(k, 1 - d / TR); }
    }
    const sk = e.idle ? 'idle' : e.seed; if (skipKey !== sk) { skipKey = sk; skip = 0; }
    if (e.wall - skipAt < TR && e.wall >= skipAt) k = Math.max(k, 1 - (e.wall - skipAt) / TR);
    const order = Array.from({ length: L }, (_, i) => i).sort((a, b) => hsh(a, e.seed + 5) - hsh(b, e.seed + 5));
    return { idx: order[(n + skip + ((e.seed >>> 3) % L)) % L], k };
  }
