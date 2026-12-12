/**
 * Typed frontmatter schemas for collections.
 *
 * Configure in config.yaml:
 *   schemas:
 *     posts:
 *       title: { type: string, required: true }
 *       date:  { type: date }
 *       tags:  { type: array }
 *       draft: { type: boolean }
 *
 * Types: string | number | boolean | date | array | object | any.
 * Unknown fields are always allowed (schemas only constrain what they name).
 * Violations are warnings normally and errors with `validate --strict`
 * (which `publish` already enforces).
 */
const COLLECTION_SKIP = ['src', 'content', 'pages', 'posts', '_data', 'templates', 'static', 'assets', 'dist'];

function collectionOf(fm, filePath, siteDir, srcDir) {
  if (fm && fm.collection) return String(fm.collection).toLowerCase();
  const base = srcDir || siteDir;
  const relParts = filePath.replace(/\\/g, '/').split('/');
  const root = String(base).replace(/\\/g, '/');
  const idx = relParts.join('/').indexOf(root);
  const rel = idx >= 0 ? relParts.join('/').slice(idx + root.length).split('/').filter(Boolean) : relParts;
  for (let i = rel.length - 2; i >= 0; i--) {
    const p = rel[i].toLowerCase();
    if (!COLLECTION_SKIP.includes(p)) return p;
  }
  return 'pages';
}

function typeOf(value) {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return 'array';
  if (value instanceof Date) return 'date';
  return typeof value;
}

function matchesType(value, expected) {
  switch (expected) {
    case 'any': return true;
    case 'string': return typeof value === 'string';
    case 'number': return typeof value === 'number' && Number.isFinite(value);
    case 'boolean': return typeof value === 'boolean';
    case 'date': return !isNaN(new Date(value).getTime());
    case 'array': return Array.isArray(value);
    case 'object': return !!value && typeof value === 'object' && !Array.isArray(value);
    default: return true;
  }
}

/**
 * Validate frontmatter against a collection schema.
 * @returns {Array<{field: string, message: string}>}
 */
function validateAgainstSchema(fm, schema) {
  const issues = [];
  if (!schema || typeof schema !== 'object') return issues;
  for (const [field, rule] of Object.entries(schema)) {
    const spec = rule && typeof rule === 'object' ? rule : { type: String(rule) };
    const value = fm ? fm[field] : undefined;
    if (value === undefined || value === null || value === '') {
      if (spec.required) issues.push({ field, message: `Missing required field "${field}"` });
      continue;
    }
    const expected = spec.type || 'any';
    if (!matchesType(value, expected)) {
      issues.push({ field, message: `Field "${field}" should be ${expected}, got ${typeOf(value)}` });
    }
  }
  return issues;
}

function schemaFor(schemas, collection) {
  if (!schemas || typeof schemas !== 'object') return null;
  if (schemas[collection]) return schemas[collection];
  const lower = Object.keys(schemas).find((k) => k.toLowerCase() === String(collection).toLowerCase());
  return lower ? schemas[lower] : null;
}

module.exports = { validateAgainstSchema, schemaFor, collectionOf, matchesType };
