const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
require('../shell/main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  await sleep(1500);
  const wc = BrowserWindow.getAllWindows()[0].webContents, js = c => wc.executeJavaScript(c, true);
  const logs = []; wc.on('console-message', (e, l, m) => { if (l >= 2) logs.push(m); });
  const shots = [];
  for (const [chip, mood] of [['genesis', 'boss']]) {
    await js(`document.querySelector('input[name=chip][value=${chip}]').click(); document.querySelector('input[name=mood][value=${mood}]').click(); document.getElementById('b-go').click(); 0`);
    await sleep(5000);
    const r = await js(`(()=>{
      const c=document.getElementById('scr'), base=__arp.viewEnv(performance.now()), seq=[], sw=[]; let prev=-1, tr=null;
      for (let t=0; t<base.dur; t+=.25) { const e=Object.assign({}, base, {t, beat:t*base.bpm/60, bar:Math.floor(t*base.bpm/60/base.BEATS)}); let si=0; for (let i=0;i<base.secT.length;i++) if (base.secT[i]<=t) si=i; e.si=si; e.secName='verse'; __arp.Viewer.draw(c,e); const p=__arp.Viewer.current; if (p.idx!==prev) { seq.push(p.name.replace(/^(c64|zx|nes|gb|ami|snes|gen|pce)/,'')); sw.push(+t.toFixed(1)); prev=p.idx; } if (!tr && p.k>.55 && p.k<.75 && t>5) tr={t,png:c.toDataURL()}; }
      return {dur:+base.dur.toFixed(0), secs:base.secT.length, n:seq.length, gaps:sw.slice(1).map((x,i)=>+(x-sw[i]).toFixed(0)), seq:seq.slice(0,8).join('>'), tr};
    })()`);
    if (r.tr) { fs.writeFileSync(path.join(__dirname, 'tr-' + chip + '.png'), Buffer.from(r.tr.png.split(',')[1], 'base64')); shots.push('test/tr-' + chip + '.png'); }
    console.log(chip.padEnd(8), 'dur', r.dur + 's', 'sections', r.secs, 'scene changes', r.n - 1, 'gaps(s)', JSON.stringify(r.gaps), r.seq);
  }
  // skip button and idle rotation
  const sk = await js(`(()=>{const a=__arp.Viewer.current.idx; document.getElementById('scr').click(); return new Promise(res=>setTimeout(()=>res([a, __arp.Viewer.current.idx]), 400))})()`);
  console.log('click skip: scene', sk[0], '->', sk[1]);
  console.log('errors:', logs.join(' | ') || '(none)');
  fs.writeFileSync(path.join(__dirname, 'tr-list.txt'), shots.join(' '));
  app.exit(0);
});
