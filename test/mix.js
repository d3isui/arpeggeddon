// level of each voice while it is sounding, in dB relative to the lead voice
const path = require('path');
const E = require(path.resolve(process.argv[2] || 'dist/engine.js'));
const LEAD = { c64: 0, nes: 0, gb: 0, amiga: 3, snes: 0, genesis: 0, zx: 0, pce: 0 };
for (const c of Object.keys(E.CHIPS)) {
  const acc = {}; let names = null;
  for (const m of ['happy', 'chill', 'boss', 'sad']) for (const seed of [11, 222]) {
    const song = E.compose(c, m, seed), all = song.voices; names = names || all.map(v => v.name);
    const raw = all.map((v, i) => { song.voices = all.map((x, j) => j === i ? x : Object.assign({}, x, { ev: [], st: null })); const r = E.renderSync(song); return r.rms / r.gain; });
    song.voices = all;
    let li = LEAD[c]; if (c === 'gb' && !(all[0].ev[0] && all[0].ev[0].i.vib)) li = 2;
    raw.forEach((x, i) => { if (x > 1e-5 && raw[li] > 1e-5) { const k = c === 'gb' && li === 2 ? [2, 1, 0, 3][i] : i; (acc[k] = acc[k] || []).push(20 * Math.log10(x / raw[li])); } });
  }
  console.log(c.padEnd(8), names.map((n, i) => n + ' ' + (acc[i] ? (acc[i].reduce((a, b) => a + b) / acc[i].length).toFixed(1) : ' -')).join(' | '));
}
