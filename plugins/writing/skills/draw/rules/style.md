# Diagram style

A **diagram style** gives each **diagram role** its own look. Give each concept the diagram role that fits it; a concept no diagram role fits takes the nearest one, else `node`. Every colour in the drawing comes from the style in force: the **Default style** with the brief's overrides applied, or on a change, the drawing's own.

## Default style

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
| `zone` | rectangle, `roundness: null`, behind its children, title as free text at its top left (see **Zones** in `rules/scene.md`) | `transparent`; `#f8f9fa` when nested | `#868e96`, `strokeStyle: "dashed"` | `none` |
| `note` | rectangle, `roundness: null` | `#ffec99` | ink | `none` |
| `arrow` | arrow, `endArrowhead: "arrow"` | — | ink, `strokeStyle: "solid"` | — |
| `arrow-secondary` | arrow, `endArrowhead: "arrow"` | — | ink, `strokeStyle: "dashed"` | — |
| `link` | arrow, no arrowheads; only for note anchors, mind-map branches and the leaders of charts and illustrations | — | `#868e96`, `strokeStyle: "dotted"` | — |
| `text` | text, `fontSize: 20`; the diagram's title takes 28 | — | ink | — |

**Icons**: an icon is a Lucide name (lucide.dev), a `.svg` path, a `https://cdn.jsdelivr.net/...` URL pinned with `@x.y.z` or `@<commit>`, or `none`. Only `currentColor` in an icon takes the ink; every other colour stays as drawn.

- **Logo sources** to point users at: Iconify's browser (icon-sets.iconify.design: `logos`, `devicon`, `simple-icons`, `gcp`), the AWS and Azure architecture-icon ZIPs, and `cncf/artwork`.
- **Trademarks**: a brand logo is the project's responsibility; it goes in unaltered, and the node's label still names the product.

**Highlight**, only when the brief asks to highlight something: the element keeps its role's shape and takes fill `#ffc9c9`, stroke `#e03131`, `strokeWidth: 4`. The extra width keeps the emphasis visible without colour.

**Branches**, cycled in this order wherever branches need telling apart: `#a5d8ff`, `#ffec99`, `#b2f2bb`, `#fcc2d7`, `#ffd8a8`, `#e9ecef`.

**Legend**: on request. A `legend: always` style draws one on every diagram. The legend is a `note` box in a free corner, outside every zone, holding one small swatch per role the diagram uses (filled and stroked like the role, arrows as a short line) with free text naming what that role stands for in this diagram.
