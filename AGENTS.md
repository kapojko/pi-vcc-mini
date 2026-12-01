# AGENTS.md

pi-vcc-mini is a fork of pi-vcc (a Pi extension: algorithmic compaction plus `vcc_recall`) tuned for small local models. User-facing docs are in `README.md`; the live-model test plan is in `VERIFICATION.md`; contributor notes live here.

## Fork-specific rules

- **Host range is `>=1.5.0 <2.0.0`** (not upstream's 0.74.0): the checkpoint system uses `turn_end` boundary entries, `before_agent_start` `messageType`, and `ctx.compact()`. CI pins 1.5.2.
- **`#N` refs must stay stable** — the grep profile routes `'#N'` queries to the same expand path the full profile's refs point at.
- **Recall surface is dual-profile** (`recallProfile` in settings): tests for the full surface pass `"full"` to `registerRecallTool`; new behavior gets its own grep-profile tests. The declaration-size regression guard lives in `tests/grep-recall.test.ts`.
- **Checkpoint state is module-global** (`src/hooks/checkpoint.ts`); tests call `resetCheckpointState()` in `beforeEach`. Tests that drive `session_before_compact` with `reason: "manual"` must set `checkpointEnabled: false` in their config (see `tests/before-compact-hook.test.ts`, `tests/context-edits.test.ts`) or expect the intercept.
- Upstream merge notes: keep upstream's changes to `settings.ts`, `before-compact.ts`, `summarize.ts`, `recall-*` and re-apply the fork's on top — they all touch the same files. The last verified merge (upstream `0.12.1`, 12 commits from `0.11.2`) conflicted in four files: `index.ts` (keep `registerCheckpointSystem` and `registerBeforeTreeHook`), `package.json` (fork identity), `src/core/format.ts` (keep the `[Checkpoint]` line, take upstream's removal of `[Early Session Requests]`), `src/core/summarize.ts` (`HEADER_NAMES` with `"Checkpoint"` first, upstream's `buildSections` call, keep the `input.checkpoint` assignment). Everything else auto-merged. Verify with `bun run typecheck`, `bun test` (Windows: 8 debug-path tests fail before and after, see below) and `git diff upstream/master -- CHANGELOG.md` (empty). README's "Fork layout and merging" carries the same table for users.

## Checks

```sh
bun install --frozen-lockfile --ignore-scripts
bun run typecheck
bun test
```

`bun.lock` pins an older Pi host (0.85.1). CI also runs the suite on a recent Pi (the `matrix.pi` version in `.github/workflows/ci.yml`); to do the same locally, install that version of both packages:

```sh
V=1.4.0
npm install --no-save --ignore-scripts --no-audit --no-fund @earendil-works/pi-coding-agent@$V @earendil-works/pi-codemode@$V
bun test
```

On Windows, 8 `tests/before-compact-hook.test.ts` assertions fail before and after any merge: they read the hardcoded `/tmp/pi-vcc-debug.json`, which the debug writer never creates there. `tests/real-sessions.test.ts` needs `~/.pi/agent/sessions`. Both are environment failures, not regressions — compare counts against `master` (`git stash` / a detached worktree at `master`) instead of expecting green.

Without the matching `pi-codemode`, older Pi releases pick up a newer one they cannot load and several suites fail. Tests for host features missing from the locked Pi (e.g. context edits) skip there and run on the recent one.

## Layout

- `index.ts`: registers everything below.
- `src/hooks/before-compact.ts`: the compaction hook: which messages are live, where to cut, smart keep-tail (testable helpers `collectLiveMessages`, cancel reasons).
- `src/hooks/before-tree.ts` (upstream): VCC summary for `/tree` branches (`summarizeBranches`).
- `src/hooks/checkpoint.ts` (fork): the pre-compaction checkpoint request, its `turn_end` injection, manual-compact intercept and the `[Checkpoint]` pinning.
- `src/hooks/status.ts` (fork): the `🔄 N` compaction footer status (key `y-vcc`, sorts before pi-proxy-mini's `z-proxy`); the count comes from `compaction` entries in the session branch, so it survives `pi -c` restarts.
- `src/core/`: summary pipeline (`normalize` → `filter-noise` → `build-sections` → `brief`/`rank` → `format`, driven by `summarize.ts`), summarizer input conversion (`summary-messages.ts`), recall (`recall-request.ts` parses the call, `recall-run.ts` runs it, `search-entries.ts` ranks, `grep-recall.ts` is the fork's grep profile), settings.
- `src/extract/`: one module per summary section (user messages, files, commits, tracked commands).
- `src/commands/`, `src/tools/recall.ts`: `/pi-vcc`, `/pi-vcc-recall` and the `vcc_recall` tool.

## Rules

- ~~Support the whole peer range~~ (upstream rule) — pi-vcc-mini targets `>=1.5.0` only; see fork rules above.
- `#N` refs in summaries are session-wide entry indices that `vcc_recall` resolves. Any change to which entries are indexed must keep them stable.
- Agents act on recall and summary text (headers, hint lines, `Ignored:` notes). Treat it as an interface: change it on purpose, and update the tests that pin it.
- The smart keep-tail limit (25k) is pi-vcc's own and does not follow Pi's `compaction.keepRecentTokens`.
- Tests that read settings set `PI_VCC_CONFIG_PATH` to a temp file, never the user's config. `tests/real-sessions.test.ts` runs only when `~/.pi/agent/sessions` exists.
- `research/` is git-ignored local data (real sessions, replays). Never commit it or quote session content in commits or PRs.
- Note user-facing changes in `CHANGELOG-fork.md` under `[Unreleased]`. `CHANGELOG.md` is upstream's file and must stay byte-identical to `upstream/master` (`git diff upstream/master -- CHANGELOG.md` empty) so a merge never conflicts in it.
- Versions are `<fork semver>+upstream.<upstream version>` (e.g. `1.0.4+upstream.0.12.1`): bump the fork patch even when a release only picks up upstream.
