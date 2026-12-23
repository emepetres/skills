# Charts

Recipes for a brief whose **Type** is `chart`. They replace `rules/layout.md` entirely: a chart is placed by its scales, not by flow columns. Recipes cover vertical and horizontal bars, lines and functions, points and pies; any other chart is composed from the same primitives (see **Composing other charts**).

The promise is exact geometry with a sketch look: every mark sits where its value puts it, to the pixel. Compute the coordinates with a throwaway script in the temp directory (the brief's data in, the scene's elements out), then patch by id as the **Drawing loop** says. When the brief asks for more than a sketch can honestly give (publication precision, a log scale, thousands of points, interactivity), draw the simple version and return a **Notation** line saying that Vega-Lite or matplotlib fits better.

## Data in the scene

The data travels with the drawing, so a later edit reads it instead of measuring pixels. These keys are a contract: write them exactly.

- `plot`'s `customData`: `{"chart": "<bar | hbar | line | points | pie | …>", "x": <scale>, "y": <scale>}`. A value scale is `{"min": …, "max": …, "step": …}`; custom ticks replace `step` with `"ticks": [{"value": 1.5708, "label": "π/2"}, …]`. A category scale is `{"categories": ["Q1", "Q2", …]}`. A pie has neither scale and keeps `"total"` instead. A unit the brief gives (`"$"`, `"k€"`, `"hours"`) goes in `"unit"`, inside the value scale it measures (`"y": {"min": 0, "max": 200, "step": 50, "unit": "k€"}`) and beside `"total"` in a pie, so a later edit can show amounts.
- Each mark's `customData`: `{"value": …, "category": …, "series": …}` for a bar or slice, `{"x": …, "y": …, "series": …}` for a point, and `{"series": …, "expression": "sin(x)", "domain": [0, 6.2832]}` or `{"series": …, "data": [[x, y], …]}` for a line. `series` goes in only when the chart has several.

## Ids

Semantic, as **Excalidraw scene rules** in `rules/scene.md` says, with a value written in id form: a minus becomes `m`, a point `-`, π `pi`, a fraction bar `over` (`-0.5` → `m0-5`, `3π/2` → `3pi-over-2`); a category is its kebab-case name, and so is a series. With one series, ids leave the series out (`bar-q1`, `point-4`); a lone line is `line`.

## Frame

All chart text is free text, size 16, ink, `verticalAlign: "top"`, except the title (28) and axis titles (20). Plan its width at about 8.8 px per character at size 16, as **Labels** in `rules/scene.md` counts at size 20; `fit` measures it exactly. Write a minus as `−` (U+2212). Free text keeps the edge its `textAlign` names when `fit` runs: write `width` and `height` as 0, `x` at that edge (the centre for `"center"`), and `y` at its top. Its height is `1.25 × fontSize` per line, so a text centred on a height `cy` takes `y = cy − 10 × lines` at size 16.

- **`plot`**: an invisible rectangle (`strokeColor` and `backgroundColor` `"transparent"`, `roundness: null`) with its top-left corner at `(0, 0)`, since the render crops to the drawing: the area the scales map onto. Default 560×320; a category axis sizes it to its bands (see **Scales**); a pie's is its 320×320 box. `check` reads it as a box around the texts near it: its issues naming `plot`, errors included, are about nothing visible: they don't count, and you leave them out of the return.
- **Tick labels** sit outside `plot`, so marks and grid never cross them: y ticks right-aligned 10 px left of `plot`'s left edge, x ticks centred with their top 10 px below `plot`'s bottom edge, whatever the axes cross at.
- **Axis titles**: a title or a unit the brief gives for an axis (`"k€"`, "in hours") becomes `x-title` or `y-title`. `x-title`: `textAlign: "center"`, centred on `plot`, top 20 px below the x tick labels. `y-title`: `textAlign: "left"`, left edge on the y axis, bottom 20 px above the y axis's arrowhead. Text stays horizontal.
- **Title** `title`: `textAlign: "center"`, centred on the drawing's visible width (leftmost to rightmost element, legend included, `plot` not counted), its bottom 40 px above the highest visible element. Those edges depend on the measured texts, so `fit` runs twice a round: first the other texts, legend names included, then, with the legend sized and the title placed, the title.
- **Order** (it replaces the **Order** rule in `rules/scene.md`), each kind as one block: `plot`, grid lines, axes, marks, value and slice labels, leaders, tick labels, axis titles, title, legend.

