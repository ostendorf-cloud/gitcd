# Changelog

## [v0.4.1](https://github.com/ostendorf-cloud/gitcd/compare/v0.4.0...v0.4.1) (2027-01-02)

### Bug Fixes

- **deps:** update ostendorf-cloud/ui to v0.21.0 (#244)

## [v0.4.0](https://github.com/ostendorf-cloud/gitcd/compare/v0.3.1...v0.4.0) (2027-01-01)

### Features

- **docs:** open localized introductions with product navigation (#238)
- **landing:** offer GitCD downloads and link the bilingual comparison (#237)

### Bug Fixes

- **landing:** show the dispute resolution note in the imprint (#243)
- **deps:** update vue-router to v5.7.7 (#242)
- validate clone destinations and restore shell navigation (#241)
- **deps:** update minor and patch updates (#239)
- **sites:** read the index digest from the Buildx descriptor (#235)

## [v0.3.1](https://github.com/ostendorf-cloud/gitcd/compare/v0.3.0...v0.3.1) (2026-12-27)

### Bug Fixes

- **release:** sign and verify the site images and Helm chart (#233)

## [v0.3.0](https://github.com/ostendorf-cloud/gitcd/compare/v0.2.0...v0.3.0) (2026-12-27)

### Breaking Changes

- **chart:** move the operator to a top level operator key ([#159](https://github.com/ostendorf-cloud/gitcd/pull/159))
- **charts:** render the NetworkPolicy through ostendorf-netpol ([#123](https://github.com/ostendorf-cloud/gitcd/pull/123))

### Features

- **sites:** serve gitcd.dev and its docs with one Helm chart (#232)
- **docs:** add the German user documentation (#228)
- **docs:** link imprint and privacy policy in the docs footer (#226)
- **docs:** publish the documentation site as a container image (#222)
- **docs:** build the user docs with duxt (#220)
- **site:** move the landing site to apps/site on static-server (#217)
- **site:** write the operator into the legal page text ([#166](https://github.com/ostendorf-cloud/gitcd/pull/166))
- **site:** read the operator facts from the deployment ([#153](https://github.com/ostendorf-cloud/gitcd/pull/153))
- **chart:** add ServiceMonitor and scraper rule for the admin port ([#146](https://github.com/ostendorf-cloud/gitcd/pull/146))
- **chart:** refuse a trusted proxy range with prefix length 0 ([#133](https://github.com/ostendorf-cloud/gitcd/pull/133))
- **release:** submit the winget manifest from the release pipeline ([#134](https://github.com/ostendorf-cloud/gitcd/pull/134))
- **site:** write the imprint and privacy texts for this site ([#126](https://github.com/ostendorf-cloud/gitcd/pull/126))
- **site:** publish the site image and chart ([#119](https://github.com/ostendorf-cloud/gitcd/pull/119))
- **site:** add the landing page and docs site base ([#112](https://github.com/ostendorf-cloud/gitcd/pull/112))
- **worktree:** pick or add a worktree and cd into it ([#109](https://github.com/ostendorf-cloud/gitcd/pull/109))

### Bug Fixes

- **checks:** fail the signature check when it cannot check the commits (#231)
- **docs:** keep code colors and drawer styles under the policy (#230)
- **release:** name the archive files so goreleaser skips node_modules (#229)
- **site:** link the install guide to its new docs path (#225)
- keep the steps list narrow and drop the chart dependency (#224)
- **open:** launch the browser on Windows without cmd.exe (#219)
- **deps:** update module github.com/yuin/goldmark/v2 to v2.2.0 (#197)
- **deps:** update module github.com/yuin/goldmark/v2 to v2.1.17 (#177)
- **deps:** update module github.com/ostendorf-cloud/govue to v0.18.0 (#170)
- **site:** call the metrics handler of govue v0.17.0 in the probe test ([#165](https://github.com/ostendorf-cloud/gitcd/pull/165))
- **deps:** update module github.com/ostendorf-cloud/govue to v0.17.0 (#163)
- **deps:** update module github.com/ostendorf-cloud/govue to v0.16.0 (#155)
- **scripts:** satisfy SC2337 and pin shellcheck to 0.12 ([#152](https://github.com/ostendorf-cloud/gitcd/pull/152))
- **chart:** refuse a trusted proxy value with no entry behind a route ([#140](https://github.com/ostendorf-cloud/gitcd/pull/140))
- **deps:** update module github.com/ostendorf-cloud/govue to v0.15.0 (#138)
- **deps:** update module github.com/ostendorf-cloud/govue to v0.13.0 (#127)
- **deps:** update module github.com/yuin/goldmark to v2 ([#118](https://github.com/ostendorf-cloud/gitcd/pull/118))
- **ci:** use the client id for the release app token ([#110](https://github.com/ostendorf-cloud/gitcd/pull/110))

## [v0.2.0](https://github.com/ostendorf-cloud/gitcd/compare/v0.1.0...v0.2.0) (2026-11-17)

### Features

- **cli:** accept --version and show help for a bare call ([#91](https://github.com/ostendorf-cloud/gitcd/pull/91))
- let a rule name an Azure DevOps project ([#89](https://github.com/ostendorf-cloud/gitcd/pull/89))

### Bug Fixes

- report skipped repositories once ([#94](https://github.com/ostendorf-cloud/gitcd/pull/94))
- **release:** drop the redundant version line, shorten the description, write schema 1.28 ([#87](https://github.com/ostendorf-cloud/gitcd/pull/87))

## v0.1.0 (2026-11-16)

### Features

- **release:** generate the winget manifest and attach it to the release ([#65](https://github.com/ostendorf-cloud/gitcd/pull/65))
- **release:** publish a Homebrew formula to the tap after the release ([#60](https://github.com/ostendorf-cloud/gitcd/pull/60))
- validate what a configuration may put into a generated git config ([#24](https://github.com/ostendorf-cloud/gitcd/pull/24))
- **ci:** release the binaries for linux, macos and windows ([#29](https://github.com/ostendorf-cloud/gitcd/pull/29))
- shell-init for PowerShell ([#27](https://github.com/ostendorf-cloud/gitcd/pull/27))
- reject a path component that cannot name a directory ([#25](https://github.com/ostendorf-cloud/gitcd/pull/25))
- doctor and adopt ([#17](https://github.com/ostendorf-cloud/gitcd/pull/17))
- list repositories and cd to one by name ([#13](https://github.com/ostendorf-cloud/gitcd/pull/13))
- status, sync and open across repositories ([#14](https://github.com/ostendorf-cloud/gitcd/pull/14))
- identity profiles applied per remote ([#10](https://github.com/ostendorf-cloud/gitcd/pull/10))
- navigation core, remote parsing, layout and clone ([#6](https://github.com/ostendorf-cloud/gitcd/pull/6))

### Bug Fixes

- **ci:** leave the generated changelog out of markdownlint ([#82](https://github.com/ostendorf-cloud/gitcd/pull/82))
- recognise the gitcd include in an includeIf and in a tilde path ([#80](https://github.com/ostendorf-cloud/gitcd/pull/80))
- make doctor and init name the same target for a global identity key ([#78](https://github.com/ostendorf-cloud/gitcd/pull/78))
- make init --dry-run predict the move cases of the real run ([#79](https://github.com/ostendorf-cloud/gitcd/pull/79))
- **release:** accept the installer entries of the winget manifest in either order ([#76](https://github.com/ostendorf-cloud/gitcd/pull/76))
- announce a backup in init --dry-run only when one is made ([#74](https://github.com/ostendorf-cloud/gitcd/pull/74))
- **git:** match url keys case insensitively in the withholding check ([#64](https://github.com/ostendorf-cloud/gitcd/pull/64))
- **remote:** mask the query and fragment of a displayed remote ([#58](https://github.com/ostendorf-cloud/gitcd/pull/58))
- state what a global identity key really does in init and doctor ([#71](https://github.com/ostendorf-cloud/gitcd/pull/71))
- render the gitdir condition for a symlinked root ([#57](https://github.com/ostendorf-cloud/gitcd/pull/57))
- handle the Azure DevOps clone dialog forms and token URLs ([#56](https://github.com/ostendorf-cloud/gitcd/pull/56))
- harden credentials, file modes, the init backup and path moves ([#52](https://github.com/ostendorf-cloud/gitcd/pull/52))
- three small bugs and a refactor from the release survey ([#51](https://github.com/ostendorf-cloud/gitcd/pull/51))
- **cli:** reject an argument and an unknown flag in version ([#31](https://github.com/ostendorf-cloud/gitcd/pull/31))
- keep the configuration file's own mode ([#18](https://github.com/ostendorf-cloud/gitcd/pull/18))
- stop an unmatched repository inheriting a global identity ([#12](https://github.com/ostendorf-cloud/gitcd/pull/12))
- merge a host config entry field by field ([#11](https://github.com/ostendorf-cloud/gitcd/pull/11))

## v0.1.0-rc.1 (2026-11-16)

### Features

- **release:** generate the winget manifest and attach it to the release ([#65](https://github.com/ostendorf-cloud/gitcd/pull/65))
- **release:** publish a Homebrew formula to the tap after the release ([#60](https://github.com/ostendorf-cloud/gitcd/pull/60))
- validate what a configuration may put into a generated git config ([#24](https://github.com/ostendorf-cloud/gitcd/pull/24))
- **ci:** release the binaries for linux, macos and windows ([#29](https://github.com/ostendorf-cloud/gitcd/pull/29))
- shell-init for PowerShell ([#27](https://github.com/ostendorf-cloud/gitcd/pull/27))
- reject a path component that cannot name a directory ([#25](https://github.com/ostendorf-cloud/gitcd/pull/25))
- doctor and adopt ([#17](https://github.com/ostendorf-cloud/gitcd/pull/17))
- list repositories and cd to one by name ([#13](https://github.com/ostendorf-cloud/gitcd/pull/13))
- status, sync and open across repositories ([#14](https://github.com/ostendorf-cloud/gitcd/pull/14))
- identity profiles applied per remote ([#10](https://github.com/ostendorf-cloud/gitcd/pull/10))
- navigation core, remote parsing, layout and clone ([#6](https://github.com/ostendorf-cloud/gitcd/pull/6))

### Bug Fixes

- recognise the gitcd include in an includeIf and in a tilde path ([#80](https://github.com/ostendorf-cloud/gitcd/pull/80))
- make doctor and init name the same target for a global identity key ([#78](https://github.com/ostendorf-cloud/gitcd/pull/78))
- make init --dry-run predict the move cases of the real run ([#79](https://github.com/ostendorf-cloud/gitcd/pull/79))
- **release:** accept the installer entries of the winget manifest in either order ([#76](https://github.com/ostendorf-cloud/gitcd/pull/76))
- announce a backup in init --dry-run only when one is made ([#74](https://github.com/ostendorf-cloud/gitcd/pull/74))
- **git:** match url keys case insensitively in the withholding check ([#64](https://github.com/ostendorf-cloud/gitcd/pull/64))
- **remote:** mask the query and fragment of a displayed remote ([#58](https://github.com/ostendorf-cloud/gitcd/pull/58))
- state what a global identity key really does in init and doctor ([#71](https://github.com/ostendorf-cloud/gitcd/pull/71))
- render the gitdir condition for a symlinked root ([#57](https://github.com/ostendorf-cloud/gitcd/pull/57))
- handle the Azure DevOps clone dialog forms and token URLs ([#56](https://github.com/ostendorf-cloud/gitcd/pull/56))
- harden credentials, file modes, the init backup and path moves ([#52](https://github.com/ostendorf-cloud/gitcd/pull/52))
- three small bugs and a refactor from the release survey ([#51](https://github.com/ostendorf-cloud/gitcd/pull/51))
- **cli:** reject an argument and an unknown flag in version ([#31](https://github.com/ostendorf-cloud/gitcd/pull/31))
- keep the configuration file's own mode ([#18](https://github.com/ostendorf-cloud/gitcd/pull/18))
- stop an unmatched repository inheriting a global identity ([#12](https://github.com/ostendorf-cloud/gitcd/pull/12))
- merge a host config entry field by field ([#11](https://github.com/ostendorf-cloud/gitcd/pull/11))
