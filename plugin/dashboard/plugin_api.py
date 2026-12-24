"""Backend for the Claude Sessions desktop pane: list, read, message, pause and resume.

Mounted at /api/plugins/claude-sessions/. Reads Claude Code's own session registry and
transcripts. Messages go through each session's inbox socket; pausing uses the systemd
freezer and is limited to units matching ``pausable_units``, so a session that shares a
unit with another program (the Claude desktop app) can never be frozen from here.

Those files are undocumented and may change, so every reader tolerates missing fields.
Transcripts reach tens of MB: only their tail is read, and after that only what was
appended (see ``Digest``).
"""

from __future__ import annotations

import json
import os
import pwd
import re
import socket
import stat
import struct
import subprocess
import threading
import time
import uuid
from collections import OrderedDict
from datetime import datetime
from fnmatch import fnmatchcase
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel, BeforeValidator, Field


class Answer(JSONResponse):
    """JSON that survives half an emoji. JavaScript cuts strings there, and then UTF-8 can't hold them."""

    def render(self, content: object) -> bytes:
        return json.dumps(content, ensure_ascii=False, separators=(",", ":")).encode("utf-8", "replace")


router = APIRouter(default_response_class=Answer)

API_VERSION = 2
UID = os.getuid()
CLAUDE = Path(pwd.getpwuid(UID).pw_dir) / ".claude"
RUNTIME = Path(f"/run/user/{UID}")
PROC = Path("/proc")
CGROUPS = Path("/sys/fs/cgroup")
SETTINGS = Path(__file__).resolve().parent.parent / "settings.json"

TAIL_BYTES = 600_000
SMALL_TAIL_BYTES = 200_000  # finished sessions and subagents
HEAD_BYTES = 64_000
ENTRY_BYTES = 4_000_000
ENTRY_CHARS = 200_000
FILE_BYTES = 1_000_000  # registry entries, tasks and settings
MAX_DEPTH = 100
MAX_NUMBER = 2**53  # more than this is not exact in the pane
NAME_CHARS = 200
PATH_CHARS = 4096
MAX_OPEN = 200
TEXT_CHARS = 4000
MAX_EVENTS = 80
MAX_SUBAGENTS = 24
MAX_TODOS = 60
MAX_QUESTIONS = 8
MAX_OPTIONS = 8
PLAN_CHARS = 10_000
JUST_ENDED_MS = 8_000
ASLEEP_MS = 30 * 60_000
SUBAGENT_LIVE_MS = 10 * 60_000
FINISHED_GRACE_S = 60

SESSION_ID = re.compile(r"[0-9a-fA-F-]{36}")
UNIT_NAME = re.compile(r"[A-Za-z0-9][\w.@:\\-]*\.(service|scope)")
WAITING = {"waiting", "blocked", "requires_action", "needs_input"}
READ_TOOLS = {"Read", "Grep", "Glob", "LS", "LSP", "WebFetch", "WebSearch", "ToolSearch", "NotebookRead"}
EDIT_TOOLS = {"Edit", "Write", "MultiEdit", "NotebookEdit"}
ASK_TOOLS = {"AskUserQuestion", "ExitPlanMode"}
READ_LIKE = re.compile(r"(?:^|_)(?:read|search|query|get|list|fetch|find)(?:_|-|$)")
SUMMARY_KEYS = ("description", "file_path", "notebook_path", "pattern", "command", "query", "url")
# Tried when a call has none of those: exact names in this order, then any key that ends in one.
NAME_KEYS = ("title", "name", "subject", "summary", "skill", "topic", "prompt", "id")
SECRET_KEY = re.compile(r"token|secret|passw|passphrase|pwd|credential|auth|cookie|bearer|private|key", re.I)
BUILD_COMMAND = re.compile(
    r"(?:^|[;&|(]\s*|\n[^\S\n]*)(?:\w+=\S*\s+)*(?:time\s+)?"
    r"(?:make|ninja|gradle|\./gradlew|mvn|msbuild|webpack|tsc"
    r"|cmake\s+--build|(?:cargo|go|dotnet|bazel|vite|next|docker(?:\s+compose|\s+buildx)?)\s+build|meson\s+compile"
    r"|(?:pnpm|npm|yarn|bun)(?:\s+run)?\s+build[\w:-]*)(?=\s|$|[;&|)])"
)

DIRECTION = re.compile(r"[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]")


def _whole(value: object) -> object:
    """Text without half an emoji, which the pane sends when the length limit cuts one."""
    return value.encode("utf-8", "replace").decode() if isinstance(value, str) else value


class Note(BaseModel):
    # The pattern asks for one character that ``strip`` keeps.
    text: Annotated[str, BeforeValidator(_whole)] = Field(min_length=1, max_length=8000, pattern=r"[^\s\x1c-\x1f]")


class Problem(BaseModel):
    detail: str


def _problems(reasons: dict[int, str]) -> dict[int | str, dict]:
    """The errors a route answers with, for its schema. FastAPI adds 422 itself."""
    return {code: {"model": Problem, "description": reason} for code, reason in reasons.items()}


UNKNOWN = _problems({404: "No session with that ID, or nothing at that place in it"})


# -- reading what others wrote ------------------------------------------------


def _loads(raw: bytes) -> object:
    """JSON that this program did not write. None when it is broken, or nested too deeply to handle safely."""
    try:
        value = json.loads(raw)
        if b"\\ud" in raw or b"\\uD" in raw or b"\xed" in raw:
            # It may hold half an emoji, which JavaScript leaves when it cuts text, and which can't be sent as UTF-8.
            value = json.loads(json.dumps(value, ensure_ascii=False).encode(errors="replace"))
    except (ValueError, RecursionError):
        return None
    level = [value]
    for _ in range(MAX_DEPTH):
        level = [c for v in level if isinstance(v, (dict, list)) for c in (v.values() if isinstance(v, dict) else v)]
        if not level:
            return value
    return None


