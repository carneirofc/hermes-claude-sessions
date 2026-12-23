"""What the API answers: always valid JSON, and only what its schema declares."""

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
