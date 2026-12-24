"""The version is written in five places, and the release zip has to install on its own."""

import json
import re
import shutil
import subprocess
import sys
import tomllib
import zipfile
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent.parent / "scripts"))
import package

ROOT = package.ROOT

VERSION = json.loads((ROOT / "package.json").read_text())["version"]


def test_every_file_has_the_same_version():
    lock = tomllib.loads((ROOT / "uv.lock").read_text())["package"]
    assert {
        "pyproject.toml": tomllib.loads((ROOT / "pyproject.toml").read_text())["project"]["version"],
        "uv.lock": next(p["version"] for p in lock if p["name"] == "hermes-claude-sessions"),
        "manifest.json": json.loads((ROOT / "plugin/dashboard/manifest.json").read_text())["version"],
        "plugin.yaml": re.search(r"^version: (\S+)$", (ROOT / "plugin/plugin.yaml").read_text(), re.M)[1],
    } == dict.fromkeys(["pyproject.toml", "uv.lock", "manifest.json", "plugin.yaml"], VERSION)


@pytest.fixture
def root(tmp_path):
    """The repository with a stand-in for the built pane."""
    copy = tmp_path / "repo"
    shutil.copytree(ROOT / "plugin", copy / "plugin")
    (copy / "plugin/desktop/plugin.js").write_text("the pane")
    for name in ["package.json", *package.DOCS]:
        (copy / name).symlink_to(ROOT / name)
    return copy


def test_the_zip_installs_without_the_repository(root, tmp_path):
    archive = package.pack(root, tmp_path / "dist", f"v{VERSION}")
    with zipfile.ZipFile(archive) as z:
        z.extractall(tmp_path / "unpacked")
    (tmp_path / "home").mkdir()
    script = tmp_path / "unpacked" / archive.stem / "install.py"
    subprocess.run([sys.executable, script, "--hermes-home", tmp_path / "home"], check=True, capture_output=True)  # noqa: S603
    assert (tmp_path / "home/desktop-plugins/claude-sessions/plugin.js").read_text() == "the pane"
    assert (tmp_path / "home/plugins/claude-sessions/dashboard/plugin_api.py").is_file()


def test_the_same_files_give_the_same_zip(root, tmp_path):
    first, second = (package.pack(root, tmp_path / name).read_bytes() for name in ("a", "b"))
    assert first == second


def test_a_tag_for_another_version_is_refused(root, tmp_path):
    with pytest.raises(SystemExit, match=r"v0\.0\.1"):
        package.pack(root, tmp_path / "dist", "v0.0.1")


def test_notes_are_one_section():
    log = "# Changelog\n\n## [Unreleased]\n\n## [1.1.0] - 2026-01-02\n\n- New\n\n## [1.0.0]\n\n- Old\n"
    assert package.notes(log, "1.1.0") == "- New\n"
    assert package.notes(log, "1.0.0") == "- Old\n"
    for version in ("Unreleased", "1.0"):
        with pytest.raises(SystemExit):
            package.notes(log, version)
