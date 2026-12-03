/* Packs the web app into a single binary bundle embedded in the desktop launcher. */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'IronPulseAssets.bin');

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

const files = [path.join(ROOT, 'index.html'), ...walk(path.join(ROOT, 'assets'))];
const entries = files.map((file) => ({
  name: '/' + path.relative(ROOT, file).split(path.sep).join('/'),
  data: fs.readFileSync(file),
}));

const chunks = [];
const header = Buffer.alloc(4);
header.writeUInt32LE(entries.length, 0);
chunks.push(header);

for (const { name, data } of entries) {
  const nameBuf = Buffer.from(name, 'utf8');
  const sizeBuf = Buffer.alloc(8);
  sizeBuf.writeUInt32LE(nameBuf.length, 0);
  sizeBuf.writeUInt32LE(data.length, 4);
  chunks.push(sizeBuf, nameBuf, data);
}

fs.writeFileSync(OUT, Buffer.concat(chunks));
console.log(`Bundled ${entries.length} files -> ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(1)} KB)`);
