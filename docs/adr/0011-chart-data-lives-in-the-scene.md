# Chart data lives in the scene

`draw` stores the numbers behind a chart in the Excalidraw scene itself: each mark carries its value, category and series in `customData`, and the plot area carries the scale. An edit like "set Q3 to 150" then reads the data instead of guessing it back from pixel heights, and when the new value moves the scale, the edit recomputes the whole chart's axes and marks, keeping their ids. That recomputation is a deliberate exception to the Edit loop's rule that every element the brief doesn't name keeps its exact line: in a chart, the scale ties every mark to every other.

## Considered Options

- No stored data: the agent infers values from bar lengths and slice angles. Lossy once roughness, rounding and hand retouches pile up, and impossible for a pie whose total is unknown.
- A hidden text element holding the data as JSON: visible to anyone who selects all in the editor, and easy to delete by accident. `customData` is a standard Excalidraw element field that survives `check`, render, embedding and extraction.

## Consequences

- Charts drawn before this shape, or by hand, carry no `customData`. An edit to one infers the data from the geometry and its value labels, writes `customData` as it redraws, and says so.
- Changing the `customData` keys later leaves older charts in the old shape, so the keys are part of the chart recipe's contract.
