const { test } = require('node:test');
const assert = require('node:assert/strict');
const { generateMarkdown } = require('../lib/ai');

test('returns frontmatter and body separately (no duplicated content)', async (t) => {
  const prevKey = process.env.OPENAI_API_KEY;
  const prevFetch = global.fetch;
  process.env.OPENAI_API_KEY = 'test-key';
  t.after(() => {
    if (prevKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = prevKey;
    global.fetch = prevFetch;
  });
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      choices: [{ message: { content: '---\ntitle: Model Title\n---\n\n# Model Heading\n\nBody text here.' } }],
    }),
  });

  const { content, frontmatter } = await generateMarkdown({ prompt: 'anything', title: 'My Title', collection: 'posts', tags: ['demo'] });
  assert.match(frontmatter, /^---\ntitle: My Title\n/);
  assert.match(frontmatter, /layout: post\n---$/);
  assert.ok(!frontmatter.includes('Body text here.'), 'frontmatter must not embed the body');
  assert.equal(content, '# Model Heading\n\nBody text here.');
});

test('throws a helpful error without an API key', async (t) => {
  const prevKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.AI_APIKEY;
  t.after(() => { if (prevKey !== undefined) process.env.OPENAI_API_KEY = prevKey; });
  await assert.rejects(() => generateMarkdown({ prompt: 'x', title: 't' }), /OpenAI API key not found/);
});
