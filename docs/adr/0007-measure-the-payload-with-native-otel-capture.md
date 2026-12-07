# Measure the payload with native OTEL capture, not a proxy

`kill-bloat` needs the exact request Claude Code sends before the user's first message, to measure what each tool, skill, and prompt section costs. The AI Coding Crash Course solves this with `request-logger`, a local proxy on `ANTHROPIC_BASE_URL`. The skill instead reads Claude Code's own raw-body capture: `CLAUDE_CODE_ENABLE_TELEMETRY=1` plus `OTEL_LOG_RAW_API_BODIES=file:<dir>`, which writes each request and its final response as JSON, with an `index.jsonl` that ties them together.

## Considered Options

- **Bundle a proxy like `request-logger`.** Rejected. A custom base URL makes Claude Code treat the endpoint as a gateway, which changes the very payload being measured: MCP skills and MCP file transfers switch off, and tool-search behaviour depends on the gateway. It also needs Node and a free port, and it only routes the providers it knows about.
- **Use `/context`.** Rejected. It shows per-category totals, and per-item detail only on screen, with nothing to export.

## Consequences

- No exporter is needed: with `OTEL_LOGS_EXPORTER` unset the body files are still written and nothing leaves the machine through OTEL.
- Requires Claude Code 2.1.274 or later, the first version that writes `index.jsonl`.
- The capture has no HTTP headers. `betas` still travels in the body, and token measurement needs nothing else.
- Per-item token counts do not exist natively. The skill's script splits the request into items and apportions the response's real `usage` total by character share. The figures are estimates that sum to the true total.
- The OTEL variables are ignored in project settings, so the skill tells the user to set them in the shell that launches Claude Code.
- Captures hold the full system prompt, memory files and account metadata, so they live in the OS temp directory, outside any repo.
