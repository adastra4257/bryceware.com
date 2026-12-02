#!/usr/bin/env python3
"""sitemap.py SITE DATE public/a/index.html ... -> sitemap.xml on stdout."""
import sys

site, date, pages = sys.argv[1], sys.argv[2], sys.argv[3:]
print('<?xml version="1.0" encoding="UTF-8"?>')
print('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
for p in pages:
    path = p.removeprefix("public").removesuffix("index.html")
    print(f"  <url><loc>{site}{path}</loc><lastmod>{date}</lastmod></url>")
print("</urlset>")
