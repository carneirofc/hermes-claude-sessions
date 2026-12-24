"""Listing, states, detail and finished sessions."""

import fcntl
import json
import os
import tempfile
import time
import uuid
from pathlib import Path

import pytest
from conftest import prompt, result, stamp, text, tool


def only(client) -> dict:
    rows = client.get("sessions").json()["sessions"]
    assert len(rows) == 1
    return rows[0]


def test_v1_fields_are_still_there(machine, client):
    machine.transcript(machine.session(), text("hi"))
    row = only(client)
    v1 = {"id", "name", "cwd", "status", "startedAt", "lastActivity", "canPause", "build"}
    assert v1 <= row.keys()
    assert (row["name"], row["status"], row["canPause"], row["build"]) == ("demo", "busy", True, None)


def test_a_reused_pid_or_bad_id_is_not_a_session(machine, client):
    machine.session(start="another process")
    machine.session(sessionId="../../../etc/passwd")
    (machine.root / "claude/sessions/broken.json").write_text("{")
    assert client.get("sessions").json()["sessions"] == []


@pytest.mark.parametrize(
    ("name", "args", "state"),
    [
        ("Read", {"file_path": "/a/b.py"}, "reading"),
        ("mcp__docs__query-docs", {"query": "x"}, "reading"),
        ("mcp__docs__budget_update", {"query": "x"}, "working"),
        ("Edit", {"file_path": "/a/b.py"}, "editing"),
        ("Bash", {"command": "ls -la"}, "running"),
        ("Bash", {"command": "cd app && CI=1 pnpm run build:web"}, "building"),
        ("Bash", {"command": "cargo build --release"}, "building"),
        ("Bash", {"command": "git commit -m 'make build faster'"}, "running"),
        ("Agent", {"description": "Look around"}, "working"),
        ("AskUserQuestion", {}, "waiting"),
    ],
)
def test_state_follows_the_open_tool(machine, client, name, args, state):
    machine.transcript(machine.session(), prompt("go"), tool(name, **args))
    row = only(client)
    assert row["state"] == state
    assert row["activity"]["tool"] == name
    assert row["activity"]["running"] is True


def test_a_finished_tool_is_shown_briefly_and_never_as_running(machine, client):
    session = machine.session()
    machine.transcript(session, tool("Read", file_path="/a"), result())
    row = only(client)
    assert (row["state"], row["activity"]["running"]) == ("reading", False)
    started, ended = {"timestamp": stamp(60)}, {"timestamp": stamp(50)}
    machine.transcript(session, tool("Edit", "t2") | started, result("t2") | ended)
    row = only(client)
    assert (row["state"], row["activity"]) == ("working", None)


def test_calls_made_together_are_timed_from_their_real_start(machine, client):
    session = machine.session()

    def started(call, ago):
        return {"type": "call-started", "toolUseId": call, "timestamp": stamp(ago)}

    calls = [{**tool("Bash", call=c, description=c), "timestamp": stamp(900)} for c in ("one", "two", "three")]
    # The first note comes before its call, as in real transcripts.
    machine.transcript(session, started("one", 899), *calls, result("one"), started("two", 10))
    row = only(client)
    assert (row["activity"]["what"], row["activity"]["parallel"]) == ("two", 2)
    assert 9_000 < time.time() * 1000 - row["since"] < 15_000


def test_an_answered_question_is_not_waiting(machine, client):
    machine.transcript(machine.session(), tool("AskUserQuestion"), result())
    assert only(client)["state"] == "working"


def test_waiting_status_carries_its_reason(machine, client):
    machine.session(status="waiting", waitingFor="permission to run Bash")
    row = only(client)
    assert (row["state"], row["waitingFor"]) == ("waiting", "permission to run Bash")


def test_idle_then_asleep(machine, client):
    quiet = int((time.time() - 3600) * 1000)
    session = machine.session(status="idle", statusUpdatedAt=quiet)
    machine.transcript(session, text("done"))
    assert only(client)["state"] == "idle"
    path = machine.transcript(session, text("done"), age=3600)
    assert path.exists() and only(client)["state"] == "asleep"


def test_interrupted_tools_do_not_linger(machine, client):
    machine.transcript(machine.session(), tool("Bash", command="sleep 99"), prompt("stop, do this instead"))
    assert only(client)["activity"] is None


def test_api_error_shows_until_something_new_happens(machine, client):
    session = machine.session(status="idle")
    machine.transcript(session, {**text("API Error: overloaded"), "isApiErrorMessage": True})
    row = only(client)
    assert (row["state"], row["error"]) == ("error", "API Error: overloaded")
    machine.transcript(session, prompt("try again"))
    assert only(client)["state"] == "idle"


def test_paused_wins_over_everything(machine, client):
    machine.transcript(machine.session(), tool("Bash", command="make"))
    machine.freeze()
    row = only(client)
    assert (row["state"], row["status"], row["since"]) == ("paused", "paused", None)


