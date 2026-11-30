const fs = require('fs');
const path = require('path');

/** Scaffold a new local theme that extends the modern starter design system. */
function scaffoldTheme(siteDir, name) {
  const safe = String(name).toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-|-$/g, '');
  if (!safe) throw new Error('Invalid theme name');
  const root = path.join(siteDir, 'themes', safe);
  const dir = path.join(root, 'templates');
  fs.mkdirSync(dir, { recursive: true });

  const label = safe.replace(/(^|-)(\w)/g, (_, __, c) => ' ' + c.toUpperCase()).trim();
  fs.writeFileSync(path.join(root, 'theme.json'), JSON.stringify({
    name: safe,
    label,
    description: `Custom ${label} theme based on the PeaPress starter.`,
    accent: '#4f46e5',
    version: '0.1.0',
  }, null, 2) + '\n');

  fs.writeFileSync(path.join(dir, 'theme.css'), `/* ${label} theme — override the starter tokens. */
@import url('/theme-base.css');

:root {
  --accent: #4f46e5;
  --accent-strong: #3730a3;
  --accent-soft: #eef0ff;
  --hero-from: #eef0ff;
  --hero-to: #fdf2f8;
}

/* Add your own rules below. Templates fall back to the starter when omitted. */
`);

  return root;
}

module.exports = { scaffoldTheme };
