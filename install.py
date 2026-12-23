#!/usr/bin/env python3
"""Copy the built plugin into a Hermes home.

    python3 install.py --profile work --dry-run
    python3 install.py --hermes-home ~/.hermes --profile work

The pane goes to <home>/desktop-plugins/claude-sessions/. The backend goes to the profile's
plugins folder, or to <home>/plugins/ when no profile is named. Files that would change are
backed up first, and settings.json is never touched.
"""

from __future__ import annotations

import argparse
import re
import shutil
import sys
import time
from pathlib import Path

ID = "claude-sessions"
ROOT = Path(__file__).resolve().parent
BACKEND = ["plugin.yaml", "__init__.py", "settings.example.json", "dashboard/manifest.json", "dashboard/plugin_api.py"]


def plan(home: Path, profile: str | None, root: Path = ROOT) -> list[tuple[Path, Path]]:
    """(source, destination) pairs: backend first, because the desktop reloads the pane at once."""
    if not home.is_dir():
        raise SystemExit(f"No Hermes home at {home}. Pass --hermes-home.")
    owner = home
    if profile:
        if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,63}", profile):
            raise SystemExit(f"{profile!r} is not a valid profile name.")
        owner = home / "profiles" / profile
        if not owner.is_dir():
            raise SystemExit(f"No profile named {profile} in {home / 'profiles'}.")
    pane = root / "plugin" / "desktop" / "plugin.js"
    if not pane.is_file():
        raise SystemExit("plugin/desktop/plugin.js is missing. Run: pnpm install && pnpm build")
    files = [(root / "plugin" / name, owner / "plugins" / ID / name) for name in BACKEND]
    return [*files, (pane, home / "desktop-plugins" / ID / "plugin.js")]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--hermes-home", type=Path, default=Path("~/.hermes"), help="default: ~/.hermes")
    parser.add_argument("--profile", help="profile that runs the backend; omit for the default profile")
    parser.add_argument("--dry-run", action="store_true", help="show what would change, write nothing")
    args = parser.parse_args(argv)

    home = args.hermes_home.expanduser().resolve()
    backup = home / "plugin-backups" / f"{ID}-{time.strftime('%Y%m%d-%H%M%S')}"
    changed = 0
    for source, target in plan(home, args.profile):
        exists = target.is_file()
        if exists and target.read_bytes() == source.read_bytes():
            print(f"same     {target}")
            continue
        changed += 1
        print(f"{'replace' if exists else 'create '}  {target}")
        if args.dry_run:
            continue
        if exists:
            saved = backup / target.relative_to(home)
            saved.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(target, saved)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)

    if args.dry_run:
        print(f"\nDry run: {changed} file(s) would change, nothing was written.")
        return 0
    if backup.exists():
        print(f"\nPrevious files saved in {backup}")
    print(f"\n{changed} file(s) written. Enable {ID} under plugins.enabled in that profile's config.yaml if it is")
    print("not there yet, then restart the Hermes gateway so it loads the new backend.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
