---
name: kill-bloat
description: Measure what the active Claude Code profile loads into every session's initial context, and switch off (or back on) what you don't use.
disable-model-invocation: true
argument-hint: "[check]"
---

# Kill Bloat

Every request carries a **payload** before the user types a word: system prompt, tool schemas, the deferred-tool list, the skills catalogue, MCP instructions, memory files, reminders. This skill measures it from a real capture, pairs each piece with the **switch** that removes it, and rewrites the profile with the switches the user picks.

- **Item**: one measurable piece of the payload — a tool, a skill, an MCP server, a prompt section, a memory file.
- **Switch**: a setting that removes items from the payload or brings them back. A **group switch** covers many items at once (`disableClaudeAiConnectors`, disabling a plugin); a **single switch** covers one (`permissions.deny: ["CronCreate"]`).
- **Target**: the one settings file a run changes, either the profile's or the current repo's. The recommendations are judged against what the target is used for.

The skill holds no list of switches. Claude Code changes often, so the catalogue comes fresh from the official docs on every run.

`payload.py` sits beside this file and needs Python 3.9+. Run it as `python3 <skill-dir>/payload.py` (`python` on Windows). If no Python 3 is available, say so and stop.

**Check mode.** Invoked as `/kill-bloat check`, the run only verifies the last apply and closes it, with no new proposal and no subagents:

1. Do step 1 up to the settings list; there is no target to choose.
2. Run `payload.py check --settings <every settings file from step 1>`. It prints a block per target with switches applied and not yet verified. On `nothing to check`, say so and stop. On `missing`, `stale` or `no capture since the baseline`, give the capture instructions from step 2 and stop.
3. Give the **before/after** (step 3) for each target. For a ✘, find the cause and offer the corrected switch; if the user takes it, apply it through step 5, which also records it.
4. For each target not recorded in step 3, run `payload.py mark` (with `--cwd <target>` when the target is a directory), passing each ✘ left unfixed as `--declined "<switch> | no effect"`. The current capture becomes the baseline, and the applied list clears.
5. Offer `payload.py prune` (step 6), and finish.

## 1. Locate the profile and choose the target

1. The **profile** is `CLAUDE_CONFIG_DIR` when set, otherwise `~/.claude`. Name it to the user.
2. `claude --version` must be 2.1.274 or later, the first version whose capture writes `index.jsonl`. When it is older, tell the user to update and stop.
3. List the settings files that shape this session, each with whether it exists:
   - profile: `<profile>/settings.json`
   - repo: `.claude/settings.json` and `.claude/settings.local.json` at the root of the current repo
   - managed: any managed or remote settings in the profile (such as `remote-settings.json`) and the OS managed-settings path
4. Ask the user for the target. Offer the repo targets only when the current directory is inside a repo:
   - **Profile**, `<profile>/settings.json`: applies to every session under this profile, in any repo.
   - **Repo, shared**, `<repo>/.claude/settings.json`: committed with the repo, so it applies to everyone who works in it.
   - **Repo, local**, `<repo>/.claude/settings.local.json`: only this user, only in this repo.

## 2. Check the capture

Run `payload.py report --settings <every settings file from step 1>`, adding `--cwd <repo root>` when the target is a repo (it reads the profile from `CLAUDE_CONFIG_DIR`, else `~/.claude`; pass `--profile` only to measure another one). With `--cwd` it uses only captures taken from that directory, because the repo's own settings, skills and memory files change the payload. The first lines give `capture_dir`, `status`, the capture's `cwd`, and the `request` file:

- `ok`: continue to step 3.
- `old`: the capture is more than 24 h old, and Claude Code or its plugins may have changed since. Offer to regenerate it, and continue only if the user declines.
- `missing` or `stale`: `stale` lists the settings files changed after the capture. Give the instructions below and stop.

**Generating a capture.** The user runs it in a new terminal, from the repo root when the target is a repo, through the same command that normally starts this profile (`claude`, or a launcher that sets `CLAUDE_CONFIG_DIR`):

- PowerShell: `$env:CLAUDE_CODE_ENABLE_TELEMETRY="1"; $env:OTEL_LOG_RAW_API_BODIES="file:<capture_dir>"; claude`. Close that terminal afterwards, because `$env:` outlives the session.
- bash/zsh: `CLAUDE_CODE_ENABLE_TELEMETRY=1 OTEL_LOG_RAW_API_BODIES="file:<capture_dir>" claude`

In that interactive session (not `claude -p`), the user invokes this skill straight away. The session captures its own start, and the report leaves out the user's message, so no separate `Hello!` session is needed. The capture stays on this machine: no OTEL exporter is set, so nothing is sent anywhere. Set the variables in the shell, because Claude Code ignores OTEL variables in project settings.

