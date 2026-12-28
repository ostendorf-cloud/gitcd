# Copyright 2026 Simon Ostendorf
# SPDX-License-Identifier: Apache-2.0

import io
import json
import os
import subprocess
import unittest
from contextlib import redirect_stderr
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from scripts import publish_sites as sites

A, B, C, D, INDEX = ["sha256:" + letter * 64 for letter in "abcde"]
# Buildx v0.39.1, docker buildx imagetools create --metadata-file
# Two OCI manifests by digest in a local Distribution v3.1.5 registry.
CREATE_METADATA = json.dumps(
    {
        "containerimage.descriptor": {
            "mediaType": "application/vnd.oci.image.index.v1+json",
            "digest": INDEX,
            "size": 645,
        },
        "image.name": "127.0.0.1:59910/probe/image",
    }
)
LANDING = "ghcr.io/ostendorf-cloud/gitcd-landing"
DOCS = "ghcr.io/ostendorf-cloud/gitcd-docs"
CHART = "ghcr.io/ostendorf-cloud/charts/gitcd"
SBOM = "https://spdx.dev/Document"
PROVENANCE = "https://slsa.dev/provenance/v0.2"
UNSIGNED = "Error: no signatures found\nerror during command execution: no signatures found\n"


def attestation(subject: str, value: str) -> dict[str, object]:
    return {
        "platform": {"os": "unknown", "architecture": "unknown"},
        "digest": value,
        "annotations": {
            "vnd.docker.reference.type": "attestation-manifest",
            "vnd.docker.reference.digest": subject,
        },
    }


class PublishWorkflowTests(unittest.TestCase):
    def test_checkouts_use_release_commit(self) -> None:
        workflow = Path(__file__).resolve().parents[1] / ".github/workflows/publish.yaml"
        source = workflow.read_text(encoding="utf-8")
        steps = source.split("\n      - ")
        checkouts = [step for step in steps if "uses: actions/checkout@" in step]
        self.assertEqual(len(checkouts), 5)
        for index, step in enumerate(checkouts):
            with self.subTest(checkout=index):
                refs = [
                    line.strip() for line in step.splitlines() if line.strip().startswith("ref:")
                ]
                self.assertEqual(refs, ["ref: ${{ github.sha }}"])
        self.assertIn("RELEASE_TAG: ${{ github.event.release.tag_name }}", source)


