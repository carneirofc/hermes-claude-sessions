"""The scan target: it must be worth scanning, and must never reach the real machine."""

import os
import re
import shutil
import sys
import tempfile
import time
from pathlib import Path

import pytest
from conftest import load_api
from fastapi.testclient import TestClient

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import dast  # noqa: E402
import dast_target  # noqa: E402


@pytest.fixture
def target():
    root = Path(tempfile.mkdtemp(prefix="cs-"))
    machine, app = dast_target.build(root)
    yield machine, app
    for server in machine.sockets:
        server.close()
    shutil.rmtree(root)


def test_the_filled_machine_is_accepted(target):
    dast_target.check_isolated(target[0])


@pytest.mark.parametrize("name", ["CLAUDE", "RUNTIME", "PROC", "CGROUPS", "SETTINGS", "ADDED_LATER"])
def test_it_refuses_to_start_with_a_path_outside(target, name):
    setattr(target[0].api, name, Path("/nonexistent/real"))
    with pytest.raises(SystemExit, match=f"Refusing to start.*{name} = /nonexistent/real"):
        dast_target.check_isolated(target[0])


def test_it_refuses_before_it_uses_the_backend(tmp_path, monkeypatch):
    def leaky(root):
        api = load_api(root)
        api.CLAUDE = Path("/nonexistent/real")
        return api

    monkeypatch.setattr(dast_target, "load_api", leaky)
    monkeypatch.setattr(dast_target, "fill", lambda machine: pytest.fail("it went on"))
    with pytest.raises(SystemExit, match="Refusing to start"):
        dast_target.build(tmp_path)


def test_it_refuses_a_way_out_in_the_data(target):
    machine, _ = target
    link = machine.root / "link"
    link.symlink_to("/nonexistent")
    machine.session(messagingSocketPath=str(link / "real.sock"))
    with pytest.raises(SystemExit, match="the inbox in"):
        dast_target.check_isolated(machine)


def test_it_refuses_the_real_subprocess(target):
    import subprocess

    target[0].api.subprocess = subprocess
    with pytest.raises(SystemExit, match="subprocess is the real one"):
        dast_target.check_isolated(target[0])


def test_the_guard_stops_what_would_leave_the_folder(tmp_path):
    # Called directly: an installed audit hook can't be removed again.
    blocked: list[str] = []
    real = tmp_path / "real"
    hook = dast_target.guard(tmp_path / "fake", [real], blocked)
    hook("open", (str(tmp_path / "fake/x"), "w", os.O_WRONLY))
    hook("open", (str(tmp_path / "elsewhere"), "r", os.O_RDONLY))
    hook("socket.connect", (None, str(tmp_path / "fake/1.sock")))
    assert blocked == []
    for event, args in (
        ("subprocess.Popen", ("systemctl", [], None, None)),
        ("os.system", ("true",)),
        ("os.posix_spawn", ("true", [], {})),
        ("os.kill", (1, 15)),
        ("open", (str(tmp_path / "elsewhere"), "w", os.O_WRONLY | os.O_CREAT)),
        ("open", (str(real / "sessions/1.json"), "r", os.O_RDONLY)),
        ("os.scandir", (str(real),)),
        ("socket.connect", (None, str(real / "1.sock"))),
        ("socket.connect", (None, ("127.0.0.1", 80))),
    ):
        with pytest.raises(PermissionError):
            hook(event, args)
    assert len(blocked) == 9


def test_every_state_can_be_scanned(target):
    _, app = target
    states = re.findall(r"'(\w+)'", re.search(r"STATES = \[(.*?)\]", (ROOT / "src/states.ts").read_text(), re.S)[1])
    with TestClient(app, base_url=f"http://test{dast_target.PREFIX}/") as client:
        rows = client.get("sessions").json()["sessions"] + client.get("finished").json()["sessions"]
        assert {row["state"] for row in rows} == set(states)
        rich, *_ = client.get("http://test/openapi.json").json()["x-seeds"]
        detail = client.get(f"sessions/{rich}/detail").json()
        assert (len(detail["subagents"]), len(detail["todos"])) == (2, 1)
        kinds = {client.get(f"sessions/{row['id']}/detail").json()["asking"] and row["name"] for row in rows}
        assert kinds == {None, "question", "plan"}


def test_pausing_and_messaging_work_on_the_fakes(target):
    machine, app = target
    received: list[dict] = []
    dast_target.read_inboxes(machine, received)
    with TestClient(app, base_url=f"http://test{dast_target.PREFIX}/") as client:
        rich, *_ = client.get("http://test/openapi.json").json()["x-seeds"]
        assert client.post(f"sessions/{rich}/pause").json() == {"ok": True, "paused": True}
        assert client.post(f"sessions/{rich}/message", json={"text": "x"}).status_code == 409
        assert client.post(f"sessions/{rich}/resume").json() == {"ok": True, "paused": False}
        sent = client.post(f"sessions/{rich}/message", json={"text": "x"}).json()
    for _ in range(100):
        if received:
            break
        time.sleep(0.02)
    assert [frame["msg_id"] for frame in received] == [sent["id"]]


def test_a_scan_that_reached_nothing_fails():
    outcome = {"calls": {"GET /a": {"200": 1}, "GET /b": {"404": 9}}, "sent": 2, "received": 1, "blocked": ["open"]}
    assert len(dast.problems(outcome)) == 3
    assert dast.problems({"calls": {"GET /a": {"200": 1}}, "sent": 1, "received": 1, "blocked": []}) == []
