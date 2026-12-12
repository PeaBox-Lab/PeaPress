const fs = require('fs');
const path = require('path');
const os = require('os');

function tempDir(prefix = 'peapress-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(root, rel, content) {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
  return p;
}

function read(root, rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function cleanup(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

module.exports = { tempDir, writeFile, read, cleanup };
