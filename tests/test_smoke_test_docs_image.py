# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import smoke_test_docs_image as smoke  # noqa: E402
from smoke_test_docs_image import Response  # noqa: E402

URL = smoke.PUBLIC_URL
POLICY = "script-src 'self' 'wasm-unsafe-eval'; style-src-attr 'unsafe-inline'"


def good_site() -> dict[str, Response]:
    """What a correct image answers. Every other path is a 404."""
    page = Response(200, "<h1>x</h1>", {"content-security-policy": POLICY})
    site = {path: page for path in smoke.PAGES}
    site["/getting-started/install/"] = Response(
        200, f'<link rel="canonical" href="{URL}/getting-started/install"><h1>x</h1>'
    )
    site["/robots.txt"] = Response(200, f"Sitemap: {URL}/sitemap_index.xml\n")
    site["/sitemap_index.xml"] = Response(200, f"<loc>{URL}/__sitemap__/en-GB.xml</loc>")
    site["/__sitemap__/en-GB.xml"] = Response(200, f"<loc>{URL}/getting-started/install</loc>")
    site["/llms.txt"] = Response(200)
    site["/favicon.svg"] = Response(200)
    return site


def fetch_from(site: dict[str, Response]) -> smoke.Fetch:
    return lambda path: site.get(path, Response(404))


class Assertions(unittest.TestCase):
    def test_a_correct_image_passes(self) -> None:
        self.assertEqual(smoke.check(fetch_from(good_site())), [])

    def test_each_assertion_fails_on_its_defect(self) -> None:
        def page(body: str, status: int = 200) -> Response:
            return Response(status, body, {"content-security-policy": POLICY})

        def policy(value: str) -> Response:
            return Response(200, "<h1>x</h1>", {"content-security-policy": value})

        cases = (
            ("page status", "/guides/examples/", page("<h1>", 500), "want status 200"),
            ("empty shell", "/reference/commands/", page(""), "holds no <h1"),
            ("placeholder", "/", page("<h1>__ss_origin__"), "holds a placeholder"),
            ("landing page", "/", page("<h1></h1><iframe></iframe>"), "holds an <iframe"),
            (
                "relative canonical",
                "/getting-started/install/",
                page('<h1><link rel="canonical" href="/getting-started/install">'),
                "no canonical link",
            ),
            ("no wasm", "/", policy("script-src 'self'"), "lacks wasm-unsafe-eval"),
            (
                "inline script",
                "/",
                policy("script-src 'wasm-unsafe-eval' 'unsafe-inline'"),
                "allows unsafe-inline in script-src",
            ),
            ("robots", "/robots.txt", Response(200, "User-agent: *"), "/robots.txt: missing"),
            (
                "foreign sitemap",
                "/sitemap_index.xml",
                Response(
                    200,
                    f"<loc>{URL}/__sitemap__/en-GB.xml</loc><loc>{URL}/__sitemap__/de-DE.xml</loc>",
                ),
                "want the en-GB sitemap only",
            ),
            ("sitemap page", "/__sitemap__/en-GB.xml", Response(200), "en-GB.xml: missing"),
            ("llms", "/llms.txt", Response(404), "/llms.txt: want status 200"),
            ("favicon", "/favicon.svg", Response(404), "/favicon.svg: want status 200"),
            ("unknown path", "/nope", Response(200), "/nope: want status 404"),
            ("previews", "/devtools/i18n.html", Response(200), "i18n.html: want status 404"),
        )
        for name, path, response, want in cases:
            with self.subTest(name):
                site = good_site() | {path: response}
                problems = smoke.check(fetch_from(site))
                self.assertTrue(any(want in problem for problem in problems), problems)


class Command(unittest.TestCase):
    def test_the_container_is_hardened(self) -> None:
        command = smoke.run_command("image:tag", "name")
        self.assertEqual(command[:3], ["docker", "run", "--detach"])
        self.assertEqual(command[-1], "image:tag")
        self.assertIn("--read-only", command)
        for flag, value in (
            ("--user", "65532:65532"),
            ("--cap-drop", "ALL"),
            ("--security-opt", "no-new-privileges"),
            ("--publish", "127.0.0.1::3000"),
            ("--env", f"STATIC_SERVER_PUBLIC_URL={URL}"),
        ):
            self.assertEqual(command[command.index(flag) + 1], value, flag)


if __name__ == "__main__":
    unittest.main()
