# UML class diagrams

Recipes for a brief whose **Type** is `class`. Every value below is exact: `check` accepts a misspelt arrowhead or style and draws something else.

## Classes

A class is a composition (see **Composition** in `rules/layout.md`) of up to three stacked rectangles on the `node` role, each with `roundness: null`, sharing `groupIds: ["<c>-g"]` with every text in them:

- **Name** compartment `<c>`, with the class name as its bound label `<c>-label`, centred. A stereotype (`«interface»`, `«abstract»`, `«enumeration»`) is the label's first line.
- **Attributes** compartment `<c>-attrs`, directly below, and **operations** compartment `<c>-ops` below that, each holding one free text (`<c>-attrs-text`, `<c>-ops-text`) with one member per line (`- name: String`, `+ total(): Money`). Free text means no `containerId`: `textAlign: "left"`, `verticalAlign: "top"`, its `x` 12 px in from the compartment's left edge and its `y` 10 px below its top. Bound text can't sit left-aligned there without a `tight_text` warning.
- Leave out an empty attributes or operations compartment.
- **Sizes**: the name compartment is 60 px high for one line and 80 for two. Each other compartment is 25 px per member plus 20, rounded up to the 20 px grid. All three share one width: the longest line, planned as **Labels** in `rules/scene.md` says, plus 24, rounded up to 20 px steps, and 180 at least.

Every class holds the same compartments in the same order, so `move` on any member carries the whole class.

## Layout

Top down: parents and interfaces in the row above the classes that extend or realise them, the parent centred over its children. Associations and the whole-part links run sideways within a row where the model allows. Rows sit 120 px or more apart, columns 120 px or more, and wider where a multiplicity label sits on the arrow between them, so the label gets the room **Arrow labels** in `rules/scene.md` asks for.

## Relationships

Each is one `arrow` bound at both ends, as **Arrows** in `rules/scene.md` says, to the compartment whose edge it touches: the bottom of a parent's last compartment, the top of a child's name compartment, a side of whichever compartment faces the other class.

| Relationship | From → to | Diagram role | `strokeStyle` | `startArrowhead` | `endArrowhead` |
| --- | --- | --- | --- | --- | --- |
| Inheritance | child → parent | `arrow` | `"solid"` | `null` | `"triangle_outline"` |
| Realisation | class → interface | `arrow-secondary` | `"dashed"` | `null` | `"triangle_outline"` |
| Composition | whole → part | `arrow` | `"solid"` | `"diamond"` | `null` |
| Aggregation | whole → part | `arrow` | `"solid"` | `"diamond_outline"` | `null` |
| Association | either way | `arrow` | `"solid"` | `null` | `null` |
| Directed association | source → target | `arrow` | `"solid"` | `null` | `"arrow"` |
| Dependency | user → used | `arrow-secondary` | `"dashed"` | `null` | `"arrow"` |

Association is an `arrow` with no heads, not a `link`: dotted means dependency in UML.

**Multiplicities and role names** go in the arrow's midpoint label, written as **Arrow labels** in `rules/scene.md`, in page order whichever way the arrow runs: the left (or upper) class's multiplicity, ` — `, the right (or lower) class's, then the role name when the request gives one (`1 — 0..* items`). When the request gives one end's multiplicity only, name that end's class with it: `0..* Book`. One label keeps them with the arrow through `move` and `check`.

## Lite notation

An abstract class takes the `«abstract»` stereotype (text has no italics), and a static member a `{static}` suffix (no underline). Name both in the **Notation** line.

## Editing

Move a class by naming any of its ids: `move` carries the group and re-anchors the arrows bound to its compartments. Adding a member grows its compartment's height (and all three widths together, when its line is the longest). Shift the compartments below it, and their texts, by patching their `y`: `move` would carry the whole class. Then patch the end point of each arrow bound to a shifted compartment, and `move` whatever now sits too close below the class.
