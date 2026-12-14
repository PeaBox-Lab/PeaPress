const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { build } = require('../lib/builder');
const { tempDir, writeFile, read, cleanup } = require('./helpers');

const COMPONENTS_DIR = path.join(__dirname, '..', 'static', 'components');
const EXPECTED = ['pea-counter', 'pea-theme-toggle', 'pea-accordion', 'pea-tabs', 'pea-dialog', 'pea-copy', 'pea-toc', 'pea-slider'];

test('core component library ships every element', () => {
  for (const name of EXPECTED) {
    const file = path.join(COMPONENTS_DIR, `${name}.js`);
    assert.ok(fs.existsSync(file), `missing ${name}.js`);
    const src = fs.readFileSync(file, 'utf8');
    assert.ok(src.includes(`customElements.define('${name}'`), `${name} does not register itself`);
    assert.ok(src.length > 200, `${name}.js looks too small to be real`);
  }
});

test('theme toggle is icon-only (sun/moon, no text label)', () => {
  const src = fs.readFileSync(path.join(COMPONENTS_DIR, 'pea-theme-toggle.js'), 'utf8');
  assert.match(src, /<circle/);
  assert.ok(!src.includes('Dark mode</button>') && !src.includes('Light mode</button>'), 'toggle should not render text');
});

test('builder copies and fingerprints referenced components', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  for (const name of ['pea-copy', 'pea-accordion']) {
    writeFile(dir, `static/components/${name}.js`, fs.readFileSync(path.join(COMPONENTS_DIR, `${name}.js`), 'utf8'));
  }
  writeFile(dir, 'src/index.md', [
    '---',
    'title: Home',
    'slug: /',
    '---',
    '',
    '<pea-copy text="npx peapress init my-site"></pea-copy>',
    '',
    '<script type="module" src="/components/pea-copy.js"></script>',
    '<script type="module" src="/components/pea-accordion.js"></script>',
    '',
  ].join('\n'));

  await build({ siteDir: dir });
  const html = read(dir, 'dist/index.html');
  assert.match(html, /components\/pea-copy\.[a-f0-9]{8}\.js/);
  assert.match(html, /components\/pea-accordion\.[a-f0-9]{8}\.js/);
  assert.ok(fs.existsSync(path.join(dir, 'dist', 'components', 'pea-accordion.js')));
});
