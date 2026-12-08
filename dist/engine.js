'use strict';
// ───────────────────────── core helpers
const SR = 44100;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const ftom = f => 69 + 12 * Math.log2(f / 440);
const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
class Rng {
  constructor(seed) { this.n = mulberry32(seed >>> 0); }
  f() { return this.n(); }
  i(a, b) { return a + Math.floor(this.n() * (b - a + 1)); }
  pick(a) { return a[Math.floor(this.n() * a.length)]; }
  chance(p) { return this.n() < p; }
  w(o) {
    const ks = Object.keys(o); let t = 0;
    for (const k of ks) t += o[k];
    let x = this.n() * t;
    for (const k of ks) { x -= o[k]; if (x <= 0) return k; }
    return ks[ks.length - 1];
  }
  shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.n() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
}

// ───────────────────────── theory
const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixo: [0, 2, 4, 5, 7, 9, 10],
  harm: [0, 2, 3, 5, 7, 8, 11], phrydom: [0, 1, 4, 5, 7, 8, 10],
};
const MODE_LABEL = { major: 'major', minor: 'minor', dorian: 'dorian', phrygian: 'phrygian', lydian: 'lydian', mixo: 'mixolydian', harm: 'harm. minor', phrydom: 'phryg. dom' };
const NUM = { i: 0, ii: 2, iii: 4, iv: 5, v: 7, vi: 9, vii: 11 };

