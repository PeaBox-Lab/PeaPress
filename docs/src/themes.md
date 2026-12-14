---
title: Themes
slug: /themes/
description: PeaPress documentation
---

# PeaPress Themes

PeaPress ships with a modern **Starter** theme as the default, plus installable themes you can add after installation — no copying files by hand.

## Quick start

```bash
npm run theme              # or: node peapress.js theme list
node peapress.js theme install editorial --use
node peapress.js build
```

Then preview with `start.bat` (Windows) or `./start.sh` (Linux/macOS).

## Built-in catalog

| Theme | Name | Look |
|---|---|---|
| Starter | `default` | Responsive hero, card grids, dark mode, design tokens — used when no theme is set |
| Clean | `clean` | Minimal monochrome, compact radius, no gradients |
| Aurora | `aurora` | Soft aurora gradients, glassy cards, vivid accents |
| Midnight | `midnight` | Dark-first navy with electric-blue accents |
| Editorial | `editorial` | Magazine typography, serif headlines, warm orange |
| Docs | `docs` | Sticky sidebar documentation layout, blue accents |
| Portfolio | `portfolio` | Bold gradient hero and project-style cards |
| Sunset | `sunset` | Warm amber gradients, rounded corners, friendly consumer feel |
| Ocean | `ocean` | Clean coastal blues, crisp edges — corporate/SaaS |
| Forest | `forest` | Earthy greens, serif headlines — wellness and eco brands |
| Paper | `paper` | Warm paper tones, ink text, serif — reading-first blogs |
| Graphite | `graphite` | Neutral dark slate, silver accents — understated corporate |

## Commands

```bash
node peapress.js theme list                    # show catalog + status
node peapress.js theme install <name>          # copy a bundled theme into ./themes/<name>
node peapress.js theme install <name> --use    # install and activate in one step
node peapress.js theme use <name>              # switch active theme in config.yaml
node peapress.js theme new <name>              # scaffold a custom theme
```

All theme commands accept an optional `siteDir` as the last argument, e.g.
`node peapress.js theme install docs --use ./my-site`.

`--force` overwrites an existing installed theme during `theme install`.

## How themes work

- The active theme is set by `theme: <name>` in `config.yaml` (or `config.yml`, `peapress.config.json`, `site.yaml`).
- Every theme inherits the Starter templates; you only override what you want to change.
- `theme.css` in the active theme is copied to `dist/theme.css`.
- The shared design system is copied to `dist/theme-base.css`, so a theme can do:

```css
@import url('/theme-base.css');
:root {
  --accent: #d4562f;
  --heading-font: Georgia, serif;
  --radius: 6px;
}
```

Tokens include `--bg`, `--surface`, `--text`, `--muted`, `--border`, `--accent`, `--accent-strong`, `--accent-soft`, `--hero-from`, `--hero-to`, `--shadow`, `--radius`, `--max-width`, `--font` and `--heading-font`.

For a custom layout, add a template such as `themes/<name>/templates/default.njk` that `{% extends "base.njk" %}`; anything you don't override falls back to the Starter.

## Create your own

```bash
node peapress.js theme new ember
node peapress.js theme use ember
```

Edit `themes/ember/templates/theme.css` and add any `.njk` overrides. The generated `theme.json` controls the label shown in `theme list`.
