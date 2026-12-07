# skills

Practical skills for my everyday needs.

## Quickstart

### Via Claude Code plugin marketplace (Recommended)

Add this repo as a plugin marketplace, then install the plugin:

```shell
/plugin marketplace add emepetres/skills
/plugin install emepetres-skills@emepetres-skills
```

The plugin bundles every skill in this repo. Skills are namespaced under the
plugin, so `faithful-translate` becomes `/emepetres-skills:faithful-translate`.

To pick up new versions later, run `/plugin marketplace update emepetres-skills`.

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

Current installable skills in this repo:

- `faithful-translate` — translate documents and technical content between languages faithfully.
- `email-draft-polisher` — rewrite drafts, ideas, or threads into clear, cordial, professional emails.
- `setup-claude-code` — set up or refresh the Claude Code profile: the `~/.claude-code` config clone, the `claude-code` launcher, and the `ccc` shortcut. Invoke it by name.
- `kill-bloat` — measure what the active Claude Code profile loads into every session's initial context, and switch off (or back on) what you don't use. Invoke it by name.

## Setting up a new machine

`setup-claude-code` gives a fresh machine the Claude Code profile. It needs `git` and the Claude Code CLI (`claude`) on `PATH`. On Windows, that means Git for Windows, which Claude Code requires anyway.

1. Install the plugin from a terminal. This works for both the CLI and the Desktop app, since they share the plugin installation:

   ```shell
   claude plugin marketplace add emepetres/skills
   claude plugin install emepetres-skills@emepetres-skills
   ```

2. Start a new session — `claude` in a terminal, or a local session in the Desktop app's Code tab — and run:

   ```shell
   /emepetres-skills:setup-claude-code
   ```

   If a session was already open, run `/reload-plugins` first.

3. Open a new terminal and start the profile with `ccc` (or `claude-code`). The profile keeps its own config in `~/.claude-code`, so it asks you to log in once.

Rerun step 2 at any time to refresh the profile. It pulls the latest config and installs any new dependencies.

## Manual install

If you prefer, you can also copy a skill directory from `skills/` into your agent's local skills directory and reload the agent.
