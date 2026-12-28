# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0

"""Publish and verify the site indexes and chart from the release workflow."""

import argparse
import json
import os
import re
import subprocess
import sys
from collections.abc import Sequence
from pathlib import Path
from tempfile import TemporaryDirectory

OWNER = "ghcr.io/ostendorf-cloud"
CHART = f"{OWNER}/charts/gitcd"
IMAGES = (f"{OWNER}/gitcd-landing", f"{OWNER}/gitcd-docs")
WORKFLOW = "https://github.com/ostendorf-cloud/gitcd/.github/workflows/publish.yaml"
ISSUER = "https://token.actions.githubusercontent.com"
TOOLS = ["docker", "buildx", "imagetools"]
PLATFORMS = {"amd64", "arm64"}
DIGEST_DIR = Path("/tmp/digests")
NUMBER = r"(?:0|[1-9][0-9]*)"
IDENTIFIER = rf"(?:{NUMBER}|[0-9]*[A-Za-z-][A-Za-z0-9-]*)"
TAG = re.compile(rf"v{NUMBER}\.{NUMBER}\.{NUMBER}(?:-{IDENTIFIER}(?:\.{IDENTIFIER})*)?")


def run(args: list[str], *, missing: str = "") -> subprocess.CompletedProcess[str]:
    """Only accept the exact diagnostic for an absent version or signature."""
    operation = " ".join(args[:4] if args[0] == "docker" else args[:2])
    try:
        result = subprocess.run(args, capture_output=True, text=True, timeout=120, check=False)
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise ValueError(f"could not run {operation} within 120 seconds") from exc
    if result.returncode:
        lines = result.stderr.strip().splitlines()
        if not (
            missing
            and result.returncode == (10 if args[0] == "cosign" else 1)
            and lines
            and not result.stdout.strip()
            and all(re.fullmatch(missing, line) for line in lines)
        ):
            raise ValueError(f"{operation} failed (exit {result.returncode})")
    return result


def digest(value: object) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"sha256:[0-9a-f]{64}", value):
        raise ValueError("expected a lowercase sha256 digest")
    return value


def reported_digest(output: str) -> str:
    # Buildx lists child references under Manifests. Only the header names the index.
    fields = [
        line.partition(":")[2].strip()
        for line in output.splitlines()
        if line.strip().startswith("Digest:")
    ]
    if len(fields) != 1:
        raise ValueError("expected exactly one Digest field")
    return digest(fields[0])


def lookup(reference: str) -> str:
    result = run(
        [*TOOLS, "inspect", reference], missing=rf"(?:ERROR: )?{re.escape(reference)}: not found"
    )
    return "" if result.returncode else reported_digest(result.stdout + "\n" + result.stderr)


def unique_object(items: list[tuple[str, object]]) -> dict[str, object]:
    obj = dict(items)
    if len(obj) != len(items):
        raise ValueError("duplicate key in registry metadata")
    return obj


def metadata(text: str) -> dict[str, object]:
    obj = json.loads(text, object_pairs_hook=unique_object)
    if not isinstance(obj, dict):
        raise ValueError("expected a JSON object")
    return obj


def descriptors(target: str, field: str) -> list[dict[str, object]]:
    obj = metadata(run([*TOOLS, "inspect", "--raw", target]).stdout)
    entries = obj.get(field)
    if not isinstance(entries, list) or not all(isinstance(item, dict) for item in entries):
        raise ValueError(f"invalid {field} in {target}")
    return entries


