---
name: prune-steering
description: Prune a repo's steering files (AGENTS.md, CLAUDE.md and what they point to) down to the lines that change the agent's behaviour.
disable-model-invocation: true
argument-hint: "[file ...]"
---

# Prune Steering

A **steering file** holds instructions for the agent: `AGENTS.md`, `CLAUDE.md`, and the instruction files they import or point to. Steering files only grow, because adding a rule feels safe and removing one feels risky. Be ruthless: every line pays context load on every session it is loaded in, and a line earns that only by changing what the agent does.

## Targets and evidence

- **Target**: a file this run prunes. With no arguments, every `AGENTS.md` and `CLAUDE.md` in the repo. With arguments, the named files. `CLAUDE.local.md` is personal and a target only when named. Either way, add the steering files in the repo that the targets import (`@path`) or point to, transitively: docs written for the agents working in the repo, and the repo's own skills. Files the repo ships as its product (a skills repo's skills, prompt templates) are evidence, and skills or files outside the repo are **external**. When a named file is a record or reference the agent consults instead of instructions (an ADR, a glossary, a README), say so and ask before taking it as a target.
- **Evidence**: everything the targets are checked against, read-only: README, manifests, config, CI, scripts, code and its comments, ADRs, glossary, and the other targets.
- **Contract**: the structure of a file or block that an installed skill writes and other skills read: its headings, fields, file names, order, and where it lives. Its **skeleton** belongs to that skill, which rewrites or parses it, so it stays exactly as the skill defines it. The **content** the repo filled into the skeleton is pruned like any other line.
- **Config dir**: the Claude Code configuration directory, `$CLAUDE_CONFIG_DIR` when set, otherwise `~/.claude`. Resolve it before reading anything user-level.
- **Always-loaded** or **on-demand**: in Claude Code, the root `CLAUDE.md` and its `@` imports load at every session start, and so does `AGENTS.md` when there is no `CLAUDE.md` or when `CLAUDE.md` imports it; hosts that read `AGENTS.md` natively load it at every start. Nested `CLAUDE.md` files, pointed-to docs, and skill bodies load on demand; a model-invoked skill's description is always loaded. A token cut from always-loaded material saves it in every session, so those cuts rank first.

## The three tests

Every line of every target goes through all three, kept lines included: a pointer that stays still has its wording tested.