def _dict(value: object) -> dict:
    return value if isinstance(value, dict) else {}


def _number(value: object) -> int | None:
    return value if isinstance(value, int) and not isinstance(value, bool) and 0 <= value <= MAX_NUMBER else None


def _cut(value: object, limit: int) -> str:
    """Text of at most ``limit`` characters, with a mark where it was cut. Empty for anything else."""
    text = value.strip() if isinstance(value, str) else ""
    return text if len(text) <= limit else f"{text[: limit - 1]}…"


def _name(value: object) -> str:
    """A name without the characters that would reorder the text around it."""
    return _cut(DIRECTION.sub("", value) if isinstance(value, str) else "", NAME_CHARS)


def _inside(path: Path, folder: Path) -> Path | None:
    """The path with every link followed, or None when that leads out of the folder.

    Open what this returns, not what it was given: a link may change after the check.
    """
    try:
        real, root = os.path.realpath(path), os.path.realpath(folder)
    except (OSError, ValueError):
        return None
    return Path(real) if real.startswith(root + os.sep) else None


# -- settings and small cached files -----------------------------------------

_lock = threading.RLock()
_files: OrderedDict[str, tuple[tuple[int, int], object]] = OrderedDict()


def _json_file(path: Path) -> object:
    """A small JSON file, re-read only when its mtime or size changed. None when unreadable."""
    try:
        info = path.stat()
        key = (info.st_mtime_ns, info.st_size)
        with _lock:
            hit = _files.get(str(path))
        if hit and hit[0] == key:
            return hit[1]
        if not stat.S_ISREG(info.st_mode):
            return None  # opening a pipe would wait forever
        with path.open("rb") as f:
            raw = f.read(FILE_BYTES + 1)
        value = _loads(raw) if len(raw) <= FILE_BYTES else None
    except OSError:
        return None
    with _lock:
        _files[str(path)] = (key, value)
        while len(_files) > 1000:
            _files.popitem(last=False)
    return value


def _settings() -> dict:
    """Optional ``settings.json`` beside plugin.yaml; every key has a safe default."""
    raw = _json_file(SETTINGS)
    warning = None
    if not isinstance(raw, dict):
        if SETTINGS.exists():
            warning = "settings.json is not a valid JSON object, so the defaults are in use."
        raw = {}

    def number(key: str, default: int, top: int) -> int:
        value = raw.get(key, default)
        return min(max(value, 0), top) if isinstance(value, int) and not isinstance(value, bool) else default

    lock, units = raw.get("build_lock"), raw.get("pausable_units")
    return {
        "build_lock": Path(lock).expanduser() if isinstance(lock, str) and lock.strip() else None,
        "pausable_units": [u for u in units if isinstance(u, str)] if isinstance(units, list) else ["cc-*.service"],
        "finished_hours": number("finished_hours", 48, 24 * 14),
        "finished_limit": number("finished_limit", 20, 50),
        "warning": warning,
    }


# -- processes, units and the build lock -------------------------------------


def _alive(entry: dict) -> bool:
    """True when the pid still belongs to the process that registered (pids get reused), and to our user."""
    proc = PROC / str(entry["pid"])
    try:
        started = (proc / "stat").read_text().rsplit(")", 1)[1].split()[19]
        # Not the owner of the folder: that is root for a process that can't be dumped.
        user = (proc / "status").read_text().split("\nUid:", 1)[1].split()[0]
        return started == str(entry.get("procStart")) and user == str(UID)
    except (OSError, ValueError, IndexError):
        return False


def _registry() -> list[dict]:
    """The running sessions. Each file is named after its process, so no two can claim the same one."""
    entries = []
    for path in (CLAUDE / "sessions").glob("*.json"):
        entry = _dict(_json_file(path))
        session_id = entry.get("sessionId")
        if not isinstance(session_id, str) or not SESSION_ID.fullmatch(session_id):
            continue
        if _number(entry.get("pid")) and path.stem == str(entry["pid"]) and _alive(entry):
            entries.append(entry)
    return entries


def _cgroup(pid: int) -> str:
    try:
        return (PROC / str(pid) / "cgroup").read_text().strip().rsplit("::", 1)[-1]
    except OSError:
        return ""


def _unit(cgroup: str) -> str | None:
    """The session's own unit, or None when it can't be paused on its own."""
    name = cgroup.rsplit("/", 1)[-1]
    if UNIT_NAME.fullmatch(name) and any(fnmatchcase(name, p) for p in _settings()["pausable_units"]):
        return name
    return None


def _frozen(cgroup: str) -> bool:
    try:
        return "frozen 1" in Path(f"{CGROUPS}{cgroup}/cgroup.events").read_text()
    except OSError:
        return False


def _holds_build_lock(cgroup: str, build_lock: Path) -> bool:
    """True when a process of this cgroup has the lock open and held.

    ``/proc/locks`` names the process that took the lock. Scripts using ``flock 9`` take it
    through a helper that exits at once, so the real holder only shows in its fdinfo.
    """
    try:
        pids = Path(f"{CGROUPS}{cgroup}/cgroup.procs").read_text().split()
    except OSError:
        return False
    for pid in pids:
        try:
            for fd in (PROC / pid / "fd").iterdir():
                if os.readlink(fd) == str(build_lock) and "lock:" in (PROC / pid / "fdinfo" / fd.name).read_text():
                    return True
        except OSError:
            continue
    return False