def test_unmanaged_unit_can_not_be_paused(machine, client):
    machine.session(unit="app-desktop.scope")
    machine.freeze("app-desktop.scope")
    row = only(client)
    assert (row["canPause"], row["state"]) == (False, "working")


def test_facts_model_branch_context(machine, client):
    usage = {"input_tokens": 5, "cache_creation_input_tokens": 1000, "cache_read_input_tokens": 40000}
    session = machine.session()
    machine.transcript(session, {**text("x", model="model-a", usage=usage), "gitBranch": "feat/faces"})
    row = only(client)
    assert (row["model"], row["branch"], row["contextTokens"]) == ("model-a", "feat/faces", 41005)
    compact = {"type": "system", "subtype": "compact_boundary", "compactMetadata": {"postTokens": 900}}
    machine.transcript(session, compact)
    assert only(client)["contextTokens"] == 900


def test_missing_transcript_claims_nothing(machine, client):
    machine.session()
    row = only(client)
    assert row["state"] == "working"
    assert [row[k] for k in ("model", "branch", "contextTokens", "todos", "activity")] == [None] * 5


# -- build lock --------------------------------------------------------------


def lock_file(machine) -> str:
    path = machine.root / "build.lock"
    path.write_text("")
    return str(path)


def test_build_lock_is_off_by_default(machine, client):
    machine.session()
    inode = os.stat(lock_file(machine)).st_ino
    (machine.root / "proc/locks").write_text(f"1: FLOCK  ADVISORY  WRITE {machine.pid} 00:1f:{inode} 0 EOF\n")
    assert only(client)["build"] is None


def test_build_lock_holder_and_queue(machine, client):
    path = lock_file(machine)
    (machine.root / "settings.json").write_text(json.dumps({"build_lock": path}))
    first = machine.session(unit="cc-one.service")
    holder = machine.pid
    second = machine.session(unit="cc-two.service")
    inode = os.stat(path).st_ino
    (machine.root / "proc/locks").write_text(
        f"1: FLOCK  ADVISORY  WRITE {holder} 00:1f:{inode} 0 EOF\n"
        f"1: -> FLOCK  ADVISORY  WRITE {machine.pid} 00:1f:{inode} 0 EOF\n"
    )
    rows = {r["id"]: r for r in client.get("sessions").json()["sessions"]}
    assert (rows[first]["build"], rows[first]["state"]) == ("building", "building")
    assert (rows[second]["build"], rows[second]["state"]) == ("queued", "queued")


def test_build_lock_taken_through_a_helper(machine, client):
    path = lock_file(machine)
    (machine.root / "settings.json").write_text(json.dumps({"build_lock": path}))
    machine.session()
    proc = machine.root / "proc" / str(machine.pid)
    (proc / "fd/9").symlink_to(path)
    (proc / "fdinfo/9").write_text("lock:\t1: FLOCK ADVISORY WRITE\n")
    (machine.root / "proc/locks").write_text(f"1: FLOCK ADVISORY WRITE 99999 00:1f:{os.stat(path).st_ino} 0 EOF\n")
    assert only(client)["build"] == "building"


@pytest.mark.parametrize("folder", [None, Path(__file__).parent], ids=["temp", "checkout"])
def test_build_lock_is_told_apart_by_its_device(machine, client, folder):
    """With a real lock and the real /proc, because btrfs gives stat another device than /proc/locks.

    The checkout may be on another file system than the temporary folder.
    """
    machine.session()
    (machine.root / "proc/self").symlink_to("/proc/self")
    with tempfile.NamedTemporaryFile(dir=folder, prefix=".lock-") as file:
        fcntl.flock(file, fcntl.LOCK_EX)
        (machine.root / "settings.json").write_text(json.dumps({"build_lock": file.name}))
        inode = os.stat(file.name).st_ino
        real = next(
            line
            for line in Path("/proc/locks").read_text().splitlines()
            if f" {os.getpid()} " in line and f":{inode} " in line
        )
        mine = real.replace(f" {os.getpid()} ", f" {machine.pid} ")
        (machine.root / "proc/locks").write_text(mine + "\n")
        assert only(client)["build"] == "building"
        device = mine.split()[5].rsplit(":", 1)[0]
        (machine.root / "proc/locks").write_text(mine.replace(f" {device}:", " fe:fe:") + "\n")
        assert only(client)["build"] is None


def test_build_lock_on_an_unknown_device_still_counts(machine, client):
    """Without mount data the inode has to do: a wrong "not building" is worse than a wrong "building"."""
    path = lock_file(machine)
    (machine.root / "settings.json").write_text(json.dumps({"build_lock": path}))
    machine.session()
    (machine.root / "proc/self").mkdir()
    (machine.root / "proc/self/mountinfo").write_text("garbage\n")
    (machine.root / "proc/locks").write_text(
        f"1: FLOCK ADVISORY WRITE {machine.pid} 00:1f:{os.stat(path).st_ino} 0 EOF\n"
    )
    assert only(client)["build"] == "building"


