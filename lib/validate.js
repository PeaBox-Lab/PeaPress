const fs = require('fs');
const path = require('path');
const matter = require('gray-matter');
const { collectContent, findContentDir } = require('./builder');
const { validateAgainstSchema, schemaFor, collectionOf } = require('./schemas');

function validateFrontmatter(fm, rel, strict) {
  const sev = strict ? 'error' : 'warn';
  const issues = [];
  const push = (level, field, message) => issues.push({ level, file: rel, field, message });
  if (!fm.title) push(sev, 'title', 'Missing title in frontmatter');
  if (fm.date && isNaN(new Date(fm.date).getTime())) push(sev, 'date', `Invalid date: ${fm.date}`);
  const publishAt = fm.publishAt || fm.date;
  if (publishAt && !isNaN(new Date(publishAt).getTime()) && new Date(publishAt).getTime() > Date.now()) push('warn', 'date', `Scheduled for ${new Date(publishAt).toISOString().split('T')[0]} (hidden until then)`);
  if (fm.slug && !String(fm.slug).startsWith('/')) push(sev, 'slug', 'Slug should start with /');
  if (fm.tags && !Array.isArray(fm.tags)) push(sev, 'tags', 'tags should be an array');
  if (fm.draft !== undefined && typeof fm.draft !== 'boolean') push(sev, 'draft', 'draft should be boolean');
  if (fm.layout && typeof fm.layout !== 'string') push(sev, 'layout', 'layout should be string');
  if (fm.template && typeof fm.template !== 'string') push(sev, 'template', 'template should be string');
  if (fm.description && typeof fm.description !== 'string') push('warn', 'description', 'description should be string');
  return issues;
}

async function validateSite(siteDir, opts = {}) {
  const strict = !!opts.strict;
  const srcDir = findContentDir(siteDir);
  const files = await collectContent(srcDir);
  let schemas = null;
  try {
    const config = await require('./config').loadConfig(siteDir);
    schemas = config.schemas || null;
  } catch { /* schema checks are best-effort */ }
  const issues = [];
  const seenSlugs = new Map();

  for (const file of files) {
    const rel = path.relative(siteDir, file).replace(/\\/g, '/');
    let raw;
    try { raw = fs.readFileSync(file, 'utf8'); } catch (e) { issues.push({ level: 'error', file: rel, field: 'file', message: `Cannot read file: ${e.message}` }); continue; }
    let parsed;
    try { parsed = matter(raw); } catch (e) { issues.push({ level: 'error', file: rel, field: 'frontmatter', message: `Invalid frontmatter: ${e.message}` }); continue; }
    const fm = parsed.data || {};
    issues.push(...validateFrontmatter(fm, rel, strict));

    if (schemas) {
      const coll = collectionOf(fm, file, siteDir, srcDir);
      const schema = schemaFor(schemas, coll);
      if (schema) {
        for (const issue of validateAgainstSchema(fm, schema)) {
          issues.push({ level: strict ? 'error' : 'warn', file: rel, field: issue.field, message: `Schema (${coll}): ${issue.message}` });
        }
      }
    }

    // Fallback slug includes the relative directory so nested index.md files
    // (blog/index.md, about/index.md) are not reported as duplicates.
    const relDir = path.relative(srcDir, path.dirname(file)).replace(/\\/g, '/');
    const baseName = path.basename(file, path.extname(file));
    const fallbackSlug = baseName === 'index' ? (relDir || 'index') : (relDir ? relDir + '/' + baseName : baseName);
    const slug = String(fm.slug || fm.url || fm.permalink || fallbackSlug).toLowerCase().replace(/^\/+|\/+$/g, '');
    if (seenSlugs.has(slug)) issues.push({ level: strict ? 'error' : 'warn', file: rel, field: 'slug', message: `Duplicate slug "${slug}" also in ${seenSlugs.get(slug)}` });
    else seenSlugs.set(slug, rel);

    // Ignore example links inside code fences/spans (documentation shows them often).
    const scanContent = String(parsed.content || '')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/`[^`\n]*`/g, '');
    const linkRe = /\[[^\]]*\]\(([^)]+)\)/g;
    let m;
    while ((m = linkRe.exec(scanContent)) !== null) {
      const target = m[1];
      if (/^(https?:|mailto:|#|data:)/.test(target)) continue;
      const clean = target.split('#')[0].split('?')[0];
      if (!clean) continue;
      const resolved = path.resolve(path.dirname(file), clean);
      const resolvedFromSrc = path.resolve(srcDir, clean.replace(/^\//, ''));
      const resolvedFromStatic = path.resolve(siteDir, 'static', clean.replace(/^\//, ''));
      const candidates = [
        resolved, resolved + '.md', path.join(resolved, 'index.md'),
        resolvedFromSrc, resolvedFromSrc + '.md', path.join(resolvedFromSrc, 'index.md'),
        resolvedFromStatic,
      ];
      if (!candidates.some((c) => fs.existsSync(c))) {
        issues.push({ level: 'warn', file: rel, field: 'link', message: `Broken local link: ${target}` });
      }
    }
  }

  return { files: files.length, issues };
}

module.exports = { validateSite };