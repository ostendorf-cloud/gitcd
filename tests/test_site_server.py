# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import site_server  # noqa: E402

ORIGIN = "http://example.test"
VALUES = {"docs_url": "https://docs.example.test/docs", "imprint_url": ""}


def substitute(text: str, suffix: str = ".html", base: str = "/app", **values: str) -> str:
    return site_server.substitute(text, suffix, ORIGIN, base, {**VALUES, **values})


class Substitute(unittest.TestCase):
    def test_writes_origin_base_and_values(self) -> None:
        text = (
            '<a href="https://__ss_origin__.invalid/__ss_base__/x">'
            '</a><a href="https://__ss_docs_url__.invalid/y">'
        )
        self.assertEqual(
            substitute(text),
            '<a href="http://example.test/app/x"></a><a href="https://docs.example.test/docs/y">',
        )

    def test_the_base_is_empty_at_the_root_of_a_host(self) -> None:
        self.assertEqual(substitute("/__ss_base__/_nuxt/a.js", base=""), "/_nuxt/a.js")

    def test_folds_a_doubled_base_path(self) -> None:
        self.assertEqual(substitute("/__ss_base__/__ss_base__/x"), "/app/x")

    def test_writes_the_escaped_forms_of_a_payload(self) -> None:
        text = (
            '"https:\\u002F\\u002F__ss_origin__.invalid\\u002F__ss_base__" '
            '"https:\\/\\/__ss_origin__.invalid"'
        )
        self.assertEqual(
            substitute(text, ".json"),
            '"http:\\u002F\\u002Fexample.test\\u002Fapp" "http:\\/\\/example.test"',
        )

    def test_removes_an_element_whose_attribute_holds_an_empty_value(self) -> None:
        text = (
            '<ul><li><a href="https://__ss_imprint_url__.invalid">Imprint</a></li>'
            '<li><a href="https://__ss_docs_url__.invalid">Docs</a></li></ul>'
        )
        self.assertEqual(
            substitute(text),
            '<ul><li></li><li><a href="https://docs.example.test/docs">Docs</a></li></ul>',
        )

    def test_removes_nested_elements_of_the_same_kind_as_a_whole(self) -> None:
        text = (
            '<div><div data-ss-any="https://__ss_imprint_url__.invalid"><div>x</div></div>y</div>'
        )
        self.assertEqual(substitute(text), "<div>y</div>")

    def test_an_element_with_data_ss_any_stays_while_one_value_is_set(self) -> None:
        text = '<nav data-ss-any="https://__ss_imprint_url__.invalid https://__ss_docs_url__.invalid">n</nav>'
        self.assertIn("<nav", substitute(text))
        both_empty = substitute(text, docs_url="")
        self.assertEqual(both_empty, "")

    def test_removes_a_line_of_a_text_file_and_empties_the_value_elsewhere(self) -> None:
        text = "Allow: /\nSitemap: https://__ss_docs_url__.invalid/s.xml\nSitemap: https://__ss_imprint_url__.invalid\n"
        self.assertEqual(
            substitute(text, ".txt"), "Allow: /\nSitemap: https://docs.example.test/docs/s.xml\n"
        )
        self.assertEqual(substitute("a=https://__ss_imprint_url__.invalid;", ".js"), "a=;")

    def test_leaves_an_element_with_a_void_tag_alone(self) -> None:
        text = '<p>a<link href="https://__ss_imprint_url__.invalid">b</p>'
        self.assertEqual(substitute(text), "<p>ab</p>")

    def test_an_unclosed_element_is_an_error(self) -> None:
        with self.assertRaises(ValueError):
            substitute('<div><a href="https://__ss_imprint_url__.invalid">x')


class Derived(unittest.TestCase):
    MANIFEST = (
        "mode: site\nderived:\n"
        "  docs_sitemap: {of: docs_url, as: url, suffix: /sitemap.xml}\n"
        "csp:\n  x: 1\n"
    )

    def test_is_the_source_plus_suffix_on_the_same_origin(self) -> None:
        result = site_server.derived_variables(
            self.MANIFEST, {"docs_url": "http://example.test/docs"}, "http://example.test"
        )
        self.assertEqual(result, {"docs_sitemap": "http://example.test/docs/sitemap.xml"})

    def test_is_empty_on_another_origin_or_without_a_source(self) -> None:
        for source in ("https://docs.example.org", ""):
            result = site_server.derived_variables(
                self.MANIFEST, {"docs_url": source}, "http://example.test"
            )
            self.assertEqual(result, {"docs_sitemap": ""})


class Prepare(unittest.TestCase):
    def test_a_placeholder_that_stays_is_an_error(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            (Path(temp) / "a.html").write_text("<p>/__ss_base__ __ss_x__</p>", encoding="utf-8")
            with self.assertRaises(ValueError):
                site_server.prepare(Path(temp), "http://example.test", {}, "")

    def test_resolve_finds_only_files_of_the_site(self) -> None:
        site = {"/sub/index.html": ("text/html", b"x"), "/a.html": ("text/html", b"y")}
        self.assertEqual(site_server.resolve(site, "/sub"), "/sub/index.html")
        self.assertEqual(site_server.resolve(site, "/a"), "/a.html")
        self.assertIsNone(site_server.resolve(site, "/../secret.txt"))


class Serve(unittest.TestCase):
    def test_serves_below_the_base_path_and_answers_404_with_the_page(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "index.html").write_text("<p>/__ss_base__</p>", encoding="utf-8")
            (root / "404.html").write_text("<p>missing</p>", encoding="utf-8")
            site = site_server.load_site(root, "http://127.0.0.1/app", {}, "")
            server = ThreadingHTTPServer(("127.0.0.1", 0), site_server.handler(site, "/app"))
            threading.Thread(target=server.serve_forever, daemon=True).start()
            self.addCleanup(server.shutdown)
            url = f"http://127.0.0.1:{server.server_address[1]}"
            with urllib.request.urlopen(url + "/app/") as response:
                self.assertEqual(response.read(), b"<p>/app</p>")
            with self.assertRaises(urllib.error.HTTPError) as caught:
                urllib.request.urlopen(url + "/other")
            self.assertEqual(caught.exception.code, 404)
            self.assertEqual(caught.exception.read(), b"<p>missing</p>")


if __name__ == "__main__":
    unittest.main()
