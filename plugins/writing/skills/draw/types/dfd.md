# Data flow diagrams

Role mapping for a brief whose **Type** is `dfd`; placement follows `rules/layout.md`.

| DFD element | Diagram role | Label |
| --- | --- | --- |
| Process | `node` | its number, then its name on a second line: `1.0` / `Validate order`. Number processes in flow order; a context diagram's single process is `0` |
| Data store | `datastore` | `D1 Orders`, numbered in the order stores first appear |
| External entity | `actor` for a person or role, `external` for a system or organisation | its name |
| Data flow | `arrow` | the data it carries, always (`order`, `invoice`); a flow the request names by its action ("marks them paid") carries the data that action writes (`payment status`) |

- Every flow is labelled, so every gap is a labelled gap, as **Gaps** in `rules/layout.md` says.
- External entities sit on the outside of the drawing: sources in the first column, sinks in the last. An entity that is both sits once, in the first column, and its incoming flows run through a corridor. Stores sit in a row above or below the processes that use them.
- A process drawn as a Yourdon circle (an `ellipse` on the `node` role, 160×100) only when the brief asks for Yourdon.
