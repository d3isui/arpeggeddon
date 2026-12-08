const E = require('../dist/engine.js');
const chips = Object.keys(E.CHIPS), moods = Object.keys(E.MOODS);
let bad = 0, tot = 0, tms = 0, tdur = 0;
const rows = [];
for (const c of chips) for (const m of moods) {
  const seed = (E.hashStr(c + m) ^ (+process.argv[2] || 7)) >>> 0;
  let song, r, t0 = Date.now();
  try { song = E.compose(c, m, seed); r = E.renderSync(song); } catch (e) { console.log('FAIL', c, m, e.stack.split('\n').slice(0, 4).join(' | ')); bad++; continue; }
  const ms = Date.now() - t0; tms += ms; tdur += song.dur; tot++;
  let nan = 0; for (let i = 0; i < r.L.length; i += 97) if (!isFinite(r.L[i]) || !isFinite(r.R[i])) nan++;
  const act = r.act.map(a => { let n = 0; for (const x of a) if (x > 0) n++; return Math.round(100 * n / a.length); });
  const lp = song.abstract.lead.map(n => n.p), lo = Math.min(...lp), hi = Math.max(...lp);
  const why = (nan ? 'nan ' : '') + (r.rms < .1 ? 'quiet ' : '') + (act.some((x, i) => x === 0 && !/Harmony|PSG 2|Wave 2|Pluck|PSG 1/.test(song.voices[i].name)) ? 'silent-voice ' : '') + (lo < 52 || hi > 92 ? 'range ' : '') + (song.dur < 70 || song.dur > 200 ? 'length ' : '');
  if (why) { bad++; console.log('FLAG', c, m, why, lo, hi, song.dur.toFixed(0), act.join('/')); }
  rows.push([c, m, song.bpm, song.meter, song.traits.archA + '/' + song.traits.archB, song.speed, song.fps.toFixed(1), song.key, song.dur.toFixed(0) + 's', ms + 'ms', 'rms ' + r.rms.toFixed(2), 'pk ' + r.peak.toFixed(2), 'lead ' + lo + '-' + hi, 'act ' + act.join('/'), nan ? 'NAN!' : ''].join('  '));
}
if (process.argv[3]) console.log(rows.join('\n'));
else console.log(rows.filter((_, i) => i % 9 === 0).join('\n'));
console.log(`\n${tot} songs, ${bad} flagged, avg render ${(tms / tot).toFixed(0)}ms for avg ${(tdur / tot).toFixed(0)}s of audio (${(tdur * 1000 / tms).toFixed(0)}x realtime)`);
