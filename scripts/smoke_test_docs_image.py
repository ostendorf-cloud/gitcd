# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
"""Starts the documentation image and asserts that it serves the documentation.

The container runs as user 65532 with a read-only root file system and without capabilities, on
a free loopback port, under a public address that differs from the default of the image. So the
assertions also show that the address is written into the files at start. It runs a second time
with the addresses of the imprint and the privacy policy, which the first run leaves unset. It
needs only Python and docker.

Usage:
    python scripts/smoke_test_docs_image.py <image-ref>
"""

from __future__ import annotations

import base64
import hashlib
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path

from site_build import DOC_REDIRECTS, INSTALL, INTRO, redirect_errors

PUBLIC_URL = "https://docs.example.org"
CONTAINER_PORT = 3000
READY_TIMEOUT = 30.0

PAGES = (
    INTRO + "/",
    "/getting-started/install/",
    "/guides/examples/",
    "/reference/commands/",
    "/reference/configuration/",
    "/de-DE" + INTRO + "/",
    "/de-DE/getting-started/install/",
    "/de-DE/guides/examples/",
    "/de-DE/reference/commands/",
    "/de-DE/reference/configuration/",
)

# The pages whose footer is checked. The 404 page is a shell without a footer until its script runs.
HOME = INTRO + "/"
FOOTER_PAGES = (
    HOME,
    "/de-DE" + HOME,
    "/getting-started/install/",
    "/de-DE/getting-started/install/",
)
# The labels duxt gives the two links, in the languages of the site.
LEGAL_LABELS = ("Legal notice", "Privacy policy", "Impressum", "Datenschutz")
# One page each sitemap must list, in the order of the index.
SITEMAP_PAGES = {
    "en-US": "/getting-started/install",
    "de-DE": "/de-DE/getting-started/install",
}
IMPRINT_URL = "https://legal.example.org/imprint"
PRIVACY_URL = "https://legal.example.org/privacy"
LEGAL_VARIABLES = (
    f"STATIC_SERVER_VAR_IMPRINT_URL={IMPRINT_URL}",
    f"STATIC_SERVER_VAR_PRIVACY_URL={PRIVACY_URL}",
)


@dataclass(frozen=True)
class Response:
    status: int
    body: str = ""
    # The names are in lower case.
    headers: Mapping[str, str] = field(default_factory=dict)


Fetch = Callable[[str], Response]


def check_pages(fetch: Fetch) -> list[str]:
    """Every page is prerendered and holds no placeholder."""
    problems = []
    for path in PAGES:
        response = fetch(path)
        if response.status != 200:
            problems.append(f"GET {path}: want status 200, got {response.status}")
        # <h1 is markup of a prerendered page, never of an empty application shell.
        if "<h1" not in response.body:
            problems.append(f"GET {path}: holds no <h1")
        if "__ss_" in response.body:
            problems.append(f"GET {path}: holds a placeholder (__ss_)")
    return problems


def fetch_page(fetch: Fetch, path: str) -> Response:
    """The page at a path. The image answers a path without its last slash with a 301 to it."""
    response = fetch(path)
    if response.status == 301 and response.headers.get("location") == path + "/":
        return fetch(path + "/")
    return response


def check_home(fetch: Fetch) -> list[str]:
    """Follow static entry points exactly as a browser without scripts would."""
    problems = []
    for path in ("/", "/de-DE/", "/en-US/", "/en-US" + INSTALL):
        target = DOC_REDIRECTS[path]
        entry = fetch_page(fetch, path)
        if entry.status != 200:
            problems.append(f"GET {path}: want status 200, got {entry.status}")
        problems.extend(redirect_errors(path, entry.body, target))
        page = fetch_page(fetch, target)
        german = target.startswith("/de-DE/")
        language = "de-DE" if german else "en-US"
        heading = "Was ist GitCD?" if german else "What is GitCD?"
        if target == INSTALL:
            heading = "Install"
        if (
            page.status != 200
            or f'lang="{language}"' not in page.body
            or not re.search(rf"<h1\b[^>]*>{re.escape(heading)}(?:<!---->)?</h1>", page.body)
        ):
            problems.append(f"GET {target}: expected {language} page {heading}")
        if "<iframe" in page.body:
            problems.append(f"GET {target}: holds an <iframe")
    return problems


