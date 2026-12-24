# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
"""The documentation site has every icon its pages name.

The browser of the site loads no icon at run time, so one that is not in the client bundle stays
empty. The bundle does not find the names in the docs folder by itself: each is named in
app.config.ts or listed in nuxt.config.ts.
"""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ICON = re.compile(r"\blucide:[a-z0-9-]+")


def icons(path: Path) -> set[str]:
    return set(ICON.findall(path.read_text(encoding="utf-8")))


class DocsIcons(unittest.TestCase):
    def test_every_icon_of_the_documentation_is_in_the_bundle(self) -> None:
        docs = ROOT / "docs"
        # The front matter of a page and the .navigation.yml of a folder name the icons.
        named: set[str] = set()
        for path in [*docs.rglob("*.md"), *docs.rglob(".navigation.yml")]:
            if "concepts" not in path.relative_to(docs).parts:
                named |= icons(path)
        app = ROOT / "apps" / "docs"
        bundled = icons(app / "nuxt.config.ts") | icons(app / "app" / "app.config.ts")
        self.assertEqual(named - bundled, set())


if __name__ == "__main__":
    unittest.main()