def _lock_file(path: Path) -> tuple[str, str]:
    """(device, inode) of a file as ``/proc/locks`` prints them. The device is "" when it can't be told.

    It is the device of the mounted file system. On btrfs, ``stat`` gives that of the subvolume
    instead, but mountinfo has the right one. Opening with O_PATH only names the file: it neither
    reads it nor waits.
    """
    fd = os.open(path, os.O_PATH | os.O_CLOEXEC)
    try:
        inode, device = str(os.fstat(fd).st_ino), ""
        try:
            info = (PROC / "self/fdinfo" / str(fd)).read_text()
            mount = info.split("mnt_id:", 1)[1].split()[0]
            for line in (PROC / "self/mountinfo").read_text().splitlines():
                fields = line.split()
                if fields[0] == mount:
                    major, minor = fields[2].split(":")
                    device = f"{int(major):02x}:{int(minor):02x}"
        except (OSError, ValueError, IndexError):
            pass
        return device, inode
    finally:
        os.close(fd)


def _build_queue(cgroups: list[str]) -> dict[str, str]:
    """Map cgroup -> 'building' or 'queued' for the shared build lock, when one is configured."""
    build_lock = _settings()["build_lock"]
    if build_lock is None:
        return {}
    try:
        device, inode = _lock_file(build_lock)
        lines = (PROC / "locks").read_text().splitlines()
    except OSError:
        return {}
    states: dict[str, str] = {}
    held = False
    for line in lines:
        waiting = "->" in line
        parts = line.replace("->", " ").split()
        if len(parts) < 6:
            continue
        on, _, number = parts[5].rpartition(":")
        # Without a device the inode has to do: a wrong "not building" is worse than a wrong "building".
        if number != inode or (device and on != device):
            continue
        held = True
        cgroup = _cgroup(int(parts[4])) if parts[4].isdigit() else ""
        if cgroup and (not waiting or cgroup not in states):
            states[cgroup] = "queued" if waiting else "building"
    if held and "building" not in states.values():
        states.update({c: "building" for c in cgroups if _holds_build_lock(c, build_lock)})
    return states


# -- understanding transcript entries ----------------------------------------


def _ms(at: object) -> int | None:
    try:
        return int(datetime.fromisoformat(str(at)).timestamp() * 1000)
    except (ValueError, OverflowError):
        return None


def _parts(entry: dict) -> list[dict]:
    content = _dict(entry.get("message")).get("content")
    return [p for p in content if isinstance(p, dict)] if isinstance(content, list) else []


def _plain(raw: object) -> str:
    """The text of a prompt, which is a string, a list of parts, or an attachment."""
    if isinstance(raw, dict):
        raw = raw.get("prompt") or raw.get("content") or ""
    if isinstance(raw, list):
        raw = " ".join(str(p.get("text", "")) for p in raw if isinstance(p, dict) and p.get("type") == "text")
    return raw if isinstance(raw, str) else ""


def _peer_text(value: str) -> str | None:
    # Not a regular expression: on long text that never closes the tag, it would take minutes.
    _, tag, rest = value.partition("<cross-session-message")
    _, opened, rest = rest.partition(">")
    text, closed, _ = rest.partition("</cross-session-message>")
    return text.strip() if tag and opened and closed else None


def _incoming(entry: dict) -> tuple[str, str] | None:
    """('note' | 'prompt', text) when this entry is something said to the session."""
    from_user = entry.get("type") == "user"
    attachment = _dict(entry.get("attachment"))
    # A message reaches the transcript as a user entry, or as an attachment mid-turn.
    text = _plain(_dict(entry.get("message")).get("content") if from_user else attachment).strip()
    note = _peer_text(text)
    if note:
        return "note", note
    # Everything else that starts with a tag is Claude Code talking to itself.
    if not text or text.startswith("<") or entry.get("isMeta") or entry.get("isCompactSummary"):
        return None
    if from_user:
        return None if entry.get("promptSource") == "system" else ("prompt", text)
    if attachment.get("type") == "queued_command" and _dict(attachment.get("origin")).get("kind", "human") == "human":
        return "prompt", text
    return None


def _questions(args: object) -> list[dict]:
    raw = _dict(args).get("questions")
    return [q for q in raw if _cut(_dict(q).get("question"), 1)] if isinstance(raw, list) else []


def _asking(tool: str, args: object) -> dict | None:
    """What a waiting call wants from the user: questions with their options, or a plan."""
    if tool == "ExitPlanMode":
        plan = _cut(_dict(args).get("plan"), PLAN_CHARS)
        return {"kind": "plan", "plan": plan} if plan else None
    questions = []
    for q in _questions(args)[:MAX_QUESTIONS]:
        raw = q.get("options")
        options = [
            {"label": label, "description": _cut(o.get("description"), 400)}
            for o in map(_dict, raw if isinstance(raw, list) else [])
            if (label := _cut(o.get("label"), 200))
        ]
        questions.append(
            {
                "question": _cut(q["question"], 2000),
                "header": _cut(q.get("header"), 80),
                "multiSelect": q.get("multiSelect") is True,
                "options": options[:MAX_OPTIONS],
            }
        )
    return {"kind": "question", "questions": questions} if questions else None


