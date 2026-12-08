// drives the real shell: generates tracks, captures the window, reports state
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
require('../shell/main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const plan = (process.env.PLAN || 'c64:chill').split(',');
app.whenReady().then(async () => {
  await sleep(1500);
  const win = BrowserWindow.getAllWindows()[0], wc = win.webContents;
  const logs = []; wc.on('console-message', (e, level, msg) => logs.push(msg));
  const js = c => wc.executeJavaScript(c, true);
  const shot = async n => fs.writeFileSync(path.join(__dirname, n + '.png'), (await wc.capturePage()).toPNG());
  await shot('idle');
  for (const p of plan) {
    const [chip, mood, seed] = p.split(':');
    if (seed) await js(`document.getElementById('seed').value = '${seed}'; 0`);
    await js(`document.querySelector('input[name=chip][value=${chip}]').click(); document.querySelector('input[name=mood][value=${mood}]').click(); document.getElementById('b-go').click(); 0`);
    await sleep(+process.env.WAIT || 3500);
    await shot(chip + '-' + mood + (seed ? '-' + seed : ''));
    console.log(p, JSON.stringify(await js(`({playing: __arp.playing, busy: !!__arp.busy, time: document.getElementById('time').textContent, size: [innerWidth, innerHeight], app: Math.round(document.getElementById('app').getBoundingClientRect().height), marq: document.getElementById('marq-t').textContent.slice(0, 60), ac: __arp.loaded ? 'loaded' : 'none', tracks: __arp.state.tracks.length})`)));
  }
  if (process.env.EXTRA) { console.log('extra', JSON.stringify(await js(process.env.EXTRA))); await sleep(600); await shot('extra'); }
  console.log('console:', logs.slice(0, 8).join(' | ') || '(clean)');
  app.exit(0);
});
