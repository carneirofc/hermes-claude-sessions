#!/usr/bin/env python3
"""Pack the built plugin into dist/, so that installing it needs neither Node nor pnpm.

    pnpm build && python3 scripts/package.py --tag v2.0.0

The zip holds the installer and exactly the files it installs. The release notes are that
version's section of CHANGELOG.md.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import install  # noqa: E402

DOCS = ["install.py", "README.md", "CHANGELOG.md", "LICENSE"]


def notes(changelog: str, version: str) -> str:
    """The body of one version's section."""
    match = re.search(rf"^## \[{re.escape(version)}\].*?\n(.*?)(?=^## \[|\Z)", changelog, re.S | re.M)
    if not match or not match[1].strip():
        raise SystemExit(f"CHANGELOG.md has no entry for {version}.")
    return match[1].strip() + "\n"


def pack(root: Path, out: Path, tag: str | None = None) -> Path:
    version = json.loads((root / "package.json").read_text())["version"]
    if tag and tag != f"v{version}":
        raise SystemExit(f"The tag is {tag}, but the files say {version}.")
    text = notes((root / "CHANGELOG.md").read_text(), version)
    files = [*DOCS, *(f"plugin/{name}" for name in install.BACKEND), "plugin/desktop/plugin.js"]
    missing = [name for name in files if not (root / name).is_file()]
    if missing:
        raise SystemExit(f"Missing: {', '.join(missing)}. Run: pnpm install && pnpm build")

    out.mkdir(parents=True, exist_ok=True)
    folder = f"hermes-claude-sessions-{version}"
    archive = out / f"{folder}.zip"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
        for name in files:
            # A fixed date: the same files always give the same archive.
            info = zipfile.ZipInfo(f"{folder}/{name}", (1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, (root / name).read_bytes())
    (out / "SHA256SUMS").write_text(f"{hashlib.sha256(archive.read_bytes()).hexdigest()}  {archive.name}\n")
    (out / "NOTES.md").write_text(text)
    return archive


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--tag", help="fail unless this is v<version>")
    print(pack(ROOT, ROOT / "dist", parser.parse_args().tag))
