"""Bounded, non-executing reader for labeled source archives."""
from __future__ import annotations

import tarfile
import zipfile
from pathlib import Path, PurePosixPath

CODE_SUFFIXES = (".py", ".pyi", ".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx")
MANIFEST_NAMES = {"package.json", "setup.py", "pyproject.toml", "setup.cfg"}
MAX_ARCHIVE_BYTES = 40 * 1024 * 1024
MAX_PACKAGE_TEXT = 768 * 1024
MAX_MEMBER_TEXT = 256 * 1024
MAX_MEMBERS = 60


def safe_path(name: str) -> bool:
    path = PurePosixPath(name.replace("\\", "/"))
    return not path.is_absolute() and ".." not in path.parts


def selected(name: str) -> bool:
    low = name.lower()
    base = low.rsplit("/", 1)[-1]
    return base in MANIFEST_NAMES or low.endswith(CODE_SUFFIXES)


def read_package(path: Path) -> tuple[str, dict]:
    if path.stat().st_size > MAX_ARCHIVE_BYTES:
        return "", {"skipped": "archive exceeds size limit", "files": 0, "bytes": 0}
    members = []
    total = 0
    try:
        with path.open("rb") as stream:
            magic = stream.read(4)
        if magic.startswith(b"PK"):
            with zipfile.ZipFile(path) as archive:
                candidates = [item for item in archive.infolist() if not item.is_dir() and safe_path(item.filename) and selected(item.filename) and 0 < item.file_size <= MAX_MEMBER_TEXT]
                candidates.sort(key=lambda item: (0 if item.filename.lower().rsplit("/", 1)[-1] in MANIFEST_NAMES else 1, item.filename))
                for item in candidates[:MAX_MEMBERS]:
                    if total >= MAX_PACKAGE_TEXT:
                        break
                    with archive.open(item) as member:
                        raw = member.read(min(MAX_MEMBER_TEXT, MAX_PACKAGE_TEXT - total) + 1)
                    if len(raw) > MAX_MEMBER_TEXT or b"\0" in raw[:4096]:
                        continue
                    text = raw.decode("utf-8", errors="replace")
                    members.append(f"\nFILE {item.filename}\n{text}")
                    total += len(raw)
        else:
            with tarfile.open(path, mode="r:*") as archive:
                candidates = [item for item in archive.getmembers() if item.isfile() and safe_path(item.name) and selected(item.name) and 0 < item.size <= MAX_MEMBER_TEXT]
                candidates.sort(key=lambda item: (0 if item.name.lower().rsplit("/", 1)[-1] in MANIFEST_NAMES else 1, item.name))
                for item in candidates[:MAX_MEMBERS]:
                    if total >= MAX_PACKAGE_TEXT:
                        break
                    member = archive.extractfile(item)
                    if member is None:
                        continue
                    with member:
                        raw = member.read(min(MAX_MEMBER_TEXT, MAX_PACKAGE_TEXT - total) + 1)
                    if len(raw) > MAX_MEMBER_TEXT or b"\0" in raw[:4096]:
                        continue
                    text = raw.decode("utf-8", errors="replace")
                    members.append(f"\nFILE {item.name}\n{text}")
                    total += len(raw)
    except (OSError, tarfile.TarError, zipfile.BadZipFile, RuntimeError, EOFError):
        return "", {"skipped": "archive could not be read safely", "files": 0, "bytes": 0}
    members.sort()
    return "".join(members), {"files": len(members), "bytes": total, "truncated": len(members) >= MAX_MEMBERS or total >= MAX_PACKAGE_TEXT}

