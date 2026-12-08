// pins every scene of every system in turn, grabs the Screen canvas, times each draw, and collects errors
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
require('../shell/main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
app.whenReady().then(async () => {
  await sleep(1500);
  const wc = BrowserWindow.getAllWindows()[0].webContents, js = c => wc.executeJavaScript(c, true);
  const logs = []; wc.on('console-message', (e, l, m) => { if (l >= 2) logs.push(m); });
  const res = {};
  for (const chip of only || ['c64', 'zx', 'nes', 'gb', 'amiga', 'snes', 'genesis', 'pce']) {
    await js(`document.querySelector('input[name=chip][value=${chip}]').click(); document.querySelector('input[name=mood][value=${process.env.MOOD || 'happy'}]').click(); document.getElementById('seed').value='${process.env.SEED || 'beef'}'; document.getElementById('b-go').click(); 0`);
    await sleep(2500);
    if (process.env.SEEK) await js(`(()=>{const s=document.getElementById('seek'),r=s.getBoundingClientRect();s.dispatchEvent(new PointerEvent('pointerdown',{clientX:r.left+r.width*${process.env.SEEK},pointerId:1,bubbles:true}));s.dispatchEvent(new PointerEvent('pointerup',{clientX:r.left+r.width*${process.env.SEEK},pointerId:1,bubbles:true}));return 0})()`);
    const n = await js(`__arp.Viewer.SCENES.${chip}.length`);
    for (let i = 0; i < n; i++) {
      await js(`__arp.Viewer.pin(${i}); 0`); await sleep(+process.env.WAIT || 1600);
      const r = await js(`(()=>{const c=document.getElementById('scr'),e=__arp.viewEnv(performance.now());let t=0;for(let k=0;k<10;k++){e.t+=.05;e.beat+=.1;const t0=performance.now();__arp.Viewer.draw(c,e);t+=performance.now()-t0;}return {name:__arp.Viewer.current.name, ms:+(t/10).toFixed(1), png:c.toDataURL('image/png')}})()`);
      fs.writeFileSync(path.join(__dirname, 'scn-' + chip + '-' + i + '.png'), Buffer.from(r.png.split(',')[1], 'base64'));
      res[chip + i] = r.name + ' ' + r.ms + 'ms';
    }
    await js(`__arp.Viewer.pin(null); 0`);
  }
  console.log(JSON.stringify(res, null, 0));
  console.log('errors:', logs.join(' | ') || '(none)');
  app.exit(0);
});
