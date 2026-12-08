const E = require('../dist/engine.js'), fs = require('fs');
for (const [c, m, s] of [['nes', 'boss', 12], ['snes', 'dreamy', 4], ['c64', 'heroic', 21], ['genesis', 'upbeat', 77], ['zx', 'speedy', 5]]) {
  const song = E.compose(c, m, s), r = E.renderSync(song);
  fs.writeFileSync(`/tmp/v2-${c}-${m}.wav`, Buffer.from(E.wav(r.L, r.R, r.sr)));
  const sec = song.sections.find(x => x.name === 'B');
  console.log(c, m, song.bpm, song.meter, song.traits.archA, song.traits.archB, 'fade', song.fade.toFixed(1), 'dur', song.dur.toFixed(0), 'B at', (song.F(sec.b0 * song.BS) / song.fps).toFixed(1));
}
