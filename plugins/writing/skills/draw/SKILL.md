---
name: draw
description: Draw a diagram, chart or pen illustration as an editable image, a PNG or SVG that renders anywhere and reopens editable in Excalidraw.
disable-model-invocation: true
argument-hint: "<what to draw> [target path]"
---

# Draw

Part of `scripts/scene.mjs` (the bound-text layout in `fit`) is ported from [Excalidraw](https://github.com/excalidraw/excalidraw), MIT: see `LICENSE-excalidraw`.

The result is one **editable image**: a `*.excalidraw.png` or `*.excalidraw.svg` that renders as an ordinary image in GitHub, Markdown previews and HTML, and carries the **Excalidraw scene** it was drawn from, so excalidraw.com and the VS Code Excalidraw extension reopen it editable. The image is the single source of truth: there is no `.excalidraw` file beside it.

The main session writes the brief and relays the result. A subagent runs the **drawing loop**, so its mechanical work stays out of the conversation.

## Main session

1. **Target.** To change a drawing, the target is that file, under its own name and format: a `.excalidraw` file stays `.excalidraw`, and PNG and SVG convert into each other only when the user asks. To draw a new one, take the path from the request, or from the context (a doc that should show the diagram, a folder the user named). The extension decides the format: `.svg` gives SVG, and `.png`, `.excalidraw` or no extension gives PNG. The name always ends in `.excalidraw.svg` or `.excalidraw.png`: add whatever part is missing (`flow` → `flow.excalidraw.png`, `flow.excalidraw` → `flow.excalidraw.png`, `flow.svg` → `flow.excalidraw.svg`) and mention it when relaying. A path that is an existing directory or ends in `/` is the folder: name the file inside it after the diagram's subject, in kebab-case. When the new drawing's file already exists, ask whether to change that drawing or replace it. When neither the request nor the context places the file, ask where it goes.
2. **Size.** An illustration takes its scope, and its brief, from **Brief** in `types/illustration.md`: read that section now. Otherwise, count the nodes the diagram will hold. Above about 30, offer to split it into an overview plus detail diagrams, one image each, before writing any brief. A chart counts its data instead: above 6 pie slices, offer to merge the smallest into "Other"; above about 20 categories or 5 series, offer to split or group them. The user decides: draw whichever they choose, a single diagram included, with one brief per image.
3. **Brief.** Write it self-contained, since the subagent sees nothing else (it opens the files the brief names):
   - **Show**: every node, edge and label the diagram needs, in the user's words, and any grouping, highlight, legend, icon or shape they asked for (an icon on a node, or `none` to drop one; a cylinder, person, parallelogram, hexagon or document). On a change, **Change** instead: what to add, rename, recolour, move or give an icon, in the user's words, and the ids it affects when you know them.
   - **Data**, for a chart: the chart kind, its title and axis titles or units, and every value as concrete numbers, by series and category, in the user's words; read a data file the user points at and copy its values in. A function goes as its expression and domain (`sin(x)` on `[0, 2π]`). When the data is missing, ask for it rather than invent it. On a change, the new values only.
   - **Target**: the absolute path from step 1.
   - **Style**: `default`, or the project style resolved as in **Finding the style**; on a change, `the drawing's own`.
   - **Type**: the diagram type the request implies, as one word: `sequence`, `class`, `er`, `flowchart`, `swimlane`, `mindmap`, `dfd`, `c4`, `chart`, `illustration`, or `none`. Infer it without asking: when the request mixes types or none fits, name the closest, else `none`. The content decides, not the look: "a sketch of the login flow" is a `flowchart`, while an object, scene or metaphor, or a line, freehand, pencil or pen drawing of one, is an `illustration`. When it could be either ("a sketch of our architecture as a city"), ask. On a change, leave it out: the subagent reads the type from the drawing.

   Each retouch gets a fresh brief: the image carries all the state.
4. **Delegate.** Start a general-purpose subagent with the brief and this instruction: "Read `${CLAUDE_SKILL_DIR}/SKILL.md`, `${CLAUDE_SKILL_DIR}/layout.md` (except for a `chart` or an `illustration`) and, when it exists, `${CLAUDE_SKILL_DIR}/types/<type>.md` for the brief's **Type**, plus `${CLAUDE_SKILL_DIR}/shapes.md` when the brief asks for a shape, then run the **Drawing loop** on this brief", or on a change: "Read `${CLAUDE_SKILL_DIR}/SKILL.md`, then run the **Edit loop** on this brief". On hosts that don't substitute `${CLAUDE_SKILL_DIR}`, give the absolute paths of these files. On hosts without subagents, run the loop inline.
5. **Relay** the path, the ids added or touched, every element added beyond the request, any remaining issues, the line saying what notation was simplified, any node left without its icon and why, every refusal and warning, and any background the style forced to white. The render is the subagent's to look at: open it only when the user asks. When the subagent returns a missing dependency instead, relay **Missing dependency** below.

### Missing dependency

Tell the user the one missing piece and how to get it, in words that hold on any OS:

- **Node**: Node.js 22.2 or newer, from nodejs.org.
- **Browser**: any installed Chrome, Edge, Chromium or Firefox; the CLI uses one already on the machine and never downloads its own. If one is installed, setting `EXCALIDRAW_BROWSER_PATH` to its executable lets the CLI find it.
- **Browser path**: `EXCALIDRAW_BROWSER_PATH` points at a file that isn't a browser executable; point it at an installed Chrome, Edge, Chromium or Firefox.
- **CLI**: `npx` couldn't fetch `@excalidraw/cli@1.4.0` and it isn't cached yet; one run with network access caches it.

On a create, offer to save the scene already written as a plain `.excalidraw` (the target's name with `.excalidraw` as the extension, or a path the user gives), unverified and without an image. Copy it there only when the user accepts in so many words; otherwise delete its temp directory. On an edit, the editable image stays exactly as it was.

## Drawing loop

Run by the subagent on one brief.

`scene.mjs` sits next to this `SKILL.md` in `scripts/`, at `${CLAUDE_SKILL_DIR}/scripts/scene.mjs`. Run the Excalidraw CLI as `npx -y @excalidraw/cli@1.4.0` with `EXCALIDRAW_FONTS_URL=none` and `EXCALIDRAW_NO_UPDATE_NOTIFIER=1` set, which keeps it offline once cached:

```sh
EXCALIDRAW_FONTS_URL=none EXCALIDRAW_NO_UPDATE_NOTIFIER=1 npx -y @excalidraw/cli@1.4.0 check scene.excalidraw
```

Detection of a missing dependency is lazy: there is no preflight, and the first command that fails for a **dependency reason** ends the loop at once (see **Dependency failure**).

1. **Write** `scene.excalidraw` in a fresh temp directory outside the project (`mktemp -d`, or the OS temp dir, as a path your file tools accept: on Git Bash, `cygpath -m`), placing it by `layout.md` and the type file, drawing any shape the brief asks for by `shapes.md`, and following **Excalidraw scene rules** and the brief's style: the **Default style** with the brief's overrides applied. Write it by hand or generate it with a throwaway script in that directory. Then add the **Icons**.
2. **Fit** every text written or edited this round, bound or free (titles, member lists, free labels), by id: `node ${CLAUDE_SKILL_DIR}/scripts/scene.mjs fit scene.excalidraw <id>…`. It sets each text's size to what the editor measures, wraps bound text to its shape, keeps the text's anchor (see **Labels**), and ends with a `fitted` line naming the texts. It never resizes a shape: for each word it reports as wider than its shape, widen that shape in 20 px steps and fit again.
3. **Check**: `check scene.excalidraw`. Errors block the hand-over. Fix a warning when the fix is local and cheap; otherwise carry it as a remaining issue.
4. **Look**: `render scene.excalidraw --out look.png`, open `look.png` and judge it against the **Checklist**, every round, including rounds where `check` is clean.
5. **Fix and repeat** from step 2, patching the elements involved by id with your edit tool, even when a script wrote round 1: a script run again rewrites every element and loses what `fit` set. An illustration is fixed through its plan instead, as its type file says. A round is one pass of steps 2–5. A round with no `check` error and nothing against the **Checklist** goes straight to step 6, round 1 included; otherwise stop after round 3, handing over with the issues left listed.
6. **Write the target**, creating its directory if needed:
   - PNG: `render scene.excalidraw --out out.png --scale 2` in the temp directory, then `node ${CLAUDE_SKILL_DIR}/scripts/scene.mjs embed out.png scene.excalidraw`. Exit status 0 means the Excalidraw scene is in; then copy `out.png` to the target.
   - SVG: set `appState.exportEmbedScene` to `true`, then `render scene.excalidraw --out <target>`. Confirm the file contains `payload-type:application/vnd.excalidraw+json`: that is the embedded Excalidraw scene.
7. **Return** the target path, the ids added, each element you added that the brief didn't name (a gateway to split the flow, a join) with why, each remaining issue with the ids it involves, and the **Notation** line if anything was simplified. Delete the temp directory.

### Dependency failure

A command failed for a dependency reason when its output shows one of these; name the missing piece by its label:

| Output | Missing piece |
| --- | --- |
| `node` or `npx`: command not found (exit 127) | **Node** |
| `needs Node.js 22.2 or newer` (from `scene.mjs`) | **Node** (too old) |
| `No Chrome, Chromium, Edge, or Firefox browser found` | **Browser** |
| `Browser executable not found or not executable: <path>` | **Browser path** |
| npm `ENOTCACHED`, `ENOTFOUND`, `EAI_AGAIN` or `ETIMEDOUT` for `@excalidraw/cli` | **CLI** |

Any other failure is a scene error (`check` issues, invalid JSON, a bad element) and stays in the loop.

On a dependency failure, stop at once: the round doesn't count, and the target stays as it was. Return the missing piece and the output line that shows it. On a create, also return the absolute path of `scene.excalidraw` and keep its temp directory, which the main session deletes or saves.

### Excalidraw scene rules

- **Minimal form.** The top level is `{"type": "excalidraw", "version": 2, "elements": [...], "appState": {"viewBackgroundColor": <background>, "exportBackground": true}, "files": {}}`. Each element carries `id`, `type`, `x`, `y`, `width`, `height` and the style keys of its diagram role; Excalidraw fills in every other field.
- **Semantic ids**: a node is a short kebab-case name (`checkout`, `orders-db`), its label `<node>-label`, an arrow `<from>-to-<to>`, an arrow's label `<arrow>-label`. These ids are how the drawing is patched later, so make them readable.
- **Labels** are bound text: the text has `containerId: <shape>`, the shape lists `{"type": "text", "id": <label>}` in `boundElements`, and the text uses `textAlign: "center"`, `verticalAlign: "middle"`. Write the words in both `text` and `originalText`; `fit` wraps from `originalText` and sets `text`, `x`, `y`, `width` and `height`, so write those four as zero. When planning a shape, count about 11 px per character mixed case (about 14 all-caps) at font size 20. The text room inside a shape is its width minus 10 px for a rectangle, about 0.7 × width minus 10 px for an ellipse, and half its width minus 10 px for a diamond; an icon takes 28 px off both sides of a rectangle's label, keeping it clear of the icon's corner. When a label needs more, widen the shape in 20 px steps; `fit` reports every word that still doesn't fit.
- **Arrows** are polylines: `points` relative to the arrow's `x`/`y`, two points for straight, more for elbows, `roundness: null`. Both ends bind as `{"elementId": <shape>, "mode": "orbit", "fixedPoint": [fx, fy], "gap": <gap>}`, where `fixedPoint` is the attachment point as a fraction of the shape's box (`[1, 0.5]` is the middle of the right edge) and `gap` is `5 +` half the arrow's `strokeWidth`. The end point sits `gap` px out from the shape's edge at that point. List the arrow in both shapes' `boundElements` as `{"type": "arrow", "id": <arrow>}`.
- **Arrow labels** are text with `containerId: <arrow>`, listed in the arrow's `boundElements`, written like other labels but with `x`/`y` at the arrow's midpoint: `fit` keeps the text's centre there. `fit` wraps it to the wider of 0.7 × the arrow's width and 11 × its font size (220 px at size 20). Excalidraw opens a gap in the line around it, so it reads beside the arrow; make the segment carrying it at least the label's extent along it (its width on a horizontal segment, its height on a vertical one) plus 40 px of visible line.
- **Zones** enclose their children with 40 px or more of padding. The title is free text, size 20, `textAlign: "left"`, 20 px in from the zone's top-left corner; `fit` keeps its left edge.
- **Icons** go on rectangle nodes only: each node takes its role's icon, unless the brief names another for it or `none`. Add each with `node ${CLAUDE_SKILL_DIR}/scripts/scene.mjs icon scene.excalidraw <node> <icon>`, the icon written as the style or brief gives it. It adds the image `<node>-icon` in the node's top-left corner and its data under `files`, and `fit` then wraps the label clear of that corner. When `icon` fails (offline, unknown name, rejected source), the node goes without its icon and the scene is unchanged: carry on, and return the node with the message.
- **Notation** that Excalidraw can't draw faithfully is drawn lite, from native parts: an italic name becomes a `«abstract»` stereotype line, an underline a `{static}` suffix, dash-dot `dashed`, and an icon inside a notation shape (a BPMN task or event type) a short word in or under it. Return one line naming each simplification, such as "Simplified: italics as «abstract», dash-dot as dashed". When the brief asks for strict conformance (executable BPMN, a UML model a tool will read), draw the lite version and add that a dedicated tool fits better: bpmn.io for BPMN, PlantUML for UML, dbdiagram.io for ER.
- **Order**: zones first, then shapes, then arrows, so that zones sit behind their contents. Each label follows its shape or arrow.

### Checklist

1. No text overflows its shape or overlaps other text, an icon or an arrow.
2. Every arrow reads clearly from source to target, with its label beside it, never on a zone or lane border.
3. No crossing that a different order or placement would avoid.
4. Each zone contains exactly what it claims to.
5. It reads at normal size: no cramped corners, no huge gaps.

## Edit loop

Run by the subagent on a brief that asks for a **Change**. It is a retouch: every element the brief doesn't name keeps its exact line in the scene, so every change goes in as a patch by id with your edit tool, however many there are. Two types have their own way, in their type file: a chart whose scale the change moves, and an illustration, which is patched through its plan. Tools and the round cap are as in the **Drawing loop**.

1. **Extract** into a fresh temp directory, as in **Drawing loop** step 1: `node ${CLAUDE_SKILL_DIR}/scripts/scene.mjs extract <target> scene.excalidraw`. It writes one element per line, `files` last. A dependency failure ends the loop as in **Dependency failure**. Any other refusal ends it too: leave the target untouched and return the message. Keep the warnings it prints for the return (see **Refusals and warnings**). Then name the diagram type the drawing reads as, from the list in the main session's **Brief**, and read `layout.md` (except for a `chart` or an `illustration`), the type's file in `types/` when it exists, and `shapes.md` when the change asks for a shape.
2. **Baseline**: `check scene.excalidraw`. These issues were already in the drawing: mention them at hand-over and leave them alone.
3. **Patch** `scene.excalidraw` with your edit tool, element by element, by id, following **Editing rules** and **Excalidraw scene rules**. Keep the rest of the file as it is.
4. **Fit** the texts written or edited this round, as in the **Drawing loop**'s **Fit**.
5. **Check**: `check scene.excalidraw --element-ids <touched and added ids, comma-separated>`. Issues reported here block as in the **Drawing loop**'s **Check**.
6. **Look** as in the **Drawing loop**'s **Look**, and judge the touched and added elements against the **Checklist**.
7. **Fix and repeat** from step 3, at most 3 rounds as in the **Drawing loop**.
8. **Write back** to the target, in its own format:
   - PNG and SVG: as in the **Drawing loop**'s **Write the target**. An SVG write migrates the scene's bindings to the current format through the CLI's `restore`; ids and `files` are kept.
   - `.excalidraw`: copy `scene.excalidraw` over the target.
9. **Return** the target path, the ids touched and added, each remaining issue with its ids, the issues from step 2, and every refusal and warning. Delete the temp directory.

### Editing rules

- **Move** existing elements with `node ${CLAUDE_SKILL_DIR}/scripts/scene.mjs move scene.excalidraw <ids> <dx> <dy>`, ids comma-separated. Name the shapes and `move` carries what belongs to them: their whole group, a frame's children, bound text, their icons, free text lying on them (a label drawn over a shape instead of bound to it), and the labels of the arrows it re-anchors. It finds arrows by their bindings and re-anchors only their first and last points, keeping the bends; moving shapes by hand leaves arrows dangling. Shapes drawn inside another shape and arrows with no binding stay put: name those shapes too (a zone with its contents, a hand-drawn figure with its parts) and re-point unbound arrows by hand. When a move turns a bent arrow's first or last segment diagonal, patch the bend next to it.
- **New nodes** go into free space next to their logical neighbours, aligned to the existing column or row: read the column or row from the coordinates and the render. When there is no room, `move` the whole column, row or zone behind the new node in one call, then place it. When the structure is unclear, take free space at the drawing's edge.
- **New elements** are in minimal form with semantic ids. Ids already in the drawing stay as they are, readable or not, and so do their bindings, legacy `focus`/`gap` and hybrid ones included: only the arrows you write and the ends `move` re-anchors take the orbit form.
- **Style** is the drawing's own (see **Diagram style**): copy the style keys (`fontFamily`, `fontSize`, `roughness`, `strokeWidth`, colours, `roundness`) from an existing element of the same diagram role, else the nearest one. New arrows keep `roundness: null`, as **Arrows** says, whatever the drawing's arrows carry.
- **Rename**: set the label's `text` and `originalText`, then fit it. On a hand-made drawing the label is often free text over the shape or in its group. **Recolour**: change `backgroundColor` or `strokeColor` only.
- **New arrows** bind to existing shapes as in **Arrows**: append `{"type": "arrow", "id": <arrow>}` to each shape's `boundElements`. A shape from an old drawing that still carries `boundElementIds` takes the arrow's id there instead: the editors read that list and ignore `boundElements` while it exists.
- **Icons**: add, swap or drop one (`none`) with `icon` as in **Icons**, then fit the node's label.

### Refusals and warnings

Return each one with its ids and the reason, in the tool's words.

- **Whole drawing**, refused by `extract`: an image with no embedded Excalidraw scene (the user has to export it again with "Embed scene" on), and an `image` element with no file data (the renderer can't draw it). The target stays as it was.
- **Single operation**, refused by `move`, which then changes nothing: a locked element it would carry, an element leaving its frame (the frame would clip it), and a bound elbow arrow (`elbowed: true`) with only one end moving. Run `move` again without the ids that carry what it refused, then go on with the rest of the edit and place around what stayed. Locked elements stay as they are, by `move` or by hand, unless the request names them; then name them in the `move` call too.
- **Warnings**, printed by `extract`: sticky notes (the VS Code extension drops them), features newer than the CLI renderer (kept in the scene, but the render may draw them wrong: judge the look with that in mind), and a PNG whose scene sits behind another text chunk (the editors can't open it; the write-back fixes that).

When a refused operation is essential to the request, finish the rest, write it back, and return what is missing and why.

## Diagram style

A **diagram style** gives each **diagram role** its own look. Give each concept the diagram role that fits it; a concept no diagram role fits takes the nearest one, else `node`. Every colour in the drawing comes from the style in force.

### Finding the style

Run by the main session before writing the brief.

1. **Pointer.** A project style is a Markdown file that a steering file already in context, or the request, points at. That pointer is the only way to it. With no pointer, the style is `default`, with no question asked.
2. **Resolve** the file onto the **Default style**, key by key:
   - A key the file leaves out keeps its default value, and so does every role it never names. A blank table cell counts as left out.
   - `branches` is replaced as a whole list.
   - Roles under **Removed roles** are gone: their concepts take the nearest remaining role, else `node`.
   - A `transparent` background becomes `#ffffff`, and the relay says so.
   - An `icon` given as a `.svg` path is relative to the style file: write it into the brief as an absolute path.
3. **Brief.** Write the resolved style into the brief's **Style**: every global, each role that differs from the default with all its keys, the removed roles, and the notes.

When editing a drawing, the style in force is the drawing's own: new elements copy the look of the elements already there. Restyle the whole drawing only when the request asks for it.

### Style file contract

A style file has these headings, in this order; a project file includes only the ones it changes. The **Default style** below follows the same contract. Asked to write a style file for a project, fill in this skeleton with only the keys that differ from the default, save it where the user says, and give them the one-line pointer to add to their steering file.

````markdown
# Diagram style: <project>

## Globals
- fontFamily: <number>
- roughness: <0–2>
- fillStyle: <solid | hachure | cross-hatch>
- strokeWidth: <px>
- ink: <colour>
- background: <colour>
- highlight: fill <colour>, stroke <colour>, strokeWidth <px>
- branches: <colour>, <colour>, …
- legend: <on request | always>

## Roles
| Diagram role | Shape | Fill | Stroke | Icon |
| --- | --- | --- | --- | --- |
| `<role>` | <shape> | <colour> | <colour and style> | <icon> |

## Removed roles
- `<role>`

## Notes
<free prose: conventions the keys above don't capture>
````

### Default style

**Globals**: `fontFamily: 5` (Excalifont), `roughness: 1`, `fillStyle: "solid"`, `strokeWidth: 2`, ink `#1e1e1e` as `strokeColor` for shapes, arrows and text, background `#ffffff`. The background is always opaque.

**Roles**:

| Diagram role | Shape | Fill | Stroke | Icon |
| --- | --- | --- | --- | --- |
| `node` | rectangle, `roundness: {"type": 3}` | `#a5d8ff` | ink | `none` |
| `decision` | diamond | `#ffd8a8` | ink | `none` |
| `terminal` | ellipse | `#ffffff` | ink | `none` |
| `datastore` | rectangle, `roundness: null` | `#b2f2bb` | ink | `database` |
| `actor` | rectangle, `roundness: {"type": 3}` | `#fcc2d7` | ink | `user` |
| `external` | rectangle, `roundness: {"type": 3}` | `#e9ecef` | ink | `globe` |
| `zone` | rectangle, `roundness: null`, behind its children, title as free text at its top left (see **Zones**) | `transparent`; `#f8f9fa` when nested | `#868e96`, `strokeStyle: "dashed"` | `none` |
| `note` | rectangle, `roundness: null` | `#ffec99` | ink | `none` |
| `arrow` | arrow, `endArrowhead: "arrow"` | — | ink, `strokeStyle: "solid"` | — |
| `arrow-secondary` | arrow, `endArrowhead: "arrow"` | — | ink, `strokeStyle: "dashed"` | — |
| `link` | arrow, no arrowheads; only for note anchors, mind-map branches and chart leaders | — | `#868e96`, `strokeStyle: "dotted"` | — |
| `text` | text, `fontSize: 20`; the diagram's title takes 28 | — | ink | — |

**Icons**: an icon is a Lucide name (lucide.dev), a `.svg` path, a `https://cdn.jsdelivr.net/...` URL pinned with `@x.y.z` or `@<commit>`, or `none`. Only `currentColor` in an icon takes the ink; every other colour stays as drawn.

- **Logo sources** to point users at: Iconify's browser (icon-sets.iconify.design: `logos`, `devicon`, `simple-icons`, `gcp`), the AWS and Azure architecture-icon ZIPs, and `cncf/artwork`.
- **Trademarks**: a brand logo is the project's responsibility; it goes in unaltered, and the node's label still names the product.

**Highlight**, only when the brief asks to highlight something: the element keeps its role's shape and takes fill `#ffc9c9`, stroke `#e03131`, `strokeWidth: 4`. The extra width keeps the emphasis visible without colour.

**Branches**, cycled in this order wherever branches need telling apart: `#a5d8ff`, `#ffec99`, `#b2f2bb`, `#fcc2d7`, `#ffd8a8`, `#e9ecef`.

**Legend**: on request. A `legend: always` style draws one on every diagram. The legend is a `note` box in a free corner, outside every zone, holding one small swatch per role the diagram uses (filled and stroked like the role, arrows as a short line) with free text naming what that role stands for in this diagram.
