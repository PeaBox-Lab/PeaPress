const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const peapress = require('../api');
const { tempDir, writeFile, cleanup } = require('./helpers');

test('api exposes the core surface', () => {
  for (const name of ['build', 'collectContent', 'loadSite', 'loadSiteData', 'mergedSite', 'findContentDir', 'loadConfig', 'resolveBasePath', 'applyEnvironment', 'parseMarkdownFile', 'validateSite', 'auditDist', 'doctor', 'initProject', 'scaffoldPlugin', 'listPlugins']) {
    assert.equal(typeof peapress[name], 'function', `missing api.${name}`);
  }
  assert.equal(typeof peapress.themes.listThemes, 'function');
  assert.equal(typeof peapress.themes.checkTheme, 'function');
  assert.equal(typeof peapress.deploy.writeTargetConfig, 'function');
  assert.ok(peapress.deploy.listTargets().some((t) => t.name === 'netlify'));
  assert.ok(peapress.plugins.HOOKS['page:afterRender']);
  assert.equal(peapress.schemas.validateAgainstSchema({ title: 1 }, { title: { type: 'string', required: true } })[0].field, 'title');
});

test('api builds and inspects a site end to end', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/_data/site.json', JSON.stringify({ site: { title: 'API Site', baseUrl: 'https://example.com/sub' } }));
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');

  const { site } = await peapress.loadSite(dir);
  assert.equal(site.title, 'API Site');
  assert.equal(site.basePath, '/sub');

  const result = await peapress.build({ siteDir: dir });
  assert.equal(result.errors.length, 0);
  assert.ok(fs.existsSync(path.join(dir, 'dist', 'index.html')));

  const report = await peapress.validateSite(dir);
  assert.equal(report.files, 1);
  const audit = peapress.auditDist(path.join(dir, 'dist'), site);
  assert.ok(Array.isArray(audit.issues));
  const hits = peapress.searchSite(dir, 'Home');
  assert.ok(hits.length >= 1 && hits[0].url === '/');
  const buildReport = peapress.getBuildReport(dir);
  assert.ok(buildReport && buildReport.pages >= 1 && buildReport.env === 'production');
  assert.equal(peapress.getBuildReport(path.join(dir, 'nope')), null);
  assert.ok(peapress.themes.listThemes(dir).some((theme) => theme.name === 'ocean'));
});
