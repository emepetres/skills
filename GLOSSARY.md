# Skills

A personal collection of agent skills, distributed as a Claude Code plugin marketplace and via the `skills` npm installer.

## Language

**Derived skill**:
A skill adapted from another repository's work.
_Avoid_: forked skill, vendored skill

**Host**:
An agent runtime a skill is published to, such as Claude Code or ChatGPT/Codex.
_Avoid_: platform, client, agent

**Steering file**:
A file whose content is instructions for the agent, such as `AGENTS.md`, `CLAUDE.md`, and the instruction files they import or point to. Records and references the agent consults, such as ADRs, the glossary, or the README, are not steering files.
_Avoid_: memory file, instructions file, context file

**Contract**:
The structure of a file or block that one skill writes and other skills read: its headings, fields, file names and order. Its **skeleton** belongs to the skill that defines it; the content a repo fills in belongs to the repo.
_Avoid_: template, format, generated content

**Profile**:
The configuration directory a Claude Code session runs under: `CLAUDE_CONFIG_DIR` when set, otherwise `~/.claude`.
_Avoid_: config dir, user profile

**Editable image**:
A PNG or SVG file that renders as an ordinary image and also carries the Excalidraw drawing it was exported from, so it can be reopened and edited.
_Avoid_: embedded image, smart image
