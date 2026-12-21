# apps/site

The landing page of gitcd at `gitcd.ostendorf.cloud`: a prerendered Nuxt 4 app, built once into
`.output/public` and served by the `static-server` base image (`build/site/Containerfile`). The
decision is `decisions/0008-landing-site-on-static-server.md`. It follows the skills of the
organization for landing pages, sites, SEO, Nuxt, i18n, theming and the UI library. The pattern is
the one of `ostendorf.dev`.

## Settings

- `shared/settings.ts` reads every address once, from the environment of the build, and nothing
  else holds an address. The addresses are `SITE_URL`, `REPOSITORY_URL`, `DOCS_URL`,
  `IMPRINT_URL` and `PRIVACY_URL`, and the base path `SITE_BASE`.
- The image is built once. `build/site/build.env` sets every one of them to a placeholder of
  `static-server`, and `static-server` writes the real value into the files when the container
  starts (`STATIC_SERVER_PUBLIC_URL` and the variables of `build/site/static-server.yaml`). `task
  build:site` reads the same file, so a check builds what the image holds. A new address is a new
  variable in the manifest, in `build.env`, in `shared/settings.ts`, in the chart and in the smoke
  test.
- An empty variable removes the element with its link. `imprintUrl` and `privacyUrl` have no
  default. No address of the central legal site sits in this repository.
- The documentation link goes to `https://docs.gitcd.ostendorf.cloud`, the duxt app in `apps/docs`
  (`decisions/0009-docs-on-their-own-host-with-duxt.md`). The default is in
  `build/site/Containerfile`, `shared/settings.ts` and the chart.
- `scripts/site_server.py` stands in for `static-server` in the browser tests. It writes the
  values into the build as the base image does.

## Content

- Every text is a message key in `i18n/locales/en-US.json` and `de-DE.json`. German uses the du
  form. `task check:site-i18n` fails a missing or unused key and a fixed text in a template.
- A fact on the page is a fact of `README.md` or `docs/`. The commands in `shared/content.ts`
  equal the lines of `README.md` and `docs/01.getting-started/1.install.md`, and
  `tests/content.test.ts` compares them.
- The page has no comparison section until the docs page for it exists.

## The screenshot and the pictures for link previews

- `task site:screenshot` builds the CLI, runs it against local repositories in a temporary home
  and writes `public/img/screenshot.png`. The text in it is the real output of the program, with
  the temporary directory written as `~`. Run it after the output of `clone`, `list` or `status`
  changes, and commit the file. The size is fixed at 1280 by 720 pixels in the page.
- `task site:og-images` writes `public/og/og-<locale>.png` at 1200 by 630 pixels. Run it after the
  name or the headline changes, and commit the files.

## Privacy

A change to what the site stores, logs or loads changes `privacy.yaml` at the root in the same
pull request. It lists the locale cookie `gitcd_locale` and the color mode key `ui-color-mode`.
The browser test `the site stores only the choice of the theme and of the language` and the test
that no request leaves to another origin fail when the page does more.
