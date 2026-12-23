"""What a waiting session asks: the question, its options, or the plan."""

import json

import pytest
from conftest import prompt, result, text, tool

QUESTIONS = [
    {
        "question": "Which  glaze should the\nblue tiles get?",
        "header": "Glaze",
        "multiSelect": False,
        "options": [
            {"label": "Matt", "description": "Hides scratches", "preview": "a very long drawing"},
            {"label": "Gloss", "description": ""},
        ],
    },
    {"question": "Fire them twice?", "header": "Kiln", "multiSelect": True, "options": []},
]


def ask(call="t1", questions=QUESTIONS) -> dict:
    return tool("AskUserQuestion", call, questions=questions)


def detail(client, session) -> dict:
    return client.get(f"sessions/{session}/detail").json()


def row(client) -> dict:
    return client.get("sessions").json()["sessions"][0]


def test_an_open_question_comes_with_the_row_and_the_detail(machine, client):
    session = machine.session(status="waiting", waitingFor="input needed")
    machine.transcript(session, prompt("tile the wall"), ask())
    assert row(client)["question"] == "Which glaze should the blue tiles get? (+1 more)"
    assert row(client)["waitingFor"] == "input needed"
    assert detail(client, session)["asking"] == {
        "kind": "question",
        "questions": [
            {
                "question": "Which  glaze should the\nblue tiles get?",
                "header": "Glaze",
                "multiSelect": False,
                "options": [
                    {"label": "Matt", "description": "Hides scratches"},
                    {"label": "Gloss", "description": ""},
                ],
            },
            {"question": "Fire them twice?", "header": "Kiln", "multiSelect": True, "options": []},
        ],
    }


def test_an_answered_question_is_gone(machine, client):
    session = machine.session()
    machine.transcript(session, ask(), result())
    assert (row(client)["question"], detail(client, session)["asking"]) == (None, None)


def test_a_question_left_open_by_a_session_that_is_idle_or_gone_is_not_pending(machine, client):
    session = machine.session(status="idle")
    machine.transcript(session, ask())
    assert (row(client)["question"], detail(client, session)["asking"]) == (None, None)
    (machine.root / f"claude/sessions/{machine.pid}.json").unlink()
    assert detail(client, session)["asking"] is None


def test_a_plan_is_shown_when_the_call_has_it(machine, client):
    session = machine.session()
    machine.transcript(session, tool("ExitPlanMode", plan="## Plan\n1. Mix the glaze"))
    assert detail(client, session)["asking"] == {"kind": "plan", "plan": "## Plan\n1. Mix the glaze"}
    assert row(client)["question"] is None
    machine.transcript(session, result(), tool("ExitPlanMode", "t2"))
    assert detail(client, session)["asking"] is None
    assert row(client)["state"] == "waiting"


def test_questions_are_limited_in_size(machine, client):
    session = machine.session()
    option = {"label": "l" * 500, "description": "d" * 800}
    huge = {"question": "q" * 5000, "header": "h" * 500, "options": [option] * 20}
    machine.transcript(session, ask(questions=[huge] * 12))
    assert len(json.dumps(detail(client, session)["asking"])) < 60_000
    assert len(row(client)["question"]) < 330
    assert row(client)["question"].endswith("… (+11 more)")
    machine.transcript(session, result(), tool("ExitPlanMode", "t2", plan="p" * 100_000))
    plan = detail(client, session)["asking"]["plan"]
    assert len(plan) < 10_001 and plan.endswith("…")


@pytest.mark.parametrize(
    "questions", [None, "what?", [], [None], [{"question": 7}], [{"question": " "}], {"question": "x"}]
)
def test_odd_questions_are_left_out(machine, client, questions):
    session = machine.session()
    machine.transcript(session, ask(questions=questions))
    assert (row(client)["state"], row(client)["question"]) == ("waiting", None)
    assert detail(client, session)["asking"] is None


def test_odd_options_are_left_out(machine, client):
    session = machine.session()
    machine.transcript(
        session, ask(questions=[{"question": "Now?", "options": ["yes", {"label": 3}, {"label": "No"}]}])
    )
    assert detail(client, session)["asking"]["questions"] == [
        {"question": "Now?", "header": "", "multiSelect": False, "options": [{"label": "No", "description": ""}]}
    ]


def test_the_feed_shows_the_question(machine, client):
    session = machine.session()
    machine.transcript(session, text("a moment", stop="tool_use"), ask())
    event = client.get(f"sessions/{session}/events").json()["events"][-1]
    assert event["text"] == "AskUserQuestion  Which glaze should the blue tiles get? (+1 more)"
