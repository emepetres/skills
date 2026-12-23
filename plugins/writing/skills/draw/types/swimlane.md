# Swimlane and BPMN-lite diagrams

Recipes for a brief whose **Type** is `swimlane`: a process split by who does each step, in a BPMN-lite notation. Every value below is exact: `check` accepts a misspelt arrowhead or style and draws something else. Anything BPMN draws that this file doesn't (task-type and trigger icons, event subprocesses) is drawn lite, as **Notation** in `rules/scene.md` says.

## Pool and lanes

- **Lanes** are horizontal bands stacked top to bottom with no gap, one per participant (a role, team or system), in the order the flow first reaches them. Each lane is a rectangle `<lane>` on the `zone` role, `roundness: null`, every lane the same width. Inside a pool, lanes and headers take the nested zone fill.
- **Lane header**: the lane's first 120 px are a rectangle `<lane>-header` with the `zone` look, the lane's full height, holding the lane's name as its bound label `<lane>-header-label`, centred and horizontal. It replaces the zone title of **Zones** in `rules/scene.md`.
- **Height**: 200 px per lane, one row of steps centred in it. A lane holding two parallel rows is 340 px, its row centres 140 px apart.
- **Pool**: when the brief names the organisation or process the lanes belong to, or has two or more pools, the lanes sit inside a pool rectangle `<pool>` on the `zone` role, with its own 120 px header `<pool>-header` on its left and the lanes starting right of it. A single unnamed pool is just its lanes.
- **Pools** stack top to bottom 120 px apart, the same width, so message flows between them run vertically through that gap.

## Flow

- Time runs left to right, one column per step, whatever lane it falls in: a step that follows another sits in the next column, even when it changes lane. Two steps share a column only when they run in parallel or are alternative branches of one gateway. The first column's centre sits 140 px right of the lane headers; columns sit 240 px or more apart, more where a label needs it, as `rules/layout.md`'s gaps say.
- Every lane ends at the same right edge: 100 px past the last column's centre. A lane's empty stretches, between its steps and after its last one, are part of the notation: they override **No empty cells** in `rules/layout.md`.

## Elements

| BPMN element | Diagram role | Element | Size | Notes |
| --- | --- | --- | --- | --- |
| Task | `node` | rectangle, bound label | 180×80 | |
| Exclusive gateway | `decision` | diamond, bound label `X` | 80×80 | |
| Parallel gateway | `decision` | diamond, bound label `+` | 80×80 | |
| Inclusive gateway | `decision` | diamond, bound label `O` | 80×80 | |
| Start event | `terminal` | ellipse | 60×60 | |
| End event | `terminal` | ellipse, `strokeWidth: 4` | 60×60 | |
| Intermediate event | `terminal` | two concentric ellipses | 60×60 and 48×48 | the inner one 6 px in, both in `groupIds: ["<event>-g"]`; arrows bind to the outer `<event>`, the inner is `<event>-inner` |

- A gateway's question (`Stock available?`) is free text `<gateway>-question` above its left half: `textAlign: "right"`, its right edge 10 px left of the diamond's centre and its bottom 10 px above the diamond, so a branch leaving the top corner passes beside it. Its outgoing conditions are the bound labels of its outgoing arrows.
- An event's name (`Order received`, `Payment timed out`) is free text `<event>-name` centred under it, its top 10 px below the circle. An event type (message, timer, error) is a word in that name: `Timer: 2 days`, `Message: invoice`.

## Flows

| Flow | Diagram role | `strokeStyle` | `startArrowhead` | `endArrowhead` |
| --- | --- | --- | --- | --- |
| Sequence flow, within a pool | `arrow` | `"solid"` | `null` | `"triangle"` |
| Message flow, between pools | `arrow-secondary` | `"dashed"` | `"circle_outline"` | `"triangle_outline"` |

- Both bind at both ends, as **Arrows** in `rules/scene.md` says. A sequence flow from a task or event that changes lane leaves its source's right edge and enters its target's left edge, with its vertical segment in the free space between the columns, so it crosses the lane border there. Name every lane crossing in the planned route, since its label must sit clear of the border (see **Labels** in `rules/layout.md`).
- A message flow leaves the bottom or top edge of a task in one pool and enters the facing edge of a task or the pool header in the other, straight down or up when both sit in one column.
- A gateway's branches leave from its right, top and bottom corners (`fixedPoint` `[1, 0.5]`, `[0.5, 0]`, `[0.5, 1]`); a branch to another lane or row leaves by the top or bottom corner and runs vertically in the gateway's own column, then turns toward its target. The branches meet again at a gateway of the same kind.
