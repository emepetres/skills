# Skills

A personal collection of agent skills, distributed as a Claude Code plugin marketplace and via the `skills` npm installer.

## Language

**Derived skill**:
A skill adapted from another repository's work.
_Avoid_: forked skill, vendored skill

**Host**:
An agent runtime a skill is published to, such as Claude Code or ChatGPT/Codex.
_Avoid_: platform, client, agent

**Profile**:
The configuration directory a Claude Code session runs under: `CLAUDE_CONFIG_DIR` when set, otherwise `~/.claude`.
_Avoid_: config dir, user profile
