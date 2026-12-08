// ───────────────────────── viewer: visuals in the manner of each machine, drawn at its native
// resolution and palette depth, then scaled by whole numbers onto a 640x480 screen. Every scene is
// a pure function of the playback position, so seeking and pausing just work.
const Viewer = (() => {
  const VW = 640, VH = 480;
  const SYS = { c64: { w: 320, h: 200, sc: 2 }, nes: { w: 256, h: 240, sc: 2 }, gb: { w: 160, h: 144, sc: 3 }, amiga: { w: 320, h: 240, sc: 2 }, snes: { w: 256, h: 224, sc: 2 }, genesis: { w: 320, h: 224, sc: 2 }, zx: { w: 256, h: 192, sc: 2 }, pce: { w: 256, h: 224, sc: 2 } };
  let cx = null, img = null, out = null, fb = null, W = 0, H = 0, sysId = null, GL = null;
  const PI = Math.PI, sin = Math.sin, cos = Math.cos, fl = Math.floor;
  const U = (r, g, b) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
  const hx = h => { const n = parseInt(h.slice(1), 16); return U(n >> 16, (n >> 8) & 255, n & 255); };
  const q8 = (v, m) => Math.round((v < 0 ? 0 : v > 255 ? 255 : v) / 255 * m) * 255 / m | 0;
  const qz = (c, bits) => { const m = (1 << bits) - 1; return U(q8(c[0], m), q8(c[1], m), q8(c[2], m)); };   // colour at the machine's bit depth
  const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const ramp = (st, t) => { t = t < 0 ? 0 : t > .9999 ? .9999 : t; const x = t * (st.length - 1), i = fl(x); return mix3(st[i], st[i + 1], x - i); };
  const hsh = (a, b) => { let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x165667b1, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const vn = (x, y, s) => { const xi = fl(x), yi = fl(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), k = s * 7919; const a = hsh(xi + k, yi), b = hsh(xi + 1 + k, yi), c = hsh(xi + k, yi + 1), d = hsh(xi + 1 + k, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  const BY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
  const dth = (x, y) => BY[(y & 3) * 4 + (x & 3)];

  // drawing on the native-resolution frame
  const R = (x, y, w, h, c) => { x = Math.round(x); y = Math.round(y); let x1 = x + w, y1 = y + h; if (x < 0) x = 0; if (y < 0) y = 0; if (x1 > W) x1 = W; if (y1 > H) y1 = H; for (let yy = y; yy < y1; yy++) fb.fill(c, yy * W + x, yy * W + x1); };
  const PX = (x, y, c) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) fb[y * W + x] = c; };
  const LN = (x0, y0, x1, y1, c) => { x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1); const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy; for (let n = 0; n < 2000; n++) { PX(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } } };
  const DISC = (cx0, cy0, r, c) => { for (let y = -fl(r); y <= r; y++) { const w = fl(Math.sqrt(r * r - y * y)); R(Math.round(cx0) - w, Math.round(cy0) + y, w * 2 + 1, 1, c); } };
  const POLY = (p, c) => { let y0 = 1e9, y1 = -1e9; for (const v of p) { if (v[1] < y0) y0 = v[1]; if (v[1] > y1) y1 = v[1]; } for (let y = Math.ceil(y0); y <= y1; y++) { let a = 1e9, b = -1e9; for (let i = 0; i < p.length; i++) { const s = p[i], t = p[(i + 1) % p.length]; if ((s[1] <= y && t[1] > y) || (t[1] <= y && s[1] > y)) { const x = s[0] + (y - s[1]) / (t[1] - s[1]) * (t[0] - s[0]); if (x < a) a = x; if (x > b) b = x; } } if (b >= a) R(Math.round(a), y, Math.round(b) - Math.round(a) + 1, 1, c); } };
  const SPR = (rows, x, y, map, flip) => { x = Math.round(x); y = Math.round(y); for (let j = 0; j < rows.length; j++) { const r = rows[j]; for (let i = 0; i < r.length; i++) { const c = map[r[flip ? r.length - 1 - i : i]]; if (c !== undefined) PX(x + i, y + j, c); } } };
  function glyphs() {
    if (GL) return true;
    if (!(document.fonts && document.fonts.check('11px Departure'))) return false;
    const c = document.createElement('canvas'); c.width = 96 * 8; c.height = 12;
    const g = c.getContext('2d'); g.font = '11px Departure'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
    for (let i = 32; i < 127; i++) g.fillText(String.fromCharCode(i), (i - 32) * 8, 9);
    const d = g.getImageData(0, 0, c.width, 12).data; GL = [];
    for (let i = 0; i < 95; i++) { const m = new Uint8Array(96); for (let y = 0; y < 12; y++) for (let x = 0; x < 8; x++) m[y * 8 + x] = d[(y * c.width + i * 8 + x) * 4 + 3] > 100 ? 1 : 0; GL.push(m); }
    return true;
  }
  // text in the pixel face; c may be a function of the row for per-scanline colour
  const TX = (x, y, s, c, sc, adv) => { if (!GL) return; sc = sc || 1; adv = (adv || 7) * sc; x = Math.round(x); y = Math.round(y); const f = typeof c === 'function'; for (let k = 0; k < s.length; k++) { const g = GL[s.charCodeAt(k) - 32]; if (!g || x + k * adv > W || x + k * adv + adv < 0) continue; for (let yy = 0; yy < 12; yy++) for (let xx = 0; xx < 8; xx++) if (g[yy * 8 + xx]) R(x + k * adv + xx * sc, y + yy * sc, sc, sc, f ? c(y + yy * sc) : c); } };
  const TXC = (y, s, c, sc, adv) => TX((W - s.length * (adv || 7) * (sc || 1)) / 2, y, s, c, sc, adv);
  const pad = (n, d) => String(Math.max(0, fl(n))).padStart(d, '0');

  function present(S, border) {
    const { w, h, sc } = S, ox = (VW - w * sc) >> 1, oy = (VH - h * sc) >> 1, bf = typeof border === 'function';
    for (let y = 0; y < VH; y++) {
      const row = y * VW, sy = fl((y - oy) / sc), bc = bf ? border(sy) : border;
      if (sy < 0 || sy >= h) { out.fill(bc, row, row + VW); continue; }
      if ((y - oy) % sc) { out.copyWithin(row, row - VW, row); continue; }
      out.fill(bc, row, row + ox); out.fill(bc, row + ox + w * sc, row + VW);
      let o = row + ox; const s0 = sy * w;
      if (sc === 2) for (let x = 0; x < w; x++) { const c = fb[s0 + x]; out[o++] = c; out[o++] = c; }
      else for (let x = 0; x < w; x++) { const c = fb[s0 + x]; for (let k = 0; k < sc; k++) out[o++] = c; }
    }
    cx.putImageData(img, 0, 0);
  }
  const scroller = e => ('     ' + e.name.toUpperCase() + '  ...  ' + e.sys.toUpperCase() + '  ...  ' + e.mood.toUpperCase() + '  ...  ' + e.bpm + ' BPM  ...  SEED ' + e.seedHex + '  ...  GREETINGS TO EVERYONE STILL LISTENING  ...  ARPEGGEDDON  ...');
  const overlay = (e, c, bg, y) => { if (e.idle && (e.wall * 2 | 0) % 2 === 0) { const s = 'PRESS GENERATE'; y = y == null ? H - 30 : y; R((W - s.length * 7) / 2 - 6, y, s.length * 7 + 12, 16, bg); TXC(y + 2, s, c); } };

  // ── Commodore 64: 16 fixed colours, a border you can draw in, and demo-scene staples
  const C64 = ['#000000', '#ffffff', '#68372b', '#70a4b2', '#6f3d86', '#588d43', '#352879', '#b8c76f', '#6f4f25', '#433900', '#9a6759', '#444444', '#6c6c6c', '#9ad284', '#6c5eb5', '#959595'].map(hx);
  function c64Demo(e) {
    const C = C64, ramps = [[6, 14, 3, 1, 3, 14, 6], [2, 10, 7, 1, 7, 10, 2], [9, 8, 7, 1, 7, 8, 9], [11, 12, 15, 1, 15, 12, 11]];
    const bar = y => { for (let b = 3; b >= 0; b--) { const cy = 50 + sin(e.t * 1.3 + b * 1.5) * 44 + e.kick * 5 * (b - 1.5), d = fl((y - cy + 7) / 2); if (d >= 0 && d < 7) return C[ramps[b][d]]; } return C[0]; };
    for (let y = 0; y < H; y++) fb.fill(y < 112 ? bar(y) : C[0], y * W, y * W + W);
    TXC(34, 'ARPEGGEDDON', C[0], 3); TXC(31, 'ARPEGGEDDON', C[1], 3);
    for (let i = 0; i < e.act.length; i++) for (let k = 0; k < Math.round(e.act[i] * 6); k++) R(160 - e.act.length * 12 + i * 24 + 4, 118 - k * 4, 16, 3, C[[13, 3, 7][i % 3]]);
    for (let i = 0; i < 8; i++) { const x = 160 + 130 * sin(e.t * 1.1 + i * .55), y = 134 + 16 * sin(e.t * 2.3 + i * .8); DISC(x, y, 6, C[[13, 5, 3, 14, 4, 10, 7, 15][i]]); R(x - 3, y - 4, 2, 2, C[1]); }
    const s = scroller(e), off = (e.t * 96) % (s.length * 14), cols = [1, 7, 13, 3, 14, 4, 10];
    for (let k = 0; k < 26; k++) { const i = (fl(off / 14) + k) % s.length, x = k * 14 - (off % 14); TX(x, 164 + sin(x * .035 + e.t * 4) * 9, s[i], C[cols[i % 7]], 2); }
    R(0, 196, W, 4, e.kick > .5 ? C[1] : C[6]);
    return y => (y < 112 ? bar(y) : y >= 196 && y < 200 ? (e.kick > .5 ? C[1] : C[6]) : C[0]);
  }
  function c64Maze(e) {   // 10 PRINT CHR$(205.5+RND(1)); : GOTO 10
    const C = C64, fg = e.kick > .6 ? C[1] : C[14], n = fl(e.t * 46) + 120, rows = fl(n / 40), first = Math.max(0, rows - 23);
    fb.fill(C[6]);
    for (let r = 0; r < 25; r++) for (let c = 0; c < 40; c++) {
      const idx = (first + r) * 40 + c, x = c * 8, y = r * 8;
      if (idx > n) continue;
      if (idx === n) { if ((e.wall * 3 | 0) % 2) R(x, y, 8, 8, fg); continue; }
      if (hsh(idx, e.seed) < .5) for (let k = 0; k < 8; k++) { PX(x + k, y + k, fg); PX(x + k + 1, y + k, fg); } else for (let k = 0; k < 8; k++) { PX(x + 7 - k, y + k, fg); PX(x + 6 - k, y + k, fg); }
    }
    return C[14];
  }
  function c64Load(e) {
    const C = C64, nm = e.name.replace(/\.\w+$/, '').toUpperCase().slice(0, 16);
    fb.fill(C[6]);
    const L = ['    **** ARPEGGEDDON 64 BASIC V2 ****', '', ' 64K RAM SYSTEM  38911 BASIC BYTES FREE', '', 'READY.', 'LOAD"' + nm + '",8,1', '', 'SEARCHING FOR ' + nm, 'LOADING'];
    L.forEach((s, i) => TX(0, i * 8 - 1, s, C[14], 1, 8));
    return y => C[fl(hsh(fl(y / 3), fl(e.wall * 30)) * 16)];
  }

  // ── ZX Spectrum: 8 colours x 2 brightnesses, and only two colours per 8x8 cell.
  // Scenes draw with colour numbers; clash() then enforces the attribute grid, which is where the look comes from.
  const ZX = ['#000000', '#0000d7', '#d70000', '#d700d7', '#00d700', '#00d7d7', '#d7d700', '#d7d7d7', '#000000', '#0000ff', '#ff0000', '#ff00ff', '#00ff00', '#00ffff', '#ffff00', '#ffffff'].map(hx);
  function clash() {
    const cnt = new Uint16Array(16);
    for (let cy = 0; cy < H; cy += 8) for (let cx0 = 0; cx0 < W; cx0 += 8) {
      cnt.fill(0);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) cnt[fb[(cy + y) * W + cx0 + x] & 15]++;
      let a = 0, b = -1;
      for (let i = 1; i < 16; i++) if (cnt[i] > cnt[a]) a = i;
      for (let i = 0; i < 16; i++) if (i !== a && cnt[i] && (b < 0 || cnt[i] > cnt[b])) b = i;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const j = (cy + y) * W + cx0 + x, v = fb[j] & 15; fb[j] = ZX[v === a || b < 0 ? a : b]; }
    }
  }
  const SHAPES = [
    { v: [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], e: [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]] },
    { v: [[0, -1.4, 0], [1.2, 0, 0], [0, 0, 1.2], [-1.2, 0, 0], [0, 0, -1.2], [0, 1.4, 0]], e: [[0, 1], [0, 2], [0, 3], [0, 4], [5, 1], [5, 2], [5, 3], [5, 4], [1, 2], [2, 3], [3, 4], [4, 1]] },
    { v: [[0, 0, 1.8], [-1.5, 0, -1], [1.5, 0, -1], [0, .6, -1], [0, -.4, -1], [-.5, 0, -1.4], [.5, 0, -1.4]], e: [[0, 1], [0, 2], [0, 3], [0, 4], [1, 3], [3, 2], [2, 4], [4, 1], [1, 5], [2, 6], [5, 6]] },
  ];
  function zxWire(e) {
    fb.fill(0);
    for (let i = 0; i < 50; i++) { const z = 1 - ((hsh(i, 3) + e.t * .22) % 1), x = 128 + (hsh(i, 1) - .5) * 180 / z, y = 78 + (hsh(i, 2) - .5) * 130 / z; if (y > 10 && y < 142) PX(x, y, z < .4 ? 15 : 7); }
    const sh = SHAPES[e.seed % 3], a = e.t * .9, b = e.t * .55, k = 32 + e.kick * 7, P = sh.v.map(v => { let x = v[0] * cos(a) - v[2] * sin(a), z = v[0] * sin(a) + v[2] * cos(a), y = v[1] * cos(b) - z * sin(b); z = v[1] * sin(b) + z * cos(b); const d = 4 / (4 + z); return [128 + x * k * d, 78 + y * k * d]; });
    for (const [i, j] of sh.e) LN(P[i][0], P[i][1], P[j][0], P[j][1], [13, 14, 15][(e.seed >> 2) % 3]);
    R(0, 0, 256, 8, 1); TX(0, -1, ' ARPEGGEDDON 128           ' + pad(e.t / 60, 2) + ':' + pad(e.t % 60, 2), 15, 1, 8);
    R(0, 147, 256, 1, 14);
    TX(0, 150, e.name.toUpperCase().slice(0, 32), 14, 1, 8); TX(0, 158, (e.mood + '  ' + e.bpm + ' BPM').toUpperCase(), 13, 1, 8);
    for (let i = 0; i < Math.min(3, e.act.length); i++) { TX(0, 166 + i * 8, 'ABC'[i], 7, 1, 8); for (let k2 = 0; k2 < Math.round(e.act[i] * 28); k2++) R(16 + k2 * 8, 169 + i * 8, 6, 5, k2 > 22 ? 10 : 12); }
    clash(); if (e.idle && (e.wall * 2 | 0) % 2 === 0) TXC(120, 'PRESS GENERATE', ZX[15], 1, 8); return ZX[0];
  }
  function zxPlasma(e) {
    for (let cy = 0; cy < 24; cy++) for (let cx0 = 0; cx0 < 32; cx0++) {
      const v = sin(cx0 * .3 + e.t) + sin(cy * .4 - e.t * 1.3) + sin((cx0 + cy) * .2 + e.t * .7) + sin(Math.hypot(cx0 - 16, cy - 12) * .5 - e.t * 2 - e.kick), k = fl((v + 4) / 8 * 14) % 14, pa = 1 + (k >> 1) % 7, ink = 9 + ((k >> 1) + 1) % 7;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) fb[(cy * 8 + y) * W + cx0 * 8 + x] = (k & 1) && ((x + y) & 1) ? ink : pa;
    }
    R(40, 76, 176, 40, e.kick > .5 ? 15 : 7); R(42, 78, 172, 36, 0);
    TXC(81, e.name.toUpperCase().slice(0, 20), 15, 1, 8); TXC(93, (e.mood + ' / ' + e.bpm + ' BPM').toUpperCase(), 14, 1, 8); TXC(103, 'STAGE ' + (e.si + 1), 13, 1, 8);
    clash(); return ZX[fl(e.beat) % 2 ? 1 : 0];
  }
  function zxLoad(e) {
    fb.fill(7);
    TX(0, 0, 'Program: ' + e.name.slice(0, 20), 0, 1, 8);
    const rows = fl(e.busy * 96) * 2;
    for (let y = 40; y < Math.min(H, 40 + rows); y++) for (let x = 0; x < W; x++) if (hsh(x >> 1, y >> 1) < .35 + .3 * sin(x * .05) * sin(y * .07)) fb[y * W + x] = 0;
    clash();
    const data = e.busy > .15;
    return y => { const v = hsh(fl(y / (data ? 2 + hsh(fl(y / 9), fl(e.wall * 40)) * 5 : 9) + e.wall * 37), 5) < .5; return data ? (v ? ZX[6] : ZX[1]) : (v ? ZX[2] : ZX[5]); };
  }

  // ── NES: a side-scroller attract mode in 2C02 colours, 16-pixel tiles
  const N = {}; for (const [k, v] of Object.entries({ k: '#000000', w: '#fcfcfc', sky: '#3cbcfc', sky2: '#6888fc', g1: '#00a800', g2: '#b8f818', g3: '#005800', br: '#e45c10', bd: '#881400', tan: '#fca044', red: '#f83800', yel: '#f8b800', blu: '#0058f8', nav: '#0000bc', gr: '#7c7c7c', lg: '#bcbcbc', pur: '#940084', pnk: '#d800cc', cy: '#00e8d8', dusk: '#f87858', dk: '#503000' })) N[k] = hx(v);
  const NTH = [
    { sky: N.sky, hill: N.g1, hi: N.g2, gr: N.br, gd: N.bd, top: N.g1, cl: N.w, cs: N.sky2, stars: 0 },
    { sky: N.dusk, hill: N.pur, hi: N.pnk, gr: N.br, gd: N.bd, top: N.yel, cl: N.tan, cs: N.red, stars: 0 },
    { sky: N.k, hill: N.nav, hi: N.blu, gr: N.gr, gd: N.k, top: N.cy, cl: N.gr, cs: N.nav, stars: 1 },
    { sky: N.nav, hill: N.k, hi: N.gr, gr: N.pur, gd: N.k, top: N.pnk, cl: N.blu, cs: N.k, stars: 1 },
  ];
  const BOT = ['....HHHHHH....', '...HHHHHHHH...', '...HWWHHWWH...', '...HWKHHWKH...', '...HHHHHHHH...', '....HHMMHH....', '..BBBBBBBBBB..', '.BBYBBBBBBYBB.', '.BB.BBBBBB.BB.', '.HH.BBBBBB.HH.', '....BBBBBB....'];
  const LEGS = [['....BB..BB....', '....BB..BB....', '...KKK..KKK...'], ['....BB.BB.....', '...BB...BB....', '..KKK....KKK..'], ['...BB....BB...', '..BB......BB..', '.KKK......KKK.']];
  // ── Game Boy: four greens, 16-pixel tiles, a map seen from above and a dialogue box
  const GB = ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'].map(hx);
  const SHIP = ['....0000000.....', '..00222222200...', '.0222333322220..', '0222333333222200', '0222222222222220', '.00222222222200.', '...0000000000...', '....0.0000.0....', '....01111110....', '.....000000.....'];
  function gbWorld(e) {
    const G = GB, DIR = [[1, 0], [0, 1], [1, 1], [1, -1], [1, 0], [0, -1]], seg = fl(e.beat / 8);
    let camx = 4000, camy = 4000, d = DIR[0];
    for (let s = 0; s <= seg; s++) { d = DIR[fl(hsh(s, e.seed) * 6)]; const len = s < seg ? 8 : e.beat - seg * 8; camx += d[0] * len * 12; camy += d[1] * len * 12; }
    const ox = fl(camx) - 80, oy = fl(camy) - 56, kind = (tx, ty) => { const n = vn(tx / 4, ty / 4, e.seed % 97); return n < .36 ? 0 : n > .64 ? 2 : 1; };
    for (let y = 0; y < 112; y++) for (let x = 0; x < 160; x++) {
      const wx = x + ox, wy = y + oy, tx = wx >> 4, ty = wy >> 4, lx = wx & 15, ly = wy & 15, k = kind(tx, ty);
      let c;
      if (k === 0) c = ((ly + (e.t * 4 | 0) + (lx >> 2)) % 6 === 0 && (lx + tx * 5) % 8 < 5) ? G[3] : G[2];
      else if (k === 2) { const dd = (lx - 8) * (lx - 8) + (ly - 7) * (ly - 7); c = dd < 38 ? (dd < 14 && lx < 9 && ly < 8 ? G[2] : G[1]) : (lx > 6 && lx < 10 && ly > 11 ? G[0] : (dd < 52 ? G[0] : G[3])); }
      else { const f = hsh(tx, ty + 77) < .1; c = f && Math.abs(lx - 8) + Math.abs(ly - 8) < 3 ? (lx === 8 && ly === 8 ? G[3] : G[1]) : ((lx * 7 + ly * 13 + tx * 3) % 11 === 0 ? G[2] : G[3]); if (kind(tx, ty + 1) === 0 && ly > 13) c = G[1]; }
      fb[y * W + x] = c;
    }
    const bob = Math.round(sin(e.beat * PI) * 2);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 14; x++) if (((x + y) & 1) && Math.abs(x - 6.5) / 7 + Math.abs(y - 2) / 2.6 < 1) PX(73 + x, 74 + y, G[0]);
    SPR(SHIP, 72, 46 + bob, { 0: G[0], 1: G[1], 2: G[2], 3: G[3] }, d[0] < 0);
    if ((e.wall * 16 | 0) % 2) R(d[0] < 0 ? 88 : 68, 50 + bob, 4, 1, G[0]);
    R(0, 112, 160, 32, G[3]); R(2, 114, 156, 28, G[0]); R(4, 116, 152, 24, G[3]);
    const l1 = e.name.slice(0, 20), l2 = (e.mood + ', ' + e.bpm + ' bpm').slice(0, 20), sh = e.idle ? 99 : fl((e.beat % 32) * 3);
    TX(8, 116, l1.slice(0, sh), G[0]); TX(8, 127, l2.slice(0, Math.max(0, sh - l1.length)), G[1]);
    if ((e.wall * 2 | 0) % 2) R(146, 134, 5, 3, G[0]);
    if (e.idle && (e.wall * 2 | 0) % 2 === 0) { R(24, 20, 112, 16, G[0]); TXC(22, 'PRESS GENERATE', G[3]); }
    return GB[3];
  }

  // ── Amiga: 12-bit colour, copper gradients down the screen, bobs, a filled vector cube, a sine scroller
  const AMI = [[[0, 0, 40], [80, 0, 160], [255, 120, 0]], [[0, 16, 48], [0, 96, 160], [160, 255, 220]], [[32, 0, 32], [176, 16, 96], [255, 208, 64]], [[0, 0, 0], [16, 32, 96], [96, 160, 255]]];
  function amiCopper(e) {
    const sk = AMI[e.seed % 4], cop = y => ramp(sk, y / H);
    for (let y = 0; y < H; y++) { let c = cop(y); for (let b = 0; b < 2; b++) { const d = Math.abs(y - (46 + sin(e.t * 1.6 + b * 2.2) * 26)); if (d < 9) c = mix3(c, [255, 255, 255], (1 - d / 9) * .7); } fb.fill(qz(c, 4), y * W, y * W + W); }
    for (let i = 0; i < 70; i++) { const l = i % 3, x = ((hsh(i, 1) * 320 - e.t * (14 + l * 22)) % 320 + 320) % 320, y = hsh(i, 2) * 200; PX(x, y, qz([110 + l * 70, 110 + l * 70, 130 + l * 60], 4)); }
    TXC(33, 'ARPEGGEDDON', qz([0, 0, 64], 4), 3); TXC(30, 'ARPEGGEDDON', y => qz(ramp([[255, 255, 255], [255, 240, 120], [255, 140, 40]], (y - 30) / 34), 4), 3);
    const a = e.t * .8, b = e.t * 1.1, c2 = e.t * .5, k = 30 + e.kick * 6, V = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map(v => { let x = v[0] * cos(a) - v[2] * sin(a), z = v[0] * sin(a) + v[2] * cos(a), y = v[1] * cos(b) - z * sin(b); z = v[1] * sin(b) + z * cos(b); const x2 = x * cos(c2) - y * sin(c2); y = x * sin(c2) + y * cos(c2); const d = 5 / (5 + z); return [160 + x2 * k * d, 128 + y * k * d, z]; });
    const bobs = (front) => { for (let i = 0; i < 6; i++) { const ph = e.t * 1.4 + i * PI / 3, z = cos(ph); if ((z > 0) !== front) continue; const x = 160 + 120 * sin(ph), y = 128 + 14 * z + 6 * sin(e.t * 3 + i), r = 7 + z * 2, col = ramp([[255, 64, 64], [255, 200, 64], [64, 220, 255]], i / 6); DISC(x, y, r, qz(mix3(col, [0, 0, 0], .45), 4)); DISC(x - 1, y - 1, r - 2, qz(col, 4)); DISC(x - 2, y - 3, 1.5, qz([255, 255, 255], 4)); } };
    bobs(false);
    const hue = [[[64, 96, 255], [32, 48, 160], [16, 24, 96]], [[255, 96, 64], [176, 48, 32], [96, 24, 16]], [[96, 255, 128], [48, 160, 64], [16, 96, 32]]][(e.seed >> 2) % 3];
    [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [4, 5, 1, 0], [3, 2, 6, 7]].forEach((f, i) => { const p = f.map(j => V[j]), nz = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]); if (nz > 0) POLY(p, qz(hue[i >> 1], 4)); });
    bobs(true);
    const s = scroller(e), off = (e.t * 110) % (s.length * 14);
    for (let k2 = 0; k2 < 26; k2++) { const i = (fl(off / 14) + k2) % s.length, x = k2 * 14 - (off % 14), y0 = 196 + sin(x * .03 + e.t * 3.5) * 10; TX(x, y0, s[i], y => qz(ramp([[255, 255, 255], [120, 220, 255], [80, 80, 255]], (y - y0) / 24), 4), 2); }
    overlay(e, hx('#ffffff'), hx('#000022')); return qz(sk[0], 4);
  }
  function amiRoto(e) {
    const a = e.t * .5, z = 1.3 + sin(e.t * .7) * .8, ca = cos(a) * z, sa = sin(a) * z, ox = sin(e.t * .3) * 200, oy = e.t * 60, pal = [];
    const sk = AMI[(e.seed >> 1) % 4];
    for (let i = 0; i < 16; i++) pal.push(qz(ramp([sk[0], sk[1], sk[2], [255, 255, 255]], ((i + e.t * 4) % 16) / 16), 4));
    for (let y = 0; y < H; y++) { let u = -160 * ca - (y - 120) * sa + ox, v = -160 * sa + (y - 120) * ca + oy; const o = y * W; for (let x = 0; x < W; x++) { fb[o + x] = pal[((u >> 4) ^ (v >> 4)) & 15]; u += ca; v += sa; } }
    R(0, 196, W, 36, qz([0, 0, 24], 4));
    const s = scroller(e), off = (e.t * 110) % (s.length * 14);
    for (let k2 = 0; k2 < 26; k2++) { const i = (fl(off / 14) + k2) % s.length, x = k2 * 14 - (off % 14); TX(x, 202, s[i], y => qz(ramp([[255, 255, 255], [255, 200, 80], [255, 80, 40]], (y - 202) / 24), 4), 2); }
    overlay(e, hx('#ffffff'), hx('#000022')); return qz([0, 0, 24], 4);
  }

  // ── SNES: Mode 7. One flat map, scaled and rotated per scanline into a floor.
  const SN = [
    { sky: [[24, 72, 200], [160, 216, 248]], a: [56, 168, 72], b: [40, 136, 64], road: [200, 184, 144], water: [40, 104, 216], mt: [72, 96, 168] },
    { sky: [[48, 16, 96], [248, 136, 64]], a: [168, 88, 120], b: [136, 64, 112], road: [248, 208, 128], water: [88, 40, 136], mt: [72, 24, 88] },
    { sky: [[0, 0, 24], [32, 56, 120]], a: [24, 88, 104], b: [16, 64, 88], road: [136, 160, 200], water: [8, 24, 80], mt: [8, 16, 48] },
    { sky: [[96, 144, 216], [232, 240, 248]], a: [232, 240, 248], b: [200, 216, 240], road: [144, 160, 192], water: [88, 168, 232], mt: [160, 176, 216] },
  ];
  function snesMode7(e) {
    const T = SN[e.seed % 4], hz = 92, sp = 240 * e.bpm / 120;
    let ang = 0, px = 0, py = 0;
    for (let s = 0, n = Math.min(4000, fl(e.t * 10)); s <= n; s++) { const tt = s < n ? .1 : e.t - n * .1; ang = sin(s * .1 * .21) * 1.3 + sin(s * .1 * .083) * 2; px += cos(ang) * sp * tt; py += sin(ang) * sp * tt; }
    const turn = cos(e.t * .21) * .21 * 1.3 + cos(e.t * .083) * .083 * 2;
    for (let y = 0; y <= hz; y++) fb.fill(qz(ramp(T.sky, y / hz), 5), y * W, y * W + W);
    DISC(128 + ((1.2 - ang) * 160 % 512 + 512) % 512 - 128, 40, 13, qz(mix3(T.sky[1], [255, 255, 255], .7), 5));
    for (let x = 0; x < W; x++) { const mx = x + ang * 163, h = 12 + 9 * sin(mx * .043) + 6 * sin(mx * .11 + 1) + 4 * sin(mx * .27); R(x, hz - h, 1, h + 1, qz(mix3(T.mt, T.sky[1], .35), 5)); }
    const fx = cos(ang), fy = sin(ang), hor = T.sky[1];
    for (let y = hz + 1; y < H; y++) {
      const d = y - hz, dep = 2600 / d, fog = Math.max(0, 1 - d / 46) * .85, o = y * W, stx = -fy * dep / 150, sty = fx * dep / 150;
      let wx = px + fx * dep - 128 * stx, wy = py + fy * dep - 128 * sty;
      for (let x = 0; x < W; x++) {
        const tx = fl(wx / 32), ty = fl(wy / 32); let c;
        if ((tx & 7) === 0 || (ty & 7) === 0) { const v = (tx & 7) === 0, across = ((v ? wx : wy) % 32 + 32) % 32, along = fl((v ? wy : wx) / 16); c = Math.abs(across - 16) < 2 && (along & 1) ? [255, 255, 255] : T.road; }
        else if (vn(tx / 6, ty / 6, e.seed % 53) < .34) c = ((tx + ty + fl(e.t * 3)) & 3) === 0 ? mix3(T.water, [255, 255, 255], .25) : T.water;
        else c = (tx + ty) & 1 ? T.a : T.b;
        fb[o + x] = qz(fog ? mix3(c, hor, fog) : c, 5); wx += stx; wy += sty;
      }
    }
    const bx = 128 + turn * 60, by = 176 + sin(e.beat * PI) * 3, bank = Math.round(turn * 10);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 28; x++) if (((x + y) & 1) && Math.abs(x - 14) / 14 + Math.abs(y - 2) / 2.6 < 1) PX(bx - 14 + x, 206 + y, qz([0, 0, 0], 5));
    POLY([[bx - 16, by + 4 - bank], [bx, by - 7], [bx + 16, by + 4 + bank], [bx, by + 7]], qz([216, 56, 56], 5)); POLY([[bx - 7, by + 1 - bank / 2], [bx, by - 5], [bx + 7, by + 1 + bank / 2], [bx, by + 3]], qz([248, 248, 248], 5)); POLY([[bx - 3, by - 1], [bx, by - 4], [bx + 3, by - 1], [bx, by + 1]], qz([64, 160, 248], 5));
    if ((e.wall * 20 | 0) % 2) R(bx - 2, by + 7, 4, 3 + e.kick * 5, qz([248, 200, 64], 5));
    TX(9, 9, e.name.toUpperCase().slice(0, 24), qz([0, 0, 0], 5)); TX(8, 8, e.name.toUpperCase().slice(0, 24), qz([248, 248, 248], 5));
    TX(8, 19, 'LAP ' + (e.si + 1) + '   ' + pad(e.t / 60, 1) + "'" + pad(e.t % 60, 2) + '"' + pad((e.t % 1) * 100, 2), qz([248, 232, 96], 5));
    overlay(e, qz([255, 255, 255], 5), qz([0, 0, 0], 5)); return qz([0, 0, 0], 5);
  }

  // ── Mega Drive: 9-bit colour, layers of parallax, line scroll on the ground
  const MD = [
    { sky: [[32, 96, 224], [160, 224, 255]], sun: [255, 255, 224], mt: [96, 128, 224], hill: [[32, 160, 64], [64, 192, 64]], gr: [[160, 96, 32], [224, 160, 64]] },
    { sky: [[64, 0, 96], [255, 128, 32]], sun: [255, 224, 96], mt: [128, 32, 128], hill: [[96, 32, 96], [160, 64, 96]], gr: [[64, 32, 96], [128, 64, 128]] },
    { sky: [[0, 0, 32], [32, 32, 128]], sun: [224, 224, 255], mt: [32, 32, 96], hill: [[0, 64, 96], [0, 96, 128]], gr: [[32, 32, 64], [64, 64, 128]] },
  ];
  function genPar(e) {
    const T = MD[e.seed % 3], sx = e.beat * 64;
    for (let y = 0; y < 176; y++) fb.fill(qz(ramp(T.sky, y / 176), 3), y * W, y * W + W);
    DISC(236, 52, 18, qz(T.sun, 3));
    for (let y = 24; y < 84; y++) for (let x = 0; x < W; x++) { const n = vn((x + sx * .12) / 46, y / 11, 4); if (n > .6 + Math.abs(y - 54) / 110) fb[y * W + x] = qz(n > .7 ? [255, 255, 255] : mix3(T.sky[1], [255, 255, 255], .5), 3); }
    for (let x = 0; x < W; x++) {
      const m = x + sx * .3, mh = 50 + 30 * Math.abs(sin(m * .017)) + 14 * Math.abs(sin(m * .041 + 1)); R(x, 176 - mh, 1, mh, qz(T.mt, 3)); if (mh > 62) R(x, 176 - mh, 1, Math.min(8, mh - 62), qz(mix3(T.mt, [255, 255, 255], .7), 3));
      const h = x + sx * .6, hh = 26 + 14 * sin(h * .023) + 6 * sin(h * .061); for (let y = 176 - hh; y < 176; y++) PX(x, y, qz(T.hill[((fl(h / 8) + fl(y / 8)) & 1)], 3)); PX(x, 176 - hh, qz(mix3(T.hill[1], [255, 255, 255], .5), 3));
    }
    for (let y = 176; y < H; y++) { const k = (y - 176) / 48, w = 14 + k * 30, sp = 1 + k * 3, o = y * W, band = fl((y - 176) / (6 + k * 8)); for (let x = 0; x < W; x++) fb[o + x] = qz(T.gr[(fl((x - 160) / w * 1 + sx * sp / w) + band) & 1], 3); }
    R(0, 176, W, 2, qz(mix3(T.hill[1], [255, 255, 255], .4), 3));
    const bx = 88 + sin(e.t * .7) * 16, by = 140 + sin(e.beat * PI) * 4;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 36; x++) if ((x + y) & 1) PX(bx - 4 + x, 196 + y, qz([0, 0, 0], 3));
    POLY([[bx - 6, by + 2], [bx + 8, by - 8], [bx + 34, by + 2], [bx + 30, by + 8], [bx - 2, by + 8]], qz([224, 32, 32], 3)); POLY([[bx + 10, by - 5], [bx + 20, by - 4], [bx + 26, by + 1], [bx + 8, by + 1]], qz([160, 224, 255], 3)); R(bx - 2, by + 6, 30, 2, qz([255, 255, 255], 3));
    R(bx - 8 - e.kick * 14 - ((e.wall * 30 | 0) % 2) * 4, by + 2, 8 + e.kick * 14, 4, qz([255, 224, 64], 3)); R(bx - 6, by + 3, 4, 2, qz([255, 255, 255], 3));
    for (let k = fl(sx * 4 / 220) - 1; k < fl(sx * 4 / 220) + 3; k++) { const x = k * 220 - sx * 4 + 300; R(x, 118, 6, 82, qz([32, 32, 32], 3)); R(x - 10, 110, 26, 12, qz([224, 64, 32], 3)); R(x - 7, 113, 20, 6, qz([255, 255, 255], 3)); }
    TX(9, 9, 'ZONE ' + (e.si + 1), qz([0, 0, 0], 3)); TX(8, 8, 'ZONE ' + (e.si + 1), qz([255, 224, 64], 3));
    TX(9, 20, pad(e.bpm * 2.4, 3) + ' KM/H', qz([0, 0, 0], 3)); TX(8, 19, pad(e.bpm * 2.4, 3) + ' KM/H', qz([255, 255, 255], 3));
    TX(W - 8 - e.name.length * 7 + 1, 9, e.name.toUpperCase(), qz([0, 0, 0], 3)); TX(W - 8 - e.name.length * 7, 8, e.name.toUpperCase(), qz([255, 255, 255], 3));
    overlay(e, qz([255, 255, 255], 3), qz([0, 0, 0], 3)); return qz([0, 0, 0], 3);
  }

  // ── PC Engine: a vertical shooter's attract mode. Everything is a function of the beat.
  const FIGHTER = ['......WW......', '......WW......', '.....WCCW.....', '.....WCCW.....', '....WWWWWW....', '.R..WWWWWW..R.', '.R.WWWBBWWW.R.', 'RWWWWWBBWWWWWR', 'RWWWWWWWWWWWWR', 'R.WW.WWWW.WW.R', '....OO..OO....'];
  const FOE = [['..M......M..', '...M....M...', '..MMMMMMMM..', '.MM.MMMM.MM.', 'MMMMMMMMMMMM', 'M.MMMMMMMM.M', 'M.M......M.M', '...MM..MM...'], ['..M......M..', 'M..M....M..M', 'M.MMMMMMMM.M', 'MMM.MMMM.MMM', 'MMMMMMMMMMMM', '.MMMMMMMMMM.', '..M......M..', '.M........M.']];
  function loading(e, fg, bg) { fb.fill(bg); TXC(H / 2 - 16, 'NOW LOADING', fg); R(W / 2 - 50, H / 2, 100, 6, fg); R(W / 2 - 49, H / 2 + 1, 98, 4, bg); R(W / 2 - 49, H / 2 + 1, 98 * e.busy, 4, fg); return bg; }

  /*SCENES2*/
  const SCENES = { c64: [c64Demo, c64Maze, c64Petscii, c64Sid], zx: [zxWire, zxPlasma, zxIso, zxTunnel], nes: [nesPlat, nesRoad, nesBricks], gb: [gbWorld, gbBlocks, gbBattle], amiga: [amiCopper, amiRoto, amiTunnel, amiDots], snes: [snesMode7, snesWater, snesPoly], genesis: [genPar, genCity, genSea], pce: [pceShmup, pceCloud, pceWarp] };
  let lastPick = null;
  function draw(canvas, e) {
    if (!cx) { cx = canvas.getContext('2d'); img = cx.createImageData(VW, VH); out = new Uint32Array(img.data.buffer); }
    if (sysId !== e.chip) { sysId = e.chip; W = SYS[sysId].w; H = SYS[sysId].h; fb = new Uint32Array(W * H); }
    glyphs();
    let border;
    if (e.busy != null) border = sysId === 'c64' ? c64Load(e) : sysId === 'zx' ? zxLoad(e) : sysId === 'gb' ? loading(e, GB[0], GB[3]) : loading(e, hx('#ffffff'), hx('#000000'));
    else {
      const list = SCENES[sysId], pk = pickScene(e, list.length);
      lastPick = { sys: sysId, idx: pk.idx, n: list.length, name: list[pk.idx].name, k: pk.k };
      border = list[pk.idx](e);
      if (sysId === 'c64' && e.idle) overlay(e, C64[1], C64[6], 116);
      transition(TRANS[sysId], pk.k);
    }
    present(SYS[sysId], border);
  }
  return { draw, SYS, SCENES, sims: SIMS, skip: () => { skip++; skipAt = performance.now() / 1000; }, pin: i => { pinned = i; }, get current() { return lastPick; } };
})();
