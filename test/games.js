// drives the game scenes through a whole track and checks that what happens is logical
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
require('../shell/main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  await sleep(1500);
  const wc = BrowserWindow.getAllWindows()[0].webContents, js = c => wc.executeJavaScript(c, true);
  const logs = []; wc.on('console-message', (e, l, m) => { if (l >= 2) logs.push(m); });
  const gen = async (chip, mood, seed) => { await js(`document.querySelector('input[name=chip][value=${chip}]').click(); document.querySelector('input[name=mood][value=${mood}]').click(); document.getElementById('seed').value='${seed}'; document.getElementById('b-go').click(); 0`); await sleep(3500); await js(`document.getElementById('b-pause').click(); 0`); };
  const run = (idx, body) => js(`(()=>{const V=__arp.Viewer,c=document.getElementById('scr'),base=__arp.viewEnv(performance.now());V.pin(${idx});const out={};const frames=[];
    const at=(t)=>{const e=Object.assign({},base,{t,beat:t*base.bpm/60,bar:Math.floor(t*base.bpm/60/base.BEATS),playing:true});V.draw(c,e);return e;};
    ${body}
    V.pin(null);return out;})()`);
  // shooters: spawned vs destroyed, closest any enemy came to the ship, shots on the eighth-note grid
  for (const [chip, idx, key, axis] of [['pce', 0, 'shv', 'v'], ['pce', 1, 'shh', 'h']]) {
    await gen('pce', 'happy', 'c0de');
    const r = await run(idx, `let minD=1e9,kills=0,prevFx=new Set(),maxFoes=0,spawn=new Set(),offgrid=0,shots=new Set();
      for(let t=0;t<Math.min(90,base.dur);t+=1/60){at(t);const S=[...V.sims.entries()].find(([k])=>k.startsWith('${key}'))[1];
        for(const f of S.foes){spawn.add(f.w+':'+f.i);const dx=${axis === 'v' ? 'f.x-S.pos' : 'f.x-46'},dy=${axis === 'v' ? 'f.y-195' : 'f.y-S.pos'};if(f.x>0&&f.x<256&&f.y>14)minD=Math.min(minD,Math.hypot(dx,dy));}
        for(const x of S.fx)prevFx.add(x.t); out.score=S.score;}
      out.spawned=spawn.size;out.destroyed=prevFx.size;out.closestEnemyToShip=+minD.toFixed(0);out.png=c.toDataURL();`);
    fs.writeFileSync(path.join(__dirname, 'g-' + key + '.png'), Buffer.from(r.png.split(',')[1], 'base64')); delete r.png;
    console.log(key, JSON.stringify(r));
  }
  // platformer: a strip of frames a quarter beat apart
  await gen('nes', 'happy', 'c0de');
  for (const [name, idx, t0, dt, n] of [['plat', 0, 6, .125, 24], ['brk', 2, 20, .5, 8]]) {
    const r = await run(idx, `out.f=[];for(let t=0;t<${t0};t+=1/60)if(${idx}===2)at(t);for(let i=0;i<${n};i++){at(${t0}+i*${dt}*60/base.bpm);out.f.push(c.toDataURL());}`);
    r.f.forEach((d, i) => fs.writeFileSync(path.join(__dirname, 'g-' + name + '-' + String(i).padStart(2, '0') + '.png'), Buffer.from(d.split(',')[1], 'base64')));
  }
  const b = await run(2, `for(let t=0;t<Math.min(100,base.dur);t+=1/60)at(t);const S=[...V.sims.entries()].find(([k])=>k.startsWith('brk'))[1];out.score=S.score;out.round=S.lv+1;out.left=S.left;`);
  console.log('brick breaker after the track', JSON.stringify(b));
  console.log('errors:', logs.join(' | ') || '(none)');
  app.exit(0);
});
