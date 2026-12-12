/**
 * AI content generation module for PeaPress.
 * Uses OpenAI Chat Completions API to generate Markdown content,
 * which can then be written into content files automatically.
 */
const DEFAULT_MODEL = 'gpt-4o-mini';

async function getApiKey() {
  const apiKey = process.env.OPENAI_API_KEY || (await readConfigKey('ai.apiKey'));
  if (!apiKey) throw new Error('OpenAI API key not found. Set OPENAI_API_KEY or ai.apiKey in config.');
  return apiKey;
}

async function readConfigKey(path) {
  // simple dot-path read from loaded config is handled by caller; here read env fallback
  return process.env[path.replace(/\./g, '_').toUpperCase()] || process.env[path];
}

async function generateMarkdown({ prompt, title, collection = 'posts', tags = [], extraFrontmatter = {} }) {
  const apiKey = await getApiKey();
  const model = process.env.OPENAI_MODEL || DEFAULT_MODEL;

  const systemPrompt = [
    'You are a technical writer for a static site generator called PeaPress.',
    'Respond with Markdown content only. Include YAML frontmatter at the top.',
    'Frontmatter fields: title, date (YYYY-MM-DD), slug, collection, tags, draft (false), layout (post for blog content).',
    'Use "# " for the main heading.',
  ].join('\n');

  const userPrompt = [
    `Write a blog post titled "${title || 'Untitled'}" about: ${prompt}`,
    tags?.length ? `Tags: ${tags.join(', ')}` : '',
  ].filter(Boolean).join('\n');

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenAI API error ${res.status}: ${err}`);
  }
  const data = await res.json();
  let content = data.choices?.[0]?.message?.content || '';
  if (!content) throw new Error('Empty AI response');
  // The model is asked for frontmatter too; strip any it returns so the file
  // gets exactly one frontmatter block (ours) followed by the body once.
  content = content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();

  const extraLines = Object.entries(extraFrontmatter || {}).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
  const fm = [
    '---',
    `title: ${title || 'Generated Post'}`,
    `date: ${new Date().toISOString().split('T')[0]}`,
    `slug: /${(title || 'generated-post').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}/`,
    `collection: ${collection}`,
    ...(tags?.length ? [`tags: [${tags.map((t) => `"${t}"`).join(', ')}]`] : []),
    ...extraLines,
    'draft: false',
    'layout: post',
    '---',
  ].join('\n');

  return { content, frontmatter: fm };
}

module.exports = { generateMarkdown, DEFAULT_MODEL };
