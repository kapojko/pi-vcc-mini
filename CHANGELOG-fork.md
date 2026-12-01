# Changelog — pi-vcc-mini (fork)

Fork-specific history. `CHANGELOG.md` is upstream's file and is kept byte-identical to
`upstream/master`, so a merge never conflicts in it; upstream's entries for every release the
fork is based on live there. Entries up to and including `0.11.2` are the same in both files.

Versioning: `<fork semver>+upstream.<upstream version>` (e.g. `1.0.4+upstream.0.12.1`), so the
fork's own ordering is preserved and the upstream base is readable in the version string.

## [Unreleased]

## [1.0.5+upstream.0.12.1]

### Added

- **Compaction status bar** — once the session has been compacted at least once, a footer
  status shows `🔄 N` (rotating-circle-arrow, the theme's warning/attention color) with the
  session-wide compaction count. The count is read from the session branch, so it is correct
  for resumed sessions (`pi -c`) and covers compactions done by pi-vcc and pi core alike.
  Footer key `y-vcc` sorts just before pi-proxy-mini's `z-proxy` block.

## [1.0.4+upstream.0.12.1]

Upstream `0.12.1` merged (12 commits, `0.11.2` → `0.12.1`); see `CHANGELOG.md` for upstream's
own notes. Fork-visible effects:

### Added

- **VCC branch summaries in `/tree`** (upstream `0.12.0`) — the plain **Summarize** choice now
  builds the summary with the VCC algorithm, no model call (`summarizeBranches`, default `true`).
  The fork registration order keeps the checkpoint hook first: `registerCheckpointSystem` →
  `registerBeforeCompactHook` → `registerBeforeTreeHook`.
- **`[user]` lines in the transcript carry their `(#N)` ref** — the noise filter rebuilt user
  blocks field by field and dropped `sourceIndex`. This is the ref the grep profile reads.
- **The 50 KB `vcc_recall` cap counts UTF-8 bytes** and never splits a character; the separate
  50 KB check in a full drill-down read is gone, so one cap applies to grep, search, expand and
  drill output alike.

### Changed

- **`[Early Session Requests]` removed** (upstream) — first user messages are ordinary
  `[User Messages]` items now; `vcc_recall` still finds them. The fork's `[Checkpoint]` section
  was unaffected and stays the leading section.
- **Summarizer input path refactored** into `src/core/summary-messages.ts`; the fork's inline
  copies in `src/hooks/before-compact.ts` are gone. Branch and compaction summaries are now
  marked `injected`, so they never read as user messages (a fork gap upstream closed).
- **Docs/changelog split** — this file is the fork's history; `CHANGELOG.md` follows upstream
  verbatim.

## [1.0.3]

### Changed

- **Checkpoint prompt pushes continuation harder** — the automatic checkpoint prompt now ends with "After the note, if work remains, continue immediately with the next action from Next, using tools as needed. Do not end the run with the note alone; stop only when the task is already complete." (was "Afterward, resume the task normally."), and the tool warning reads "just to produce this note" so it no longer reads like a ban on tools after the note. Small local models treated the note as a wrapping-up signal and stopped there, stalling the task until the user nudged them. The continue/stop sentences now live in one exported constant (`AUTOMATIC_CHECKPOINT_ENDING`, `src/core/settings.ts`); manual compaction still swaps it for the stop instruction — including the legacy "Afterward, resume the task normally." sentence in a pinned prompt — and a config holding the exact 1.0.1 built-in prompt migrates to the new default. Continuation stays advice: whether the model keeps working after the note is model behaviour, see `TODO_checkpoint_continue.md`.

## [1.0.2]

### Fixed

- **Checkpoint docs match the code** — the `[Checkpoint]` section is pinned only when the note was written before the kept tail. A note inside the kept tail is not repeated in the summary (it stays in the context as is), and a pinned note is carried into later summaries until a newer one replaces it. README, code comments and the live test plan claimed "every later summary" without that distinction.

## [1.0.1]

### Changed

- **Clearer checkpoints** — the default prompt now asks for concise `Goal` / `Done` / `Next` / `Notes` labels without claiming files are compacted away. Automatic checkpoints resume the task; manual checkpoints explicitly stop before compaction. The `[Checkpoint]` section warns that it is an earlier snapshot and later messages take precedence. Configs containing the exact previous built-in prompt are migrated; custom prompts are preserved.
- **Live defaults, pinned config** — the extension no longer creates or back-fills `~/.pi/agent/pi-vcc-mini.json`: unset keys always follow the built-in defaults, which new versions may change, and writing a key pins it. Configs scaffolded by 1.0.0 (full default block) keep working; an exact legacy built-in `checkpointPrompt` loads as the new default.
- **Smaller grep recall declaration** — simplified model-facing wording reduces the declaration from 915 to 773 chars (2395 for the full profile).

### Fixed

- **Chronological grep context** — `before` entries now appear before their hit, followed by `after` entries; shared context between neighboring hits is emitted once.

## [1.0.0] — pi-vcc-mini fork

### Added

- **Pre-compaction checkpoint** — when context usage reaches `checkpointThreshold` (default 0.8), a one-shot custom message asks the model to write a short status note (goal / done / next / gotchas). Injected via the `turn_end` boundary API (`entries` + `continue: true`) so it rides the cached prefix, with a `before_agent_start` fallback for runs that start already above threshold. The note is pinned as the leading `[Checkpoint]` summary section — **replaced, not accumulated**, on every compaction that has a newer one — kept in full (the first text-bearing reply after the marker). Manual `/compact` and `/pi-vcc` are cancelled once, the checkpoint runs as its own turn, and compaction re-triggers with the original instructions (timeout fallback: 180 s). The checkpoint request marker is excluded from the summarizer input. Settings: `checkpointEnabled`, `checkpointThreshold`, `checkpointPrompt`.
- **grep-style `vcc_recall` profile** (default; `recallProfile: "grep"`) — the model-facing tool becomes `query` + optional `before`/`after` context entries. Line-granular, chronological, case-insensitive output capped at 40 lines / 15 entries; literal-then-OR matching chain; `'#N'` (also `'12 15'`) expands entries in full; `#N:path` drill-down kept; grep flags (`-C 3`, `-B 1 -A 4`, `-i`) typed into the query are parsed leniently and mapped onto before/after. Declaration: 915 chars vs 2395 (full profile). The `/pi-vcc-recall` command keeps the full ranked-search surface in both profiles. Config file is `~/.pi/agent/pi-vcc-mini.json` (upstream's `pi-vcc-config.json` untouched).

### Changed

- Minimum Pi host is 1.5.0 (was 0.74.0): the checkpoint uses `turn_end` boundary entries, `before_agent_start` `messageType`, and `ctx.compact()`.
- bun.lock / CI pin Pi 1.5.2.
