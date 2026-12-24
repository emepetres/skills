# Mind maps

Recipes for a brief whose **Type** is `mindmap`. They replace `rules/layout.md`'s flow columns: the map is a two-sided horizontal tree around its root.

## Topics

- **Root** `<root>`: a box on the `node` role, 180×80 or wider for its label. Its centre is the origin every column and row is measured from.
- **First-level branches**: boxes 180×80, the `node` shape with the branch's colour as fill. Split them between the sides: the first half (rounded up) on the right, top to bottom, the rest on the left, bottom to top, so the map reads clockwise from the top right.
- **Deeper topics**: boxes 180×60, each filled with its first-level branch's colour.
- **Colours**: each first-level branch takes the next colour from the style's `branches`, in order, skipping any colour equal to the root's fill; past the last colour, the list starts again. Every topic below it takes the same fill.

## Placement

- **Columns**: one per level on each side. The level-1 column's centre sits 280 px from the root's centre, each deeper column 260 px further out; a box wider than its default pushes every column outside it out by its extra width.
- **Rows**: each topic owns a vertical slot. A topic with no children takes its height plus 20 px; a topic with children takes the sum of their slots, and sits centred on them. Neighbouring first-level slots on one side sit 40 px apart. Each side's stack is centred on the root's centre.

## Branches

Each parent–child connection is a curved arrow `<parent>-to-<child>` on the `link` role, carrying no label, the only curves in any drawing:

- `roundness: {"type": 2}`, `startArrowhead: null`, `endArrowhead: null`.
- Three points: `[[0, 0], [dx / 2, 0.8 * dy], [dx, dy]]`, where `(dx, dy)` runs from the start to the end point, so the curve leaves the parent sloping and meets the child nearly level.
- Bound at both ends, as **Arrows** in `rules/scene.md` says: on the right side from the parent's `[1, 0.5]` to the child's `[0, 0.5]`, on the left side from the parent's `[0, 0.5]` to the child's `[1, 0.5]`.

## Editing

Adding a topic to a branch grows its slot: `move` every topic below it on that side (their branches re-anchor) by the new slot's height, then place the topic and its link, and redraw the links whose ends moved with three points again.