class PublishTests(unittest.TestCase):
    def setUp(self) -> None:
        root = Path(self.enterContext(TemporaryDirectory()))
        self.output = root / "output"
        self.inputs = root / "inputs"
        self.enterContext(patch.object(sites, "DIGEST_DIR", self.inputs))
        self.enterContext(
            patch.dict(
                os.environ,
                {
                    "RELEASE_TAG": "v0.3.1",
                    "IMAGE": LANDING,
                    "PRERELEASE": "false",
                    "EXISTING_DIGEST": "",
                    "GITHUB_OUTPUT": str(self.output),
                },
                clear=True,
            )
        )
        self.enterContext(patch.object(subprocess, "run", side_effect=self.fake))
        self.calls: list[list[str]] = []
        self.errors: dict[str, str] = {}
        self.lookup: str | None = None
        self.verify: list[str] = []
        self.metadata = CREATE_METADATA
        self.package = "gitcd-0.3.1.tgz"
        self.push = f"Pushed: {CHART}:0.3.1\nDigest: {INDEX}\n"
        self.manifests = [
            {"platform": {"os": "linux", "architecture": "amd64"}, "digest": A},
            attestation(A, C),
            attestation(B, D),
            {"platform": {"os": "linux", "architecture": "arm64"}, "digest": B},
        ]
        self.predicates = {C: [SBOM, PROVENANCE], D: [PROVENANCE, SBOM]}

    def fake(self, args: list[str], **kwargs: object) -> subprocess.CompletedProcess[str]:
        self.calls.append(args)
        op = args[3] if args[0] == "docker" else args[1]
        out = err = ""
        if op == "inspect":
            if "--raw" not in args:
                if self.lookup is None:
                    err = f"ERROR: {args[-1]}: not found"
                else:
                    out = self.lookup
            elif args[-1].endswith("@" + INDEX):
                out = json.dumps({"manifests": self.manifests})
            else:
                predicates = self.predicates[args[-1].split("@")[1]]
                out = json.dumps(
                    {
                        "layers": [
                            {
                                "mediaType": "application/vnd.in-toto+json",
                                "annotations": {"in-toto.io/predicate-type": p},
                            }
                            for p in predicates
                        ]
                    }
                )
        elif op == "create":
            Path(args[args.index("--metadata-file") + 1]).write_text(
                self.metadata, encoding="utf-8"
            )
            self.lookup = f"Digest: {B}"  # The version tag moves after the push.
        elif op == "package":
            (Path(args[-1]) / self.package).touch()
        elif op == "push":
            return subprocess.CompletedProcess(args, int(op in self.errors), "", self.push)
        elif op == "verify" and self.verify:
            err = self.verify.pop(0)
        err = self.errors.get(op, err)
        code = 10 if err == UNSIGNED else int(bool(err))
        return subprocess.CompletedProcess(args, code, out, err)

    def invoke(self, action: str, code: int = 0) -> None:
        self.calls.clear()
        with redirect_stderr(io.StringIO()) as errors:
            self.assertEqual(sites.main([action]), code, errors.getvalue())
        self.assertNotIn("sensitive diagnostic", errors.getvalue())

    def test_lookup(self) -> None:
        self.invoke("lookup")
        self.assertEqual(self.output.read_text(), "version=0.3.1\ndigest=\n")
        self.lookup = f"Digest: {INDEX}\nManifests:\n  Name: {LANDING}@{A}"
        self.invoke("lookup")
        self.assertTrue(self.output.read_text().endswith(f"digest={INDEX}\n"))
        for output in ["", f"Digest: {A}x", f"Digest: {A}\nDigest: {A}", f"Digest: {A.upper()}"]:
            with self.subTest(output=output):
                self.lookup = output
                self.invoke("lookup", 1)
        self.lookup = None
        for error in [
            "denied",
            "timeout",
            "not found",
            "ERROR: other: not found",
            f"ERROR: {CHART}:0.3.1: not found\nsensitive diagnostic",
        ]:
            with self.subTest(error=error):
                self.errors["inspect"] = error
                self.invoke("chart", 1)
                self.assertEqual(len(self.calls), 1)

    def test_bad_tags(self) -> None:
        for tag in ["0.3.1", "v0.03.1", "v0.3.1-", "v0.3.1\n", "v0.3.1/other"]:
            with self.subTest(tag=tag):
                os.environ["RELEASE_TAG"] = tag
                self.invoke("chart", 1)
                self.assertFalse(self.calls)

    def export(self, value: str) -> None:
        os.environ["DIGEST"] = value
        self.invoke("export")

    def check_signature(self, repo: str, tag: str) -> None:
        target = f"{repo}@{INDEX}"
        self.assertEqual(
            self.calls[-2:],
            [
                ["cosign", "sign", "--yes", target],
                [
                    "cosign",
                    "verify",
                    "--certificate-identity",
                    f"https://github.com/ostendorf-cloud/gitcd/.github/workflows/publish.yaml@refs/tags/{tag}",
                    "--certificate-oidc-issuer",
                    "https://token.actions.githubusercontent.com",
                    target,
                ],
            ],
        )

    def test_images(self) -> None:
        self.export(A)
        self.export(B)
        for repo, tag, prerelease in [
            (LANDING, "v0.3.1", "false"),
            (DOCS, "v0.3.1-rc.1", "true"),
            (DOCS, "v0.3.1", "true"),
        ]:
            with self.subTest(repo=repo, tag=tag):
                os.environ.update(IMAGE=repo, RELEASE_TAG=tag, PRERELEASE=prerelease)
                self.invoke("merge")
                create = self.calls[0]
                self.assertIn(f"{repo}:{tag[1:]}", create)
                self.assertEqual(f"{repo}:latest" in create, prerelease == "false")
                self.assertCountEqual(create[-2:], [f"{repo}@{A}", f"{repo}@{B}"])
                self.assertEqual(self.calls[1][-1], f"{repo}@{INDEX}")
                self.check_signature(repo, tag)

    def test_bad_inputs_and_metadata(self) -> None:
        self.export(A)
        self.invoke("merge", 1)
        (self.inputs / "duplicate").write_text(A)
        self.invoke("merge", 1)
        (self.inputs / "duplicate").unlink()
        self.export(B)
        for data in [
            "{}",
            "invalid",
            json.dumps({"containerimage.digest": INDEX}),
            '{"containerimage.descriptor":"sensitive diagnostic"}',
            '{"containerimage.descriptor":{}}',
            '{"containerimage.descriptor":{"digest":123}}',
            json.dumps({"containerimage.descriptor": {"digest": "sha256:" + "E" * 64}}),
            json.dumps({"containerimage.descriptor": {"digest": INDEX[:-1]}}),
            f'{{"containerimage.descriptor":{{"digest":"{A}","digest":"{B}"}}}}',
            f'{{"containerimage.descriptor":{{}},"containerimage.descriptor":{{"digest":"{B}"}}}}',
        ]:
            with self.subTest(data=data):
                self.metadata = data
                self.invoke("merge", 1)
                self.assertEqual(len(self.calls), 1)
                self.assertEqual(self.calls[0][:4], [*sites.TOOLS, "create"])
        self.metadata = CREATE_METADATA
        self.errors["create"] = "sensitive diagnostic"
        self.invoke("merge", 1)
        self.assertEqual(len(self.calls), 1)

    def test_chart(self) -> None:
        self.invoke("chart")
        self.assertEqual(self.calls[2][-1], "oci://ghcr.io/ostendorf-cloud/charts")
        self.check_signature(CHART, "v0.3.1")
        self.package = "gitcd-0.3.0.tgz"
        self.invoke("chart", 1)
        self.assertEqual(len(self.calls), 2)
        self.package = "gitcd-0.3.1.tgz"
        for output in ["", self.push * 2, f"Digest: {INDEX[:-1]}"]:
            with self.subTest(output=output):
                self.push = output
                self.invoke("chart", 1)
        self.errors["push"] = "failed"
        self.push = f"Digest: {INDEX}"
        self.invoke("chart", 1)
        self.assertEqual(len(self.calls), 3)

    def test_incomplete_index(self) -> None:
        os.environ["EXISTING_DIGEST"] = INDEX
        for index in range(4):
            with self.subTest(index=index):
                entry = self.manifests.pop(index)
                self.invoke("merge", 1)
                self.manifests.insert(index, entry)
        for predicates in [[SBOM], [PROVENANCE]]:
            with self.subTest(predicates=predicates):
                self.predicates[D] = predicates
                self.invoke("merge", 1)
                self.assertFalse(any(c[0] == "cosign" for c in self.calls))

    def test_retries(self) -> None:
        self.lookup = f"Digest: {INDEX}"
        os.environ["EXISTING_DIGEST"] = INDEX
        for action, repo in [("chart", CHART), ("merge", LANDING)]:
            for error in ["", UNSIGNED, "no matching signatures: wrong identity", "timeout"]:
                with self.subTest(action=action, error=error):
                    self.verify = [error]
                    self.invoke(action, int(error not in ("", UNSIGNED)))
                    self.assertFalse(any(c[0] == "helm" or "create" in c for c in self.calls))
                    commands = [c for c in self.calls if c[0] == "cosign"]
                    if error == UNSIGNED:
                        self.assertEqual(len(commands), 3)
                        self.assertEqual(commands[0], commands[-1])
                        self.check_signature(repo, "v0.3.1")
                    else:
                        self.assertEqual([c[1] for c in commands], ["verify"])

    def test_signing_failures(self) -> None:
        for op in ["sign", "verify"]:
            with self.subTest(op=op):
                self.errors = {op: UNSIGNED}
                self.invoke("chart", 1)
                self.assertEqual(self.calls[-1][1], op)
