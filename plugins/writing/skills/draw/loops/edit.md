# Edit loop

Run by the subagent on a brief that asks for a **Change**. It is a retouch: every element the brief doesn't name keeps its exact line in the scene, so every change goes in as a patch by id with your edit tool, however many there are. Two types have their own way, in their type file: a chart whose scale the change moves, and an illustration, which is patched through its plan. Tools and the round cap are as in `loops/drawing.md`, which every mention of the **Drawing loop** here points at.

1. **Extract** into a fresh temp directory, as in **Drawing loop** step 1: `node ${CLAUDE_SKILL_DIR}/scripts/scene.mjs extract <target> scene.excalidraw`. It writes one element per line, `files` last. A dependency failure ends the loop as in **Dependency failure** in `loops/drawing.md`. Any other refusal ends it too: leave the target untouched and return the message. Keep the warnings it prints for the return (see **Refusals and warnings**). Then name the drawing type it reads as (one of the files in `types/`, `flowchart` or `none`), and read the files **What to read** in `loops/drawing.md` lists for it.
2. **Baseline**: `check scene.excalidraw`. These issues were already in the drawing: mention them at hand-over and leave them alone.
3. **Patch** `scene.excalidraw` with your edit tool, element by element, by id, following **Editing rules** and `rules/scene.md`. Keep the rest of the file as it is.
4. **Fit** the texts written or edited this round, as in the **Drawing loop**'s **Fit**.
5. **Check**: `check scene.excalidraw --element-ids <touched and added ids, comma-separated>`. Issues reported here block as in the **Drawing loop**'s **Check**.
6. **Look** as in the **Drawing loop**'s **Look**, and judge the touched and added elements against the **Checklist**.
7. **Fix and repeat** from step 3, at most 3 rounds as in the **Drawing loop**.
8. **Write back** to the target, in its own format:
   - PNG and SVG: as in the **Drawing loop**'s **Write the target**. An SVG write migrates the scene's bindings to the current format through the CLI's `restore`; ids and `files` are kept.
   - `.excalidraw`: copy `scene.excalidraw` over the target.
9. **Return** the target path, the ids touched, added and removed (naming the arrows that went with a removed node), each remaining issue with its ids, the issues from step 2, and every refusal and warning. Delete the temp directory.

## Editing rules

- **Move** existing elements with `node ${CLAUDE_SKILL_DIR}/scripts/scene.mjs move scene.excalidraw <ids> <dx> <dy>`, ids comma-separated. Name the shapes and `move` carries what belongs to them: their whole group, a frame's children, bound text, their icons, free text lying on them (a label drawn over a shape instead of bound to it), and the labels of the arrows it re-anchors. It finds arrows by their bindings and re-anchors only their first and last points, keeping the bends; moving shapes by hand leaves arrows dangling. Shapes drawn inside another shape and arrows with no binding stay put: name those shapes too (a zone with its contents, a hand-drawn figure with its parts) and re-point unbound arrows by hand. When a move turns a bent arrow's first or last segment diagonal, patch the bend next to it.
- **New nodes** go into free space next to their logical neighbours, aligned to the existing column or row: read the column or row from the coordinates and the render. When there is no room, `move` the whole column, row or zone behind the new node in one call, then place it. When the structure is unclear, take free space at the drawing's edge.
- **New elements** are in minimal form with semantic ids. Ids already in the drawing stay as they are, readable or not, and so do their bindings, legacy `focus`/`gap` and hybrid ones included: only the arrows you write and the ends `move` re-anchors take the orbit form.
- **Style** is the drawing's own, and the whole drawing is restyled only when the request asks for it. On new elements, copy the style keys (`fontFamily`, `fontSize`, `roughness`, `strokeWidth`, colours, `roundness`) from an existing element of the same diagram role, else the nearest one. New arrows keep `roundness: null`, as **Arrows** in `rules/scene.md` says, whatever the drawing's arrows carry.
- **Rename**: set the label's `text` and `originalText`, then fit it. On a hand-made drawing the label is often free text over the shape or in its group. **Recolour**: change `backgroundColor` or `strokeColor` only.
- **Remove** a node by deleting its line and those of everything that belongs to it: its label, its icon (with the icon's entry in `files`, unless another image uses it), the other members of its composition, and every arrow bound to it, or drawn to its edge with no binding, with that arrow's label. Removing an arrow takes its label too; removing a zone leaves its contents. Then take the deleted ids out of the `boundElements` (or `boundElementIds`) of the elements that stay. The neighbours stay unconnected and everything else where it was, unless the brief says otherwise: the space left empty is an exception to **No empty cells** in `rules/layout.md`, and you mention it on return, with any node left without arrows.
- **New arrows** bind to existing shapes as in **Arrows** in `rules/scene.md`: append `{"type": "arrow", "id": <arrow>}` to each shape's `boundElements`. A shape from an old drawing that still carries `boundElementIds` takes the arrow's id there instead: the editors read that list and ignore `boundElements` while it exists.
- **Icons**: add, swap or drop one (`none`) with `icon` as in **Icons** in `rules/scene.md`, then fit the node's label.

## Refusals and warnings

Return each one with its ids and the reason, in the tool's words.

- **Whole drawing**, refused by `extract`: an image with no embedded Excalidraw scene (the user has to export it again with "Embed scene" on), and an `image` element with no file data (the renderer can't draw it). The target stays as it was.
- **Single operation**, refused by `move`, which then changes nothing: a locked element it would carry, an element leaving its frame (the frame would clip it), and a bound elbow arrow (`elbowed: true`) with only one end moving. Run `move` again without the ids that carry what it refused, then go on with the rest of the edit and place around what stayed. Locked elements stay as they are, by `move` or by hand, unless the request names them; then name them in the `move` call too.
- **Warnings**, printed by `extract`: sticky notes (the VS Code extension drops them), features newer than the CLI renderer (kept in the scene, but the render may draw them wrong: judge the look with that in mind), and a PNG whose scene sits behind another text chunk (the editors can't open it; the write-back fixes that).

When a refused operation is essential to the request, finish the rest, write it back, and return what is missing and why.
