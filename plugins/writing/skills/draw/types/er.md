# ER diagrams

Recipes for a brief whose **Type** is `er`: crow's-foot notation, unless the brief asks for Chen. Every value below is exact: `check` accepts a misspelt arrowhead or style and draws something else.

## Entities

An entity is a composition (see **Composition** in `rules/layout.md`) of two stacked rectangles on the `node` role, each with `roundness: null`, sharing `groupIds: ["<e>-g"]` with every text in them:

- **Header** `<e>`, 60 px high, with the entity name as its bound label `<e>-label`, centred.
- **Attributes** `<e>-attrs`, directly below, holding one free text `<e>-attrs-text` with one attribute per line, keys first: `PK id`, `FK customer_id`, then the rest (`email`, or `email: text` when the request gives types). Free text means no `containerId`: `textAlign: "left"`, `verticalAlign: "top"`, its `x` 12 px in from the left edge and its `y` 10 px below the top. Its height is 25 px per attribute plus 20, rounded up to the 20 px grid.
- Both share one width: the longest line, planned as **Labels** in `rules/scene.md` says, plus 24, rounded up to 20 px steps, and 180 at least.

## Layout

The general grid from `rules/layout.md`, with relationships horizontal where the model allows: an entity's relationships leave from its sides, a parent entity on the left of its children. Neighbouring entities sit the verb's planned width plus 120 px apart, and 200 px at least, so the verb fits between the two crow's feet. When a relationship would leave its row empty past it, stack that entity under its partner instead, the relationship running vertically.

## Relationships

Each is one `arrow` on the `arrow` role (`strokeStyle: "solid"`; `"dashed"` for a non-identifying one, only when the request distinguishes them), bound at both ends, as **Arrows** in `rules/scene.md` says, to a side of the header or the attributes box, whichever faces the other entity. The verb (`places`, `contains`) is the midpoint label, written as **Arrow labels** in `rules/scene.md`.

Each end's head says how many of the entity at that end take part: `startArrowhead` for the arrow's start entity, `endArrowhead` for its end entity.

| Cardinality | Value |
| --- | --- |
| exactly one | `"cardinality_exactly_one"` |
| zero or one | `"cardinality_zero_or_one"` |
| one or many | `"cardinality_one_or_many"` |
| zero or many | `"cardinality_zero_or_many"` |
| one (unspecified optionality) | `"cardinality_one"` |
| many (unspecified optionality) | `"cardinality_many"` |

A customer places zero or many orders, and each order has exactly one customer: `customer-to-order` with `startArrowhead: "cardinality_exactly_one"` and `endArrowhead: "cardinality_zero_or_many"`.

The VS Code extension draws every `cardinality_*` head as a plain arrowhead but keeps the values, so the image and excalidraw.com still show the crow's feet.

## Chen, on request

Entity: a rectangle on the `node` role. Relationship: a `decision` diamond holding the verb. Attribute: an `ellipse` with the `node` fill, joined to its entity by an `arrow` with no heads (`startArrowhead: null`, `endArrowhead: null`). Cardinalities `1` / `N` are the bound labels of the arrows from the relationship to its entities, which carry no heads either. A key attribute's underline can't be drawn: write it `PK <name>` and name that in the **Notation** line.
