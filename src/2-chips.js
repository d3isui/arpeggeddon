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