## 3. Measure, look up switches, survey the target

Dispatch two subagents at once, then measure while they run.

- **Look up.** Brief:

  > From the current official Claude Code documentation (code.claude.com/docs: settings, permissions, env-vars, mcp, skills, plugins, sub-agents, memory), list every setting and environment variable that removes something from the initial context sent to the model, or adds something back: tools, MCP servers and claude.ai connectors, skills, plugins, agent types, system-prompt sections, reminders, feature instructions. For each, give: the key and the value that disables or enables it; the settings scopes it is valid in; how its values from user, project and local settings combine, and whether a project or local file can turn back on what the user settings turn off; what it removes; whether it is a group switch or a single switch; what the feature does, concretely (the action Claude takes with it and when it fires); and the main consequence of turning it off. Include the `permissions.deny` rule syntax for built-in tools, MCP servers and MCP tools, how plugins and their skills are disabled, and how a skill is made user-invocable only. Say whether the docs confirm that each switch removes its items from the context, or only blocks their use. Mark anything you could not verify. Cite URLs.

- **Survey.** Brief, with the paths filled in:

  > Read the Claude Code request at `<request file from the report>`: its skills catalogue, agent types, tools and MCP servers. Then read the target. For a profile (`<profile>`): its memory files, `settings.json` including any free-text notes, the plugins installed under `plugins/`, and its usage history (`history.jsonl`, and the session transcripts under `projects/`, counting how often each tool, skill and agent is called). For a repo (`<repo root>`): README, AGENTS.md or CLAUDE.md, manifests and lockfiles, CI config, `.claude/`, `.mcp.json`, and which file types it holds. Report: (1) what the target is mainly used for, and the languages, tools, file types and integrations it relies on, each with its evidence; (2) every set of items in the request that do the same job, saying for each item whether it comes from a plugin the user installed, from the repo, from Claude Code itself, or from claude.ai; (3) installed plugins whose skills this target never calls on. Report names and descriptions; the request holds private data, so quote none of it.

- **Measure.** Use the `report` output from step 2. It lists `groups` and `items` with estimated tokens, and folds items under 50 tokens into one line per group. The estimates are the real `usage` total split by character share, so they add up to the true total. Then read every settings file from step 1, and note for each key its current value and the scope that sets it.

When the report has a `compare` section, open with the **before/after**: the payload total before and after, then one line per switch listed under `applied after the baseline`, judged against `removed` and `added`:
- ✔ with the tokens it saved: its items appear under `removed`
- ✘ no effect: its items are still in the payload. Find the cause, usually a wrong name, and carry the fix into step 4 as a row.

The capture outranks the docs: a switch verified ✔ here keeps no ❓ in step 4, whatever the docs say.

When the survey returns, ask the user what the target is mainly for. Offer the survey's answer as a guess to confirm or correct. The confirmed **usage** drives the advice in step 4.

## 4. Propose

Pair every item in the report with the switches that remove it.

Each switch makes one **row**: a number, the switch, its ~tokens, what it does, what flipping it changes, and the advice.

- **What it does** is concrete: the action Claude takes with the feature and when it fires, so a user who has never heard of the feature can tell whether they use it. "Account plugin with 18 skills" or "niche admin skills" fail that test; "Writes and edits Word `.docx` files when you ask for a Word document" passes.
- **If you flip it** names the main consequence the user will notice.
- **Advice** carries one of ✅ 🤔 ⚠ 🔒, plus ❓ when it applies, judged against the usage:
  - ✅ flip it: the usage never calls on what is on, or needs what is off
  - 🤔 your call: useful for part of the usage
  - ⚠ leave it: the usage depends on its current state
  - 🔒 locked: a scope the target cannot override sets it; name the scope, and the change there that would do it
  - ❓ unverified: neither the docs nor an earlier before/after confirm it removes its items from context; the next capture will tell

**Layout.** Two halves, as nested Markdown lists, so indentation carries the hierarchy:

- **Turn off**: what the payload carries now. ~Tokens is the measured cost. A row that a settings file turns on names that scope.
- **Turn back on**: what a switch keeps out now. ~Tokens is the last measured cost, from `removed` or `absent since earlier captures`; `?` when no capture ever measured it. Each row names the scope that keeps it off.

Each half heads with its total. Inside it, the sections come in a fixed order, each a bold line with its total: built-in tools, Claude Code skills, claude.ai skills, plugins, MCP servers and connectors, agent types, prompt and environment. An item changes half when its state flips, and keeps its section. Within a section, group switches and standalone switches go by cost, largest first.

A group switch gets a number and a bold switch, and shows the group total. Its members are indented under it, numbered `4.1`, `4.2`, …. Picking `4` takes the whole group; picking `4.2` takes that member alone. Numbers run on across both halves, so every number is unique.

