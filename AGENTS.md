# AGENTS.md

## Repo Purpose

Personal skills for everyday work, distributed two ways: as a Claude Code plugin marketplace with several plugins, and as individual skills via `npx skills@latest add emepetres/skills`.

Current plugins and their skills:

- `harness`: `setup-claude-code`, `kill-bloat`
- `writing`: `faithful-translate`, `email-draft-polisher`, `espanol-natural`, `draw`
- `engineering`: `prune-steering`

Keep every skill portable — no assumptions about the layout, tooling, or language of the project it's installed in. A skill must work installed globally or dropped into any repo.

## Layout

```
plugins/<plugin>/
  .claude-plugin/
    plugin.json         # the only source of truth for this plugin's version/author/license/keywords
  skills/<skill-name>/
    SKILL.md            # required; frontmatter `name` + `description`, then the body
    agents/openai.yaml  # optional; only for skills also published as OpenAI skills
    CREDITS.md          # only for derived skills; never mentioned in SKILL.md
.claude-plugin/
  marketplace.json      # catalog only: one entry per plugin with name, source, description, category
docs/skills/<skill-name>/
  README.md             # optional; the skill's front page for people on GitHub
  MAINTAINING.md        # optional; what else must change when the skill changes
  examples/             # optional; images the README shows
```

A skill's human-facing docs live in `docs/skills/<skill-name>/`, outside its plugin, so they never ship with an install; link them from the root `README.md`. See ADR-0010.

Before changing a skill, read its `MAINTAINING.md` when it exists.

Plugins are grouped by **activation scope**: the skills in a plugin are the ones a Profile or repo wants switched on together, because a plugin is the smallest unit that can be enabled or disabled. See ADR-0008.

`agents/openai.yaml` carries the ChatGPT/Codex presentation layer (`display_name`, `short_description`, `icon`, `accent_color`) plus a `policy` block listing products and `allow_implicit_invocation`. Add it only when the skill is published to OpenAI hosts too; Claude Code ignores it. Set `allow_implicit_invocation: true` to match a Claude skill that is model-invoked.

## Adding Or Renaming A Skill

1. Pick the plugin by where the skill should be enabled. If it would be switched on in places no existing plugin is, create a new plugin: `plugins/<plugin>/.claude-plugin/plugin.json` plus an entry in `marketplace.json`. Regrouping later breaks installs, so place it right the first time.
2. Create `plugins/<plugin>/skills/<name>/SKILL.md`.
3. Bump `version` in that plugin's `plugin.json`, and only that one. Installed copies only pick up new or changed skills on a version change, so bump it for content edits too — not just for new skills.
4. Add the skill under its plugin in the **Available skills** list in `README.md`, and to the `description` in its `plugin.json`.
5. Merge to `main`. The marketplace serves the default branch, so a skill on a feature branch is not installable.

## Manifest Gotchas

These are not obvious from the files, and one of them broke the marketplace once. Keep this list operational — the *why* behind the manifest shape lives in `docs/adr/`:

- `marketplace.json` requires `name`, `owner`, and a `plugins` array. A top-level `skills` array is invalid and makes `/plugin marketplace add` fail outright.
- Each plugin entry in `marketplace.json` uses `source: "./plugins/<plugin>"`. A plugin cannot reach files outside its directory — `..` paths are rejected and only the plugin directory is cached — so a skill lives inside its one plugin, without symlinks. See ADR-0008.
- `plugin.json` needs no `skills` field: each plugin discovers its own `skills/` directory.
- There is no root `plugin.json`. The repo root is the marketplace, not a plugin.
- A marketplace plugin entry needs only `name`, `source`, and `description` (plus optional `category` and `homepage`). Keep `version`, `author`, `license`, and `keywords` out of it — Claude Code reads those from the plugin's own `plugin.json`, and duplicating them there just creates two things to bump. See ADR-0002.

## Writing Skills

Follow `writing-for-agents` (Matt Pocock's skills plugin) for the document mechanics: description as context pointer, single source of truth per rule, positive phrasing over prohibitions, leading words over restated triads.

Repo-specific conventions on top of it:

- Skills here are user-invoked: set `disable-model-invocation: true` and write the `description` as a one-line summary for the human. A skill may omit the flag only as a justified exception, when its value depends on an agent or another skill reaching it without the user asking; its `description` then also says when to load it. See ADR-0009.
- Keep everything in `SKILL.md` until it stops being legible, then split reference into sibling files and point at each from the step or branch that needs it.
- Add scripts only for deterministic, repeated operations — validation, formatting, explicit error handling.

## Licensing

Root license is MIT under Javier Carnero. If a skill derives from another repo, name the source and its authors in a `CREDITS.md` inside the skill directory, and preserve any upstream license and copyright in a `LICENSE` beside it. Keep both out of `SKILL.md`. See ADR-0004.

## Agent skills

### Issue tracker

Issues live as GitHub issues on `emepetres/skills`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles, used verbatim as label strings. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context — a root `GLOSSARY.md` plus `docs/adr/`, both created lazily. See `docs/agents/domain.md`.

### Deliverables and verification

The deliverable is prose: `plugins/<plugin>/skills/<name>/SKILL.md`. There is no application, build, or test suite, so skills that assume compilable code map onto documents instead — a module is a skill directory, its interface is the `description` frontmatter, and verification means invoking the skill on a real task and judging the output. `/code-review`'s Standards axis reads `writing-for-agents` plus **Writing Skills** above. Closing checklist for any skill change lives in `docs/agents/issue-tracker.md`.
