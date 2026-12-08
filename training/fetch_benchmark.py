#!/usr/bin/env python3
"""Fetch the pinned OMCBench benchmark without installing or executing samples."""
from __future__ import annotations

import argparse
import base64
import concurrent.futures
import hashlib
import json
import urllib.parse
import ssl
import urllib.error
import urllib.request
from pathlib import Path

OWNER = "False-Positive-Community"
REPO = "open-malicious-code-benchmark"
API = f"https://api.github.com/repos/{OWNER}/{REPO}"


def context():
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


def get(url: str, ctx, limit: int = 2_000_000) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "TrustPull-training/1.0", "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(request, context=ctx, timeout=30) as response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError(f"Response exceeded the {limit}-byte download limit: {url}")
    return data


def git_blob_sha(data: bytes) -> str:
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dest", type=Path, required=True, help="Directory for benchmark archives and manifest")
    parser.add_argument("--workers", type=int, default=8)
    args = parser.parse_args()
    if not 1 <= args.workers <= 16:
        parser.error("--workers must be between 1 and 16")
    ctx = context()
    commit = json.loads(get(f"{API}/commits/main", ctx).decode())["sha"]
    tree = json.loads(get(f"{API}/git/trees/{commit}?recursive=1", ctx, 12_000_000).decode())
    if tree.get("truncated"):
        raise RuntimeError("GitHub truncated the benchmark index; refusing an incomplete dataset.")
    objects = {entry["path"]: entry for entry in tree.get("tree", []) if entry.get("type") == "blob"}
    manifest_path = "results/manifest.csv"
    if manifest_path not in objects:
        raise RuntimeError("Pinned benchmark revision does not contain results/manifest.csv")
    manifest = get(f"https://raw.githubusercontent.com/{OWNER}/{REPO}/{commit}/{manifest_path}", ctx, 100_000)
    if git_blob_sha(manifest) != objects[manifest_path]["sha"]:
        raise RuntimeError("Benchmark manifest failed its Git object hash check.")
    package_paths = [path for path in objects if path.startswith("packages/")]
    args.dest.mkdir(parents=True, exist_ok=True)
    packages_dir = args.dest / "packages"
    packages_dir.mkdir(exist_ok=True)
    (args.dest / "manifest.csv").write_bytes(manifest)

    def download(path: str) -> tuple[str, str]:
        entry = objects[path]
        if entry.get("size", 0) > 40 * 1024 * 1024:
            return path, "skipped: package exceeds 40 MB download bound"
        output = packages_dir / Path(path).name
        if output.exists() and git_blob_sha(output.read_bytes()) == entry["sha"]:
            return path, "cached and verified"
        encoded_path = urllib.parse.quote(path, safe="/")
        raw = get(f"https://raw.githubusercontent.com/{OWNER}/{REPO}/{commit}/{encoded_path}", ctx, 40 * 1024 * 1024)
        if git_blob_sha(raw) != entry["sha"]:
            raise RuntimeError(f"Git object hash mismatch for {path}")
        output.write_bytes(raw)
        return path, "downloaded and hash-verified"

    failures = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {pool.submit(download, path): path for path in package_paths}
        for index, future in enumerate(concurrent.futures.as_completed(futures), 1):
            path = futures[future]
            try:
                _path, status = future.result()
                print(f"[{index}/{len(futures)}] {Path(path).name}: {status}")
            except Exception as exc:  # Keep going so the summary lists every failed archive.
                failures.append(f"{path}: {exc}")
    provenance = {
        "dataset": f"https://github.com/{OWNER}/{REPO}",
        "commit": commit,
        "manifest_sha256": hashlib.sha256(manifest).hexdigest(),
        "package_archives": len(package_paths),
        "failed_archives": failures,
        "handling": "Archives were downloaded and hash-verified; this script never extracts, installs, or executes them.",
    }
    (args.dest / "provenance.json").write_text(json.dumps(provenance, indent=2) + "\n", encoding="utf-8")
    if failures:
        raise SystemExit(f"{len(failures)} archive downloads failed; see {args.dest / 'provenance.json'}")
    print(f"Pinned OMCBench snapshot {commit} saved under {args.dest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