def inspect_index(repository: str, target: str) -> None:
    platforms: dict[str, str] = {}
    attestations: dict[str, str] = {}
    for entry in descriptors(target, "manifests"):
        annotations = entry.get("annotations", {})
        platform = entry.get("platform", {})
        if not isinstance(annotations, dict) or not isinstance(platform, dict):
            raise ValueError("invalid index descriptor")
        if annotations.get("vnd.docker.reference.type") == "attestation-manifest":
            subject = digest(annotations.get("vnd.docker.reference.digest"))
            attestations[subject] = digest(entry.get("digest"))
        elif platform.get("os") == "linux":
            arch = platform.get("architecture")
            if not isinstance(arch, str) or arch not in PLATFORMS:
                continue
            if arch in platforms:
                raise ValueError("duplicate platform in index")
            platforms[arch] = digest(entry.get("digest"))
    if platforms.keys() != PLATFORMS or len(set(platforms.values())) != 2:
        raise ValueError("expected linux/amd64 and linux/arm64 in index")
    for arch, subject in platforms.items():
        predicates: set[str] = set()
        if subject in attestations:
            for layer in descriptors(f"{repository}@{attestations[subject]}", "layers"):
                labels = layer.get("annotations", {})
                if (
                    isinstance(labels, dict)
                    and layer.get("mediaType") == "application/vnd.in-toto+json"
                ):
                    predicates.add(str(labels.get("in-toto.io/predicate-type")))
        if "https://spdx.dev/Document" not in predicates or not predicates.intersection(
            {"https://slsa.dev/provenance/v0.2", "https://slsa.dev/provenance/v1"}
        ):
            raise ValueError(f"missing SBOM or provenance for linux/{arch}")


def merge(repository: str, version: str) -> str:
    inputs = [digest(path.read_text(encoding="utf-8")) for path in DIGEST_DIR.iterdir()]
    if len(inputs) != 2 or len(set(inputs)) != 2:
        raise ValueError("expected two distinct platform digests")
    tags = ["-t", f"{repository}:{version}"]
    if "-" not in version and os.environ.get("PRERELEASE") == "false":
        tags.extend(["-t", f"{repository}:latest"])
    with TemporaryDirectory() as directory:
        path = Path(directory) / "metadata.json"
        run(
            [
                *TOOLS,
                "create",
                "--metadata-file",
                str(path),
                *tags,
                *(f"{repository}@{value}" for value in inputs),
            ]
        )
        obj = metadata(path.read_text(encoding="utf-8"))
        descriptor = obj.get("containerimage.descriptor")
        if not isinstance(descriptor, dict):
            raise ValueError("expected an object at containerimage.descriptor")
        return digest(descriptor.get("digest"))


def push_chart(version: str) -> str:
    with TemporaryDirectory() as directory:
        run(["helm", "package", "charts/gitcd", "--destination", directory])
        package = Path(directory) / f"gitcd-{version}.tgz"
        if not package.is_file():
            raise ValueError("packaged chart version does not match the release")
        result = run(["helm", "push", str(package), f"oci://{OWNER}/charts"])
        return reported_digest(result.stdout + "\n" + result.stderr)


def sign(target: str, tag: str, *, existing: bool) -> None:
    verify = [
        "cosign",
        "verify",
        "--certificate-identity",
        f"{WORKFLOW}@refs/tags/{tag}",
        "--certificate-oidc-issuer",
        ISSUER,
        target,
    ]
    if existing:
        missing = r"(?:Error: |error during command execution: )?no signatures found"
        if run(verify, missing=missing).returncode == 0:
            return
    run(["cosign", "sign", "--yes", target])
    run(verify)


def publish(action: str) -> None:
    tag = os.environ.get("RELEASE_TAG", "")
    if not TAG.fullmatch(tag) or len(tag) > 129:
        raise ValueError("invalid release tag")
    version = tag[1:]
    if action == "chart":
        existing = lookup(f"{CHART}:{version}")
        value = existing or push_chart(version)
        sign(f"{CHART}@{value}", tag, existing=bool(existing))
        return

    repository = os.environ.get("IMAGE", "")
    if repository not in IMAGES:
        raise ValueError("unexpected site image")
    if action == "lookup":
        value = lookup(f"{repository}:{version}")
        with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf-8") as output:
            print(f"version={version}\ndigest={value}", file=output)
    elif action == "export":
        value = digest(os.environ["DIGEST"])
        DIGEST_DIR.mkdir(exist_ok=True)
        (DIGEST_DIR / value[7:]).write_text(value, encoding="utf-8")
    else:
        existing = os.environ["EXISTING_DIGEST"]
        value = digest(existing) if existing else merge(repository, version)
        target = f"{repository}@{value}"
        inspect_index(repository, target)
        sign(target, tag, existing=bool(existing))


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["lookup", "export", "merge", "chart"])
    args = parser.parse_args(argv)
    try:
        publish(args.action)
    except (ValueError, KeyError, OSError) as exc:
        print(f"publish sites: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
