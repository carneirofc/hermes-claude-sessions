"""What the API answers: always valid JSON, and only what its schema declares."""

import json

import pytest
from conftest import prompt, text, tool

HALF_EMOJI = "\ud83d"


def test_half_an_emoji_in_a_transcript_does_not_break_the_list(machine, client):
    broken = machine.session(name=f"cut {HALF_EMOJI}")
    machine.transcript(broken, prompt(f"cut {HALF_EMOJI}"), text(HALF_EMOJI), tool("Odd", title=HALF_EMOJI))
    machine.transcript("0" * 36, {**text(HALF_EMOJI), "cwd": f"/work/{HALF_EMOJI}"}, age=3600)
    ref = client.get(f"sessions/{broken}/events").json()["events"][0]["ref"]
    assert client.get("sessions").json()["sessions"][0]["name"] == "cut ?"
    assert client.get("finished").json()["sessions"][0]["cwd"] == "/work/?"
    assert client.get(f"sessions/{broken}/detail").status_code == 200
    assert client.get(f"sessions/{broken}/entry", params={"ref": ref}).json()["text"] == "cut ?"


def test_half_an_emoji_can_be_sent(machine, client):
    path, server = machine.inbox()
    session = machine.session(messagingSocketPath=path)
    body, headers = b'{"text": "cut \\ud83d"}', {"content-type": "application/json"}
    assert client.post(f"sessions/{session}/message", content=body, headers=headers).status_code == 200
    conn, _ = server.accept()
    with conn, conn.makefile("rb") as f:
        assert "\ncut ?\n" in json.loads(f.readline())["message"]["content"]


@pytest.mark.parametrize("blank", [" ", "\n\t", "\x1c", "\u00a0\u2003", "\u3000"])
def test_a_blank_message_is_refused_like_any_other_invalid_one(machine, client, blank):
    session = machine.session(messagingSocketPath=machine.inbox()[0])
    answer = client.post(f"sessions/{session}/message", json={"text": blank})
    assert answer.status_code == 422
    assert answer.json()["detail"][0]["loc"] == ["body", "text"]


def test_every_refusal_is_in_the_schema(machine, client):
    declared = {
        (path.rsplit("/", 1)[-1], int(code))
        for path, methods in client.get("http://test/openapi.json").json()["paths"].items()
        for operation in methods.values()
        for code in operation["responses"]
    }
    shared, unknown = machine.session(unit="app-desktop.scope"), "0" * 36
    seen = {(name, client.get(f"sessions/{unknown}/{name}").status_code) for name in ("detail", "events")}
    seen.add(("entry", client.get(f"sessions/{unknown}/entry", params={"ref": "0.0"}).status_code))
    for session in (shared, unknown):
        seen.add(("message", client.post(f"sessions/{session}/message", json={"text": "x"}).status_code))
        seen.update((verb, client.post(f"sessions/{session}/{verb}").status_code) for verb in ("pause", "resume"))
    garbage = {"content": b"\xff\xfe{", "headers": {"content-type": "application/json"}}
    seen.add(("message", client.post(f"sessions/{shared}/message", **garbage).status_code))
    assert {code for _, code in seen} == {400, 404, 409}
    assert seen <= declared
