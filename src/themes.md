---
title: Theme Showcase
slug: /themes/
description: All seven bundled PeaPress themes, applied to this very site — pick one with a single command.
---

Every screenshot below is this same site built with a different bundled
theme. Switch anytime:

```bash
peapress theme install aurora --use
peapress build
```

## Starter (`default`)

The built-in design system: hero, cards, light/dark aware.

![Starter theme preview — the default PeaPress homepage](/theme-previews/default.jpg)

## Clean (`clean`)

Minimal monochrome with tight spacing and no gradients. Best for minimal
pages and documentation-lite sites.

![Clean theme preview — monochrome homepage](/theme-previews/clean.jpg)

## Aurora (`aurora`)

Colorful gradients and a soft glassy header. Best for product and
landing pages that want energy.

![Aurora theme preview — pastel gradient homepage](/theme-previews/aurora.jpg)

## Midnight (`midnight`)

Dark-first with deep navy surfaces and electric-blue accents. Best for
developer blogs and dashboards.

![Midnight theme preview — dark homepage](/theme-previews/midnight.jpg)

## Editorial (`editorial`)

Magazine-style serif headlines and warm accents. Best for magazines
and long-form writing.

![Editorial theme preview — serif homepage](/theme-previews/editorial.jpg)

## Docs (`docs`)

Documentation layout with a sticky sidebar and compact typography —
the same theme powering the PeaPress documentation site (`docs/`).

![Docs theme preview — sidebar documentation layout](/theme-previews/docs.jpg)

## Portfolio (`portfolio`)

Bold gradient hero and project-card grid. Best for personal sites and
showcases.

![Portfolio theme preview — bold gradient homepage](/theme-previews/portfolio.jpg)

## Sunset (`sunset`)

Warm amber gradients and rounded corners — friendly landing pages
and consumer brands.

![Sunset theme preview — warm amber homepage](/theme-previews/sunset.jpg)

## Ocean (`ocean`)

Clean coastal blues with crisp edges — corporate sites, SaaS and
documentation.

![Ocean theme preview — coastal blue homepage](/theme-previews/ocean.jpg)

## Forest (`forest`)

Earthy greens with serif headlines — wellness, eco brands and
thoughtful blogs.

![Forest theme preview — green serif homepage](/theme-previews/forest.jpg)

## Paper (`paper`)

Warm paper tones, ink text and serif headlines — reading-first blogs
and essays.

![Paper theme preview — warm paper homepage](/theme-previews/paper.jpg)

## Graphite (`graphite`)

Neutral dark slate with silver accents — understated corporate and
developer brands.

![Graphite theme preview — slate corporate homepage](/theme-previews/graphite.jpg)

## Make your own

```bash
peapress theme new sunset   # scaffold under themes/sunset/templates/
peapress theme use sunset
```

Themes override starter templates and design tokens — most themes are a
single `theme.css` file. Install your own from npm or git:
`peapress theme install npm:my-theme --use`. See `THEMES.md` for the full
catalog and customization guide.
