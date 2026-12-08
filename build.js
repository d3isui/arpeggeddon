const fs = require('fs'), path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const engine = ['1-compose.js', '2-chips.js', '3-render.js'].map(src).join('\n');
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', 'engine.js'), "'use strict';\n" + engine);
if (fs.existsSync(path.join(__dirname, 'src', 'index.html'))) {
  const font = fs.readFileSync(path.join(__dirname, 'node_modules/@fontsource/departure-mono/files/departure-mono-latin-400-normal.woff2')).toString('base64');
  let html = src('index.html');
  html = html.replace('/*CSS*/', () => src('style.css').replace('FONT_B64', font));
  html = html.replace('/*JS*/', () => "'use strict';\n(function(){\n" + engine.replace(/if \(typeof module[^\n]*\n/, '') + '\n' + src('3v-viewer.js').replace('  /*SCENES2*/', () => src('3w-scenes.js') + '\n' + src('3x-games.js')) + '\n' + src('4-ui.js') + '\n})();');
  fs.writeFileSync(path.join(__dirname, 'dist', 'index.html'), html);
  console.log('index.html', (html.length / 1024).toFixed(0) + ' KB');
}
