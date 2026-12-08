  // ───────────────────────── scenes with game logic (spliced into the Viewer closure after 3w-scenes.js)
  // The brick breaker and both shooters run a small deterministic simulation in ticks of 1/24 beat. After a
  // seek it is replayed from the start of the track, so what is on screen always follows from what came before.
  const TPB = 24, SIMS = new Map();
  function simAt(key, beat, init, step) {
    const target = Math.max(0, fl(beat * TPB));
    let S = SIMS.get(key);
    if (!S || target < S.tick || target - S.tick > 60000) {
      if (SIMS.size > 6) SIMS.clear();
      S = init(); S.tick = target > 60000 ? target - 4000 : 0; SIMS.set(key, S);
    }
    while (S.tick < target) { step(S); S.tick++; }
    return S;
  }
  const clampN = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;

  // ── NES platformer. The level is laid out in two-beat segments around the hero's path, so every jump
  // clears its pit, lands on its enemy or reaches its block, and a coin vanishes when the hero touches it.
  const WALKER = [['...KKKKKK...', '..KRRRRRRK..', '.KRRRRRRRRK.', 'KRWKRRRRKWRK', 'KRWKRRRRKWRK', 'KRRRRRRRRRRK', '.KKTTTTTTKK.', '..TTTTTTTT..', '.KK......KK.', 'KKK......KKK'], ['...KKKKKK...', '..KRRRRRRK..', '.KRRRRRRRRK.', 'KRWKRRRRKWRK', 'KRWKRRRRKWRK', 'KRRRRRRRRRRK', '.KKTTTTTTKK.', '..TTTTTTTT..', '..KK....KK..', '..KKK..KKK..']];
  function nesPlat(e) {
    const T = NTH[e.seed % 4], sx = e.beat * 32, pX = sx + 79, body = [N.red, N.blu, N.g1, N.yel][(e.seed >> 2) % 4], seed = e.seed;
    const HT = p => p < 1 ? 0 : fl(hsh(p, seed + 4) * 3);
    const typeOf = s => { if (s < 2) return 'run'; if (s % 3 === 0 && HT(s / 3) !== HT(s / 3 - 1)) return 'step'; const r = hsh(s, seed + 21); return r < .24 ? 'run' : r < .46 ? 'pit' : r < .72 ? 'stomp' : 'block'; };
    const hAt = (s, loc) => { const p = fl(s / 3); return s % 3 === 0 && loc < 32 ? HT(p - 1) : HT(p); };
    const arc = (loc, a, b, h) => { const u = (loc - a) / (b - a); return u <= 0 || u >= 1 ? 0 : h * 4 * u * (1 - u); };
    // the hero's feet at world x
    const feet = X => {
      const s = fl(X / 64), loc = X - s * 64, ty = typeOf(s), base = 208 - hAt(s, loc) * 16;
      if (ty === 'pit') return [base - arc(loc, 10, 54, 40), loc > 10 && loc < 54];
      if (ty === 'block') return [base - arc(loc, 18, 62, 34), loc > 18 && loc < 62];
      if (ty === 'stomp') { if (loc >= 40 && loc < 60) { const v = (loc - 40) / 20; return [base - (12 + 28 * v - 40 * v * v), true]; } return [base - arc(loc, 8, 44, 30), loc > 8 && loc < 40]; }
      if (ty === 'step') {
        const b0 = 208 - HT(s / 3 - 1) * 16, b1 = 208 - HT(s / 3) * 16, d = b0 - b1;
        if (d > 0) { if (loc <= 6) return [b0, false]; if (loc >= 46) return [b1, false]; const u = (loc - 6) / 40; return [b0 - (d * u + 26 * 4 * u * (1 - u)), true]; }
        const L = d === -16 ? 12 : 18; if (loc <= 36) return [b0, false]; if (loc >= 36 + L) return [b1, false]; const v = (loc - 36) / L; return [b0 - d * v * v, true];
      }
      return [base, false];
    };
    fb.fill(T.sky);
    if (T.stars) for (let i = 0; i < 40; i++) if (hsh(i, 9) < .7 || (e.t * 2 + i | 0) % 2) PX(hsh(i, 1) * 256, hsh(i, 2) * 150, N.w);
    for (let k = fl(sx * .25 / 88) - 1; k < fl(sx * .25 / 88) + 5; k++) { const x = k * 88 + hsh(k, 7) * 40 - sx * .25, y = 30 + hsh(k, 8) * 50; R(x + 4, y + 6, 32, 6, T.cs); R(x, y + 4, 40, 6, T.cl); R(x + 8, y, 12, 6, T.cl); R(x + 20, y - 2, 12, 8, T.cl); }
    for (let x = 0; x < 256; x++) { const wx = x + sx * .5, h = 44 + 26 * sin(wx * .021) + 10 * sin(wx * .057 + 2); R(x, 208 - h, 1, h, T.hill); R(x, 208 - h, 1, 2, T.hi); if (((wx | 0) + (h | 0)) % 23 === 0) R(x, 208 - h + 8, 2, 2, T.hi); }
    const brick = (x0, y0) => { R(x0, y0, 16, 16, T.gr); R(x0, y0 + 7, 16, 1, T.gd); R(x0, y0 + 15, 16, 1, T.gd); R(x0 + 7, y0, 1, 7, T.gd); R(x0 + 15, y0 + 8, 1, 7, T.gd); R(x0, y0 + 8, 1, 7, T.gd); };
    const fsx = fl(sx);
    for (let c = fl(sx / 16) - 1; c < fl(sx / 16) + 18; c++) {
      const s = fl(c / 4), loc = (c - s * 4) * 16 + 8, x = c * 16 - fsx;
      if (typeOf(s) === 'pit' && loc > 16 && loc < 48) continue;
      const top = 208 - hAt(s, loc) * 16;
      if (hsh(c, seed + 11) < .12 && typeOf(s) === 'run') { DISC(x + 8, top, 7, T.hill); DISC(x + 3, top, 4, T.hill); PX(x + 6, top - 4, T.hi); PX(x + 10, top - 3, T.hi); }
      for (let y = top; y < 240; y += 16) brick(x, y);
      R(x, top, 16, 3, T.top);
    }
    const coin = (X, y, got) => {
      const x = X - fsx;
      if (!got) { const w = [6, 4, 2, 4][fl(e.t * 8 + X) & 3]; R(x - w / 2, y - 5, w, 10, N.yel); R(x - w / 2, y - 3, Math.max(1, w - 2), 2, N.w); }
      else { const age = (pX - X) / 32; if (age < .3) { const r = 3 + age * 14; PX(x - r, y, N.w); PX(x + r, y, N.w); PX(x, y - r, N.w); PX(x, y + r, N.w); } }
    };
    let score = 0, coins = 0;
    const cur = fl(pX / 64);
    for (let s = Math.max(0, cur - 1200); s <= cur + 5; s++) {
      const ty = typeOf(s), X0 = s * 64, vis = s >= cur - 2, base = 208 - HT(fl(s / 3)) * 16;
      if (ty === 'run' || ty === 'pit') for (let k = 0; k < 3; k++) {
        const X = X0 + (ty === 'run' ? 16 + k * 16 : 22 + k * 10), got = pX >= X - 4, y = ty === 'run' ? base - 10 : base - arc(X - X0, 10, 54, 40) - 8;
        if (got) { score += 100; coins++; } if (vis) coin(X, y, got);
      } else if (ty === 'stomp') {
        const X = X0 + 40, bS = (X - 79) / 32, got = e.beat >= bS;
        if (got) score += 200;
        if (vis && !got) { const w = sin((bS - e.beat) * PI / 2); SPR(WALKER[fl(e.beat * 4) & 1], X + 7 * w - 6 - fsx, base - 10, { K: N.k, R: N.br, W: N.w, T: N.tan }, cos((bS - e.beat) * PI / 2) > 0); }
        else if (vis && e.beat < bS + .5) { R(X - 7 - fsx, base - 4, 14, 4, N.br); R(X - 7 - fsx, base - 4, 14, 1, N.k); TX(X - 10 - fsx, base - 22 - (e.beat - bS) * 20, '200', N.w); }
      } else if (ty === 'block') {
        const X = X0 + 32, bH = (X0 + 40 - 79) / 32, got = e.beat >= bH, dt = e.beat - bH;
        if (got) { score += 100; coins++; }
        if (vis) {
          const x = X - fsx, y = base - 64 - (got && dt < .25 ? 4 * sin(PI * dt / .25) : 0);
          R(x, y, 16, 16, N.k); R(x + 1, y + 1, 14, 14, got ? T.gd : N.yel);
          if (!got) { TX(x + 5, y + 3, '?', N.bd); for (const [a, b] of [[2, 2], [13, 2], [2, 13], [13, 13]]) PX(x + a, y + b, N.bd); }
          else if (dt < .6) coin(X + 8, base - 70 - 22 * sin(PI * Math.min(1, dt / .6)), false);
        }
      }
    }
    const [fy, air] = feet(pX), map = { H: N.lg, W: N.w, K: N.k, B: body, Y: N.yel, M: N.k };
    SPR(BOT, 72, fy - 14, map); SPR(LEGS[air ? 2 : fl(e.beat * 4) % 2], 72, fy - 3, map);
    R(0, 0, 256, 24, N.k); TX(8, 2, 'SCORE', N.w); TX(8, 11, pad(score, 6), N.w); TX(96, 2, 'COINS', N.w); TX(96, 11, 'x' + pad(coins % 100, 2), N.yel); TX(160, 2, 'WORLD', N.w); TX(160, 11, (e.si + 1) + '-' + (e.bar % 4 + 1), N.w); TX(214, 2, 'TIME', N.w); TX(214, 11, pad(Math.max(0, e.dur - e.t), 3), e.dur - e.t < 15 && (e.wall * 4 | 0) % 2 ? N.red : N.w);
    overlay(e, N.w, N.k, 120); return N.k;
  }

  // ── NES brick breaker: a real ball, real bounces, and a paddle that goes and gets it
  const BRK = { x0: 24, y0: 44, bw: 16, bh: 8, L: 20, R: 236, T: 32, py: 206, sp: 4.2 };
  const brkLevel = lv => { const g = new Uint8Array(78); for (let r = 0; r < 6; r++) for (let c = 0; c < 13; c++) { const m = lv % 3; g[r * 13 + c] = m === 0 ? 1 : m === 1 ? ((r + c) & 1 ? 0 : 1) : (Math.abs(c - 6) <= r + 1 ? 1 : 0); } return g; };
  function brkStep(S) {
    const B = BRK, t = S.tick;
    const serve = () => { const a = (hsh(t, S.seed + 1) < .5 ? -1 : 1) * (.3 + hsh(t, S.seed + 2) * .35); S.bx = S.px; S.by = B.py - 3; S.vx = sin(a) * B.sp; S.vy = -cos(a) * B.sp; };
    const cell = (x, y) => { const c = fl((x - B.x0) / B.bw), r = fl((y - B.y0) / B.bh); return c >= 0 && c < 13 && r >= 0 && r < 6 && S.grid[r * 13 + c] ? r * 13 + c : -1; };
    const smash = i => { S.grid[i] = 0; S.left--; const r = fl(i / 13); S.score += 10 * (6 - r) * (S.lv + 1); S.fx.push({ x: B.x0 + (i % 13) * B.bw + 8, y: B.y0 + r * B.bh + 4, r, t }); };
    S.fx = S.fx.filter(f => t - f.t < TPB * .4);
    if (S.wait > 0) { S.bx = S.px; S.by = B.py - 3; if (--S.wait === 0) { if (S.left <= S.total * .12) { S.lv++; S.grid = brkLevel(S.lv); S.left = S.total = S.grid.reduce((a, b) => a + b, 0); } serve(); } return; }
    // the paddle heads for the ball, and meets it a little off-centre so the rebound angle varies
    const want = S.bx + (hsh(fl(t / 40), S.seed + 3) - .5) * 22;
    S.px = clampN(S.px + clampN(want - S.px, -3.2, 3.2), B.L + 14, B.R - 14);
    for (let k = 0; k < 2; k++) {
      let nx = S.bx + S.vx / 2; const hx = cell(nx, S.by);
      if (nx < B.L + 2 || nx > B.R - 2) { S.vx = -S.vx; nx = S.bx; } else if (hx >= 0) { smash(hx); S.vx = -S.vx; nx = S.bx; }
      S.bx = nx;
      let ny = S.by + S.vy / 2; const hy = cell(S.bx, ny);
      if (ny < B.T + 2) { S.vy = Math.abs(S.vy); ny = S.by; } else if (hy >= 0) { smash(hy); S.vy = -S.vy; ny = S.by; }
      else if (S.vy > 0 && ny >= B.py - 2 && S.by < B.py - 2 && Math.abs(S.bx - S.px) <= 17) {
        let a = clampN((S.bx - S.px) / 17 * .8 + (hsh(t, S.seed) - .5) * .25, -.75, .75); if (Math.abs(a) < .14) a = a < 0 ? -.14 : .14;
        S.vx = sin(a) * B.sp; S.vy = -cos(a) * B.sp; ny = B.py - 2;
      }
      S.by = ny;
    }
    if (S.by > 236) S.wait = TPB;
    if (S.left <= S.total * .12) S.wait = TPB * 2;
  }
  function nesBricks(e) {
    const B = BRK, LV = [[N.red, N.tan, N.yel, N.g1, N.cy, N.blu], [N.pnk, N.pur, N.blu, N.cy, N.g2, N.yel], [N.w, N.lg, N.cy, N.blu, N.pur, N.red]];
    const S = simAt('brk:' + e.seed, e.beat, () => { const g = brkLevel(0), n = g.reduce((a, b) => a + b, 0); return { seed: e.seed, lv: 0, grid: g, left: n, total: n, px: 128, bx: 128, by: B.py - 3, vx: 0, vy: 0, score: 0, fx: [], wait: TPB }; }, brkStep);
    fb.fill(N.k);
    R(16, 28, 4, 200, N.gr); R(236, 28, 4, 200, N.gr); R(16, 28, 224, 4, N.gr);
    const pal = LV[S.lv % 3];
    for (let r = 0; r < 6; r++) for (let c = 0; c < 13; c++) if (S.grid[r * 13 + c]) { const x = B.x0 + c * B.bw, y = B.y0 + r * B.bh; R(x, y, B.bw - 1, B.bh - 1, pal[r]); R(x, y, B.bw - 1, 1, N.w); R(x, y + B.bh - 2, B.bw - 1, 1, N.k); }
    for (const f of S.fx) { const age = (S.tick - f.t) / (TPB * .4); for (let k = 0; k < 6; k++) R(f.x + (hsh(k, f.t) - .5) * 26 * age, f.y + age * age * 26 + (hsh(k, f.t + 1) - .5) * 8, 2, 2, pal[f.r]); }
    R(S.px - 14, B.py, 28, 6, N.lg); R(S.px - 14, B.py, 4, 6, N.red); R(S.px + 10, B.py, 4, 6, N.red);
    R(S.bx - 2, S.by - 2, 4, 4, N.w); PX(S.bx - 1, S.by - 1, N.cy);
    TX(18, 6, 'SCORE ' + pad(S.score, 6), N.w); TX(150, 6, 'ROUND ' + (S.lv + 1), N.w);
    TXC(226, e.name.toUpperCase().slice(0, 34), N.gr);
    overlay(e, N.w, N.k, 140); return N.k;
  }

  // ── shooters: the ship picks a target, leads it, and fires one shot per eighth note. An enemy only
  // explodes when a shot reaches it, and every flight plan turns away before it gets to the ship.
  function shooterStep(S, cfg) {
    const t = S.tick, wl = TPB * cfg.waveBeats;
    if (t % wl === 0) { const w = t / wl; for (let i = 0; i < cfg.count; i++) S.foes.push({ w, i, born: t, x: -99, y: -99 }); }
    for (const f of S.foes) { const p = cfg.path(f.w, f.i, (t - f.born) / TPB); if (!p) f.gone = true; else { f.x = p[0]; f.y = p[1]; } }
    const seen = f => !f.gone && f.x > 8 && f.x < W - 8 && f.y > 20 && f.y < H - 8 && cfg.ahead(f);
    if (!S.tgt || !seen(S.tgt)) { S.tgt = null; let best = 1e9; for (const f of S.foes) if (seen(f)) { const d = cfg.dist(f); if (d < best) { best = d; S.tgt = f; } } }
    let aim = cfg.home;
    if (S.tgt) { const f = S.tgt, p = cfg.path(f.w, f.i, (t + cfg.dist(f) / cfg.shot - f.born) / TPB) || [f.x, f.y]; aim = cfg.cross(p); }
    S.pos += clampN(clampN(aim, cfg.lo, cfg.hi) - S.pos, -cfg.speed, cfg.speed);
    if (t % (TPB / 2) === 0) { S.shots.push(cfg.fire(S.pos)); S.flash = t; }
    for (const b of S.shots) {
      b.x += b.vx; b.y += b.vy;
      if (b.x < -8 || b.x > W + 8 || b.y < 12 || b.y > H + 8) { b.gone = true; continue; }
      for (const f of S.foes) if (!f.gone && Math.abs(b.x - f.x) < cfg.hw && Math.abs(b.y - f.y) < cfg.hh) { f.gone = true; b.gone = true; S.fx.push({ x: f.x, y: f.y, t }); S.score += 100 * (1 + (f.w % 3)); break; }
    }
    S.shots = S.shots.filter(b => !b.gone); S.foes = S.foes.filter(f => !f.gone);
    S.fx = S.fx.filter(x => t - x.t < TPB * .45);
  }
  const shooterInit = home => () => ({ pos: home, foes: [], shots: [], fx: [], score: 0, tgt: null, flash: -99 });

  function pceShmup(e) {
    const c = h => qz([parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)], 3), seed = e.seed;
    const cfg = {
      waveBeats: e.BEATS, count: 5, home: 128, lo: 14, hi: 242, speed: 3.2, shot: 5, hw: 10, hh: 8,
      dist: f => 186 - f.y, ahead: f => f.y < 172, cross: p => p[0], fire: pos => ({ x: pos, y: 184, vx: 0, vy: -5 }),
      path: (w, i, a) => {
        const pat = fl(hsh(w, seed) * 3);
        if (pat === 0) { const x0 = 36 + i * 46, dn = Math.min(a, 4.4), over = Math.max(0, a - 4.4), x = x0 + 14 * sin(dn * 1.6 + i) + (x0 < 128 ? -1 : 1) * over * over * 26; return x < -14 || x > W + 14 ? null : [x, 4 + dn * 27 + over * 6]; }
        if (pat === 1) { const s = hsh(w, 4) < .5 ? 1 : -1, x = 128 + s * (-170 + a * 52 - i * 26); return s * (x - 128) > 150 ? null : [x, 60 + 34 * sin(a * 1.3 + i * .6)]; }
        const u = a / 7; return u > 1 ? null : [128 + (i - 2) * 30 + 10 * sin(a), -24 - Math.abs(i - 2) * 14 + 160 * sin(u * PI)];
      },
    };
    const S = simAt('shv:' + seed + ':' + e.BEATS, e.beat, shooterInit(128), s => shooterStep(s, cfg));
    fb.fill(c('#000000'));
    const neb = [[96, 32, 160], [32, 64, 192], [160, 32, 96]][seed % 3];
    for (let y = 16; y < H; y += 1) for (let x = 0; x < W; x++) { const n = vn(x / 60, (y - e.t * 10) / 60, seed % 31); if (n > .5 && (n - .5) * 2.6 > dth(x, y)) fb[y * W + x] = qz(mix3([0, 0, 0], neb, .55), 3); }
    for (let i = 0; i < 90; i++) { const l = i % 3, y = ((hsh(i, 2) * 224 + e.t * (20 + l * 45)) % 208) + 16; PX(hsh(i, 1) * 256, y, c(['#6d6d92', '#b6b6db', '#ffffff'][l])); }
    for (const b of S.shots) { R(b.x - 5, b.y, 2, 6, c('#ffff6d')); R(b.x + 3, b.y, 2, 6, c('#ffff6d')); }
    for (const f of S.foes) SPR(FOE[fl(e.beat * 2) & 1], f.x - 6, f.y - 4, { M: c(['#ff24b6', '#24ffb6', '#ff9224', '#b66dff'][fl(hsh(f.w, 3) * 4)]) });
    for (const x of S.fx) { const r = (S.tick - x.t) / (TPB * .45) * 14; for (let k = 0; k < 10; k++) PX(x.x + cos(k * .63) * r, x.y + sin(k * .63) * r, k & 1 ? c('#ffff6d') : c('#ff6d24')); if (r < 6) DISC(x.x, x.y, 6 - r, c('#ffffff')); }
    const map = { W: c('#dbdbff'), C: c('#24b6ff'), R: c('#ff2424'), B: c('#2449db'), O: (e.wall * 30 | 0) % 2 ? c('#ffdb24') : c('#ff9224') };
    SPR(FIGHTER, S.pos - 7, 190, map);
    if (S.tick - S.flash < 2) { R(S.pos - 5, 187, 2, 3, c('#ffffff')); R(S.pos + 3, 187, 2, 3, c('#ffffff')); }
    R(0, 0, W, 14, c('#000000')); TX(6, 1, '1UP ' + pad(S.score, 7), c('#ffffff')); TX(100, 1, 'HI ' + pad(Math.max(50000, S.score), 7), c('#ff6d24')); TX(196, 1, 'STAGE ' + (e.si + 1), c('#24ffb6'));
    for (let i = 0; i < 3; i++) { R(8 + i * 10, 214, 2, 6, c('#dbdbff')); R(6 + i * 10, 218, 6, 2, c('#ff2424')); }
    overlay(e, c('#ffffff'), c('#2424b6')); return c('#000000');
  }

  function pceCloud(e) {
    const q = c => qz(c, 3), seed = e.seed, SX = 46;
    const cfg = {
      waveBeats: e.BEATS, count: 4, home: 112, lo: 28, hi: 204, speed: 2.4, shot: 6, hw: 10, hh: 9,
      dist: f => f.x - SX - 14, ahead: f => f.x > SX + 26, cross: p => p[1], fire: pos => ({ x: SX + 14, y: pos, vx: 6, vy: 0 }),
      path: (w, i, a0) => {
        const pat = fl(hsh(w, seed + 2) * 3), a = a0 - i * .45; if (a < 0) return [W + 40, 60];
        if (pat === 0) { const u = a / 7; return u > 1 ? null : [W + 16 - 168 * sin(u * PI), 44 + i * 40 + 14 * sin(a * 1.5)]; }
        if (pat === 1) { const fly = Math.min(a, 5), up = Math.max(0, a - 5), y = 64 + i * 34 + 12 * sin(fly * 1.4 + i) - up * up * 34; return y < -12 ? null : [W + 16 - fly * 32 - up * 8, y]; }
        const k = Math.min(1, a / 1.5, (7.5 - a) / 1.5); return a > 7.5 ? null : [W + 16 - 90 * smooth(k), 42 + i * 44 + 18 * sin(a * 1.1 + i)];
      },
    };
    const S = simAt('shh:' + seed + ':' + e.BEATS, e.beat, shooterInit(112), s => shooterStep(s, cfg));
    for (let y = 0; y < H; y++) fb.fill(q(ramp([[96, 160, 255], [160, 208, 255], [255, 224, 240]], y / H)), y * W, y * W + W);
    for (let L = 0; L < 3; L++) {
      const spd = 10 + L * 26, gap = 74 - L * 8, fade = [.55, .25, 0][L];
      for (let k = 0; k < 8; k++) {
        const x = ((k * gap * 1.4 - e.t * spd) % (W + 100) + W + 100) % (W + 100) - 50, y = 40 + L * 62 + hsh(k, L) * 26, sky = ramp([[96, 160, 255], [160, 208, 255], [255, 224, 240]], y / H);
        const sh = q(mix3([176, 200, 255], sky, fade)), wh = q(mix3([255, 255, 255], sky, fade));
        for (const [ox, oy, r] of [[0, 4, 14], [14, 0, 17], [30, 5, 13], [-12, 8, 10]]) DISC(x + ox, y + oy + 3, r, sh);
        for (const [ox, oy, r] of [[0, 4, 14], [14, 0, 17], [30, 5, 13], [-12, 8, 10]]) DISC(x + ox, y + oy, r - 1, wh);
      }
    }
    for (const b of S.shots) { R(b.x - 3, b.y - 1, 7, 3, q([255, 224, 64])); R(b.x - 1, b.y, 4, 1, q([255, 255, 255])); }
    for (const f of S.foes) {
      const col = [[255, 128, 176], [255, 176, 64], [128, 224, 128], [192, 128, 255]][fl(hsh(f.w, 3) * 4)], x = f.x, y = f.y;
      DISC(x, y, 8, q(mix3(col, [0, 0, 0], .3))); DISC(x - 1, y - 1, 7, q(col)); R(x - 4, y - 3, 2, 3, q([0, 0, 0])); R(x + 1, y - 3, 2, 3, q([0, 0, 0])); R(x - 6, y + 1, 2, 1, q([255, 96, 128])); R(x + 3, y + 1, 2, 1, q([255, 96, 128]));
    }
    for (const x of S.fx) { const r = (S.tick - x.t) / (TPB * .45) * 16; for (let k = 0; k < 8; k++) LN(x.x + cos(k * PI / 4) * r * .4, x.y + sin(k * PI / 4) * r * .4, x.x + cos(k * PI / 4) * r, x.y + sin(k * PI / 4) * r, q(k & 1 ? [255, 255, 160] : [255, 160, 96])); }
    const sy = S.pos;
    DISC(SX, sy, 10, q([96, 96, 176])); DISC(SX - 1, sy - 1, 9, q([255, 255, 255])); DISC(SX + 3, sy - 3, 4, q([96, 208, 255])); PX(SX + 2, sy - 4, q([255, 255, 255]));
    R(SX - 6, sy + 8, 10, 3, q([255, 96, 128])); R(SX - 15 - (fl(e.wall * 20) & 1) * 3, sy - 2, 6, 4, q([255, 200, 64]));
    if (S.tick - S.flash < 2) R(SX + 11, sy - 2, 4, 5, q([255, 255, 255]));
    R(0, 0, W, 14, q([255, 255, 255])); TX(6, 1, 'SCORE ' + pad(S.score, 7), q([96, 64, 176])); TX(150, 1, 'STAGE ' + (e.si + 1), q([255, 96, 128]));
    overlay(e, q([96, 64, 176]), q([255, 255, 255])); return q([96, 160, 255]);
  }
