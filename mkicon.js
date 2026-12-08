const zlib = require('zlib'), fs = require('fs');
const P = ['#120c26', '#352879', '#6f3d86', '#d868b8', '#f8a060', '#ffe9b8'].map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const B = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map(r => r.map(v => (v + .5) / 16));
const N = 32, S = 8, W = N * S, px = Buffer.alloc(W * W * 4);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  let v, a = 255; const hz = 21, dx = x - 15.5, dy = y - 15, dd = dx * dx + dy * dy;
  if (y < hz) { v = .1 + .55 * Math.pow(y / hz, 1.5); if (dd < 81) v = (dy > 0 && y % 3 === 0) ? v : 1; }
  else { const gy = (y - hz) / (N - hz), z = 1 / (gy + .08), u = dx * z * .12, w = z * .8; v = (Math.abs(u - Math.round(u)) < .06 * z || w - Math.floor(w) < .2) ? .8 : .05; }
  const cx = Math.min(x, N - 1 - x), cy = Math.min(y, N - 1 - y);
  if (cx + cy < 3) a = 0;
  let col = P[Math.min(5, Math.floor(v * 5) + (v * 5 - Math.floor(v * 5) > B[y & 3][x & 3] ? 1 : 0))];
  if (a && (cx === 0 || cy === 0 || cx + cy === 3)) col = [10, 8, 20];
  for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) { const j = ((y * S + yy) * W + x * S + xx) * 4; px[j] = col[0]; px[j + 1] = col[1]; px[j + 2] = col[2]; px[j + 3] = a; }
}
const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
const raw = Buffer.alloc((W * 4 + 1) * W); for (let y = 0; y < W; y++) px.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(W, 4); ihdr[8] = 8; ihdr[9] = 6;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
fs.writeFileSync('shell/icon.png', png);
const ico = Buffer.alloc(22); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4); ico[6] = 0; ico[7] = 0; ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12); ico.writeUInt32LE(png.length, 14); ico.writeUInt32LE(22, 18);
fs.writeFileSync('shell/icon.ico', Buffer.concat([ico, png]));
