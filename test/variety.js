// How different are tracks that share a system + temperature but not a seed?
const path = require('path');
const E = require(path.resolve(process.argv[2] || 'dist/engine.js'));
const chips = ['nes', 'c64', 'snes', 'genesis'], moods = ['happy', 'chill', 'boss', 'sad', 'euphoric'], SEEDS = 10;
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), x = re[i + k + len / 2] * c - im[i + k + len / 2] * s, y = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - x; im[i + k + len / 2] = im[i + k] - y; re[i + k] += x; im[i + k] += y; } } }
function ltas(r) { const N = 4096, bands = new Float64Array(20); let cnt = 0;
  for (let o = r.sr * 8; o + N < r.L.length - r.sr * 4; o += 30000) { const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = (r.L[o + i] + r.R[o + i]) * .5 * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fft(re, im);
    for (let k = 4; k < N / 2; k++) { const f = k * r.sr / N; if (f > 12000) break; const b = Math.min(19, Math.floor(20 * Math.log(f / 43) / Math.log(12000 / 43))); bands[b] += re[k] * re[k] + im[k] * im[k]; } cnt++; }
  return Array.from(bands, v => 10 * Math.log10(v / cnt + 1e-9)); }
const strip = i => JSON.stringify(i, (k, v) => (v && v.buffer) || k === 'smp' || k === 'vib' ? (k === 'smp' ? v.d.length + ':' + v.bf.toFixed(0) : k === 'vib' ? undefined : 'tbl' + v.length + ':' + v[3].toFixed(2)) : typeof v === 'number' ? +v.toFixed(2) : v);
const tot = { form: 0, lead: 0, rhythm: 0, drums: 0, bass: 0, jac: 0, ltas: 0, bpmSpan: 0, n: 0 };
for (const c of chips) for (const m of moods) {
  const S = [], sp = [];
  for (let s = 0; s < SEEDS; s++) { const song = E.compose(c, m, 1000 + s * 7919, process.argv[3] ? { variety: +process.argv[3] } : undefined); S.push(song); if (s < 6) sp.push(ltas(E.renderSync(song))); }
  const uniq = f => new Set(S.map(f)).size;
  const BS = s => s.BS || 16;
  const secOf = (s, n) => s.sections.find(x => x.name === n) || s.sections.find(x => x.lead);
  const onsets = s => { const sec = secOf(s, 'A'), s0 = sec.b0 * BS(s); return s.abstract.lead.filter(n => n.s >= s0 && n.s < s0 + 2 * BS(s)).map(n => n.s - s0); };
  const barSig = (s, tr, f) => { const sec = secOf(s, 'B'), s0 = sec.b0 * BS(s); return s.abstract[tr].filter(n => n.s >= s0 && n.s < s0 + BS(s)).map(f).join(','); };
  let jac = 0, pairs = 0, ld = 0, lp = 0;
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const A = new Set(onsets(S[i])), B = new Set(onsets(S[j])); let x = 0; for (const v of A) if (B.has(v)) x++; jac += x / (A.size + B.size - x || 1); pairs++; }
  for (let i = 0; i < sp.length; i++) for (let j = i + 1; j < sp.length; j++) { let d = 0; const mi = sp[i].reduce((p, q) => p + q) / 20, mj = sp[j].reduce((p, q) => p + q) / 20; for (let b = 0; b < 20; b++) d += Math.abs((sp[i][b] - mi) - (sp[j][b] - mj)); ld += d / 20; lp++; }
  const row = { form: uniq(s => s.sections.map(x => x.name + x.bars).join(' ') + (s.BS || 16)), lead: uniq(s => strip(s.voices[0].ev[0].i)), rhythm: uniq(s => onsets(s).join(',')), drums: uniq(s => barSig(s, 'drums', n => n.s % BS(s) + n.k)), bass: uniq(s => barSig(s, 'bass', n => n.s % BS(s) + ':' + n.len)), jac: jac / pairs, ltas: ld / lp, bpmSpan: Math.max(...S.map(s => s.bpm)) - Math.min(...S.map(s => s.bpm)) };
  for (const k in row) tot[k] += row[k]; tot.n++;
}
const a = k => (tot[k] / tot.n).toFixed(k === 'jac' || k === 'ltas' ? 2 : 1);
console.log(`per system+temperature, across ${SEEDS} seeds (avg of ${tot.n} combos):`);
console.log(`  distinct song forms        ${a('form')} / ${SEEDS}`);
console.log(`  distinct lead instruments  ${a('lead')} / ${SEEDS}`);
console.log(`  distinct opening rhythms   ${a('rhythm')} / ${SEEDS}`);
console.log(`  distinct chorus drum bars  ${a('drums')} / ${SEEDS}`);
console.log(`  distinct chorus bass bars  ${a('bass')} / ${SEEDS}`);
console.log(`  melody rhythm overlap      ${a('jac')}  (1 = identical, lower = more varied)`);
console.log(`  spectrum difference        ${a('ltas')} dB (higher = more varied timbre/mix)`);
