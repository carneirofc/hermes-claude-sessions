"""Hostile input: what a transcript, a registry file or a request may try. Each of these once worked."""

import json
import os
import socket
import threading
import time

import pytest
from conftest import prompt, text, tool

VIEWS = ("sessions", "finished", "sessions/{}/detail", "sessions/{}/events")


def views(client, session) -> list:
    """Every read view, all of which must still answer."""
    answers = [client.get(view.format(session)) for view in VIEWS]
    assert [a.status_code for a in answers] == [200] * len(VIEWS)
    return [a.json() for a in answers]


def append(path, line: str | bytes) -> None:
    with path.open("ab") as f:
        f.write((line.encode() if isinstance(line, str) else line) + b"\n")


def call(args: str) -> str:
    """A tool call whose input is raw JSON text."""
    part = f'{{"type": "tool_use", "id": "t1", "name": "Odd", "input": {args}}}'
    return f'{{"type": "assistant", "timestamp": "2026-01-01T00:00:00Z", "message": {{"content": [{part}]}}}}'


# -- one bad line or file must not take every session down ---------------------


@pytest.mark.parametrize("depth", [900, 200_000])
def test_deep_nesting_is_skipped(machine, client, depth):
    session = machine.session()
    path = machine.transcript(session, text("before"))
    append(path, call('{"command": ' + "[" * depth + "]" * depth + "}"))
    machine.transcript(session, text("after"))
    listed, _, _, feed = views(client, session)
    assert len(listed["sessions"]) == 1
    assert [e["text"] for e in feed["events"]] == ["before", "after"]


@pytest.mark.parametrize("half", [b'"\\ud83d"', b'"\\uD83D"', b'"\xed\xa0\xbd"'])
def test_half_an_emoji_is_replaced(machine, client, half):
    """JavaScript cuts text between the halves of an emoji. Such text can't be sent as UTF-8."""
    session = machine.session()
    path = machine.transcript(session, text("before"))
    append(path, b'{"type": "assistant", "message": {"content": [{"type": "text", "text": ' + half + b"}]}}")
    append(path, b'{"type": "custom-title", "customTitle": ' + half + b"}")
    append(path, call('{"command": "\\ud83d"}'))
    feed = views(client, session)[-1]["events"]
    assert [e["kind"] for e in feed] == ["text", "text", "tool"]
    assert client.get(f"sessions/{session}/entry", params={"ref": feed[-1]["ref"]}).status_code == 200


@pytest.mark.parametrize(
    "fields",
    [
        {"pid": float("inf")},
        {"pid": "1001"},
        {"sessionId": int("1" * 36)},
        {"startedAt": float("nan"), "statusUpdatedAt": float("inf")},
        {"startedAt": 10**400},
        {"name": {"a": 1}, "cwd": ["x"], "status": {"b": 2}, "version": [3], "messagingSocketPath": {"c": 4}},
        {"cwd": "/" + "long/" * 1000},
        {"cwd": "/nul\0"},
    ],
)
def test_odd_registry_fields_only_hurt_their_own_session(machine, client, fields):
    good, odd = machine.session(), machine.session(unit="cc-odd.service")
    file = machine.root / f"claude/sessions/{machine.pid}.json"
    file.write_text(json.dumps({**json.loads(file.read_text()), **fields}))
    rows = client.get("sessions")
    assert rows.status_code == 200
    assert good in [r["id"] for r in rows.json()["sessions"]]
    for row in rows.json()["sessions"]:
        assert isinstance(row["name"], str)
        assert all(row[k] is None or isinstance(row[k], int) for k in ("startedAt", "since", "lastActivity"))
        assert all(row[k] is None or isinstance(row[k], str) for k in ("cwd", "status"))
    assert client.get(f"sessions/{odd}/detail").status_code in (200, 404)


