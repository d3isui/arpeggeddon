const E = require('../dist/engine.js'), nn = p => E.NOTE[((p % 12) + 12) % 12] + (Math.floor(p / 12) - 1);
const want = process.argv.slice(2), seen = new Set();
for (let s = 1; s < 4000 && seen.size < want.length; s++) for (const m of ['happy', 'boss', 'chill', 'heroic']) {
  const g = E.compose('nes', m, s), a = g.traits.archA; if (!want.includes(a) || seen.has(a) || g.BS !== 16) continue; seen.add(a);
  const sec = g.sections.find(x => x.name === 'A'); console.log(`-- ${a} (${m}, ${g.key}, ${g.bpm} bpm, phrase ${g.abstract.lead.length ? '' : ''}seed ${s})`);
  for (let b = 0; b < 4; b++) { const s0 = (sec.b0 + b) * 16, row = Array(16).fill(' . '); for (const n of g.abstract.lead.filter(n => n.s >= s0 && n.s < s0 + 16)) { row[n.s - s0] = nn(n.p).padEnd(3); for (let k = 1; k < n.len && n.s - s0 + k < 16; k++) row[n.s - s0 + k] = ' - '; } console.log('  ' + sec.prog[b % sec.prog.length].tok.padEnd(6) + row.join(' ')); }
}
