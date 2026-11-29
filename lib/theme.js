const fs = require('fs');
const path = require('path');

function scaffoldTheme(siteDir, name) {
  const safe = String(name).toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-|-$/g, '');
  if (!safe) throw new Error('Invalid theme name');
  const dir = path.join(siteDir, 'themes', safe, 'templates');
  fs.mkdirSync(dir, { recursive: true });

  const base = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{ page.title or site.title }}</title>
  {% if page.description %}<meta name="description" content="{{ page.description }}">{% endif %}
  <link rel="canonical" href="{{ site.baseUrl }}{{ page.url }}">
</head>
<body>
  <header><a href="/">{{ site.title }}</a></header>
  <main class="{{ safe }}-theme">{% block content %}{% endblock %}</main>
  <footer><p>&copy; {{ site.author }} — {{ safe }} theme</p></footer>
</body>
</html>
`;
  const page = `{% extends "base.njk" %}
{% block content %}
<article>
  <h1>{{ page.title or site.title }}</h1>
  <div class="content">{{ content | safe }}</div>
</article>
{% endblock %}
`;
  const post = `{% extends "base.njk" %}
{% block content %}
<article>
  <h1>{{ page.title }}</h1>
  {% if page.date %}<time>{{ page.date }}</time>{% endif %}
  <div class="content">{{ content | safe }}</div>
</article>
{% endblock %}
`;

  fs.writeFileSync(path.join(dir, 'base.njk'), base);
  fs.writeFileSync(path.join(dir, 'default.njk'), page);
  fs.writeFileSync(path.join(dir, 'post.njk'), post);
  fs.writeFileSync(path.join(dir, 'list.njk'), page);
  return path.join(siteDir, 'themes', safe);
}

module.exports = { scaffoldTheme };