function parseChord(tok) {
  const m = /^([b#]?)([ivIV]+)(M7|7|o|sus)?$/.exec(tok);
  if (!m) throw new Error('bad chord ' + tok);
  const lower = m[2] === m[2].toLowerCase();
  let r = NUM[m[2].toLowerCase()] + (m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0);
  r = (r + 12) % 12;
  let third = lower ? 3 : 4, fifth = 7, sev = null;
  if (m[3] === 'o') { third = 3; fifth = 6; }
  if (m[3] === 'sus') third = 5;
  if (m[3] === 'M7') sev = 11;
  if (m[3] === '7') sev = 10;
  return { tok, r, iv: [0, third, fifth], sev, minor: third === 3, pcs: [r, (r + third) % 12, (r + fifth) % 12], sc: {} };
}
// the song's scale, bent so the current chord's tones are in it
function chordScale(mode, ch) {
  if (ch.sc[mode]) return ch.sc[mode];
  const sc = MODES[mode].slice();
  const has = pc => sc.findIndex(x => ((x % 12) + 12) % 12 === pc);
  for (const pc of ch.pcs) {
    if (has(pc) >= 0) continue;
    let j = has((pc + 11) % 12);
    if (j > 0) { sc[j] += 1; continue; }
    j = has((pc + 1) % 12);
    if (j > 0) sc[j] -= 1;
  }
  return (ch.sc[mode] = sc);
}
const degPc = (sc, deg) => ((sc[((deg % 7) + 7) % 7] % 12) + 12) % 12;
const degMidi = (tonic, sc, deg) => tonic + 12 * Math.floor(deg / 7) + sc[((deg % 7) + 7) % 7];
function nearChordDeg(deg, ch, sc, order) {
  for (const d of order || [0, 1, -1, 2, -2, 3, -3]) if (ch.pcs.includes(degPc(sc, deg + d))) return deg + d;
  return deg;
}
function nearRootDeg(deg, ch, sc) {
  for (const d of [0, -1, 1, -2, 2, -3, 3]) if (degPc(sc, deg + d) === ch.r) return deg + d;
  return deg;
}

// ───────────────────────── moods ("temperature")
// arch = how melodies get written (weights), tri = chance of 3/4 time, penta = chance of a pentatonic melody
const GENTLE3 = ['soft3', 'waltz', 'six8'], DRIVE3 = ['waltz', 'drive3', 'six8'];
const MOODS = {
  chill: {
    name: 'Chill', bpm: [74, 98], swing: .2, lead: 'sparse', gate: .92, vib: .8, soft: .9, tone: 'soft', sev: true, tri: .15, penta: .4,
    arch: { walk: 2, long: 2, call: 2, arp: 1.5, riff: 1.5, repeat: 1 },
    sets: [
      { mode: 'major', progs: ['IM7 vi7 IVM7 V7', 'IVM7 iii7 vi7 IM7', 'ii7 V7 IM7 vi7', 'IM7 IVM7 IM7 IVM7', 'IM7 iii7 IVM7 V7', 'IVM7 V7 iii7 vi7', 'IM7 V7 vi7 IVM7'] },
      { mode: 'dorian', progs: ['i7 IV7 i7 IV7', 'i7 bVIIM7 IV7 i7', 'i7 ii7 bIIIM7 IV7', 'i7 bIIIM7 IV7 bVIIM7'] },
      { mode: 'mixo', progs: ['I7 bVIIM7 IVM7 I7', 'IM7 v7 IVM7 IM7', 'I7 IVM7 bVIIM7 IVM7'] },
      { mode: 'lydian', progs: ['IM7 II IM7 vii7', 'IM7 II iii7 II'] },
    ],
    arp: ['seq8', 'hold', 'half', 's332'], seqPat: ['alb', 'up', 'skip', 'wide'], bass: ['root', 'synco', 'walk', 'dotted', 'rootfifth'], drums: ['boombap', 'soft', 'break', 'sparse'], drums3: GENTLE3, dmax: 3, lift: 0,
  },
  downtempo: {
    name: 'Downtempo', bpm: [60, 82], swing: .12, lead: 'sparse', gate: .95, vib: .7, soft: .7, tone: 'dark', sev: true, tri: .15, penta: .35,
    arch: { long: 3, call: 2, walk: 1.5, repeat: 1.5, riff: 1, arp: 1 },
    sets: [
      { mode: 'minor', progs: ['i bVII bVI bVII', 'i iv bVI v', 'i bVI bIII bVII', 'i7 iv7 i7 v7', 'i bIII iv bVI', 'bVI bVII i i', 'i v iv i'] },
      { mode: 'dorian', progs: ['i7 IV7 i7 IV7', 'i bIII IV i', 'i7 IV7 bVIIM7 i7'] },
      { mode: 'phrygian', progs: ['i bII bIII bII', 'i bvii bVI bII'] },
    ],
    arp: ['seq8', 'hold', 's332', 'half'], seqPat: ['alb', 'updown', 'down', 'wide'], bass: ['synco', 'root', 'dotted', 'rootfifth'], drums: ['half', 'boombap', 'break', 'sparse'], drums3: GENTLE3, dmax: 3, lift: 0,
  },
  happy: {
    name: 'Happy', bpm: [112, 142], swing: .12, lead: 'bouncy', gate: .72, vib: .5, soft: .3, tone: 'bright', tri: .14, penta: .45,
    arch: { riff: 3, arp: 2, walk: 2, repeat: 1.5, call: 1.5, pedal: 1, run: 1 },
    sets: [
      { mode: 'major', progs: ['I V vi IV', 'I IV V IV', 'I vi IV V', 'I IV I V', 'I iii IV V', 'IV V I vi', 'I V IV V', 'I ii V I', 'IV I V I', 'I vi ii V'] },
      { mode: 'lydian', progs: ['I II I V', 'I II IV I'] },
      { mode: 'mixo', progs: ['I bVII IV I', 'I IV bVII I'] },
    ],
    arp: ['stab8', 's332', 'pump', 'seq16', 'seq8', 'hold'], seqPat: ['up', 'skip', 'updown', 'wide'], bass: ['octave', 'bounce', 'walk', 'arp8', 'rootfifth'], drums: ['rock', 'four', 'stomp', 'break'], drums3: DRIVE3, dmax: 3, lift: .5,
  },
  sad: {
    name: 'Sad', bpm: [62, 90], swing: 0, lead: 'sparse', gate: 1, vib: 1, soft: .8, tone: 'soft', tri: .32, penta: .3,
    arch: { long: 3, walk: 2, call: 2, arp: 1.5, repeat: .8 },
    sets: [
      { mode: 'minor', progs: ['i bVI bIII bVII', 'i iv v i', 'i v bVI iv', 'i bVII bVI V', 'iv i V i', 'i bVI iv V', 'bVI bVII i i', 'i bIII bVII iv', 'i iv bVII bIII'] },
      { mode: 'harm', progs: ['i iv V i', 'i bVI iv V', 'i V i iv'] },
      { mode: 'dorian', progs: ['i IV i v', 'i bIII IV bVI'] },
    ],
    arp: ['seq8', 'seq8', 'half', 'hold'], seqPat: ['alb', 'up', 'updown', 'wide', 'down'], bass: ['root', 'rootfifth', 'dotted'], drums: ['soft', 'half', 'sparse'], drums3: GENTLE3, dmax: 1, lift: 0,
  },
  euphoric: {
    name: 'Euphoric', bpm: [128, 150], swing: 0, lead: 'anthem', gate: .88, vib: .7, soft: .3, tone: 'bright', build: true, tri: .04, penta: .3,
    arch: { long: 2.5, riff: 2.5, arp: 2, pedal: 1.5, walk: 1, run: 1 },
    sets: [
      { mode: 'major', progs: ['vi IV I V', 'IV V iii vi', 'I V vi IV', 'IV I V vi', 'IV V vi I', 'I iii vi IV', 'vi V IV V'] },
      { mode: 'minor', progs: ['i bVI bIII bVII', 'bVI bVII i i', 'i bVII bVI bVII', 'bVI bIII bVII i', 'i bIII bVII bVI'] },
      { mode: 'lydian', progs: ['I II vi V', 'IV I II vi'] },
    ],
    arp: ['seq16', 'seq16', 'pump', 'seq8', 's332'], seqPat: ['up', 'updown', 'skip', 'wide'], seqOct: 12, bass: ['offbeat', 'octave', 'pulse8', 'arp8'], drums: ['four', 'stomp', 'electro'], drums3: DRIVE3, dmax: 3, lift: .6,
  },
  tense: {
    name: 'Tense', bpm: [96, 128], swing: 0, lead: 'stab', gate: .55, vib: .3, soft: .15, tone: 'dark', tri: .12, penta: .08,
    arch: { repeat: 3, riff: 2, pedal: 2, call: 1.5, walk: 1, run: .8 },
    sets: [
      { mode: 'phrygian', progs: ['i bII i bvii', 'i i bII bII', 'i bvii bII i', 'i bII bIII bII'] },
      { mode: 'harm', progs: ['i i bVI V', 'i iv i V', 'i bVI V V', 'i bII V i', 'i V bVI V'] },
      { mode: 'minor', progs: ['i bvi i bvi', 'i bVI iv v', 'i iv bII i'] },
    ],
    arp: ['pulse', 's332', 'seq16', 'hold'], seqPat: ['alb', 'down', 'skip', 'updown'], bass: ['pulse8', 'synco', 'pedal', 'dotted'], drums: ['tick', 'half', 'electro', 'sparse'], drums3: GENTLE3, dmax: 3, lift: 0,
  },
  speedy: {
    name: 'Speedy', bpm: [158, 190], swing: 0, lead: 'runs', gate: .7, vib: .3, soft: .2, tone: 'bright', tri: .05, penta: .3,
    arch: { run: 2.5, pedal: 2.5, riff: 2, arp: 2, walk: 1.5, long: 1 },
    sets: [
      { mode: 'major', progs: ['I bVII IV I', 'I V vi IV', 'I IV V I', 'vi IV I V', 'I IV vi V', 'IV V I I'] },
      { mode: 'minor', progs: ['i bVI bVII i', 'i bVII bVI bVII', 'i bIII bVII bVI', 'i iv bVII bIII'] },
      { mode: 'mixo', progs: ['I bVII IV I', 'I bIII IV I'] },
    ],
    arp: ['hold', 'pump', 's332', 'stab8', 'seq16'], seqPat: ['up', 'updown'], bass: ['run16', 'pulse8', 'octave', 'gallop'], drums: ['drive', 'dnb', 'rock', 'double'], drums3: DRIVE3, dmax: 3, lift: .3,
  },
  upbeat: {
    name: 'Upbeat', bpm: [112, 142], swing: .1, lead: 'bouncy', gate: .7, vib: .4, soft: .35, tone: 'bright', sev: true, tri: .08, penta: .45,
    arch: { riff: 3, repeat: 2, call: 2, arp: 1.5, walk: 1.5, pedal: 1 },
    sets: [
      { mode: 'mixo', progs: ['I bVII IV I', 'I IV bVII IV', 'I bVII I IV', 'I7 IV7 I7 bVII'] },
      { mode: 'major', progs: ['I IV vi V', 'I vi ii V', 'IV V I vi', 'I ii IV V', 'I IV ii V', 'vi ii V I'] },
      { mode: 'dorian', progs: ['i7 IV7 i7 IV7', 'i bIII IV i', 'i7 IV7 bVII IV7'] },
    ],
    arp: ['stab8', 's332', 'pump', 'pulse'], seqPat: ['skip', 'up', 'wide'], bass: ['synco', 'walk', 'octave', 'bounce', 'arp8'], drums: ['funk', 'rock', 'break', 'electro'], drums3: DRIVE3, dmax: 3, lift: .3,
  },
  dreamy: {
    name: 'Dreamy', bpm: [78, 108], swing: 0, lead: 'sparse', gate: 1, vib: .9, soft: 1, tone: 'soft', sev: true, tri: .3, penta: .35,
    arch: { long: 3, arp: 2.5, call: 1.5, walk: 1.5, pedal: .8 },
    sets: [
      { mode: 'lydian', progs: ['IM7 II IM7 II', 'IM7 II vii7 IM7', 'IM7 iii7 II IM7', 'IM7 II vi7 II'] },
      { mode: 'major', progs: ['IVM7 IM7 IVM7 IM7', 'IM7 iii7 IVM7 iv', 'vi7 IVM7 IM7 iii7', 'IVM7 V7 iii7 vi7', 'IM7 bVIIM7 IVM7 IM7', 'IM7 vi7 ii7 IVM7'] },
      { mode: 'dorian', progs: ['i7 IV7 bVIIM7 IV7', 'i7 bIIIM7 IV7 i7'] },
    ],
    arp: ['seq16', 'seq16', 'seq8', 'hold'], seqPat: ['updown', 'up', 'skip', 'wide', 'alb'], seqOct: 12, bass: ['root', 'rootfifth', 'dotted'], drums: ['soft', 'sparse'], drums3: GENTLE3, dmax: 1, lift: 0,
  },
  heroic: {
    name: 'Heroic', bpm: [108, 140], swing: 0, lead: 'fanfare', gate: .8, vib: .5, soft: .25, tone: 'bright', chordy: .45, tri: .2, penta: .4,
    arch: { arp: 3, long: 2, riff: 2, walk: 1, run: 1, call: 1 },
    sets: [
      { mode: 'major', progs: ['I IV V I', 'I bVII bVI bVII', 'I V IV V', 'bVI bVII I I', 'I iii IV V', 'I V vi IV', 'I IV I V', 'IV V I vi', 'I bIII IV I'] },
      { mode: 'mixo', progs: ['I bVII IV I', 'I IV bVII I'] },
      { mode: 'minor', progs: ['i bVI bVII i', 'i bVII bIII bVII', 'bVI bVII i i'] },
    ],
    arp: ['hold', 'pump', 's332', 'pulse'], seqPat: ['up', 'wide'], bass: ['gallop', 'pulse8', 'rootfifth', 'arp8'], drums: ['march', 'rock', 'stomp'], drums3: DRIVE3, dmax: 3, lift: .5,
  },
  spooky: {
    name: 'Spooky', bpm: [74, 110], swing: 0, lead: 'sparse', gate: .8, vib: 1.2, soft: .5, tone: 'dark', tri: .3, penta: .08,
    arch: { long: 2, repeat: 2, call: 2, walk: 2, pedal: 1, arp: 1 },
    sets: [
      { mode: 'harm', progs: ['i bvi i bII', 'i biii i V', 'i bVI i V', 'i bvi biii V', 'i iv bII V'] },
      { mode: 'phrygian', progs: ['i bII i bvii', 'i bvi bII i', 'i bII bvii bII'] },
      { mode: 'minor', progs: ['i bvi iv bII', 'i biii bvi V'] },
    ],
    arp: ['seq8', 'half', 'seq16', 'hold'], seqPat: ['down', 'alb', 'updown', 'wide'], bass: ['root', 'synco', 'dotted', 'pedal'], drums: ['tick', 'soft', 'sparse'], drums3: GENTLE3, dmax: 2, lift: 0,
  },
  boss: {
    name: 'Boss fight', bpm: [144, 178], swing: 0, lead: 'runs', gate: .65, vib: .4, soft: 0, tone: 'dark', build: true, tri: .1, penta: .1,
    arch: { pedal: 3, run: 2.5, riff: 2, repeat: 1.5, arp: 1.5, long: .8 },
    sets: [
      { mode: 'harm', progs: ['i bVI bVII i', 'i bVII bVI V', 'i iv bVI V', 'bVI bVII i i', 'i V bVI V', 'i bVI iv V'] },
      { mode: 'phrydom', progs: ['I bII I bvii', 'I I bII bII', 'I bII bvii I', 'I bvii bVI bII'] },
      { mode: 'phrygian', progs: ['i bII bIII bII', 'i bvii bVI bII'] },
    ],
    arp: ['hold', 'pulse', 's332', 'pump'], seqPat: ['up', 'down'], bass: ['pulse8', 'gallop', 'run16', 'pedal'], drums: ['drive', 'double', 'dnb', 'electro'], drums3: DRIVE3, dmax: 3, lift: .2,
  },
};

// second wave of melody styles, bass lines and chord rhythms, weighted per temperature
const MORE = {
  chill: { arch: { octave: .6, zigzag: 1, sequence: 1.2, turn: 1.5, leap: 1.2, stair: 1.5, synco: 2, mirror: 1.2, tresillo: 1.2 }, bass: ['gen8'], arp: ['charl'] },
  downtempo: { arch: { turn: 1.2, leap: 1, stair: 2, synco: 1.5, mirror: 1, tresillo: 1.5, sequence: .8 }, bass: ['gen8'], arp: ['push'] },
  happy: { arch: { octave: 1.5, zigzag: 2, sequence: 2, turn: 1.5, gallop: 1, leap: 1.5, stair: 1, synco: 2, mirror: 1.5, tresillo: 1.5 }, bass: ['gen8', 'gen16'], arp: ['charl'] },
  sad: { arch: { turn: 1.5, leap: 1.5, stair: 2.5, sequence: 1, mirror: 1.2, zigzag: .6 }, bass: [], arp: ['push'] },
  euphoric: { arch: { octave: 2, zigzag: 1.5, sequence: 2, leap: 2, stair: 1, synco: 1.5, tresillo: 2, gallop: 1, mirror: 1 }, bass: ['gen8', 'gen16'], arp: ['push'] },
  tense: { arch: { octave: 1, sequence: 1.5, synco: 2, tresillo: 1.5, gallop: 1.5, stair: 1.5, mirror: 1, turn: .8 }, bass: ['gen8', 'gen16'], arp: ['charl'] },
  speedy: { arch: { octave: 2, zigzag: 2.5, sequence: 2.5, gallop: 2, leap: 1, stair: 1.5, mirror: 1, tresillo: 1 }, bass: ['gen16'], arp: [] },
  upbeat: { arch: { octave: 1.5, zigzag: 1.5, sequence: 1.5, synco: 3, tresillo: 2.5, leap: 1, turn: 1, mirror: 1.2 }, bass: ['gen8', 'gen16'], arp: ['charl'] },
  dreamy: { arch: { turn: 1.5, leap: 2, stair: 2, sequence: 1.2, zigzag: 1, mirror: 1.5, octave: .8 }, bass: [], arp: ['push'] },
  heroic: { arch: { gallop: 2.5, leap: 2.5, octave: 1, sequence: 1.5, stair: 1, tresillo: 1, zigzag: 1, turn: 1 }, bass: ['gen8'], arp: ['push'] },
  spooky: { arch: { turn: 2, stair: 2, leap: 1.5, mirror: 1.5, synco: 1, sequence: 1, zigzag: .8 }, bass: ['gen8'], arp: [] },
  boss: { arch: { gallop: 3, octave: 2, sequence: 2, zigzag: 2, synco: 1.5, tresillo: 1.5, stair: 1, mirror: 1 }, bass: ['gen16'], arp: [] },
};
for (const k in MORE) { const M = MOODS[k]; Object.assign(M.arch, MORE[k].arch); M.bass = M.bass.concat(MORE[k].bass); M.arp = M.arp.concat(MORE[k].arp); M.seqPat = M.seqPat.concat(['rnd']); }

// ───────────────────────── rhythm + contour
const CELLS = {
  Q: { span: 1, n: [[0, 4]] }, H: { span: 2, n: [[0, 8]] }, EE: { span: 1, n: [[0, 2], [2, 2]] },
  ESS: { span: 1, n: [[0, 2], [2, 1], [3, 1]] }, SSE: { span: 1, n: [[0, 1], [1, 1], [2, 2]] },
  S4: { span: 1, n: [[0, 1], [1, 1], [2, 1], [3, 1]] }, DS: { span: 1, n: [[0, 3], [3, 1]] },
  oE: { span: 1, n: [[2, 2]] }, R: { span: 1, n: [] },
  T32: { span: 2, n: [[0, 3], [3, 3], [6, 2]] }, SYN: { span: 2, n: [[0, 2], [2, 4], [6, 2]] }, DQE: { span: 2, n: [[0, 6], [6, 2]] },
};
const LEADW = {
  sparse: { Q: 4, H: 3, EE: 2, DS: 1, oE: 1.5, R: 1.5, T32: 1, DQE: 2 },
  bouncy: { EE: 4, Q: 2, ESS: 2, DS: 2, oE: 1.5, T32: 3, SSE: 1, R: .5, SYN: 2 },
  anthem: { H: 2, Q: 3, EE: 3, DS: 2.5, T32: 2, ESS: 1, DQE: 2.5, SYN: 1 },
  runs: { S4: 3, ESS: 3, SSE: 2, EE: 3, Q: 1, T32: 2, DS: 1 },
  stab: { oE: 3, EE: 2, R: 2.5, ESS: 1.5, Q: 1, DS: 1, S4: 1, T32: 1.5 },
  fanfare: { DS: 4, Q: 3, EE: 2, ESS: 2, H: 1.5, DQE: 2, SSE: 1 },
};
const CONTOUR = {
  sparse: { leap: .18, rep: .1, turn: .35 }, bouncy: { leap: .22, rep: .15, turn: .4 }, anthem: { leap: .2, rep: .12, turn: .3 },
  runs: { leap: .08, rep: .05, turn: .2 }, stab: { leap: .15, rep: .35, turn: .4 }, fanfare: { leap: .4, rep: .2, turn: .4 },
};

function genRhythm(rng, W, beats, legato, BEATS) {
  const out = []; let beat = 0, rests = 0;
  while (beat < beats) {
    let k = rng.w(W), c = CELLS[k];
    const noStart = !c.n.length || c.n[0][0] !== 0;
    if ((beat === 0 && noStart) || (c.span === 2 && (beat % BEATS === BEATS - 1 || beat + 2 > beats)) || (rests >= 1 && !c.n.length)) { k = 'Q'; c = CELLS.Q; }
    rests = c.n.length ? 0 : rests + 1;
    for (const [o, l] of c.n) out.push({ s: beat * 4 + o, len: l });
    beat += c.span;
  }
  for (let i = 0; i < out.length; i++) {
    const nx = i + 1 < out.length ? out[i + 1].s : beats * 4;
    const gap = nx - (out[i].s + out[i].len);
    if (gap > 0 && gap <= 2 && rng.chance(legato)) out[i].len += gap;
  }
  return out;
}
function genContour(rng, n, P, start, dir0, lo, hi) {
  lo = lo == null ? -3 : lo; hi = hi == null ? 5 : hi;
  const o = [start || 0]; let dir = dir0 || (rng.chance(.6) ? 1 : -1), cur = o[0], forced = 0;
  for (let i = 1; i < n; i++) {
    let st;
    if (forced) { st = forced; forced = 0; }
    else if (rng.chance(P.rep)) st = 0;
    else if (rng.chance(P.leap)) { st = dir * rng.i(2, 4); forced = -Math.sign(st); }
    else { if (rng.chance(P.turn)) dir = -dir; st = dir * (rng.chance(.8) ? 1 : 2); }
    if (cur + st > hi) { st = -Math.abs(st) || -1; dir = -1; forced = 0; }
    if (cur + st < lo) { st = Math.abs(st) || 1; dir = 1; forced = 0; }
    cur += st; o.push(cur);
  }
  return o;
}

// eighteen ways to write a two-bar idea. cm[i]: offset counts chord tones, not scale steps. ped[i]: a pedal note.
// orn[i] = [j, off]: note i is pinned to note j's final pitch plus off (turns, repeated-note groups).
function genMotif(rng, arch, style, M, BEATS) {   // re-roll ideas that came out too thin or too static
  let m;
  for (let t = 0; t < 8; t++) {
    m = genMotif1(rng, arch, style, M, BEATS);
    const d = new Set(m.c.filter((x, i) => !m.orn[i])).size, sound = m.r.reduce((a, n) => a + n.len, 0);
    if (m.r.length >= 2 && sound >= BEATS * 3.2 && (d >= 3 || (d >= 2 && ['repeat', 'gallop', 'call', 'long'].includes(arch)))) break;
  }
  return m;
}
function genMotif1(rng, arch, style, M, BEATS) {
  const BS = BEATS * 4, NB = BEATS * 2, W = LEADW[style], P = CONTOUR[style], leg = M.gate > .85 ? .8 : .3;
  const twice = one => one.concat(one.map(n => ({ s: n.s + BS, len: n.len })));
  let r, c, cm = null, ped = null, firm = false, orn = null, stf = null;
  // two bars of rhythm. A cohesive tune usually echoes bar one in bar two, sometimes with a longer last note.
  const unity = .78 - .55 * (rng.vr == null ? 1 : rng.vr);
  const rhy2 = (Wt, lg) => {
    if (!rng.chance(unity)) return genRhythm(rng, Wt, NB, lg, BEATS);
    let one; for (let t = 0; t < 6; t++) { one = genRhythm(rng, Wt, BEATS, lg, BEATS); if (one.length >= 2) break; }
    let two = one.map(n => ({ s: n.s + BS, len: n.len }));
    if (rng.chance(.5)) { const at = BS + (BEATS - 2) * 4; two = two.filter(n => n.s < at); const l = two[two.length - 1]; if (l && l.s + l.len > at) l.len = at - l.s; two.push({ s: at, len: 8 }); }
    return one.concat(two);
  };
  const slow = style === 'sparse' || style === 'anthem' || style === 'fanfare';
  switch (arch) {
    case 'arp':       // outlines the chord
      r = rhy2(W, leg); c = genContour(rng, r.length, { leap: .12, rep: .12, turn: .4 }, 0, 0, -2, 3); cm = r.map(() => true); break;
    case 'riff': {    // a one-bar hook, stated twice, second time moved or re-ended
      let one; for (let t = 0; t < 6; t++) { one = genRhythm(rng, W, BEATS, leg, BEATS); if (one.length >= 3) break; }
      r = twice(one); const c1 = genContour(rng, one.length, P, 0), sft = rng.pick([0, 1, -1, 2, -2]);
      c = c1.concat(c1.map((x, i) => x + sft + (i === one.length - 1 ? rng.pick([-1, 0, 1]) : 0))); break;
    }
    case 'pedal': {   // a moving line bouncing off one repeated note
      const step = style === 'sparse' || style === 'anthem' || style === 'fanfare' ? 2 : rng.pick([1, 2]), inv = rng.chance(.3);
      r = []; for (let s = 0; s < 2 * BS; s += step) r.push({ s, len: step });
      const mv = genContour(rng, Math.ceil(r.length / 2), { leap: .1, rep: .12, turn: .25 }, 2, 0, 1, 5);
      ped = r.map((_, i) => (i % 2 === 1) !== inv); c = r.map((_, i) => ped[i] ? 0 : mv[i >> 1]); break;
    }
    case 'call': {    // a busy bar answered by one long note
      const one = genRhythm(rng, LEADW[style === 'sparse' ? 'bouncy' : style], BEATS, leg, BEATS);
      r = one.concat([{ s: BS, len: BS - 4 }]); c = genContour(rng, r.length, P, 0); firm = true; break;
    }
    case 'long':      // slow notes, wide intervals
      r = rhy2({ H: 4, Q: 2, DQE: 3, EE: 1, R: .6 }, 1); c = genContour(rng, r.length, { leap: .45, rep: .08, turn: .4 }, 0); firm = true; break;
    case 'repeat':    // one pitch hammered in rhythm, moving now and then
      r = rhy2(LEADW[style === 'sparse' ? 'stab' : style], leg * .5); c = genContour(rng, r.length, { leap: .1, rep: .68, turn: .5 }, 0); break;
    case 'run': {     // a scale run into (or out of) a held note
      r = []; c = []; let dir = rng.chance(.5) ? 1 : -1, cur = dir > 0 ? -2 : 3;
      for (let b = 0; b < 2; b++) {
        const base = b * BS, first = rng.chance(.5);
        if (first) { for (let k = 0; k < 4; k++) { r.push({ s: base + k, len: 1 }); c.push(cur); cur += dir; } r.push({ s: base + 4, len: BS - 6 }); c.push(cur); }
        else { r.push({ s: base, len: BS - 6 }); c.push(cur); for (let k = 0; k < 4; k++) { cur += dir; r.push({ s: base + BS - 4 + k, len: 1 }); c.push(cur); } cur += dir; }
        if (rng.chance(.6) || Math.abs(cur) > 5) dir = -dir;
      }
      break;
    }
    case 'octave': {  // a slow line thrown up and down the octave
      r = genRhythm(rng, { EE: 5, Q: 2, ESS: 1.5, DS: 1, T32: 1.5 }, NB, leg, BEATS);
      const base = genContour(rng, Math.ceil(r.length / 2), { leap: 0, rep: .3, turn: .3 }, 0, 0, -3, 1), up = rng.chance(.5) ? 1 : 0;
      c = r.map((_, i) => base[i >> 1] + (i % 2 === up ? 7 : 0)); break;
    }
    case 'zigzag': {  // up a third, back a step; quick styles turn round at the barline, slow ones climb for both bars
      const calm = style === 'sparse' || style === 'anthem', step = calm ? 4 : 2, d0 = rng.chance(.6) ? 1 : -1; r = []; c = [];
      let cur = d0 > 0 ? -2 : 3;
      for (let b = 0; b < (calm ? 1 : 2); b++) {
        const d = b ? -d0 : d0, n = (calm ? 2 * BS : BS) / step - 1;
        for (let k = 0; k < n; k++) { r.push({ s: b * BS + k * step, len: k === n - 1 ? step * 2 : step }); c.push(cur + d * ((k >> 1) + (k & 1 ? 2 : 0))); }
        cur = c[c.length - 1];
      }
      stf = r.map((x, i) => i === 0 || x.len > step); break;
    }
    case 'sequence': {  // one short cell, restated a step higher or lower each time
      let cell; for (let t = 0; t < 8; t++) { cell = genRhythm(rng, W, 2, leg, BEATS); if (cell.length >= 2 && cell.length <= 5) break; }
      const cc = genContour(rng, cell.length, { leap: .2, rep: .1, turn: .45 }, 0, 0, -2, 3), d = rng.chance(.55) ? 1 : -1;
      r = []; c = [];
      for (let k = 0; k < BEATS; k++) cell.forEach((n, i) => { r.push({ s: n.s + k * 8, len: n.len }); c.push(cc[i] + k * d + (d > 0 ? -1 : 2)); });
      break;
    }
    case 'turn': {    // held notes, each dressed with a quick turn
      const r0 = genRhythm(rng, { Q: 4, H: 2.5, EE: 1, DQE: 1.5 }, NB, 1, BEATS), c0 = genContour(rng, r0.length, P, 0), kind = rng.pick([[0, 1, 0], [0, -1, 0], [1, 0, -1, 0]]);
      r = []; c = []; orn = []; stf = [];
      r0.forEach((n, i) => {
        if (n.len >= 4 && rng.chance(.75)) { const main = r.length + kind.length - 1; kind.forEach((o, j) => { const lastj = j === kind.length - 1; r.push({ s: n.s + j, len: lastj ? n.len - j : 1 }); c.push(c0[i]); orn.push(lastj ? null : [main, o]); stf.push(lastj); }); }
        else { r.push(n); c.push(c0[i]); orn.push(null); stf.push(true); }
      });
      break;
    }
    case 'gallop': {  // long-short-short, one pitch per beat
      const rev = rng.chance(.3), line = genContour(rng, NB, { leap: .15, rep: .04, turn: .35 }, 0); r = []; c = []; orn = [];
      for (let b = 0; b < NB; b++) {
        const s0 = b * 4, main = r.length;
        if (b % BEATS === BEATS - 1) { r.push({ s: s0, len: 4 }); c.push(line[b]); orn.push(null); continue; }
        (rev ? [[0, 1], [1, 1], [2, 2]] : [[0, 2], [2, 1], [3, 1]]).forEach(([o, l], j) => { r.push({ s: s0 + o, len: l }); c.push(line[b]); orn.push(j ? [main, 0] : null); });
      }
      stf = r.map((n, i) => !orn[i]); break;
    }
    case 'leap': {    // jump, then walk back to fill the gap
      r = rhy2(W, leg); c = [0];
      let cur = 0, home = 0, dir = rng.chance(.65) ? 1 : -1, out = false;
      for (let i = 1; i < r.length; i++) {
        if (!out) { if (cur + dir * 4 > 6 || cur + dir * 4 < -4) dir = -dir; home = cur; cur += dir * rng.i(3, 5); out = true; }
        else { cur -= dir; if (cur === home) { out = false; if (rng.chance(.5)) dir = -dir; } }
        c.push(cur);
      }
      break;
    }
    case 'stair': {   // one long scale line, down or up, then back the other way
      const step = slow ? 4 : 2, dbl = !slow && rng.chance(.35), n = BS / step - 1, short = dbl || slow;
      let dir = rng.chance(.6) ? -1 : 1, cur = dir < 0 ? (short ? 2 : 4) : (short ? -2 : -3);
      r = []; c = [];
      for (let b = 0; b < 2; b++) { for (let k = 0; k < n; k++) { r.push({ s: b * BS + k * step, len: k === n - 1 ? step * 2 : step }); c.push(cur); if (k < n - 1 && (!dbl || k % 2)) cur += dir; } dir = -dir; }
      stf = r.map((x, i) => i === 0 || x.len > step); break;
    }
    case 'synco': {   // pushes: notes land just ahead of the beat
      const TT = BEATS === 4 ? [[0, 3, 6, 10, 14], [0, 3, 7, 10, 14], [2, 5, 8, 11, 14], [0, 3, 8, 11], [0, 6, 10, 13], [3, 6, 8, 14]] : [[0, 3, 6, 9], [0, 3, 8], [2, 5, 8], [0, 5, 8, 10]];
      const t1 = rng.pick(TT), t2 = rng.chance(.6) ? t1 : rng.pick(TT), mx = M.gate > .85 ? 8 : 3; r = [];
      [t1, t2].forEach((t, b) => t.forEach((o, i) => r.push({ s: b * BS + o, len: Math.min(mx, (i + 1 < t.length ? t[i + 1] : BS) - o) })));
      c = genContour(rng, r.length, CONTOUR.bouncy, 0); stf = r.map(n => n.len >= 3 || n.s % 4 === 0); break;
    }
    case 'mirror': {  // a bar, then the same bar upside down
      let one; for (let t = 0; t < 6; t++) { one = genRhythm(rng, W, BEATS, leg, BEATS); if (one.length >= 3) break; }
      const c1 = genContour(rng, one.length, P, 0, 0, -3, 4), sft = rng.pick([0, 0, 2, -1]);
      r = twice(one); c = c1.concat(c1.map(x => sft - x)); break;
    }
    case 'tresillo': {  // 3 + 3 + 2
      const pat = BEATS === 4 ? (slow ? [[0, 6], [6, 6], [12, 4]] : [[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]]) : (slow ? [[0, 6], [6, 6]] : [[0, 3], [3, 3], [6, 3], [9, 3]]);
      r = twice(pat.map(([x, l]) => ({ s: x, len: l })));
      if (r.length > 5 && rng.chance(.5)) r.splice(rng.i(Math.ceil(r.length / 2) + 1, r.length - 1), 1);
      const tones = rng.chance(.5);
      c = genContour(rng, r.length, tones ? { leap: .1, rep: .2, turn: .4 } : P, 0, 0, tones ? -2 : -4, tones ? 3 : 6);
      if (tones) cm = r.map(() => true);
      stf = r.map(() => true); break;
    }
    default:          // 'walk': free rhythm, mostly stepwise
      r = rhy2(W, leg); c = genContour(rng, r.length, P, 0);
  }
  const st = stf || r.map(n => firm || (n.s % 4 === 0 && n.len >= 2) || n.len >= 4 || rng.chance(M.chordy || .12));
  return { r, c, st, cm: cm || r.map(() => false), ped: ped || r.map(() => false), orn: orn || r.map(() => null) };
}
function motifSet(rng, arch, style, M, BEATS, AW) {
  const m = genMotif(rng, arch, style, M, BEATS), vr = rng.vr == null ? 1 : rng.vr;
  let k;
  if (rng.chance(.85 - .6 * vr)) k = answerOf(rng, m, style, BEATS);
  else { const others = Object.keys(AW || M.arch).filter(x => x !== arch); k = genMotif(rng, rng.chance(.5) && others.length ? rng.pick(others) : arch, style, M, BEATS); }
  return finishSet(rng, m, k, arch, style, BEATS);
}
// an answering phrase: the same rhythm and the same first bar, with the second bar taking a different turn
function answerOf(rng, m, style, BEATS) {
  const BS = BEATS * 4, i0 = m.r.findIndex(n => n.s >= BS);
  if (i0 < 1) return m;
  const from = m.c[i0 - 1], went = m.c[m.c.length - 1] - from, fresh = genContour(rng, m.r.length - i0 + 1, CONTOUR[style] || CONTOUR.bouncy, from, went > 0 ? -1 : 1).slice(1);
  return { r: m.r.map(n => ({ s: n.s, len: n.len })), c: m.c.map((x, i) => i < i0 || m.ped[i] ? x : m.cm[i] ? from + Math.round((fresh[i - i0] - from) / 2) : fresh[i - i0]), st: m.st.slice(), cm: m.cm.slice(), ped: m.ped.slice(), orn: m.orn.slice() };
}
function finishSet(rng, m, k, arch, style, BEATS) {
  const BS = BEATS * 4;
  // cadence: the motif's first bar, then a calmer bar that walks home
  const idx = m.r.map((n, i) => i).filter(i => m.r[i].s < BS);
  const tail = genRhythm(rng, LEADW[style === 'runs' ? 'bouncy' : 'sparse'], BEATS, .9, BEATS).map(n => ({ s: n.s + BS, len: n.len }));
  const lastI = idx[idx.length - 1], at = Math.max(-3, Math.min(4, (m.c[lastI] || 0) * (m.cm[lastI] ? 2 : 1) % 7));
  const tc = genContour(rng, tail.length + 1, { leap: .05, rep: .1, turn: .15 }, at, at > 0 ? -1 : 1).slice(1);
  const n = {
    r: idx.map(i => ({ s: m.r[i].s, len: m.r[i].len })).concat(tail), c: idx.map(i => m.c[i]).concat(tc),
    st: idx.map(i => m.st[i]).concat(tail.map(t => t.s % 4 === 0 || t.len >= 4)), cm: idx.map(i => m.cm[i]).concat(tail.map(() => false)), ped: idx.map(i => m.ped[i]).concat(tail.map(() => false)),
    orn: idx.map(i => m.orn[i] && m.orn[i][0] <= lastI ? m.orn[i] : null).concat(tail.map(() => null)),
  };
  const v = rng.vr == null ? 1 : rng.vr;
  return { m, k, n, arch, breath: rng.chance(.85), shift: rng.pick([1, 2, -1, 2, -2]), phr: rng.w({ aaab: 3, abac: 2.5, abab: 1 + 1.5 * v, aabb: .3 + 1.7 * v, seq: .8 + v, aaba: .8 + v }), pickup: rng.chance(.45) ? rng.pick([2, 2, 3]) : 0, pdir: rng.chance(.65) ? 1 : -1 };
}
// a chorus that grows out of the verse: same rhythm with a new line, or the verse turned upside down
function deriveSet(rng, src, how, style, BEATS) {
  const tf = m => {
    const fresh = genContour(rng, m.r.length, CONTOUR[style], 0);
    return { r: m.r.map(n => ({ s: n.s, len: n.len })), c: m.c.map((x, i) => m.ped[i] ? x : how === 'invert' ? -x : m.cm[i] ? Math.round(fresh[i] / 2) : fresh[i]), st: m.st.slice(), cm: m.cm.slice(), ped: m.ped.slice(), orn: m.orn.slice() };
  };
  return finishSet(rng, tf(src.m), tf(src.k), src.arch, style, BEATS);
}

// ───────────────────────── patterns
const DRUMS = {
  boombap: ['x.....x...x.....', '....x.......x...', 'x.x.x.x.x.x.x.x.'],
  soft: ['x.......x.......', '....x.......x...', '..x...x...x...x.'],
  sparse: ['x...............', '........x.......', '....x.......x...'],
  half: ['x.........x.....', '........x.......', 'x.x.x.x.x.x.x.x.'],
  four: ['x...x...x...x...', '....x.......x...', '..o...o...o...o.'],
  stomp: ['x...x...x...x...', '....x.......x.gg', 'x.x.x.x.x.x.x.x.'],
  rock: ['x.......x.x.....', '....x.......x...', 'x.x.x.x.x.x.x.x.'],
  funk: ['x..x..x...x.....', '....x..g....x...', 'x.xxx.xxx.xxx.xx'],
  break: ['x.....x..x......', '....x.......x..g', 'x.x.x.x.x.x.x.x.'],
  electro: ['x.....x...x..x..', '....x.......x...', 'xxxxxxxxxxxxxxxx'],
  drive: ['x.....x.x.....x.', '....x.......x...', 'xxxxxxxxxxxxxxxx'],
  dnb: ['x.........x.....', '....x..g.g..x...', 'x.x.x.x.x.x.x.x.'],
  double: ['x..x..x.x..x..x.', '....x.......x...', 'x.x.x.x.x.x.x.x.'],
  march: ['x.......x.......', '....x.gg....x.gg', 'x.x.x.x.x.x.x.x.'],
  tick: ['x.........x.....', '............g...', 'x.x.x.x.x.x.xxx.'],
  // 3/4
  waltz: ['x...........', '....x...x...', 'x...x...x...'],
  soft3: ['x...........', '........g...', '....x...x...'],
  drive3: ['x.....x.....', '....x...x...', 'x.x.x.x.x.x.'],
  six8: ['x.........x.', '......x.....', 'x.x.x.x.x.x.'],
};
function mutate(rng, pat) {   // small per-song edits so two tracks rarely share a beat
  let k = pat[0].split(''), s = pat[1].split(''), h = pat[2].split('');
  const n = k.length;
  for (const p of [3, 6, 7, 10, 11, 14]) if (p < n && k[p] === '.' && s[p] === '.' && rng.chance(.11)) k[p] = 'x';
  for (const p of [7, 9, 15, 2]) if (p < n && k[p] === '.' && s[p] === '.' && rng.chance(.11)) s[p] = 'g';
  const hv = rng.f();
  if (hv < .16) h = h.map((_, i) => i % 2 === 0 ? 'x' : '.');
  else if (hv < .27) h = h.map(() => 'x');
  else if (hv < .38) h = h.map((_, i) => i % 4 === 2 ? 'o' : '.');
  else if (hv < .46) h = h.map((_, i) => i % 4 === 0 ? 'x' : '.');
  else if (hv < .55) h = h.map((_, i) => i % 4 === 2 ? 'o' : i % 2 === 0 ? 'x' : '.');
  return [k.join(''), s.join(''), h.join('')];
}
const HITS = {
  4: {
    hold: [[0, 16]], half: [[0, 8], [8, 8]], stab8: [[2, 2], [6, 2], [10, 2], [14, 2]],
    s332: [[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]], pump: [[0, 4], [4, 4], [8, 4], [12, 4]],
    pulse: [[0, 2], [2, 2], [4, 2], [6, 2], [8, 2], [10, 2], [12, 2], [14, 2]], charl: [[0, 3], [6, 2]], push: [[0, 6], [6, 6], [12, 4]],
  },
  3: {
    hold: [[0, 12]], half: [[0, 12]], stab8: [[4, 2], [8, 2]], s332: [[0, 4], [4, 2], [6, 2], [8, 4]], pump: [[0, 4], [4, 4], [8, 4]],
    pulse: [[0, 2], [2, 2], [4, 2], [6, 2], [8, 2], [10, 2]], charl: [[0, 3], [6, 2]], push: [[0, 6], [6, 6]],
  },
};
const SEQ = { up: [0, 1, 2, 3], updown: [0, 1, 2, 3, 2, 1], alb: [0, 2, 1, 2], skip: [0, 2, 1, 3], down: [3, 2, 1, 0], wide: [0, 3, 1, 3, 2, 3] };

// song shapes. A = verse idea, B = chorus idea, pre = lift into the chorus, break = rhythm section alone,
// drop = no drums, solo = a busier line over the chorus chords
const FORMS = [
  ['intro', 'A', 'A2', 'B', 'A3', 'bridge', 'B2', 'outro'],
  ['intro', 'A', 'B', 'A2', 'B', 'bridge', 'B2', 'outro'],
  ['intro', 'A', 'A2', 'pre', 'B', 'A3', 'pre', 'B2', 'outro'],
  ['intro', 'A', 'B', 'break', 'A2', 'B', 'solo', 'B2', 'outro'],
  ['intro', 'A', 'A2', 'bridge', 'A3', 'B', 'B2', 'outro'],
  ['intro', 'B', 'A', 'B', 'bridge', 'A2', 'B2', 'outro'],
  ['intro', 'A', 'pre', 'B', 'drop', 'A2', 'pre', 'B2', 'outro'],
  ['intro', 'A', 'A2', 'B', 'break', 'solo', 'B2', 'outro'],
  ['intro', 'A', 'B', 'A2', 'drop', 'B', 'B2', 'outro'],
];
const KIND = {
  intro: { bars: 4, prog: 'A', drums: 1, energy: .3 },
  A: { bars: 8, prog: 'A', lead: 'A', drums: 2, energy: .55 },
  A2: { bars: 8, prog: 'A', lead: 'A', drums: 3, energy: .7, counter: true },
  A3: { bars: 8, prog: 'A', lead: 'A', drums: 3, energy: .75, up: true, counter: true, opt: 1 },
  pre: { bars: 4, prog: 'C', lead: 'C', drums: 2, energy: .65, lift4: true, opt: 3 },
  B: { bars: 8, prog: 'B', lead: 'B', drums: 3, energy: 1, harm: true },
  B2: { bars: 8, prog: 'B', lead: 'B', drums: 3, energy: 1, harm: true },
  bridge: { bars: 8, prog: 'C', lead: 'C', drums: 1, energy: .35, second: 'echo' },
  break: { bars: 4, prog: 'A', drums: 3, energy: .6, chords: false, opt: 2 },
  drop: { bars: 4, prog: 'B', lead: 'B', drums: 0, energy: .4, bass: false, opt: 2 },
  solo: { bars: 8, prog: 'B', lead: 'S', drums: 3, energy: .9, opt: 1 },
  outro: { bars: 4, prog: 'A', drums: 2, energy: .4 },
};

const NAMES = {
  adj: {
    chill: ['lazy', 'sunday', 'velvet', 'warm', 'slow', 'hazy', 'poolside', 'paper', 'soft', 'amber', 'drowsy', 'porch'], downtempo: ['low', 'smoked', 'midnight', 'heavy', 'undersea', 'dusty', 'sodium', 'late', 'deep', 'slate', 'basement', 'tidal'],
    happy: ['sunny', 'bubble', 'candy', 'bright', 'skipping', 'lucky', 'fizzy', 'golden', 'jelly', 'picnic', 'bouncy', 'lemon'], sad: ['rainy', 'hollow', 'faded', 'last', 'paper', 'quiet', 'blue', 'lost', 'empty', 'winter', 'distant', 'grey'],
    euphoric: ['neon', 'rising', 'endless', 'hyper', 'ultra', 'skyward', 'radiant', 'infinite', 'electric', 'solar', 'weightless', 'prism'], tense: ['red', 'locked', 'ticking', 'cold', 'final', 'silent', 'wired', 'thin', 'narrow', 'sealed', 'static', 'razor'],
    speedy: ['turbo', 'blazing', 'rocket', 'nitro', 'rapid', 'overclocked', 'downhill', 'laser', 'mach', 'redline', 'blitz', 'afterburn'], upbeat: ['fresh', 'jumpy', 'pocket', 'street', 'funky', 'saturday', 'spring', 'rubber', 'snappy', 'corner', 'payday', 'sneaker'],
    dreamy: ['floating', 'lunar', 'pastel', 'cloud', 'crystal', 'sleepy', 'glass', 'distant', 'feather', 'opal', 'drifting', 'starlit'], heroic: ['brave', 'royal', 'iron', 'rising', 'grand', 'valiant', 'bold', 'shining', 'gallant', 'crimson', 'noble', 'dawn'],
    spooky: ['haunted', 'crooked', 'pale', 'hidden', 'cursed', 'cellar', 'foggy', 'moth', 'hollow', 'wax', 'creaking', 'bone'], boss: ['final', 'furious', 'chrome', 'savage', 'omega', 'doom', 'iron', 'burning', 'titan', 'ruthless', 'molten', 'apex'],
  },
  noun: ['arcade', 'harbor', 'cartridge', 'circuit', 'garden', 'tower', 'skyline', 'voyage', 'machine', 'kingdom', 'signal', 'canyon', 'parade', 'engine', 'lagoon', 'comet', 'summit', 'boulevard', 'reactor', 'meadow', 'citadel', 'carousel', 'horizon', 'tunnel', 'lantern', 'orbit', 'tide', 'raster', 'sprite', 'vector', 'temple', 'glacier', 'bazaar', 'factory', 'island', 'rooftop', 'satellite', 'cavern', 'express', 'festival', 'labyrinth', 'outpost', 'pixel', 'monsoon', 'gateway', 'drive'],
};

// ───────────────────────── composer: seed → abstract song
// opts (all optional) pin down choices the temperature would otherwise make:
// { bpm:[lo,hi], len:[minSec,maxSec], meter:3|4, scale:'major'|'minor', key:0-11, arch:[...], swing:'off'|'on',
//   drums:'none'|'light'|'full', reg:-1|0|1, intro, ending:'hit'|'fade', lift:'never'|'always' }
function compose(chipId, moodId, seed, opts) {
  const O = opts || {};
  const C = CHIPS[chipId], M = MOODS[moodId];
  if (!C || !M) throw new Error('unknown chip or mood');
  const rng = new Rng((seed ^ hashStr(chipId + ':' + moodId)) >>> 0);
  // 1 = cohesive (one idea, developed) ... 10 = varied (many ideas). vr runs 0 to 1.
  const variety = O.variety == null ? 4 : Math.max(1, Math.min(10, Math.round(O.variety))), vr = (variety - 1) / 9;
  rng.vr = vr;
  let sets = M.sets;
  if (O.scale) {   // a forced scale family; temperatures that have none of that family borrow a plain set
    const f = sets.filter(x => (MODES[x.mode][2] === 3) === (O.scale === 'minor'));
    sets = f.length ? f : O.scale === 'minor' ? [{ mode: 'minor', progs: ['i bVI bIII bVII', 'i bVII bVI bVII', 'i iv bVII bIII', 'bVI bVII i i'] }] : [{ mode: 'major', progs: ['I V vi IV', 'I vi IV V', 'IV I V vi', 'I IV vi V'] }];
  }
  const set = rng.pick(sets), mode = set.mode, minorish = MODES[mode][2] === 3;
  const tonic0 = rng.i(0, 11), tonicPc = O.key != null ? O.key : tonic0;
  const tri = rng.chance(M.tri || 0), BEATS = O.meter === 3 || O.meter === 4 ? O.meter : tri ? 3 : 4, BS = BEATS * 4;
  const bpm0 = rng.i(M.bpm[0], M.bpm[1]);
  const bpm = O.bpm ? Math.round(O.bpm[0] + (bpm0 - M.bpm[0]) / Math.max(1, M.bpm[1] - M.bpm[0]) * (O.bpm[1] - O.bpm[0])) : bpm0;
  const dmax = O.drums === 'none' ? 0 : O.drums === 'light' ? 1 : O.drums === 'full' ? 3 : M.dmax;
  const speed = Math.max(3, Math.round(C.fps * 15 / bpm));   // frames per 16th, like a tracker
  const fps = bpm * speed / 15;
  const feel = rng.f();
  let sw = M.swing ? (feel < .25 ? 0 : feel < .8 ? M.swing : Math.min(.34, M.swing * 1.7)) : (feel < .12 && bpm < 150 ? .14 : 0);
  if (O.swing === 'off') sw = 0; else if (O.swing === 'on') sw = Math.max(sw, M.swing || .16);
  const swingF = Math.round(sw * speed);
  const F = s => s * speed + ((s & 1) ? swingF : 0);

  // harmony: three progressions, sometimes chained into 8-bar ones
  const sh = rng.shuffle(set.progs).map(p => p.split(' ').map(parseChord));
  const join = (i, j) => rng.chance(.12 + .3 * vr) && sh.length > 1 ? sh[i % sh.length].concat(sh[j % sh.length]) : sh[i % sh.length];
  const PR = { A: join(0, 1), B: join(1, 2), C: sh[2 % sh.length] };
  // sometimes the verse ends on the dominant instead, so each pass leans into the next
  const turn = { major: ['V'], mixo: ['bVII'], minor: ['V', 'bVII'], harm: ['V'], dorian: ['bVII', 'V'] }[mode];
  if (turn && rng.chance(.3)) { const d = parseChord(rng.pick(turn)), A = PR.A.slice(); if (A[A.length - 1].r !== d.r) { A[A.length - 1] = d; PR.A = A; } }

  // the song's character
  // verse and chorus accompaniment: the more cohesive the song, the more often they share a pattern
  const two = list => { const x = rng.pick(list); let y = x, n = 0; if (rng.chance(.15 + .75 * vr)) { y = rng.pick(list); if (rng.chance(.7)) while (y === x && list.length > 1 && n++ < 8) y = rng.pick(list); } return [x, y]; };
  const [arpA, arpB] = two(M.arp), [bassA, bassB] = two(M.bass), [drA, drB] = two(BEATS === 3 ? M.drums3 : M.drums);
  const patA = mutate(rng, DRUMS[drA]), patB = drB === drA ? patA : mutate(rng, DRUMS[drB]);
  const seqOf = n => { if (n !== 'rnd') return SEQ[n]; const q = [0]; for (let i = 1; i < 8; i++) { let x = rng.i(0, 3); if (x === q[i - 1]) x = (x + 1) % 4; q.push(x); } return q; };
  const seqA = seqOf(rng.pick(M.seqPat)), seqB = rng.chance(.2 + .7 * vr) ? seqOf(rng.pick(M.seqPat)) : seqA;
  const fill0 = rng.pick(['toms', 'toms', 'roll', 'flam', 'stop']), fills = [fill0, rng.chance(vr) ? rng.pick(['toms', 'roll', 'flam', 'stop']) : fill0];
  const genBass = fine => {   // a bass rhythm of the song's own: root on the downbeat, chord tones after
    const out = [], st = fine ? 1 : 2;
    for (let o = 0; o < BS; o += st) {
      const beat = o % 4 === 0, p = o === 0 ? 1 : fine ? (beat ? .7 : o % 2 === 0 ? .45 : .22) : (beat ? .85 : .6);
      if (rng.chance(p)) out.push({ o, role: o === 0 ? 'r' : rng.w({ r: 5, o: 2, f: 2.2 }) });
    }
    out.forEach((g, i) => { g.len = Math.min(fine ? 3 : 4, (i + 1 < out.length ? out[i + 1].o : BS) - g.o); });
    return out;
  };
  const bassPat = { gen8: genBass(false), gen16: genBass(true) };
  const altBridge = rng.chance(.12 + .5 * vr), altChorus = rng.chance(.35 * vr);
  let lift = rng.chance(M.lift) ? rng.pick([1, 2, 2]) : 0;
  if (O.lift === 'never') lift = 0; else if (O.lift === 'always' && !lift) lift = 2;
  const reg0 = rng.pick([-1, 0, 0, 1]), reg = O.reg != null ? O.reg : reg0, penta = rng.chance(M.penta), pentaOk = minorish ? [0, 2, 3, 4, 6] : [0, 1, 2, 4, 5];
  const bassUp = rng.chance(.2) ? 12 : 0, useCounter = rng.chance(.55), octChorus = rng.chance(.3);
  const intro0 = rng.pick(M.dmax < 2 ? ['arp', 'full', 'bass', 'hook'] : ['arp', 'drums', 'full', 'bass', 'hook']);
  const introKind = O.intro ? (O.intro === 'drums' && dmax < 1 ? 'arp' : O.intro) : intro0 === 'drums' && dmax < 2 ? 'arp' : intro0;
  const fade0 = rng.chance(.28), fadeEnd = O.ending ? O.ending === 'fade' : fade0;
  let AW = M.arch;
  if (O.arch && O.arch.length) { AW = {}; for (const k of O.arch) AW[k] = M.arch[k] || .8; }
  const allowed = list => { const f = list.filter(x => !O.arch || !O.arch.length || O.arch.includes(x)); return f.length ? f : Object.keys(AW); };
  const archA = rng.w(AW);
  let archB = rng.w(AW); for (let n = 0; archB === archA && n < 8; n++) archB = rng.w(AW);
  const styleB = M.lead === 'sparse' ? 'anthem' : M.lead, kin = rng.w({ contrast: 3 + 3 * vr, rhythm: 3 - 1.5 * vr, invert: .3 + 1.2 * vr });
  const setA = motifSet(rng, archA, M.lead, M, BEATS, AW), bridgeKin = rng.chance(.7 - .6 * vr), reprise = rng.chance(.8 - .5 * vr);
  const motifs = {
    A: setA, B: kin === 'contrast' ? motifSet(rng, archB, styleB, M, BEATS, AW) : deriveSet(rng, setA, kin, styleB, BEATS),
    C: bridgeKin ? deriveSet(rng, setA, 'rhythm', 'sparse', BEATS) : motifSet(rng, rng.pick(allowed(['long', 'call', 'walk'])), 'sparse', M, BEATS, AW), S: motifSet(rng, rng.pick(allowed(['run', 'pedal', 'arp'])), 'runs', M, BEATS, AW),
  };

  // form, trimmed or extended to a sensible length
  let names = rng.pick(vr < .28 ? FORMS.slice(0, 3) : vr < .56 ? [0, 1, 2, 5, 6, 8].map(i => FORMS[i]) : FORMS).slice();
  const barSec = BS * speed / fps, total = ns => ns.reduce((t, n) => t + (n === 'bridge' && bpm < 76 ? 4 : KIND[n].bars), 0) * barSec;
  const minLen = O.len ? O.len[0] : 78, maxLen = O.len ? O.len[1] : 170;
  for (let pr = 1; pr <= 3 && total(names) > maxLen; pr++) names = names.filter((n, i) => !(KIND[n].opt === pr && (pr < 3 || names.indexOf(n) !== i)));
  if (total(names) > maxLen + 15) names = names.filter(n => n !== 'A2' && n !== 'pre');
  for (const x of ['A3', 'B2', 'solo', 'B2', 'A2', 'B2']) { if (total(names) >= minLen) break; names.splice(names.length - 1, 0, x); }
  if (O.len) {   // a custom length range: keep cutting or adding whole sections until the song fits
    for (const d of ['bridge', 'A', 'B', 'outro', 'B2']) while (total(names) > maxLen && names.length > 2 && names.includes(d)) names.splice(names.lastIndexOf(d), 1);
    const add = ['A3', 'B2', 'solo', 'B2', 'A2', 'B2', 'bridge', 'B2'];
    for (let i = 0; total(names) < minLen && i < 60; i++) names.splice(names.length - 1, 0, add[i % add.length]);
  }
  if (fadeEnd) names[names.length - 1] = 'B2';
  const lastB2 = names.includes('B2') ? names.indexOf('B2') : names.length;   // the key lift, if any, starts at the first B2
  const sections = names.map((n, i) => Object.assign({ name: n, lead: null, second: 'arp', harm: false, tr: i >= lastB2 ? lift : 0, hr: 1 }, KIND[n], { prog: PR[KIND[n].prog] }));
  if (!fadeEnd) sections.push({ name: 'end', bars: 1, prog: [parseChord(minorish ? 'i' : 'I')], lead: null, second: 'arp', drums: 0, energy: .4, tr: lift, final: true, hr: 1 });
  const it = sections[0];
  if (it.name === 'intro') {
    if (introKind === 'arp') { it.drums = 0; it.from = { bass: 2 }; }
    else if (introKind === 'drums') { it.drums = Math.min(3, dmax); it.from = { bass: 2, chords: 2 }; }
    else if (introKind === 'full') it.drums = 2;
    else if (introKind === 'bass') { it.from = { chords: 2, drums: 2 }; }
    else { it.lead = 'B'; it.quiet = true; it.drums = 0; it.from = { bass: 2 }; }
  }
  let b = 0;
  sections.forEach((s, i) => {
    s.b0 = b; b += s.bars; s.drums = Math.min(s.drums, dmax);
    if (s.name === 'bridge') { s.build = !!M.build && dmax > 0; if (bpm < 76) s.bars = 4; if (rng.chance(.35)) s.hr = .5; }
    if (s.name === 'A' && rng.chance(.3)) s.second = 'echo';
    if (s.lift4 && dmax >= 2) s.build = true;
    // restatements are dressed differently, and some sections hand the tune to a second instrument
    if (s.name === 'A2') s.vary = rng.chance(.2 + .6 * vr) ? rng.pick(['fill', 'ornament', 'fill']) : 'none';
    if (s.name === 'A3') s.vary = rng.chance(.25 + .6 * vr) ? rng.pick(['ornament', 'fill']) : 'none';
    if (s.name === 'drop' || (s.name === 'bridge' && bridgeKin)) s.vary = 'thin';
    if (s.name === 'outro' && reprise) { s.lead = 'A'; s.quiet = true; }   // the tune comes back once more to close
    s.dyn = { intro: .8, A: .88, A2: .92, A3: .95, pre: .92, B: 1, B2: 1, bridge: .8, break: .86, drop: .76, solo: .97, outro: .8 }[s.name] || 1;
    s.alt = s.name === 'solo' || (s.name === 'bridge' && altBridge) || (altChorus && (s.name === 'B' || s.name === 'B2' || s.name === 'drop'));
    const style = s.final ? 'hold' : s.energy >= .9 ? arpB : arpA;
    s.arp = s.energy < .5 && !style.startsWith('seq') ? 'hold' : style;
    s.seq = s.arp.startsWith('seq');
    s.i = i;
  });
  b = 0; for (const s of sections) { s.b0 = b; b += s.bars; }
  const bars = b;

  const a = { lead: [], harm: [], hits: [], seq: [], pad: [], bass: [], drums: [] };
  let vc = 64;   // running centre of the chord voicing, for voice leading
  const ladder = (deg, k, ch, sc) => { let d = nearChordDeg(deg, ch, sc); const dir = Math.sign(k); for (let i = 0; i < Math.abs(k); i++) { let g = 0; do { d += dir; } while (!ch.pcs.includes(degPc(sc, d)) && ++g < 7); } return d; };

  sections.forEach((sec, si) => {
    const tonic = 60 + tonicPc + sec.tr, tp = tonicPc + sec.tr;
    const chordAt = bar => sec.prog[Math.floor((bar - sec.b0) * sec.hr) % sec.prog.length];
    const next = sections[si + 1];
    const nextChord = bar => bar + 1 < sec.b0 + sec.bars ? chordAt(bar + 1) : (next ? next.prog[0] : chordAt(bar));
    const on = (k, bi) => bi >= ((sec.from && sec.from[k]) || 0);
    const centre = Math.round((70 + reg * 2 - tonic) * 7 / 12) + (sec.lead === 'B' ? 2 : 0);

    // ── lead: fill two-bar slots from a phrase plan, then join them with pickups
    if (sec.lead) {
      const mot = motifs[sec.lead], slots = sec.bars / 2, stepSec = 15 / bpm;
      const quick = stepSec < .095 && sec.lead !== 'S' && !['run', 'gallop'].includes(mot.arch);   // at this tempo sixteenths blur
      const plan = slots < 4 ? [['m', 0, 0], ['n', 0, 2]] : ({
        aaab: [['m', 0, 0], ['m', 0, 1], ['m', 'U', 0], ['n', 0, 2]],
        abab: [['m', 0, 0], ['k', 0, 1], ['m', 'U', 0], ['k', 0, 2]],
        aabb: [['m', 0, 0], ['m', 0, 1], ['k', 'U', 0], ['k', 0, 2]],
        seq: [['m', 0, 0], ['m', mot.pdir, 0], ['m', mot.pdir * 2, 1], ['n', 0, 2]],
        abac: [['m', 0, 0], ['k', 0, 1], ['m', 'U', 0], ['n', 0, 2]],
        aaba: [['m', 0, 0], ['m', 0, 1], ['k', 'U', 0], ['n', 0, 2]],
      })[mot.phr];
      const parts = [];
      for (let sl = 0; sl < slots; sl++) {
        const [mk, shift, endK] = plan[Math.min(plan.length - 1, slots > 4 ? (sl % 4) : sl)];
        const m = mot[mk], bar0 = sec.b0 + sl * 2;
        // 'U' lifts the phrase to the next chord tone up (a third or a fourth), which gives the section its peak
        const ch0 = chordAt(bar0), sc0 = chordScale(mode, ch0), anchor = shift === 'U' ? ladder(centre, 1, ch0, sc0) : nearChordDeg(centre + shift, ch0, sc0);
        const cut = endK === 2 ? BS + 8 : endK === 1 ? BS + 10 : 99, part = [];
        const degOf = (n, i) => {
          const ch = chordAt(bar0 + (n.s >= BS ? 1 : 0)), sc = chordScale(mode, ch);
          if (m.ped[i]) return nearChordDeg(anchor - 2, ch, sc, [0, -1, 1, -2, 2]);
          if (m.cm[i]) return ladder(anchor, m.c[i], ch, sc);
          let deg = anchor + m.c[i];
          if (m.st[i]) deg = nearChordDeg(deg, ch, sc);
          else if (penta && !pentaOk.includes(((deg % 7) + 7) % 7)) deg -= 1;
          // a held note must not sit a semitone above a chord tone; let it fall onto the chord tone
          if (!m.st[i] && n.len >= 4) { const pc = degPc(sc, deg); if (!ch.pcs.includes(pc) && ch.pcs.includes((pc + 11) % 12)) deg -= 1; }
          return deg;
        };
        const degs = m.r.map((n, i) => n.s >= cut || m.orn[i] ? null : degOf(n, i));
        m.r.forEach((n, i) => {
          if (n.s >= cut) return;
          const ch = chordAt(bar0 + (n.s >= BS ? 1 : 0)), sc = chordScale(mode, ch), o = m.orn[i];
          const deg = o ? (degs[o[0]] != null ? degs[o[0]] + o[1] : degOf(n, i)) : degs[i];
          part.push({ s: bar0 * BS + n.s, len: Math.min(n.len, cut - n.s), deg, ch, sc, ls: n.s, ped: m.ped[i] });
        });
        // breathe: an open phrase leaves its last beat empty
        if (cut === 99 && mot.breath) {
          const cb = 2 * BS - 4;
          for (let i = part.length - 1; i >= 0; i--) { if (part[i].ls >= cb) part.splice(i, 1); else if (part[i].ls + part[i].len > cb) part[i].len = cb - part[i].ls; }
          if (part.length) part[part.length - 1].room = true;
        }
        // nothing wider than a tenth: carry the rest of the phrase an octave closer instead
        for (let i = 1; i < part.length; i++) { const d = part[i].deg - part[i - 1].deg; if (Math.abs(d) >= 10 && !part[i].ped && !part[i - 1].ped) for (let j = i; j < part.length; j++) if (!part[j].ped) part[j].deg -= 7 * Math.sign(d); }
        if (cut < 99 && part.length) {
          const e = part[part.length - 1];
          e.deg = endK === 2 ? nearRootDeg(e.deg, e.ch, e.sc) : nearChordDeg(e.deg, e.ch, e.sc);
          e.len = Math.max(e.len, 2 * BS - 2 - e.ls); e.room = true; e.fix = true;
        }
        // a restatement gets passing notes, grace notes, or loses its quickest notes
        if (sec.vary === 'fill') { for (let i = part.length - 2; i >= 0; i--) { const x = part[i], y = part[i + 1]; if (!x.ped && !y.ped && Math.abs(y.deg - x.deg) === 2 && x.len >= 2 && y.s - (x.s + x.len) <= 1 && rng.chance(.6)) { const h = x.len >> 1; part.splice(i + 1, 0, { s: x.s + x.len - h, len: h, deg: (x.deg + y.deg) / 2, ch: x.ch, sc: x.sc, ls: x.ls + x.len - h }); x.len -= h; } } }
        else if (sec.vary === 'ornament') { for (let i = part.length - 1; i >= 0; i--) { const x = part[i]; if (x.len >= 4 && x.ls % 4 === 0 && !x.room && !x.ped && rng.chance(.5)) { part.splice(i, 0, { s: x.s, len: 1, deg: x.deg + 1, ch: x.ch, sc: x.sc, ls: x.ls }); x.s += 1; x.ls += 1; x.len -= 1; } } }
        if (sec.vary === 'thin' || quick) { for (let i = part.length - 1; i > 0; i--) if (part[i].len === 1 && part[i].ls % 2 === 1 && !part[i].room) { if (part[i - 1].s + part[i - 1].len === part[i].s) part[i - 1].len += 1; part.splice(i, 1); } }
        parts.push(part);
      }
      const notes = [];
      parts.forEach((part, pi) => {
        const nx = parts[pi + 1], e = part[part.length - 1];
        if (mot.pickup && nx && nx.length && e && e.room) {
          const n = mot.pickup, st0 = 2 * BS - (n === 2 ? 4 : 3), stp = n === 2 ? 2 : 1, base = e.s - e.ls;
          if (e.ls < st0 - 1) {
            e.len = Math.min(e.len, st0 - e.ls);
            for (let j = 0; j < n; j++) part.push({ s: base + st0 + j * stp, len: stp, deg: nx[0].deg - mot.pdir * (n - j), ch: e.ch, sc: e.sc, ls: st0 + j * stp });
          }
        }
        notes.push(...part);
      });
      // voice leading. Awkward leaps (tritone, seventh) are closed up, and a note outside the chord has to
      // move on by step: one left hanging, or left by leap, is pulled onto the nearest chord tone.
      const semis = n => degMidi(0, n.sc, n.deg), bad = v => v === 6 || v === 10 || v === 11;
      const leaps = () => { for (let i = 1; i < notes.length; i++) {
        const q = notes[i - 1], n = notes[i]; if (n.ped || q.ped || n.fix || n.s - (q.s + q.len) > 4 || !bad(Math.abs(semis(n) - semis(q)))) continue;
        for (const d of [-1, 1, -2, 2]) { const t = { sc: n.sc, deg: n.deg + d }; if (!bad(Math.abs(semis(t) - semis(q))) && n.ch.pcs.includes(degPc(n.sc, t.deg))) { n.deg = t.deg; break; } }
      } };
      leaps();
      for (let i = notes.length - 1; i >= 0; i--) {
        const n = notes[i], nx = notes[i + 1];
        if (n.ped || n.fix || n.ch.pcs.includes(degPc(n.sc, n.deg))) continue;
        const joined = nx && nx.s - (n.s + n.len) <= 2;
        if (joined && Math.abs(nx.deg - n.deg) <= 1) continue;
        if (!joined || n.len * stepSec >= .17) n.deg = nearChordDeg(n.deg, n.ch, n.sc, [0, -1, 1, -2, 2]);
      }
      leaps();
      let hi = 0, lo = 999;
      for (const n of notes) { n.p = degMidi(tonic, n.sc, n.deg); hi = Math.max(hi, n.p); lo = Math.min(lo, n.p); }
      let shift = sec.up && hi + 12 <= 84 ? 12 : 0;
      if (hi + shift > 86) shift -= 12;
      if (lo + shift < 55) shift += 12;
      const vq = sec.quiet ? .7 : 1;
      for (const n of notes) {
        while (n.p + shift > 88) n.p -= 12;
        while (n.p + shift < 52) n.p += 12;
        a.lead.push({ s: n.s, len: n.len, p: n.p + shift, v: (n.s % 4 === 0 ? 1 : .86) * vq, sec });
        if (sec.harm && n.len >= 2) {
          if (octChorus && sec.tr === lift && sec.name === 'B2') a.harm.push({ s: n.s, len: n.len, p: n.p + shift - 12, v: .75, sec });
          else { const hd = nearChordDeg(n.deg - 2, n.ch, n.sc, [0, -1, -2, -3]); if (hd < n.deg) a.harm.push({ s: n.s, len: n.len, p: degMidi(tonic, n.sc, hd) + shift, v: .7, sec }); }
        }
      }
    }
    if (sec.final) { let p = tonic + 12; if (p > 84) p -= 12; a.lead.push({ s: sec.b0 * BS, len: BS - 4, p, v: 1, sec }); }

    for (let bi = 0; bi < sec.bars; bi++) {
      const bar = sec.b0 + bi, s0 = bar * BS, ch = chordAt(bar), nch = nextChord(bar), sc = chordScale(mode, ch);
      const lastBar = bi === sec.bars - 1;

      // ── chords
      const base = 60 + ((tp + ch.r) % 12);
      let best = null, bd = 1e9;
      for (const oct of [-12, 0]) for (let inv = 0; inv < 3; inv++) {
        const ps = ch.iv.map((x, i) => base + oct + x + (i < inv ? 12 : 0)).sort((x, y) => x - y);
        const d = Math.abs((ps[0] + ps[1] + ps[2]) / 3 - vc) + (ps[0] < 52 || ps[2] > 77 ? 50 : 0);
        if (d < bd) { bd = d; best = ps; }
      }
      vc = (best[0] + best[1] + best[2]) / 3 * .6 + 64 * .4;
      let ch4 = best.concat(best[0] + 12);
      if (M.sev && ch.sev != null) {
        let sv = base + ch.sev; while (sv > best[2] + 6) sv -= 12; while (sv < best[0]) sv += 12;
        ch4 = best.concat(sv).sort((x, y) => x - y);
      }
      const root = 55 + ((tp + ch.r + 5) % 12);
      if (sec.chords !== false && on('chords', bi)) {
        const mk = (o, l, v) => ({ s: s0 + o, len: l, ch: best, ch4, root, minor: ch.minor, v, sec });
        a.pad.push(mk(0, sec.final ? BS - 4 : BS, 1));
        for (const [o, l] of (sec.final ? [[0, BS - 4]] : HITS[BEATS][sec.arp] || HITS[BEATS].hold)) a.hits.push(mk(o, l, o % 8 === 0 ? 1 : .85));
        if (!sec.final) {
          const rate = sec.arp === 'seq16' && sec.energy >= .5 ? 1 : 2, so = (M.seqOct || 0), pat = sec.energy >= .9 ? seqB : seqA;
          for (let k = 0; k < BS / rate; k++) a.seq.push({ s: s0 + k * rate, len: rate, p: ch4[pat[k % pat.length]] + so, v: k % (4 / rate) === 0 ? 1 : .75, sec });
        } else a.seq.push({ s: s0, len: BS - 4, p: best[0] + 12, v: 1, sec });
      }
      // a slow second line under the verse, for machines with a spare voice
      if (sec.counter && useCounter && sec.lead) {
        const alt = [0, 2, 1, -1, 0, 1, 2, -2][bi % 8], dg = nearChordDeg(centre - 5 + alt, ch, sc);
        if (BEATS === 4) { a.harm.push({ s: s0, len: 8, p: degMidi(tonic, sc, dg), v: .6, sec }); a.harm.push({ s: s0 + 8, len: 8, p: degMidi(tonic, sc, nearChordDeg(dg + (bi % 2 ? -1 : 1), ch, sc, [0, 1, -1, 2, -2])), v: .55, sec }); }
        else a.harm.push({ s: s0, len: BS, p: degMidi(tonic, sc, dg), v: .6, sec });
      }

      // ── bass
      if (sec.bass !== false && on('bass', bi)) {
        const br = 36 + bassUp + ((tp + ch.r) % 12), fifth = br + ch.iv[2], third = br + ch.iv[1], oct = br + 12, home = 36 + bassUp + ((tp % 12) + 12) % 12;
        let nb2 = 36 + bassUp + ((tp + nch.r) % 12); if (nb2 - br > 6) nb2 -= 12; if (br - nb2 > 6) nb2 += 12;
        const walkTo = nb2 === br ? fifth : nb2 > br ? nb2 - 1 : nb2 + 1;   // chromatic approach, walking bass only
        const B = (o, l, p, v) => a.bass.push({ s: s0 + o, len: l, p: p > 55 ? p - 12 : p, v: v || 1, sec });
        const main = sec.energy >= .9 ? bassB : bassA, E8 = BS / 2, four = BEATS === 4;
        const style = sec.final ? 'final' : sec.name === 'bridge' ? 'root' : sec.energy < .35 && main !== 'root' ? 'half' : main;
        switch (style) {
          case 'final': B(0, BS - 4, br); break;
          case 'root': B(0, BS - 2, br); break;
          case 'half': if (four) { B(0, 7, br); B(8, 7, br, .9); } else B(0, BS - 2, br); break;
          case 'pulse8': for (let k = 0; k < E8; k++) B(k * 2, 2, k === E8 - 1 && lastBar ? fifth : br, k % 2 ? .85 : 1); break;
          case 'pedal': for (let k = 0; k < E8; k++) B(k * 2, 2, bi % 4 === 3 ? br : home, k % 2 ? .85 : 1); break;
          case 'octave': for (let k = 0; k < E8; k++) B(k * 2, 2, k % 2 ? oct : br, k % 2 ? .85 : 1); break;
          case 'arp8': for (let k = 0; k < E8; k++) B(k * 2, 2, [br, fifth, oct, fifth][k % 4], k % 2 ? .85 : 1); break;
          case 'offbeat': for (let k = 0; k < BEATS; k++) B(k * 4 + 2, 2, k === BEATS - 1 ? oct : br); break;
          case 'walk': if (four) { B(0, 4, br); B(4, 4, third, .9); B(8, 4, fifth, .9); B(12, 4, walkTo, .9); } else { B(0, 4, br); B(4, 4, fifth, .9); B(8, 4, walkTo, .9); } break;
          case 'synco': if (four) { B(0, 3, br); B(3, 3, br, .85); B(6, 2, oct, .9); B(8, 3, br); B(11, 3, fifth, .85); B(14, 2, fifth, .9); } else { B(0, 3, br); B(3, 3, br, .85); B(6, 2, oct, .9); B(8, 4, fifth, .9); } break;
          case 'dotted': if (four) { B(0, 6, br); B(6, 6, br, .9); B(12, 4, fifth, .9); } else { B(0, 6, br); B(6, 6, fifth, .9); } break;
          case 'rootfifth': if (four) { B(0, 7, br); B(8, 6, fifth, .9); B(14, 2, br, .85); } else { B(0, 4, br); B(4, 4, fifth, .85); B(8, 4, fifth, .85); } break;
          case 'gallop': for (let k = 0; k < BEATS; k++) { const p = k === BEATS - 1 ? fifth : br; B(k * 4, 2, p); B(k * 4 + 2, 1, p, .8); B(k * 4 + 3, 1, p, .8); } break;
          case 'gen8': case 'gen16': for (const g of bassPat[style]) B(g.o, g.len, { r: br, o: oct, f: fifth, t: third }[g.role], g.o % 4 === 0 ? 1 : .85); break;
          case 'run16': for (let k = 0; k < BS; k++) B(k, 1, k % 4 === 2 ? oct : br, k % 4 === 0 ? 1 : .8); break;
          case 'bounce': if (four) { B(0, 2, br); B(3, 1, br, .8); B(4, 2, oct, .9); B(6, 2, br, .85); B(8, 2, br); B(11, 1, br, .8); B(12, 2, oct, .9); B(14, 2, fifth, .85); } else { B(0, 2, br); B(3, 1, br, .8); B(4, 2, oct, .9); B(6, 2, br, .85); B(8, 2, br); B(10, 2, fifth, .85); } break;
        }
      }

      // ── drums
      const D = (o, k, v) => a.drums.push({ s: s0 + o, k, v, sec });
      const lvl = on('drums', bi) ? sec.drums : 0, pat = sec.energy >= .9 ? patB : patA;
      if (sec.final) { if (dmax > 0) { D(0, 'K', 1); D(0, 'C', 1); } }
      else if (sec.build && lastBar) {
        for (let k = 0; k < BS; k++) if (k >= BS / 2 || k % 2 === 0) D(k, 'S', .35 + .65 * k / (BS - 1));
      } else if (lvl > 0) {
        const fill = lastBar && lvl >= 2 && next && !next.final && next.drums >= 2 ? fills[si % 2] : null;
        for (let k = 0; k < BS; k++) {
          if (fill && k >= BS - 4) {   // 'stop' leaves the last beat empty
            const j = k - BS + 4;
            if (fill === 'toms') D(k, j < 2 ? 'T' : 'S', .55 + .15 * j); else if (fill === 'roll') D(k, 'S', .5 + .16 * j); else if (fill === 'flam') { if (j === 0) D(k, 'K', 1); else if (j >= 2) D(k, 'S', .8 + .2 * (j - 2)); }
            continue;
          }
          if (pat[0][k] === 'x' && (lvl >= 2 || k === 0)) D(k, 'K', 1);
          if (lvl >= 2 && pat[1][k] !== '.') D(k, 'S', pat[1][k] === 'g' ? .4 : 1);
          if (pat[2][k] !== '.' && (lvl !== 2 || k % 2 === 0)) D(k, pat[2][k] === 'o' ? 'O' : 'H', k % 4 === 0 ? .9 : k % 2 === 0 ? .65 : .45);
        }
        if (bi === 0 && sec.energy >= .95) D(0, 'C', .9);
      }
    }
  });

  const song = {
    chip: C, chipId, mood: M, moodId, seed: seed >>> 0, opts: O, M, mode, tonicPc, bpm, speed, fps, swingF, F, sections, bars, BS, BEATS, meter: BEATS + '/4',
    key: NOTE[tonicPc] + ' ' + MODE_LABEL[mode],
    traits: { variety, form: names.join(' '), intro: introKind, archA, archB, arpA, arpB, bassA, bassB, drA, drB, penta, reg, fade: fadeEnd },
    name: rng.pick(NAMES.adj[moodId]) + '_' + rng.pick(NAMES.noun) + '.' + C.ext,
    echoF: speed * (bpm > 124 ? 3 : 2), abstract: a,
    rv: new Rng((Math.imul(seed >>> 0, 2654435761) ^ hashStr('timbre:' + chipId)) >>> 0),
  };
  for (const k in a) for (const ev of a[k]) ev.v *= ev.sec.dyn || 1;   // sections have their own level: verse under chorus, bridge under both
  song.musicFrames = F(bars * BS);
  song.fade = fadeEnd ? Math.min(12, 6 * barSec) : 0;
  song.totalFrames = song.musicFrames + Math.round((fadeEnd ? .4 : 1.6) * fps);
  song.dur = song.totalFrames / fps;
  song.kitTune = Math.pow(2, song.rv.f() * .9 - .45); song.kitSemi = song.rv.i(-3, 3); song.snLen = .8 + song.rv.f() * .5;
  const out = C.arr(song, a, mkCtx(song, a));
  song.voices = out.voices; song.post = out.post || {};
  return song;
}

// ───────────────────────── wavetables + synthesized "samples"
const TAU = Math.PI * 2;
function harmTable(len, amps) {
  const t = new Float32Array(len); let m = 0;
  for (let h = 0; h < amps.length; h++) if (amps[h]) for (let i = 0; i < len; i++) t[i] += amps[h] * Math.sin(TAU * (h + 1) * i / len);
  for (let i = 0; i < len; i++) m = Math.max(m, Math.abs(t[i]));
  for (let i = 0; i < len; i++) t[i] /= m || 1;
  return t;
}
function quant(t, levels) { for (let i = 0; i < t.length; i++) t[i] = Math.round((t[i] * .5 + .5) * (levels - 1)) / (levels - 1) * 2 - 1; return t; }
const sawAmps = (n, roll) => Array.from({ length: n }, (_, i) => Math.exp(-i / roll) / (i + 1));

let _bank = null;
function bank() {
  if (_bank) return _bank;
  const rnd = mulberry32(90210), nz = () => rnd() * 2 - 1;
  const mk = (sec, sr, fn) => { const n = Math.floor(sec * sr), d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = fn(i / sr, i, n); return d; };
  const nrm = d => { let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); for (let i = 0; i < d.length; i++) d[i] /= m || 1; return d; };
  const q8 = d => { for (let i = 0; i < d.length; i++) d[i] = Math.round(d[i] * 127) / 127; return d; };
  const lp = (d, fc, sr) => { const k = 1 - Math.exp(-TAU * fc / sr); let y = 0; for (let i = 0; i < d.length; i++) { y += k * (d[i] - y); d[i] = y; } return d; };
  const hp = (d, fc, sr) => { const k = Math.exp(-TAU * fc / sr); let y = 0, px = 0; for (let i = 0; i < d.length; i++) { const x = d[i]; y = k * (y + x - px); px = x; d[i] = y; } return d; };
  const fade = d => { const n = Math.min(64, d.length); for (let i = 0; i < n; i++) d[d.length - 1 - i] *= i / n; return d; };
  const shot = (d, sr, lin) => ({ d: fade(d), sr, bf: 261.626, ll: 0, lin });
  const loop = (d, sr, period, lin, ls) => ({ d, sr, bf: sr / period, ls: ls || 0, ll: d.length - (ls || 0), lin });
  const drums = (sr) => ({
    kick: nrm(mk(.24, sr, t => Math.sin(TAU * (48 * t + 130 / 30 * (1 - Math.exp(-30 * t)))) * Math.exp(-t * 13) + (t < .004 ? nz() * .5 : 0))),
    snare: nrm(hp(mk(.22, sr, t => nz() * Math.exp(-t * 17) * .85 + Math.sin(TAU * 186 * t) * Math.exp(-t * 26) * .7), 200, sr)),
    hat: nrm(hp(mk(.05, sr, t => nz() * Math.exp(-t * 80)), 4500, sr)),
    open: nrm(hp(mk(.3, sr, t => nz() * Math.exp(-t * 13)), 4500, sr)),
    tom: nrm(mk(.22, sr, t => Math.sin(TAU * (95 * t + 120 / 14 * (1 - Math.exp(-14 * t)))) * Math.exp(-t * 11))),
    crash: nrm(hp(mk(.9, sr, t => nz() * Math.exp(-t * 4.5)), 2500, sr)),
  });
  const B = {};

  // Paula-style: 8-bit, no interpolation
  const AS = 16574;
  const ad = drums(AS);
  B.amiga = { drums: {} };
  for (const k in ad) B.amiga.drums[k] = shot(q8(ad[k]), AS);
  B.amiga.pwm = loop(q8(nrm(lp(mk(512 / AS, AS, (t, i) => { const ph = (i % 64) / 64, du = .5 + .32 * Math.sin(TAU * i / 512); return (ph < du ? 1 : -1) - (2 * du - 1); }), 6500, AS))), AS, 64);
  B.amiga.saw = loop(q8(nrm(lp(mk(4096 / AS, AS, (t, i) => ((i / 64) % 1) + ((i * 65 / 4096) % 1) - 1), 6000, AS))), AS, 64);
  {
    const cyc = [];
    for (let c = 0; c < 9; c++) cyc.push(harmTable(128, sawAmps(22, 1.5 + 9 * Math.pow(1 - c / 8, 2))));
    const d = new Float32Array(9 * 128); cyc.forEach((t, c) => d.set(t, c * 128));
    B.amiga.bass = loop(q8(d), AS, 128, false, 8 * 128);
  }
  const chord = (len, cycles) => {
    const d = new Float32Array(len);
    cycles.forEach(([n, amp]) => { const hmax = Math.min(24, Math.floor(len / n / 2.2)); for (let h = 1; h <= hmax; h++) { const g = amp * Math.exp(-h / 9) / h; for (let i = 0; i < len; i++) d[i] += g * Math.sin(TAU * h * n * i / len + h * n); } });
    return nrm(d);
  };
  B.amiga.maj = loop(q8(chord(256, [[2, .5], [4, 1], [5, .9], [6, .9]])), AS, 64);
  B.amiga.min = loop(q8(chord(640, [[5, .5], [10, 1], [12, .9], [15, .9]])), AS, 64);
  B.amiga.pluck = loop(q8(harmTable(64, [1, .5, .3, .2, .12, .08, .05])), AS, 64);
  B.amiga.bell = loop(q8(harmTable(64, [1, 0, .4, 0, .25, 0, 0, .18])), AS, 64);
  B.amiga.organ = loop(q8(harmTable(64, [1, .6, 0, .45, 0, 0, 0, .25])), AS, 64);
  B.amiga.whistle = loop(q8(harmTable(64, [1, .12, .05])), AS, 64);
  B.amiga.nasal = loop(q8(harmTable(64, [.5, 1, .8, .6, .35, .2, .12, .08])), AS, 64);
  B.amiga.sq = loop(q8(harmTable(64, [1, 0, .33, 0, .2, 0, .14, 0, .11, 0, .09])), AS, 64);
  B.amiga.sub = loop(q8(harmTable(128, [1, 0, .33, 0, .2, 0, .1])), AS, 128);
  B.amiga.growl = loop(q8(harmTable(128, [1, .9, .25, .55, .15, .3, .1, .15])), AS, 128);

  // S-DSP-style: low-rate samples, interpolated (soft top end)
  const SS = 16000;
  const sd = drums(SS);
  B.snes = { drums: {} };
  for (const k in sd) B.snes.drums[k] = shot(lp(sd[k], 6500, SS), SS, true);
  const cyc = amps => loop(harmTable(64, amps), SS, 64, true);
  B.snes.flute = cyc([1, .32, .1, .04]);
  B.snes.brass = cyc([1, .7, .62, .5, .42, .28, .2, .13, .09, .06, .04]);
  B.snes.harp = cyc([1, .42, .2, .1, .05]);
  B.snes.bell = cyc([1, 0, .35, 0, .18, 0, 0, .2, 0, 0, .06]);
  B.snes.bass = cyc([1, .75, .5, .32, .2, .12, .08, .05]);
  B.snes.choir = cyc([1, .5, .85, .4, .5, .15, .08, .05]);
  B.snes.oboe = cyc([.45, 1, .8, .55, .3, .2, .1, .06]);
  B.snes.ocarina = cyc([1, .08, .16, .02]);
  B.snes.synth = cyc([1, 0, .33, 0, .2, 0, .14, 0, .11]);
  B.snes.glock = cyc([1, 0, 0, .5, 0, 0, 0, 0, .22]);
  B.snes.slap = cyc([1, .9, .7, .55, .45, .32, .25, .18, .12, .08]);
  B.snes.organ = cyc([1, .65, 0, .4, 0, 0, 0, .22]);
  B.snes.strings = loop(nrm(lp(mk(4096 / SS, SS, (t, i) => ((i / 64) % 1) + ((i * 65 / 4096) % 1) + ((i * 63 / 4096 + .3) % 1) * .7 - 1.35), 3200, SS)), SS, 64, true);

  // Mega Drive DAC: crunchy low-rate drums
  const GS = 11025, gd = drums(GS);
  B.gen = { drums: {} };
  for (const k in gd) B.gen.drums[k] = shot(quant(gd[k], 64), GS);

  // 4/5-bit wavetables
  const g4 = amps => quant(harmTable(32, amps), 16), p5 = amps => quant(harmTable(32, amps), 32);
  B.gb = { bass: g4([1, .45, .3, .15, .1]), soft: g4([1, 0, .2]), saw: g4(sawAmps(10, 6)), organ: g4([1, .6, 0, .4, 0, 0, 0, .2]), sq: g4([1, 0, .33, 0, .2, 0, .14]), nasal: g4([.5, 1, .7, .5, .3]) };
  B.pce = {
    lead: quant(harmTable(32, [1, .6, .45, .3, .2, .12]), 32), soft: quant(harmTable(32, [1, .25, .1]), 32), organ: quant(harmTable(32, [1, .5, 0, .5, 0, 0, 0, .25]), 32),
    bass: quant(harmTable(32, [1, .7, .3, .25, .1]), 32), sq: quant(harmTable(32, [1, 0, .33, 0, .2, 0, .14]), 32), bell: quant(harmTable(32, [1, 0, .4, 0, 0, .3]), 32),
    nasal: p5([.5, 1, .7, .5, .3, .15]), saw: p5(sawAmps(12, 7)), sub: p5([1, .3, .1]), growl: p5([1, .9, .25, .5, .15, .25]),
  };
  return (_bank = B);
}

// ───────────────────────── abstract tracks → chip events
const PRI = { K: 6, S: 5, T: 4, C: 3, O: 2, H: 1 };
function mkCtx(S, a) {
  const F = S.F, fps = S.fps;
  const len = (n, o) => Math.max(o.min || 1, Math.round((F(n.s + n.len) - F(n.s)) * (o.gate || 1)));
  const N = (notes, i, o = {}) => notes.map(n => ({ f: F(n.s) + (o.df || 0), n: len(n, o), p: n.p + (o.tr || 0), v: n.v * (o.v || 1), i }));
  const ord = S.rv.pick(['up', 'up', 'down', 'updown', 'oct']);   // order a fast arpeggio cycles in
  const cyc = ch => { const r = ch.map(x => x - ch[0]); return ord === 'down' ? r.slice().reverse() : ord === 'updown' ? r.concat(r.slice(1, -1).reverse()) : ord === 'oct' ? [r[0], r[1], r[2], r[0] + 12] : r; };
  const fast = (hits, i, o = {}) => hits.map(h => { const ch = o.four ? h.ch4 : h.ch; return { f: F(h.s), n: len(h, o), p: ch[0] + (o.tr || 0), v: h.v * (o.v || 1), i, arp: cyc(ch) }; });
  // real chords: long hits get the sustained patch, short ones the stab
  const poly = (k, iLong, iShort) => a.hits.map(h => { const lg = h.len >= 8; return { f: F(h.s), n: len(h, { gate: lg ? 1 : .8 }), p: h.ch[k], v: h.v, i: lg ? iLong : iShort }; });
  const dr = (kit) => {
    const by = new Map();
    for (const d of a.drums) { if (!kit[d.k]) continue; const c = by.get(d.s); if (!c || PRI[d.k] > PRI[c.k]) by.set(d.s, d); }
    return [...by.values()].sort((x, y) => x.s - y.s).map(d => { const k = kit[d.k]; return { f: F(d.s), n: Math.max(1, Math.round(k.n * fps)), p: k.p != null ? k.p : 60, v: d.v * (k.v || 1), i: k.i, dk: d.k }; });
  };
  // one spare voice: per section it plays chords (as a fast arp or a broken chord) or an echo of the lead
  const second = (iArp, iEcho, iSeq, o = {}) => {
    let out = [];
    for (const sec of S.sections) {
      const inS = n => n.sec === sec;
      if (sec.second === 'echo' && sec.lead) out = out.concat(N(a.lead.filter(inS), iEcho, { df: S.echoF, v: .5, gate: S.leadGate }));
      else if (sec.seq) out = out.concat(N(a.seq.filter(inS), iSeq, { gate: .85 }));
      else out = out.concat(fast(a.hits.filter(inS), iArp, { gate: .92, four: o.four }));
    }
    return out.sort((x, y) => x.f - y.f);
  };
  const seqOnly = (i, o) => N(a.seq.filter(n => S.seqAlways || n.sec.seq || n.sec.final), i, o);
  const lead = (i, alt) => a.lead.map(n => ({ f: F(n.s), n: len(n, { gate: S.leadGate, min: 2 }), p: n.p, v: n.v, i: alt && n.sec.alt ? alt : i }));
  return { N, fast, poly, dr, second, seqOnly, lead, F, fps };
}

// ───────────────────────── per-song timbre choices
// pick one variant; variants tagged with a tone are favoured by moods of that tone
const vary = (S, list) => { const w = {}; list.forEach((x, i) => { w[i] = x.t ? (x.t.includes(S.M.tone) ? 3 : .7) : 1.6; }); const c = Object.assign({}, list[+S.rv.w(w)]); delete c.t; return c; };
// a second lead voice for solos, some bridges and some choruses: another timbre, same articulation
function altLead(S, base, list, lead) {
  const v = vary(S, list), I = Object.assign({}, base, v);
  for (const k of ['a', 'd', 's']) if (!(k in v) && S.leadShape[k] != null) I[k] = S.leadShape[k];
  I.vib = lead.vib; if (lead.pt && !I.pl) I.pt = lead.pt;
  return I;
}
// give the lead its own articulation: envelope shape, note-start ornament, vibrato, sometimes tremolo
function shapeLead(S, I, o = {}) {
  const r = S.rv, m = S.M, legato = m.gate > .85;
  const sh = r.w(legato ? { sus: 3, organ: 2, swell: o.noSwell ? 0 : 2, pluck: 1 } : { sus: 3, pluck: 2.5, organ: 1.5, stac: 1.5 });
  S.leadShape = {};
  if (sh === 'pluck') { I.d = .2 + r.f() * .15; I.s = .22 + r.f() * .15; S.leadShape = { d: I.d, s: I.s }; }
  else if (sh === 'organ') { I.d = 0; I.s = 1; S.leadShape = { d: 0, s: 1 }; }
  else if (sh === 'swell') { I.a = .06 + r.f() * .05; S.leadShape = { a: I.a }; }
  S.leadGate = sh === 'stac' ? Math.max(.4, m.gate * .7) : sh === 'organ' ? Math.min(1, m.gate + .1) : m.gate;
  if (o.snes) S.leadGate = Math.max(S.leadGate, .7);
  const orn = o.noOrn || I.pl ? 'none' : r.w({ none: 5, oct: m.soft > .6 ? .4 : 1.8, fifth: .8, grace: 1.4, dip: .8 });
  if (orn === 'oct') I.pt = [12, 0]; else if (orn === 'fifth') I.pt = [7, 0]; else if (orn === 'grace') I.pt = [-2, -1, 0]; else if (orn === 'dip') I.pt = [1, 0];
  I.vib = [4.6 + r.f() * 2.2, (.14 + r.f() * .3) * m.vib, .1 + r.f() * .25];
  if (r.chance(.14)) I.trem = [r.pick([6, 8, 12]), .35];
  return I;
}
const nzI = (rate, d, g, o) => Object.assign({ k: 'noise', np: ftom(rate), d, s: 0, r: .01, g }, o);
const noiseKit = (S, R, g, o) => {   // R: clock rates for kick, snare, tom, hat, crash
  const t = S.kitTune, sl = S.snLen;
  return {
    K: { i: nzI(R[0] * t, .07, g, o), n: .06 }, S: { i: nzI(R[1] * t, .14 * sl, g * 1.04, o), n: .12 * sl }, T: { i: nzI(R[2] * t, .1, g * .9, Object.assign({}, o, { short: !!R[5] })), n: .09 },
    H: { i: nzI(R[3], .035, g * .52, o), n: .03 }, O: { i: nzI(R[3], .17, g * .52, o), n: .15 }, C: { i: nzI(R[4] * t, .5, g * .7, o), n: .45 },
  };
};
const kitOf = (S, D, g, o = {}) => {
  const I = (smp, gg) => ({ k: 'smp', smp, r: .02, g: gg }), p = 60 + S.kitSemi;
  return { K: { i: I(D.kick, g * 1.1), n: .22, p }, S: { i: I(D.snare, g), n: .2, p }, T: { i: I(D.tom, g), n: .2, p: p + 2 }, C: { i: I(D.crash, g * .6), n: .8 }, H: o.noHats ? null : { i: I(D.hat, g * .5), n: .05 }, O: o.noHats ? null : { i: I(D.open, g * .5), n: .25 } };
};
const hatsOf = (D, g) => ({ H: { i: { k: 'smp', smp: D.hat, r: .02, g }, n: .05 }, O: { i: { k: 'smp', smp: D.open, r: .02, g }, n: .25 }, C: { i: { k: 'smp', smp: D.crash, r: .05, g: g * 1.2 }, n: .8 } });
const triKick = (k, extra) => ({ K: { i: Object.assign({ k, pt: [24, 15, 8, 2, -3, -8], r: 0, g: .66 }, extra), p: 43, n: .095 }, T: { i: Object.assign({ k, pt: [9, 6, 3, 0, -2], r: 0, g: .66 }, extra), p: 55, n: .08 } });

// ───────────────────────── the chips
const CHIPS = {
  c64: {
    name: 'C64', sys: 'Commodore 64', sub: 'SID 6581', short: 'SID', ext: 'sid', fps: 50, vox: 3, stereo: false,
    arr(S, a, X) {
      const m = S.M, r = S.rv;
      const LB = { a: .01, d: .35, s: .75, r: .12, g: .44 }, LV = [
        { k: 'pulse', pwm: [.31, .3, .5], t: 'bright soft' }, { k: 'pulse', pwm: [1.3, .16, .3], t: 'bright' }, { k: 'pulse', pwm: [.07, .38, .5] },
        { k: 'saw', g: .4, t: 'dark bright' }, { k: 'tri', g: .78, t: 'soft' }, { k: 'pulse', duty: .5, pl: [0, 0, 12, 12], plSp: 1, g: .4, t: 'dark bright' },
      ];
      const lead = shapeLead(S, Object.assign({}, LB, vary(S, LV))), lead2 = altLead(S, LB, LV, lead);
      const bass = Object.assign({ a: 0, d: .22, s: .6, r: .05 }, vary(S, [{ k: 'saw', g: .45 }, { k: 'pulse', pwm: [.4, .2, .45], g: .41 }, { k: 'tri', g: .68, t: 'soft' }, { k: 'pulse', duty: .5, d: .12, s: .4, g: .42, t: 'dark' }]));
      const arp = { k: 'pulse', pwm: [.19 + r.f() * .3, .22, .42], arpSp: r.pick([1, 1, 2]), a: 0, d: r.pick([.5, .25]), s: r.pick([.55, .3]), r: .06, g: .25 };
      const seq = { k: r.pick(['pulse', 'pulse', 'tri']), pwm: [.19, .25, .4], a: 0, d: .2, s: .25, r: .08, g: .32 };
      const echo = { k: 'pulse', pwm: [.25, .2, .3], a: 0, d: .3, s: .6, r: .08, g: .34 };
      const t = S.kitTune;
      const kit = {
        K: { i: { ks: ['noise', 'tri'], np: ftom(2500 * t), pt: [0, 20, 11, 4, -2, -7], multi: true, d: .16, s: 0, r: .01, g: .95 }, p: 40, n: .1 },
        S: { i: { ks: ['noise', 'tri', 'noise'], np: ftom(9000 * t), pt: [0, 0, 0], multi: true, d: .14 * S.snLen, s: 0, r: .01, g: .5 }, p: 58, n: .12 * S.snLen },
        T: { i: { k: 'tri', pt: [10, 6, 3, 0, -3, -5], d: .15, s: 0, r: .01, g: .8 }, p: 52, n: .1 },
        H: { i: nzI(22000, .03, .22, { multi: true }), n: .03 }, O: { i: nzI(22000, .14, .22, { multi: true }), n: .12 }, C: { i: nzI(12000 * t, .45, .3, { multi: true }), n: .4 },
      };
      return {
        voices: [
          { name: 'Voice 1', ev: X.lead(lead, lead2) },
          { name: 'Voice 2', ev: X.N(a.bass, bass, { gate: .88 }), bus: true },
          { name: 'Voice 3', ev: X.second(arp, echo, seq, { four: true }), st: X.dr(kit) },
        ],
        post: { hp: 30, lp: 11000, filt: { base: (m.tone === 'dark' ? 450 : 700) + r.f() * 1100, oct: .6 + r.f() * 1.2, bars: r.pick([4, 8, 8, 16]), q: .3 + r.f() * .4 } },
      };
    },
  },
  nes: {
    name: 'NES', sys: 'Nintendo Entertainment System', sub: 'Ricoh 2A03', short: '2A03', ext: 'nsf', fps: 60, vox: 4, stereo: false,
    arr(S, a, X) {
      const r = S.rv;
      const LB = { k: 'pulse', a: 0, d: .35, s: .65, r: .07, q: 15, g: .5 }, LV = [
        { duty: .5, t: 'soft' }, { duty: .25 }, { duty: .125, t: 'dark bright' }, { duty: .25, ds: [.125, .125], t: 'bright' }, { duty: .5, ds: [.125, .25, .25] },
        { dl: [.125, .25, .5, .25], dlSp: 3, t: 'bright dark' }, { dl: [.25, .5], dlSp: 6, t: 'soft bright' },
      ];
      const lead = shapeLead(S, Object.assign({}, LB, vary(S, LV)), { noSwell: true }), lead2 = altLead(S, LB, LV, lead);
      const pl = r.chance(.5);
      const arp = { k: 'pulse', duty: r.pick([.5, .25, .125]), a: 0, d: pl ? .22 : .5, s: pl ? .15 : .45, r: .04, q: 15, arpSp: r.pick([1, 2, 2, 3]), g: .38 };
      const seq = { k: 'pulse', duty: r.pick([.25, .125, .5]), a: 0, d: .18, s: .2, r: .05, q: 15, g: .42 };
      const echo = { k: 'pulse', duty: r.pick([.125, .25]), a: 0, d: .3, s: .6, r: .05, q: 15, g: .44 };
      const tri = { k: 'ntri', r: 0, g: .66 };
      return {
        voices: [
          { name: 'Pulse 1', ev: X.lead(lead, lead2) },
          { name: 'Pulse 2', ev: X.second(arp, echo, seq) },
          { name: 'Triangle', ev: X.N(a.bass, tri, { gate: r.pick([.9, .9, .6]) }), st: X.dr(triKick('ntri')) },
          { name: 'Noise', ev: X.dr(noiseKit(S, [800, 6500, 2200, 32000, 15000, 1], .5, { q: 15 })) },
        ],
        post: { hp: 40, lp: 14000 },
      };
    },
  },
  gb: {
    name: 'Game Boy', sys: 'Game Boy', sub: 'Sharp LR35902', short: 'LR35902', ext: 'gbs', fps: 60, vox: 4, stereo: true,
    arr(S, a, X) {
      const r = S.rv, W = bank().gb, swap = r.chance(.22);   // swap: the wave channel sings and a pulse plays bass
      const pulseLead = Object.assign({ k: 'pulse', a: 0, d: .3, s: .7, r: .06, q: 15, g: .46 }, vary(S, [
        { duty: .5, t: 'soft' }, { duty: .25 }, { duty: .125, t: 'dark' }, { duty: .25, ds: [.5, .25], t: 'bright' }, { dl: [.125, .25, .5, .25], dlSp: 4, t: 'bright' }, { duty: .5, ds: [.125, .25] },
      ]));
      const waveLead = { k: 'wt', tbl: r.pick([W.saw, W.organ, W.sq, W.nasal]), ql: [0, .25, .5, 1], a: 0, d: .4, s: .6, r: .03, g: .56 };
      const lead = shapeLead(S, swap ? waveLead : pulseLead, { noSwell: true });
      const pl = r.chance(.5);
      const arp = { k: 'pulse', duty: r.pick([.125, .25, .5]), a: 0, d: pl ? .22 : .5, s: pl ? .15 : .5, r: .04, q: 15, arpSp: r.pick([1, 2, 2, 3]), g: .28 };
      const seq = { k: 'pulse', duty: r.pick([.25, .125]), a: 0, d: .16, s: .2, r: .05, q: 15, g: .34 };
      const echo = { k: 'pulse', duty: .125, a: 0, d: .3, s: .6, r: .05, q: 15, g: .38 };
      const wave = { k: 'wt', tbl: r.pick([W.bass, W.saw, W.bass, W.organ]), ql: [0, .25, .5, 1], a: 0, d: .5, s: .55, r: .02, g: .5 };
      const pbass = { k: 'pulse', duty: .5, a: 0, d: .3, s: .6, r: .03, q: 15, g: .5 };
      const side = r.pick([.65, -.65, .4]);
      return {
        voices: [
          { name: 'Pulse 1', ev: swap ? X.N(a.bass, pbass, { gate: .88 }) : X.lead(lead), st: swap ? X.dr(triKick('pulse', { duty: .5, q: 15, g: .5 })) : null, pan: swap ? 0 : -.15 },
          { name: 'Pulse 2', ev: X.second(arp, echo, seq), pan: side },
          { name: 'Wave', ev: swap ? X.lead(lead) : X.N(a.bass, wave, { gate: .9 }), st: swap ? null : X.dr(triKick('wt', { tbl: W.soft, g: .7 })) },
          { name: 'Noise', ev: X.dr(noiseKit(S, [600, 5200, 1800, 26000, 11000, 1], .36, { q: 15 })), pan: -side * .6 },
        ],
        post: { hp: 90, lp: 12000 },
      };
    },
  },
  amiga: {
    name: 'Amiga', sys: 'Commodore Amiga', sub: 'Paula 8364', short: 'Paula', ext: 'mod', fps: 50, vox: 4, stereo: true,
    arr(S, a, X) {
      const r = S.rv, A = bank().amiga;
      const LB = { k: 'smp', a: .005, d: .4, s: .75, r: .12, g: .56 }, LV = [
        { smp: A.pwm, t: 'soft bright' }, { smp: A.saw, t: 'bright' }, { smp: A.bell, g: .66, t: 'dark soft' }, { smp: A.organ, g: .6 }, { smp: A.whistle, g: .7, t: 'soft' },
        { smp: A.nasal, g: .5, t: 'dark bright' }, { smp: A.sq, g: .5 }, { smp: A.pluck, g: .64, t: 'soft' },
      ];
      const lead = shapeLead(S, Object.assign({}, LB, vary(S, LV))), lead2 = altLead(S, LB, LV, lead);
      const bass = Object.assign({ k: 'smp', a: 0, d: .35, s: .55, r: .05, g: .55 }, vary(S, [{ smp: A.bass }, { smp: A.sub, g: .7, t: 'soft' }, { smp: A.growl, g: .5, t: 'dark bright' }]));
      const cI = (smp, long) => ({ k: 'smp', smp, a: .004, d: long ? 1.2 : .28, s: .3, r: .08, g: .42 });
      const cs = { M: [cI(A.maj, 1), cI(A.maj, 0)], m: [cI(A.min, 1), cI(A.min, 0)] };
      const pluck = { k: 'smp', smp: r.pick([A.pluck, A.bell, A.sq]), a: 0, d: .22, s: .1, r: .1, g: .5 };
      const arpI = { k: 'smp', smp: r.pick([A.sq, A.pwm, A.pluck]), a: 0, d: .4, s: .4, r: .06, arpSp: r.pick([1, 2, 2]), g: .4 };
      const asArp = r.chance(.3);   // tracker-style 0xy arpeggio instead of sampled chords
      let chords = [];
      for (const sec of S.sections) {
        const inS = n => n.sec === sec;
        if (sec.seq) chords = chords.concat(X.N(a.seq.filter(inS), pluck, { gate: .9 }));
        else if (asArp) chords = chords.concat(X.fast(a.hits.filter(inS), arpI, { gate: .92 }));
        else chords = chords.concat(a.hits.filter(inS).map(h => ({ f: X.F(h.s), n: Math.max(1, Math.round((X.F(h.s + h.len) - X.F(h.s)) * .92)), p: h.root, v: h.v, i: cs[h.minor ? 'm' : 'M'][h.len >= 8 ? 0 : 1] })));
      }
      return {
        voices: [
          { name: 'Paula 0', ev: X.dr(kitOf(S, A.drums, .7)), pan: -1 },
          { name: 'Paula 1', ev: X.N(a.bass, bass, { gate: .9 }), pan: 1 },
          { name: 'Paula 2', ev: chords.sort((x, y) => x.f - y.f), pan: 1 },
          { name: 'Paula 3', ev: X.lead(lead, lead2), pan: -1 },
        ],
        post: { hp: 25, lp: r.pick([5200, 6800, 6800, 9000]), lp2: 9000, xfeed: .42 },
      };
    },
  },
  snes: {
    name: 'SNES', sys: 'Super Nintendo', sub: 'Sony SPC700', short: 'SPC700', ext: 'spc', fps: 60, vox: 8, stereo: true,
    arr(S, a, X) {
      const m = S.M, r = S.rv, W = bank().snes;
      const LB = { k: 'smp', a: .025, d: .3, s: .8, r: .12, g: .5 }, LV = [
        { smp: W.flute, a: .04, g: .6, t: 'soft' }, { smp: W.brass, g: .46, t: 'bright' }, { smp: W.choir, a: .03, t: 'dark soft' }, { smp: W.oboe, g: .46, t: 'dark bright' },
        { smp: W.ocarina, g: .66, t: 'soft' }, { smp: W.synth, g: .46, t: 'bright dark' }, { smp: W.strings, a: .05, g: .5 }, { smp: W.organ, g: .5 }, { smp: W.bell, a: 0, d: .5, s: .3, g: .6, t: 'soft dark' },
      ];
      const lead = shapeLead(S, Object.assign({}, LB, vary(S, LV)), { snes: true }), lead2 = altLead(S, LB, LV, lead);
      const harm = Object.assign({}, lead, { g: lead.g * .55, trem: null });
      const padS = r.pick([W.strings, W.strings, W.choir, W.organ]);
      const pad = { k: 'smp', smp: padS, a: .12, d: .5, s: .8, r: .25, g: padS === W.strings ? .2 : .16 };
      const stab = { k: 'smp', smp: r.pick([W.strings, W.brass, W.organ]), a: .01, d: .25, s: .3, r: .1, g: .26 };
      const harp = { k: 'smp', smp: vary(S, [{ s: W.harp }, { s: W.bell, t: 'dark' }, { s: W.glock, t: 'soft bright' }, { s: W.synth, t: 'bright' }]).s, a: 0, d: .3, s: .05, r: .2, g: .42 };
      const bass = Object.assign({ k: 'smp', a: 0, d: .3, s: .55, r: .06, g: .54 }, vary(S, [{ smp: W.bass }, { smp: W.slap, g: .43, t: 'bright' }, { smp: W.organ, g: .47, t: 'dark' }, { smp: W.ocarina, g: .7, t: 'soft' }]));
      S.seqAlways = r.chance(.5);
      return {
        voices: [
          { name: 'Lead', ev: X.lead(lead, lead2), pan: .1 },
          { name: 'Harmony', ev: X.N(a.harm, harm, { gate: Math.max(S.leadGate, .8), min: 2 }), pan: -.35 },
          { name: 'Pad 1', ev: X.poly(1, pad, stab), pan: -.6 },
          { name: 'Pad 2', ev: X.poly(2, pad, stab), pan: .6 },
          { name: 'Pluck', ev: X.seqOnly(harp, { gate: 1, tr: m.seqOct ? 0 : 12 }), pan: r.pick([.4, -.4]) },
          { name: 'Bass', ev: X.N(a.bass, bass, { gate: .9 }) },
          { name: 'Drums', ev: X.dr(kitOf(S, W.drums, .75, { noHats: true })), pan: -.1 },
          { name: 'Cymbals', ev: X.dr(hatsOf(W.drums, .3)), pan: .3 },
        ],
        post: { hp: 25, lp: 9500, echo: { sec: Math.min(.24, r.pick([S.echoF, S.echoF, S.speed * 2, S.speed * 4]) / S.fps), fb: .25 + r.f() * .25, mix: .2 + r.f() * .2, damp: .45 } },
      };
    },
  },
  genesis: {
    name: 'Mega Drive', sys: 'Sega Mega Drive / Genesis', sub: 'Yamaha YM2612', short: 'YM2612', ext: 'vgm', fps: 60, vox: 9, stereo: true,
    arr(S, a, X) {
      const r = S.rv, D = bank().gen.drums;
      const LB = { k: 'fm', a: .01, d: .28, s: .8, r: .09, g: .46 }, LV = [
        { fm: { r: 1, i: 2.4, is: .6, id: .18, fb: .35 }, t: 'bright' }, { fm: { r: 2, i: 1.3, is: .7, id: .2, fb: .15 }, g: .5, t: 'soft' },
        { fm: { r: 1, i: 3.2, is: .7, id: .15, fb: .8 }, g: .4, t: 'dark' }, { fm: { r: 3, i: 1.6, is: .5, id: .25, fb: .1 }, t: 'bright dark' },
        { fm: { r: 1, i: .7, is: .8, id: .3, fb: 0 }, g: .56, t: 'soft' }, { fm: { r: 1, i: 1.6, is: .9, id: .2, fb: .5, r2: 2, i2: .8 }, g: .42 },
        { fm: { r: .5, i: 1.8, is: .8, id: .2, fb: .2 }, g: .46, t: 'dark soft' }, { fm: { r: 3.5, i: 1.4, is: .15, id: .35, fb: 0 }, d: .5, s: .35, g: .5, t: 'soft bright' },
      ];
      const lead = shapeLead(S, Object.assign({}, LB, vary(S, LV))), lead2 = altLead(S, LB, LV, lead);
      const bass = Object.assign({ k: 'fm', a: 0, d: .3, s: .65, r: .05, g: .46 }, vary(S, [
        { fm: { r: 1, i: 3.4, is: .25, id: .12, fb: .45 } }, { fm: { r: .5, i: 2.2, is: .5, id: .2, fb: .3 }, t: 'dark' }, { fm: { r: 2, i: 2.4, is: .15, id: .08, fb: .2 }, t: 'bright' }, { fm: { r: 1, i: 1, is: .6, id: .3, fb: 0 }, g: .54, t: 'soft' },
      ]));
      const long = vary(S, [{ k: 'fm', fm: { r: 1, i: 1.1, is: .5, id: .6, fb: .1, r2: 3, i2: .25 }, a: .03, d: .8, s: .6, r: .2, g: .2 }, { k: 'fm', fm: { r: 2, i: .8, is: .7, id: .5, fb: 0 }, a: .06, d: .6, s: .7, r: .25, g: .2 }, { k: 'fm', fm: { r: 1, i: 2, is: .6, id: .4, fb: .4 }, a: .04, d: .5, s: .6, r: .2, g: .15 }]);
      const short = vary(S, [{ k: 'fm', fm: { r: 1, i: 1.8, is: .2, id: .15, fb: .2, r2: 14, i2: .35 }, a: .002, d: .3, s: .25, r: .1, g: .26 }, { k: 'fm', fm: { r: 1, i: 2.6, is: .4, id: .1, fb: .4 }, a: .002, d: .2, s: .3, r: .08, g: .2 }, { k: 'fm', fm: { r: 3, i: 1.2, is: .1, id: .2, fb: 0 }, a: 0, d: .25, s: .1, r: .1, g: .26 }]);
      const psg = { k: 'pulse', duty: .5, a: 0, d: .16, s: .15, r: .05, q: 15, g: .2 };
      const echo = { k: 'pulse', duty: .5, a: 0, d: .3, s: .6, r: .05, q: 15, g: .18 };
      S.seqAlways = r.chance(.45);
      return {
        voices: [
          { name: 'FM 1', ev: X.lead(lead, lead2), pan: .1 },
          { name: 'FM 2', ev: X.N(a.bass, bass, { gate: .88 }) },
          { name: 'FM 3', ev: X.poly(0, long, short), pan: -.5 }, { name: 'FM 4', ev: X.poly(1, long, short), pan: .5 }, { name: 'FM 5', ev: X.poly(2, long, short), pan: -.2 },
          { name: 'DAC', ev: X.dr(kitOf(S, D, .8, { noHats: true })) },
          { name: 'PSG 1', ev: X.seqOnly(psg, { gate: .85, tr: S.M.seqOct ? 0 : 12 }), pan: .45 },
          { name: 'PSG 2', ev: X.N(a.harm, Object.assign({}, echo, { g: .22 }), { gate: S.leadGate, min: 2 }).concat(X.N(a.lead.filter(n => !n.sec.harm && !n.sec.counter), echo, { df: S.echoF, v: .55, gate: S.leadGate })).sort((x, y) => x.f - y.f), pan: -.45 },
          { name: 'PSG noise', ev: X.dr({ H: { i: nzI(28000, .03, .16, { q: 15 }), n: .03 }, O: { i: nzI(28000, .16, .16, { q: 15 }), n: .14 }, C: { i: nzI(12000, .5, .22, { q: 15 }), n: .45 } }), pan: .2 },
        ],
        post: { hp: 25, lp: 8500, drive: 1.15 },
      };
    },
  },
  zx: {
    name: 'ZX Spectrum', sys: 'ZX Spectrum 128 / Atari ST', sub: 'AY-3-8910', short: 'AY-3-8910', ext: 'ay', fps: 50, vox: 3, stereo: true,
    arr(S, a, X) {
      const m = S.M, r = S.rv, buzz = r.chance(m.tone === 'dark' ? .7 : .25);
      // the AY only has square waves, so its character comes from "ornaments": tiny looping pitch tables
      const LB = { k: 'pulse', duty: .5, a: 0, d: .35, s: .7, r: .07, qlog: true, g: .44 }, LV = [
        {}, {}, { pl: [0, 12], plSp: 1, g: .4, t: 'bright dark' }, { pl: [0, 0, 7, 7], plSp: 1, g: .4, t: 'bright' }, { pl: [0, 0, 0, 12], plSp: 2, g: .42 }, { pl: [0, .25, 0, -.25], plSp: 1, t: 'dark soft' },
      ];
      const lead = shapeLead(S, Object.assign({}, LB, vary(S, LV)), { noSwell: true }), lead2 = altLead(S, LB, LV, lead);
      const pl = r.chance(.5);
      const arp = { k: 'pulse', duty: .5, a: 0, d: pl ? .2 : .5, s: pl ? .15 : .5, r: .04, qlog: true, arpSp: r.pick([1, 1, 2]), g: .26 };
      const seq = { k: 'pulse', duty: .5, a: 0, d: .16, s: .2, r: .05, qlog: true, g: .32 };
      const echo = { k: 'pulse', duty: .5, a: 0, d: .3, s: .5, r: .05, qlog: true, g: .3 };
      const bass = buzz ? { k: 'ssaw', a: 0, d: .4, s: .7, r: .03, g: .5 } : { k: 'pulse', duty: .5, a: 0, d: r.pick([.2, .1]), s: r.pick([.6, .35]), r: .03, qlog: true, g: .46 };
      const t = S.kitTune;
      const kit = {
        K: { i: { ks: ['noise', 'pulse'], np: ftom(1800 * t), pt: [0, 16, 9, 3, -3, -8], duty: .5, d: .14, s: 0, r: .01, g: .6 }, p: 40, n: .1 },
        S: { i: nzI(5500 * t, .13 * S.snLen, .42, { qlog: true }), n: .12 * S.snLen }, T: { i: { k: 'pulse', duty: .5, pt: [9, 6, 3, 0, -3], d: .14, s: 0, r: .01, g: .5 }, p: 52, n: .09 },
        H: { i: nzI(18000, .03, .2, { qlog: true }), n: .03 }, O: { i: nzI(18000, .14, .2, { qlog: true }), n: .12 }, C: { i: nzI(9000 * t, .45, .28, { qlog: true }), n: .4 },
      };
      const side = r.pick([.5, -.5]);
      return {
        voices: [
          { name: 'Tone A', ev: X.lead(lead, lead2), pan: -side },
          { name: 'Tone B', ev: X.second(arp, echo, seq, { four: true }), st: X.dr(kit), pan: side },
          { name: 'Tone C', ev: X.N(a.bass, bass, { gate: .88 }) },
        ],
        post: { hp: 35, lp: 10000 },
      };
    },
  },
  pce: {
    name: 'PC Engine', sys: 'PC Engine / TurboGrafx-16', sub: 'Hudson HuC6280', short: 'HuC6280', ext: 'hes', fps: 60, vox: 6, stereo: true,
    arr(S, a, X) {
      const r = S.rv, W = bank().pce;
      const LB = { k: 'wt', a: 0, d: .35, s: .75, r: .08, q: 31, g: .5 }, LV = [
        { tbl: W.lead, t: 'bright' }, { tbl: W.soft, g: .6, t: 'soft' }, { tbl: W.organ, t: 'dark soft' }, { tbl: W.sq }, { tbl: W.nasal, g: .46, t: 'dark bright' }, { tbl: W.saw, g: .44, t: 'bright dark' }, { tbl: W.bell, d: .45, s: .35, g: .56, t: 'soft' },
      ];
      const lead = shapeLead(S, Object.assign({}, LB, vary(S, LV)), { noSwell: true }), lead2 = altLead(S, LB, LV, lead);
      const echo = Object.assign({}, lead, { g: lead.g * .84, vib: null, trem: null });
      const harm = Object.assign({}, lead, { g: lead.g * .56, trem: null });
      const pl = r.chance(.5);
      const arp = { k: 'wt', tbl: r.pick([W.sq, W.organ, W.nasal]), a: 0, d: pl ? .22 : .5, s: pl ? .15 : .5, r: .05, q: 31, arpSp: r.pick([1, 2, 2, 3]), g: .26 };
      const seq = { k: 'wt', tbl: r.pick([W.bell, W.sq, W.soft]), a: 0, d: .2, s: .15, r: .08, q: 31, g: .36 };
      const pad = { k: 'wt', tbl: r.pick([W.soft, W.organ, W.sub]), a: .05, d: .6, s: .7, r: .15, q: 31, g: .2 };
      const bass = Object.assign({ k: 'wt', a: 0, d: .3, s: .6, r: .04, q: 31, g: .5 }, vary(S, [{ tbl: W.bass }, { tbl: W.growl, g: .43, t: 'dark bright' }, { tbl: W.sub, g: .6, t: 'soft' }, { tbl: W.saw, g: .38, t: 'bright' }]));
      const v2 = X.N(a.harm, harm, { gate: S.leadGate, min: 2 }).concat(X.N(a.lead.filter(n => !n.sec.harm && !n.sec.counter), echo, { df: S.echoF, v: .5, gate: S.leadGate })).sort((x, y) => x.f - y.f);
      let v3 = [];
      for (const sec of S.sections) { const inS = n => n.sec === sec; v3 = v3.concat(sec.seq ? X.N(a.seq.filter(inS), seq, { gate: .9 }) : X.fast(a.hits.filter(inS), arp, { gate: .92 })); }
      const side = r.pick([.6, -.6]);
      return {
        voices: [
          { name: 'Wave 1', ev: X.lead(lead, lead2), pan: -.1 },
          { name: 'Wave 2', ev: v2, pan: side },
          { name: 'Wave 3', ev: v3.sort((x, y) => x.f - y.f), pan: -side * .9 },
          { name: 'Wave 4', ev: a.pad.map(h => ({ f: X.F(h.s), n: X.F(h.s + h.len) - X.F(h.s), p: h.ch[1], v: h.v, i: pad })), pan: side * .5 },
          { name: 'Wave 5', ev: X.N(a.bass, bass, { gate: .9 }), st: X.dr(triKick('wt', { tbl: W.soft, g: .7 })) },
          { name: 'Noise', ev: X.dr(noiseKit(S, [700, 6000, 2000, 30000, 13000, 0], .35, { q: 31 })), pan: .15 },
        ],
        post: { hp: 30, lp: 12000 },
      };
    },
  },
};

// ───────────────────────── renderer: events → PCM, one video frame at a time (like a real sound driver)
const _now = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
const AYQ = g => { if (g <= .004) return 0; const n = Math.round(15 + 2 * Math.log2(g)); return n <= 0 ? 0 : Math.pow(2, (Math.min(15, n) - 15) / 2); };
const blep = (t, dt) => t < dt ? (t /= dt, t + t - t * t - 1) : t > 1 - dt ? (t = (t - 1) / dt, t * t + t + t + 1) : 0;

function* renderGen(song, budget) {
  budget = budget || 10;
  const fps = song.fps, TF = song.totalFrames, V = song.voices, post = song.post;
  const N = Math.round(TF * SR / fps);
  const L = new Float32Array(N), R = new Float32Array(N);
  const maxN = Math.ceil(SR / fps) + 4;
  const tmp = new Float32Array(maxN), bus = post.filt ? new Float32Array(maxN) : null;
  const act = V.map(() => new Uint8Array(TF));
  const lane = ev => ev && ev.length ? { ev, i: 0, cur: null } : null;
  const st = V.map((v, i) => {
    const pan = v.pan || 0, a = (pan + 1) * Math.PI / 4;
    return { ph: (i * .37) % 1, mph: 0, m2ph: 0, z: 0, lf: (0x2a51 + i * 977) | 1, nacc: 0, nval: 0, pos: 0, g: 0, last: null, l0: lane(v.ev), l1: lane(v.st), pl: Math.cos(a), pr: Math.sin(a) };
  });
  let flo = 0, fbd = 0;   // SID filter state
  let tick = _now();

  for (let fr = 0; fr < TF; fr++) {
    const s0 = Math.round(fr * SR / fps), n = Math.round((fr + 1) * SR / fps) - s0;
    if (bus) bus.fill(0, 0, n);
    for (let vi = 0; vi < V.length; vi++) {
      const s = st[vi];
      let ln = s.l0;
      if (ln) while (ln.i < ln.ev.length && ln.ev[ln.i].f <= fr) ln.cur = ln.ev[ln.i++];
      const l1 = s.l1;
      if (l1) { while (l1.i < l1.ev.length && l1.ev[l1.i].f <= fr) l1.cur = l1.ev[l1.i++]; if (l1.cur && fr < l1.cur.f + l1.cur.n) ln = l1; }
      const e = ln && ln.cur;
      let g = 0, I = null, freq = 440, t = 0, age = 0, p = 60;
      if (e) {
        I = e.i; age = fr - e.f; t = age / fps;
        const a = I.a || 0, d = I.d || 0, sus = I.s == null ? 1 : I.s;
        const held = tt => tt < a ? tt / a : d > 0 ? sus + (1 - sus) * Math.exp(-5 * (tt - a) / d) : sus;
        let lvl;
        if (age < e.n) lvl = held(t);
        else { const r = I.r == null ? .02 : I.r; lvl = r > 0 ? held(e.n / fps) * Math.exp(-5 * (age - e.n) / fps / r) : 0; if (lvl < .004) lvl = 0; }
        if (I.trem) lvl *= 1 - I.trem[1] * (.5 + .5 * Math.sin(TAU * I.trem[0] * t));
        let gq = lvl * e.v;
        if (I.q) gq = Math.round(gq * I.q) / I.q;
        else if (I.ql) { let b = 0; for (const x of I.ql) if (Math.abs(x - gq) < Math.abs(b - gq)) b = x; gq = b; }
        else if (I.qlog) gq = AYQ(gq);
        g = gq * I.g;
        act[vi][fr] = Math.min(255, gq * 255) | 0;
        p = e.p;
        if (e.arp) p += e.arp[Math.floor(age / (I.arpSp || 1)) % e.arp.length];
        if (I.pt) p += I.pt[age < I.pt.length ? age : I.pt.length - 1];
        if (I.pl) p += I.pl[Math.floor(age / (I.plSp || 1)) % I.pl.length];
        if (I.vib && I.vib[1] && t > I.vib[2]) p += I.vib[1] * Math.sin(TAU * I.vib[0] * (t - I.vib[2])) * Math.min(1, (t - I.vib[2]) * 4);
        freq = mtof(p);
      }
      if (g < 1e-4 && s.g < 1e-4) { s.g = 0; continue; }
      if (!I) { s.g = 0; continue; }
      const kn = I.ks ? I.ks[age < I.ks.length ? age : I.ks.length - 1] : I.k;
      const inc = Math.min(.49, freq / SR);
      switch (kn) {
        case 'pulse': {
          let du = I.duty == null ? .5 : I.duty;
          if (I.dl) du = I.dl[Math.floor(age / (I.dlSp || 1)) % I.dl.length];
          if (I.ds && age < I.ds.length) du = I.ds[age];
          if (I.pwm) { const x = (I.pwm[0] * fr / fps + vi * .31) % 1; du = I.pwm[2] + I.pwm[1] * (x < .5 ? 4 * x - 1 : 3 - 4 * x); }
          let ph = s.ph; const dc = 2 * du - 1;
          for (let i = 0; i < n; i++) {
            let d2 = ph - du; if (d2 < 0) d2 += 1;
            tmp[i] = (ph < du ? 1 : -1) + blep(ph, inc) - blep(d2, inc) - dc;
            ph += inc; if (ph >= 1) ph -= 1;
          }
          s.ph = ph; break;
        }
        case 'saw': { let ph = s.ph; for (let i = 0; i < n; i++) { tmp[i] = 2 * ph - 1 - blep(ph, inc); ph += inc; if (ph >= 1) ph -= 1; } s.ph = ph; break; }
        case 'ssaw': { let ph = s.ph; for (let i = 0; i < n; i++) { tmp[i] = ((ph * 16) | 0) / 7.5 - 1; ph += inc; if (ph >= 1) ph -= 1; } s.ph = ph; break; }
        case 'tri': { let ph = s.ph; for (let i = 0; i < n; i++) { tmp[i] = 4 * Math.abs(ph - .5) - 1; ph += inc; if (ph >= 1) ph -= 1; } s.ph = ph; break; }
        case 'ntri': { let ph = s.ph; for (let i = 0; i < n; i++) { const x = (ph * 32) | 0; tmp[i] = (x < 16 ? 15 - x : x - 16) / 7.5 - 1; ph += inc; if (ph >= 1) ph -= 1; } s.ph = ph; break; }
        case 'wt': { let ph = s.ph; const tb = I.tbl, tl = tb.length; for (let i = 0; i < n; i++) { tmp[i] = tb[(ph * tl) | 0]; ph += inc; if (ph >= 1) ph -= 1; } s.ph = ph; break; }
        case 'noise': {
          const rate = mtof(I.np != null ? I.np : p) / SR, tap = I.short ? 6 : 1, multi = I.multi;
          let acc = s.nacc, lf = s.lf, cur = s.nval;
          for (let i = 0; i < n; i++) {
            acc += rate;
            if (acc >= 1) {
              let k = acc | 0; acc -= k; if (k > 12) k = 12;
              let sum = 0;
              for (let j = 0; j < k; j++) { const bit = (lf ^ (lf >> tap)) & 1; lf = (lf >> 1) | (bit << 14); sum += multi ? (lf & 255) / 127.5 - 1 : (lf & 1 ? 1 : -1); }
              cur = sum / k;
            }
            tmp[i] = cur;
          }
          s.nacc = acc; s.lf = lf; s.nval = cur; break;
        }
        case 'smp': {
          const sm = I.smp, d = sm.d, end = d.length, ll = sm.ll, lin = sm.lin, rate = freq / sm.bf * sm.sr / SR;
          if (s.last !== e) { s.pos = 0; s.last = e; }
          let pos = s.pos;
          for (let i = 0; i < n; i++) {
            if (pos >= end) { if (ll > 0) { while (pos >= end) pos -= ll; } else { tmp[i] = 0; continue; } }
            const ip = pos | 0;
            if (lin) { const x = d[ip], y = ip + 1 < end ? d[ip + 1] : ll > 0 ? d[ip + 1 - ll] : 0; tmp[i] = x + (y - x) * (pos - ip); } else tmp[i] = d[ip];
            pos += rate;
          }
          s.pos = pos; break;
        }
        case 'fm': {
          const f = I.fm, dec = Math.exp(-5 * t / f.id), idx = f.i * (f.is + (1 - f.is) * dec), i2 = f.i2 ? f.i2 * dec : 0, fb = (f.fb || 0) * 1.6;
          let cp = s.ph, mp = s.mph, m2 = s.m2ph, z = s.z; const mi = inc * f.r, m2i = inc * (f.r2 || 0);
          for (let i = 0; i < n; i++) {
            const mo = Math.sin(TAU * mp + fb * z); z = (z + mo) * .5;
            let ph = TAU * cp + idx * mo; if (i2) ph += i2 * Math.sin(TAU * m2);
            tmp[i] = Math.sin(ph);
            cp += inc; if (cp >= 1) cp -= 1; mp += mi; if (mp >= 1) mp -= Math.floor(mp); m2 += m2i; if (m2 >= 1) m2 -= Math.floor(m2);
          }
          s.ph = cp; s.mph = mp; s.m2ph = m2; s.z = z; break;
        }
      }
      // mix with a ~1 ms gain ramp so volume steps don't click
      const g0 = s.g, rn = Math.min(n, 44), dg = (g - g0) / rn;
      if (V[vi].bus) {
        for (let i = 0; i < rn; i++) bus[i] += tmp[i] * (g0 + dg * i);
        for (let i = rn; i < n; i++) bus[i] += tmp[i] * g;
      } else {
        const pl = s.pl, pr = s.pr;
        for (let i = 0; i < rn; i++) { const x = tmp[i] * (g0 + dg * i); L[s0 + i] += x * pl; R[s0 + i] += x * pr; }
        for (let i = rn; i < n; i++) { const x = tmp[i] * g; L[s0 + i] += x * pl; R[s0 + i] += x * pr; }
      }
      s.g = g;
    }
    if (bus) {   // SID: resonant low-pass with a slow sweep
      const F0 = post.filt, fc = F0.base * Math.pow(2, F0.oct * Math.sin(TAU * fr / (F0.bars * 16 * song.speed)));
      const f = 2 * Math.sin(Math.PI * Math.min(6500, fc) / SR), q = 1 - F0.q;
      for (let i = 0; i < n; i++) { flo += f * fbd; const hi = bus[i] - flo - q * fbd; fbd += f * hi; const y = flo * .7071; L[s0 + i] += y; R[s0 + i] += y; }
    }
    if ((fr & 31) === 0 && _now() - tick > budget) { yield fr / TF * .9; tick = _now(); }
  }

  // ── output stage of the machine
  const one = (buf, fc, high) => {
    const k = 1 - Math.exp(-TAU * fc / SR); let y = 0;
    if (high) for (let i = 0; i < N; i++) { y += k * (buf[i] - y); buf[i] -= y; }
    else for (let i = 0; i < N; i++) { y += k * (buf[i] - y); buf[i] = y; }
  };
  for (const b of [L, R]) { one(b, post.hp || 30, true); if (post.lp) one(b, post.lp); if (post.lp2) one(b, post.lp2); }
  yield .93;
  if (post.drive) for (const b of [L, R]) for (let i = 0; i < N; i++) b[i] = Math.tanh(b[i] * post.drive);
  if (post.echo) {
    const E = post.echo, D = Math.max(64, Math.round(E.sec * SR)), bl = new Float32Array(D), br = new Float32Array(D), k = 1 - E.damp;
    let pp = 0, fl = 0, frr = 0;
    for (let i = 0; i < N; i++) {
      const el = bl[pp], er = br[pp];
      fl += k * (el - fl); frr += k * (er - frr);
      bl[pp] = L[i] + frr * E.fb; br[pp] = R[i] + fl * E.fb;
      L[i] += el * E.mix; R[i] += er * E.mix;
      if (++pp >= D) pp = 0;
    }
  }
  if (post.xfeed) { const x = post.xfeed, c = 1 / (1 + x); for (let i = 0; i < N; i++) { const l = L[i], r = R[i]; L[i] = (l + x * r) * c; R[i] = (r + x * l) * c; } }
  yield .96;
  let sq = 0, pk = 0, cnt = 0;
  for (let i = 0; i < N; i += 2) { const l = L[i], r = R[i], m = Math.max(Math.abs(l), Math.abs(r)); if (m > pk) pk = m; if (m > .002) { sq += l * l + r * r; cnt += 2; } }
  const rms = Math.sqrt(sq / Math.max(1, cnt));
  let gain = rms > 0 ? .17 / rms : 1;
  if (pk * gain > 1.5) gain = 1.5 / pk;
  const fadeN = Math.min(N, Math.round(.05 * SR));
  for (const b of [L, R]) {
    for (let i = 0; i < N; i++) { let y = b[i] * gain; const a = y < 0 ? -y : y; if (a > .7) y = (y < 0 ? -1 : 1) * (.7 + .3 * Math.tanh((a - .7) / .3)); b[i] = y; }
    for (let i = 0; i < fadeN; i++) b[N - 1 - i] *= i / fadeN;
    if (song.fade) {   // fade-out ending
      const end = Math.min(N, Math.round(song.musicFrames * SR / fps)), n0 = Math.max(0, end - Math.round(song.fade * SR));
      for (let i = n0; i < N; i++) { const x = i >= end ? 0 : 1 - (i - n0) / (end - n0); b[i] *= x * x; }
    }
  }
  yield 1;
  return { L, R, act, sr: SR, rms: rms * gain, peak: Math.min(1, pk * gain), gain };
}
function renderSync(song) { const g = renderGen(song, 1e9); let r; do { r = g.next(); } while (!r.done); return r.value; }

function wav(L, R, sr) {
  const n = L.length, buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
  const o = new Int16Array(buf, 44);
  for (let i = 0; i < n; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
  return buf;
}

const Engine = { SR, CHIPS, MOODS, NOTE, compose, renderGen, renderSync, wav, Rng, hashStr, mtof };
if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
