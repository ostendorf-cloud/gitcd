# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import site_build  # noqa: E402


class ParseEnvironment(unittest.TestCase):
    def test_reads_pairs_and_skips_comments(self) -> None:
        text = "# comment\n\nA=1\nB=https://__ss_origin__.invalid/__ss_base__\n"
        self.assertEqual(
            site_build.parse_environment(text),
            {"A": "1", "B": "https://__ss_origin__.invalid/__ss_base__"},
        )

    def test_the_environment_files_hold_placeholders_only(self) -> None:
        for name in site_build.SITES:
            values = site_build.parse_environment(
                (ROOT / "build" / name / "build.env").read_text(encoding="utf-8")
            )
            # The landing site can live below a path, the documentation is at the root of its host.
            self.assertEqual("NUXT_APP_BASE_URL" in values, name == "landing", name)
            if name == "landing":
                self.assertEqual(values["NUXT_APP_BASE_URL"], "/__ss_base__/")
            self.assertTrue(all("__ss_" in value for value in values.values()), name)


class Verify(unittest.TestCase):
    def test_finds_missing_files_and_source_maps(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            public = Path(temp)
            (public / "index.html").write_text("x", encoding="utf-8")
            (public / "_nuxt").mkdir()
            (public / "_nuxt" / "a.js.map").write_text("{}", encoding="utf-8")
            self.assertIn("robots.txt", site_build.missing_files("landing", public))
            for page in ("imprint", "privacy"):
                for prefix in ("", "en-US/", "de-DE/"):
                    self.assertIn(
                        f"{prefix}{page}/index.html", site_build.missing_files("landing", public)
                    )
            self.assertNotIn("index.html", site_build.missing_files("landing", public))
            self.assertEqual(site_build.source_maps(public), ["_nuxt/a.js.map"])

    def test_the_documentation_needs_its_pages(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            public = Path(temp)
            (public / "index.html").write_text("x", encoding="utf-8")
            missing = site_build.missing_files("docs", public)
            self.assertIn("getting-started/install/index.html", missing)
            self.assertIn("__sitemap__/en-US.xml", missing)
            self.assertIn("de-DE/getting-started/install/index.html", missing)
            self.assertIn("__sitemap__/de-DE.xml", missing)
            self.assertNotIn("index.html", missing)

    def test_the_command_builds_one_app(self) -> None:
        self.assertEqual(
            site_build.build_command("landing")[:3], ["pnpm", "--filter", "@gitcd/landing"]
        )
        self.assertEqual(site_build.build_command("docs")[:3], ["pnpm", "--filter", "@gitcd/docs"])


if __name__ == "__main__":
    unittest.main()
