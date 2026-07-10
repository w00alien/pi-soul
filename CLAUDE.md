# CLAUDE.md

Guidance for working in this repo.

## What this is

`pi-soul` is a single-file extension for [pi](https://github.com/earendil-works/pi) (the `@earendil-works/pi-coding-agent` coding agent). It replaces **only the opening role paragraph** of pi's system prompt with the rendered contents of a user-editable `soul.md` template, leaving everything pi builds afterward (Available tools, Guidelines, Pi documentation paths, project context, skills, footer) byte-for-byte untouched.

The entire extension is `index.ts`. Everything else is packaging, an example template, and docs.

## Files

- `index.ts` — the extension (default-exported `piSoul(pi)` factory). The only source file.
- `soul.example.md` — sample template to copy to a real template location.
- `README.md` — user-facing install/usage docs.
- `package.json` / `tsconfig.json` — dev tooling only; pi loads the TS directly (no build step).

## How it works (the load-bearing facts)

- **Hook:** `pi.on("before_agent_start", ...)`. This fires once per user turn and receives the **fully-assembled** `event.systemPrompt` string plus `event.systemPromptOptions` (`BuildSystemPromptOptions`). Returning `{ systemPrompt }` overrides the prompt for that turn; the override resets afterward, so template edits go live on the next message.
- **The swap is a string split, not a rebuild.** `buildSystemPrompt()` is NOT publicly exported, and setting `customPrompt` takes a different code path in pi that *drops* the tools list and guidelines. So we must not reconstruct the prompt. Instead we split `event.systemPrompt` at the literal marker `"\n\nAvailable tools:"` and prepend the rendered role. Everything from the marker onward is preserved verbatim. **If pi ever renames that section header, the marker in `index.ts` must be updated** — this is the extension's one structural dependency on pi internals.
- **Template lookup** (first match wins, re-read every turn): `<cwd>/.pi/soul.md` (only when `ctx.isProjectTrusted()`), then `<agentDir>/soul.md`. `agentDir` comes from the exported `getAgentDir()`, which honors the `PI_CODING_AGENT_DIR` env override — do not hardcode `~/.pi/agent`.
- **Variables** are mustache-style `{{name}}` (chosen to avoid clashing with pi's `$1`/`${1:-…}` positional prompt-template syntax). Unknown names are left as-is. Values come from `systemPromptOptions` and the exported `getReadmePath()`/`getDocsPath()`/`getExamplesPath()` — never invent data the prompt didn't already have.
- **No-ops (must never corrupt a turn):** bail if `systemPromptOptions.customPrompt` is set (user already replaced the whole prompt via `SYSTEM.md` / `--system-prompt`), if the marker is absent, if no template is found, or if reading/rendering throws. On any of these the default role stays.

## Public API surface used

All imported from `@earendil-works/pi-coding-agent` (confirmed present in its `dist/index.d.ts`): `ExtensionAPI`, `BuildSystemPromptOptions` (types), and `CONFIG_DIR_NAME`, `getAgentDir`, `getReadmePath`, `getDocsPath`, `getExamplesPath` (runtime values). Command output uses `ctx.ui.notify(msg, type)` and `ctx.ui.select(title, lines)`; the `/soul` command reads `ctx.getSystemPromptOptions()` (available in command handlers).

## Dev & test

Typecheck (the fast inner loop):

```sh
npm install         # first time: pulls pi types + @types/node
npx tsc --noEmit
```

Run against real pi without installing:

```sh
pi -e ./index.ts -p "say hi"     # -e loads the extension; -p is headless one-shot
```

**Verifying the prompt swap without a provider/API key.** The provider call happens *after* the prompt is assembled, so a missing key (a `401`) does not block verification. Load a throwaway observer extension that dumps the effective prompt on `agent_start`, and point pi at an isolated agent dir so you don't touch `~/.pi`:

```sh
export PI_CODING_AGENT_DIR="$PWD/.sandbox/agentdir"   # isolated; put a soul.md here
export SOUL_DUMP="$PWD/.sandbox/effective-prompt.txt"
# observer.ts: pi.on("agent_start", (_e, ctx) => writeFileSync(process.env.SOUL_DUMP, ctx.getSystemPrompt()))
pi -e ./index.ts -e ./.sandbox/observer.ts -p "hi"   # 401 is fine; the dump is written first
```

Then assert the dump starts with your role and still contains `Available tools:` / `Guidelines:`. Cases worth checking: template present (swap happens), no template (default kept), `--system-prompt X` (no-op), empty/broken template (default kept).

Interactive check: run `pi -e ./index.ts`, submit a prompt, then `/soul` to preview the active template path and rendered role.

## Conventions

- Keep the extension resilient: any failure path must fall back to pi's default role, never throw into the agent turn.
- Tabs for indentation (matches pi's own source and the existing files here).
- Don't add a build step or move logic out of `index.ts` without reason — a single self-contained file is the point.
