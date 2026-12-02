#!/usr/bin/env python3
"""linkcheck.py DIR -- report internal links and #anchors that point nowhere."""
import re
import sys
from pathlib import Path

root = Path(sys.argv[1]).resolve()
pages = {p: p.read_text(encoding="utf-8") for p in root.rglob("*.html")}
ids = {p: set(re.findall(r'\sid="([^"]+)"', t)) for p, t in pages.items()}


def target(page, href):
    path, _, frag = href.partition("#")
    if not path:
        f = page
    elif path.startswith("/"):
        f = root / path.lstrip("/")
    else:
        f = page.parent / path
    if f.is_dir() or path.endswith("/"):
        f = f / "index.html"
    return f.resolve(), frag


bad = 0
for page, text in pages.items():
    for href in re.findall(r'(?:href|src)="([^"]+)"', text):
        if re.match(r"[a-z]+:", href) or href.startswith("//"):
            continue
        f, frag = target(page, href)
        if not f.exists():
            print(f"{page.relative_to(root)}: missing {href}")
            bad += 1
        elif frag and f.suffix == ".html" and frag not in ids.get(f, set()):
            print(f"{page.relative_to(root)}: no #{frag} in {href}")
            bad += 1
print(f"{len(pages)} pages, {bad} broken links")
sys.exit(1 if bad else 0)
