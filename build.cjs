// Run with Node.js. Only the optional single-file distribution needs this step.
const {readFileSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const read = path => readFileSync(join(__dirname, path), 'utf8').replace(/\r\n/g, '\n');
const css = read('style.css');
const js = ['preferences.js', 'recommend.js', 'app.js'].map(read).join('\n');
const page = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + css + '</style>')
  .replace(/^  <script src="[^"]+" defer><\/script>\n/gm, '')
  .replace('</body>', () => '<script>\n' + js + '</script>\n</body>')
  .replace(/assets\/(noodles|outfit)\.svg/g, path =>
    'data:image/svg+xml;base64,' + Buffer.from(read(path)).toString('base64'));

if (process.argv.includes('--check')) {
  if (read('single-file.html') !== page) throw new Error('Run node build.cjs to update single-file.html');
} else {
  writeFileSync(join(__dirname, 'single-file.html'), page);
}
