# Derived skills keep their upstream license

The repository root is MIT under Javier Carnero. A skill derived from another repository names its source and authors in a `CREDITS.md` **inside its own skill directory**, and preserves any upstream license and copyright notice in a `LICENSE` beside it. `SKILL.md` mentions neither file: it carries only what guides the model, and a sibling file it does not point to never enters the context.

Relicensing derived work as MIT wholesale is not ours to do, and refusing derived skills outright would rule out the most useful source of material. Per-directory licensing is the narrowest option that keeps both.

The credit sits beside the skill rather than in `plugin.json` because Claude Code defines no attribution field there, and its free-form `metadata` covers the whole plugin, not one skill. A skill copied on its own would also leave `plugin.json` behind.

## Consequences

- A root `LICENSE` reading MIT does **not** imply MIT for every path in the repo. Check for a `LICENSE` inside a skill directory before reusing or relicensing its contents.
- `espanol-natural` is the first derived skill. Its source carried no license of its own, so it has a `CREDITS.md` and no `LICENSE`.
