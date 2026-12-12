#!/usr/bin/env python3
"""
Tiny static-site assembler (no dependencies).

  python3 build.py            # builds every src/pages/*.html  ->  ./<name>.html
  python3 build.py --watch    # rebuild on change (poll)

Syntax inside src/ files
  <!--#include sections/home-hero.html-->     inline another file (path relative to src/)
  <!--#var title=About | Prolific-->          page-level variable (page files only)
  {{title}}                                   substitute a variable (after includes resolve)
  {{root}}                                    '' for root pages (reserved for future sub-folders)

Why: lets many people/agents own separate section files with zero merge conflicts,
while the OUTPUT stays plain static HTML that GitHub Pages can serve as-is.
"""
import os, re, sys, time
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "src"
INC = re.compile(r"<!--#include\s+([^\s>]+)\s*-->")
VAR = re.compile(r"<!--#var\s+(\w+)\s*=\s*(.*?)\s*-->")
SUB = re.compile(r"\{\{(\w+)\}\}")


def resolve(text: str, stack=()):
    def repl(m):
        rel = m.group(1)
        p = SRC / rel
        if not p.exists():
            print(f"  ! missing include: {rel}")
            return f"<!-- MISSING INCLUDE {rel} -->"
        if rel in stack:
            raise RuntimeError(f"include cycle: {' > '.join(stack + (rel,))}")
        return resolve(p.read_text(encoding="utf-8"), stack + (rel,))
    return INC.sub(repl, text)


def build_page(page: Path):
    raw = page.read_text(encoding="utf-8")
    vars_ = {"root": "", "page": page.stem, "site_url": os.environ.get("SITE_URL", "")}
    for k, v in VAR.findall(raw):
        vars_[k] = v
    raw = VAR.sub("", raw)
    out = resolve(raw)
    # variables can also appear inside included partials, so substitute after resolving
    def sub(m):
        k = m.group(1)
        if k not in vars_:
            print(f"  ! undefined var {{{{{k}}}}} in {page.name}")
            return ""
        return vars_[k]
    out = SUB.sub(sub, out)
    (ROOT / f"{page.stem}.html").write_text(out.lstrip("\n"), encoding="utf-8")
    print(f"  built {page.stem}.html  ({len(out)//1024} KB)")


def build_all():
    pages = sorted((SRC / "pages").glob("*.html"))
    if not pages:
        print("no pages in src/pages/")
    for p in pages:
        build_page(p)


if __name__ == "__main__":
    build_all()
    if "--watch" in sys.argv:
        def snap():
            return {str(f): f.stat().st_mtime for f in SRC.rglob("*") if f.is_file()}
        last = snap()
        print("watching src/ ...")
        while True:
            time.sleep(0.7)
            cur = snap()
            if cur != last:
                last = cur
                print("change detected")
                build_all()