def _named(args: dict) -> str:
    """The argument that names what an unknown tool works on. Never one that may hold a secret."""
    found: dict[str, str] = {}
    for key, value in args.items():
        if isinstance(value, str) and value.strip() and not SECRET_KEY.search(key):
            last_word = re.split(r"[^A-Za-z]+|(?<=[a-z])(?=[A-Z])", key)[-1].lower()
            found.setdefault(last_word, value)
            if key in NAME_KEYS:
                found[key] = value
    return next((_cut(" ".join(found[k].split()), 120) for k in NAME_KEYS if k in found), "")


def _what(tool: str, args: object) -> str:
    """One line on what a call is about, from its input."""
    if tool == "AskUserQuestion":
        questions = _questions(args)
        more = f" (+{len(questions) - 1} more)" if len(questions) > 1 else ""
        return _cut(" ".join(questions[0]["question"].split()), 300) + more if questions else ""
    what = next((_dict(args)[k] for k in SUMMARY_KEYS if _dict(args).get(k)), None)
    return " ".join(str(what).split())[:180] if what else _named(_dict(args))


def _todo_rows(raw: list) -> list[dict]:
    rows = []
    for item in map(_dict, raw):
        text = item.get("subject") or item.get("content")
        if text and item.get("status") in ("pending", "in_progress", "completed"):
            rows.append(
                {
                    "text": str(text)[:300],
                    "status": item["status"],
                    "active": str(item.get("activeForm") or "")[:300] or None,
                }
            )
    return rows[:MAX_TODOS]


def _category(tool: str, args: object) -> str:
    if tool in READ_TOOLS:
        return "reading"
    if tool in EDIT_TOOLS:
        return "editing"
    if tool in ASK_TOOLS:
        return "waiting"
    if tool == "Bash":
        return "building" if BUILD_COMMAND.search(str(_dict(args).get("command"))[:4000]) else "running"
    if tool.startswith("mcp__") and READ_LIKE.search(tool.rsplit("__", 1)[-1]):
        return "reading"
    return "working"