## Scales

A value maps onto `plot` linearly: `px = plot.x + plot.width × (v − min) / (max − min)` across, `py = plot.y + plot.height × (max − v) / (max − min)` up. Keep the unrounded pixels for marks; only the frame sits on the grid.

- **Range**: bars include 0 (`min` = the smaller of 0 and the lowest value, `max` the larger of 0 and the highest), so a bar's length is its value. Lines start from their data's range; points from that range padded by 5 % on each side, so no point sits on an axis. The ticks then round both out.
- **Ticks**: pick `step` as 1, 2 or 5 × 10ⁿ, then round `min` down and `max` up to a multiple of it; take the smallest step that leaves 8 tick values or fewer, both ends included. When the user or the domain gives other ticks (multiples of π/2, months, years), use those and store them under `"ticks"`.
- **Categories**: an equal band per category, in the brief's order (sorted only when asked). A band is 80 px for one series, `40 × series + 40` px for grouped ones; the category side of `plot` is as long as its bands (its width for vertical bars, its height for horizontal ones), 400 px at least on a vertical-bar `plot`.

## Axes

- **Value axis** `x-axis` or `y-axis`: an unbound `arrow`, 2 points, `roundness: null`, ink, `startArrowhead: null`, `endArrowhead: "arrow"`, running the length of `plot` and 40 px past its positive end, so the head clears the last tick. It crosses the other axis's 0 when that scale is a value scale whose rounded range holds 0, ends included; otherwise (a category scale, or a range without 0) it lies on `plot`'s left edge (y) or bottom edge (x). So `sin(x)` gets axes crossing at the origin.
- **Category axis**: `x-axis` for vertical bars, `y-axis` for horizontal ones: the same `arrow` with `endArrowhead: null` and no extension, along the value axis's 0.
- **Grid**: a `line` `grid-y-<v>` (or `grid-x-<v>` for a vertical line) across `plot` at each tick except where an axis lies, `strokeColor: "#868e96"`, `strokeStyle: "dotted"`, `strokeWidth: 1`, `roundness: null`. Lines and points get both grids. Bars get the value axis's grid only when they carry no value labels: with values on the bars, a grid adds nothing and runs through the labels.
- **Tick labels** `y-tick-<v>` and `x-tick-<v>`, `<v>` the value or category in id form, placed as **Frame** says and centred on their tick or band. When both scales start at 0, the shared corner shows one `0`: draw `x-tick-0` and leave out `y-tick-0`.
- **Long category names** on a horizontal-bar axis: break the label with `\n` at the space that makes its lines most even, adding breaks until every line is under 200 px.

## Marks

