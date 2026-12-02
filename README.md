# bryceware.com

Personal site of C. Bryce Ware. Markdown in, static HTML out.

    make          # build into public/
    make serve    # build and serve on http://localhost:8000
    make check    # find broken internal links
    make clean

Needs pandoc 3, make and python3 (`brew install pandoc` or `apt install pandoc`).

## Layout

    content/          one Markdown file per page (YAML front matter sets title, label, lede, nav)
      index.md        home
      research.md     projects.md  cv.md  colophon.md  404.md
      leo/            /leo and /leo/privacy (App Store Connect links here: keep these paths)
    templates/page.html   the one pandoc template
    static/           css, js, fonts, favicon, CNAME, robots.txt, copied as is
    tools/            sitemap and link checker

Pandoc fenced divs (`::: card`) and spans (`[text]{.label}`) carry the layout
classes; see static/css/site.css for what each class does.

## Publishing

`public/` is the whole site. It can be served by GitHub Pages (CNAME is set for
www.bryceware.com), any static host, or rsync to a box running nginx.