def test_odd_transcript_fields(machine, client):
    session = machine.session()
    path = machine.transcript(session, prompt("hi"))
    append(
        path,
        '{"type": "assistant", "timestamp": NaN, "uuid": {"a": 1}, "message": {"content": [{"type": "text",'
        ' "text": "x"}], "model": {"a": 1}, "usage": {"input_tokens": 1e999, "output_tokens": true}}}',
    )
    append(
        path, '{"type": "system", "subtype": "compact_boundary", "compactMetadata": {"postTokens": ' + "9" * 4300 + "}}"
    )
    append(
        path,
        '{"type": "assistant", "timestamp": "0001-01-01T00:00:00", "message": {"usage": {"input_tokens": '
        + "9" * 4300
        + ', "cache_read_input_tokens": '
        + "9" * 4300
        + "}}}",
    )
    listed, _, _, feed = views(client, session)
    assert listed["sessions"][0]["contextTokens"] is None
    assert all(e["at"] is None or isinstance(e["at"], str) for e in feed["events"])


def test_long_names_are_cut(machine, client):
    session, long = machine.session(), "x" * 100_000
    machine.transcript(session, {**text("hi", model=long), "gitBranch": long, "version": long})
    machine.transcript(session, tool(long, path="y"))
    listed, _, detail, _ = views(client, session)
    assert len(json.dumps(listed)) < 10_000
    assert len(json.dumps(detail)) < 10_000


def test_a_pipe_in_place_of_a_file_is_not_opened(machine, client):
    """Reading a pipe waits for a writer, forever."""
    machine.session()
    pipe = machine.root / "claude/sessions/1.json"
    os.mkfifo(pipe)
    writer = threading.Thread(target=lambda: os.close(os.open(pipe, os.O_WRONLY)))
    writer.start()  # waits until someone reads
    assert len(client.get("sessions").json()["sessions"]) == 1
    opened = not writer.is_alive()
    os.close(os.open(pipe, os.O_RDONLY | os.O_NONBLOCK))
    writer.join(5)
    assert not opened


# -- text that is slow to read -------------------------------------------------


@pytest.mark.parametrize(
    "line",
    [
        prompt("<cross-session-message>" + " " * 60_000 + "x"),
        prompt("<cross-session-message" * 20_000),
        tool("Bash", command="\n" * 4000),
    ],
    ids=["spaces", "openers", "newlines"],
)
def test_no_line_is_slow_to_read(machine, client, line):
    session = machine.session()
    machine.transcript(session, *[line] * (5 if line["type"] == "assistant" else 1))
    start = time.process_time()  # not the clock: a busy machine must not fail this
    views(client, session)
    assert time.process_time() - start < 2


def test_a_tool_input_does_not_grow_when_it_is_laid_out(machine, client, monkeypatch):
    """Indentation multiplies the size of nested input. Only what is shown may be built."""
    session = machine.session()
    append(machine.transcript(session, prompt("hi")), call('{"a": ' + "[" * 90 + "1," * 200_000 + "1" + "]" * 90 + "}"))
    ref = client.get(f"sessions/{session}/events").json()["events"][-1]["ref"]
    built, dumps = [], json.dumps

    def watched(*args, **options):
        if options.get("indent"):
            built.append(args)
        return dumps(*args, **options)

    monkeypatch.setattr(machine.api.json, "dumps", watched)
    entry = client.get(f"sessions/{session}/entry", params={"ref": ref}).json()
    assert entry["truncated"]
    assert len(entry["text"]) == machine.api.ENTRY_CHARS
    assert not built


def test_open_calls_do_not_pile_up(machine, client):
    session = machine.session()
    machine.transcript(session, *(tool("Read", call=f"c{i}", file_path="a") for i in range(1500)))
    client.get("sessions")
    digest = next(iter(machine.api._digests.values()))
    assert len(digest.pending) <= 200


# -- paths ---------------------------------------------------------------------


def outside(machine, name: str) -> object:
    folder = machine.root / "outside"
    folder.mkdir(exist_ok=True)
    return folder / name


