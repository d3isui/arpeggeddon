// Competence and cohesion checks on the composed music, independent of how it is rendered.
// usage: node test/quality.js <engine> <seeds per combo> <variety 1-10 | ->
const path = require('path');
const E = require(path.resolve(process.argv[2] || 'dist/engine.js'));
const N = +process.argv[3] || 10, V = process.argv[4] && process.argv[4] !== '-' ? { variety: +process.argv[4] } : undefined;
const MODES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixo: [0, 2, 4, 5, 7, 9, 10], harm: [0, 2, 3, 5, 7, 8, 11], phrydom: [0, 1, 4, 5, 7, 8, 10] };
const T = {}; const add = (k, num, den) => { T[k] = T[k] || [0, 0]; T[k][0] += num; T[k][1] += den; };
const jac = (a, b) => { let x = 0; for (const v of a) if (b.has(v)) x++; return (a.size + b.size - x) ? x / (a.size + b.size - x) : 1; };
let songs = 0, top = 0;
for (const c of ['nes', 'snes', 'amiga']) for (const m of Object.keys(E.MOODS)) for (let s = 0; s < N; s++) {
  const g = E.compose(c, m, 500 + s * 6151 + m.length * 13, V); songs++;
  const BS = g.BS || 16, stepSec = 15 / g.bpm, bySec = new Map();
  let hi = 0;
  for (const n of g.abstract.lead) { if (n.sec.final) continue; if (!bySec.has(n.sec)) bySec.set(n.sec, []); bySec.get(n.sec).push(n); hi = Math.max(hi, n.p); }
  top += hi; add('songs whose lead goes above D6', hi > 86 ? 1 : 0, 1);
  const slotR = {};
  for (const [sec, L] of bySec) {
    const tonic = g.tonicPc + sec.tr, chordOf = n => sec.prog[Math.floor((Math.floor(n.s / BS) - sec.b0) * (sec.hr || 1)) % sec.prog.length];
    const isCT = n => { const ch = chordOf(n), pc = ((n.p - tonic) % 12 + 12) % 12; return ch.pcs.includes(pc) || (ch.sev != null && pc === (ch.r + ch.sev) % 12); };
    let sounding = 0, run = 0, worstRun = 0;
    L.forEach((n, i) => {
      const nx = L[i + 1], joined = nx && nx.s - (n.s + n.len) <= 2, strong = (n.s % 4 === 0 && n.len >= 2) || n.len >= 4;
      if (strong) add('strong notes on a chord tone', isCT(n) ? 1 : 0, 1);
      if (!isCT(n) && n.len * stepSec >= .17) add('non-chord notes left hanging or by leap', joined && Math.abs(nx.p - n.p) <= 2 ? 0 : 1, 1);
      if (joined) { const d = Math.abs(nx.p - n.p); add('awkward leaps (tritone, seventh, over an octave)', d === 6 || d === 10 || d === 11 || d > 12 ? 1 : 0, 1); add('steps and small skips (up to a third)', d <= 4 ? 1 : 0, 1); }
      sounding += n.len; run = joined && n.len < 6 ? run + n.len : 0; worstRun = Math.max(worstRun, run);
    });
    add('longest run with no rest or held note (beats)', worstRun / 4, 1);
    if (sec.bars === 8) {
      const slot = k => new Set(L.filter(n => n.s >= (sec.b0 + k * 2) * BS && n.s < (sec.b0 + k * 2 + 2) * BS).map(n => n.s - (sec.b0 + k * 2) * BS));
      const first = k => new Set([...slot(k)].filter(x => x < BS));
      add('phrases that restate the opening idea', (jac(first(0), first(1)) >= .8 ? 1 : 0) + (jac(first(0), first(2)) >= .8 ? 1 : 0), 2);
      const pk = L.reduce((a, n) => n.p > a.p ? n : a, L[0]); add('sections peaking in their second half', pk.s >= (sec.b0 + 4) * BS ? 1 : 0, 1);
      const last = L[L.length - 1]; add('sections ending on the home note', ((last.p - tonic) % 12 + 12) % 12 === sec.prog[(sec.bars - 1) % sec.prog.length].r || ((last.p - tonic) % 12 + 12) % 12 === 0 ? 1 : 0, 1);
      if (!slotR[sec.lead]) slotR[sec.lead] = slot(0);
    }
  }
  if (slotR.A && slotR.B) add('verse and chorus share rhythm (0 none, 1 same)', jac(slotR.A, slotR.B), 1);
  if (slotR.A && slotR.C) add('bridge shares rhythm with the verse', jac(slotR.A, slotR.C), 1);
  const tr = g.traits; add('same bass pattern in verse and chorus', tr.bassA === tr.bassB ? 1 : 0, 1); add('same drum pattern in verse and chorus', tr.drA === tr.drB ? 1 : 0, 1);
  add('songs using a second lead instrument', g.sections.some(x => x.alt && x.lead) ? 1 : 0, 1);
}
console.log(`${songs} songs${V ? ' at variety ' + V.variety : ''}; average top note MIDI ${(top / songs).toFixed(1)}`);
for (const k in T) { const v = T[k][0] / T[k][1]; console.log('  ' + k.padEnd(58) + (k.includes('beats') || k.includes('0 none') || k.includes('bridge shares') ? v.toFixed(2) : (100 * v).toFixed(1) + '%')); }
