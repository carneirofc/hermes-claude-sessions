"""The feed: kinds, paging, expansion, bounded reads and hostile IDs."""

import json
import uuid

import pytest
from conftest import prompt, stamp, text, tool

PEER = '<cross-session-message from-name="x">\nhello there\n</cross-session-message>'


def test_kinds(machine, client):
    session = machine.session()
    queued = {"type": "queued_command", "prompt": [{"type": "text", "text": "also this"}], "origin": {"kind": "human"}}
    notice = {"type": "queued_command", "prompt": "task ended", "origin": {"kind": "task-notification"}}
    machine.transcript(
        session,
        prompt("please start"),
        prompt("<command-name>/clear</command-name>"),
        prompt(PEER),
        {"type": "attachment", "attachment": {"type": "queued_command", "prompt": PEER}},
        {"type": "attachment", "attachment": queued},
        {"type": "attachment", "attachment": notice},
        {**prompt("summary"), "isCompactSummary": True},
        {**text("side"), "isSidechain": True},
        text("on it"),
        tool("Bash", description="List files", command="ls"),
        {**text("API Error"), "isApiErrorMessage": True},
    )
    events = client.get(f"sessions/{session}/events").json()["events"]
    assert [(e["kind"], e["text"]) for e in events] == [
        ("prompt", "please start"),
        ("note", "hello there"),
        ("note", "hello there"),
        ("prompt", "also this"),
        ("text", "on it"),
        ("tool", "Bash  List files"),
        ("error", "API Error"),
    ]


def test_paging_walks_the_whole_file_once(machine, client):
    session = machine.session()
    machine.transcript(session, *(text(f"line {n}") for n in range(200)))
    seen, before, pages = [], None, 0
    while True:
        page = client.get(f"sessions/{session}/events", params={} if before is None else {"before": before}).json()
        seen = [e["text"] for e in page["events"]] + seen
        before, pages = page["older"], pages + 1
        if before is None:
            break
    assert seen == [f"line {n}" for n in range(200)]
    assert pages == 3


def test_paging_steps_over_a_huge_line(machine, client):
    session = machine.session()
    blob = {"type": "user", "message": {"content": [{"type": "tool_result", "content": "x" * 2_000_000}]}}
    machine.transcript(session, text("before"), blob)
    before, seen = None, []
    for _ in range(10):
        page = client.get(f"sessions/{session}/events", params={} if before is None else {"before": before}).json()
        seen += [e["text"] for e in page["events"]]
        before = page["older"]
        if before is None:
            break
    assert seen == ["before"]


def test_expanding_an_entry(machine, client):
    session = machine.session()
    machine.transcript(session, text("short"), text("y" * 9000), tool("Bash", description="Hi", command="echo hi"))
    short, long, call = client.get(f"sessions/{session}/events").json()["events"]
    assert (short["more"], long["more"], len(long["text"])) == (False, True, 4000)
    full = client.get(f"sessions/{session}/entry", params={"ref": long["ref"]}).json()
    assert (len(full["text"]), full["truncated"]) == (9000, False)
    assert '"command": "echo hi"' in client.get(f"sessions/{session}/entry", params={"ref": call["ref"]}).json()["text"]


@pytest.mark.parametrize("ref", ["3.0", "999999.0", "-1.0", "0", "0.0/../x", "0.9"])
def test_bad_refs(machine, client, ref):
    session = machine.session()
    machine.transcript(session, text("short"))
    assert client.get(f"sessions/{session}/entry", params={"ref": ref}).status_code in (404, 422)


@pytest.mark.parametrize(
    "session_id", ["..%2F..%2Fsecret", "*", "-" * 35, "/" * 36, "%2e%2e%2f" * 12, "g" * 36, str(uuid.uuid4()) + "%0a"]
)
@pytest.mark.parametrize("route", ["events", "detail", "entry?ref=0.0"])
def test_no_path_traversal(machine, client, session_id, route):
    (machine.root / "claude/secret.jsonl").write_text(json.dumps(text("secret")) + "\n")
    assert client.get(f"sessions/{session_id}/{route}").status_code == 404


