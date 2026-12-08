// rough spectral balance per chip: share of energy per band, from a 30 s slice of a chorus
const E = require('../dist/engine.js');
const mood = process.argv[2] || 'happy';
const edges = [150, 600, 2500, 8000];
for (const c of Object.keys(E.CHIPS)) {
  const song = E.compose(c, mood, 42), r = E.renderSync(song), sr = r.sr;
  const sec = song.sections.find(s => s.name === 'B'), a = Math.round(song.F(sec.b0 * 16) / song.fps * sr), n = Math.min(r.L.length - a, sr * 12);
  const e = [0, 0, 0, 0, 0]; let lp = [0, 0, 0, 0], side = 0, mid = 0, pk = 0, sq = 0;
  for (let i = a; i < a + n; i++) {
    const m = (r.L[i] + r.R[i]) / 2, sd = (r.L[i] - r.R[i]) / 2; mid += m * m; side += sd * sd; pk = Math.max(pk, Math.abs(m)); sq += m * m;
    let x = m, prev = 0;
    for (let k = 3; k >= 0; k--) { const kk = 1 - Math.exp(-2 * Math.PI * edges[k] / sr); lp[k] += kk * (x - lp[k]); const hi = x - lp[k]; e[k + 1] += hi * hi; x = lp[k]; }
    e[0] += x * x;
  }
  const t = e.reduce((p, q) => p + q, 0);
  console.log(c.padEnd(8), 'bands <150|600|2.5k|8k|>8k:', e.map(v => String(Math.round(100 * v / t)).padStart(3)).join(' '), ' width', (Math.sqrt(side / mid) || 0).toFixed(2), ' crest', (pk / Math.sqrt(sq / n)).toFixed(1));
}
