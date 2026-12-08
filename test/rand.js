// random-mode check in the real shell: both toggles on, let "next" generate 6 tracks
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
require('../shell/main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  await sleep(1500);
  const wc = BrowserWindow.getAllWindows()[0].webContents, js = c => wc.executeJavaScript(c, true);
  const logs = []; wc.on('console-message', (e, l, m) => logs.push(m));
  await js(`document.getElementById('b-rc').click(); document.getElementById('b-rm2').click(); document.getElementById('b-go').click(); 0`);
  for (let i = 0; i < 5; i++) { await sleep(1500); await js(`document.getElementById('b-next').click(); 0`); }
  await sleep(2000);
  fs.writeFileSync(path.join(__dirname, 'rand.png'), (await wc.capturePage()).toPNG());
  console.log(JSON.stringify(await js(`({tracks: __arp.state.tracks.map(t => t.chip + '/' + t.mood), playing: __arp.playing, checked: [document.querySelector('input[name=chip]:checked').value, document.querySelector('input[name=mood]:checked').value], cur: __arp.state.tracks[__arp.state.cur].chip + '/' + __arp.state.tracks[__arp.state.cur].mood, h: innerHeight})`)));
  await js(`document.querySelector('input[name=chip][value=nes]').click(); 0`);
  console.log('after manual pick', JSON.stringify(await js(`[__arp.state.rndChip, __arp.state.rndMood, document.getElementById('b-rc').getAttribute('aria-pressed')]`)));
  console.log('console:', logs.join(' | ') || '(clean)');
  app.exit(0);
});
