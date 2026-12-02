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

The home page header draws a laser stepping across an imaginary die in raster order, the way a two-photon absorption bench maps where a chip is sensitive. Sites that respond turn red and fade, leaving a faint offset, so a sensitivity map builds up as it scans. It is an illustration; no measured data is drawn. With reduced motion turned on, it shows a single still frame.

## Type and color

Set in IBM Plex Sans and IBM Plex Mono, under the SIL Open Font License and served from this site. The colors are shared with [Leo](/leo/): warm paper, near-black ink, and one signal red.

```{=html}
<div class="swatches">
<div><i style="background:#fffef7"></i><span>paper #fffef7</span></div>
<div><i style="background:#0d0d0c"></i><span>ink #0d0d0c</span></div>
<div><i style="background:#ff1500"></i><span>signal #ff1500</span></div>
<div><i style="background:#c1cbd9"></i><span>steel #c1cbd9</span></div>
<div><i style="background:#e1cbc8"></i><span>rose #e1cbc8</span></div>
<div><i style="background:#bbc6a9"></i><span>sage #bbc6a9</span></div>
</div>
```

## Privacy

No analytics, no cookies, no third-party requests. Fonts and scripts are served from this domain.
