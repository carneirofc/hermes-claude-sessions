# Claude Sessions for Hermes Desktop

[![CI](https://github.com/carneirofc/hermes-claude-sessions/actions/workflows/ci.yml/badge.svg)](https://github.com/carneirofc/hermes-claude-sessions/actions/workflows/ci.yml)
[![Security](https://github.com/carneirofc/hermes-claude-sessions/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/carneirofc/hermes-claude-sessions/actions/workflows/security.yml)
[![Dynamic scans](https://github.com/carneirofc/hermes-claude-sessions/actions/workflows/dast.yml/badge.svg?branch=main)](https://github.com/carneirofc/hermes-claude-sessions/actions/workflows/dast.yml)
![python: 3.11+](https://img.shields.io/badge/python-3.11%2B-3776AB?logo=python&logoColor=white)
![node: 22.18+](https://img.shields.io/badge/node-22.18%2B-5FA04E?logo=nodedotjs&logoColor=white)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/carneirofc/hermes-claude-sessions/blob/main/LICENSE)

A [Hermes](https://github.com/NousResearch/hermes-agent) Desktop pane that shows the Claude Code sessions running on your
machine as a cast of characters. Each one has its own face, name and temperament, and its expression follows what the
session is really doing. You can read along, send messages, and pause or resume.

![Forty generated faces, the same faces at 28 pixels, and three faces in every state](docs/faces.png)

| The cast                                                                       | One session                                                                | Message several                                                          |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| ![Cards with a face, state, activity and quip for each session](docs/cast.png) | ![A session with its model, branch, context use and feed](docs/detail.png) | ![A confirmation that names every recipient](docs/broadcast-confirm.png) |

It uses the extra width when the pane is wide:

![The cast at 800 pixels in the dark theme](docs/cast-wide.png)

![The detail view at 800 pixels in the dark theme](docs/detail-wide.png)

All screenshots show invented data.

## What it does

- **Cast:** every running session with its state, current activity and a quip. Search by name, folder, branch or state.
  Sessions that wait for you or hit an error come first and stand out.
- **Detail:** model, git branch, running time, context tokens, current tool, task list, subagents, and a feed with
  filters, expandable entries and older events. A field only appears when the data on disk has it.
- **Questions:** when a session waits for an answer, you see the question and its options, or the plan it wants approved.
  They are only shown. You answer in the session itself, because a message from here arrives as a note, not as an answer.
- **Recently finished:** read-only, for the last 48 hours by default.
- **Message** one session or several. Sending to several asks first, names the recipients, and reports each result.
- **Quick replies** fill the message box. You still press Send.
- **Pause and resume** through the systemd freezer. Pausing a session that is building asks first.
- **Copy** the session ID, or a `claude --resume` command for a finished session.

There is deliberately no stop button, and no way to start or resume a session from here. The resume command is only
offered for finished sessions, because resuming a running one creates a second copy that edits the same files.

## Install

You need Linux and Hermes with its desktop app.

**With Hermes:** this installs the backend and the pane together, for the profile you name.

```sh
hermes -p NAME plugins install carneirofc/hermes-claude-sessions/plugin --enable
```

Keep the `/plugin` at the end: without it, Hermes copies the whole repository and nothing works. `hermes -p NAME plugins update
claude-sessions` upgrades it. If you installed it with `install.py` before, first move `desktop-plugins/claude-sessions/`
and that profile's `plugins/claude-sessions/` out of the Hermes home, and put your `settings.json` back afterwards.

The other two ways need Python 3.11+.

**From a release:** download the zip from [Releases](https://github.com/carneirofc/hermes-claude-sessions/releases), unpack
it, and run the two `install.py` lines below in its folder. To check where the zip came from, run
`gh attestation verify FILE.zip --repo carneirofc/hermes-claude-sessions`.

**From source:** you also need Node 22.18+ and pnpm.

```sh
git clone https://github.com/carneirofc/hermes-claude-sessions
cd hermes-claude-sessions
pnpm install --frozen-lockfile
pnpm build
python3 install.py --hermes-home ~/.hermes --profile NAME --dry-run
python3 install.py --hermes-home ~/.hermes --profile NAME
```

Leave out `-p` or `--profile` if you use the default profile. Then:

1. After `install.py`, add `claude-sessions` to `plugins.enabled` in that profile's `config.yaml`.
2. Restart the Hermes gateway, so it loads the backend.
3. Open the Claude Sessions pane. The desktop picks up the pane by itself.

## Upgrade

With Hermes, run the update command above. Otherwise pull, then repeat the build, the install and the gateway restart. Files that change are first copied to
`plugin-backups/` in the Hermes home. To go back, copy them to where they were. Your `settings.json` is never touched.

If the pane says its backend is older, the gateway has not been restarted yet.

**From version 1:** the build lock used to be built in and is now off. Set `build_lock` to get the build queue back.

## Configuration

Quips, animation, finished sessions and quick replies are in the pane's settings.

For the backend, copy `settings.example.json` to `settings.json` in the installed `plugins/claude-sessions/` folder.
Every key is optional, and changes apply without a restart.

| Key              | Default            | Meaning                                                                                    |
| ---------------- | ------------------ | ------------------------------------------------------------------------------------------ |
| `build_lock`     | off                | A file that your build script holds with `flock`. Shows who is building and who is queued. |
| `pausable_units` | `["cc-*.service"]` | Name patterns of the systemd units that may be paused.                                     |
| `finished_hours` | `48`               | How far back to look for finished sessions. At most 336.                                   |
| `finished_limit` | `20`               | How many finished sessions to list. At most 50.                                            |

A session can only be paused if it has a systemd user unit to itself, for example:

```sh
systemd-run --user --pty --same-dir --unit=cc-parser claude
```

Do not add a pattern that matches your terminal or your desktop. Pausing freezes the whole unit.

## Faces and personalities

Everything is derived from the session ID, so a session looks and sounds the same after every reload.

- **Face:** a hash of the ID picks the palette, body shape, eyes, brows, mouth, headgear and accessories. The SVG is
  drawn in code. No images are downloaded.
- **Look:** you can swap the generated face for one of twelve hand-drawn characters, such as a clockwork witch or a fox
  sysadmin. Edit a character and choose one under "Look". "New face" goes back to a generated one.
- **Expression:** follows the state: working, reading, editing, running a command, building, queued, waiting for you,
  idle, asleep (idle for 30 minutes), paused, error or finished. Animation stops when the pane is hidden or your system
  asks for reduced motion.
- **Character:** the same hash picks a name and one of twelve archetypes, such as the Butler or the Night Librarian. If a
  name is taken, the session seen later gets another one. The pane remembers this, so nobody is renamed afterwards.
- **Quips:** a fixed set of lines for each archetype and state, shown in italics behind a dashed line. They only use facts
  that the pane knows, such as the current tool or how long it has run. No session said them, and they are never sent
  to one.

![The twelve hand-drawn characters in every state](docs/roster.png)

Your changes to a character stay in the pane's own storage. The real session name and folder always stay visible.

## Limits

- **The formats are undocumented.** The pane reads Claude Code's session registry, transcripts and inbox sockets. An
  update may change them, and details may then go missing or messages fail.
- **"Waiting for you" comes from the session registry.** Questions, plans and permission prompts are all recognised, as far as
  Claude Code reports them there.
- **The question or plan itself is not always shown.** In a terminal, Claude Code only writes it to disk once you have
  answered, so the pane can only say that the session needs you. The Claude desktop app writes it while it still waits.
- **"Building" is recognised from the command**, such as `make` or `pnpm build`, unless you configure a build lock.
- **Context is shown in tokens, not as a percentage**, because the size of the context window is not on disk.
- **Finished means no longer running.** It does not mean the work succeeded.
- **Sessions of the Claude desktop app cannot be paused**, because they share a unit with the app.
- **Pausing needs Linux with systemd and cgroup v2.** The rest is only tested on Linux too.

## Privacy and safety

Everything stays on your machine. The plugin makes no network requests of its own, and the pane only talks to your
Hermes backend. If that backend is reachable from elsewhere, whoever can sign in to it can read your sessions too.

- Transcripts are only read, never written. Claude's Markdown is drawn by the pane itself, as text only: no HTML, no images
  and no links to click.
- Messages only go to the inbox socket that the session registered, and only if that session's own process, run by your
  user, is listening on it.
- After a pause, the plugin checks that it froze the session you meant, and undoes it if the unit restarted meanwhile.
- Session IDs are validated before they are used in a path, links that lead out of Claude's folders are not followed, and
  every read has a size limit.
- Transcripts are treated as hostile: a broken, huge or deeply nested entry is skipped or cut.

## Development

```sh
pnpm lint && pnpm typecheck && pnpm test
uv run ruff check && uv run pytest
pnpm screenshots    # needs Chromium; writes to build/shots/
pnpm check:sdk      # after a build: does Hermes still export what the pane imports?
```

CI runs all of these, and keeps the screenshots of each run as a download. The SDK check also runs weekly, because a change
in Hermes can break the pane without a change here.

The Security workflow runs CodeQL, zizmor and a check of both lockfiles for known vulnerabilities, on every pull request and
weekly. Locally: `uvx zizmor .`, `pnpm audit` and `uv audit`.

The dynamic scans attack the plugin over a fake machine, and can't reach your real sessions:

```sh
uv run --group dast python scripts/dast.py api    # Schemathesis against the backend
uv run --group dast python scripts/dast.py zap    # OWASP ZAP; needs podman
node scripts/dast_pane.ts                         # hostile text in every view; needs Chromium
```

CI runs them when the plugin or the scans change, on `main`, and more deeply every week. Reports go to `build/dast/`.

**To release:** set the version in `package.json`, `pyproject.toml`, `plugin/plugin.yaml` and
`plugin/dashboard/manifest.json`, run `uv lock`, add the version to the changelog, then push a tag such as `v2.1.0`. A test
fails if the versions differ.

The pane is TypeScript in `src/`, bundled into one file because the desktop loads exactly one. That file,
`plugin/desktop/plugin.js`, is committed, because Hermes installs from Git without building. Run `pnpm build` and commit it
with every change to `src/`: CI fails if it is out of date. The backend is one file,
`plugin/dashboard/plugin_api.py`, because Hermes loads it by path. Tests use fake sessions, sockets and systemd, and
never touch real ones.

## Licence

[MIT](LICENSE). This is an independent project, not affiliated with Anthropic or Nous Research.
