# Skill docs for humans live outside the plugins

A skill's human-facing documentation (its `README.md`, its example assets and its `MAINTAINING.md`) lives in `docs/skills/<skill>/` at the repo root, not next to `SKILL.md`. The marketplace caches a whole plugin directory and `npx skills add` copies a whole skill directory, so docs inside either would ship with every install. No agent reads them at run time: the README is for people browsing GitHub, and `MAINTAINING.md` is for whoever changes the skill in this repo.

## Considered Options

- Inside the skill directory: self-contained and the default place GitHub shows, but every install carries the examples (about 1 MB for `excalidraw`).
- A `docs/` directory per plugin: it stays out of `npx skills` installs but still ships with every plugin install, which is the recommended route.

## Consequences

- Browsing a skill's directory on GitHub shows no README. The root `README.md` links each skill's docs from **Available skills**.
- `MAINTAINING.md` is a steering file: `AGENTS.md` tells the agent to read it before changing the skill, so it follows the same writing rules as any steering file.
- Moving a skill's docs later breaks every link to them, so a skill starts here.
