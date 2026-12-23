#!/usr/bin/env python3
"""Serve the real backend over a fake machine, for the scanners.

    uv run --group dast python scripts/dast_target.py [--port 8899] [--report calls.json]

A scanner calls every route with every ID it finds, and the real backend can freeze and message
live sessions. So this one is built on the fake machine of the tests, and kept away from the real
one twice: it refuses to start while the backend still names a path outside the temporary folder,
and from then on Python itself refuses to start a process, signal one, connect anywhere else, open
a file elsewhere for writing, or read where the real sessions are.

On exit it reports how often each route answered with which status.
"""

from __future__ import annotations

import argparse
import contextlib
import json
import os
import runpy
import shutil
import signal
import socket
import sys
import tempfile
import threading
import time
from collections import Counter
from collections.abc import Callable
from pathlib import Path
from types import ModuleType, SimpleNamespace

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tests"))

from conftest import SOURCE, Machine, load_api, prompt, result, text, tool  # noqa: E402
from fastapi import FastAPI  # noqa: E402

PREFIX = "/api/plugins/claude-sessions"
HALF_EMOJI = "\ud83d"  # JavaScript cuts strings between the halves, so transcripts really hold these
MARKUP = "<script>alert(1)</script> <img src=x onerror=alert(1)> [x](javascript:alert(1)) \u202e\x00"


# -- keeping away from the real machine ---------------------------------------


def inside(root: Path, path: object) -> bool:
    return Path(os.fsdecode(path)).resolve().is_relative_to(root.resolve())


def check_isolated(machine: Machine) -> None:
    """Stop unless everything the backend can reach is below the temporary folder."""
    api, root = machine.api, machine.root
    # Every path in the module, not a list of names: a path added later must be replaced as well.
    paths = {name: value for name, value in vars(api).items() if isinstance(value, Path)}
    paths["build_lock"] = api._settings()["build_lock"] or root
    for file in (root / "claude/sessions").glob("*.json"):
        paths[f"the inbox in {file.name}"] = json.loads(file.read_text()).get("messagingSocketPath") or root
    outside = [f"{name} = {path}" for name, path in paths.items() if not inside(root, path)]
    if isinstance(api.subprocess, ModuleType):
        outside.append("subprocess is the real one")
    if outside:
        raise SystemExit(f"Refusing to start, this reaches outside {root}: {'; '.join(outside)}")


def guard(root: Path, real: list[Path], blocked: list[str]) -> Callable[[str, tuple], None]:
    """An audit hook: Python calls it before each of these actions, whoever asks for them."""
    never = ("subprocess.", "os.system", "os.exec", "os.posix_spawn", "os.fork", "os.kill", "signal.pthread_kill")
    writing = os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND

    def refused(event: str, args: tuple) -> bool:
        if event.startswith(never):
            return True
        if event == "socket.connect":
            return not isinstance(args[1], (str, bytes)) or not inside(root, args[1])
        if event in ("open", "os.listdir", "os.scandir") and isinstance(args[0], (str, bytes, os.PathLike)):
            if inside(root, args[0]):
                return False
            return bool(event == "open" and args[2] & writing) or any(inside(path, args[0]) for path in real)
        return False

    def hook(event: str, args: tuple) -> None:
        if refused(event, args):
            blocked.append(f"{event} {args[:2]}")
            raise PermissionError(f"The scan target may not do this: {event}")

    return hook


# -- the machine --------------------------------------------------------------


def question(count: int = 2) -> dict:
    options = [{"label": "Matt", "description": "Hides scratches"}, {"label": MARKUP, "description": MARKUP}]
    questions = [{"question": f"Which glaze? {MARKUP}", "header": "Glaze", "multiSelect": True, "options": options}]
    return tool("AskUserQuestion", "ask", questions=questions * count)


