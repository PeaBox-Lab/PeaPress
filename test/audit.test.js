const { test } = require('node:test');
const assert = require('node:assert/strict');
const { auditDist } = require('../lib/audit');
const { tempDir, writeFile, cleanup } = require('./helpers');

function page({ links = [], h1 = '<h1>Hi</h1>', jsonLd } = {}) {
  return [
    '<!doctype html><html lang="en"><head>',
    '<title>Page</title>',
    '<meta name="description" content="A page">',
    '<link rel="canonical" href="https://example.com/">',
    jsonLd || '',
    '</head><body>',
    h1,
    ...links.map((href) => `<a href="${href}">about page</a>`),
    '</body></html>',
  ].join('');
}

function makeDist(files = {}) {
  const dist = tempDir('peapress-audit-');
  writeFile(dist, 'index.html', page({ links: ['/about/', 'https://external.example/x', '#anchor'] }).replace('>link</a>', '>About page</a>'));
  writeFile(dist, 'about/index.html', page({ links: ['/'] }));
  for (const f of ['sitemap.xml', 'robots.txt', 'feed.xml']) writeFile(dist, f, 'x');
  for (const [rel, html] of Object.entries(files)) writeFile(dist, rel, html);
  return dist;
}

test('passes a clean build with working internal links', (t) => {
  const dist = makeDist();
  t.after(() => cleanup(dist));
  const report = auditDist(dist);
  assert.equal(report.files, 2);
  assert.deepEqual(report.issues, []);
});

test('reports broken internal links as errors', (t) => {
  const dist = makeDist({ 'index.html': page({ links: ['/missing/', '/about/'] }) });
  t.after(() => cleanup(dist));
  const report = auditDist(dist);
  const broken = report.issues.filter((i) => i.level === 'error');
  assert.equal(broken.length, 1);
  assert.match(broken[0].message, /\/missing\//);
});

test('resolves links that include the deployment base path', (t) => {
  const dist = makeDist({ 'index.html': page({ links: ['/PeaPress/about/'] }) });
  t.after(() => cleanup(dist));
  assert.ok(auditDist(dist).issues.some((i) => i.message.includes('/PeaPress/about/')));
  assert.ok(!auditDist(dist, { basePath: '/PeaPress' }).issues.some((i) => i.level === 'error'));
});

test('flags accessibility basics: heading skips, duplicate ids, unlabeled controls', (t) => {
  const dist = makeDist({
    'a11y/index.html': [
      '<html lang="en"><head><title>A11y</title><meta name="description" content="x"><link rel="canonical" href="https://example.com/"></head><body>',
      '<h1>Top</h1><h3>Skipped</h3>',
      '<p id="dup">a</p><p id="dup">b</p>',
      '<input type="text" id="lonely">',
      '<button type="button"></button>',
      '<a href="https://example.com">click here</a>',
      '</body></html>',
    ].join(''),
  });
  t.after(() => cleanup(dist));
  const messages = auditDist(dist).issues.map((i) => i.message).join('\n');
  assert.match(messages, /Heading level skips from h1 to h3/);
  assert.match(messages, /Duplicate id/);
  assert.match(messages, /without an associated label/);
  assert.match(messages, /Button without accessible name/);
  assert.match(messages, /Non-descriptive link text/);
});

test('flags duplicate h1, invalid JSON-LD and missing canonical', (t) => {
  const dist = makeDist({
    'bad/index.html': [
      '<html lang="en"><head><title>Bad</title></head><body>',
      '<h1>One</h1><h1>Two</h1>',
      '<script type="application/ld+json">{ not json }</script>',
      '</body></html>',
    ].join(''),
  });
  t.after(() => cleanup(dist));
  const messages = auditDist(dist).issues.map((i) => i.message).join('\n');
  assert.match(messages, /2 h1 elements/);
  assert.match(messages, /Invalid JSON-LD/);
  assert.match(messages, /Missing canonical/);
  assert.match(messages, /Missing meta description/);
});
