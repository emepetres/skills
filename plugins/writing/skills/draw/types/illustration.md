# Illustration

A pen drawing: contours of varying weight, volume from hatching, white paper. The main session reads **Brief**; the subagent reads the rest, which replaces `rules/layout.md`, the diagram roles and the **Checklist** in `rules/scene.md`.

## Brief

Step 3 (**Size**) and step 4 (**Brief**) of the main session, for an illustration:

- **Scope.** It draws objects, simple scenes and visual metaphors. When the request is a portrait, realistic anatomy or a crowded scene (above about 7 separate things; a building or a machine counts as one), say before writing the brief that it will come out poorly, propose a simplified version, and let the user decide.
- **Show**: the subject and what makes it recognisable, the setting, the viewpoint, where the light comes from (upper left unless the user says), and a one-line idea for a metaphor. Labels only when the user asks for them, word by word.
- **Reference**, when the user gives an image: its absolute path, downloaded to a temp directory first when it is a URL, and what to take from it: subject, composition and pose, unless the user names only one of them. The user's description wins wherever the two disagree. With no file behind the image (pasted into the chat), describe it in the brief instead, part by part with positions and proportions as fractions of the frame, and tell the user when relaying that a file gives a closer result.
- **People** are schematic figures with plain faces. When the reference shows a person, say so when relaying: the figure isn't a likeness.
- **Accent**: `none`, or the one colour the user asked for and what it goes on. A touch of colour with no colour named is `#a5d8ff`.
- **Style**: only the ink, background and `fontFamily` of the style in force.

## Plan

Write a **plan**, `plan.json`, and let the script draw it: `node ${CLAUDE_SKILL_DIR}/scripts/scene.mjs ink scene.excalidraw plan.json` creates or updates the scene. The plan holds the shapes and the light; the script lays every stroke. In the **Drawing loop**, this is step 1's writing, and step 5's fixes are edits to the plan followed by `ink` again, which redraws only the parts that changed. Write the plan by hand or generate it with a throwaway script, and fix either one: running the script again is safe, since parts that come out the same are left alone. With no labels, there is nothing to **Fit**.

```json
{"parts": [
  {"id": "mug-body", "object": "mug", "d": "M 100 140 L 114 350 A 88 22 0 0 0 286 350 L 300 140 Z", "fill": "paper"},
  {"id": "mug-shade", "object": "mug", "d": "M 215 165 L 212 372 A 88 22 0 0 0 286 350 L 300 140 A 100 25 0 0 1 215 165 Z",
   "hatch": {"along": ["M 300 142 A 100 25 0 0 1 200 167", "M 286 350 A 88 22 0 0 1 200 372"], "gap": 8, "fade": [0, 30]}},
  {"id": "mug-contour", "object": "mug", "d": "M 100 140 L 114 350 A 88 22 0 0 0 286 350 L 300 140", "w": 4},
  {"id": "mug-rim", "object": "mug", "d": "M 100 140 A 100 25 0 1 1 300 140 A 100 25 0 1 1 100 140 Z", "fill": "paper", "w": 2.5}
]}
```

- `parts` is in paint order, back to front. `d` is SVG path data, one or several subpaths, in scene px, with `A` and `C` for curves, from a script too, so that a later edit can read them; plan on a canvas about 1000 px wide. A ground, wall or cliff may run off the edge of the frame; everything else closes.
- `id` is semantic, `<object>-<piece>`. `object` groups the parts of one thing, so it moves whole.
- `fill`: covers the whole of each outline, holes included. `"paper"` hides what is behind, so every solid thing starts with a paper silhouette; the accent colour goes here too, flat, under the hatching.
- `w`: contour width in px. One width per part, so a contour that is heavier on one side is two parts. The pen lifts at each corner sharper than 30°; `"lift": false` draws each subpath as one stroke instead, for leaves, zigzags and scribbles. Leave it out for a part with no contour.
- `hatch`: strokes clipped to `d`. An inner subpath is a hole.
  - `angle`: straight strokes, in degrees; 0 is horizontal, 45 rises to the right.
  - `along`: two guide paths, drawn in the same direction. Every stroke runs the way the guides do: the first follows one, the last the other, and those between blend. Use it on every curved surface, with guides that follow its cross-section.
  - `gap` (default 7) sets the tone, `w` (default 1.2) the stroke. `cross: true` or an angle adds a second layer.
  - `fade: [start, end]`: how many px, at random, each stroke may fall short at that end. Start and end are the strokes', as `angle` (left to right) or the guides run them. Fade the end towards the light, or the far end of a cast shadow, by less than the narrowest width of the area.
- `color`: the part's ink, when it isn't the default; a top-level `"ink"` sets it for the whole plan.
- `{"id": …, "remove": true}` deletes a part. One left out of the plan stays in the drawing, and `ink` names it.
- Budget: 1000 strokes, and 1500 at most, where the editors start to drag. Each hatch stroke counts, and each stretch of a contour between corners: a window is 4 or more, a leaf 2 unless it has `"lift": false`. Over budget, `ink` names the heaviest parts: leave texture out before widening a gap that sets a tone.