**Colours.** Series take the style's `branches` in order, and so do a pie's slices. A fill takes the colour as it is; a stroke (a line, a point's outline) takes its darker shade, so it stays visible on white. For the default branches the shades are `#1971c2`, `#f08c00`, `#2f9e44`, `#c2255c`, `#e8590c` and `#868e96`; for any other colour, the same hue at about 40 % lightness. A mark the brief asks to highlight takes **Highlight** from the style.

- **Bar** `bar-<cat>` or `bar-<series>-<cat>`: a `rectangle`, `roundness: null`, ink stroke, from the value axis's 0 to its value; 60 % of its band wide and centred in it, or for grouped series 70 % of the band split evenly between the group's bars, side by side. Bars carry value labels `<bar>-label` when the brief asks for values, and by default up to 12 bars: `textAlign: "center"`, its near edge 6 px past the bar's end (its bottom above the bar, or its top below a negative one).
- **Horizontal bar**: the same turned a quarter: categories top to bottom along `plot`'s left edge, bars growing right from 0, the value axis along the bottom; value labels `textAlign: "left"`, 8 px past the end, centred on the bar.
- **Line** `line-<series>`: one `line`, `roundness: null`, `strokeWidth: 3`, its stroke shade, `x`/`y` at its first point and `points` relative to it. A function is sampled evenly across its domain, both ends included: 50 intervals per period, or 100 for a non-periodic one. A sample outside the y range breaks the line there into `line-<series>-<k>` pieces, one per stretch. A line drawn from data passes through each datum and adds a point on each when there are 20 or fewer.
- **Point** `point-<i>` or `point-<series>-<i>`, `<i>` counting from 1 in the data's order: an `ellipse` 10×10 centred on its value, filled with its series colour, stroked in its shade at `strokeWidth: 2`.
- **Slice** `slice-<cat>`: a `line` with `polygon: true`, `roundness: null`, ink stroke, filled with its colour. Its `points` run from the pie's centre along the arc, sampled every 5° or less, and back to the centre; `x`/`y` is the centre, so the first point is `[0, 0]`. The radius is 160. Slices start at 12 o'clock and run clockwise in the brief's order, each spanning `360° × value / total`.

## Pie labels

Each slice's label `slice-<cat>-label` names the category and its share on two lines (`Rent\n42 %`), so a pie carries no legend. It shows the percentage; it shows the amount instead, or both, only when the brief asks to show amounts (a unit like "in dollars" is not asking). Round the percentages so they sum to 100: floor each, then give the leftover points to the largest remainders.

- **Inside** when it fits: the slice spans 45° or more and the label's widest line is under the slice's chord at 0.62 × the radius (`2 × 0.62r × sin(span / 2)`) minus 10 px. `textAlign: "center"`, centred on the slice's middle angle at 0.62 × the radius.
- **Outside** otherwise, on one line (`Monitoring 3 %`): a leader `slice-<cat>-leader`, an unbound 2-point arrow on the `link` role with `strokeWidth: 2`, runs along the middle angle from 1.02 × to 1.3 × the radius; the label sits 6 px to the side of the leader's end, vertically centred on that end, `textAlign: "left"` on the right half of the pie and `"right"` on the left half. When two outside labels' boxes come within 4 px of each other, move the later one's leader end and label outward along its angle, 20 px at a time, until they clear.

## Legend

Drawn whenever the chart has two or more series, whatever the style's `legend` says, and never with one. It is the style's **Legend** with the background colour as its fill, so every series colour shows against it: a box `legend` 80 px right of `plot` and top-aligned with `plot`, ink-stroked, `roundness: null`, `30 × series + 30` px high and, once `fit` has measured the names, as wide as 20 + swatch + 10 + the widest name + 20. Row `i` (from 0) is centred 30 + 30 i px below the box's top and holds a swatch `legend-<series>` 20 px in (a 20×20 `rectangle` with the series fill for bars and points, a 30 px `line` in its shade at `strokeWidth: 3` for lines) and its name `legend-<series>-label`, `textAlign: "left"`, 10 px right of the swatch.

## Composing other charts

- **Stacked bars**: each category's bars stack from 0 in series order; the range runs to the tallest stack.
- **Histogram**: bars filling their whole band, bin edges as x ticks.
- **Area**: a line closed down the zero line into a polygon (`polygon: true`), filled with the series colour, `opacity: 60`.
- **Donut**: a pie plus `hole`, an `ellipse` of half the radius at the centre, filled with the background colour; inside labels go at 0.75 × the radius.
- **Line with points**, **bars with a target line** and other mixes: draw each primitive by its own rule on one shared scale.

## Editing

Read the data from `plot`'s and the marks' `customData`, apply the change to it, and recompute the scale.

- **Same scale** (same range, ticks and categories): patch only the marks whose data changed, and their labels.
- **Scale moved**, a category added or removed, or any pie value changed: recompute `plot` (its scales in `customData`, and its size when the categories change), the axes, every mark, label, tick, grid line and leader, and the place of the axis titles, title and legend, keeping each surviving id and its element's place in the order; delete ticks and grid lines the new scale no longer has, and add the new ones after their siblings of the same kind. A script may do the recompute, as long as it rewrites only those elements' lines, by id, and the texts are fitted again after it. This is the chart's exception to the **Edit loop**'s patch rule. Return the old and new range in place of the elements that only moved with it.
- **No `customData`** (a hand-made chart): read the values from the value labels, else from the geometry against the tick labels; write `customData` as you redraw, and return that the data was inferred.
- **Unit**: when `"unit"` is missing and the drawing shows one (an axis title like `k€`), write it where **Data in the scene** puts it; when a chart with scales keeps it beside them, move it into the scale it measures.

## Verify

Before **Look**, take two marks and recompute their geometry by hand from the brief's data and the formulas above, independently of the script: any mismatch with the scene is a bug in the script to fix.
