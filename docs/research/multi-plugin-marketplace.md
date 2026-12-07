# Splitting this marketplace into several plugins

Research date: 2026-12-07. Sources are the official Claude Code docs on code.claude.com (fetched that day), the `vercel-labs/skills` source at commit `fc1cc73`, and `mattpocock/skills` at commit `b2fb441`. Each claim cites the URL it comes from. Anything marked **inference** is my reading and not stated in a source.

## TL;DR

**Yes, it's possible and supported.** A marketplace can list any number of plugins, and each one is installed and enabled separately as `<plugin>@<marketplace>`. Each scope (user, project, local, managed) can turn each plugin on or off. Only enabled plugins add their skills' names and descriptions to context. Splitting a large plugin is the docs' own advice for lowering the always-on cost.

There are two supported layouts:

- **A. One directory per plugin**, such as `plugins/<p>/skills/<s>/SKILL.md`, with `"source": "./plugins/<p>"` in each entry. A `plugin.json` in each plugin is optional. This is the documented default. It also gives each plugin its own cache copy and its own version.
- **B. Several entries with `"source": "./"`**, each with its own `skills: [...]` list. This keeps the files where they are. It is what `anthropics/skills` does, using `strict: false` and no `plugin.json`. Only the listed directories load. The catch is that every plugin is the whole repository, so each cache copy is the full repo, and with no `version` every plugin changes version on every commit.

Constraints that shape the design:

1. **A plugin can't reference files outside its own directory.** `..` paths are rejected, and the cache copies only the plugin directory. The one escape is a **symlink to elsewhere in the same marketplace**: Claude Code dereferences it and copies the target into the cache. That only works for git-hosted marketplaces. In local-path installs, only links inside the plugin are kept. In layout B every plugin's directory is the repo root, so any skill can be listed in any plugin without symlinks.
2. **No `version` means the version is a commit SHA.** For layout A the docs say "the commit SHA of the installed directory", and it isn't clear whether that is per subdirectory or the repo HEAD. A pinned `version` in `plugin.json` only refreshes when you bump it. Each plugin has its own computed version and cache directory.
3. **A project scope can turn off a plugin the user enabled.** Project overrides user, local overrides project, managed overrides everything, and the merge is per plugin id. Enabling a plugin at project scope doesn't install it. `extraKnownMarketplaces` in `.claude/settings.json` registers the marketplace once the folder is trusted.
4. **Plugin skills ignore `skillOverrides`.** The plugin is the smallest unit you can turn on or off. So how the skills are grouped decides how finely profiles can trim context.
5. **Splitting renames every skill and every enable key.** `/emepetres-skills:kill-bloat` becomes `/<new-plugin>:kill-bloat`. The marketplace `renames` map is one-to-one, so it can't move an existing `emepetres-skills` install onto several plugins.
6. **`npx skills add` keeps working for both layouts.** It reads `marketplace.json` (only local `./` sources) and the root `plugin.json`, searches each plugin's `skills/` directory, and falls back to a 5-level recursive scan. It keeps only one skill per `name`, it does **not** follow symlinked skill directories, and only explicit `skills` arrays group skills by plugin in its picker.
7. **This conflicts with some of the repo's own rules.** ADR-0001 says one bundled plugin. AGENTS.md says `plugin.json` must not have a `skills` field, but `mattpocock/skills` uses one and the docs allow it as an addition to the default scan. Layout B with no `plugin.json` also contradicts ADR-0002 (plugin.json is the only metadata source).

---

## 1. `source` forms for subdirectories; per-plugin `plugin.json`; `strict`

**Relative-path source.** A relative path is "a directory inside the marketplace, resolved from the marketplace root. Must start with `./`, unless you write a bare name under `metadata.pluginRoot`. `"."` on its own means the root itself" — https://code.claude.com/docs/en/plugins/marketplace-reference#plugin-sources. The marketplace root is the directory that contains `.claude-plugin/`, not `.claude-plugin/` itself (same page, "Marketplace file"). `"./plugins/formatter"` is the canonical example. "Use a relative path for a plugin in a subdirectory of the marketplace repository itself. Use `git-subdir` for a subdirectory of some other repository" (same page).

**Rules for that source:**
- A path containing `..` fails validation. On macOS and Linux, Claude Code refuses an entry path with a backslash after the leading `./`, so use forward slashes (same page, "Relative path plugin source").
- If you set `metadata.pluginRoot` to `"./plugins"`, a bare `"source": "formatter"` resolves to `./plugins/formatter`. A source that contains `/` still needs `./` (same page, "Bare names under pluginRoot").
- Relative paths resolve only when the marketplace comes from `github`, `git`, `file` or `directory`. They don't resolve when you add the marketplace from a bare `marketplace.json` URL (same page). This repo is added as `emepetres/skills` (github), so that's fine.

