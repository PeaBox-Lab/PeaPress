/**
 * Plugin system for PeaPress.
 * Hooks receive contextual data and can mutate it or return replacement data.
 * A failing plugin is isolated: it logs a warning and the build continues.
 */

/** The hook contract: name → what the payload is and what a plugin may return. */
const HOOKS = Object.freeze({
  'build:before': 'Before content is parsed. Payload: { siteDir, outputDir, changedFiles, config }.',
  'content:afterParse': 'For each parsed page. Payload: { filePath, data, content, rawContent, slug, url, collection, draft, excerpt, description }. Return a page object to replace it.',
  'page:beforeRender': 'Before a page renders. Payload: template context. Return a context to replace it.',
  'page:afterRender': 'After a page renders. Payload: HTML string. Return a string to replace it.',
  'build:after': 'After the build result is assembled. Payload: { outputDir, pages, collections, errors, budgets, … }. Return a result to replace it.',
  'build:done': 'Once the build is complete (return value is ignored).',
});

const plugins = [];

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Register a plugin: { name, hooks: { 'hook:name': fn } }.
 * Invalid plugins are ignored with a warning; duplicate names are ignored silently.
 */
function registerPlugin(plugin) {
  if (!isPlainObject(plugin)) {
    console.warn('⚠️  Plugin ignored: expected an object with a name and hooks');
    return false;
  }
  if (typeof plugin.name !== 'string' || !plugin.name.trim()) {
    console.warn('⚠️  Plugin ignored: missing a name');
    return false;
  }
  if (plugin.hooks !== undefined && !isPlainObject(plugin.hooks)) {
    console.warn(`⚠️  Plugin "${plugin.name}" ignored: hooks must be an object`);
    return false;
  }
  if (plugins.some((p) => p.name === plugin.name)) return false;

  const hooks = {};
  for (const [hook, fn] of Object.entries(plugin.hooks || {})) {
    if (typeof fn !== 'function') {
      console.warn(`⚠️  Plugin "${plugin.name}": hook "${hook}" is not a function; skipped`);
      continue;
    }
    if (!HOOKS[hook]) console.warn(`⚠️  Plugin "${plugin.name}": unknown hook "${hook}"`);
    hooks[hook] = fn;
  }
  plugins.push({ name: plugin.name, hooks });
  return true;
}

function getPlugins() {
  return plugins.slice();
}

async function runHook(hookName, data, ctx) {
  let result = data;
  for (const p of plugins) {
    const fn = p.hooks && p.hooks[hookName];
    if (typeof fn !== 'function') continue;
    try {
      const out = await fn(result, ctx);
      if (out !== undefined) result = out;
    } catch (e) {
      console.warn(`⚠️  Plugin "${p.name}" failed in ${hookName}: ${e && e.message ? e.message : e}`);
    }
  }
  return result;
}

function resetPlugins() {
  plugins.length = 0;
}

module.exports = { registerPlugin, getPlugins, runHook, resetPlugins, HOOKS };
