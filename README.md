# skills

Practical skills for my everyday needs.

## Quickstart

### Via Claude Code plugin marketplace (Recommended)

Add this repo as a plugin marketplace, then install only the plugins you need:

```shell
/plugin marketplace add emepetres/skills
/plugin install writing@emepetres-skills
/plugin install harness@emepetres-skills
/plugin install engineering@emepetres-skills
```

Each plugin groups the skills you'd enable together (see **Available skills**). Every enabled plugin adds its skills to each session's initial context, so enable a plugin only in the profiles or repos that use it. A repo can switch off a plugin your profile enables by setting it to `false` under `enabledPlugins` in its `.claude/settings.json`.

Skills are namespaced under their plugin, so `faithful-translate` becomes `/writing:faithful-translate`.

To pick up new versions later, run `/plugin marketplace update emepetres-skills`.

### Migrating from `emepetres-skills`

The single `emepetres-skills` plugin was split into `harness` and `writing`. Uninstall the old one and install the plugins you want:

```shell
/plugin uninstall emepetres-skills@emepetres-skills
/plugin marketplace update emepetres-skills
/plugin install writing@emepetres-skills
/plugin install harness@emepetres-skills
```

Update any `/emepetres-skills:<skill>` invocations, and any `emepetres-skills@emepetres-skills` keys in `enabledPlugins`, to the new plugin names.

### Via NPM Installer

Alternatively, install using the `skills` installer:

```bash
npx skills@latest add emepetres/skills
```

Then:

1. Pick the skills you want to install.
2. Choose which coding agent(s) you want to install them for.
3. Restart your agent if needed so it picks up the new skills.

## Available skills

Current installable skills in this repo, by plugin:

**`writing`**

- `faithful-translate` — translate documents and technical content between languages faithfully.
- `email-draft-polisher` — rewrite drafts, ideas, or threads into clear, cordial, professional emails.
- `espanol-natural` — write and rewrite Spanish (Spain) that reads naturally, for the rest of the session. The skill itself is in Spanish. Invoke it by name.
- [`draw`](docs/skills/draw/README.md) — draw a diagram, chart or pen illustration as an editable image: a `*.excalidraw.png` (default) or `*.excalidraw.svg` that renders anywhere and reopens editable in excalidraw.com and the VS Code Excalidraw extension. Needs Node.js 22.2+ and an installed Chrome, Edge, Chromium or Firefox. Invoke it by name with what to draw and where to put it.

**`harness`**

- `setup-claude-code` — set up or refresh the Claude Code profile: the `~/.claude-code` config clone, the `claude-code` launcher, and the `ccc` shortcut. Invoke it by name.
- `kill-bloat` — measure what the active Claude Code profile loads into every session's initial context, and switch off (or back on) what you don't use. Invoke it by name.

**`engineering`**

- `prune-steering` — prune a repo's steering files (`AGENTS.md`, `CLAUDE.md` and what they point to) down to the lines that change the agent's behaviour. Invoke it by name, optionally with the files to prune.

## Setting up a new machine

`setup-claude-code` gives a fresh machine the Claude Code profile. It needs `git` and the Claude Code CLI (`claude`) on `PATH`. On Windows, that means Git for Windows, which Claude Code requires anyway.

1. Install the plugin from a terminal. This works for both the CLI and the Desktop app, since they share the plugin installation:

   ```shell
   claude plugin marketplace add emepetres/skills
   claude plugin install harness@emepetres-skills
   ```

2. Start a new session — `claude` in a terminal, or a local session in the Desktop app's Code tab — and run:

   ```shell
   /harness:setup-claude-code
   ```

   If a session was already open, run `/reload-plugins` first.

3. Open a new terminal and start the profile with `ccc` (or `claude-code`). The profile keeps its own config in `~/.claude-code`, so it asks you to log in once.

Rerun step 2 at any time to refresh the profile. It pulls the latest config and installs any new dependencies.

## Manual install

If you prefer, you can also copy a skill directory from `plugins/<plugin>/skills/` into your agent's local skills directory and reload the agent.

## Credits

`prune-steering` and `kill-bloat` build on the context-pruning lessons of the AI Hero course by Matt Pocock. `prune-steering` also draws on the `retro` skill from [mattpocock/skills](https://github.com/mattpocock/skills).
