---
name: excalidraw
description: Draw a diagram as an editable image, a PNG or SVG that renders anywhere and reopens editable in Excalidraw.
disable-model-invocation: true
argument-hint: "<what to draw> [target path]"
---

# Excalidraw

The result is one **editable image**: a `*.excalidraw.png` or `*.excalidraw.svg` that renders as an ordinary image in GitHub, Markdown previews and HTML, and carries the **Excalidraw scene** it was drawn from, so excalidraw.com and the VS Code Excalidraw extension reopen it editable. The image is the single source of truth: there is no `.excalidraw` file beside it.

The main session writes the brief and relays the result. A subagent runs the **drawing loop**, so its mechanical work stays out of the conversation.

## Main session

1. **Target.** Take the path from the request, or from the context (a doc that should show the diagram, a folder the user named). The extension decides the format: `.svg` gives SVG, and `.png` or no extension gives PNG. The name always ends in `.excalidraw.svg` or `.excalidraw.png`: add whatever part is missing (`flow` → `flow.excalidraw.png`, `flow.svg` → `flow.excalidraw.svg`) and mention it when relaying. When neither the request nor the context places the file, ask where it goes.
2. **Size.** Count the nodes the request asks for. Above about 30, offer to split it into an overview plus detail diagrams, one image each, before writing any brief. The user decides: draw whichever they choose, a single diagram included, with one brief per image.
3. **Brief.** Write it self-contained, since the subagent sees nothing else:
   - **Show**: every node, edge and label the diagram needs, in the user's words, and any grouping or emphasis they asked for.
   - **Target**: the absolute path from step 1.
   - **Style**: `default`.
4. **Delegate.** Start a general-purpose subagent with the brief and this instruction: "Read `${CLAUDE_SKILL_DIR}/SKILL.md` and `${CLAUDE_SKILL_DIR}/layout.md`, and run the **Drawing loop** on this brief." On hosts that don't substitute `${CLAUDE_SKILL_DIR}`, give the absolute paths of these files. On hosts without subagents, run the loop inline.
5. **Relay** the path, the ids added and any remaining issues. The render is the subagent's to look at: open it only when the user asks.

## Drawing loop

Run by the subagent on one brief.

`scene.mjs` sits next to this `SKILL.md` in `scripts/`, at `${CLAUDE_SKILL_DIR}/scripts/scene.mjs`. Run the Excalidraw CLI as `npx -y @excalidraw/cli@1.4.0` with `EXCALIDRAW_FONTS_URL=none` and `EXCALIDRAW_NO_UPDATE_NOTIFIER=1` set, which keeps it offline once cached:

```sh
EXCALIDRAW_FONTS_URL=none EXCALIDRAW_NO_UPDATE_NOTIFIER=1 npx -y @excalidraw/cli@1.4.0 check scene.excalidraw
```

1. **Write** `scene.excalidraw` in a fresh temp directory outside the project (`mktemp -d`, or the OS temp dir, as a path your file tools accept: on Git Bash, `cygpath -m`), placing it by `layout.md` and following **Excalidraw scene rules** and the brief's style. Write it by hand or generate it with a throwaway script in that directory.
2. **Check**: `check scene.excalidraw`. Errors block the hand-over. Fix a warning when the fix is local and cheap; otherwise carry it as a remaining issue.
3. **Look**: `render scene.excalidraw --out look.png`, open `look.png` and judge it against the **Checklist**, every round, including rounds where `check` is clean.
4. **Fix and repeat** from step 2, patching the elements involved by id. A round is one pass of steps 2–4; stop after round 3. When the cap is hit with issues left, hand over anyway and list them.
5. **Write the target**, creating its directory if needed:
   - PNG: `render scene.excalidraw --out <target> --scale 2`, then `node ${CLAUDE_SKILL_DIR}/scripts/scene.mjs embed <target> scene.excalidraw`. Exit status 0 means the Excalidraw scene is in.
   - SVG: set `appState.exportEmbedScene` to `true`, then `render scene.excalidraw --out <target>`. Confirm the file contains `payload-type:application/vnd.excalidraw+json`: that is the embedded Excalidraw scene.
6. **Return** the target path, the ids added, and each remaining issue with the ids it involves. Delete the temp directory.

### Excalidraw scene rules

