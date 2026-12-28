# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
"""Builds a site with the placeholders of its image: the landing site and the documentation.

The environment of a build is in `build/<site>/build.env`. The image build of a site reads the same
file, so a check never tests a build that differs from an image: there is one place for the
placeholders.

Usage:
    python scripts/site_build.py build landing|docs
    python scripts/site_build.py verify landing|docs
"""

from __future__ import annotations

import base64
import gzip
import json
import os
import re
import shutil
import subprocess
import sys
from collections.abc import Mapping, Sequence
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITES = ("landing", "docs")

INTRO = "/getting-started/what-is-gitcd"
INSTALL = "/getting-started/install"
SECTIONS = {
    "/getting-started": INTRO,
    "/guides": "/guides/examples",
    "/reference": "/reference/commands",
}
DOC_PAGES = (
    INTRO,
    INSTALL,
    "/guides/examples",
    "/guides/comparison",
    "/guides/contributing",
    "/guides/releases",
    "/reference/commands",
    "/reference/configuration",
)
DOC_REDIRECTS = {
    "/": INTRO,
    "/de-DE/": "/de-DE" + INTRO,
    "/en-US/": INTRO,
    **{
        prefix + section: target if prefix != "/de-DE" else prefix + target
        for prefix in ("", "/de-DE", "/en-US")
        for section, target in SECTIONS.items()
    },
    **{"/en-US" + page: page for page in DOC_PAGES},
}


def redirect_errors(path: str, html: str, target: str) -> list[str]:
    problems = []
    refresh = re.findall(r'<meta http-equiv="refresh" content="0;\s*url=([^"]*)"', html, re.I)
    if refresh != [target]:
        problems.append(f"{path}: expected refresh to {target}")
    if re.findall(r'<a\b[^>]* href="([^"]*)"', html) != [target]:
        problems.append(f"{path}: expected fallback link to {target}")
    return problems


def docs_errors(public: Path) -> list[str]:
    problems = []
    for path, target in DOC_REDIRECTS.items():
        page = public / path.strip("/") / "index.html"
        destination = public / target.strip("/") / "index.html"
        if not page.is_file():
            problems.append(f"{path}: missing redirect")
        else:
            problems.extend(redirect_errors(path, page.read_text(encoding="utf-8"), target))
        if not destination.is_file() or "<h1" not in destination.read_text(encoding="utf-8"):
            problems.append(f"{path}: missing content at {target}")
    return problems


def docs_indexes(public: Path) -> list[str]:
    origin = parse_environment((ROOT / "build/docs/build.env").read_text(encoding="utf-8"))[
        "DOCS_SITE_URL"
    ]
    problems = []
    expected = set()
    for locale, prefix in (("en-US", ""), ("de-DE", "/de-DE")):
        # Duxt searches Nuxt Content locally. Each locale has its own compressed
        # SQL dump with unprefixed page locations. Inspect it without executing SQL.
        collection = "docs" if not prefix else "docs_de_DE"
        dump = public / "__nuxt_content" / collection / "sql_dump.txt"
        rows = json.loads(gzip.decompress(base64.b64decode(dump.read_bytes())))
        if set(re.findall(r'"loc":"([^"]+)"', "".join(rows))) != set(DOC_PAGES):
            problems.append(f"{locale}: unexpected search pages")
        sitemap = (public / "__sitemap__" / f"{locale}.xml").read_text(encoding="utf-8")
        urls = {origin + prefix + page for page in DOC_PAGES}
        expected.update(urls)
        if set(re.findall(r"<loc>(.*?)</loc>", sitemap)) != urls:
            problems.append(f"{locale}: unexpected sitemap pages")
        for page in DOC_PAGES:
            path = prefix + page
            body = (public / path.lstrip("/") / "index.html").read_text(encoding="utf-8")
            record = next(
                (
                    entry
                    for entry in sitemap.split("</url>")
                    if f"<loc>{origin}{path}</loc>" in entry
                ),
                "",
            )
            tags = re.findall(r"<link\b[^>]*>", body)
            if not any(
                'rel="canonical"' in tag and f'href="{origin}{path}"' in tag for tag in tags
            ):
                problems.append(f"{path}: incorrect canonical")
            for lang, base in (("en-US", ""), ("de-DE", "/de-DE"), ("x-default", "")):
                for source, links in (
                    ("page", tags),
                    ("sitemap", re.findall(r"<xhtml:link[^>]*>", record)),
                ):
                    if not any(
                        'rel="alternate"' in tag
                        and f'hreflang="{lang}"' in tag
                        and f'href="{origin}{base}{page}"' in tag
                        for tag in links
                    ):
                        problems.append(f"{path}: incorrect {source} alternate for {lang}")
    links = re.findall(
        r"^- \[.*?\]\(([^)]+)\)", (public / "llms.txt").read_text(encoding="utf-8"), re.M
    )
    if {url.removesuffix(".md") for url in links} != expected:
        problems.append("unexpected pages in llms.txt")
    full = (public / "llms-full.txt").read_text(encoding="utf-8")
    if set(re.findall(r"^Source: (\S+)", full, re.M)) != expected:
        problems.append("unexpected pages in llms-full.txt")
    return problems


