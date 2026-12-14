const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { listThemes, installTheme, setTheme, getActiveTheme, validateThemeMeta, safeThemeName, checkTheme } = require('../lib/themes');
const { tempDir, cleanup } = require('./helpers');

test('validates theme manifests', () => {
  assert.deepEqual(validateThemeMeta({ name: 'midnight', label: 'Midnight', version: '1.0.0', accent: '#60a5fa' }, 'midnight'), []);
  assert.equal(validateThemeMeta(null, 'x').length, 1);
  const warnings = validateThemeMeta({ name: 'Bad Name', version: 'one', accent: 'blue' }, 'midnight');
  assert.ok(warnings.some((w) => w.includes('name')));
  assert.ok(warnings.some((w) => w.includes('version')));
  assert.ok(warnings.some((w) => w.includes('accent')));
  assert.ok(validateThemeMeta({ name: 'other' }, 'midnight').some((w) => w.includes('does not match')));
});

test('sanitizes theme names so they cannot escape the themes directory', () => {
  assert.equal(safeThemeName('midnight'), 'midnight');
  assert.equal(safeThemeName('../../etc'), 'etc');
  assert.equal(safeThemeName('..'), '');
});

test('lists the starter and bundled themes', () => {
  const dir = tempDir();
  try {
    const themes = listThemes(dir);
    const starter = themes.find((t) => t.name === 'default');
    assert.ok(starter);
    assert.equal(starter.builtIn, true);
    for (const name of ['midnight', 'sunset', 'ocean', 'forest', 'paper', 'graphite']) {
      assert.ok(themes.some((t) => t.name === name), `missing bundled theme ${name}`);
      assert.equal(checkTheme(dir, name).ok, true, `theme ${name} should validate`);
    }
  } finally {
    cleanup(dir);
  }
});

test('installs and activates a bundled theme', () => {
  const dir = tempDir();
  try {
    assert.equal(getActiveTheme(dir), 'default');
    const result = installTheme(dir, 'clean', { use: true });
    assert.equal(result.action, 'installed');
    assert.ok(fs.existsSync(path.join(dir, 'themes', 'clean', 'templates', 'theme.css')));
    assert.equal(getActiveTheme(dir), 'clean');
    setTheme(dir, 'aurora');
    assert.equal(getActiveTheme(dir), 'aurora');
  } finally {
    cleanup(dir);
  }
});