**Is `plugin.json` required per plugin? No.** "The manifest is optional. Without it, Claude Code loads the components it finds in the standard layout. The plugin name then comes from the marketplace entry" — https://code.claude.com/docs/en/plugins/manifest-reference#manifest-file. With no `plugin.json`, "the entry is the manifest regardless of `strict`" — https://code.claude.com/docs/en/plugins/marketplace-reference#entry-and-plugin-json. One limitation: in an entry, `hooks` must be an inline object. A file path is "not yet supported in a marketplace entry" (same page). That doesn't matter for skill-only plugins.

**If a `plugin.json` exists, its `name` should match the entry name.** The entry name is the install key and the `enabledPlugins` key. The manifest name is the skill namespace prefix. When they differ, installing by the manifest name fails — https://code.claude.com/docs/en/plugin-marketplaces (redirects to Create a marketplace, "Keep the entry name and the manifest name the same").

**What `strict` does** (default `true`) — https://code.claude.com/docs/en/plugins/marketplace-reference#strict-mode:

| `strict` | `plugin.json` | Entry component fields (`commands`, `agents`, `skills`, `hooks`, `outputStyles`, `themes`) | Result |
|---|---|---|---|
| any | absent | any | The entry is the manifest |
| `true` | present | any | `plugin.json` is the authority, and the entry's component fields are appended to it (entry `hooks` replace per event) |
| `false` | present | none | `plugin.json` is the manifest |
| `false` | present | one or more | Conflict: "Plugin <name> has conflicting manifests", and the plugin fails to load |

**A special case for root-source entries:** "When a marketplace entry whose `source` is the marketplace root lists specific `skills` subdirectories, only those subdirectories load, and the plugin's default `skills/` directory isn't scanned. A `skills` key in the manifest instead adds to the default" — https://code.claude.com/docs/en/plugins/manifest-reference#how-entry-fields-combine-with-pluginjson. This is what makes layout B work.

**Real example of layout B.** `anthropics/skills` publishes five plugins, all with `"source": "./"`, `"strict": false` and an explicit `skills` array, and has no `plugin.json` — https://github.com/anthropics/skills/blob/main/.claude-plugin/marketplace.json.

**Precedence of metadata** — https://code.claude.com/docs/en/plugins/manifest-reference#metadata-precedence:
- The entry's `defaultEnabled` and display fields win over the manifest's.
- The manifest's `version` wins over the entry's.
- If the names differ, `enabledPlugins` uses the entry name, and components are namespaced under the manifest name.

**Inference for this repo.** If you add root-source entries while the root `.claude-plugin/plugin.json` still exists:
- With `strict: true`, every entry is governed by that single manifest. All skills would be namespaced under `emepetres-skills` and share one `version`.
- With `strict: false`, every entry that lists `skills` conflicts and fails to load.

So layout B means deleting the root `plugin.json`, or keeping it only for a single "all skills" plugin. That is not stated directly in the docs; it follows from the table above.

## 2. Shared skills, paths outside the plugin, symlinks, and what the cache copies

**What the cache copies.** For every marketplace plugin except in-place and link-mode ones, "Claude Code copies the plugin into `cache/<marketplace>/<plugin>/<version>/` at install and loads that copy. Files outside the plugin directory aren't copied, so when a script inside a copied plugin reads a path above the plugin root, such as `../shared`, it doesn't find them" — https://code.claude.com/docs/en/plugins/loading#in-place-and-copied-plugins.

Relative-path plugins from a marketplace added from a **local path** are loaded in place. Edits there take effect on the next session or `/reload-plugins` without a version bump (same page).

**Component paths can't escape the plugin.**
- "Every component path must resolve inside the plugin root and must exist" — https://code.claude.com/docs/en/plugins/manifest-reference#containment-and-existence.
- The loader rejects "a path that points outside the plugin as written, such as `../shared-utils`" and "a symlink that leads outside the plugin, other than links between plugins within one marketplace" — https://code.claude.com/docs/en/plugins/loading#paths-that-escape-the-plugin-directory.
- Component paths must start with `./`. `skills` also accepts `"."` for the plugin root (manifest-reference, "Path rules").