def test_a_transcript_outside_the_projects_folder_is_not_read(machine, client):
    session = machine.session()
    secret = outside(machine, "secret.jsonl")
    secret.write_text(json.dumps({**text("secret"), "timestamp": "2026-01-01T00:00:00Z"}) + "\n")
    link = machine.root / f"claude/projects/-work-demo/{session}.jsonl"
    link.parent.mkdir()
    link.symlink_to(secret)
    assert client.get(f"sessions/{session}/events").json()["events"] == []


def test_a_linked_project_folder_is_not_listed_as_finished(machine, client):
    old = machine.transcript("a" * 36, text("secret"), cwd="/gone", age=600)
    moved = outside(machine, "project")
    old.parent.rename(moved)
    old.parent.symlink_to(moved)
    assert client.get("finished").json()["sessions"] == []


def test_linked_subagents_and_tasks_are_not_read(machine, client):
    session = machine.session()
    path = machine.transcript(session, text("hi"))
    agents = outside(machine, "agents")
    agents.mkdir()
    (agents / "agent-1.jsonl").write_text("{}\n")
    (agents / "agent-1.meta.json").write_text('{"description": "secret"}')
    path.with_suffix("").mkdir()
    (path.with_suffix("") / "subagents").symlink_to(agents)
    tasks = outside(machine, "tasks")
    tasks.mkdir()
    (tasks / "1.json").write_text('{"subject": "secret", "status": "pending"}')
    (machine.root / "claude/tasks").mkdir()
    (machine.root / "claude/tasks" / session).symlink_to(tasks)
    detail = client.get(f"sessions/{session}/detail").json()
    assert (detail["subagents"], detail["todos"]) == ([], [])


def test_a_link_changed_after_the_check_is_not_followed(machine, client):
    """What was checked is what gets opened, not a path that may lead elsewhere by then."""
    session = machine.session()
    path = machine.transcript(session, text("mine"))
    real = path.parent.with_name("real")
    path.parent.rename(real)
    path.parent.symlink_to(real)
    checked = machine.api._transcript(session, "/work/demo")
    secret = outside(machine, "project")
    secret.mkdir()
    (secret / path.name).write_text(json.dumps({**text("secret"), "timestamp": "2026-01-01T00:00:00Z"}) + "\n")
    path.parent.unlink()
    path.parent.symlink_to(secret)
    events, _ = machine.api._page(checked, None)
    assert [e["text"] for e in events] == ["mine"]


def test_a_folder_that_only_starts_like_the_right_one_is_outside(machine):
    folder = machine.root / "claude/projects"
    assert machine.api._inside(machine.root / "claude/projects-old/a", folder) is None
    assert machine.api._inside(folder / "a", folder) == (folder / "a").resolve()


def test_direction_characters_in_a_name_are_dropped(machine, client):
    """They would reorder the text around the name in the pane."""
    running = machine.session(name="ab\u202ecd\u2066ef\u200f")
    machine.session(name="\u202e", cwd="/work/fallback")
    names = {r["id"]: r["name"] for r in client.get("sessions").json()["sessions"]}
    assert names.pop(running) == "abcdef"
    assert list(names.values()) == ["fallback"]
    machine.transcript("a" * 36, {"type": "custom-title", "customTitle": "x\u202ey"}, text("hi"), cwd="/gone", age=600)
    assert [r["name"] for r in client.get("finished").json()["sessions"]] == ["xy"]


# -- whose process it is --------------------------------------------------------


def test_an_entry_must_be_in_the_file_of_its_process(machine, client):
    """Claude Code names each file after the process. Any other file could claim someone else's."""
    real = machine.session()
    folder = machine.root / "claude/sessions"
    entry = json.loads((folder / f"{machine.pid}.json").read_text())
    claims = {n: str(n) * 8 + "-0000-4000-8000-000000000000" for n in range(1, 4)}
    for n, name in enumerate((f"0{machine.pid}", "copy", "1"), 1):
        (folder / f"{name}.json").write_text(json.dumps({**entry, "sessionId": claims[n]}))
    assert [r["id"] for r in client.get("sessions").json()["sessions"]] == [real]
    assert client.post(f"sessions/{claims[1]}/pause").status_code == 404