def check_navigation(fetch: Fetch, version: str = "dev") -> list[str]:
    problems = []
    for path in FOOTER_PAGES:
        body = fetch(path).body
        german = path.startswith("/de-DE/")
        section = "Erste Schritte" if german else "Getting started"
        label = "Doku" if german else "Docs"
        intro = ("/de-DE" if german else "") + INTRO
        header = body.partition("<header")[2].partition("</header>")[0]
        footer = body.partition("<footer")[2].partition("</footer>")[0]
        trail = body.partition('data-slot="breadcrumb"')[2].partition("</nav>")[0]
        if 'src="/wordmark.svg"' not in header or 'aria-label="GitHub"' not in header:
            problems.append(f"GET {path}: missing wordmark or GitHub link")
        if (
            f'href="{intro}"' not in header
            or f">{label}<" not in header
            or "data-duxt-sidebar" not in body
        ):
            problems.append(f"GET {path}: missing docs navigation")
        if section not in trail:
            problems.append(f"GET {path}: missing breadcrumb section {section}")
        if version == "dev":
            if ">dev<" not in footer:
                problems.append(f"GET {path}: missing development version")
        elif (
            f'href="https://github.com/ostendorf-cloud/gitcd/releases/tag/v{version}"' not in footer
            or f">v{version}<" not in footer
        ):
            problems.append(f"GET {path}: missing release link for {version}")
    return problems


def check_canonical(fetch: Fetch) -> list[str]:
    path = "/getting-started/install/"
    want = f"{PUBLIC_URL}/getting-started/install"
    for tag in re.findall(r"<link\b[^>]*>", fetch(path).body):
        if 'rel="canonical"' in tag and f'href="{want}"' in tag:
            return []
    return [f"GET {path}: no canonical link to {want}"]


def check_policy(fetch: Fetch) -> list[str]:
    """The policy allows the WebAssembly of the search and no inline code."""
    policy = fetch(HOME).headers.get("content-security-policy", "")
    problems = []
    if "wasm-unsafe-eval" not in policy:
        problems.append(f"GET {HOME}: the Content-Security-Policy lacks wasm-unsafe-eval")
    # 'unsafe-inline' is allowed for style attributes only, never for a script or a style element.
    for directive in policy.split(";"):
        name, _, sources = directive.strip().partition(" ")
        if name != "style-src-attr" and "'unsafe-inline'" in sources.split():
            problems.append(
                f"GET {HOME}: the Content-Security-Policy allows unsafe-inline in {name}"
            )
    return problems


def check_styles_of_other_pages(fetch: Fetch) -> list[str]:
    """The introduction policy allows inline styles added by navigation to Install."""
    path = "/getting-started/install/"
    styles = re.findall(r"<style\b[^>]*>(.*?)</style>", fetch(path).body, re.DOTALL)
    if not styles:
        return [f"GET {path}: holds no <style>, so the policy of {HOME} cannot be checked"]
    policy = fetch(HOME).headers.get("content-security-policy", "")
    allowed: list[str] = []
    for directive in policy.split(";"):
        name, _, sources = directive.strip().partition(" ")
        if name == "style-src":
            allowed = sources.split()
    problems = []
    for style in styles:
        digest = base64.b64encode(hashlib.sha256(style.encode()).digest()).decode()
        if f"'sha256-{digest}'" not in allowed:
            problems.append(f"GET {HOME}: style-src lacks 'sha256-{digest}', a style of {path}")
    return problems


def check_discovery(fetch: Fetch) -> list[str]:
    """robots.txt and the sitemaps carry the public address and only the languages of the site."""
    problems = []
    sitemap = f"Sitemap: {PUBLIC_URL}/sitemap_index.xml"
    if sitemap not in fetch("/robots.txt").body:
        problems.append(f'GET /robots.txt: missing "{sitemap}"')
    listed = re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", fetch("/sitemap_index.xml").body)
    if listed != [f"{PUBLIC_URL}/__sitemap__/{locale}.xml" for locale in SITEMAP_PAGES]:
        problems.append(
            f"GET /sitemap_index.xml: want the en-US and the de-DE sitemap only, got {listed}"
        )
    for locale, path in SITEMAP_PAGES.items():
        page = f"<loc>{PUBLIC_URL}{path}</loc>"
        if page not in fetch(f"/__sitemap__/{locale}.xml").body:
            problems.append(f'GET /__sitemap__/{locale}.xml: missing "{page}"')
    return problems


def check_statuses(fetch: Fetch) -> list[str]:
    problems = []
    for path, want in (
        ("/llms.txt", 200),
        ("/favicon.svg", 200),
        ("/nope", 404),
        ("/devtools/i18n.html", 404),
    ):
        status = fetch(path).status
        if status != want:
            problems.append(f"GET {path}: want status {want}, got {status}")
    return problems


def check_no_legal_links(fetch: Fetch) -> list[str]:
    """Without the two addresses the footer links to neither page."""
    problems = []
    for path in FOOTER_PAGES:
        body = fetch(path).body
        for label in LEGAL_LABELS:
            if label in body:
                problems.append(f'GET {path}: holds "{label}" without an address')
    return problems


def check_legal_links(fetch: Fetch) -> list[str]:
    """With the two addresses the footer links to both, with no placeholder left."""
    problems = []
    for path in FOOTER_PAGES:
        body = fetch(path).body
        # The href, as the bare address is also in the settings inline in the page.
        for url in (IMPRINT_URL, PRIVACY_URL):
            if f'href="{url}"' not in body:
                problems.append(f"GET {path}: no link to {url}")
        if "__ss_" in body:
            problems.append(f"GET {path}: holds a placeholder (__ss_)")
    return problems