**The `skills` field.** Its type is "Path, or array of paths". It names directories to scan, "each a directory of `<name>/SKILL.md` folders or one folder holding `SKILL.md` directly". In `plugin.json` it "adds to the default `skills/` scan" — https://code.claude.com/docs/en/plugins/manifest-reference#fields. The same field is accepted in a marketplace entry (see §1 for how it combines).

**Symlinks are the documented way to share files across plugins** — https://code.claude.com/docs/en/plugins/host-marketplace#share-files-within-a-marketplace-with-symlinks. When the cache copies a plugin, each symlink is handled by where it points:

- **Inside the plugin's own directory:** kept as a relative symlink.
- **Elsewhere in the same marketplace:** "the symlink is dereferenced. The target's content is copied into the cache in its place. This lets a meta-plugin's `skills/` directory link to skills defined by other plugins in the marketplace."
- **Outside the marketplace:** skipped.

For plugins installed from a local path, or from a `command` source in `copy` mode, "Claude Code preserves only symlinks that resolve within the plugin's own directory and skips all others." So a cross-plugin symlink works for users who installed from GitHub, but not when you test with `marketplace add ./`. The docs' example is `ln -s ../../shared-plugin/skills/foo ./skills/foo`, plus a Windows note: "use `mklink /D` from an elevated Command Prompt or enable Developer Mode."

Validation also warns `Local source "x" is or traverses a symlink, so <path> was not read` for an entry `source` that is or passes through a symlink — https://code.claude.com/docs/en/plugins/marketplace-reference#validation-messages. Don't make the plugin directory itself a symlink.

**Other ways to share a skill across plugins:**
- **Layout B:** every root-source plugin's directory is the repo root, so the same `./skills/x` can appear in several entries' `skills` arrays without symlinks.
- **Dependencies:** `dependencies` (`"name"` or `"name@marketplace"`) makes a plugin require another plugin, such as a shared "core" plugin. Installing a plugin also installs and enables its dependencies — https://code.claude.com/docs/en/plugins/manifest-reference#dependencies and https://code.claude.com/docs/en/plugins/install#plugins-with-dependencies.

**Inference about the cache for `"source": "./"`.** The plugin directory is the repo root, so each root-source plugin's cache copy should be the whole repository (minus submodules, see below) under `cache/<marketplace>/<plugin>/<version>/`, even though only the listed skills load. The docs don't say this explicitly.

**Submodules.** Plugins in subdirectories fetch only the submodules they use. A plugin at `"./"` gets all of them or none — https://code.claude.com/docs/en/plugins/marketplace-reference#git-submodules-in-the-marketplace-repository. This repo has no submodules today.

## 3. Turning plugins on or off per scope; install scopes; `extraKnownMarketplaces`

**`enabledPlugins`.** An "object mapping `plugin-name@marketplace-name` to a Boolean", allowed in any settings file. "A marketplace plugin with no entry at any scope stays off, and when you install one, Claude Code writes its entry from `defaultEnabled`" — https://code.claude.com/docs/en/settings-reference#enabledplugins.

**Precedence.** From lowest to highest: `--add-dir` dirs, `user` (`~/.claude/settings.json`), `project` (`.claude/settings.json`), `local` (`.claude/settings.local.json`), `flag` (`--settings`), `managed`.

"These sources merge key by key. For each plugin id, the value that applies is the one from the highest-precedence source that mentions the id" — https://code.claude.com/docs/en/plugins/loading#find-where-a-plugin-is-enabled.

**Can a project turn off a plugin the user enabled?** Yes. Project is above user, so `"x@m": false` in `.claude/settings.json` wins over `true` in user settings. The reverse is documented explicitly: "setting a plugin to `false` in `~/.claude/settings.json` doesn't disable a plugin that the project's `.claude/settings.json` enables. To opt out of a project-enabled plugin on your machine, set it to `false` in `.claude/settings.local.json`" — https://code.claude.com/docs/en/settings-reference#enabledplugins. Managed `true` force-enables and managed `false` blocks, and nothing overrides either (loading page). Separately, the synced-plugins section says that to keep a plugin out of a project, "set the same key in the project's committed `.claude/settings.json`" (loading page, "Control which synced plugins load").

**`CLAUDE_CONFIG_DIR`** overrides `~/.claude`: "All settings, session history, and plugins are stored under this path". It is ignored in project and local settings — https://code.claude.com/docs/en/env-vars. **Inference:** a profile under `CLAUDE_CONFIG_DIR` therefore has its own user-scope `settings.json`, its own `known_marketplaces.json` and its own plugin cache.