A ✅ or 🤔 row is one line: the number, switch, ~tokens and advice, then after a dash what it does and, after `→`, what flipping it changes. ⚠ and 🔒 rows are settled, so each section folds them into one closing line, `Leave as is: 16 deny SendMessage, TaskStop ~9 · 18 deny WebSearch ~4`; a group with a ✅ or 🤔 member stays unfolded.

```
### Turn off: in the payload now (~3,900)

**Built-in tools** (~3,100)
- **4** **`permissions.denyInsteadOfPrompting: true`** · ~1,877 · ⚠
  - **4.1** deny `AskUserQuestion` · 1,868 · ⚠
  - **4.2** deny `EnterPlanMode`, `ExitPlanMode` · ~9 · 🤔 — Claude switches itself into plan mode, then shows the plan for approval → plan mode only through Shift+Tab
- **10** deny `Glob` · 274 · ✅ — Finds files by name pattern → Claude uses `find` in Bash
- Leave as is: 16 deny `SendMessage`, `TaskStop` ~9 · 18 deny `WebSearch` ~4

### Turn back on: kept out now (~25,000)
```

Put the advice legend after the second half.

Rules for rows:

- **Payload only.** A row exists only for what the payload carries, or what a switch currently keeps out of it. A skill marked `disable-model-invocation: true` never enters the catalogue, so it gets no row. Name a skill in a switch by its catalogue name, as the report gives it.
- **Typed-only skills.** A skill that is in the catalogue but only ever typed by the user (its description says Claude never calls it, as with `/ship` or `/loop`) costs tokens for nothing. Making it user-invocable only removes it from the catalogue, and the user can still type it.
- **One switch per row.** Members under 50 tokens may share a row when they are one feature (`CronCreate`, `CronDelete`, `CronList`).
- **Core capabilities** (`Bash`, `Read`, `Edit`, `Write`, `Agent`, `Skill`, `ToolSearch`) get no row. Name them, with their cost, in the list after the halves.

Four rules shape the advice:

- **Overlap.** When two items do the same job, the one the user chose wins: a plugin they installed, or a skill the repo ships or its AGENTS.md or CLAUDE.md names. Advise ✅ for the other one, usually the Claude Code or claude.ai copy, and name the winner after `→` ("`/code-review` stays, from mattpocock-skills"). The reverse also holds: a plugin loses to a built-in feature or another plugin when the usage favours that one, and a plugin the target never calls on is a ✅ to turn off.
- **Profile target.** Something only some repos need is a ✅ to turn off in the profile; say which repos need it, and that a repo-target run can turn it back on there.
- **Repo target.** Advise in both directions: the profile's plugins and features this repo never calls on are a ✅ to turn off here, and what the profile turns off that this repo needs is a ✅ to turn back on here. When the docs say a repo scope cannot undo the profile's value, mark the row 🔒.
- **Declined before.** A switch under `declined before` gets 🤔, with the date and reason after the advice. It returns to ✅ only when the usage has changed since.

After the halves, list **items with no known switch** and the core capabilities, with their cost, so every token is accounted for. Memory files (`CLAUDE.md`, `AGENTS.md`) go in this list as well: shortening them is editing work, and the user does it outside this skill.

Close with a suggested pick: the ✅ rows, and the total they save. The user replies with numbers (`1, 4, 6.2, 8-10`). Every change goes to the target file.

## 5. Apply

1. Copy the target file to `<capture_dir>/before-<file name>`, so the diff shows this run's changes alone. If the target file is outside git, also copy it to `<file>.bak`. When the target is `.claude/settings.local.json`, check that git ignores it, and tell the user if it doesn't.
2. Merge the picked switches into the target file, creating it if needed, and leave every other key as it is:
   - Add entries to `permissions.deny` only if they are not already there.
   - To turn something back on, remove the entry or revert the key.
   - When a group and some of its members are both picked, write only the group switch.
3. Show `git diff --no-index <copy> <target file>`. If the target file is in a git repository, tell the user the change is uncommitted and leave the commit to them.
4. Record the run: `payload.py mark` (with `--cwd <repo root>` for a repo target), `--applied` followed by each switch as written to the file, and `--declined "<switch> | <reason>"` for each ✅ row the user left out, with their reason or `not picked`. The next report compares against this capture and verifies each applied switch.

## 6. Close

Settings load at startup, so the user has to restart before the change shows. Give the capture command from step 2 again, and ask them to invoke `/kill-bloat check` in the new session: it verifies this run's switches and closes it, without a new proposal. Offer `payload.py prune`, which deletes every capture except the latest session's and the baseline. Captures hold the full prompt, memory files and account metadata.
