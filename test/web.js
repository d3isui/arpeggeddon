// the same page in a plain browser window (no shell bridge), wide and narrow
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  for (const [w, h, n] of [[1000, 600, 'web-wide'], [420, 1300, 'web-narrow']]) {
    const win = new BrowserWindow({ width: w, height: h, useContentSize: true, show: true });
    await win.loadFile(path.join(__dirname, '../dist/index.html'));
    await win.webContents.executeJavaScript(`document.querySelector('input[name=chip][value=${n === 'web-wide' ? 'snes' : 'nes'}]').click(); document.querySelector('input[name=mood][value=dreamy]').click(); document.getElementById('b-go').click(); ${n === 'web-wide' ? "document.getElementById('b-pl').click();" : ''} 0`, true);
    await sleep(3000);
    fs.writeFileSync(path.join(__dirname, n + '.png'), (await win.webContents.capturePage()).toPNG());
    win.destroy();
  }
  app.exit(0);
});