class Digest:
    """What the end of one transcript says, kept current by reading only appended bytes."""

    def __init__(self, path: Path, tail: int, sidechain: bool = False):
        self.path, self.tail, self.sidechain = path, tail, sidechain
        self.key: tuple[int, int, int] | None = None
        self.started: int | None = None
        self._reset()

    def _reset(self) -> None:
        self.offset: int | None = None
        self.name = self.title = self.cwd = self.branch = self.model = self.version = None
        self.context: int | None = None
        self.pending: OrderedDict[str, dict] = OrderedDict()
        self.begun: OrderedDict[str, int | None] = OrderedDict()
        self.last_tool: dict | None = None
        self.error: dict | None = None
        self.prompt_at: int | None = None
        self.replied = False
        self.todos: list[dict] = []

    def refresh(self) -> Digest | None:
        """Read what is new. None when the file is gone."""
        try:
            info = self.path.stat()
            key = (info.st_ino, info.st_size, info.st_mtime_ns)
            if key == self.key:
                return self
            same_file = self.key is not None and key[0] == self.key[0]
            if not same_file or not (self.offset or 0) <= info.st_size <= (self.offset or 0) + self.tail:
                self._reset()  # replaced, truncated, or grown past the window: start from the tail again
            start = max(0, info.st_size - self.tail) if self.offset is None else self.offset
            with self.path.open("rb") as f:
                f.seek(start)
                data = f.read(info.st_size - start)
        except OSError:
            return None
        self.key = key
        end = data.rfind(b"\n") + 1
        if not end:
            return self
        lines = data[:end].splitlines()
        if self.offset is None and start:
            lines = lines[1:]  # the window opened in the middle of a line
        self.offset = start + end
        for line in lines:
            entry = _loads(line)
            if isinstance(entry, dict) and (self.sidechain or not entry.get("isSidechain")):
                self._take(entry)
        return self

    def _take(self, entry: dict) -> None:
        kind = entry.get("type")
        self.cwd = _cut(entry.get("cwd"), PATH_CHARS) or self.cwd
        self.branch = _cut(entry.get("gitBranch"), NAME_CHARS) or self.branch
        self.version = _cut(entry.get("version"), NAME_CHARS) or self.version
        if kind == "custom-title":
            self.title = _cut(entry.get("customTitle"), NAME_CHARS) or self.title
        elif kind == "agent-name":
            self.name = _cut(entry.get("agentName"), NAME_CHARS) or self.name
        elif kind == "system" and entry.get("subtype") == "compact_boundary":
            self.context = _number(_dict(entry.get("compactMetadata")).get("postTokens"))
        elif kind == "call-started":
            # Newer versions note when a call really starts: calls made together may run one by one.
            # The note can come before the call itself.
            call, at = str(entry.get("toolUseId")), _ms(entry.get("timestamp"))
            if call in self.pending:
                self.pending[call].update(startedAt=at, begun=True)
            else:
                self.begun[call] = at
                while len(self.begun) > 100:
                    self.begun.popitem(last=False)
        elif kind == "assistant":
            self._take_reply(entry)
        elif kind == "user" or entry.get("attachment"):
            at = _ms(entry.get("timestamp"))
            for part in _parts(entry):
                done = self.pending.pop(str(part.get("tool_use_id")), None)
                if done:
                    self.last_tool = {**done, "endedAt": at}
            if _incoming(entry):
                self.error, self.prompt_at = None, at
                if kind == "user":  # a new turn: whatever was still open was interrupted
                    self.pending.clear()

    def _take_reply(self, entry: dict) -> None:
        message = _dict(entry.get("message"))
        at = _ms(entry.get("timestamp"))
        parts = _parts(entry)
        if entry.get("isApiErrorMessage"):
            text = " ".join(str(p.get("text", "")) for p in parts).strip()
            self.error = {"text": text[:300] or "API error", "at": at}
            self.pending.clear()
            return
        self.error, self.replied = None, True
        if message.get("model") != "<synthetic>":
            self.model = _cut(message.get("model"), NAME_CHARS) or self.model
        usage = _dict(message.get("usage"))
        used = [usage.get(k) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens")]
        self.context = sum(_number(n) or 0 for n in used) or self.context
        if message.get("stop_reason") in ("end_turn", "stop_sequence"):
            self.pending.clear()
        for part in parts:
            if part.get("type") != "tool_use":
                continue
            tool, args = _cut(part.get("name"), NAME_CHARS) or "tool", part.get("input")
            call = {"tool": tool, "what": _what(tool, args), "category": _category(tool, args), "startedAt": at}
            if tool in ASK_TOOLS:
                call["asking"] = _asking(tool, args)
            if str(part.get("id")) in self.begun:
                call.update(startedAt=self.begun.pop(str(part.get("id"))), begun=True)
            self.pending[str(part.get("id"))] = call
            while len(self.pending) > MAX_OPEN:
                self.pending.popitem(last=False)
            if tool == "TodoWrite" and isinstance(_dict(args).get("todos"), list):
                self.todos = _todo_rows(args["todos"])

    def start_time(self) -> int | None:
        """When the transcript begins, from its first few lines."""
        if self.started is None:
            try:
                with self.path.open("rb") as f:
                    head = f.read(HEAD_BYTES).splitlines()
            except OSError:
                return None
            for line in head:
                self.started = _ms(_dict(_loads(line)).get("timestamp"))
                if self.started:
                    break
        return self.started


# -- finding transcripts -----------------------------------------------------

_digests: OrderedDict[str, Digest] = OrderedDict()
_paths: OrderedDict[str, Path] = OrderedDict()


def _digest(path: Path, tail: int = TAIL_BYTES, sidechain: bool = False) -> Digest | None:
    with _lock:
        digest = _digests.pop(str(path), None) or Digest(path, tail, sidechain)
        if digest.refresh() is None:
            return None
        _digests[str(path)] = digest
        while len(_digests) > 200:
            _digests.popitem(last=False)
        return digest


def _transcript(session_id: str, cwd: object = None) -> Path | None:
    """The transcript of a session. The ID is checked first, so it can't name another path."""
    if not SESSION_ID.fullmatch(session_id):
        return None
    projects = CLAUDE / "projects"
    if cwd:
        path = _inside(projects / re.sub(r"[^A-Za-z0-9]", "-", str(cwd)) / f"{session_id}.jsonl", projects)
        if path and os.path.isfile(path):  # unlike Path.is_file, False for a name that is too long
            return path
    known = _paths.get(session_id)
    known = known and _inside(known, projects)
    if known and known.is_file():
        return known
    for found in projects.glob(f"*/{session_id}.jsonl"):
        path = _inside(found, projects)
        if path and path.is_file():
            with _lock:
                _paths[session_id] = path
                while len(_paths) > 500:
                    _paths.popitem(last=False)
            return path
    return None


def _find(session_id: str) -> dict:
    if SESSION_ID.fullmatch(session_id):
        for entry in _registry():
            if entry["sessionId"] == session_id:
                return entry
    raise HTTPException(404, "That session is no longer running.")


def _target(session_id: str) -> dict:
    """The session to act on. Reading may go wrong between two that share an ID, but this may not."""
    entry = _find(session_id)
    if sum(other["sessionId"] == session_id for other in _registry()) > 1:
        raise HTTPException(409, "Two running processes claim this session, so it is not clear which one you mean.")
    return entry


def _readable(session_id: str) -> tuple[dict | None, Path | None]:
    """(registry entry or None, transcript) for a running or finished session."""
    try:
        entry = _find(session_id)
    except HTTPException:
        entry = None
    path = _transcript(session_id, entry and entry.get("cwd"))
    if entry is None and path is None:
        raise HTTPException(404, "No session with that ID.")
    return entry, path


# -- events ------------------------------------------------------------------


def _laid_out(args: object, limit: int) -> str:
    """Indented JSON, built only as far as it is shown: indentation can make nested input 100 times larger."""
    out, size = [], 0
    for piece in json.JSONEncoder(indent=2, ensure_ascii=False).iterencode(args):
        out.append(piece)
        size += len(piece)
        if size > limit:
            break
    return "".join(out)


def _events(line: bytes, at_byte: int, limit: int = TEXT_CHARS, full: bool = False) -> list[dict]:
    entry = _loads(line)
    if not isinstance(entry, dict) or entry.get("isSidechain"):
        return []
    at = _cut(entry.get("timestamp"), NAME_CHARS) or None
    key = _cut(entry.get("uuid"), NAME_CHARS) or at or ""

    def event(suffix: str, kind: str, text: str, part: int, more: bool = False, **fields: str) -> dict:
        return {
            "id": f"{key}{suffix}",
            "at": at,
            "kind": kind,
            "text": text[:limit],
            "more": more or len(text) > limit,
            "ref": f"{at_byte}.{part}",
            **fields,
        }

    if entry.get("type") != "assistant":
        said = _incoming(entry)
        return [event("", said[0], said[1], 0)] if said else []
    out = []
    for i, part in enumerate(_parts(entry)):
        text = part.get("text")
        if part.get("type") == "text" and isinstance(text, str) and text.strip():
            kind = "error" if entry.get("isApiErrorMessage") else "text"
            out.append(event(f":{i}", kind, text.strip(), i))
        elif part.get("type") == "tool_use":
            name, args = _cut(part.get("name"), NAME_CHARS) or "tool", part.get("input")
            if full:
                out.append(event(f":{i}", "tool", f"{name}\n{_laid_out(args, limit)}", i))
            else:
                what = _what(name, args)
                # Older panes only know ``text``.
                line = f"{name}  {what}".strip()
                out.append(event(f":{i}", "tool", line, i, more=bool(args), tool=name, summary=what))
    return out


def _page(path: Path, before: int | None) -> tuple[list[dict], int | None]:
    """The newest events ending at byte ``before``, and the byte to pass to get older ones."""
    events: list[dict] = []
    try:
        with path.open("rb") as f:
            size = f.seek(0, os.SEEK_END)
            end = size if before is None else min(before, size)
            for _ in range(4):  # a stretch of huge lines may hold no event at all
                start = max(0, end - TAIL_BYTES)
                f.seek(start)
                data = f.read(end - start)
                data = data[: data.rfind(b"\n") + 1]
                skipped = data.find(b"\n") + 1 if start else 0
                position = start + len(data)
                for line in reversed(data[skipped:].splitlines(keepends=True)):
                    position -= len(line)
                    events = _events(line, position) + events
                    if len(events) >= MAX_EVENTS:
                        return events, position or None
                # Nothing but the middle of one line: step over the window instead of getting stuck.
                end = start + skipped if len(data) > skipped else start
                if not end or len(events) >= MAX_EVENTS // 2:
                    break
    except OSError:
        return [], None
    return events, end or None


# -- one row per session -----------------------------------------------------


def _open_calls(status: str, digest: Digest | None) -> list[dict]:
    """The calls still running or waiting. An idle session has none, whatever it left open."""
    return list(digest.pending.values()) if digest and status != "idle" else []


def _open_ask(status: str, digest: Digest | None) -> dict | None:
    """The first call that waits for the user."""
    return next((c for c in _open_calls(status, digest) if c["category"] == "waiting"), None)


def _state(status: str, frozen: bool, build: str | None, digest: Digest | None, quiet: int | None) -> dict:
    """The one state the pane draws, plus the tool behind it. Only from what the data shows."""
    now = int(time.time() * 1000)
    calls = _open_calls(status, digest)
    ask = _open_ask(status, digest)
    shown = next((c for c in reversed(calls) if c.get("begun")), calls[-1] if calls else None)
    last = digest.last_tool if digest and status != "idle" else None
    if shown is None and last and now - (last.get("endedAt") or 0) < JUST_ENDED_MS:
        shown = last  # most tools finish between two polls: show one a moment longer, marked as done
    activity = shown and {
        "tool": shown["tool"],
        "what": shown["what"],
        "startedAt": shown["startedAt"],
        "running": bool(calls),
        "parallel": len(calls),
    }

    def result(state: str, since: int | None = None) -> dict:
        return {"state": state, "since": since, "activity": activity}

    if frozen:
        return result("paused")
    if ask:
        return result("waiting", ask["startedAt"])
    if status in WAITING:
        return result("waiting")
    if build:
        return result(build)
    if digest and digest.error and status != "busy":
        return result("error", digest.error["at"])
    if status == "busy" or calls:
        # An answered question is only a recent tool: the session itself is no longer waiting.
        category = shown["category"] if shown else "working"
        return result("working" if category == "waiting" else category, shown and shown["startedAt"])
    return result("asleep" if quiet is not None and quiet > ASLEEP_MS else "idle")


def _todos(session_id: str, digest: Digest | None) -> list[dict]:
    """The task list Claude Code keeps on disk, or the last TodoWrite call in the transcript."""
    folder = _inside(CLAUDE / "tasks" / session_id, CLAUDE / "tasks")
    try:
        found = (p for p in folder.glob("*.json") if re.fullmatch(r"[0-9]+", p.stem)) if folder else ()
        files = sorted(found, key=lambda p: int(p.stem))
    except OSError:
        files = []
    return _todo_rows([_json_file(p) for p in files[:200]]) if files else (digest.todos if digest else [])


def _subagents(path: Path | None, live: bool) -> list[dict]:
    folder = path and _inside(path.with_suffix("") / "subagents", CLAUDE / "projects")
    if folder is None:
        return []
    found = []
    try:
        with os.scandir(folder) as entries:
            for item in entries:
                if item.name.endswith(".jsonl") and item.is_file(follow_symlinks=False):
                    found.append((item.stat().st_mtime, Path(item.path)))
    except OSError:
        return []
    found.sort(reverse=True)
    rows = []
    for modified, file in found[:MAX_SUBAGENTS]:
        meta = _dict(_json_file(file.with_name(f"{file.stem}.meta.json")))
        quiet = int((time.time() - modified) * 1000)
        running = live and not meta.get("finished") and quiet < SUBAGENT_LIVE_MS
        digest = _digest(file, SMALL_TAIL_BYTES, sidechain=True) if running else None
        state = (
            _state("busy", False, None, digest, quiet)
            if running
            else {"state": "finished", "since": None, "activity": None}
        )
        rows.append(
            {
                "id": file.stem,
                "type": str(meta.get("agentType") or "subagent")[:80],
                "description": str(meta.get("description") or "")[:200],
                "model": (digest and digest.model) or _cut(meta.get("model"), NAME_CHARS) or None,
                "running": running,
                "lastActivity": int(modified * 1000),
                **state,
            }
        )
    return rows


def _row(entry: dict, cgroup: str, build: str | None) -> dict:
    session_id = entry["sessionId"]
    path = _transcript(session_id, entry.get("cwd"))
    digest = _digest(path) if path else None
    unit = _unit(cgroup)
    frozen = unit is not None and _frozen(cgroup)
    status = _cut(entry.get("status"), NAME_CHARS) or "unknown"
    cwd = _cut(entry.get("cwd"), PATH_CHARS)
    active = digest.key[2] // 1_000_000 if digest and digest.key else None
    changed = _number(entry.get("statusUpdatedAt"))
    latest = max((t for t in (active, changed) if t), default=None)
    state = _state(status, frozen, build, digest, int(time.time() * 1000) - latest if latest else None)
    # The build slot and a freeze leave no timestamp behind, so those two stay undated.
    if state["since"] is None and not frozen and not build:
        state["since"] = changed
    todos = _todos(session_id, digest)
    waiting_for = entry.get("waitingFor")
    ask = _open_ask(status, digest) if state["state"] == "waiting" else None
    return {
        "id": session_id,
        "name": _name(entry.get("name")) or _name(Path(cwd).name),
        "cwd": cwd or None,
        "status": "paused" if frozen else status,
        "startedAt": _number(entry.get("startedAt")),
        "lastActivity": active,
        "canPause": unit is not None,
        "build": build,
        "canMessage": bool(entry.get("messagingSocketPath")),
        **state,
        "waitingFor": waiting_for[:200] if isinstance(waiting_for, str) and state["state"] == "waiting" else None,
        "question": (ask["what"] or None) if ask and ask["tool"] == "AskUserQuestion" else None,
        "error": digest.error["text"] if digest and digest.error else None,
        "model": digest.model if digest else None,
        "branch": digest.branch if digest else None,
        "contextTokens": digest.context if digest else None,
        "todos": {"done": sum(t["status"] == "completed" for t in todos), "total": len(todos)} if todos else None,
        "subagents": sum(a["running"] for a in _subagents(path, live=not frozen)),
    }


def _finished_row(path: Path, modified: float) -> dict | None:
    digest = _digest(path, SMALL_TAIL_BYTES)
    if digest is None or not (digest.replied or digest.error):
        return None
    ended = int(modified * 1000)
    return {
        "id": path.stem,
        "name": _name(digest.title) or _name(digest.name) or _name(Path(digest.cwd or "").name) or "Unnamed session",
        "cwd": digest.cwd,
        "status": "finished",
        "state": "finished",
        "since": ended,
        "activity": None,
        "startedAt": digest.start_time(),
        "lastActivity": ended,
        "canPause": False,
        "canMessage": False,
        "build": None,
        "waitingFor": None,
        "question": None,
        "error": digest.error["text"] if digest.error else None,
        "model": digest.model,
        "branch": digest.branch,
        "contextTokens": digest.context,
        "todos": None,
        "subagents": 0,
    }


# -- routes ------------------------------------------------------------------


@router.get("/sessions")
def list_sessions() -> dict:
    entries = [(entry, _cgroup(entry["pid"])) for entry in _registry()]
    queue = _build_queue([cgroup for _, cgroup in entries if _unit(cgroup)])
    rows = [_row(entry, cgroup, queue.get(cgroup) if _unit(cgroup) else None) for entry, cgroup in entries]
    rows.sort(key=lambda r: (not r["canPause"], str(r["name"]).lower()))
    return {"api": API_VERSION, "sessions": rows, "warning": _settings()["warning"]}


@router.get("/finished")
def list_finished() -> dict:
    """Recent transcripts whose session is not running, newest first, within the lookback."""
    settings = _settings()
    now = time.time()
    running = {entry["sessionId"] for entry in _registry()}
    recent = []
    projects = CLAUDE / "projects"
    for path in projects.glob("*/*.jsonl"):
        if path.stem in running or not SESSION_ID.fullmatch(path.stem) or path.is_symlink():
            continue
        try:
            modified = path.stat().st_mtime
        except OSError:
            continue
        # A file touched moments ago may belong to a session that has not registered yet.
        if FINISHED_GRACE_S <= now - modified <= settings["finished_hours"] * 3600:
            real = _inside(path, projects)
            if real:
                recent.append((modified, real))
    recent.sort(reverse=True)
    limit = settings["finished_limit"]
    rows: list[dict] = []
    # Not every transcript is worth a row, so look at some more than the limit, but not at all of them.
    cut = len(recent) > limit * 3
    for modified, path in recent[: limit * 3]:
        row = _finished_row(path, modified)
        if row and len(rows) >= limit:
            cut = True
            break
        if row:
            rows.append(row)
    return {"sessions": rows, "hours": settings["finished_hours"], "cut": cut}


@router.get("/sessions/{session_id}/detail", responses=UNKNOWN)
def session_detail(session_id: str) -> dict:
    entry, path = _readable(session_id)
    digest = _digest(path) if path else None
    frozen = entry is not None and _frozen(_cgroup(entry["pid"]))
    ask = _open_ask(_cut(entry.get("status"), NAME_CHARS), digest) if entry else None
    return {
        "id": session_id,
        "running": entry is not None,
        "version": _cut((entry or {}).get("version"), NAME_CHARS) or (digest.version if digest else None),
        "promptAt": digest.prompt_at if digest else None,
        "asking": ask and ask["asking"],
        "todos": _todos(session_id, digest),
        "subagents": _subagents(path, live=entry is not None and not frozen),
    }


@router.get("/sessions/{session_id}/events", responses=UNKNOWN)
def session_events(session_id: str, before: int | None = Query(None, ge=0)) -> dict:
    _, path = _readable(session_id)
    events, older = _page(path, before) if path else ([], None)
    return {"events": events, "older": older}


@router.get("/sessions/{session_id}/entry", responses=UNKNOWN)
def session_entry(session_id: str, ref: str = Query(pattern=r"^[0-9]{1,15}\.[0-9]{1,4}$")) -> dict:
    """The full text of one event, named by the ``ref`` it was listed with."""
    _, path = _readable(session_id)
    start = int(ref.split(".")[0])
    line = b""
    if path:
        try:
            with path.open("rb") as f:
                f.seek(max(0, start - 1))
                if not start or f.read(1) == b"\n":
                    line = f.readline(ENTRY_BYTES)
        except OSError:
            pass
    event = next((e for e in _events(line, start, ENTRY_CHARS, full=True) if e["ref"] == ref), None)
    if event is None:
        raise HTTPException(404, "That entry is no longer in the transcript.")
    return {"text": event["text"], "truncated": event["more"]}


@router.post(
    "/sessions/{session_id}/message",
    responses=_problems(
        {
            400: "The body is not text at all",
            404: "The session is not running",
            409: "It is paused, its ID is claimed twice, or it has no inbox that is safe to write to",
            502: "Its inbox did not take the message",
        }
    ),
)
def send_message(session_id: str, note: Note) -> dict:
    entry = _target(session_id)
    text = note.text.strip()
    if _frozen(_cgroup(entry["pid"])):
        raise HTTPException(409, "This session is paused. Resume it before sending a message.")
    path = Path(str(entry.get("messagingSocketPath") or ""))
    try:
        info = path.lstat()
    except (OSError, ValueError):
        raise HTTPException(409, "This session has no inbox, so it can't receive messages.") from None
    if not stat.S_ISSOCK(info.st_mode) or info.st_uid != UID:
        raise HTTPException(409, "This session's inbox failed a safety check.")
    # The tag is Claude Code's own envelope: keep typed text from closing it early.
    body = re.sub("cross-session-message", "cross_session_message", text, flags=re.I)
    message_id = str(uuid.uuid4())
    frame = {
        "msgV": 1,
        "msg_id": message_id,
        "type": "user",
        "message": {
            "role": "user",
            "content": f'<cross-session-message from-name="hermes-desktop">\n{body}\n</cross-session-message>',
        },
        "priority": "next",
    }
    try:
        with socket.socket(socket.AF_UNIX) as conn:
            conn.settimeout(5)
            conn.connect(str(path))
            # The path may have been replaced since it was checked, so ask who is really listening.
            # It must be the session itself: the entry may name the inbox of another one.
            pid, user, _ = struct.unpack("3i", conn.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12))
            if (pid, user) != (entry["pid"], UID):
                raise HTTPException(409, "This session's inbox failed a safety check.")
            conn.sendall(json.dumps(frame).encode() + b"\n")
    except OSError as exc:
        raise HTTPException(502, f"The session did not accept the message: {exc.strerror or exc}") from exc
    return {"ok": True, "id": message_id}


