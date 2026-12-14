/**
 * MCP (Model Context Protocol) server for PeaPress sites.
 * Exposes site content via MCP stdio transport:
 *   - Tools: list_pages, search
 *   - Resources: site pages
 */
const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const {
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ReadResourceRequestSchema,
  CallToolRequestSchema,
} = require('@modelcontextprotocol/sdk/types.js');

async function startMcpServer(contentIndex, siteInfo = {}) {
  const server = new Server(
    { name: 'peapress-site', version: '2.0.0' },
    { capabilities: { resources: {}, tools: {} } }
  );

  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    const resources = (contentIndex || []).map((e) => ({
      uri: e.uri || e.url,
      name: e.name || e.title || e.slug || 'page',
      mimeType: e.mimeType || 'text/markdown',
      description: e.description || e.excerpt || '',
    }));
    return { resources };
  });

  server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => ({
    resourceTemplates: [
      {
        uriTemplate: 'site://page/{slug}',
        name: 'Page by slug',
        mimeType: 'text/markdown',
        description: 'Read any page by its URL path, e.g. site://page/blog/hello-world',
      },
    ],
  }));

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      { name: 'list_pages', description: 'List all pages of the site', inputSchema: { type: 'object', properties: { limit: { type: 'number', description: 'Max pages to return' } } } },
      { name: 'search', description: 'Search site content', inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Search query' }, limit: { type: 'number', description: 'Max hits (default 20)' } }, required: ['query'] } },
      { name: 'get_page', description: 'Get a page by URI or URL (content can be paged with offset/limit)', inputSchema: { type: 'object', properties: { uri: { type: 'string', description: 'site://page/... or /path/' }, offset: { type: 'number', description: 'Character offset into content (default 0)' }, limit: { type: 'number', description: 'Max characters to return (default 8000)' } }, required: ['uri'] } },
      { name: 'site_info', description: 'Get site configuration: title, base URL/path, languages, theme, page count', inputSchema: { type: 'object', properties: {} } },
      { name: 'list_collections', description: 'List content collections with page counts and URLs', inputSchema: { type: 'object', properties: {} } },
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const args = req.params?.arguments || {};
    const entries = contentIndex || [];
    if (req.params?.name === 'list_pages') {
      const limit = Math.max(1, Math.min(200, Number(args.limit) || entries.length || 1));
      const pages = entries.slice(0, limit).map((e) => ({ uri: e.uri || e.url, name: e.name || e.title || e.slug || 'page', description: e.description || e.excerpt || '' }));
      return { content: [{ type: 'text', text: JSON.stringify({ total: entries.length, pages }, null, 2) }] };
    }
    if (req.params?.name === 'search') {
      const query = String(args.query || '').toLowerCase();
      const limit = Math.max(1, Math.min(50, Number(args.limit) || 20));
      const hits = entries.filter((e) => ((e.title || '') + ' ' + (e.excerpt || '') + ' ' + (e.content || '')).toLowerCase().includes(query)).slice(0, limit);
      return { content: [{ type: 'text', text: JSON.stringify({ query, total: hits.length, hits }, null, 2) }] };
    }
    if (req.params?.name === 'get_page') {
      const uri = String(args.uri || '');
      const entry = entries.find((e) => (e.uri || e.url) === uri || e.url === uri || e.slug === uri);
      if (!entry) return { content: [{ type: 'text', text: JSON.stringify({ error: 'Not found', uri }) }], isError: true };
      const full = String(entry.content || '');
      const offset = Math.max(0, Math.min(full.length, Number(args.offset) || 0));
      const limit = Math.max(1, Math.min(50000, Number(args.limit) || 8000));
      const slice = full.slice(offset, offset + limit);
      const nextOffset = offset + slice.length < full.length ? offset + slice.length : null;
      const { content: _omit, ...meta } = entry;
      return { content: [{ type: 'text', text: JSON.stringify({ ...meta, content: slice, offset, limit: slice.length, totalChars: full.length, nextOffset }, null, 2) }] };
    }
    if (req.params?.name === 'site_info') {
      const site = siteInfo.site || {};
      const info = {
        title: site.title || 'PeaPress site',
        tagline: site.tagline || '',
        author: site.author || '',
        baseUrl: site.baseUrl || '',
        basePath: site.basePath || '',
        languages: site.languages || ['en'],
        theme: siteInfo.theme || 'default',
        pages: entries.length,
      };
      return { content: [{ type: 'text', text: JSON.stringify(info, null, 2) }] };
    }
    if (req.params?.name === 'list_collections') {
      const collections = {};
      for (const e of entries) {
        const name = e.type || e.collection || 'pages';
        if (!collections[name]) collections[name] = { count: 0, pages: [] };
        collections[name].count += 1;
        if (e.url) collections[name].pages.push(e.url);
      }
      return { content: [{ type: 'text', text: JSON.stringify({ collections }, null, 2) }] };
    }
    throw new Error(`Unknown tool: ${req.params?.name}`);
  });

  server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
    const uri = req.params?.uri || '';
    const entry = (contentIndex || []).find((e) => (e.uri || e.url) === uri || e.url === uri || `site://page/${String(e.url||'').replace(/^\/+|\/+$/g,'') || 'home'}` === uri);
    if (entry) {
      const text = [entry.title ? `# ${entry.title}` : '', entry.description || entry.excerpt || '', entry.content || ''].filter(Boolean).join('\n\n');
      return { contents: [{ uri: entry.uri || uri, mimeType: entry.mimeType || 'text/markdown', text }] };
    }
    return { contents: [] };
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Keep the process alive until stdin closes (stdio transport)
  await new Promise(() => {});
}

module.exports = { startMcpServer };