def fill(machine: Machine) -> dict[str, list[str]]:
    """A session in every state, and what the scanners need to get past 404: IDs with their refs."""
    root, hour = machine.root, 3600
    seeds: list[str] = []
    turn = prompt("please start")  # first in every transcript, so that the ref 0.0 always exists

    def session(name: str, *entries: dict, age: float = 0, inbox: bool = True, **extra) -> str:
        if inbox:
            extra["messagingSocketPath"] = machine.inbox()[0]
        if age:
            extra["statusUpdatedAt"] = int((time.time() - age) * 1000)
        extra = {"unit": f"cc-{name}.service", "cwd": f"/work/{name}", "name": name, **extra}
        session_id = machine.session(**extra)
        machine.transcript(session_id, turn, *entries, cwd=extra["cwd"], age=age)
        seeds.append(session_id)
        return session_id

    # The richest one comes first: a scanner that only tries one ID gets this one.
    todos = [{"content": "Mix", "status": "completed"}, {"content": MARKUP, "status": "in_progress"}]
    usage = {"input_tokens": 10, "cache_read_input_tokens": 84_000}
    rich = session(
        "editing",
        *(text(f"line {n}") for n in range(200)),
        text("y" * 9000, model="claude-sonnet-4-5-20250929", usage=usage),
        {**prompt("<cross-session-message>hello</cross-session-message>"), "gitBranch": "feat/glaze"},
        tool("TodoWrite", "todo", todos=todos),
        result("todo"),
        tool("Edit", file_path="/work/editing/kiln.py"),
    )
    crew = root / "claude/projects/-work-editing" / rich / "subagents"
    crew.mkdir(parents=True)
    for name, finished in (("agent-a1", False), ("agent-b2", True)):
        (crew / f"{name}.jsonl").write_text(json.dumps({**tool("Grep", pattern=MARKUP), "isSidechain": True}) + "\n")
        meta = {"agentType": "Explore", "description": MARKUP, "finished": finished}
        (crew / f"{name}.meta.json").write_text(json.dumps(meta))
    tasks = root / "claude/tasks" / rich
    tasks.mkdir(parents=True)
    (tasks / "1.json").write_text(json.dumps({"subject": MARKUP, "status": "pending", "activeForm": "Mixing"}))

    session("working")
    session("reading", tool("Read", file_path="/work/a"), tool("mcp__almanac__get_tides", "t2", topic="neap"))
    session("running", tool("Bash", command="ls"), {"type": "call-started", "toolUseId": "t1"})
    session("question", question(), status="waiting", waitingFor="input needed")
    session("plan", tool("ExitPlanMode", plan=f"## Plan\n{MARKUP}"), status="waiting")
    session("permission", tool("Bash", command="rm x"), status="waiting", waitingFor="permission prompt")
    session("idle", text("done"), status="idle")
    session("asleep", text("done"), status="idle", age=hour)
    session("error", {**text("API Error: overloaded"), "isApiErrorMessage": True}, status="idle")
    session("paused")
    machine.freeze("cc-paused.service")
    session("shared", unit="app-desktop.scope")
    session("no-inbox", inbox=False)
    session("dead-inbox", inbox=False, messagingSocketPath=str(root / "dead.sock"))
    with socket.socket(socket.AF_UNIX) as dead:
        dead.bind(str(root / "dead.sock"))
    seeds.append(machine.session(cwd="/work/new", unit="cc-new.service"))  # nothing said yet

    # What a newer or a broken Claude Code may write: every reader has to cope.
    session(
        f"odd {HALF_EMOJI} {MARKUP}",
        text(f"cut here {HALF_EMOJI}"),
        tool(f"Odd{HALF_EMOJI}", title=HALF_EMOJI, nested={"a": [HALF_EMOJI]}),
        {"type": "assistant", "message": {"content": [{"type": "text", "text": 5}, None, 7]}, "timestamp": 5},
        {"type": "user", "message": "no", "timestamp": None, "uuid": {"a": 1}},
        unit="cc-odd.service",
        cwd="/work/odd",
        startedAt="yesterday",
        version=[1],
    )

    # The build slot: one holds it, one waits for it.
    lock = root / "build.lock"
    lock.write_text("")
    (root / "settings.json").write_text(json.dumps({"build_lock": str(lock)}))
    rows = []
    for name, arrow in (("building", ""), ("queued", "-> ")):
        session(name, tool("Bash", command="make"))
        rows.append(f"1: {arrow}FLOCK  ADVISORY  WRITE {machine.pid} 00:2f:{lock.stat().st_ino} 0 EOF\n")
    (root / "proc/locks").write_text("".join(rows))

    for n, last in enumerate((text("all done"), {**text("API Error"), "isApiErrorMessage": True}, text(HALF_EMOJI))):
        ended = f"{n:08d}-5a5a-4b4b-8c8c-000000000000"
        machine.transcript(ended, turn, question(), result("ask"), last, cwd=f"/work/ended-{n}", age=hour * (n + 1))
        seeds.append(ended)

    return {id_: [e["ref"] for e in machine.api.session_events(id_, None)["events"]][-12:] for id_ in seeds}


