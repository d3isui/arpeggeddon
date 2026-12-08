const E = require('../dist/engine.js');
const [c, m, seed] = [process.argv[2] || 'nes', process.argv[3] || 'happy', +process.argv[4] || 1];
const s = E.compose(c, m, seed), nn = p => E.NOTE[((p % 12) + 12) % 12] + (Math.floor(p / 12) - 1), BS = s.BS;
console.log(s.name, s.key, s.bpm + 'bpm', s.meter, 'swing', s.swingF + '/' + s.speed, JSON.stringify(s.traits));
console.log(s.sections.map(x => `${x.name}[${x.bars}]${x.tr ? '+' + x.tr : ''}`).join(' '));
for (const name of (process.argv[5] || 'A,B').split(',')) {
  const sec = s.sections.find(x => x.name === name); if (!sec) continue;
  for (let b = 0; b < sec.bars; b++) {
    const s0 = (sec.b0 + b) * BS, L = s.abstract.lead.filter(n => n.s >= s0 && n.s < s0 + BS);
    const row = Array(BS).fill('  . ');
    for (const n of L) { row[n.s - s0] = nn(n.p).padEnd(4); for (let k = 1; k < n.len && n.s - s0 + k < BS; k++) row[n.s - s0 + k] = '  - '; }
    const dr = Array(BS).fill('.'); for (const d of s.abstract.drums.filter(n => n.s >= s0 && n.s < s0 + BS)) if (dr[d.s - s0] === '.' || 'KS'.includes(d.k)) dr[d.s - s0] = d.k;
    const bs = s.abstract.bass.filter(n => n.s >= s0 && n.s < s0 + BS).map(n => nn(n.p)).join(' ');
    console.log(name, sec.prog[Math.floor(b * sec.hr) % sec.prog.length].tok.padEnd(5), row.join(''), '|', dr.join(''), '|', bs);
  }
}
