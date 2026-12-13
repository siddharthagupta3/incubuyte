# AI Chat History Archive

This directory archives the raw AI conversation transcripts used during the design, implementation, debugging, and documentation of this project.

## Storage Policy

- Transcripts are stored **as exported and unedited**, preserving original prompts and tool responses.
- **Only** credentials (API keys, connection strings, JWT secrets), personal information (email addresses, usernames), and local machine filesystem paths are redacted before committing.
- Archived files:
  - `claude-chat.md` — Shared Claude conversation (271 messages)
  - `antigravity-chat.md` — Antigravity session transcript (93 user turns)
  - [`../SESSION_LOG.md`](../SESSION_LOG.md) — Devin session log (Devin does not support exporting word-for-word chat transcripts directly, as noted in that file)