def systemctl(machine: Machine) -> Callable:
    """Freezes and thaws the fake cgroups. Any other command is a finding, not something to imitate."""

    def run(command: list[str], **_) -> SimpleNamespace:
        *start, verb, unit = command
        if start != ["systemctl", "--user"] or verb not in ("freeze", "thaw"):
            raise AssertionError(f"unexpected command: {command}")
        machine.freeze(unit, on=verb == "freeze")
        return SimpleNamespace(returncode=0, stderr="")

    return run


def read_inboxes(machine: Machine, received: list[dict]) -> None:
    """Take every message, so that no inbox fills up and makes the next sender wait."""

    def serve(server: socket.socket) -> None:
        while True:
            try:
                conn, _ = server.accept()
                with conn, conn.makefile("rb") as f:
                    received.append(json.loads(f.readline()))
            except TimeoutError:
                continue
            except OSError:
                return  # closed

    for server in machine.sockets:
        threading.Thread(target=serve, args=(server,), daemon=True).start()


# -- the app ------------------------------------------------------------------


def seeded(schema: dict, seeds: dict[str, list[str]]) -> dict:
    """The backend's own schema, with examples that exist on this machine."""
    first = next(iter(seeds))
    known = {"session_id": first, "ref": seeds[first][-1], "before": 5000}
    for path in schema["paths"].values():
        for operation in path.values():
            for parameter in operation.get("parameters", ()):
                parameter["example"] = known[parameter["name"]]
    schema["components"]["schemas"]["Note"]["example"] = {"text": "Please commit what you have."}
    schema["x-seeds"] = seeds
    return schema


class Calls:
    """Counts the answers of each route. Anything that matches no route is left out."""

    def __init__(self, app: FastAPI):
        self.app, self.seen = app, {}
        for path, methods in app.openapi()["paths"].items():
            self.seen.update({f"{method.upper()} {path}": Counter() for method in methods})

    async def __call__(self, scope, receive, send) -> None:
        async def count(message: dict) -> None:
            if message["type"] == "http.response.start":
                path = f"{PREFIX}{getattr(scope.get('route'), 'path', '').removeprefix(PREFIX)}"
                route = self.seen.get(f"{scope['method']} {path}")
                if route is not None:
                    route[str(message["status"])] += 1
            await send(message)

        await self.app(scope, receive, count if scope["type"] == "http" else send)


def build(root: Path) -> tuple[Machine, FastAPI]:
    machine = Machine(root, load_api(root))
    check_isolated(machine)  # before the backend is used at all, and again once there is data
    seeds = fill(machine)
    machine.api.subprocess.run = staticmethod(systemctl(machine))
    # Without FastAPI's pages of documentation: the plugin has no pages, and a scanner finds these.
    app = FastAPI(title="Claude Sessions backend over a fake machine", docs_url=None, redoc_url=None)
    app.include_router(machine.api.router, prefix=PREFIX)
    check_isolated(machine)
    seeded(app.openapi(), seeds)  # FastAPI keeps and serves this very object
    return machine, app


def main() -> int:
    import uvicorn

    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--port", type=int, default=0, help="default: any free one")
    parser.add_argument("--report", type=Path, help="write the counts here instead of printing them")
    options = parser.parse_args()

    signal.signal(signal.SIGTERM, signal.default_int_handler)
    root = Path(tempfile.mkdtemp(prefix="cs-dast-"))
    report = options.report and options.report.open("w")  # opened before writing outside is refused
    listener = socket.create_server(("127.0.0.1", options.port))
    blocked: list[str] = []
    received: list[dict] = []
    try:
        machine, app = build(root)
        # Where an untouched copy of the backend would look on this machine.
        real = [value for value in runpy.run_path(str(SOURCE)).values() if isinstance(value, Path)]
        sys.dont_write_bytecode = True
        sys.addaudithook(guard(root, real, blocked))
        read_inboxes(machine, received)
        calls = Calls(app)
        server = uvicorn.Server(uvicorn.Config(calls, log_level="warning", access_log=False))
        print(f"http://127.0.0.1:{listener.getsockname()[1]}", flush=True)
        with contextlib.suppress(KeyboardInterrupt):
            server.run(sockets=[listener])
    finally:
        shutil.rmtree(root)
    sent = calls.seen[f"POST {PREFIX}/sessions/{{session_id}}/message"]["200"]
    outcome = {"calls": calls.seen, "sent": sent, "received": len(received), "blocked": blocked}
    with report or contextlib.nullcontext(sys.stdout) as file:
        json.dump(outcome, file, indent=2)
    return 1 if blocked else 0


if __name__ == "__main__":
    sys.exit(main())
