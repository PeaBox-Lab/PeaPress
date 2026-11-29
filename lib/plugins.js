/**
 * Plugin system for PeaPress
 * Simple hook-based plugin registry:
 *   registerPlugin({ name, hooks: { 'build:before': fn, 'build:after': fn, 'page:beforeRender': fn } })
 * Hooks receive contextual data and can mutate it or return data.
 */
const plugins = [];

function registerPlugin(plugin) {
  if (!plugin || !plugin.name) return;
  if (plugins.some((p) => p.name === plugin.name)) return;
  plugins.push({ name: plugin.name, hooks: plugin.hooks || {} });
}

function getPlugins() {
  return plugins.slice();
}

async function runHook(hookName, data, ctx) {
  let result = data;
  for (const p of plugins) {
    const fn = p.hooks && p.hooks[hookName];
    if (typeof fn === 'function') {
      const out = await fn(result, ctx);
      if (out !== undefined) result = out;
    }
  }
  return result;
}

function resetPlugins() {
  plugins.length = 0;
}

module.exports = { registerPlugin, getPlugins, runHook, resetPlugins };
