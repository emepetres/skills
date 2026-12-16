# Skills are user-invoked by default

Supersedes ADR-0003 and ADR-0005.

Every skill sets `disable-model-invocation: true` and fires only when the user types its name. A model-invoked skill puts its name and description into every session's initial context, whether or not the session ever uses it, and the set grows with every skill added. A clean initial context is worth more than the agent finding a skill on its own: the user knows these skills and calls them deliberately.

Model invocation is a justified exception, not a second default: a skill may omit the flag when its value depends on an agent or another skill reaching it without the user asking. Having situations where it would be useful is not enough, since the user can call it in those.

## Consequences

- The `description` is a one-line summary for the human, with no trigger branches.
- ADR-0005's machine-changing exception is now the rule, so it no longer needs its own record.
- This governs the skills this repo ships, not what they produce. A skill this repo's skills write into another repo, such as one `prune-steering` extracts, stays model-invoked when its description is the pointer that makes the agent load it at the right time.
- Existing model-invoked skills migrate separately.