# What a built site must hold, below `.output/public`.
EXPECTED = {
    "landing": (
        "imprint/index.html",
        "privacy/index.html",
        "de-DE/imprint/index.html",
        "en-US/imprint/index.html",
        "de-DE/privacy/index.html",
        "en-US/privacy/index.html",
        "index.html",
        "robots.txt",
        "sitemap.xml",
        "404.html",
        "en-US/index.html",
        "de-DE/index.html",
        "og/og-en-US.png",
        "og/og-de-DE.png",
    ),
    "docs": (
        "index.html",
        "de-DE/index.html",
        "404.html",
        "sitemap.xml",
        "robots.txt",
        "__nuxt_content/docs/sql_dump.txt",
        "__nuxt_content/docs_de_DE/sql_dump.txt",
        "llms.txt",
        "llms-full.txt",
        "__sitemap__/en-US.xml",
        "__sitemap__/de-DE.xml",
        *(
            f"{prefix}{page.lstrip('/')}/index.html"
            for prefix in ("", "de-DE/")
            for page in DOC_PAGES
        ),
    ),
}


def parse_environment(text: str) -> dict[str, str]:
    """The `KEY=value` lines of an environment file. Blank lines and comments are skipped."""
    values: dict[str, str] = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        key, separator, value = line.partition("=")
        if separator and key:
            values[key.strip()] = value.strip()
    return values


def build_command(name: str) -> list[str]:
    return ["pnpm", "--filter", f"@gitcd/{name}", "exec", "nuxt", "generate"]


def missing_files(name: str, public: Path) -> list[str]:
    """Files that the build of a site must have written and did not."""
    return [relative for relative in EXPECTED[name] if not (public / relative).is_file()]


def source_maps(public: Path) -> list[str]:
    """Source maps in a build. An image never ships them."""
    return sorted(path.relative_to(public).as_posix() for path in public.rglob("*.map"))


def build(name: str, env: Mapping[str, str] | None = None) -> int:
    values = parse_environment((ROOT / "build" / name / "build.env").read_text(encoding="utf-8"))
    output = ROOT / "apps" / name / ".output"
    shutil.rmtree(output, ignore_errors=True)
    merged = {**os.environ, **(env or {}), **values}
    result = subprocess.run(build_command(name), check=False, env=merged, cwd=ROOT)  # noqa: S603
    return result.returncode


def verify(name: str) -> int:
    public = ROOT / "apps" / name / ".output" / "public"
    problems = [f"{name}: {relative} is missing" for relative in missing_files(name, public)]
    problems += [f"{name}: {relative} is a source map" for relative in source_maps(public)]
    if name == "docs":
        if not problems:
            problems.extend(docs_indexes(public))
        problems.extend(docs_errors(public))
    for problem in problems:
        print(f"site build: {problem}", file=sys.stderr)
    return 1 if problems else 0


def main(argv: Sequence[str]) -> int:
    if len(argv) != 3 or argv[1] not in ("build", "verify") or argv[2] not in SITES:
        print("usage: site_build.py build|verify landing|docs", file=sys.stderr)
        return 2
    return build(argv[2]) if argv[1] == "build" else verify(argv[2])


if __name__ == "__main__":
    sys.exit(main(sys.argv))
