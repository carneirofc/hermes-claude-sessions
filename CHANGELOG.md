# Changelog

Follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Hermes can install it: `hermes plugins install carneirofc/hermes-claude-sessions/plugin`.
- Claude's text in the feed is drawn as Markdown: headings, emphasis, code, lists and tables. Links are shown as text with
  their address, and images are never loaded.
- A session that waits on a question shows the question on its card, and the options in the detail view. A plan that waits
  for approval is shown too. Both are only to read: you answer in the session itself. Terminal sessions only write them to
  disk once answered, so those just say that they need you.
- A session at a permission prompt says which tool call it is about.
- The feed marks where the day changes.
- Twelve hand-drawn characters to pick from under "Look" when you edit a character. They show every state like the
  generated faces do. Nobody gets one unless you choose it.
- More badges at the top of the README.

### Security

- One hostile or broken transcript line or registry file can no longer hang the backend, exhaust its memory or hide every
  session.
- Links that lead out of Claude's folders are no longer followed, even when they change after the check.
- Characters that change the text direction are dropped from session names, so a name can't reorder the line it is on.
- Before a message is sent, the process behind the inbox is checked, not only the path. It must be the session itself.
- A registry file only counts for the process it is named after, and only if that process is yours, so a stray
  or copied file can't point at another session. If two running processes claim the same session, it can be read, but not
  messaged, paused or resumed.
- A pause that hits another process, because the session's unit restarted at that moment, is undone and reported. A pause
  that fails is undone too, so it can't take effect later.
- A lock on another disk that happens to have the same inode number is no longer taken for the build lock.
- Hostile Markdown can no longer freeze or crash the pane.

### Changed

- The API schema lists the errors each route answers with.
- Table rows with missing cells are no longer filled up to the widest row.
- Tool rows show the short name of an MCP tool, with its server behind it and the full name on hover. More of them say what
  the call is about.

### Fixed

- A message that was cut in the middle of an emoji can be sent.
- Very long words and session names no longer push the pane's controls out of view.
- The desktop's own window buttons no longer cover the pane's buttons when it is docked in the top right corner.
- Two sessions no longer get the same generated name. The one that was seen later gets another, and keeps it.
- A folder that only repeats the session's name is not printed a second time.
- A detached HEAD is shown as "detached", with an explanation on hover, instead of as a branch called HEAD.
- The finished list says when it was cut, as in "latest 20 in the last 48 hours". The All filter counts the finished
  sessions it shows, and the title counts the running ones.

## [2.0.0]

First public release. It replaces version 1 in place: same plugin ID, same routes.

### Added

- A face for every session, drawn as SVG from its session ID, with an expression for each of twelve states.
- A name, a temperament and a voice for every session, from twelve archetypes. Rename, reroll, pin, or turn the quips off.
- A cast view (cards or list) with search and filters, and an attention cue for sessions that wait for you or failed.
- A detail view with model, branch, running time, context tokens, current tool, task list and subagents.
- Recently finished sessions, read-only, with a copyable resume command.
- Feed filters, expandable entries and older events.
- One message to several sessions, with a confirmation and a result for each.
- Quick replies that fill the message box.
- Optional `settings.json` for the build lock, the units that may be paused and the finished-session window.
- `install.py`, with a dry run and backups.

### Changed

- Transcripts are read from the tail once, then only what was appended.
- Running time counts from when a tool call really started, where Claude Code records that.
- The build lock is off unless you configure its path.
- Nothing is polled while the pane is hidden.
