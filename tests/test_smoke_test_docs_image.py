# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
import base64
import hashlib
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import smoke_test_docs_image as smoke  # noqa: E402
from smoke_test_docs_image import Response  # noqa: E402

URL = smoke.PUBLIC_URL
STYLE = ".shiki span { color: red }"
STYLE_HASH = f"'sha256-{base64.b64encode(hashlib.sha256(STYLE.encode()).digest()).decode()}'"
POLICY = (
    "script-src 'self' 'wasm-unsafe-eval'; "
    f"style-src 'self' {STYLE_HASH}; style-src-attr 'unsafe-inline'"
)


def good_site() -> dict[str, Response]:
    """What a correct image answers. Every other path is a 404."""
    page = Response(200, "<h1>x</h1>", {"content-security-policy": POLICY})
    site = {path: page for path in smoke.PAGES}
    site["/getting-started/install/"] = Response(
        200,
        f'<link rel="canonical" href="{URL}/getting-started/install"><h1>x</h1>'
        f"<style>{STYLE}</style>",
    )
    site["/robots.txt"] = Response(200, f"Sitemap: {URL}/sitemap_index.xml\n")
    site["/sitemap_index.xml"] = Response(
        200, f"<loc>{URL}/__sitemap__/en-US.xml</loc><loc>{URL}/__sitemap__/de-DE.xml</loc>"
    )
    site["/__sitemap__/en-US.xml"] = Response(200, f"<loc>{URL}/getting-started/install</loc>")
    german = f"<loc>{URL}/de-DE/getting-started/install</loc>"
    site["/__sitemap__/de-DE.xml"] = Response(200, german)
    site["/llms.txt"] = Response(200)
    site["/favicon.svg"] = Response(200)
    for path in smoke.FOOTER_PAGES:
        german = path.startswith("/de-DE/")
        label = "Doku" if german else "Docs"
        section = "Erste Schritte" if german else "Getting started"
        intro = ("/de-DE" if german else "") + smoke.INTRO
        site[path] = Response(
            200,
            site[path].body + f'<header><img src="/wordmark.svg"><a aria-label="GitHub"></a>'
            f'<a href="{intro}">{label}</a></header><nav data-duxt-sidebar></nav>'
            f'<nav data-slot="breadcrumb">{section}</nav><footer><span>dev</span></footer>',
            site[path].headers,
        )
    for path in ("/", "/de-DE/", "/en-US/", "/en-US/getting-started/install/"):
        target = smoke.DOC_REDIRECTS[path if path in smoke.DOC_REDIRECTS else path.rstrip("/")]
        site[path] = Response(
            200, f'<meta http-equiv="refresh" content="0; url={target}"><a href="{target}">Go</a>'
        )
        language = "de-DE" if target.startswith("/de-DE/") else "en-US"
        heading = "Was ist GitCD?" if language == "de-DE" else "What is GitCD?"
        if target == smoke.INSTALL:
            heading = "Install"
        page = site[target + "/"]
        body = page.body.replace("<h1>x</h1>", f"<h1>{heading}</h1>")
        site[target + "/"] = Response(200, f'<html lang="{language}">{body}</html>', page.headers)
    # The image serves a folder under its path with a slash and redirects the path without it.
    for path in [path for path in site if path.endswith("/") and path != "/"]:
        site[path.rstrip("/")] = Response(301, headers={"location": path})
    return site


def site_with_legal_links() -> dict[str, Response]:
    """What a correct image answers when both legal addresses are set."""
    links = f'<a href="{smoke.IMPRINT_URL}"></a><a href="{smoke.PRIVACY_URL}"></a>'
    return {path: Response(200, links) for path in smoke.FOOTER_PAGES}


def fetch_from(site: dict[str, Response]) -> smoke.Fetch:
    return lambda path: site.get(path, Response(404))


