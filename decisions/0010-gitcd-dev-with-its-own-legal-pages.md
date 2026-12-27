---
status: accepted
date: 2026-12-27
---

# Serve gitcd.dev with its own legal pages

## Context

The project now has its own domain. Neither site has been deployed yet.

## Decision

Serve the landing page at `gitcd.dev` and the documentation at the root of `docs.gitcd.dev`.
Build the imprint and privacy policy into the landing page using the shared UI blocks.
The deployment supplies operator details, privacy settings and the footer links for both sites.
Without operator details each legal page shows its title and a notice.

One Helm chart, `gitcd`, installs the two images. Each component can be disabled independently.

## Consequences

This replaces the hosts in [0008](0008-landing-site-on-static-server.md) and
[0009](0009-docs-on-their-own-host-with-duxt.md), and the central legal site and chart name
in 0008. The rest of both decisions stands. Infrastructure manages DNS and rollout.