def test_symlink_out_of_projects_is_not_followed(machine, client):
    session = str(uuid.uuid4())
    outside = machine.root / "outside.jsonl"
    outside.write_text(json.dumps(text("secret")) + "\n")
    folder = machine.root / "claude/projects/-work-demo"
    folder.mkdir()
    (folder / f"{session}.jsonl").symlink_to(outside)
    assert client.get(f"sessions/{session}/events").status_code == 404


def test_only_appended_bytes_are_read(machine):
    api, session = machine.api, machine.session()
    path = machine.transcript(session, *(text("z" * 1000) for _ in range(2000)))
    digest = api._digest(path)
    assert digest.offset == path.stat().st_size > api.TAIL_BYTES
    taken = []
    digest._take = taken.append
    api._digest(path)
    assert taken == []
    machine.transcript(session, text("one more"))
    api._digest(path)
    assert len(taken) == 1


def test_half_written_lines_wait_for_the_rest(machine):
    api, session = machine.api, machine.session()
    path = machine.transcript(session, text("first"))
    line = json.dumps({**tool("Read", file_path="/a"), "timestamp": stamp()})
    with path.open("a") as f:
        f.write(line[:40])
    assert not api._digest(path).pending
    with path.open("a") as f:
        f.write(line[40:] + "\n")
    assert len(api._digest(path).pending) == 1


def test_a_replaced_or_truncated_file_starts_over(machine):
    api, session = machine.api, machine.session()
    path = machine.transcript(session, tool("Read", file_path="/a"), {**text("x"), "gitBranch": "a"})
    assert api._digest(path).branch == "a"
    path.write_text(json.dumps(text("y")) + "\n")
    assert api._digest(path).branch is None


def summary(machine, client, name="mcp__desk__do_it", **args) -> str:
    session = machine.session()
    machine.transcript(session, tool(name, **args))
    return client.get(f"sessions/{session}/events").json()["events"][0]["summary"]


def test_tool_and_summary_are_sent_apart_and_together(machine, client):
    session = machine.session()
    machine.transcript(session, tool("mcp__desk__update_plan", title="Tidy up"), tool("Mystery", "t2"), text("done"))
    plan, bare, said = client.get(f"sessions/{session}/events").json()["events"]
    assert (plan["tool"], plan["summary"]) == ("mcp__desk__update_plan", "Tidy up")
    assert plan["text"] == "mcp__desk__update_plan  Tidy up", "what an older pane shows"
    assert (bare["tool"], bare["summary"], bare["text"]) == ("Mystery", "", "Mystery")
    assert "tool" not in said


@pytest.mark.parametrize(
    ("args", "expected"),
    [
        ({"items": [1], "title": "Tidy the shed"}, "Tidy the shed"),
        ({"task_id": "b71", "limit": 3}, "b71"),
        ({"prompt": "Look at  the\nroof"}, "Look at the roof"),
        ({"libraryName": "Example.js"}, "Example.js"),
        ({"issue_title": "Leaky tap"}, "Leaky tap"),
        ({"name": "x", "query": "tide"}, "tide"),
        ({"title": {"a": 1}, "name": ["x"]}, ""),
        ({"count": 3, "flag": True}, ""),
        ({"text": "typed into a form", "value": "abc", "content": "long"}, ""),
        ({}, ""),
    ],
)
def test_a_tool_without_a_known_field_falls_back_to_a_short_name(machine, client, args, expected):
    assert summary(machine, client, **args) == expected


@pytest.mark.parametrize(
    "key",
    [
        "token",
        "api_key",
        "apiKey",
        "password",
        "secret_name",
        "auth_id",
        "tokenId",
        "authTitle",
        "credential_name",
        "cookie_name",
        "PASSPHRASE",
        "private_key_id",
        "pwd_prompt",
        "session_token_name",
        "bearerName",
    ],
)
def test_a_summary_never_shows_a_field_named_like_a_secret(machine, client, key):
    assert summary(machine, client, **{key: "hunter2"}) == ""
    assert summary(machine, client, **{key: "hunter2", "title": "Sign in"}) == "Sign in"


def test_a_long_fallback_is_cut_visibly(machine, client):
    line = summary(machine, client, prompt="word " * 200)
    assert len(line) <= 120 and line.endswith("…")
