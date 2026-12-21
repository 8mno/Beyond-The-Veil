#!/usr/bin/env python3
"""Bundle src/ into a single index.html (works offline, drop it on GitHub Pages)."""
from pathlib import Path

root = Path(__file__).parent
src = root / "src"
html = (src / "template.html").read_text()
for marker, name in [("/*ICONS*/", "icons.svg"), ("/*CSS*/", "style.css"), ("/*STORY*/", "story.js"), ("/*WORLD*/", "world.js"), ("/*CORE*/", "core.js"), ("/*UI*/", "ui.js")]:
    html = html.replace(marker, (src / name).read_text())
(root / "index.html").write_text(html)
print("built index.html", len(html), "bytes")
