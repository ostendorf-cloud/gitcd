# apps/landing

The landing page of gitcd at `gitcd.dev`: a prerendered Nuxt 4 app, built once into
`.output/public` and served by the `static-server` base image (`build/landing/Containerfile`). The
decision is `decisions/0008-landing-site-on-static-server.md`. It follows the skills of the
organization for landing pages, sites, SEO, Nuxt, i18n, theming and the UI library. The pattern is
the one of `ostendorf.dev`.

## Settings

- `shared/settings.ts` reads every address once, from the environment of the build, and nothing
  else holds an address. The addresses are `SITE_URL`, `REPOSITORY_URL`, `DOCS_URL`,
  `IMPRINT_URL` and `PRIVACY_URL`, and the base path `SITE_BASE`.
- The image is built once. `build/landing/build.env` sets every one of them to a placeholder of
  `static-server`, and `static-server` writes the real value into the files when the container
  starts (`STATIC_SERVER_PUBLIC_URL` and the variables of `build/landing/static-server.yaml`). `task
  build:landing` reads the same file, so a check builds what the image holds. A new address is a new
  variable in the manifest, in `build.env`, in `shared/settings.ts`, in the chart and in the smoke
  test.
- An empty variable removes the element with its link. `imprintUrl` and `privacyUrl` have no
  default. The deployment supplies links to the local legal pages and operator data.
  The imprint and privacy pages use shared UI blocks and formal German. See NOTICE.
- The documentation link goes to `https://docs.gitcd.dev`, the duxt app in `apps/docs`
  (`decisions/0009-docs-on-their-own-host-with-duxt.md`). The default is in
  `build/landing/Containerfile`, `shared/settings.ts`. The chart derives it from the docs host.
- `scripts/site_server.py` stands in for `static-server` in the browser tests. It writes the
  values into the build as the base image does.

## Content

- Every text is a message key in `i18n/locales/en-US.json` and `de-DE.json`. German uses the du
  form. `task check:landing-i18n` fails a missing or unused key and a fixed text in a template.
- A fact on the page is a fact of `README.md` or `docs/`.
  `tests/content.test.ts` checks the quick start and Homebrew command against the README
  and all install commands against the English and German installation guides.
- The comparison section links to the guide in the current language. Omit the section when
  `DOCS_URL` is empty.

## The screenshot and the pictures for link previews

- `task landing:screenshot` builds the CLI, runs it against local repositories in a temporary home
  and writes `public/img/screenshot.png`. The text in it is the real output of the program, with
  the temporary directory written as `~`. Run it after the output of `clone`, `list` or `status`
  changes, and commit the file. The size is fixed at 1280 by 720 pixels in the page.
- `task landing:og-images` writes `public/og/og-<locale>.png` at 1200 by 630 pixels. Run it after the
  name or the headline changes, and commit the files.
