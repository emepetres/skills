# Several plugins, grouped by where they are enabled

Supersedes ADR-0001.

The marketplace lists one plugin per **activation scope** — a set of skills you want switched on together in the same Profile or repo — instead of one plugin bundling every skill. Each plugin lives in `plugins/<plugin>/`, with its own `.claude-plugin/plugin.json` and `skills/`, and its marketplace entry points there with `source: "./plugins/<plugin>"`.

ADR-0001 assumed the whole set was the point. It stopped being true once skills started serving different places: `kill-bloat` and `setup-claude-code` only matter in the Profile that maintains Claude Code, while `faithful-translate` is useful almost anywhere. Every enabled plugin puts its skills' names and descriptions into every session's initial context, and a plugin is the smallest unit a Profile or repo can switch off (plugin skills ignore `skillOverrides`). So the grouping decides how finely context can be trimmed. Findings in `docs/research/multi-plugin-marketplace.md`.

## Considered Options

- **Keep one bundled plugin (ADR-0001).** Rejected: no way to enable part of it.
- **One plugin per skill.** Rejected: maximum manifests and versions for no gain — skills that are always enabled together gain nothing from being separate.
- **Several entries sharing `source: "./"`, each listing its `skills`.** Rejected: needs `strict: false` and no `plugin.json`, which moves metadata into `marketplace.json` against ADR-0002, and every plugin's cache copy is the whole repo.
- **An extra umbrella plugin with every skill.** Rejected: enabling it next to a partial plugin loads the same skills twice under two names. "Everything" means enabling every plugin.

## Consequences

- A skill belongs to exactly one plugin, and lives inside its directory. A plugin cannot reach files outside it (`..` is rejected, and only the plugin directory is cached); symlinks would work only for git installs and break on Windows checkouts and in `npx skills`.
- Each plugin has its own `version`, bumped only when its own skills change.
- Skills are namespaced by their plugin: `/writing:faithful-translate`, `/harness:kill-bloat`.
- The split broke every `emepetres-skills` install; the marketplace `renames` map is one-to-one and cannot move one plugin onto several. Regrouping later breaks installs the same way, so place a new skill in the right plugin from the start.