**Install scopes** (`claude plugin install ... --scope user|project|local`, default user) — https://code.claude.com/docs/en/plugins/install#choose-an-install-scope:
- user writes `enabledPlugins` in `~/.claude/settings.json`
- project writes `.claude/settings.json` (committed)
- local writes `.claude/settings.local.json`

"Committing that entry turns the plugin on for your collaborators but doesn't download it to their machines. Each collaborator also runs `claude plugin install <name>@<marketplace> --scope project` once per clone" (same page). `enable` and `disable` "act on the most specific scope whose settings already list the plugin", and each accepts `--scope` (same page, "Manage plugins from your shell").

There is one exception to "enabled doesn't mean installed". If a plugin is listed by a relative path in a git marketplace you've already added, `/reload-plugins` loads it for the current session only — https://code.claude.com/docs/en/plugins/loading#enabled-in-project-settings-but-not-installed.

**`extraKnownMarketplaces`.** It registers marketplaces by name for a repository or an organization. "Claude Code honors entries in a repository's `.claude/settings.json` or `.claude/settings.local.json` only after you accept the workspace trust dialog for that folder." If more than one file defines the same name, the highest-precedence entry replaces the others whole. Auto-update defaults to `false` for third-party marketplaces unless `autoUpdate: true` is set — https://code.claude.com/docs/en/settings-reference#extraknownmarketplaces. `claude plugin marketplace add <repo> --scope project` writes this into `.claude/settings.json` for you — https://code.claude.com/docs/en/plugins/host-marketplace#register-the-marketplace-for-everyone-in-a-repository.

**`defaultEnabled`.** A plugin can ship with `defaultEnabled: false`, so it installs turned off. The marketplace entry's value overrides `plugin.json`'s. Once a user's `enabledPlugins` entry is written, later changes to `defaultEnabled` don't affect that user — https://code.claude.com/docs/en/plugins/manifest-reference#defaultenabled.

## 4. Do disabled plugins cost initial context?

The docs say the cost comes from *enabled* plugins: "Every session where a plugin is enabled includes the names and descriptions of its skills, agents, and commands in Claude's context, and those tokens count against the user's usage whether or not the plugin gets used." For users, "your options are to disable or uninstall it." For maintainers, one of the listed ways to lower the always-on figure is to "Split a large plugin so users install only the components they need" — https://code.claude.com/docs/en/plugins/measure.

`claude plugin details <name>` prints the "Always-on" token figure for each plugin (same page).

The always-on cost of a skill is its name plus `description` and `when_to_use`. That combined text is capped at 1,536 characters, and the whole listing has a budget of 1% of the context window — https://code.claude.com/docs/en/skills (fields table and "Skill descriptions are cut short").

**Why plugin granularity matters:** "Plugin skills are not affected by `skillOverrides`. Manage those through `/plugin` instead" (same skills page). A profile can't hide one skill from an enabled plugin. It can only turn the whole plugin off.

**Toggling mid-session.** Enabling or disabling a skills-only plugin doesn't invalidate the prompt cache; the content is appended after the existing conversation — https://code.claude.com/docs/en/prompt-caching#enabling-or-disabling-a-plugin.

**Not stated explicitly:** I found no sentence that says "a disabled plugin contributes zero tokens". It follows strongly from "every session where a plugin is enabled …" together with the advice to disable plugins to save cost.

## 5. Versioning per plugin

Each plugin has its own computed version and its own cache directory, `cache/<marketplace>/<plugin>/<version>/`. "Claude Code computes a version for every plugin it installs, and that version is how it detects an update." — https://code.claude.com/docs/en/plugins/loading#versions-and-updates.

**How the version is resolved** (same page, "How Claude Code computes the version"):

1. The manifest's `version`.
2. Otherwise, the entry's `version`.
3. Otherwise, a value based on the source type:

| Source type | Version when none is set |
|---|---|
| github / url / git-subdir | 12-character commit SHA |
| Relative path inside a Git-hosted marketplace | "The commit SHA of the installed directory" |
| npm, or a local non-git directory | `unknown` |

The docs advise: "To let users track commits instead, leave `version` out of both the manifest and the entry." Also: "Don't set `version` in both `plugin.json` and the marketplace entry" — https://code.claude.com/docs/en/plugins/host-marketplace#release-a-new-version.