A background other than white goes into `appState.viewBackgroundColor` before the first `ink`: write the scene's minimal form with no elements. A repeated motif (roof tiles, leaves, waves) is one part with many subpaths.

**Labels** are free text elements, added to the scene after the parts, then fitted: size 20, ink, on bare paper, beside what each names and 20 px or more from any stroke of the drawing. Keep that paper free when you block the drawing. Where there is no such place beside it, set the label further out with a leader: an unbound 2-point arrow on the `link` role in `rules/style.md`, `strokeWidth: 2`, from 6 px off the text to the edge of the piece. Labels and leaders aren't in the plan: `ink` leaves them alone, and you fix them in the scene by id.

## Drawing it

1. **Reference**, when the brief has one: open it, and write down the frame fractions of the main silhouettes' corners, the horizon and the vanishing directions. Take coordinates from those numbers. Keep the 5–7 features that make it recognisable and leave the rest as white paper.
2. **Block** the big silhouettes first, as basic solids (box, cylinder, cone, sphere) in one shared perspective, each with a paper fill. Every solid stands on something or meets something. For boxes and cylinders, get the shared perspective by construction: one oblique depth vector for every receding edge, or a script that projects 3D points, which gives the ellipses and cast shadows too. Overlap few planes: where three or more edges would run side by side, drop one.
3. **Light.** Fix one direction, then give each plane one of four tones and keep to it across the drawing:

   | Tone | Hatch |
   | --- | --- |
   | Light | none: bare paper |
   | Half | one layer, `gap` 8–10 |
   | Shade | one layer, `gap` 5–6 |
   | Dark | `cross`, `gap` 5–6: openings, undersides, where two things meet |

   About half the drawing stays bare paper. In an opening under about 25 px across, one layer at `gap` 3–4 is dark enough; a band under about 10 px across takes strokes along its length, or a heavier contour alone. Neighbouring planes differ in tone or in hatch direction. Each thing casts a shadow away from the light, on the surface it stands on, starting at its base, as parts of an object of its own (`mug-shadow`). A shadow that falls across two levels (a table and the floor) is one part per surface. Shadows that meet on one surface are one part, clipped to that surface and painted before its contour; a thin strip of shadow (an arm's, a leg's) is a part of its own, with strokes along its length, that ends where the wide one starts.
4. **Weight.** Outer silhouette 3.5–4.5, widest on the shaded side and the base, as a part of its own; inner edges 2–2.5; detail and texture 1–1.5; hatching 1–1.3. What is far away takes the lighter end.
5. **Texture** is a hint: a few tiles, bricks or leaves near an edge or in the shade, fading into blank paper.

   **Foliage** reads by its broken edge, not by a contour: a paper silhouette with no `w`; round it, short separate strokes at `w` 1.2–1.8 with `"lift": false`, each a small pointed leaf or a two- or three-tooth zigzag, their size varying threefold and their direction following the growth, with gaps on the lit side and crowding on the shaded one; inside, a few clusters of the same strokes, and one hatched mass low on the shaded side. Trunks, stems and pots show in the gaps.

## Checklist

Judge `look.png`, rendered with `--scale 2` since small defects hide at 1×, against this, and next to the reference when there is one:

1. The subject reads at a glance, with no caption, also at a third of its size.
2. Every shape closes, joins and hides what is behind it: no line shows through a solid thing, no part floats.
3. Perspective and proportions agree across objects; compare them with the noted fractions when there is a reference.
4. One light: every shaded plane and cast shadow agrees with it.
5. Hatching stays inside its plane, follows its curve, and the tones stay apart instead of merging into grey or black.
6. Contour, inner edge and hatching are three clearly different weights.
7. The composition is balanced, with one focus and no stray marks.
8. Every label reads, touches no stroke, and leaves no doubt about what it names.

Return the parts touched, added and removed, by object, in place of element ids, and the things you added that the brief didn't name. The **Notation** line doesn't apply.

## Editing

`node ${CLAUDE_SKILL_DIR}/scripts/scene.mjs plan scene.excalidraw plan.json` writes the plan the drawing was made from, up to date with anything moved since. In the **Edit loop**, patch that plan, by hand or with a script, and run `ink`: the parts you leave as they were keep their exact strokes, hand retouches included. Run `check` on the whole scene, and set aside what the baseline already had.

- **Darker or lighter**: change `gap`, or add or drop `cross`, on the shades named.
- **Move the light**: a side alone ("to the right") means that side at the old light's height. Find the old light from the cast shadows, then redo every shade, cast shadow and heavy contour. A plane that turns to the light loses its shade part, one that turns away gains one, and heavy and light contours swap sides. Silhouettes and inner edges stay; so does texture, unless it was doing the shading.
- **Move an object**: `move` with one of its elements (`mug-body:0`), then redo the shadow it casts.
- `ink` warns about each redrawn part that had been retouched by hand: return the warning.
- **No plan** (`plan` refuses: a hand-made drawing): patch its elements by id, and draw anything new with `ink`.
