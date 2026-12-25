# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
"""Every page of the documentation exists in English and in German.

The documentation site writes the English text to the German address of a page that has no German
file, so neither its build nor its report notices the gap. The comparison is by file name.
"""

import unittest
from pathlib import Path

DOCS = Path(__file__).resolve().parent.parent / "docs"
# Not pages of the English documentation: the concept papers and the German pages themselves.
OTHER_FOLDERS = ("concepts", "de")


def pages(root: Path) -> set[str]:
    """The pages and folder files below a root, as paths relative to it."""
    found = [*root.rglob("*.md"), *root.rglob(".navigation.yml")]
    return {path.relative_to(root).as_posix() for path in found}


class DocsLanguages(unittest.TestCase):
    def test_both_languages_have_the_same_pages(self) -> None:
        english = {path for path in pages(DOCS) if path.split("/")[0] not in OTHER_FOLDERS}
        german = pages(DOCS / "de")
        self.assertNotEqual(english, set())
        self.assertEqual(sorted(english - german), [], "missing in docs/de")
        self.assertEqual(sorted(german - english), [], "in docs/de without an English page")


if __name__ == "__main__":
    unittest.main()