- **Minimal form.** The top level is `{"type": "excalidraw", "version": 2, "elements": [...], "appState": {"viewBackgroundColor": <background>, "exportBackground": true}, "files": {}}`. Each element carries `id`, `type`, `x`, `y`, `width`, `height` and the style keys of its diagram role; Excalidraw fills in every other field.
- **Semantic ids**: a node is a short kebab-case name (`checkout`, `orders-db`), its label `<node>-label`, an arrow `<from>-to-<to>`, an arrow's label `<arrow>-label`. These ids are how the drawing is patched later, so make them readable.
- **Labels** are bound text: the text has `containerId: <shape>`, the shape lists `{"type": "text", "id": <label>}` in `boundElements`, and the text uses `textAlign: "center"`, `verticalAlign: "middle"`, `lineHeight: 1.25`. Size it at about 12 px per character mixed case (about 15 all-caps) at font size 20, 25 px tall per line, and centre it in its shape. The text room inside a shape is its width minus 20 px for a rectangle, about 0.7 × width minus 20 px for an ellipse, and about half its width minus 20 px for a diamond. When a label needs more, widen the shape in 20 px steps or break the text into lines.
- **Arrows** are polylines: `points` relative to the arrow's `x`/`y`, two points for straight, more for elbows, `roundness: null`. Both ends bind as `{"elementId": <shape>, "mode": "orbit", "fixedPoint": [fx, fy], "gap": <gap>}`, where `fixedPoint` is the attachment point as a fraction of the shape's box (`[1, 0.5]` is the middle of the right edge) and `gap` is `5 + strokeWidth / 2`. The end point sits `gap` px out from the shape's edge at that point. List the arrow in both shapes' `boundElements` as `{"type": "arrow", "id": <arrow>}`.
- **Arrow labels** are text with `containerId: <arrow>`, listed in the arrow's `boundElements`, sized like other labels, with `x`/`y` set so the text centres on the arrow's midpoint. Excalidraw opens a gap in the line around it, so it reads beside the arrow; give that segment room for the label plus 40 px or more of visible line.
- **Zones** enclose their children with 40 px or more of padding. The title is free text, size 20, 20 px in from the zone's top-left corner.
- **Order**: zones first, then shapes, then arrows, so that zones sit behind their contents. Each label follows its shape or arrow.

### Checklist

1. No text overflows its shape or overlaps other text, an icon or an arrow.
2. Every arrow reads clearly from source to target, with its label beside it, never on a zone or lane border.
3. No crossing that a different order or placement would avoid.
4. Each zone contains exactly what it claims to.
5. It reads at normal size: no cramped corners, no huge gaps.

## Default diagram style

A **diagram style** gives each **diagram role** its own look. Give each concept the diagram role that fits it; a concept no diagram role fits takes the nearest one, else `node`.

**Globals**: `fontFamily: 5` (Excalifont), `roughness: 1`, `fillStyle: "solid"`, `strokeWidth: 2`, ink `#1e1e1e` as `strokeColor` for shapes, arrows and text, background `#ffffff`. The background is always opaque.

| Diagram role | Shape | Fill | Stroke |
| --- | --- | --- | --- |
| `node` | rectangle, `roundness: {"type": 3}` | `#a5d8ff` | ink |
| `decision` | diamond | `#ffd8a8` | ink |
| `terminal` | ellipse | `#ffffff` | ink |
| `datastore` | rectangle, `roundness: null` | `#b2f2bb` | ink |
| `actor` | rectangle, `roundness: {"type": 3}` | `#fcc2d7` | ink |
| `external` | rectangle, `roundness: {"type": 3}` | `#e9ecef` | ink |
| `zone` | rectangle, behind its children, title as free text at its top left (see **Zones**) | `transparent`; `#f8f9fa` when nested | `#868e96`, `strokeStyle: "dashed"` |
| `note` | rectangle, `roundness: null` | `#ffec99` | ink |
| `arrow` | arrow, `endArrowhead: "arrow"` | — | ink, `strokeStyle: "solid"` |
| `arrow-secondary` | arrow, `endArrowhead: "arrow"` | — | ink, `strokeStyle: "dashed"` |
| `link` | arrow, no arrowheads; only for note anchors and mind-map branches | — | `#868e96`, `strokeStyle: "dotted"` |
| `text` | text, `fontSize: 20`; the diagram's title takes 28 | — | ink |

**Highlight**, only when the brief asks for emphasis: fill `#ffc9c9`, stroke `#e03131`, `strokeWidth: 4`. The extra width keeps the emphasis visible without colour.

**Branches**, cycled in this order wherever branches need telling apart: `#a5d8ff`, `#ffec99`, `#b2f2bb`, `#fcc2d7`, `#ffd8a8`, `#e9ecef`.
