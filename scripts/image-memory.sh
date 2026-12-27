#!/usr/bin/env bash
# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0
# Report the size of the loaded site and the peak resident set on the Docker host.
set -euo pipefail
pid=$(docker inspect --format '{{.State.Pid}}' "$1")
docker logs "$1" 2>&1 | grep 'site loaded'
if [[ -r /proc/$pid/status ]]; then
  grep '^VmHWM:' "/proc/$pid/status"
else
  echo "VmHWM unavailable on this host" >&2
fi
