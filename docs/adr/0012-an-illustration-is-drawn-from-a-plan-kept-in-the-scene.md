# An illustration is drawn from a plan kept in the scene

`draw` makes an illustration from a **plan**: a list of parts, each an SVG path with an optional fill, contour width and hatch. `scene.mjs ink` turns each part into pen strokes (`freedraw` elements with their own pressures), and stores the part in its first stroke's `customData.ink`. An edit like "darken the mug's shadow" or "move the light" reads the plan back, changes a gap or a path, and redraws only the parts that changed.

## Considered Options

- Excalidraw's native `hachure` and `cross-hatch` fills: five or six times fewer elements, and each shade stays one shape. But the angle is fixed, so shading can't follow a curved surface or tell two planes apart, and it looks mechanical. A prototype of the same mug drawn both ways settled it.
- A hand-written SVG: the freest strokes, but it doesn't reopen in Excalidraw, which is what `draw` promises.
- Strokes with no stored plan: smaller scenes, but every shade becomes dozens of loose strokes that an edit would have to patch one by one.

## Consequences

- Redrawing a part drops any hand retouch of its strokes. `ink` detects it by drawing the stored part again, and warns; untouched parts keep theirs.
- A part whose first stroke is deleted by hand loses its plan; its other strokes stay as plain drawing.
- The keys of a part are a format old illustrations carry: changing them, or how a part is drawn, makes older drawings read as retouched.
