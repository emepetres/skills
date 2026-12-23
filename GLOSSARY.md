# Skills

A personal collection of agent skills, distributed as a Claude Code plugin marketplace and via the `skills` npm installer.

## Language

**Derived skill**:
A skill adapted from another repository's work.
_Avoid_: forked skill, vendored skill

**Host**:
An agent runtime a skill is published to, such as Claude Code or ChatGPT/Codex.
_Avoid_: platform, client, agent

**Steering file**:
A file whose content is instructions for the agent, such as `AGENTS.md`, `CLAUDE.md`, and the instruction files they import or point to. Records and references the agent consults, such as ADRs, the glossary, or the README, are not steering files.
_Avoid_: memory file, instructions file, context file

**Contract**:
The structure of a file or block that one skill writes and other skills read: its headings, fields, file names and order. Its **skeleton** belongs to the skill that defines it; the content a repo fills in belongs to the repo.
_Avoid_: template, format, generated content

**Profile**:
The configuration directory a Claude Code session runs under: `CLAUDE_CONFIG_DIR` when set, otherwise `~/.claude`.
_Avoid_: config dir, user profile

**Editable image**:
A PNG or SVG file that renders as an ordinary image and also carries the Excalidraw scene it was exported from, so it can be reopened and edited.
_Avoid_: embedded image, smart image

**Diagram style**:
The colours, font, stroke and shape a drawing uses for each diagram role. A diagram skill ships a default one; a project may define its own.
_Avoid_: theme, palette, template

**Diagram role**:
A kind of concept that a diagram style gives its own look, such as a datastore, an actor or a note.
_Avoid_: role, element type, node type

**Chart**:
A drawing whose geometry encodes numeric values, such as the length of a bar, the angle of a pie slice or the position of a point. A diagram shows concepts and their relations instead.
_Avoid_: graph, plot, data diagram

**Illustration**:
A drawing that depicts an object, a simple scene or a visual metaphor in line and hatching. Neither its geometry nor its connections encode information, unlike a chart's or a diagram's.
_Avoid_: sketch, picture, artwork

**Drawing type**:
What kind of drawing a request calls for: one of the diagram kinds (a flowchart, a sequence diagram, a class diagram…), a chart or an illustration.
_Avoid_: diagram type

**Excalidraw scene**:
The Excalidraw data a drawing is made of: its elements, its settings and any embedded files. An editable image carries one.
_Avoid_: scene, drawing JSON, diagram source

**Maintaining file**:
A steering file, kept outside the skill it covers, that tells whoever changes that skill what else must change along with it.
_Avoid_: maintenance notes, upkeep file, changelog
