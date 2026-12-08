// ───────────────────────── interface
const E = Engine, $ = id => document.getElementById(id);
const shell = window.shell || null;
const framed = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
if (shell) document.body.classList.add('shell');
const store = {
  get(k, d) { try { const v = localStorage.getItem('arpeggeddon:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('arpeggeddon:' + k, JSON.stringify(v)); } catch (e) { /* storage is optional */ } },
};
const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

// each system skins the player: case plastic, key caps, and its own screen colours
const SKINS = {
  c64: { case: '#b8a98c', ink: '#2b241b', key: '#4b4036', keyInk: '#efe6d2', accent: '#352879', onAccent: '#cfcaff', accent2: '#6c5eb5', lcd: '#352879', fg: '#b7b1ff', dim: '#7b70d6', hi: '#b8c76f', art: ['#000000', '#352879', '#6f3d86', '#6c5eb5', '#70a4b2', '#b8c76f'] },
  nes: { case: '#d3d0c8', ink: '#1c1c1e', key: '#232326', keyInk: '#f0efe9', accent: '#c8281e', onAccent: '#fff4f0', accent2: '#6a6a70', lcd: '#111114', fg: '#f2f1ea', dim: '#8a898e', hi: '#f0483c', art: ['#000000', '#2a1a6e', '#a01a5c', '#e04a20', '#f0a030', '#f8e0a8'] },
  gb: { case: '#c7c5bb', ink: '#26262e', key: '#2f2f38', keyInk: '#e8e8ee', accent: '#8a1c50', onAccent: '#ffe9f3', accent2: '#2a2d7a', lcd: '#9bbc0f', fg: '#0f380f', dim: '#306230', hi: '#0f380f', art: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'] },
  amiga: { case: '#e0dbcd', ink: '#27251f', key: '#f4f1e8', keyInk: '#27251f', accent: '#0055aa', onAccent: '#ffffff', accent2: '#ff8800', lcd: '#0055aa', fg: '#ffffff', dim: '#93bbea', hi: '#ffa030', art: ['#000022', '#002a66', '#0055aa', '#aa4488', '#ff8800', '#ffffff'] },
  snes: { case: '#cdcbd4', ink: '#25232e', key: '#3a3844', keyInk: '#efedf6', accent: '#5e4fb0', onAccent: '#f3eeff', accent2: '#9b8bd8', lcd: '#1b1533', fg: '#ece6ff', dim: '#8a7ad0', hi: '#f5c84c', art: ['#120c26', '#3a2a7c', '#7a4fc0', '#d868b8', '#f8a8a0', '#ffe9b8'] },
  genesis: { case: '#1c1c21', ink: '#e9e9ee', key: '#2e2e36', keyInk: '#e9e9ee', accent: '#d8232c', onAccent: '#ffffff', accent2: '#2a6cf0', lcd: '#060608', fg: '#59c8ff', dim: '#2f6fd6', hi: '#ff4a52', art: ['#000008', '#141e7a', '#2458d8', '#30a8f0', '#90e8f8', '#ffffff'] },
  zx: { case: '#18181c', ink: '#ecece6', key: '#3b3b42', keyInk: '#f2f2ee', accent: '#f2c230', onAccent: '#191405', accent2: '#2aa7d6', lcd: '#000000', fg: '#f0f0f0', dim: '#2ab4d8', hi: '#f2d230', art: ['#000000', '#0000d7', '#d700d7', '#d70000', '#d7d700', '#ffffff'], tbBg: '#000000', tbFg: '#f2f2ee', tb: 'linear-gradient(115deg, transparent 0 56%, #d7262b 56% 63%, #f2c230 63% 70%, #2ba84a 70% 77%, #2aa7d6 77% 84%, transparent 84%)' },
  pce: { case: '#efede6', ink: '#24242a', key: '#dcd9cf', keyInk: '#24242a', accent: '#ee5f28', onAccent: '#fff8f2', accent2: '#2b65b8', lcd: '#14161d', fg: '#ffe2cc', dim: '#9d928c', hi: '#ff7a3e', art: ['#14102a', '#4a2a7a', '#b03060', '#f0642c', '#ffa84a', '#fff0b8'] },
};
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hex = c => '#' + c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { a = rgb(a); b = rgb(b); return hex(a.map((x, i) => x + (b[i] - x) * t)); };
const lum = h => { const c = rgb(h); return (c[0] * .299 + c[1] * .587 + c[2] * .114) / 255; };
function bayer(n) {
  let m = [[0]];
  for (let s = 1; s < n; s *= 2) { const k = m.length, r = []; for (let y = 0; y < k * 2; y++) { r.push([]); for (let x = 0; x < k * 2; x++) r[y].push(m[y % k][x % k] * 4 + (y < k ? (x < k ? 0 : 2) : (x < k ? 3 : 1))); } m = r; }
  const N = m.length * m.length; return m.map(r => r.map(v => (v + .5) / N));
}
const B4 = bayer(4), B8 = bayer(8);
function tile(w, h, color, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.fillStyle = color;
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if (fn(xx / w, yy / h) > B4[yy & 3][xx & 3]) x.fillRect(xx, yy, 1, 1);
  return 'url(' + c.toDataURL() + ')';
}

const state = {
  chip: store.get('chip', 'c64'), mood: store.get('mood', 'chill'), tracks: store.get('tracks', []), cur: -1,
  vol: store.get('vol', 80), bal: store.get('bal', 0), auto: store.get('auto', true), loop: store.get('loop', false),
  vis: store.get('vis', 0), remain: false, rndChip: store.get('rndChip', false), rndMood: store.get('rndMood', false), view: store.get('view', 'vis'), adv: store.get('adv', {}), gen: store.get('showGen', true), pl: store.get('showPl', true),
};
if (!E.CHIPS[state.chip]) state.chip = 'c64';
if (!E.MOODS[state.mood]) state.mood = 'chill';
state.tracks = state.tracks.filter(t => t && E.CHIPS[t.chip] && E.MOODS[t.mood]);

// ───────────────────────── skin
let skinId = null, skin = SKINS.c64, artPal = [], lcdPal = [];
function applySkin(id) {
  if (skinId === id) return;
  skinId = id; skin = SKINS[id];
  const s = skin, st = document.documentElement.style, set = (k, v) => st.setProperty(k, v), light = lum(s.case) > .5, kl = lum(s.key) > .5;
  set('--case', s.case); set('--case-hi', mix(s.case, '#ffffff', light ? .5 : .14)); set('--case-lo', mix(s.case, '#000000', light ? .2 : .45));
  set('--ink', s.ink); set('--dim', mix(s.ink, s.case, .4)); set('--line', light ? mix(s.ink, '#000000', .3) : '#000000');
  set('--key', s.key); set('--key-hi', mix(s.key, '#ffffff', kl ? .7 : .2)); set('--key-lo', mix(s.key, '#000000', kl ? .18 : .35)); set('--key-ink', s.keyInk);
  set('--accent', s.accent); set('--on-accent', s.onAccent); set('--accent2', s.accent2);
  set('--lcd', s.lcd); set('--lcd-fg', s.fg); set('--lcd-dim', s.dim); set('--lcd-hi', s.hi);
  set('--desk', mix(s.art[1], '#000000', .72));
  set('--dz-tb', tile(128, 4, s.case, x => x * 1.7));
  set('--dz-fill', tile(4, 4, s.accent2, () => .5));
  set('--dz-shadow', tile(4, 4, '#000000', () => .5));
    set('--tb-art', s.tb || 'none'); set('--tb-bg', s.tbBg || s.accent); set('--tb-fg', s.tbFg || s.onAccent);
  artPal = s.art.map(rgb); lcdPal = [s.lcd, s.dim, s.fg, s.hi].map(rgb);
  drawBackdrop();
}
const bg = $('bg'), bgx = bg.getContext('2d');
function drawBackdrop() {
  const W = Math.ceil(innerWidth / 4), H = Math.ceil(innerHeight / 4);
  if (!W || !H) return;
  bg.width = W; bg.height = H;
  const img = bgx.createImageData(W, H), d = img.data, P = artPal, n = Math.min(4, P.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (x - W / 2) / W, dy = (y - H * .3) / H;
    let v = Math.max(0, .62 - Math.sqrt(dx * dx * 1.6 + dy * dy) * 1.25) * (n - 1) * .8;
    const b = Math.floor(v), c = P[Math.min(n - 1, b + (v - b > B8[y & 7][x & 7] ? 1 : 0))], j = (y * W + x) * 4;
    d[j] = c[0] * .7; d[j + 1] = c[1] * .7; d[j + 2] = c[2] * .7; d[j + 3] = 255;
  }
  bgx.putImageData(img, 0, 0);
}

// ───────────────────────── audio
let ac = null, gainN, panN, ana, src = null, loaded = null, startedAt = 0, pausedAt = 0, playing = false, busy = null, token = 0;
function audio() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    ana = ac.createAnalyser(); ana.fftSize = 2048; ana.smoothingTimeConstant = .55; ana.minDecibels = -78; ana.maxDecibels = -16;
    panN = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
    gainN = ac.createGain();
    ana.connect(panN); panN.connect(gainN); gainN.connect(ac.destination);
    setLevels();
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function setLevels() {
  if (!ac) return;
  gainN.gain.value = Math.pow(state.vol / 100, 1.6);
  if (panN.pan) panN.pan.value = state.bal / 100;
}
const pos = () => playing ? Math.min(loaded.song.dur, ac.currentTime - startedAt) : pausedAt;
function startAt(off) {
  killSrc();
  const s = ac.createBufferSource(); s.buffer = loaded.buffer; s.connect(ana);
  s.onended = () => { if (src === s) { src = null; playing = false; pausedAt = 0; trackEnded(); } };
  s.start(0, Math.max(0, Math.min(off, loaded.song.dur - .01)));
  src = s; startedAt = ac.currentTime - off; playing = true; paint();
}
function killSrc() { if (src) { const s = src; src = null; s.onended = null; try { s.stop(); } catch (e) { /* already stopped */ } } }
function trackEnded() { if (state.loop) startAt(0); else next(true); }

const ch = (() => { const c = new MessageChannel(); let fn = null; c.port1.onmessage = () => { const f = fn; fn = null; if (f) f(); }; return f => { fn = f; c.port2.postMessage(0); }; })();
function load(i, autoplay) {
  const t = state.tracks[i]; if (!t) return;
  audio(); killSrc(); playing = false; pausedAt = 0; state.cur = i;
  const my = ++token, id = t.chip + ':' + t.mood + ':' + t.seed + ':' + JSON.stringify(t.o || 0);
  let song;
  try { song = E.compose(t.chip, t.mood, t.seed, t.o); } catch (e) { busy = null; setMarq('Could not build this track. Remove it and generate another.'); return; }
  t.name = song.name; t.dur = song.dur;
  applySkin(t.chip); setScene(song); showMeta(song, i); drawList(); saveTracks();
  if (loaded && loaded.id === id) { busy = null; if (autoplay) startAt(0); else paint(); return; }
  loaded = null; busy = { p: 0, name: song.name, song }; paint();
  const g = E.renderGen(song, 14);
  const step = () => {
    if (my !== token) return;
    let r;
    try { r = g.next(); } catch (e) { busy = null; setMarq('Rendering failed. Try generating another track.'); paint(); return; }
    if (!r.done) { busy.p = r.value; ch(step); return; }
    const pcm = r.value, buffer = ac.createBuffer(2, pcm.L.length, pcm.sr);
    buffer.getChannelData(0).set(pcm.L); buffer.getChannelData(1).set(pcm.R);
    loaded = { id, song, pcm, buffer, pat: buildPattern(song), secT: song.sections.map(x => song.F(x.b0 * song.BS) / song.fps), kT: song.abstract.drums.filter(d => d.k === 'K').map(d => song.F(d.s) / song.fps) }; busy = null;
    showMeta(song, i);
    if (autoplay) startAt(0); else paint();
  };
  ch(step);
}
function play() {
  if (busy) return;
  if (!loaded) { if (state.cur >= 0) load(state.cur, true); else if (state.tracks.length) load(0, true); else generate(); return; }
  audio(); if (!playing) startAt(pausedAt);
}
function pause() { if (playing) { pausedAt = pos(); killSrc(); playing = false; paint(); } else if (loaded && pausedAt > 0) play(); }
function stop() { token++; busy = null; killSrc(); playing = false; pausedAt = 0; paint(); }
function seekTo(t) { if (!loaded) return; t = Math.max(0, Math.min(loaded.song.dur - .05, t)); if (playing) startAt(t); else { pausedAt = t; paint(); } }
function next(auto) {
  if (state.cur + 1 < state.tracks.length) load(state.cur + 1, true);
  else if (state.auto || !auto) generate();
  else paint();
}
function prev() { if (loaded && pos() > 3) seekTo(0); else if (state.cur > 0) load(state.cur - 1, true); else seekTo(0); }
function generate() {
  audio();
  const raw = $('seed').value.trim();
  let seed = /^[0-9a-f]{1,8}$/i.test(raw) ? parseInt(raw, 16) : raw ? E.hashStr(raw) : (Math.random() * 4294967296) >>> 0;
  $('seed').value = '';
  // random mode: a different system and/or temperature for every new track
  const other = (ids, cur) => { const o = ids.length > 2 ? ids.filter(x => x !== cur) : ids; return o[Math.floor(Math.random() * o.length)]; };
  const pool = (key, all) => { const p = all.filter(x => state.adv[key].includes(x)); return p.length ? p : all; };
  if (state.rndChip) choose('chip', other(pool('pc', Object.keys(E.CHIPS)), state.chip));
  if (state.rndMood) choose('mood', other(pool('pm', Object.keys(E.MOODS)), state.mood));
  state.tracks.push({ chip: state.chip, mood: state.mood, seed: seed >>> 0, o: optsFor() });
  if (state.tracks.length > 200) { state.tracks.shift(); }
  load(state.tracks.length - 1, true);
  const el = $('pl'); el.scrollTop = el.scrollHeight;
}
function choose(name, v) {
  state[name] = v; store.set(name, v);
  const i = document.querySelector(`input[name=${name}][value=${v}]`); if (i) i.checked = true;
}
function saveTracks() { store.set('tracks', state.tracks.map(t => ({ chip: t.chip, mood: t.mood, seed: t.seed, o: t.o, name: t.name, dur: t.dur }))); }

// ───────────────────────── readout
const fmt = s => { s = Math.max(0, Math.floor(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const seedHex = n => (n >>> 0).toString(16).toUpperCase().padStart(8, '0');
let marqText = '', marqW = 0, marqX = 0;
function setMarq(t) {
  if (t === marqText) return;
  marqText = t; const el = $('marq-t'); el.textContent = t; el.style.transform = '';
  marqX = 0; marqW = 0;
  if (!reduced && el.offsetWidth > $('marq').clientWidth) { el.textContent = t + '  ***  '; marqW = el.offsetWidth; el.textContent = t + '  ***  ' + t + '  ***  '; }
}
function showMeta(song, i) {
  const c = song.chip;
  setMarq(String(i + 1).padStart(2, '0') + '. ' + song.name + '  ***  ' + c.sys + ', ' + song.mood.name.toLowerCase());
  $('stats').innerHTML = `<span><b>${song.bpm}</b> bpm${song.BEATS === 3 ? ' <b>3/4</b>' : ''}</span><span><b>${song.key}</b></span><span><b>${c.short}</b> x${c.vox}</span><span>seed <b>${seedHex(song.seed)}</b></span><span class="r ${c.stereo ? '' : 'on'}">mono</span><span class="${c.stereo ? 'on' : ''}">stereo</span>`;
}
function idleMeta() {
  setMarq('Pick a system and a temperature, then press Generate.');
  $('stats').innerHTML = '<span>8 systems</span><span>12 temperatures</span><span>every seed is a different track</span>';
}
let lastTime = '', lastBusy = false;
function paint() {
  const dur = loaded ? loaded.song.dur : 0, p = loaded ? pos() : 0;
  const txt = busy ? '--:--' : state.remain && loaded ? fmt(dur - p) : fmt(p);
  if (txt !== lastTime) { $('time').textContent = lastTime = txt; }
  const frac = busy ? busy.p : dur ? p / dur : 0;
  if (!dragging) { $('seek').firstElementChild.style.width = (frac * 100).toFixed(2) + '%'; $('seek').lastElementChild.style.left = (frac * 100).toFixed(2) + '%'; }
  $('seek').setAttribute('aria-valuenow', Math.round(frac * 100));
  if (!!busy !== lastBusy) { lastBusy = !!busy; $('seek').classList.toggle('busy', lastBusy); }
  $('b-play').classList.toggle('lit', playing);
  $('b-pause').classList.toggle('lit', !playing && !!loaded && pausedAt > 0);
  $('b-wav').disabled = !loaded;
  $('b-rm').disabled = state.cur < 0;
  $('b-clr').disabled = !state.tracks.length;
}

// ───────────────────────── playlist
function drawList() {
  const el = $('pl'); el.textContent = '';
  if (!state.tracks.length) {
    const d = document.createElement('div'); d.className = 'empty'; d.textContent = 'No tracks yet. Each one you generate is added here, and its seed is saved so it plays back the same.'; el.appendChild(d);
  }
  let total = 0;
  state.tracks.forEach((t, i) => {
    const b = document.createElement('button');
    if (i === state.cur) b.setAttribute('aria-current', 'true');
    const cells = [String(i + 1).padStart(2, '0'), t.name || '...', E.CHIPS[t.chip].name, E.MOODS[t.mood].name, t.dur ? fmt(t.dur).replace(/^0/, '') : ''];
    for (const c of cells) { const s = document.createElement('span'); s.textContent = c; b.appendChild(s); }
    b.title = 'Seed ' + seedHex(t.seed);
    b.onclick = () => load(i, true);
    el.appendChild(b); total += t.dur || 0;
  });
  $('pl-total').textContent = state.tracks.length ? state.tracks.length + (state.tracks.length === 1 ? ' track, ' : ' tracks, ') + fmt(total).replace(/^0/, '') : '';
  const cur = el.querySelector('[aria-current]');
  if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
}
function removeCur() {
  if (state.cur < 0) return;
  stop(); state.tracks.splice(state.cur, 1); loaded = null;
  state.cur = Math.min(state.cur, state.tracks.length - 1);
  saveTracks(); drawList();
  if (state.cur >= 0) load(state.cur, false); else { idleMeta(); setScene(null); paint(); }
}
function saveWav() {
  if (!loaded) return;
  const blob = new Blob([E.wav(loaded.pcm.L, loaded.pcm.R, loaded.pcm.sr)], { type: 'audio/wav' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = loaded.song.name.replace(/\.\w+$/, '') + '.wav';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ───────────────────────── visualizer: dithered bars, scope, or one meter per voice
const vis = $('vis'), vx = vis.getContext('2d');
let vImg = null, fbuf = null, tbuf = null, peaks = [], bands = [];
function sizeVis() {
  const w = Math.max(40, Math.floor(vis.clientWidth / 2));
  if (vis.width !== w || !vImg) { vis.width = w; vis.height = 22; vImg = vx.createImageData(w, 22); peaks = []; }
}
function drawVis(now) {
  if (!vImg) sizeVis();
  const W = vis.width, H = 22, d = vImg.data, P = lcdPal;
  d.fill(0);
  const px = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const j = (y * W + x) * 4; d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = 255; };
  const mode = state.vis % 3;
  if (busy) {   // tape-loader raster bars while a track renders
    let y = 0, k = (now / 60) | 0;
    while (y < H) { k = (k * 1103515245 + 12345) >>> 0; const h = 1 + (k >>> 28) % 4, c = P[1 + ((k >>> 20) % 3)]; for (let yy = y; yy < y + h && yy < H; yy++) for (let x = 0; x < W; x++) if (x / W < busy.p || B4[yy & 3][x & 3] < .3) px(x, yy, c); y += h; }
  } else if (mode === 0) {
    const nb = Math.floor(W / 5);
    if (ana && playing) {
      if (!fbuf) fbuf = new Uint8Array(ana.frequencyBinCount);
      ana.getByteFrequencyData(fbuf);
      const nyq = ac.sampleRate / 2;
      for (let b = 0; b < nb; b++) {
        const f0 = 45 * Math.pow(16000 / 45, b / nb), f1 = 45 * Math.pow(16000 / 45, (b + 1) / nb);
        const i0 = Math.max(1, Math.floor(f0 / nyq * fbuf.length)), i1 = Math.max(i0 + 1, Math.ceil(f1 / nyq * fbuf.length));
        let m = 0; for (let i = i0; i < i1 && i < fbuf.length; i++) if (fbuf[i] > m) m = fbuf[i];
        bands[b] = Math.pow(m / 255, 1.5) * (.8 + b / nb * .4);
      }
    } else for (let b = 0; b < nb; b++) bands[b] = (bands[b] || 0) * .85;
    for (let b = 0; b < nb; b++) {
      const h = Math.min(H, Math.round((bands[b] || 0) * H));
      peaks[b] = Math.max((peaks[b] || 0) - .25, h);
      for (let y = 0; y < h; y++) {
        const v = y / H * 1.6, bi = Math.floor(v), c = P[Math.min(3, 1 + bi + (v - bi > B4[y & 3][b & 3] ? 1 : 0))];
        for (let x = 0; x < 4; x++) px(b * 5 + x, H - 1 - y, c);
      }
      const pk = Math.round(peaks[b]); if (pk > 0) for (let x = 0; x < 4; x++) px(b * 5 + x, H - 1 - Math.min(H - 1, pk), P[3]);
      if (!h) for (let x = 0; x < 4; x += 2) px(b * 5 + x, H - 1, P[1]);
    }
  } else if (mode === 1) {
    if (ana && playing) {
      if (!tbuf) tbuf = new Uint8Array(1024);
      ana.getByteTimeDomainData(tbuf);
      let start = 0; for (let i = 1; i < 500; i++) if (tbuf[i - 1] < 128 && tbuf[i] >= 128) { start = i; break; }
      let py = null;
      for (let x = 0; x < W; x++) {
        const y = Math.max(0, Math.min(H - 1, Math.round(H / 2 - (tbuf[start + Math.floor(x * 3.2)] - 128) / 128 * H * .75)));
        if (py == null) py = y;
        for (let yy = Math.min(y, py); yy <= Math.max(y, py); yy++) px(x, yy, P[2]);
        py = y;
      }
    } else for (let x = 0; x < W; x += 2) px(x, H >> 1, P[1]);
  } else {
    const song = loaded && loaded.song, n = song ? song.voices.length : 4, bh = Math.max(1, Math.floor((H - (n - 1)) / n));
    const fr = song && playing ? Math.min(song.totalFrames - 1, Math.floor(pos() * song.fps)) : -1;
    for (let v = 0; v < n; v++) {
      const lv = fr >= 0 ? loaded.pcm.act[v][fr] / 255 : 0;
      peaks[v] = Math.max((peaks[v] || 0) * .8, lv);
      const w = Math.round(Math.pow(peaks[v], .7) * (W - 2)), y0 = v * (bh + 1);
      for (let y = y0; y < y0 + bh; y++) for (let x = 0; x < W; x++) {
        if (x < w) px(x, y, x > w - 6 && B4[y & 3][x & 3] > (w - x) / 6 ? P[1] : x / W > .8 ? P[3] : P[2]);
        else if (((x + y) & 3) === 0) px(x, y, P[1]);
      }
    }
  }
  vx.putImageData(vImg, 0, 0);
}

// ───────────────────────── cover art: a seeded, dithered little scene in the machine's palette
const art = $('art'), ax = art.getContext('2d'), aImg = ax.createImageData(48, 48);
const SCENES = {
  chill: { sr: 10, sy: 25, st: 1, g: 'water', s0: .2, s1: .82 }, downtempo: { sr: 6, sy: 12, g: 'mount', s0: 0, s1: .48, stars: 14 },
  happy: { sr: 8, sy: 13, g: 'hills', s0: .42, s1: .9, glow: 1 }, sad: { sr: 5, sy: 11, g: 'water', s0: 0, s1: .36, rain: 1 },
  euphoric: { sr: 13, sy: 27, st: 1, g: 'grid', s0: .08, s1: .85, glow: 1 }, tense: { sr: 8, sy: 28, g: 'mount', s0: .04, s1: .62, jag: 1 },
  speedy: { sr: 8, sy: 22, st: 1, g: 'grid', s0: .2, s1: .72, fast: 1 }, upbeat: { sr: 10, sy: 20, st: 1, g: 'hills', s0: .34, s1: .9 },
  dreamy: { sr: 7, sy: 14, g: 'water', s0: .04, s1: .56, stars: 26, ring: 1 }, heroic: { sr: 11, sy: 26, g: 'mount', s0: .28, s1: .95, glow: 1 },
  spooky: { sr: 9, sy: 14, g: 'mount', s0: 0, s1: .3, stars: 8, jag: 1 }, boss: { sr: 11, sy: 22, g: 'grid', s0: 0, s1: .5, ecl: 1, ring: 1, fast: 1 },
};
let scene = null;
function setScene(song) {
  const r = new E.Rng(song ? song.seed : 7), c = Object.assign({}, SCENES[song ? song.moodId : 'chill']);
  c.sx = r.i(15, 33); c.hz = 31; c.mh = new Float32Array(48); c.star = new Uint8Array(48 * 48);
  let h = r.i(3, 8), dh = 0;
  for (let x = 0; x < 48; x++) { dh += (r.f() - .5) * (c.jag ? 3.4 : 1.2); dh *= .8; h = Math.max(1, Math.min(c.jag ? 17 : 11, h + dh)); c.mh[x] = c.g === 'mount' ? h : c.g === 'hills' ? 3 + 2.5 * Math.sin(x * .16 + c.sx) + 1.5 * Math.sin(x * .37) : 0; }
  for (let i = 0; i < (c.stars || 0); i++) c.star[r.i(0, 26) * 48 + r.i(0, 47)] = r.i(1, 250);
  scene = c;
}
function drawArt(t, lv) {
  const c = scene, P = artPal, n = P.length, d = aImg.data, hz = c.hz, r = c.sr + lv * 1.6, sp = c.fast ? 2.2 : 1;
  const sky = (x, y) => {
    let v = c.s0 + (c.s1 - c.s0) * Math.pow(y / hz, 1.4);
    const dx = x - c.sx, dy = y - c.sy, dd = dx * dx + dy * dy;
    if (dd < r * r) { if (!(c.st && dy > 0 && ((y + (t * 3 | 0)) % 4) === 0)) v = c.ecl ? 0 : 1; }
    else if (c.ring && dd < (r + 2.4) * (r + 2.4) && dd > (r + .8) * (r + .8)) v = 1;
    else if (c.glow) v += .3 * Math.max(0, 1 - (Math.sqrt(dd) - r) / 9);
    const s = c.star[y * 48 + x]; if (s && Math.sin(t * 2.2 + s) > -.4 && dd > r * r) v = 1;
    if (c.rain && ((x * 7 + y * 5 + (t * 26 | 0) * 5) % 31) === 0) v += .35;
    return v;
  };
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    let v;
    if (y < hz) v = y >= hz - c.mh[x] ? (c.g === 'hills' ? .3 : .02) : sky(x, y);
    else {
      const gy = (y - hz) / (48 - hz);
      if (c.g === 'water') { const wob = Math.round(Math.sin(y * 1.3 + t * 2 * sp) * (1 + gy * 2)); v = sky(Math.max(0, Math.min(47, x + wob)), Math.max(0, hz - 1 - (y - hz))) * (.78 - gy * .3); if (((y * 2 + (t * 4 | 0)) % 7) === 0) v *= .55; }
      else if (c.g === 'grid') { const z = 1 / (gy + .06), u = (x - 24) * z * .09, w = z * .9 + t * 1.6 * sp; v = (Math.abs(u - Math.round(u)) < .05 * z || (w - Math.floor(w)) < .16) ? .95 : .06 + lv * .2; }
      else v = c.g === 'hills' ? .3 + gy * .12 : .04 + gy * .08;
    }
    v = Math.max(0, Math.min(1, v)) * (n - 1);
    const b = Math.floor(v), col = P[Math.min(n - 1, b + (v - b > B8[y & 7][x & 7] ? 1 : 0))], j = (y * 48 + x) * 4;
    d[j] = col[0]; d[j + 1] = col[1]; d[j + 2] = col[2]; d[j + 3] = 255;
  }
  ax.putImageData(aImg, 0, 0);
}

// ───────────────────────── advanced: limits on what Generate may produce
const VARIETY_DEFAULT = 4;
const ADV = [
  { id: 'variety', label: 'Song character', slide: [1, 10], def: VARIETY_DEFAULT, ends: ['Cohesive', 'Varied'] },
  { id: 'pc', label: 'Random systems', multi: Object.keys(E.CHIPS).map(k => [k, E.CHIPS[k].name]) },
  { id: 'pm', label: 'Random temperatures', multi: Object.keys(E.MOODS).map(k => [k, E.MOODS[k].name]) },
  { id: 'bpm', label: 'Tempo', range: [50, 200, 2], def: [100, 140], show: v => v[0] + ' to ' + v[1] + ' bpm' },
  { id: 'len', label: 'Length', range: [45, 300, 15], def: [90, 150], show: v => fmt(v[0]).replace(/^0/, '') + ' to ' + fmt(v[1]).replace(/^0/, '') },
  { id: 'meter', label: 'Time signature', seg: [['auto', 'Auto'], ['4', '4/4'], ['3', '3/4']] },
  { id: 'scale', label: 'Scale', seg: [['auto', 'Auto'], ['major', 'Major'], ['minor', 'Minor']] },
  { id: 'key', label: 'Key', seg: [['auto', 'Any']].concat(E.NOTE.map((n, i) => [String(i), n])) },
  { id: 'arch', label: 'Melody styles', multi: [['riff', 'Hooks'], ['arp', 'Chord tones'], ['walk', 'Stepwise'], ['pedal', 'Pedal note'], ['call', 'Call and answer'], ['long', 'Long notes'], ['repeat', 'Repeated notes'], ['run', 'Runs'], ['sequence', 'Sequences'], ['zigzag', 'Zigzag'], ['octave', 'Octave leaps'], ['leap', 'Wide leaps'], ['stair', 'Scale lines'], ['turn', 'Turns'], ['gallop', 'Gallop'], ['synco', 'Syncopated'], ['tresillo', '3+3+2'], ['mirror', 'Mirror']] },
  { id: 'swing', label: 'Swing', seg: [['auto', 'Auto'], ['off', 'Straight'], ['on', 'Swung']] },
  { id: 'drums', label: 'Drums', seg: [['auto', 'Auto'], ['none', 'None'], ['light', 'Light'], ['full', 'Full']] },
  { id: 'reg', label: 'Lead register', seg: [['auto', 'Auto'], ['-1', 'Low'], ['0', 'Middle'], ['1', 'High']] },
  { id: 'intro', label: 'Intro', seg: [['auto', 'Auto'], ['arp', 'Chords'], ['drums', 'Drums'], ['full', 'Full band'], ['bass', 'Bass'], ['hook', 'Melody']] },
  { id: 'ending', label: 'Ending', seg: [['auto', 'Auto'], ['hit', 'Hard stop'], ['fade', 'Fade out']] },
  { id: 'lift', label: 'Key change', seg: [['auto', 'Auto'], ['never', 'Never'], ['always', 'Always']] },
];
function normAdv() {
  const a = state.adv;
  // settings saved before there were 18 melody styles: "all eight" meant "all"
  if (a.v !== 2) { if (Array.isArray(a.arch) && a.arch.length === 8) delete a.arch; a.v = 2; }
  for (const d of ADV) {
    if (d.slide) { const v = Math.round(+a[d.id]); a[d.id] = v >= d.slide[0] && v <= d.slide[1] ? v : d.def; }
    else if (d.multi) { const all = d.multi.map(x => x[0]); a[d.id] = Array.isArray(a[d.id]) ? a[d.id].filter(x => all.includes(x)) : all; }
    else if (d.range) { const v = a[d.id]; a[d.id] = v && Array.isArray(v.v) ? { on: !!v.on, v: [Math.max(d.range[0], Math.min(d.range[1], +v.v[0] || d.def[0])), Math.max(d.range[0], Math.min(d.range[1], +v.v[1] || d.def[1]))] } : { on: false, v: d.def.slice() }; }
    else if (!d.seg.some(x => x[0] === a[d.id])) a[d.id] = 'auto';
  }
}
// the options a new track is composed with (and saved with, so its seed replays the same)
function optsFor() {
  const a = state.adv, o = {};
  if (a.variety !== VARIETY_DEFAULT) o.variety = a.variety;
  if (a.bpm.on) o.bpm = [Math.min(a.bpm.v[0], a.bpm.v[1]), Math.max(a.bpm.v[0], a.bpm.v[1])];
  if (a.len.on) o.len = [Math.min(a.len.v[0], a.len.v[1]), Math.max(a.len.v[0], a.len.v[1])];
  if (a.meter !== 'auto') o.meter = +a.meter;
  if (a.scale !== 'auto') o.scale = a.scale;
  if (a.key !== 'auto') o.key = +a.key;
  if (a.arch.length && a.arch.length < ADV.find(d => d.id === 'arch').multi.length) o.arch = a.arch.slice();
  for (const k of ['swing', 'drums', 'intro', 'ending', 'lift']) if (a[k] !== 'auto') o[k] = a[k];
  if (a.reg !== 'auto') o.reg = +a.reg;
  return Object.keys(o).length ? o : undefined;
}
function advChanged() {
  store.set('adv', state.adv);
  const o = optsFor() || {}, a = state.adv, n = Object.keys(o).length + (a.pc.length && a.pc.length < 8 ? 1 : 0) + (a.pm.length && a.pm.length < 12 ? 1 : 0);
  $('t-adv').textContent = n ? 'Advanced (' + n + ')' : 'Advanced';
  $('adv-count').textContent = n ? n + (n === 1 ? ' setting changed' : ' settings changed') : 'Everything is at its default.';
  $('b-adv-reset').disabled = !n;
}
function buildAdvanced() {
  normAdv();
  const root = $('adv'); root.textContent = '';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  for (const d of ADV) {
    root.appendChild(el('span', 'lb', d.label));
    if (d.slide) {
      const row = el('div', 'rng slide'), r = el('input'), out = el('output');
      r.type = 'range'; r.min = d.slide[0]; r.max = d.slide[1]; r.step = 1; r.value = state.adv[d.id]; r.setAttribute('aria-label', d.label + ', from ' + d.ends[0].toLowerCase() + ' to ' + d.ends[1].toLowerCase());
      const say = v => v + ' of ' + d.slide[1] + (v <= 3 ? ': one idea, developed' : v <= 6 ? ': a theme with some contrast' : ': many ideas');
      r.oninput = () => { state.adv[d.id] = +r.value; out.textContent = say(+r.value); advChanged(); };
      out.textContent = say(state.adv[d.id]);
      row.appendChild(el('span', 'end', d.ends[0])); row.appendChild(r); row.appendChild(el('span', 'end', d.ends[1])); row.appendChild(out); root.appendChild(row);
    } else if (d.range) {
      const st = state.adv[d.id], row = el('div', 'rng' + (st.on ? '' : ' off')), auto = el('label', 'opt'), cb = el('input'), out = el('output');
      cb.type = 'checkbox'; cb.checked = !st.on; auto.appendChild(cb); auto.appendChild(el('span', null, 'Auto')); row.appendChild(auto);
      const sl = [0, 1].map(i => { const r = el('input'); r.type = 'range'; r.min = d.range[0]; r.max = d.range[1]; r.step = d.range[2]; r.value = st.v[i]; r.setAttribute('aria-label', d.label + (i ? ', highest' : ', lowest')); row.appendChild(r); return r; });
      const sync = () => { out.textContent = st.on ? d.show([Math.min(st.v[0], st.v[1]), Math.max(st.v[0], st.v[1])]) : 'set by the temperature'; row.classList.toggle('off', !st.on); };
      cb.onchange = () => { st.on = !cb.checked; sync(); advChanged(); };
      sl.forEach((r, i) => { r.oninput = () => { st.v[i] = +r.value; sync(); advChanged(); }; });
      row.appendChild(out); sync(); root.appendChild(row);
    } else {
      const box = el('div', d.multi ? 'multi' : 'seg');
      for (const [val, name] of (d.multi || d.seg)) {
        const l = el('label', 'opt'), i = el('input');
        i.type = d.multi ? 'checkbox' : 'radio'; i.name = 'adv-' + d.id; i.value = val;
        i.checked = d.multi ? state.adv[d.id].includes(val) : state.adv[d.id] === val;
        i.onchange = () => { if (d.multi) state.adv[d.id] = d.multi.map(x => x[0]).filter(v => box.querySelector('input[value="' + v + '"]').checked); else state.adv[d.id] = val; advChanged(); };
        l.appendChild(i); l.appendChild(el('span', null, name)); box.appendChild(l);
      }
      root.appendChild(box);
    }
  }
  advChanged();
}

// ───────────────────────── tracker view + what the Screen needs to know each frame
const KIT_LB = { K: 'KICK', S: 'SNARE', H: 'HAT', O: 'OPEN', T: 'TOM', C: 'CRASH' };
const SEC_LB = { intro: 'intro', A: 'verse', A2: 'verse', A3: 'verse', B: 'chorus', B2: 'chorus', pre: 'pre-chorus', bridge: 'bridge', break: 'break', drop: 'drop', solo: 'solo', outro: 'outro', end: 'end' };
function buildPattern(song) {
  const F = song.F, sp = song.speed, steps = song.bars * song.BS + 4;
  const stepOf = f => { let s = Math.max(0, Math.floor(f / sp)); while (s > 0 && F(s) > f) s--; while (F(s + 1) <= f) s++; return s; };
  const pcols = song.voices.map(() => new Int16Array(steps));
  const cols = song.voices.map((v, vi) => {
    const col = new Array(steps);
    for (const lane of [v.ev, v.st]) if (lane) for (const e of lane) {
      const s = stepOf(e.f); if (s >= steps) continue;
      const p = Math.round(e.p);
      pcols[vi][s] = e.dk ? -1 : p;
      col[s] = e.dk ? KIT_LB[e.dk] : E.NOTE[((p % 12) + 12) % 12].padEnd(2, '-') + (Math.floor(p / 12) - 1) + (e.arp ? ' 0' + e.arp.slice(1, 3).map(x => Math.min(15, Math.max(0, x)).toString(16).toUpperCase()).join('') : ' ' + Math.min(63, Math.round(e.v * 63)).toString(16).toUpperCase().padStart(2, '0'));
    }
    return col;
  });
  return { cols, pcols, steps, stepOf };
}
let lastSub = '';
function viewEnv(now) {
  const wall = now / 1000, song = busy ? busy.song : loaded ? loaded.song : null, chip = song ? song.chipId : state.chip;
  if (!song) return { chip, idle: true, busy: null, playing: true, wall, t: wall, beat: wall * 2, bar: Math.floor(wall / 2), kick: Math.exp(-((wall * 2) % 1) * 5), lv: 0, act: [0, 0, 0], name: 'arpeggeddon', sys: E.CHIPS[chip].sys, mood: 'attract mode', bpm: 120, seedHex: '00000000', seed: 0, si: 0, dur: 0, BEATS: 4, step: -1, notes: [], secT: [], secName: 'attract mode' };
  const p = loaded ? pos() : 0, beat = p * song.bpm / 60, bar = Math.floor(beat / song.BEATS);
  let kick = 0, act = song.voices.map(() => 0), step = -1;
  if (loaded) {
    const kT = loaded.kT; let lo = 0, hi = kT.length - 1, k = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (kT[m] <= p) { k = m; lo = m + 1; } else hi = m - 1; }
    if (k >= 0 && playing) kick = Math.exp(-(p - kT[k]) * 9);
    const fr = Math.min(song.totalFrames - 1, Math.floor(p * song.fps));
    if (playing) act = loaded.pcm.act.map(a => a[fr] / 255);
    step = loaded.pat.stepOf(fr);
  }
  let si = 0; for (let i = 0; i < song.sections.length; i++) if (song.sections[i].b0 <= bar) si = i;
  const notes = [];
  if (loaded && step >= 0) for (let v = 0; v < song.voices.length; v++) { let n = null; for (let s2 = step; s2 >= Math.max(0, step - 64); s2--) { const c = loaded.pat.cols[v][s2]; if (c) { n = { txt: c, p: loaded.pat.pcols[v][s2], age: step - s2 }; break; } } notes.push(n); }
  const sub = busy ? 'loading' : SEC_LB[song.sections[si].name] + ', bar ' + Math.min(song.bars, bar + 1) + ' of ' + song.bars;
  if (sub !== lastSub) $('v-sub').textContent = lastSub = sub;
  return { chip, idle: false, busy: busy ? busy.p : null, playing, wall, t: p, beat, bar, kick, lv: lvl, act, name: song.name, sys: song.chip.sys, mood: song.mood.name, bpm: song.bpm, seedHex: seedHex(song.seed), seed: song.seed, si, dur: song.dur, BEATS: song.BEATS, step, notes, secT: loaded ? loaded.secT : [], secName: SEC_LB[song.sections[si].name] };
}
const trk = $('trk'), tx2 = trk.getContext('2d');
function drawTracker(e) {
  const x = tx2, s = skin, song = loaded && !busy ? loaded.song : null, names = song ? song.voices.map(v => v.name) : ['Voice 1', 'Voice 2', 'Voice 3'], n = names.length, cw = Math.floor(596 / n), BS = song ? song.BS : 16;
  x.fillStyle = s.lcd; x.fillRect(0, 0, 640, 188);
  x.font = "11px Departure, monospace"; x.textBaseline = 'top';
  x.fillStyle = s.dim; names.forEach((nm, i) => x.fillText(nm, 40 + i * cw, 5));
  x.fillRect(8, 18, 624, 1);
  x.fillStyle = s.hi; e.act.forEach((a, i) => { if (i < n && a > 0) x.fillRect(40 + i * cw, 16, Math.round(a * (cw - 10)), 2); });
  const cur = song ? Math.max(0, e.step) : 0;
  for (let r = -5; r <= 5; r++) {
    const st = cur + r, y = 22 + (r + 5) * 15;
    if (r === 0) { x.fillStyle = s.fg; x.fillRect(4, y - 2, 632, 15); }
    if (st < 0 || (song && st >= loaded.pat.steps)) continue;
    x.fillStyle = r === 0 ? s.lcd : st % BS === 0 ? s.hi : s.dim;
    x.fillText((st % (BS * 4)).toString(16).toUpperCase().padStart(2, '0'), 10, y);
    for (let i = 0; i < n; i++) {
      const c = song ? loaded.pat.cols[i][st] : null;
      x.fillStyle = r === 0 ? s.lcd : c ? s.fg : s.dim;
      x.globalAlpha = c || r === 0 ? 1 : .45;
      x.fillText(c || '---', 40 + i * cw, y);
      x.globalAlpha = 1;
    }
  }
}

// ───────────────────────── frame loop
let tick = 0, artT = 0, lvl = 0, lastNow = 0, dragging = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - lastNow) / 1000 || 0); lastNow = now; tick++;
  paint();
  if (tick % 2 === 0) drawVis(now);
  if (tick % 3 === 0) {
    let target = 0;
    if (playing && ana) { if (!tbuf) tbuf = new Uint8Array(1024); ana.getByteTimeDomainData(tbuf); let s = 0; for (let i = 0; i < 512; i += 4) { const x = (tbuf[i] - 128) / 128; s += x * x; } target = Math.min(1, Math.sqrt(s / 128) * 2.4); }
    lvl += (target - lvl) * .5;
    if (playing && !reduced) artT += dt * 3;
    drawArt(artT, reduced ? 0 : lvl);
  }
  if (reduced ? tick % 60 === 0 : tick % 2 === 1) { const e = viewEnv(now); if (state.view === 'vis') { Viewer.draw($('scr'), e); drawTracker(e); } }
  if (marqW && tick % 2 === 0) { marqX = (marqX + 2) % marqW; $('marq-t').style.transform = 'translateX(' + (-marqX) + 'px)'; }
}

// ───────────────────────── wiring
function buildOptions() {
  const chips = $('chips'), moods = $('moods');
  for (const id of Object.keys(E.CHIPS)) {
    const c = E.CHIPS[id], l = document.createElement('label'); l.className = 'opt';
    const sw = document.createElement('canvas'); sw.className = 'sw'; sw.width = 4; sw.height = 9;
    const x = sw.getContext('2d'), P = SKINS[id].art;
    for (let y = 0; y < 9; y++) for (let xx = 0; xx < 4; xx++) { const v = (1 - y / 9) * (P.length - 1), b = Math.floor(v); x.fillStyle = P[Math.min(P.length - 1, b + (v - b > B4[y & 3][xx] ? 1 : 0))]; x.fillRect(xx, y, 1, 1); }
    l.innerHTML = `<input type="radio" name="chip" value="${id}"><span class="nm"><span>${c.name}</span><small>${c.sub}</small></span>`;
    l.insertBefore(sw, l.children[1]); l.title = c.sys + ', ' + c.vox + ' voices';
    chips.appendChild(l);
  }
  for (const id of Object.keys(E.MOODS)) {
    const l = document.createElement('label'); l.className = 'opt';
    l.innerHTML = `<input type="radio" name="mood" value="${id}"><span>${E.MOODS[id].name}</span>`;
    moods.appendChild(l);
  }
  const pick = (name, v) => { const i = document.querySelector(`input[name=${name}][value=${v}]`); if (i) i.checked = true; };
  pick('chip', state.chip); pick('mood', state.mood);
  chips.addEventListener('change', e => { state.chip = e.target.value; store.set('chip', state.chip); applySkin(state.chip); if (state.rndChip) { state.rndChip = false; toggles(); } });
  moods.addEventListener('change', e => { state.mood = e.target.value; store.set('mood', state.mood); if (state.rndMood) { state.rndMood = false; toggles(); } });
}
function fit() {
  const stage = $('stage'), wide = !!shell || innerWidth >= 900;
  document.body.classList.toggle('stack', !wide);
  // whole stage scales as one picture: exact 1280x720 at 1x, letterboxed on the backdrop otherwise
  stage.style.zoom = wide ? Math.min(shell ? 8 : 1, (innerWidth - (shell ? 0 : 24)) / 1280, (innerHeight - (shell ? 0 : 24)) / 720) : Math.min(1, innerWidth / 644);
  sizeVis(); drawBackdrop();
}
function toggles() {
  const set = (btn, on, key, win) => { $(btn).setAttribute('aria-pressed', on); if (win) $(win).hidden = !on; store.set(key, on); };
  $('t-vis').setAttribute('aria-pressed', state.view === 'vis'); $('t-adv').setAttribute('aria-pressed', state.view === 'adv'); $('v-vis').hidden = state.view !== 'vis'; $('v-adv').hidden = state.view !== 'adv'; store.set('view', state.view);
  set('b-auto', state.auto, 'auto'); set('b-loop', state.loop, 'loop'); set('b-rc', state.rndChip, 'rndChip'); set('b-rm2', state.rndMood, 'rndMood'); set('b-gen', state.gen, 'showGen', 'w-gen'); set('b-pl', state.pl, 'showPl', 'w-pl');
}

buildOptions();
buildAdvanced();
applySkin(state.chip);
setScene(null); idleMeta(); drawList(); toggles();
$('vol').value = state.vol; $('bal').value = state.bal;
if (framed) $('b-wav').hidden = true;

$('b-go').onclick = generate;
$('b-play').onclick = play; $('b-pause').onclick = pause; $('b-stop').onclick = stop;
$('b-next').onclick = () => next(false); $('b-prev').onclick = prev;
$('b-auto').onclick = () => { state.auto = !state.auto; toggles(); };
$('b-loop').onclick = () => { state.loop = !state.loop; toggles(); };
$('t-vis').onclick = () => { state.view = 'vis'; toggles(); };
$('t-adv').onclick = () => { state.view = 'adv'; toggles(); };
$('b-adv-reset').onclick = () => { state.adv = {}; buildAdvanced(); };
$('b-rc').onclick = () => { state.rndChip = !state.rndChip; toggles(); };
$('b-rm2').onclick = () => { state.rndMood = !state.rndMood; toggles(); };
$('b-gen').onclick = () => { state.gen = !state.gen; toggles(); };
$('b-pl').onclick = () => { state.pl = !state.pl; toggles(); };
$('b-rm').onclick = removeCur;
$('b-clr').onclick = () => { stop(); state.tracks = []; state.cur = -1; loaded = null; saveTracks(); drawList(); idleMeta(); setScene(null); paint(); };
$('b-wav').onclick = saveWav;
$('time').onclick = () => { state.remain = !state.remain; paint(); };
$('scr').onclick = () => Viewer.skip();
const cycleVis = () => { state.vis = (state.vis + 1) % 3; peaks = []; store.set('vis', state.vis); };
vis.onclick = cycleVis;
vis.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); cycleVis(); } };
$('vol').oninput = e => { state.vol = +e.target.value; store.set('vol', state.vol); setLevels(); };
$('bal').oninput = e => { state.bal = +e.target.value; store.set('bal', state.bal); setLevels(); };
$('bal').ondblclick = () => { state.bal = 0; $('bal').value = 0; store.set('bal', 0); setLevels(); };
if (shell) { $('b-min').onclick = () => shell.minimize(); $('b-close').onclick = () => shell.close(); }

const seek = $('seek');
const seekFrac = e => { const r = seek.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
const seekShow = f => { seek.firstElementChild.style.width = f * 100 + '%'; seek.lastElementChild.style.left = f * 100 + '%'; };
seek.addEventListener('pointerdown', e => { if (!loaded || busy) return; dragging = true; seek.setPointerCapture(e.pointerId); seekShow(seekFrac(e)); });
seek.addEventListener('pointermove', e => { if (dragging) seekShow(seekFrac(e)); });
seek.addEventListener('pointerup', e => { if (!dragging) return; dragging = false; seekTo(seekFrac(e) * loaded.song.dur); });
seek.addEventListener('pointercancel', () => { dragging = false; });
seek.addEventListener('keydown', e => { if (!loaded) return; if (e.key === 'ArrowRight') { seekTo(pos() + 5); e.preventDefault(); e.stopPropagation(); } if (e.key === 'ArrowLeft') { seekTo(pos() - 5); e.preventDefault(); e.stopPropagation(); } });

$('seed').addEventListener('keydown', e => { if (e.key === 'Enter') generate(); e.stopPropagation(); });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target, tag = t && t.tagName;
  if (tag === 'INPUT' && t.type !== 'range' && t.type !== 'radio') return;
  const k = e.key.toLowerCase();
  if (k === ' ' && (tag === 'BUTTON' || tag === 'INPUT')) return;
  const map = { z: prev, x: play, c: pause, v: stop, b: () => next(false), g: generate, n: () => Viewer.skip(), ' ': () => (playing ? pause() : play()) };
  if (map[k]) { e.preventDefault(); map[k](); }
  else if (tag !== 'INPUT' && k === 'arrowright') seekTo(pos() + 5);
  else if (tag !== 'INPUT' && k === 'arrowleft') seekTo(pos() - 5);
  else if (tag !== 'INPUT' && (k === 'arrowup' || k === 'arrowdown')) { e.preventDefault(); state.vol = Math.max(0, Math.min(100, state.vol + (k === 'arrowup' ? 5 : -5))); $('vol').value = state.vol; store.set('vol', state.vol); setLevels(); }
});
addEventListener('resize', fit);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { const t = marqText; marqText = ''; setMarq(t); fit(); });
fit();
requestAnimationFrame(frame);
window.__arp = { state, generate, load, E, Viewer, viewEnv, drawTracker, get loaded() { return loaded; }, get playing() { return playing; }, get busy() { return busy; } };
