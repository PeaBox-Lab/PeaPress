const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('child_process');
const path = require('path');
const { tempDir, writeFile, cleanup } = require('./helpers');

const CLI = path.join(__dirname, '..', 'peapress.js');

function run(args, cwd) {
  try {
    return { code: 0, out: execFileSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', timeout: 120000, stdio: 'pipe' }) };
  } catch (e) {
    return { code: e.status, out: (e.stdout || '') + (e.stderr || '') };
  }
}

test('--version prints the package version', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const { code, out } = run(['--version'], dir);
  assert.equal(code, 0);
  assert.match(out, /^peapress \d+\.\d+\.\d+/);
});

test('unknown commands print help to stderr and exit 1', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const { code, out } = run(['definitely-not-a-command'], dir);
  assert.equal(code, 1);
  assert.match(out, /Create/);
  assert.match(out, /publish/);
});

test('--help is grouped by intent and documents mcp', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const { code, out } = run(['--help'], dir);
  assert.equal(code, 0);
  for (const group of ['Create', 'Develop', 'Build & ship', 'Check', 'Extend']) assert.match(out, new RegExp(group));
  assert.match(out, /mcp/);
});

test('--site flag targets another directory', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');
  const other = tempDir();
  t.after(() => cleanup(other));
  const { code, out } = run(['build', '--site', dir], other);
  assert.equal(code, 0, out);
  const fs = require('fs');
  assert.ok(fs.existsSync(path.join(dir, 'dist', 'index.html')));
});

test('search queries the built index (human and --json)', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Welcome aboard\n');
  const { code: buildCode } = run(['build', dir], dir);
  assert.equal(buildCode, 0);

  const human = run(['search', 'welcome', dir], dir);
  assert.equal(human.code, 0, human.out);
  assert.match(human.out, /Welcome aboard|Home/);

  const json = run(['search', 'welcome', '--json', dir], dir);
  const parsed = JSON.parse(json.out);
  assert.equal(parsed.command, 'search');
  assert.ok(parsed.results.length >= 1);
});

test('clean removes dist, dist-sites and .cache', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');
  run(['build', dir], dir);
  const fs = require('fs');
  fs.mkdirSync(path.join(dir, '.cache'), { recursive: true });
  assert.ok(fs.existsSync(path.join(dir, 'dist/index.html')));

  const { code, out } = run(['clean', dir], dir);
  assert.equal(code, 0, out);
  assert.ok(!fs.existsSync(path.join(dir, 'dist')));
  assert.ok(!fs.existsSync(path.join(dir, '.cache')));
});

test('check runs validate+audit+doctor and reports ok', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');
  writeFile(dir, 'src/search.md', '---\ntitle: Search\nslug: /search/\ntemplate: search\n---\n');
  const fs = require('fs');
  fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
  const { execFileSync } = require('child_process');
  execFileSync(process.execPath, [path.join(__dirname, '..', 'peapress.js'), 'build', dir], { stdio: 'pipe', timeout: 120000 });
  const { code, out } = run(['check', '--json', dir], dir);
  assert.equal(code, 0, out);
  const parsed = JSON.parse(out);
  assert.equal(parsed.command, 'check');
  assert.equal(parsed.ok, true);
});

test('completion prints scripts for bash, zsh and powershell', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  for (const shell of ['bash', 'zsh', 'powershell']) {
    const { code, out } = run(['completion', shell], dir);
    assert.equal(code, 0);
    assert.match(out, /publish/);
  }
});

test('create aliases init', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const { code, out } = run(['create', 'alias-site', '--no-install'], dir);
  assert.equal(code, 0, out);
  const fs = require('fs');
  assert.ok(fs.existsSync(path.join(dir, 'alias-site', 'package.json')));
});

test('doctor --json emits a parseable envelope', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/index.md', '---\ntitle: Home\n---\n\n# Home\n');
  const { out } = run(['doctor', '--json', dir], dir);
  const parsed = JSON.parse(out);
  assert.equal(parsed.command, 'doctor');
  assert.ok(Array.isArray(parsed.checks));
});
