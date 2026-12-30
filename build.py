#!/usr/bin/env python3
"""Bundle src/ into a single index.html (works offline, drop it on GitHub Pages).

Story, World, Core and UI are wrapped in ONE closure, so Core/World/Story are not
globals: a player cannot reach the live game state from the browser console.
The src files stay plain UMD modules so the Node tests can require() them.
"""
from pathlib import Path

root = Path(__file__).parent
src = root / "src"
ROOT_TOKEN = '(typeof window !== "undefined" ? window : globalThis)'

def read(name):
    return (src / name).read_text()

def module(name, export):
    code = read(name)
    assert ROOT_TOKEN in code, name + ": UMD root token not found"
    return code.replace(ROOT_TOKEN, "(__ns)") + "\nvar " + export + " = __ns." + export + ";\n"

app = ('(function () {\n"use strict";\nvar __ns = {};\n'
       + module("story.js", "Story") + module("integrity.js", "Integrity") + module("savestore.js", "SaveStore") + module("world.js", "World") + module("core.js", "Core")
       + read("ui.js") + "\n})();")
html = (src / "template.html").read_text()
for marker, text in [("/*ICONS*/", read("icons.svg")), ("/*CSS*/", read("style.css")), ("/*APP*/", app)]:
    assert marker in html, marker
    html = html.replace(marker, text)
(root / "index.html").write_text(html)
print("built index.html", len(html), "bytes")
