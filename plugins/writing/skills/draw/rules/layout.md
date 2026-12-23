# Layout

Placement for the **Drawing loop**. Plan the whole grid before writing the first element.

## Procedure

1. **Order the graph** into flow columns. The main flow runs left to right, top to bottom for hierarchies (trees, org charts), so columns become rows there; only back-edges run against it. Sort each column by its neighbours' order in the column before, so arrows run parallel.
2. **Fix the constants** below.
3. **Reserve corridors**: a margin above or below the grid, or a gap between zones or lanes, for each back-edge to run through, and a free column for each fan-out.
4. **Derive coordinates from centres.** Give each column a centre x and each row a centre y, on the 20 px grid: the centres hold to it, and an edge may fall halfway (a 180 px box centred on 200 starts at 110). A shape's `x` is its column's centre minus half its width, its `y` the row's centre minus half its height. Take every arrow point from the same centres and the shapes' edges.
5. **Write each arrow label's computed midpoint** into its `x/y` (see **Labels**).

## Constants

All multiples of 20.

- **Box** 180×80. **Diamond** 180×120, set 20 px higher than the boxes in its row so the centres line up.
- **Text**: plan each shape's width as **Labels** in `rules/scene.md` says. A shape that grows, grows about its centre, and the column spacing grows with it so the gaps below still hold.
- **Gaps**: where the arrow across the gap carries a label, the room **Arrow labels** in `rules/scene.md` asks for, and 100 px at least; 60 px or more otherwise. Between shapes in neighbouring zones, add both zones' padding and 40 px between the borders.

## Patterns

- **Grid.** Columns and rows that follow the flow; every other pattern adjusts it.
- **Snake.** When a row would pass about 5–6 nodes, wrap onto the next row and run it back the other way, so the wrap is one short vertical arrow. Spread the nodes evenly across the rows rather than leaving a short last one.
- **Back-edge corridors.** A back-edge leaves its source, runs the length of its reserved corridor, and enters its target on its own `fixedPoint`, on the top or bottom edge, never one a forward arrow uses. Two back-edges in one corridor run 20 px or more apart.
- **Fan-in and fan-out.** Arrows converging on one shape enter at spread `fixedPoint`s along its edge (`[0, 0.25]`, `[0, 0.5]`, `[0, 0.75]` on the left edge). A fan-out gets a free column between source and targets, where its elbows split.
- **Reorder before you reroute.** When two arrows cross, first reorder the column, or move a node to another row or zone. Route around only when no order removes it.
- **Zones** wrap whole columns or rows, so an arrow crosses a zone border once and never runs along it. The zone's top padding holds its title as well, and arrows that change row keep clear of the title.
- **No empty cells.** A blank stretch inside the drawing's bounds is a defect to fix, not a remark. A sparse column (an External column with two nodes) merges into a neighbour or shrinks to its contents; a lane or zone ends at its last node; a short row spreads across the width. A reserved corridor with its arrow in it is not blank, and neither is the space beside a branch shorter than its sibling in a small flow, nor a gap the type file's own grid fixes (a swimlane's column per step, a mind map's uneven sides, a sequence fragment's margin): the type file wins there.
- **Composition.** A notation shape built from several elements (a class's compartments, a participant with its lifeline, a shape from a `line` polygon) is one piece: every member carries the same `groupIds` entry, `["<node>-g"]`, so `move` and the editors' drag carry it whole. Arrow ends bind only to a bindable member (an activation bar, a compartment, or an invisible proxy rectangle laid over a polygon), never to a `line`, which can't hold a binding.

## Labels

The renderer centres an arrow's label on the midpoint of its path and ignores the label's own `x/y`. With an even number of points that is the middle of the middle segment; with an odd number it is the middle point, so a 3-point elbow puts the label on its corner.

- A labelled arrow has 2 or 4 points. One with a single bend takes a fourth point halfway along the leg that should carry the label, so that half is the middle segment; make the leg long enough for that half to hold the room **Arrow labels** in `rules/scene.md` asks for, which keeps the label off the corner.
- Route it so that its midpoint falls in free space, clear of every zone and lane border, with the room **Arrow labels** in `rules/scene.md` asks for.
- Write that midpoint into the label's `x/y`, as **Arrow labels** in `rules/scene.md` describes. `check` reads the stored `x/y`, so this keeps it in step with the render.
- A long return arrow that leaves a decision carries no label: the decision's other outgoing arrows are labelled, so the return reads as the remaining branch. Every other arrow keeps the label its type file gives it.

## Arrows

Polylines only, straight or elbowed, as **Arrows** in `rules/scene.md` describes; a mind map's branches are the one exception (`types/mindmap.md`). The midpoint rule and the corridors both depend on it.