**What this means for the split:**
- **Pinned versions:** each plugin refreshes only when *its* `version` string changes. That is the current repo's model ("bump `plugin.json` version"), and it extends to one version per plugin.
- **No versions, relative-path plugins:** "commit SHA of the installed directory" is ambiguous. It may be the last commit touching `plugins/<p>/`, which would give independent refreshes. Or it may be the repo HEAD, in which case every plugin re-versions on every push. See Open questions.
- **No versions, layout B:** the installed directory is the repo root, so every root-source plugin's version changes on any commit to the repo (inference).
- **Layout B with no `plugin.json`:** a version can only live in the entry's `version` field. That moves version metadata into `marketplace.json`, which conflicts with ADR-0002.

**Updates still need a refresh.** Auto-update is off by default for third-party marketplaces. Users get changes through `/plugin marketplace update <name>`, `claude plugin update <plugin>@<marketplace>`, or by turning on auto-update — https://code.claude.com/docs/en/plugins/install#keep-plugins-updated.

## 6. How `npx skills@latest add <owner/repo>` (vercel-labs/skills) discovers skills

Source: https://github.com/vercel-labs/skills/blob/fc1cc73bceaeba2ffa1d1d8f8a0096663f504c6b/src/skills/discovery.ts and `src/skills/plugin-manifest.ts` at the same commit.

**Search order:**
- If the root itself has a `SKILL.md`, the CLI takes that one skill and stops (unless `--full-depth` is set).
- Otherwise it walks "priority" directories in this order:
  - the root (1 level)
  - `skills/`, `skills/.curated`, `skills/.experimental`, `skills/.system`, and every agent's project skills directory such as `.claude/skills` (walked up to `DEFAULT_SKILL_CONTAINER_DEPTH = 3` levels; `src/utils/constants.ts`)
  - the `paths` listed in `skills.sh.json`
  - the directories declared in plugin manifests (1 level)
- The walk stops going deeper once it finds a skill.

**Plugin manifests are read.** `forEachLocalPlugin` reads `.claude-plugin/marketplace.json` and then the root `.claude-plugin/plugin.json`. For each marketplace entry:

- It skips object (remote) sources, and string sources that don't start with `./`.
- It resolves the entry against `metadata.pluginRoot` (which must start with `./`).
- It ignores anything that would land outside the repo.
- For every `./` path in the entry's `skills` array, it adds the path's **parent** directory as a search directory.
- It **always** adds `<pluginBase>/skills`.

So layout A (`"source": "./plugins/foo"`) gets `plugins/foo/skills/*/SKILL.md` discovered. Layout B's `skills` arrays point at `./skills/...`, which is found anyway.

**Known gaps:**
- The tool's own doc shows `"source": "my-plugin"` (a bare name under `pluginRoot`), but the code skips any source that doesn't start with `./`. Use `./` paths — compare https://github.com/vercel-labs/skills/blob/fc1cc73bceaeba2ffa1d1d8f8a0096663f504c6b/docs/creating-skills.md#plugin-manifest-discovery with `plugin-manifest.ts`.
- A nested `plugins/foo/.claude-plugin/plugin.json` is **not** read. Only the root `plugin.json` and the marketplace entries are.

**Fallback and depth.** If nothing is found, or `--full-depth` is passed, `findSkillDirs` recurses from the root with `maxDepth = 5`, skipping `node_modules`, `.git`, `dist`, `build` and `__pycache__`. `plugins/<p>/skills/<s>/SKILL.md` sits at depth 4, so it is reachable even without manifests.

**Duplicate names.** The CLI tracks the names it has seen and keeps the first skill with a given `name`. A skill shared between two plugins is offered once.

**Symlinks.** The walk uses `readdir(..., { withFileTypes: true })` and `entry.isDirectory()`, which is false for a symlinked directory. The code comment says "The walk never enters a linked directory". Each `SKILL.md` is also resolved with `realpath` and rejected if it points outside the repo. **So a skill whose directory is a symlink (the Claude Code cross-plugin pattern in §2) is not discovered by `npx skills` through that link.** It is found at its real location, if that location is searched.

**Grouping.** Skills get a `pluginName` only when an entry or `plugin.json` has a `name` **and** lists the skill in an explicit `skills` array (`getPluginGroupings`). The interactive picker then groups choices by plugin title, with everything else under "Other" (`src/commands/add/add.ts`). Skills found only through the conventional `<plugin>/skills` directory are not grouped.

## 7. How mattpocock/skills is organized

Source: https://github.com/mattpocock/skills/tree/b2fb44151ea2afdfc7a15b5928eff495285e2dc4.

