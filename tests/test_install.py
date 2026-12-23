import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent.parent))
import install


@pytest.fixture
def home(tmp_path, monkeypatch):
    root = tmp_path / "repo"
    (root / "build").mkdir(parents=True)
    (root / "build/plugin.js").write_text("new pane")
    (root / "backend").symlink_to(install.ROOT / "backend")
    monkeypatch.setattr(install.plan, "__defaults__", (root,))
    (tmp_path / "hermes/profiles/work").mkdir(parents=True)
    return tmp_path / "hermes"


def files(home):
    return sorted(str(p.relative_to(home)) for p in home.rglob("*") if p.is_file())


def test_dry_run_writes_nothing(home, capsys):
    assert install.main(["--hermes-home", str(home), "--profile", "work", "--dry-run"]) == 0
    assert files(home) == []
    assert "6 file(s) would change" in capsys.readouterr().out


def test_upgrade_backs_up_and_keeps_settings(home):
    plugin = home / "profiles/work/plugins/claude-sessions"
    pane = home / "desktop-plugins/claude-sessions/plugin.js"
    for path, body in ((plugin / "plugin.yaml", "old"), (plugin / "settings.json", "{}"), (pane, "old pane")):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(body)
    install.main(["--hermes-home", str(home), "--profile", "work"])
    assert pane.read_text() == "new pane"
    assert (plugin / "settings.json").read_text() == "{}"
    assert (plugin / "dashboard/plugin_api.py").is_file()
    saved = [p for p in files(home) if p.startswith("plugin-backups/")]
    assert len(saved) == 2 and any(p.endswith("desktop-plugins/claude-sessions/plugin.js") for p in saved)


def test_default_profile(home):
    install.main(["--hermes-home", str(home)])
    assert (home / "plugins/claude-sessions/plugin.yaml").is_file()


@pytest.mark.parametrize("profile", ["missing", "../work", "Work"])
def test_bad_profiles(home, profile):
    with pytest.raises(SystemExit):
        install.main(["--hermes-home", str(home), "--profile", profile])
