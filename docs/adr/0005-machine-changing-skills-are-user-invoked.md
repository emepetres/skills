# Machine-changing skills are user-invoked

Superseded by ADR-0009.

ADR-0003 makes every skill model-invoked. A skill whose job is to change the user's machine — cloning into the home directory, writing to `~/.local/bin`, editing `PATH` or shell profiles — is the exception: it sets `disable-model-invocation: true`, and only fires when the user types its name.

Such skills run once per machine, at a moment the user chooses, so agent discovery buys nothing; and an agent reaching for one on its own would make side effects outside the project the user never asked for. User invocation also drops the description from the always-loaded context. `setup-claude-code` is the first.

## Consequences

- The `description` of a user-invoked skill is a one-line summary for the human, with no trigger branches.
- The test is the side effect, not the subject: a skill that only *reads* the machine, or writes inside the current project, stays model-invoked under ADR-0003.
