# Shapes

Recipes for the shapes Excalidraw has no element for, drawn only where the brief asks for one: cylinder, person, parallelogram, hexagon and document. Every other node keeps its role's rectangle, ellipse or diamond.

Each shape is a composition (see **Composition** in `rules/layout.md`): every member carries `groupIds: ["<node>-g"]`, the node id `<node>` goes on the member arrows bind to, and the label `<node>-label` is bound text in that member, written as **Labels** in `rules/scene.md` says. A **proxy** is a rectangle with `strokeColor: "transparent"`, `backgroundColor: "transparent"`, `roundness: null`: invisible, it holds the label and the arrow bindings for a `line` outline, which can hold neither. Write the members in the order listed, so the proxy and label sit on top.

Each takes the look of its concept's diagram role: its fill, ink stroke, `strokeWidth` and `roughness`. A shape carries no icon: the outline already says what it is. Sizes are the defaults; when a label needs more room, widen in 20 px steps as the recipe says, then fit.

## Cylinder

A database or queue, usually on the `datastore` role. 180×100, cap height `c` = 30; 7 elements, at `x`, `y`, width `w`, height `h`:

1. `<node>-bottom`: `ellipse` at `(x, y + h - c)`, `w`×`c`, role fill, ink stroke.
2. `<node>-body`: `rectangle` at `(x, y + c/2)`, `w`×`(h - c)`, role fill, `strokeColor: "transparent"`, `roundness: null`. It covers the bottom ellipse's upper half, so only its lower arc shows.
3. `<node>-left`, `<node>-right`: `line`s at `(x, y + c/2)` and `(x + w, y + c/2)`, `points: [[0, 0], [0, h - c]]`, ink.
4. `<node>-top`: `ellipse` at `(x, y)`, `w`×`c`, role fill, ink stroke.
5. `<node>`: the proxy, at `(x, y)`, `w`×`h`, binding every arrow.
6. `<node>-label`, bound to the proxy.

Label room: `w` minus 20 across, and `h - 2c` down, so the label clears the top cap: a two-line label needs `h` 120. Widening changes `w` in all five members; growing `h` moves the bottom ellipse and lengthens the body and sides.

## Person

The C4 person, on the `actor` role. 180×130; 3 elements:

1. `<node>`: `rectangle` body at `(x, y + 50)`, 180×80, `roundness: {"type": 3}`, binding arrows and holding the label.
2. `<node>-label`, bound to the body.
3. `<node>-head`: `ellipse` 60×60 at `(x + w/2 - 30, y)`, overlapping the body by 10 px. An arrow arriving from above binds to the head at `fixedPoint: [0.5, 0]`, and the head lists it in its `boundElements`.

Label room: the body's width minus 20. Widening keeps the head centred.

## Parallelogram

Input or output, usually on the `node` role. 200×80, slant 20; 3 elements:

1. `<node>-shape`: `line` at `(x, y)`, `polygon: true`, `points: [[20, 0], [w, 0], [w - 20, h], [0, h], [20, 0]]`, role fill, ink stroke.
2. `<node>`: the proxy at `(x + 10, y)`, `(w - 20)`×`h`, so its side midpoints sit on the slanted edges.
3. `<node>-label`, bound to the proxy.

Label room: `w` minus 40.

## Hexagon

Preparation, usually on the `decision` role. 200×80, corner inset 20; 3 elements:

1. `<node>-shape`: `line` at `(x, y)`, `polygon: true`, `points: [[20, 0], [w - 20, 0], [w, h/2], [w - 20, h], [20, h], [0, h/2], [20, 0]]`, role fill, ink stroke.
2. `<node>`: the proxy at `(x, y)`, `w`×`h`; its side midpoints are the hexagon's side points.
3. `<node>-label`, bound to the proxy.

Label room: `w` minus 60.

## Document

A report or file, on the `note` or `datastore` role. 180×80; 3 elements:

1. `<node>-shape`: `line` at `(x, y)`, `polygon: true`, `roundness: null`, role fill, ink stroke, with a wavy base sampled as straight segments (a rounded polygon bulges at the corners):
   `points: [[0, 0], [w, 0], [w, 70], [0.875w, 63], [0.75w, 60], [0.625w, 63], [0.5w, 70], [0.375w, 77], [0.25w, 80], [0.125w, 77], [0, 70], [0, 0]]`, each `0.875w` written as its number (158, 135, … for 180).
2. `<node>`: the proxy at `(x, y)`, `w`×70, so an arrow from below meets the wave at its middle.
3. `<node>-label`, bound to the proxy.

Label room: `w` minus 20.
