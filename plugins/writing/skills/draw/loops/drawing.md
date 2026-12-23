# Drawing loop

Run by the subagent on one brief. `${CLAUDE_SKILL_DIR}` in this skill's files stands for the skill directory: the one that holds `SKILL.md` and this `loops/` folder. Every file these files name is given by its path from there.

## What to read

Before the first step, read the files for the brief's **Type**:

| Type | Files |
| --- | --- |
| A diagram, or `none` | `rules/scene.md`, `rules/style.md`, `rules/layout.md`, `types/<type>.md` when it exists, and `rules/shapes.md` when the brief asks for a shape |
| `chart` | `rules/scene.md`, `rules/style.md`, `types/chart.md` |
| `illustration` | `types/illustration.md`; also `rules/scene.md` and `rules/style.md` when it has labels, or when its elements are patched by id |

## Steps

`scene.mjs` is at `${CLAUDE_SKILL_DIR}/scripts/scene.mjs`. Run the Excalidraw CLI as `npx -y @excalidraw/cli@1.4.0` with `EXCALIDRAW_FONTS_URL=none` and `EXCALIDRAW_NO_UPDATE_NOTIFIER=1` set, which keeps it offline once cached:

```sh
EXCALIDRAW_FONTS_URL=none EXCALIDRAW_NO_UPDATE_NOTIFIER=1 npx -y @excalidraw/cli@1.4.0 check scene.excalidraw
```

Detection of a missing dependency is lazy: there is no preflight, and the first command that fails for a **dependency reason** ends the loop at once (see **Dependency failure**).

1. **Write** `scene.excalidraw` in a fresh temp directory outside the project (`mktemp -d`, or the OS temp dir, as a path your file tools accept: on Git Bash, `cygpath -m`), in **Minimal form**, following the files read for its type and the brief's style: the **Default style** in `rules/style.md` with the brief's overrides applied. A diagram is placed by `rules/layout.md` and its type file, a chart by `types/chart.md`; an illustration is written as a plan, and `ink` applies the default ink and background by itself. Write it by hand or generate it with a throwaway script in that directory. Then add a diagram's **Icons**, as `rules/scene.md` says.
2. **Fit** every text written or edited this round, bound or free (titles, member lists, free labels), by id: `node ${CLAUDE_SKILL_DIR}/scripts/scene.mjs fit scene.excalidraw <id>…`. It sets each text's size to what the editor measures, wraps bound text to its shape, keeps the text's anchor (see **Labels** in `rules/scene.md`), and ends with a `fitted` line naming the texts. It never resizes a shape: for each word it reports as wider than its shape, widen that shape in 20 px steps and fit again.
3. **Check**: `check scene.excalidraw`. Errors block the hand-over. Fix a warning when the fix is local and cheap; otherwise carry it as a remaining issue.
4. **Look**: `render scene.excalidraw --out look.png` (with `--scale 2` for an illustration), open `look.png` and judge it against the **Checklist** (in `rules/scene.md`; an illustration has its own in its type file), every round, including rounds where `check` is clean.
5. **Fix and repeat** from step 2, patching the elements involved by id with your edit tool, even when a script wrote round 1: a script run again rewrites every element and loses what `fit` set. To shift whole nodes, columns or rows, use `node ${CLAUDE_SKILL_DIR}/scripts/scene.mjs move scene.excalidraw <ids> <dx> <dy>`, ids comma-separated: it carries their labels and icons and re-anchors their arrows. An illustration is fixed through its plan instead, as its type file says. A round is one pass of steps 2–5. A round with no `check` error and nothing against the **Checklist** goes straight to step 6, round 1 included; otherwise stop after round 3, handing over with the issues left listed.
6. **Write the target**, creating its directory if needed:
   - PNG: `render scene.excalidraw --out out.png --scale 2` in the temp directory, then `node ${CLAUDE_SKILL_DIR}/scripts/scene.mjs embed out.png scene.excalidraw`. Exit status 0 means the Excalidraw scene is in; then copy `out.png` to the target.
   - SVG: set `appState.exportEmbedScene` to `true`, then `render scene.excalidraw --out <target>`. Confirm the file contains `payload-type:application/vnd.excalidraw+json`: that is the embedded Excalidraw scene.
7. **Return** the target path, each element you added that the brief didn't name (a gateway to split the flow, a join) with why, each remaining issue with the ids it involves, and the **Notation** line if anything was simplified. Delete the temp directory.

## Minimal form

The top level is `{"type": "excalidraw", "version": 2, "elements": [...], "appState": {"viewBackgroundColor": <background>, "exportBackground": true}, "files": {}}`. Each element carries `id`, `type`, `x`, `y`, `width`, `height` and the style keys of its diagram role; Excalidraw fills in every other field.

## Dependency failure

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
