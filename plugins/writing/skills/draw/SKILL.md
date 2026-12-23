---
name: draw
description: Draw a diagram, chart or pen illustration as an editable image, a PNG or SVG that renders anywhere and reopens editable in Excalidraw.
disable-model-invocation: true
argument-hint: "<what to draw> [target path]"
---

# Draw

Part of `scripts/scene.mjs` (the bound-text layout in `fit`) is ported from [Excalidraw](https://github.com/excalidraw/excalidraw), MIT: see `LICENSE-excalidraw`.

The result is one **editable image**: a `*.excalidraw.png` or `*.excalidraw.svg` that renders as an ordinary image in GitHub, Markdown previews and HTML, and carries the **Excalidraw scene** it was drawn from, so excalidraw.com and the VS Code Excalidraw extension reopen it editable. The image is the single source of truth: there is no `.excalidraw` file beside it.

The main session writes the brief and relays the result. A subagent runs the **drawing loop** (`loops/drawing.md`) or, on a change, the **edit loop** (`loops/edit.md`), so the mechanical work stays out of the conversation: those two files are the subagent's to read, and so is any other that no step below sends you to.

## Main session

1. **Target.** To change a drawing, the target is that file, under its own name and format: a `.excalidraw` file stays `.excalidraw`, and PNG and SVG convert into each other only when the user asks. To draw a new one, take the path from the request, or from the context (a doc that should show the diagram, a folder the user named). The extension decides the format: `.svg` gives SVG, and `.png`, `.excalidraw` or no extension gives PNG. The name always ends in `.excalidraw.svg` or `.excalidraw.png`: add whatever part is missing (`flow` → `flow.excalidraw.png`, `flow.excalidraw` → `flow.excalidraw.png`, `flow.svg` → `flow.excalidraw.svg`) and mention it when relaying. A path that is an existing directory or ends in `/` is the folder: name the file inside it after the diagram's subject, in kebab-case. When the new drawing's file already exists, ask whether to change that drawing or replace it. When neither the request nor the context places the file, ask where it goes.
2. **Type**, for a new drawing; a change goes straight to step 4. Name the drawing type the request implies, as one word: a diagram (`flowchart`, `sequence`, `class`, `er`, `swimlane`, `mindmap`, `dfd` or `c4`), a `chart`, an `illustration`, or `none`. Infer it without asking: when the request mixes types or none fits, name the closest, else `none`. The content decides, not the look: "a sketch of the login flow" is a `flowchart`, while an object, scene or metaphor, or a line, freehand, pencil or pen drawing of one, is an `illustration`. When it could be either ("a sketch of our architecture as a city"), ask.
3. **Size.** Count the nodes the diagram will hold. Above about 30, offer to split it into an overview plus detail diagrams, one image each, before writing any brief. A chart counts its data instead: above 6 pie slices, offer to merge the smallest into "Other"; above about 20 categories or 5 series, offer to split or group them. The user decides: draw whichever they choose, a single diagram included, with one brief per image. An illustration takes its scope, and its brief, from **Brief** in `types/illustration.md` instead: read that section now.
4. **Brief.** Write it self-contained, since the subagent sees nothing else (it opens the files the brief names):
   - **Show**: every node, edge and label the diagram needs, in the user's words, and any grouping, highlight, legend, icon or shape they asked for (an icon on a node, or `none` to drop one; a cylinder, person, parallelogram, hexagon or document). For a brand logo or an icon of their own, read **Icons** in `rules/style.md`: the forms an icon takes, and where to find logos. On a change, **Change** instead: what to add, remove, rename, recolour, move or give an icon, in the user's words, and the ids it affects when you know them.
   - **Data**, for a chart: the chart kind, its title and axis titles or units, and every value as concrete numbers, by series and category, in the user's words; read a data file the user points at and copy its values in. A function goes as its expression and domain (`sin(x)` on `[0, 2π]`). When the data is missing, ask for it rather than invent it. On a change, the new values only.
   - **Target**: the absolute path from step 1.
   - **Style**: `default`, or the project style (see **Project style**); on a change, `the drawing's own`.
   - **Type**: the word from step 2. On a change there is none: the subagent reads the type from the drawing.

   Each retouch gets a fresh brief: the image carries all the state.
5. **Delegate.** Start a general-purpose subagent with the brief and this instruction: "The skill directory is `${CLAUDE_SKILL_DIR}`. Read `loops/drawing.md` in it, then run the **Drawing loop** on this brief", or on a change: "The skill directory is `${CLAUDE_SKILL_DIR}`. Read `loops/drawing.md` and `loops/edit.md` in it, then run the **Edit loop** on this brief". On hosts that don't substitute `${CLAUDE_SKILL_DIR}`, give the absolute path of this file's directory. On hosts without subagents, run the loop inline.
6. **Relay** the path, every element added beyond the request, and on a change what was touched, added and removed, with every arrow that went with a removed node, each by its visible name; ids go only with issues, refusals and warnings. Add any chart scale that changed, any text the change left without sense, any remaining issues, the line saying what notation was simplified, any node left without its icon and why, every refusal and warning, and any background the style forced to white. The render is the subagent's to look at: open it only when the user asks. When the subagent returns a missing dependency instead, relay **Missing dependency** below.

### Project style

A project style is a Markdown file that a steering file already in context, or the request, points at. That pointer is the only way to it. With one, or when asked to write a style file for a project, read `rules/project-style.md` and follow it. With no pointer, the style is `default`, with no question asked.

### Missing dependency

Tell the user the one missing piece and how to get it, in words that hold on any OS:

- **Node**: Node.js 22.2 or newer, from nodejs.org.
- **Browser**: any installed Chrome, Edge, Chromium or Firefox; the CLI uses one already on the machine and never downloads its own. If one is installed, setting `EXCALIDRAW_BROWSER_PATH` to its executable lets the CLI find it.
- **Browser path**: `EXCALIDRAW_BROWSER_PATH` points at a file that isn't a browser executable; point it at an installed Chrome, Edge, Chromium or Firefox.
- **CLI**: `npx` couldn't fetch `@excalidraw/cli` and it isn't cached yet; one run with network access caches it.

On a create, offer to save the scene already written as a plain `.excalidraw` (the target's name with `.excalidraw` as the extension, or a path the user gives), unverified and without an image. Copy it there only when the user accepts in so many words; otherwise delete its temp directory. On an edit, the editable image stays exactly as it was.
