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

import os
import shutil
import subprocess
import sys
from collections.abc import Mapping, Sequence
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITES = ("landing", "docs")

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
        "getting-started/install/index.html",
        "guides/examples/index.html",
        "guides/comparison/index.html",
        "guides/contributing/index.html",
        "reference/commands/index.html",
        "reference/configuration/index.html",
        "404.html",
        "sitemap.xml",
        "robots.txt",
        "llms.txt",
        "__sitemap__/en-US.xml",
        "de-DE/index.html",
        "de-DE/getting-started/install/index.html",
        "de-DE/guides/examples/index.html",
        "de-DE/guides/comparison/index.html",
        "de-DE/guides/contributing/index.html",
        "de-DE/reference/commands/index.html",
        "de-DE/reference/configuration/index.html",
        "__sitemap__/de-DE.xml",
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