def test_broken_settings_are_reported(machine, client):
    (machine.root / "settings.json").write_text("[")
    assert "settings.json" in client.get("sessions").json()["warning"]


# -- detail ------------------------------------------------------------------


def test_todos_come_from_the_task_folder(machine, client):
    session = machine.session()
    folder = machine.root / "claude/tasks" / session
    folder.mkdir(parents=True)
    for n, status in ((10, "pending"), (2, "completed"), (3, "deleted")):
        (folder / f"{n}.json").write_text(json.dumps({"id": str(n), "subject": f"Task {n}", "status": status}))
    assert [t["text"] for t in client.get(f"sessions/{session}/detail").json()["todos"]] == ["Task 2", "Task 10"]
    assert only(client)["todos"] == {"done": 1, "total": 2}


def test_todos_fall_back_to_the_transcript(machine, client):
    session = machine.session()
    todos = [{"content": "Draw", "status": "in_progress", "activeForm": "Drawing"}]
    machine.transcript(session, tool("TodoWrite", todos=todos))
    assert client.get(f"sessions/{session}/detail").json()["todos"] == [
        {"text": "Draw", "status": "in_progress", "active": "Drawing"}
    ]


def test_subagents(machine, client):
    session = machine.session()
    folder = machine.transcript(session, text("x")).with_suffix("") / "subagents"
    folder.mkdir(parents=True)
    for name, finished in (("agent-a", False), ("agent-b", True)):
        (folder / f"{name}.meta.json").write_text(
            json.dumps({"agentType": "Explore", "description": f"Look at {name}", "finished": finished})
        )
        (folder / f"{name}.jsonl").write_text(
            json.dumps({"isSidechain": True, "timestamp": stamp(), **tool("Grep", pattern="needle")}) + "\n"
        )
    agents = {a["id"]: a for a in client.get(f"sessions/{session}/detail").json()["subagents"]}
    assert (agents["agent-a"]["state"], agents["agent-a"]["activity"]["what"]) == ("reading", "needle")
    assert (agents["agent-b"]["running"], agents["agent-b"]["state"]) == (False, "finished")
    assert only(client)["subagents"] == 1


# -- finished ----------------------------------------------------------------


def test_finished_sessions_are_recent_and_not_running(machine, client):
    running = machine.session()
    machine.transcript(running, text("x"), age=600)
    recent, old, fresh, empty = (str(uuid.uuid4()) for _ in range(4))
    machine.transcript(recent, text("bye"), {"type": "custom-title", "customTitle": "Tidy the shed"}, age=600)
    machine.transcript(old, text("x"), age=72 * 3600)
    machine.transcript(fresh, text("x"))
    machine.transcript(empty, prompt("nobody answered"), age=600)
    rows = client.get("finished").json()["sessions"]
    assert [(r["id"], r["name"], r["state"]) for r in rows] == [(recent, "Tidy the shed", "finished")]
    assert not rows[0]["canPause"] and not rows[0]["canMessage"]
    (machine.root / "settings.json").write_text('{"finished_hours": 100, "finished_limit": 1}')
    assert len(client.get("finished").json()["sessions"]) == 1


def test_the_finished_list_says_when_it_was_cut(machine, client):
    def finished(limit: int) -> tuple[int, bool]:
        (machine.root / "settings.json").write_text(json.dumps({"finished_limit": limit}))
        answer = client.get("finished").json()
        return len(answer["sessions"]), answer["cut"]

    assert finished(3) == (0, False)
    for n in range(3):
        machine.transcript(str(uuid.uuid4()), text("bye"), age=600 + n)
    machine.transcript(str(uuid.uuid4()), text("too old"), age=72 * 3600)
    # Nobody answered here, so it would not be listed either way.
    machine.transcript(str(uuid.uuid4()), prompt("hello?"), age=900)
    assert finished(3) == (3, False)
    assert finished(2) == (2, True)


def test_a_search_that_gave_up_counts_as_cut(machine, client):
    (machine.root / "settings.json").write_text('{"finished_limit": 1}')
    for n in range(4):
        machine.transcript(str(uuid.uuid4()), prompt("hello?"), age=600 + n)
    assert client.get("finished").json()["cut"] is True


def test_finished_sessions_can_be_read_but_not_acted_on(machine, client):
    session = str(uuid.uuid4())
    machine.transcript(session, text("bye"), age=600)
    assert client.get(f"sessions/{session}/events").json()["events"][0]["text"] == "bye"
    assert client.get(f"sessions/{session}/detail").json()["running"] is False
    assert client.post(f"sessions/{session}/message", json={"text": "hi"}).status_code == 404
    assert client.post(f"sessions/{session}/pause").status_code == 404