_freezing = threading.Lock()  # one at a time, or undoing one pause could undo another


def _systemctl(verb: str, unit: str) -> str | None:
    """Freeze or thaw a unit. Returns what went wrong, but after a timeout it may still have worked."""
    env = {**os.environ, "XDG_RUNTIME_DIR": str(RUNTIME), "DBUS_SESSION_BUS_ADDRESS": f"unix:path={RUNTIME}/bus"}
    try:
        # No shell, and UNIT_NAME keeps the unit from being an option or a pattern. Where systemctl
        # is depends on the distribution, and whoever controls our PATH already controls us.
        command = ["systemctl", "--user", verb, unit]
        done = subprocess.run(command, env=env, capture_output=True, text=True, timeout=30)  # noqa: S603
    except (OSError, subprocess.TimeoutExpired) as exc:
        return f"systemctl {verb} failed: {exc}"
    return (done.stderr.strip()[:300] or f"systemctl {verb} failed") if done.returncode else None


def _freezer(session_id: str, freeze: bool) -> dict:
    """Pause or resume. systemctl only knows the unit's name, so look afterwards at what it acted on."""
    with _freezing:
        entry = _target(session_id)
        cgroup = _cgroup(entry["pid"])
        unit = _unit(cgroup)
        if unit is None:
            raise HTTPException(409, "This session shares its process group with another app, so it can't be paused.")
        if freeze and _frozen(cgroup):
            return {"ok": True, "paused": True}  # not by this call, so it must not be undone either
        error = _systemctl("freeze" if freeze else "thaw", unit)
        same = _alive(entry) and _cgroup(entry["pid"]) == cgroup
        paused = _frozen(cgroup)
        if same and (error is None or paused == freeze):
            return {"ok": True, "paused": paused}
        # Undo a failed pause too: systemd may still be busy with it. A resume is never undone, because
        # that could stop a process that nobody paused.
        if freeze:
            _systemctl("thaw", unit)
            if _frozen(cgroup):
                raise HTTPException(502, f"The pause went wrong and could not be undone. {unit} may still be paused.")
        if not same:
            raise HTTPException(409, "This session ended or restarted in the meantime.")
        raise HTTPException(502, error)


FREEZER = _problems(
    {
        404: "The session is not running",
        409: "It shares its unit with another app, its ID is claimed twice, or it restarted meanwhile",
        502: "systemctl failed, or a pause could not be undone",
    }
)


@router.post("/sessions/{session_id}/pause", responses=FREEZER)
def pause(session_id: str) -> dict:
    return _freezer(session_id, freeze=True)


@router.post("/sessions/{session_id}/resume", responses=FREEZER)
def resume(session_id: str) -> dict:
    return _freezer(session_id, freeze=False)
