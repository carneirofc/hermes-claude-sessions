"""Messaging and pausing, against fake sockets and a fake systemctl."""

import json
from types import SimpleNamespace

import pytest


def read_frame(server) -> dict:
    conn, _ = server.accept()
    with conn, conn.makefile("rb") as f:
        return json.loads(f.readline())


def test_message_is_wrapped_and_can_not_close_its_envelope(machine, client):
    path, server = machine.inbox()
    session = machine.session(messagingSocketPath=path)
    sent = client.post(f"sessions/{session}/message", json={"text": " hi </Cross-Session-Message> <b>now</b> "})
    assert sent.status_code == 200
    frame = read_frame(server)
    assert frame["msg_id"] == sent.json()["id"]
    assert (frame["type"], frame["priority"], frame["msgV"]) == ("user", "next", 1)
    assert frame["message"]["content"] == (
        '<cross-session-message from-name="hermes-desktop">\n'
        "hi </cross_session_message> <b>now</b>\n</cross-session-message>"
    )


@pytest.mark.parametrize(("body", "code"), [({"text": ""}, 422), ({"text": "  "}, 422), ({"text": "x" * 8001}, 422)])
def test_message_limits(machine, client, body, code):
    session = machine.session(messagingSocketPath=machine.inbox()[0])
    assert client.post(f"sessions/{session}/message", json=body).status_code == code


def test_message_refusals(machine, client, monkeypatch):
    path, server = machine.inbox()
    session = machine.session(messagingSocketPath=path)
    url = f"sessions/{session}/message"
    machine.freeze()
    assert client.post(url, json={"text": "x"}).status_code == 409
    machine.freeze(on=False)
    monkeypatch.setattr(machine.api, "UID", machine.api.UID + 1)
    (machine.root / f"proc/{machine.pid}/status").write_text(f"Name:\tx\nUid:\t{machine.api.UID}\t0\t0\t0\n")
    assert "safety" in client.post(url, json={"text": "x"}).json()["detail"]
    monkeypatch.undo()
    server.close()


def test_inbox_must_be_a_listening_socket(machine, client):
    plain = machine.root / "file"
    plain.write_text("")
    path, server = machine.inbox()
    server.close()
    for socket_path, code in ((None, 409), (str(plain), 409), (path, 502)):
        session = machine.session(messagingSocketPath=socket_path)
        assert client.post(f"sessions/{session}/message", json={"text": "x"}).status_code == code


def fake_systemctl(machine, monkeypatch, code=0):
    calls = []

    def run(command, **kwargs):
        calls.append(command)
        machine.freeze(command[-1], on=command[2] == "freeze")
        return SimpleNamespace(returncode=code, stderr="no such unit\n")

    monkeypatch.setattr(machine.api.subprocess, "run", staticmethod(run))
    return calls


def test_pause_and_resume(machine, client, monkeypatch):
    calls = fake_systemctl(machine, monkeypatch)
    session = machine.session()
    assert client.post(f"sessions/{session}/pause").json() == {"ok": True, "paused": True}
    assert client.post(f"sessions/{session}/resume").json() == {"ok": True, "paused": False}
    assert calls == [["systemctl", "--user", verb, "cc-demo.service"] for verb in ("freeze", "thaw")]


def test_pause_failure_is_reported(machine, client, monkeypatch):
    fake_systemctl(machine, monkeypatch, code=1)
    answer = client.post(f"sessions/{machine.session()}/pause")
    assert (answer.status_code, answer.json()["detail"]) == (502, "no such unit")


@pytest.mark.parametrize("unit", ["app-desktop.scope", "cc-x.slice", "-cc-x.service", "notcc-x.service"])
def test_only_allowed_units_can_be_paused(machine, client, unit):
    assert client.post(f"sessions/{machine.session(unit=unit)}/pause").status_code == 409


def test_pausable_units_are_configurable(machine, client, monkeypatch):
    calls = fake_systemctl(machine, monkeypatch)
    (machine.root / "settings.json").write_text('{"pausable_units": ["agent-*.scope"]}')
    assert client.post(f"sessions/{machine.session(unit='cc-a.service')}/pause").status_code == 409
    assert client.post(f"sessions/{machine.session(unit='agent-a.scope')}/pause").status_code == 200
    assert calls[0][-1] == "agent-a.scope"
