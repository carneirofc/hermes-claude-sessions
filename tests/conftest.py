"""A fake machine: registry, transcripts, /proc, cgroups and inbox sockets in a temp folder.

Nothing here can reach a real session. Every path the backend reads is replaced, and
``systemctl`` is never run. ``scripts/dast_target.py`` serves the same machine to the scanners.
"""

from __future__ import annotations

import importlib.util
import json
import os
import shutil
import socket
import struct
import sys
import tempfile
import time
import uuid
from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

SOURCE = Path(__file__).parent.parent / "plugin/dashboard/plugin_api.py"


def load_api(root: Path):
    """A fresh copy of the backend that finds everything below ``root`` and can't start a process."""
    spec = importlib.util.spec_from_file_location("claude_sessions_api", SOURCE)
    api = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = api
    spec.loader.exec_module(api)
    api.CLAUDE = root / "claude"
    api.PROC = root / "proc"
    api.CGROUPS = root / "cgroup"
    api.RUNTIME = root / "run"
    api.SETTINGS = root / "settings.json"

    def no_systemctl(*args, **kwargs):
        raise AssertionError("something reached subprocess.run without replacing it")

    api.subprocess = type("Fake", (), {"run": staticmethod(no_systemctl), "TimeoutExpired": TimeoutError})

    class Inbox(socket.socket):
        """Names the fake process behind an inbox. Really, this one process listens on all of them."""

        def getsockopt(self, level, option, *size):
            raw = super().getsockopt(level, option, *size)
            if (level, option) == (socket.SOL_SOCKET, socket.SO_PEERCRED):
                raw = struct.pack("3i", api.listeners[self.getpeername()], *struct.unpack("3i", raw)[1:])
            return raw

    api.listeners = {}
    api.socket = SimpleNamespace(**{**vars(socket), "socket": Inbox})
    return api


def stamp(seconds_ago: float = 0) -> str:
    return datetime.fromtimestamp(time.time() - seconds_ago, UTC).isoformat().replace("+00:00", "Z")


class Machine:
    def __init__(self, root: Path, api):
        self.root, self.api = root, api
        self.pid = 1000
        self.sockets: list[socket.socket] = []
        for name in ("claude/sessions", "claude/projects", "proc", "cgroup"):
            (root / name).mkdir(parents=True)
        (root / "proc/locks").write_text("")

    def session(self, cwd="/work/demo", unit="cc-demo.service", status="busy", start="77", **extra) -> str:
        self.pid += 1
        session_id = str(uuid.uuid4())
        proc = self.root / "proc" / str(self.pid)
        (proc / "fd").mkdir(parents=True)
        (proc / "fdinfo").mkdir()
        (proc / "stat").write_text(f"{self.pid} (cla ude) " + " ".join(["S"] + ["0"] * 18 + ["77", "0"]))
        (proc / "status").write_text(f"Name:\tcla ude\nUid:\t{os.getuid()}\t0\t0\t0\n")
        cgroup = f"/user.slice/{unit}"
        (proc / "cgroup").write_text(f"0::{cgroup}\n")
        folder = self.root / "cgroup" / cgroup.strip("/")
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "cgroup.events").write_text("populated 1\nfrozen 0\n")
        with (folder / "cgroup.procs").open("a") as f:
            f.write(f"{self.pid}\n")
        if extra.get("messagingSocketPath"):
            self.api.listeners.setdefault(extra["messagingSocketPath"], self.pid)  # the first one opened it
        entry = {
            "pid": self.pid,
            "sessionId": session_id,
            "cwd": cwd,
            "procStart": start,
            "status": status,
            "startedAt": 1,
            "statusUpdatedAt": int(time.time() * 1000),
            "name": "demo",
            **extra,
        }
        (self.root / f"claude/sessions/{self.pid}.json").write_text(json.dumps(entry))
        return session_id

    def freeze(self, unit="cc-demo.service", on=True) -> None:
        (self.root / f"cgroup/user.slice/{unit}/cgroup.events").write_text(f"populated 1\nfrozen {int(on)}\n")

    def transcript(self, session_id: str, *entries: dict, cwd="/work/demo", age: float = 0) -> Path:
        path = self.root / "claude/projects" / cwd.replace("/", "-") / f"{session_id}.jsonl"
        path.parent.mkdir(exist_ok=True)
        with path.open("a") as f:
            for entry in entries:
                f.write(json.dumps({"uuid": str(uuid.uuid4()), "timestamp": stamp(age), "cwd": cwd, **entry}) + "\n")
        if age:
            os.utime(path, (time.time() - age,) * 2)
        return path

    def inbox(self) -> tuple[str, socket.socket]:
        path = str(self.root / f"{len(self.sockets)}.sock")
        server = socket.socket(socket.AF_UNIX)
        server.bind(path)
        server.listen()
        server.settimeout(5)
        self.sockets.append(server)
        return path, server


def text(value: str, stop="end_turn", **message) -> dict:
    content = [{"type": "text", "text": value}]
    return {"type": "assistant", "message": {"content": content, "stop_reason": stop, **message}}


def tool(name: str, call="t1", **args) -> dict:
    content = [{"type": "tool_use", "id": call, "name": name, "input": args}]
    return {"type": "assistant", "message": {"content": content, "stop_reason": "tool_use"}}


def result(call="t1") -> dict:
    return {"type": "user", "message": {"content": [{"type": "tool_result", "tool_use_id": call, "content": "ok"}]}}


def prompt(value: str) -> dict:
    return {"type": "user", "message": {"content": value}}


@pytest.fixture
def machine():
    # AF_UNIX paths are short, so this can't be pytest's long tmp_path.
    root = Path(tempfile.mkdtemp(prefix="cs-"))
    fake = Machine(root, load_api(root))
    yield fake
    for server in fake.sockets:
        server.close()
    shutil.rmtree(root)


@pytest.fixture
def client(machine):
    app = FastAPI()
    app.include_router(machine.api.router, prefix="/api/plugins/claude-sessions")
    with TestClient(app, base_url="http://test/api/plugins/claude-sessions/") as c:
        yield c
