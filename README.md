# pi-soul

A [pi](https://github.com/earendil-works/pi) extension that lets you replace **only the role paragraph** of the agent's system prompt with your own text — its "soul" — while leaving everything pi builds after it (the Available tools list, Guidelines, pi documentation paths, project context, and skills) exactly as pi generates them.

## What it changes

Pi's default system prompt opens with a fixed paragraph:

> You are an expert coding assistant operating inside pi, a coding agent harness. You help users by reading files, executing commands, editing code, and writing new files.

pi-soul swaps **just that opening paragraph** for the rendered contents of your `soul.md`. The rest of the prompt is preserved byte-for-byte.

It does this by hooking pi's `before_agent_start` event, which hands the extension the fully-assembled prompt string. pi-soul replaces the text before the `Available tools:` marker and returns the result. Because the override is re-applied every turn, edits to `soul.md` take effect on your next message — no restart needed.

## Install

Pick one:

- **Global (all projects):** copy or symlink this folder into your pi extensions dir:
  ```sh
  ln -s "$(pwd)" ~/.pi/agent/extensions/pi-soul
  ```
- **Project-local:** place it under `<project>/.pi/extensions/pi-soul/` (loads once the project is trusted).
- **`settings.json`:** add the path under `"extensions"`.
- **Quick test (no install):** `pi -e ./index.ts`

Then create your template (see below). Run `npm install` if you want type-checking during development (`npx tsc --noEmit`); it is not required to run the extension — pi loads the TypeScript directly.

## The `soul.md` template

pi-soul looks for a template in this order (first match wins, re-read every turn):

1. `<cwd>/.pi/soul.md` — project-local, **only honored when the project is trusted**
2. `~/.pi/agent/soul.md` — global (respects `PI_CODING_AGENT_DIR` if set)

If neither exists, pi-soul does nothing and pi's default role is kept. Copy [`soul.example.md`](./soul.example.md) to one of those paths to get started.

### Variables

Use `{{name}}` anywhere in the template. Values come from the same data pi used to build the prompt. Unknown names are left untouched.

| Variable | Value |
| --- | --- |
| `{{readmePath}}` | Absolute path to pi's README |
| `{{docsPath}}` | Absolute path to pi's docs directory |
| `{{examplesPath}}` | Absolute path to pi's examples directory |
| `{{cwd}}` | Current working directory |
| `{{date}}` | Current date, `YYYY-MM-DD` |
| `{{tools}}` | Comma-separated list of active tools |
| `{{guidelines}}` | Active guideline bullets (one per line) |

## The `/soul` command

Run `/soul` in a pi session to see which template is active (and its path) and the exact role text it currently produces, or a note that the default role is in use.

## When pi-soul stays out of the way (no-ops)

- No `soul.md` template found, or the template renders empty.
- A full custom prompt is active (`SYSTEM.md` or `--system-prompt`) — pi-soul won't touch a prompt you've already replaced wholesale.
- The assembled prompt lacks the expected `Available tools:` marker.
- The template file can't be read — the agent turn proceeds with pi's default role rather than failing.
