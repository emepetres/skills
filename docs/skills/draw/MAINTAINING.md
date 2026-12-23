# Maintaining `draw`

The skill lives in `plugins/writing/skills/draw/`; `scripts/` below means its `scripts/`. The examples in `examples/` are the skill's regression set: each one's prompt sits under it in `README.md`, and each image carries its own Excalidraw scene. A change below is done when every example it names has been redone and looked at.

## Who reads what

`SKILL.md` is the main session's, plus `rules/project-style.md` and `rules/style.md` when a project has its own style. The rest is the subagent's: **What to read** in `loops/drawing.md` is the only list of files per drawing type, so a new type goes there, in step 2 (**Type**) of `SKILL.md` and, when it has recipes, in `types/`.

## Pins

| Pin | Lives in |
| --- | --- |
| `@excalidraw/cli` (1.4.0) | `loops/drawing.md`, every `@excalidraw/cli@<version>`; and the `// Font tables: measured from @excalidraw/cli@<version>` header in `scripts/scene.mjs`, which the generator rewrites |
| `lucide-static` (1.94.0) | `const LUCIDE` in `scripts/scene.mjs` |

## CLI bump

The font tables in `scene.mjs` are measured from the pinned CLI, so they move with it.

1. Change every `@excalidraw/cli@<version>` in `loops/drawing.md` to the new version.
2. Run `node scripts/gen-font-metrics.mjs`. It reads the pin from `loops/drawing.md` and rewrites the `// <font-metrics>` block and the header line in `scene.mjs`. Commit that diff with the pin.
3. Re-render every example from its own embedded scene, in a temp directory, with the CLI environment `loops/drawing.md` gives:
   ```sh
   node scripts/scene.mjs extract <example> scene.excalidraw
   npx -y @excalidraw/cli@<new> check scene.excalidraw
   npx -y @excalidraw/cli@<new> render scene.excalidraw --out out.png --scale 2
   node scripts/scene.mjs embed out.png scene.excalidraw
   ```
   then copy `out.png` over the example.
4. Compare each new image with the committed one by eye: same layout, no text clipped or overflowing, arrows attached. `check` errors stay at zero. A difference here is a renderer change to understand before the bump lands.

## Lucide bump

Change `LUCIDE`, then regenerate the examples whose nodes carry a Lucide icon from their prompts, as in **Guidance change**. Re-rendering from the embedded scene isn't enough here: each icon's SVG is stored in the scene's `files`, so only a fresh `icon` run fetches it from the new pin.

## Guidance change

After editing any of the skill's Markdown files, regenerate the examples the change can reach from their prompts in `README.md`: a type file reaches its own type's examples (`types/chart.md` reaches every `chart-*` one, `types/illustration.md` every `illustration*` one), `SKILL.md` and `loops/drawing.md` reach all of them, `loops/edit.md` the edit pairs, `rules/scene.md` and `rules/style.md` all but the `illustration*` ones, `rules/layout.md` all but the `chart-*` and `illustration*` ones, `rules/shapes.md` those whose prompt asks for a shape, and `rules/project-style.md` none: try it on a project style file. Each run is a fresh session that follows only the skill's files, with no hand touch-ups. Before regenerating an edit example, copy its `-before` image over it (`edit-before.excalidraw.png` over `edit.excalidraw.png`, `chart-edit-before.excalidraw.png` over `chart-edit.excalidraw.png`, `illustration.excalidraw.png` over `illustration-edit.excalidraw.png`), since its prompt edits that file. `chart-edit-before.excalidraw.png` is a copy of `chart-bars.excalidraw.png`: refresh it whenever that one is regenerated. Record each example's rounds and remaining issues in the change's ticket or PR, and keep each README prompt and its image in step.

Three paths have no example: removing a node, a project style, and an illustration with labels. When a change touches one, try it on a throwaway drawing.

A change that only moves text between files, with every rule kept, needs a sample instead, one per reading path: `flowchart`, `chart-bars`, `illustration` and the three edits (`edit`, `chart-edit`, `illustration-edit`). Compare them with the committed images and leave those in place.

A change to `scripts/scene.mjs` itself reaches the examples whose loop uses that command: `fit` and `icon` reach every create, `extract` and `move` reach the edit pairs, and `ink` and `plan`, with `scripts/ink.mjs`, reach the `illustration*` ones.

A change to how `ink.mjs` draws a part (its randomness, sampling or widths) also makes `ink` report hand retouches on every illustration drawn before it, since it finds them by drawing the part again. Keep the look stable, and regenerate the `illustration*` examples when it does change. See ADR-0012.
