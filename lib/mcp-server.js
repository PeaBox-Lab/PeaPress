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
  ReadResourceRequestSchema,
  CallToolRequestSchema,
} = require('@modelcontextprotocol/sdk/types.js');

async function startMcpServer(contentIndex) {
  const server = new Server(
    { name: 'peapress-site', version: '1.0.0' },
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

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      { name: 'list_pages', description: 'List all pages of the site' },
      { name: 'search', description: 'Search site content', inputSchema: { type: 'object', properties: { query: { type: 'string' } } } },
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const args = req.params?.arguments || {};
    if (req.params?.name === 'list_pages') {
      const pages = (contentIndex || []).map((e) => ({ uri: e.uri || e.url, name: e.name || e.title || e.slug || 'page', description: e.description || e.excerpt || '' }));
      return { content: [{ type: 'text', text: JSON.stringify({ pages }, null, 2) }] };
    }
    if (req.params?.name === 'search') {
      const query = String(args.query || '').toLowerCase();
      const entries = contentIndex || [];
      const hits = entries.filter((e) => ((e.title || '') + ' ' + (e.excerpt || '') + ' ' + (e.content || '')).toLowerCase().includes(query));
      return { content: [{ type: 'text', text: JSON.stringify(hits, null, 2) }] };
    }
    throw new Error(`Unknown tool: ${req.params?.name}`);
  });

  server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
    const uri = req.params?.uri || '';
    const id = uri.replace(/^site:\/\/page\//, '');
    const entry = (contentIndex || []).find((e) => (e.uri || e.url) === uri);
    if (entry) {
      return { contents: [{ uri, mimeType: entry.mimeType || 'text/markdown', text: entry.description || entry.excerpt || entry.content || '' }] };
    }
    return { contents: [] };
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Keep the process alive until stdin closes (stdio transport)
  await new Promise(() => {});
}

module.exports = { startMcpServer };