**Layout.** Skills live in category folders: `skills/engineering/`, `skills/productivity/`, `skills/misc/`, `skills/in-progress/` and `skills/deprecated/`, each holding `<skill>/SKILL.md`. There is no top-level `plugins/` directory.

**One plugin.** `.claude-plugin/marketplace.json` (marketplace name `mattpocock`) publishes **one** plugin, `mattpocock-skills`, with `"source": "./"`. Its entry has no `skills` or `strict` fields, so its root `plugin.json` is the authority — https://github.com/mattpocock/skills/blob/b2fb44151ea2afdfc7a15b5928eff495285e2dc4/.claude-plugin/marketplace.json.

**How the plugin reaches the nested folders.** `.claude-plugin/plugin.json` (version `1.3.2`) uses an explicit `skills` array of single-skill directories, such as `./skills/engineering/tdd` and `./skills/productivity/grilling`. It lists 27 skills: everything in `engineering/` (20) and `productivity/` (7). `misc/`, `in-progress/` and `deprecated/` are left out, which keeps unfinished skills out of the published plugin — https://github.com/mattpocock/skills/blob/b2fb44151ea2afdfc7a15b5928eff495285e2dc4/.claude-plugin/plugin.json. Each entry is "one folder holding `SKILL.md` directly", the form the manifest reference allows. There is no root `skills/<name>/SKILL.md`, so the default `skills/` scan adds nothing. (Inference: the docs describe that scan as `<name>/SKILL.md` one level down.)

**Distribution.** The README installs from `claude-plugins-official` (`claude plugin install mattpocock-skills@claude-plugins-official`) or from the repo's own marketplace for Codex and Copilot. It also offers `npx skills@latest add mattpocock/skills`, and warns to "Pick one per agent, because installing both gives you every skill twice" — https://github.com/mattpocock/skills/blob/b2fb44151ea2afdfc7a15b5928eff495285e2dc4/README.md.

**Takeaway:** category folders in mattpocock/skills are for organizing the repo, not for splitting plugins. It is a single bundled plugin, like this repo today. Its use of a `plugin.json` `skills` field contradicts the AGENTS.md gotcha "`plugin.json` must not carry a `skills` field". The current docs allow that field, and say it adds to the default scan.

## Open questions / unverified

- **"Commit SHA of the installed directory"** for relative-path plugins with no `version` (https://code.claude.com/docs/en/plugins/loading#how-claude-code-computes-the-version). It isn't stated whether this is the last commit touching `plugins/<p>/` or the marketplace HEAD. This decides whether unversioned sub-plugins refresh independently. To check: install two sub-plugins, commit to only one, and run `claude plugin update` on both.
- **What the cache contains for `"source": "./"`.** I inferred that the whole repo is copied for each root-source plugin. The docs only say "copies the plugin".
- **Root `plugin.json` alongside several root-source entries.** My conclusion is that `strict: true` puts every entry under one shared manifest name and version, and `strict: false` fails with conflicting manifests. That is derived from the strict-mode table and not tested.
- **Zero cost for disabled plugins** is implied by the docs, not stated as a sentence (§4).
- **Cross-plugin symlinks on Windows.** The docs require `mklink /D` with elevation or Developer Mode. Git on Windows also needs `core.symlinks=true`, otherwise links are checked out as text files. That is git behavior, not checked against Claude Code docs. The dereference only happens for git-hosted installs, not local-path ones.
- **The marketplace `$schema` URL used in this repo,** `https://anthropic.com/claude-code/marketplace.schema.json`, returned HTTP 404 on 2026-12-07. The docs say `$schema` is "Ignored at load time" (https://code.claude.com/docs/en/plugins/marketplace-reference#top-level-fields), so it is harmless but provides no editor autocomplete. I found no official published schema URL in the docs.
- **The URLs in the brief have moved:** `https://code.claude.com/docs/en/plugins-reference` now serves the Plugin manifest reference, and `https://code.claude.com/docs/en/plugin-marketplaces` serves "Create a marketplace". The canonical pages are under `/docs/en/plugins/…`.
- **Migration.** `renames` maps one old name to one new name or `null` (https://code.claude.com/docs/en/plugins/host-marketplace#migrate-users-with-a-renames-map), so existing `emepetres-skills@emepetres-skills` installs can't move automatically to several plugins. One option is to keep `emepetres-skills` as an "all skills" plugin, for example through layout B or cross-plugin symlinks. Whether that is worth the duplication when combined with `npx skills` keeping only the first skill per name is a design choice, not something the sources answer.
