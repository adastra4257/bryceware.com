---
title: Colophon
description: How bryceware.com is made.
label: How this site is made
lede: Plain HTML and CSS, written in Markdown and built with two tools that have been around for decades.
kind: colophon
---

## Build

Each page is a Markdown file. [Pandoc](https://pandoc.org) turns it into HTML through one template, and GNU Make rebuilds only what changed. There is no framework, no bundler, and nothing to keep updated. A full build takes about a second. The footer of every page records the date and the git commit it was built from.

The pages work without JavaScript. Two small scripts add the figure at the top of the home page and a few keyboard shortcuts (`j` and `k` to scroll, `g` then a letter to jump to a page, `?` for the list).

## The figure

The home page header is computed, not drawn: an electron beam entering a gate-all-around nanosheet stack, solved in your browser by the same time-dependent Schrödinger code as the [Electron Interference Explorer](/interference/). Each dot is the electron's probability density at that point. The fringes are the incoming wave interfering with its own reflection, and the three bright rows are the channels. Once the beam settles, after about 150 femtoseconds, the solver stops. With reduced motion turned on, it shows only the settled picture.

## Type and color

Set in IBM Plex Sans and IBM Plex Mono, under the SIL Open Font License and served from this site. The colors are shared with [Leo](/leo/): warm paper, near-black ink, and one signal red.

```{=html}
<div class="swatches">
<div><i style="background:#f4e4df"></i><span>paper #f4e4df</span></div>
<div><i style="background:#0d0d0c"></i><span>ink #0d0d0c</span></div>
<div><i style="background:#ff1500"></i><span>signal #ff1500</span></div>
</div>
```

## Privacy

No analytics, no cookies, no third-party requests. Fonts and scripts are served from this domain.