class Assertions(unittest.TestCase):
    def test_a_correct_image_passes(self) -> None:
        self.assertEqual(smoke.check(fetch_from(good_site())), [])

    def test_release_links(self) -> None:
        site = good_site()
        self.assertTrue(smoke.check_navigation(fetch_from(site), "1.2.3"))
        for path in smoke.FOOTER_PAGES:
            link = (
                '<a href="https://github.com/ostendorf-cloud/gitcd/releases/tag/v1.2.3">v1.2.3</a>'
            )
            site[path] = Response(200, site[path].body.replace("<span>dev</span>", link))
        self.assertEqual(smoke.check_navigation(fetch_from(site), "1.2.3"), [])

    def test_each_assertion_fails_on_its_defect(self) -> None:
        def page(body: str, status: int = 200) -> Response:
            return Response(status, body, {"content-security-policy": POLICY})

        def policy(value: str) -> Response:
            return Response(200, "<h1>x</h1>", {"content-security-policy": value})

        cases = (
            (
                "wrong redirect",
                "/en-US/",
                page('<meta http-equiv="refresh" content="0; url=/">'),
                "expected refresh",
            ),
            ("missing link", "/de-DE/", page(""), "expected fallback"),
            ("absent target", smoke.INSTALL + "/", Response(404), "expected en-US"),
            (
                "slash redirect to another page",
                "/en-US" + smoke.INSTALL,
                Response(301, headers={"location": "/"}),
                "want status 200, got 301",
            ),
            (
                "wrong language",
                smoke.HOME,
                page('<html lang="de-DE"><h1>What is GitCD?</h1>'),
                "expected en-US",
            ),
            ("missing brand", smoke.HOME, page(""), "missing wordmark"),
            ("missing breadcrumb", smoke.HOME, page(""), "missing breadcrumb"),
            ("missing version", smoke.HOME, page(""), "missing development version"),
            ("page status", "/guides/examples/", page("<h1>", 500), "want status 200"),
            ("empty shell", "/reference/commands/", page(""), "holds no <h1"),
            ("placeholder", smoke.HOME, page("<h1>__ss_origin__"), "holds a placeholder"),
            ("landing page", smoke.HOME, page("<h1></h1><iframe></iframe>"), "holds an <iframe"),
            (
                "relative canonical",
                "/getting-started/install/",
                page('<h1><link rel="canonical" href="/getting-started/install">'),
                "no canonical link",
            ),
            ("no wasm", smoke.HOME, policy("script-src 'self'"), "lacks wasm-unsafe-eval"),
            (
                "inline script",
                smoke.HOME,
                policy("script-src 'wasm-unsafe-eval' 'unsafe-inline'"),
                "allows unsafe-inline in script-src",
            ),
            (
                "style of another page not allowed",
                smoke.HOME,
                policy("script-src 'wasm-unsafe-eval'; style-src 'self'"),
                f"style-src lacks {STYLE_HASH}",
            ),
            (
                "page without a style",
                "/getting-started/install/",
                page(f'<h1><link rel="canonical" href="{URL}/getting-started/install">'),
                "holds no <style>",
            ),
            ("robots", "/robots.txt", Response(200, "User-agent: *"), "/robots.txt: missing"),
            (
                "foreign sitemap",
                "/sitemap_index.xml",
                Response(
                    200,
                    f"<loc>{URL}/__sitemap__/en-US.xml</loc><loc>{URL}/__sitemap__/de-DE.xml</loc>"
                    f"<loc>{URL}/__sitemap__/fr-FR.xml</loc>",
                ),
                "want the en-US and the de-DE sitemap only",
            ),
            (
                "German sitemap not in the index",
                "/sitemap_index.xml",
                Response(200, f"<loc>{URL}/__sitemap__/en-US.xml</loc>"),
                "want the en-US and the de-DE sitemap only",
            ),
            ("sitemap page", "/__sitemap__/en-US.xml", Response(200), "en-US.xml: missing"),
            (
                "German sitemap without its page",
                "/__sitemap__/de-DE.xml",
                Response(200, f"<loc>{URL}/getting-started/install</loc>"),
                "de-DE.xml: missing",
            ),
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


class LegalLinks(unittest.TestCase):
    def test_no_link_without_addresses(self) -> None:
        for path in smoke.FOOTER_PAGES:
            for label in smoke.LEGAL_LABELS:
                with self.subTest(path=path, label=label):
                    page = good_site()[path]
                    broken = Response(200, f"{page.body}<a>{label}</a>", page.headers)
                    problems = smoke.check(fetch_from(good_site() | {path: broken}))
                    self.assertEqual(problems, [f'GET {path}: holds "{label}" without an address'])

    def test_both_links_pass(self) -> None:
        self.assertEqual(smoke.check_legal_links(fetch_from(site_with_legal_links())), [])

    def test_each_link_assertion_fails_on_its_defect(self) -> None:
        imprint = f'<a href="{smoke.IMPRINT_URL}"></a>'
        privacy = f'<a href="{smoke.PRIVACY_URL}"></a>'
        cases = (
            ("no imprint", privacy, f"no link to {smoke.IMPRINT_URL}"),
            ("no privacy", imprint, f"no link to {smoke.PRIVACY_URL}"),
            (
                "address in the settings only",
                f'{privacy}<script>imprint:"{smoke.IMPRINT_URL}"</script>',
                f"no link to {smoke.IMPRINT_URL}",
            ),
            ("placeholder", f"{imprint}{privacy}__ss_imprint_url__", "holds a placeholder"),
        )
        for path in smoke.FOOTER_PAGES:
            for name, body, want in cases:
                with self.subTest(name, path=path):
                    site = site_with_legal_links() | {path: Response(200, body)}
                    problems = smoke.check_legal_links(fetch_from(site))
                    self.assertEqual(len(problems), 1, problems)
                    self.assertIn(want, problems[0])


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
        self.assertFalse(any("STATIC_SERVER_VAR_" in part for part in command))

    def test_the_second_run_sets_both_addresses(self) -> None:
        command = smoke.run_command("image:tag", "name", smoke.LEGAL_VARIABLES)
        self.assertEqual(command[-1], "image:tag")
        for variable in (
            "STATIC_SERVER_VAR_IMPRINT_URL=https://legal.example.org/imprint",
            "STATIC_SERVER_VAR_PRIVACY_URL=https://legal.example.org/privacy",
        ):
            self.assertEqual(command[command.index(variable) - 1], "--env")


if __name__ == "__main__":
    unittest.main()
