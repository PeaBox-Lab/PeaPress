/**
 * PeaPress programmatic API — for developers building tooling on top of a
 * PeaPress site (dashboards, CI jobs, custom generators, integrations).
 *
 *   const peapress = require('peapress/api');
 *   const { site } = await peapress.loadSite('./my-site');
 *   const result = await peapress.build({ siteDir: './my-site' });
 *
 * Everything here is a thin, named re-export of the same modules the CLI
 * uses — no parallel implementation to drift out of sync.
 */
const builder = require('./lib/builder');
const siteModule = require('./lib/site');
const configModule = require('./lib/config');
const parserModule = require('./lib/parser');
const validateModule = require('./lib/validate');
const auditModule = require('./lib/audit');
const doctorModule = require('./lib/doctor');
const themesModule = require('./lib/themes');
const deployModule = require('./lib/deploy');
const initModule = require('./lib/init');
const pluginsModule = require('./lib/plugins');
const schemasModule = require('./lib/schemas');
const redirectsModule = require('./lib/redirects');
const searchModule = require('./lib/search');

module.exports = {
  /** Build a site. Options: { siteDir, outputDir, includeDrafts, skipImages, changedFiles, configOverride }. */
  build: builder.build,
  /** All content files under a content directory (sorted absolute paths). */
  collectContent: builder.collectContent,

  /** Load config + _data + merged site (with derived basePath) for a site. */
  loadSite: siteModule.loadSite,
  loadSiteData: siteModule.loadSiteData,
  mergedSite: siteModule.mergedSite,
  findContentDir: siteModule.findContentDir,

  loadConfig: configModule.loadConfig,
  resolveBasePath: configModule.resolveBasePath,
  applyEnvironment: configModule.applyEnvironment,

  /** Parse one Markdown file (frontmatter, slug/url, collection, excerpt…). */
  parseMarkdownFile: parserModule.parseMarkdownFile,

  /** Content/frontmatter/schema/link validation → { files, issues }. */
  validateSite: validateModule.validateSite,
  /** Audit a built dist/ → { files, issues, externalLinks } (SEO/a11y/link crawl). */
  auditDist: auditModule.auditDist,
  /** Opt-in external URL checker for audit externalLinks → warnings array. */
  checkExternalLinks: auditModule.checkExternalLinks,
  /** Environment + project health checks → [{ level, name, detail }]. */
  doctor: doctorModule.doctor,

  themes: {
    listThemes: themesModule.listThemes,
    installTheme: themesModule.installTheme,
    checkTheme: themesModule.checkTheme,
    setTheme: themesModule.setTheme,
    getActiveTheme: themesModule.getActiveTheme,
    validateThemeMeta: themesModule.validateThemeMeta,
  },

  deploy: {
    listTargets: deployModule.listTargets,
    writeTargetConfig: deployModule.writeTargetConfig,
    describeTarget: deployModule.describeTarget,
    TARGETS: deployModule.TARGETS,
  },

  initProject: initModule.initProject,
  scaffoldPlugin: initModule.scaffoldPlugin,
  listPlugins: initModule.listPlugins,

  /** Plugin registry: registerPlugin, runHook, getPlugins, resetPlugins, HOOKS. */
  plugins: pluginsModule,

  schemas: {
    validateAgainstSchema: schemasModule.validateAgainstSchema,
    schemaFor: schemasModule.schemaFor,
    collectionOf: schemasModule.collectionOf,
  },

  redirects: {
    normalizeRedirects: redirectsModule.normalizeRedirects,
    validateRedirects: redirectsModule.validateRedirects,
    toRedirectLines: redirectsModule.toRedirectLines,
  },

  /** Read dist/.peapress-report.json (env, budgets, sizes) or null when absent. */
  getBuildReport(siteDir) {
    const fs = require('fs');
    const path = require('path');
    try { return JSON.parse(fs.readFileSync(path.join(siteDir, 'dist', '.peapress-report.json'), 'utf8')); } catch { return null; }
  },

  /** Search a built site's index. Returns [] when dist/search.json is missing. */
  searchSite: searchModule.searchSite,
  searchEntries: searchModule.searchEntries,
  loadSearchIndex: searchModule.loadSearchIndex,
};