CHECKS = (
    check_pages,
    check_home,
    check_canonical,
    check_policy,
    check_styles_of_other_pages,
    check_discovery,
    check_statuses,
    check_no_legal_links,
)


def check(fetch: Fetch) -> list[str]:
    """Every failed assertion of the run without addresses, not only the first."""
    return [problem for one in CHECKS for problem in one(fetch)] + check_navigation(
        fetch, os.getenv("DOCS_EXPECTED_VERSION", "dev")
    )


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args: object, **kwargs: object) -> None:
        return None


def http_fetch(base: str) -> Fetch:
    # No proxy for loopback, and no redirect: a status is the one of the path asked for.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoRedirect)

    def fetch(path: str) -> Response:
        try:
            with opener.open(base + path, timeout=5) as reply:
                status, headers, body = reply.status, reply.headers, reply.read()
        except urllib.error.HTTPError as error:
            status, headers, body = error.code, error.headers, error.read()
        except OSError:
            # No answer at all: status 0, which no assertion accepts.
            return Response(0)
        return Response(
            status,
            body.decode("utf-8", errors="replace"),
            {name.lower(): value for name, value in headers.items()},
        )

    return fetch


def run_command(image: str, container: str, variables: Sequence[str] = ()) -> list[str]:
    return [
        "docker",
        "run",
        "--detach",
        "--name",
        container,
        "--read-only",
        "--user",
        "65532:65532",
        "--cap-drop",
        "ALL",
        "--security-opt",
        "no-new-privileges",
        # An empty host port: docker picks a free one.
        "--publish",
        f"127.0.0.1::{CONTAINER_PORT}",
        "--env",
        f"STATIC_SERVER_PUBLIC_URL={PUBLIC_URL}",
        *(part for variable in variables for part in ("--env", variable)),
        image,
    ]


def docker(*args: str) -> str:
    result = subprocess.run(["docker", *args], check=True, capture_output=True, text=True)  # noqa: S603, S607
    return result.stdout.strip()


def wait_until_ready(container: str, fetch: Fetch) -> str | None:
    """None when /healthz answers, else why it never did."""
    deadline = time.monotonic() + READY_TIMEOUT
    while time.monotonic() < deadline:
        # A process that is gone never answers, so do not wait out the timeout for it.
        if docker("inspect", "--format", "{{.State.Running}}", container) != "true":
            code = docker("inspect", "--format", "{{.State.ExitCode}}", container)
            return f"the container exited early with code {code}"
        if fetch("/healthz").status == 200:
            return None
        time.sleep(1)
    return f"timed out after {READY_TIMEOUT:.0f}s waiting for /healthz"


def smoke_test(image: str) -> list[str]:
    """Both runs of the image: without the legal addresses, then with them."""
    container = f"gitcd-docs-smoke-{os.getpid()}"
    return [
        *run_container(image, container, (), check),
        *run_container(image, f"{container}-legal", LEGAL_VARIABLES, check_legal_links),
    ]


def run_container(
    image: str,
    container: str,
    variables: Sequence[str],
    assertions: Callable[[Fetch], list[str]],
) -> list[str]:
    """Starts one container, runs the assertions against it and removes it."""
    problems: list[str] = []
    try:
        command = run_command(image, container, variables)
        subprocess.run(command, check=True, stdout=subprocess.DEVNULL)  # noqa: S603
        address = docker("port", container, str(CONTAINER_PORT)).splitlines()[0]
        fetch = http_fetch(f"http://{address}")
        not_ready = wait_until_ready(container, fetch)
        problems = [not_ready] if not_ready else assertions(fetch)
        if not problems and not variables:
            subprocess.run(
                [str(Path(__file__).with_name("image-memory.sh")), container], check=True
            )  # noqa: S603
    except subprocess.CalledProcessError as error:
        problems = [f"docker failed: {error}: {(error.stderr or '').strip()}"]
    finally:
        if problems:
            print(f"---- {container} logs ----", file=sys.stderr, flush=True)
            subprocess.run(["docker", "logs", container], check=False, stdout=sys.stderr)  # noqa: S603, S607
            print(f"---- end {container} logs ----", file=sys.stderr, flush=True)
        subprocess.run(  # noqa: S603
            ["docker", "rm", "--force", container],  # noqa: S607
            check=False,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    return problems


def main(argv: Sequence[str]) -> int:
    if len(argv) != 2:
        print("usage: smoke_test_docs_image.py <image-ref>", file=sys.stderr)
        return 2
    problems = smoke_test(argv[1])
    for problem in problems:
        print(f"docs image smoke test: {problem}", file=sys.stderr)
    if problems:
        return 1
    print("docs image smoke test passed")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
