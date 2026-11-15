/**
 * Plugin system for PeaPress
 * Simple hook-based plugin registry:
 *   registerPlugin({ name, hooks: { 'build:before': fn, 'build:after': fn, 'page:beforeRender': fn } })
 * Hooks receive contextual data and can mutate it or return data.
 */
const plugins = [];

function registerPlugin(plugin) {
  if (!plugin || !plugin.name) return;
  plugins.push({ name: plugin.name, hooks: plugin.hooks || {} });
}

function getPlugins() {
  return plugins;
}

function runHook(hookName, data) {
  let result = data;
  for (const p of plugins) {
    if (p.hooks && p.hooks[hookName]) {
      result = p.hooks[hookName](data);
    }
  }
  return result;
}

module.exports = { registerPlugin, getPlugins, runHook };
