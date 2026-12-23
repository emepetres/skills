# Project style

Run by the main session, before writing the brief, when a pointer names a project style file; **Style file contract** alone serves a request to write one.

## Resolving it

1. **Resolve** the file onto the **Default style** in `rules/style.md`, key by key:
   - A key the file leaves out keeps its default value, and so does every role it never names. A blank table cell counts as left out.
   - `branches` is replaced as a whole list.
   - Roles under **Removed roles** are gone: a removed shape role's concepts take `node` and a removed arrow role's take `arrow`, unless the notes name another. A removed `zone` is left undrawn. A look the request gives an element (a dashed arrow) wins over the style.
   - A `transparent` background becomes `#ffffff`, and the relay says so.
   - An `icon` given as a `.svg` path is relative to the style file: write it into the brief as an absolute path.
2. **Brief.** Write the resolved style into the brief's **Style**: every global, each role that differs from the default with all its keys, the removed roles, and the notes.

## Style file contract

A style file has these headings, in this order; a project file includes only the ones it changes. The **Default style** in `rules/style.md` follows the same contract. Asked to write a style file for a project, fill in this skeleton with only the keys that differ from the default, save it where the user says, and give them the one-line pointer to add to their steering file.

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