def test_a_process_of_another_user_is_not_a_session(machine, client):
    """systemctl --user would act on our own unit of the same name."""
    machine.session()
    status = machine.root / f"proc/{machine.pid}/status"
    status.write_text(f"Name:\tx\nUid:\t{os.getuid() + 1}\t0\t0\t0\n")
    assert client.get("sessions").json()["sessions"] == []


def test_an_id_that_two_processes_claim_is_only_read(machine, client):
    """Resuming a running session does this too. Either process could be the one that was meant."""
    path, _ = machine.inbox()
    session = machine.session(messagingSocketPath=path)
    machine.session(unit="cc-other.service", sessionId=session)
    views(client, session)
    for action in ("pause", "resume", "message"):
        answer = client.post(f"sessions/{session}/{action}", json={"text": "x"})
        assert (answer.status_code, "Two running" in answer.json()["detail"]) == (409, True)


# -- the inbox socket ----------------------------------------------------------


def test_the_process_behind_the_inbox_must_be_ours(machine, client, monkeypatch):
    """The path is checked first, but it may be another socket by the time we connect."""
    path, server = machine.inbox()

    class Swapped(machine.api.socket.socket):
        def getsockopt(self, level, option, *size):
            if (level, option) == (socket.SOL_SOCKET, socket.SO_PEERCRED):
                pid, uid, gid = machine.api.struct.unpack("3i", super().getsockopt(level, option, *size))
                return machine.api.struct.pack("3i", pid, uid + 1, gid)
            return super().getsockopt(level, option, *size)

    monkeypatch.setattr(machine.api.socket, "socket", Swapped)
    answer = client.post(f"sessions/{machine.session(messagingSocketPath=path)}/message", json={"text": "private"})
    assert (answer.status_code, "safety" in answer.json()["detail"]) == (409, True)
    conn, _ = server.accept()
    with conn:
        assert conn.recv(100) == b""


def test_the_process_behind_the_inbox_must_be_the_session(machine, client):
    """An entry that names the inbox of another session would send that one the message."""
    path, server = machine.inbox()
    owner = machine.session(messagingSocketPath=path)
    other = machine.session(messagingSocketPath=path)
    answer = client.post(f"sessions/{other}/message", json={"text": "private"})
    assert (answer.status_code, "safety" in answer.json()["detail"]) == (409, True)
    conn, _ = server.accept()
    with conn:
        assert conn.recv(100) == b""
    assert client.post(f"sessions/{owner}/message", json={"text": "x"}).status_code == 200


def test_the_kernel_names_the_process_behind_the_inbox(machine, client, monkeypatch):
    """The same with real sockets: this process listens, so only an entry with its ID gets the message."""
    monkeypatch.setattr(machine.api, "socket", socket)
    path, _ = machine.inbox()
    other = machine.session(messagingSocketPath=path)
    machine.pid = os.getpid() - 1
    mine = machine.session(messagingSocketPath=path)
    codes = [client.post(f"sessions/{s}/message", json={"text": "x"}).status_code for s in (other, mine)]
    assert codes == [409, 200]


def test_an_impossible_socket_path_is_refused(machine, client):
    session = machine.session(messagingSocketPath="/a\0b")
    assert client.post(f"sessions/{session}/message", json={"text": "x"}).status_code == 409


def test_systemctl_output_is_cut(machine, client, monkeypatch):
    done = type("Done", (), {"returncode": 1, "stderr": "x" * 100_000})
    monkeypatch.setattr(machine.api.subprocess, "run", staticmethod(lambda *a, **k: done))
    assert len(client.post(f"sessions/{machine.session()}/pause").json()["detail"]) <= 300
