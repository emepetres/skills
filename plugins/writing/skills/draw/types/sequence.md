# Sequence diagrams

Recipes for a brief whose **Type** is `sequence`. They replace `rules/layout.md`'s flow columns: participants are the columns, and time runs down. Every value below is exact: `check` accepts a misspelt arrowhead or style and draws something else.

## Participants

- One per column, in a row at the top, ordered by their first message. The header is a box on the `node` role, or `actor` for a person, 180×80 or wider for its label; column centres sit 240 px or more apart, more where a message label needs it.
- Its lifeline is a `line` (`<p>-lifeline`) from the middle of the header's bottom edge down to 40 px below the last message: `points: [[0, 0], [0, <length>]]`, `strokeStyle: "dashed"`, `strokeColor: "#868e96"`.
- The header, its label and its lifeline are one composition (see **Composition** in `rules/layout.md`): `groupIds: ["<p>-g"]` on each.

## Messages

- Time runs down: the first message sits 60 px below the headers, and each next one 80 px below the last. Each message is a 2-point horizontal `arrow` from the sender's lifeline x to the receiver's, `<from>-to-<to>-<n>` with `<n>` its order, and a bound label written as **Arrow labels** in `rules/scene.md`.

| Message | Diagram role | `strokeStyle` | `endArrowhead` |
| --- | --- | --- | --- |
| Synchronous call | `arrow` | `"solid"` | `"triangle"` |
| Asynchronous | `arrow` | `"solid"` | `"arrow"` |
| Reply | `arrow-secondary` | `"dashed"` | `"arrow"` |

- A message that passes over another lifeline would have its bound label centred on that lifeline. Its label is free text instead (`<arrow>-label`), 20 px from the sender's lifeline toward the receiver (`textAlign: "left"` when the message runs right, `"right"` when it runs left), with its bottom 5 px above the arrow, and the arrow carries no `boundElements`.
- `startArrowhead` is `null` on every message. Without activation bars, a message binds to nothing: it is an arrow at fixed coordinates, since a lifeline can't take a binding. Leave `startBinding` and `endBinding` out.
- **Self-message**: a 4-point loop to the right, `points: [[0, 0], [60, 0], [60, 40], [0, 40]]`, starting on the lifeline. Its label goes 10 px right of the loop's vertical segment as free text (`<arrow>-label`, `textAlign: "left"`, top 10 px below the loop's top): a bound label would sit on that segment. The message after it sits 120 px below instead of 80.

## Activation bars

Only when the brief asks for them. A bar is a rectangle `<p>-act-<n>`, 20 px wide, centred on the lifeline, `roundness: null`, `backgroundColor: "#ffffff"`, ink stroke, from 20 px above the call that opens it to 20 px below the reply that closes it, in the participant's group. Messages then bind to bars, as **Arrows** in `rules/scene.md` says: an end on a bar binds at `fixedPoint` `[0, <fy>]` or `[1, <fy>]`, `<fy>` being the message's height down the bar as a fraction, and the bar lists the arrow in its `boundElements`. A message's end with no bar stays unbound.

## Fragments

`alt`, `loop` and `opt` are a rectangle on the `zone` role (`<name>-frag`) around the messages they hold:

- It spans every lifeline those messages touch, and 40 px past the rightmost. On the left it starts far enough out that its title ends 20 px before the leftmost lifeline: the title's planned width plus 40 px, and 120 px at least. Its top sits 60 px above its first message, which leaves the title its own row; its bottom 40 px below its last. Push the messages below it down to keep 80 px between rows.
- The title is free text `<name>-frag-title` at the zone's top left, as **Zones** in `rules/scene.md` says, reading `alt [<condition>]`, `loop [<condition>]` or `opt [<condition>]`.
- Each `else` operand of an `alt` starts at a dashed `line` (`<name>-frag-else-<n>`, `strokeColor: "#868e96"`, `strokeStyle: "dashed"`) across the fragment, 40 px above its first message, with free text `[<condition>]` at its left end, 20 px in.

## Editing

Inserting a message shifts every message, free label, bar and fragment below it down by 80 px in one `move`, and lengthens each lifeline by the same amount (its last point's y). Moving a participant moves its column: name its header, and the group carries its lifeline and bars; re-point the unbound message ends at that lifeline by hand.