1. **Single source of truth.** The fact also lives elsewhere: in the evidence, in another target, or twice in the same file. Keep the most executable copy: config or code first, then code comments, then a dedicated doc, the steering file last. A fact the agent finds with one file read or one command (scripts in a manifest, the directory layout, the formatter's config, the stack named in the README) is a copy of a cheap lookup. Keep only what looking cannot reveal: the unwritten convention, the reason behind a choice, the gotcha no config confesses. A navigation pointer earns its line only when its target is hard to find. A short operational rule whose reason lives in an ADR or doc is not a duplicate: the rule steers, the record explains.
2. **Sediment.** The line was true once and no longer is, or no longer applies: the library was swapped, the bug fixed, the path moved, the command renamed. Check every concrete claim (path, command, name, version, behaviour) against the repo; a dead link is sediment too.
3. **No-op.** The line changes nothing versus the agent's default. Three kinds:
   - **Default**: the model does it anyway. Best-practice advice, generic filler that would fit any repo, a preamble saying what the file is, a pointer to a skill that every host loading the file already lists.
   - **Enforced**: a linter, formatter, type checker, hook or CI job already enforces it. Read the repo's check scripts and CI before deciding.
   - **Review-only**: it only matters when judging a diff, such as consistency with surrounding code.

   A line can be true and on topic and still be a no-op. The user settles a doubtful one by deleting the line and watching whether the behaviour changes, running whichever skill or task reads it.

A line can fail more than one test, or fail in part; the candidate names every test it fails and quotes the failing part. When a candidate removes part of a line or section, it shows the text that remains, and that text passes all three tests too. A contract's skeleton is never a candidate. Mark ❓ any verdict the evidence cannot settle.

## Actions

Each candidate gets one action, listed in report order:

- **relocate**: hand-written content sitting inside a contract's skeleton moves out of it, to its own section beside the block, because the owning skill rewrites the block. Fix this first: the next run of that skill can erase it.
- **cut**: delete it.
- **pointer**: replace the line or section with one line naming its single source and when to read it. For material some tasks need that already lives elsewhere.
- **check**: build the deterministic check that enforces the rule in the linter, hook or CI the repo already runs, with the rule's reason in its message, then delete the line. A check the user declines leaves the line in place. This also applies to a line that passes the tests: a mechanical rule (a fixed pattern, a banned API, an import shape, a file location) that no check enforces yet is better held by a check than by steering.
- **standards**: move a review-only line to the coding-standards file the repo reads at review, creating `CODING_STANDARDS.md` when there is none.
- **extract**: a procedure with a predictable trigger (adding a route, writing a test) becomes a model-invoked skill whose description is the pointer. Error recovery has unpredictable triggers, so it stays inline as a symptom → cause table.

## Steps

### 1. Baseline

In Claude Code, ask the user to start a fresh session in the repo root, run `/context`, and send you the Memory files total, before anything changes; carry on while they do. That total also counts the config dir's own memory (its `CLAUDE.md`, the files it imports, its rules). On other hosts there is no baseline, and every figure in the report is relative.

### 2. Collect

Resolve the targets and the evidence. For each target, give its path, whether it is always-loaded or on-demand, its line count, and its tokens estimated as characters ÷ 4. When the baseline arrives, divide it by the same estimate over everything always-loaded, the config dir's memory included, and scale every figure from here on by that factor.

Meanwhile, dispatch a subagent to find the contracts. Brief:

> List the skills available here: those the host lists, those installed under `<config dir>/plugins` (`installed_plugins.json` gives each install path), and the repo's own skills. Read each skill's `SKILL.md` and sibling files for the files and blocks it writes or reads inside a repo: paths, file names, headings. For every one that matches a file or heading in `<targets and evidence>`, report the file or block, the skill that writes it and the skills that read it, its skeleton (what the skill fixes) versus its content (what the repo fills in), and where the skill expects it to live. Cite the skill file behind each claim.

Done when the contracts are back and every pointer in every target resolves to a target, to evidence, to something external, or to a dead link. A dead link is sediment; an external skill the host does not list may live elsewhere, so it gets ❓.

### 3. Consolidate

`AGENTS.md` is the shared home: every agent reads it, and Claude Code reads it through a `CLAUDE.md` that imports it. For each directory holding a `CLAUDE.md` that does not import its `AGENTS.md`, propose one:

- **Move**: there is only a `CLAUDE.md`, so its content moves into a new `AGENTS.md`.
- **Merge**: both exist, so `CLAUDE.md` merges into `AGENTS.md`, keeping one copy of whatever both say.

Either way, `CLAUDE.md` ends as `@AGENTS.md` on its first line and, below it, only the lines that apply to Claude Code alone: slash commands, hooks, `.claude/` paths, Claude-only skills and tools. The import works whatever the user's Claude Code settings and on Windows checkouts, where a symlink can turn into a text file. A block whose contract places it in `CLAUDE.md` moves to `AGENTS.md` too; tell the user that the owning skill's next run writes it into `CLAUDE.md` again.

When an `AGENTS.md` sits beside a `CLAUDE.md` or `CLAUDE.local.md` that does not import it, Claude Code skips the `AGENTS.md` by default; tell the user so, whatever they decide. Apply what they accept now, and run the tests on the result. Done when every such directory is consolidated or declined.

### 4. Test

Run the three tests over every line, reading the evidence each line touches. Each line ends either kept or as a candidate with its failed tests, an action and, for single source of truth and sediment, the evidence: `file:line`, or its name when it is not a file. Done when no line lacks a verdict.

### 5. Report

Group the candidates by action, in the order of **Actions**, numbering only the actions that have candidates. Number each group, and number its candidates under it: picking `2` takes the whole group, `2.3` that candidate alone. Any group with more than 10 candidates splits into subgroups, by file first and then by section (`2.1`, then `2.1.3`). Each group heads with its net saving, always-loaded and on-demand; material that moves on-demand shows as a `+`. Within a group, the largest saving comes first.

Each candidate is one line: number, location, a short quote, the tests it fails, ~tokens, ❓ when unsure, then after a dash the evidence or the destination.

```
**2 pointer** · always-loaded ~420 · on-demand ~0
- **2.1** AGENTS.md:14-31 "## Commands …" · single source · ~260 — package.json scripts
- **2.2** AGENTS.md:40 "Tests use the getter mock …" · single source · ~160 — comment at test/setup.ts:3
```

Close with the totals per action and a suggested pick: every candidate except the ❓ ones and the extractions, which each need the user's eye. Under the pick, name the candidates that must go together or that change with another pick. The user replies with numbers (`1, 2.2, 4-5`).

### 6. Apply

Apply only the picks, writing exactly the text each candidate shows. Before writing a pointer, a standards entry or an extracted skill, invoke the `writing-for-agents` skill when it is available. Build each picked check and run it once, so it passes on the pruned repo, before deleting its line. An extracted skill goes in the repo's existing skills directory, or in `.claude/skills/<name>/SKILL.md` when there is none, and omits `disable-model-invocation` so the agent reaches it from its description. Leave every change uncommitted, show `git diff --stat`, and give the figures before and after per target.

### 7. Verify

In Claude Code, ask the user to run `/context` in another fresh session and give the Memory files total before and after.

Then offer a second pass. Its value is a reading not anchored on this one's verdicts, so dispatch a fresh subagent: brief it to read the **Targets and evidence**, **The three tests** and **Actions** sections of this file (`<skill-dir>/SKILL.md`), and give it the target paths, the contracts, and any constraints the user set for this run, but none of this run's verdicts. Ask for its candidates, and run them through steps 5 and 6.
