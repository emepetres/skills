---
name: setup-claude-code
description: Set up or refresh the Claude Code profile on this machine — the ~/.claude-code config clone, the claude-code launcher, and the ccc shortcut.
disable-model-invocation: true
---

# Setup Claude Code

Gives this machine a Claude Code **profile**: a separate Claude Code configuration, kept apart from `~/.claude` and Claude Desktop.

- **Config**: `~/.claude-code`, a clone of `https://github.com/emepetres/.claude-code`, fast-forwarded to `origin`.
- **Launcher**: `claude-code` in `~/.local/bin`. It runs `claude` from `PATH` with `CLAUDE_CONFIG_DIR=~/.claude-code` and passes every argument through unchanged.
- **Shortcut**: `ccc`, which calls the launcher. It is created only when no other command, alias, or function already uses the name.
- **Dependencies**: whatever the config needs at runtime, such as `jq` for its status line. The config clone owns that list: its `install-deps.sh` installs them, and the setup runs it under bash after the launchers. A config without the script reports `skipped deps`.

The scripts beside this file do all the work. They are idempotent: launchers are rewritten from their templates whenever they drift, and `~/.local/bin` is added to `PATH` when it is missing.

## Run

Pick the script for the OS and run it from this skill's directory:

- **Windows**: `powershell.exe -ExecutionPolicy Bypass -File <skill-dir>/setup.ps1`. Run it with the user's profile loaded (without `-NoProfile`) so that PowerShell aliases count as shortcut clashes.
- **Linux / macOS**: `bash <skill-dir>/setup.sh`

## Report

Each output line reads `<status> <item>: <detail>`:

- `ok`: already correct, nothing changed.
- `created` / `updated`: changed. An `updated` launcher is followed by its diff.
- `skipped`: left alone on purpose, for example `ccc` was already taken.
- `failed`: the script stopped at this line and exited 1.

Relay each item and its status to the user. If a line says `updated`, quote its diff. If `PATH` changed, tell the user to open a new terminal.

If a dependency line says to restart, tell the user to restart Claude Code.

When the script reports `failed`, relay the remedy it names and hand the fix to the user — for example, a `sudo` install command the script could not run without a password. The config clone may hold their unpushed work, so it changes only through `git pull --ff-only`. Rerun the script once they have resolved it.
