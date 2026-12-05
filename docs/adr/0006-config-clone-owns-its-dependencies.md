# The config clone owns its dependencies

`setup-claude-code` clones `emepetres/.claude-code`, whose status line needs `jq`. The skill does not know that. The config repo ships `install-deps.sh`, which installs whatever the config needs, and the skill only runs it. This way, changing the status line or its dependencies means editing one repo, not editing this skill and releasing a new plugin version.

## Considered Options

- **The skill installs `jq` itself.** Rejected: every dependency change in the config would also need a skill edit and a version bump, and both repos would have to agree on the list.
- **Remove the dependency** by parsing the JSON without `jq`. Rejected: it only fixes today's dependency, not the next one.

## Consequences

The two repos share a contract, and changing it means changing both:

- The script is `install-deps.sh` at the root of the config repo, and it is **bash on every OS**. Bash is already required on Windows by Claude Code (Git Bash) and by the status line. On Windows, `setup.ps1` must call Git Bash explicitly, because a bare `bash` on `PATH` is often WSL's.
- It prints the skill's report lines (`<status> <item>: <detail>`) and exits 1 on the first `failed`. The skill passes the lines through unchanged.
- It installs without prompting. When installing needs a `sudo` password, it fails and names the command for the user to run.
- A config without the script is valid: the skill reports `skipped deps`.
- The skill runs code fetched from `origin` on every run. That trust already existed, because `settings.json` makes Claude Code run the repo's status line script.
