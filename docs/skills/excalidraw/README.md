# excalidraw

Draws and edits schematic diagrams as **editable images**: a `*.excalidraw.png` or `*.excalidraw.svg` that renders as an ordinary image in GitHub, VS Code's Markdown preview and HTML, and carries its Excalidraw scene, so excalidraw.com and the VS Code Excalidraw extension reopen it editable. One file is the whole diagram: there is no `.excalidraw` source to keep in sync with an export.

It covers flowcharts, dependency and architecture diagrams, sequence, class, ER, swimlane (BPMN-lite), mind map, DFD and C4 diagrams, and edits any Excalidraw drawing, whoever made it.

Part of the `diagrams` plugin.

## Requirements

- **Node.js 22.2 or newer**, from [nodejs.org](https://nodejs.org).
- **An installed browser**: Chrome, Edge, Chromium or Firefox. The skill renders through the official [`@excalidraw/cli`](https://www.npmjs.com/package/@excalidraw/cli), fetched by `npx` on first use, which drives a browser already on the machine and never downloads one.
- **`EXCALIDRAW_BROWSER_PATH`**, only when the CLI can't find your browser: set it to the browser's executable.

After the first run, drawing works offline; only icon fetches need the network. Nothing about a drawing is uploaded anywhere. When something is missing, the skill stops and names it, rather than writing a worse result.

## Usage

```shell
/plugin install diagrams@emepetres-skills
```

Invoke it with what to draw and where to put it:

```text
/diagrams:excalidraw a flowchart of our release process into docs/release
```

- **Create**: describe the nodes, arrows and labels in your own words. The skill picks the diagram type from the request.
- **Edit**: name an existing editable image (or a plain `.excalidraw` file) and the change. The skill patches the drawing by element id, so everything you didn't mention stays where it was, including your own retouches. Each retouch is a fresh request: the image carries all the state.
- **Format**: PNG by default, at 2× scale on an opaque background. A name ending in `.excalidraw.svg` gives SVG. An edit keeps the file's name and format.
- Ask for a **highlight**, a **legend**, an icon on a node (any [Lucide](https://lucide.dev) name, an `.svg` path, a pinned `cdn.jsdelivr.net` URL, or `none`), or a cylinder, person, parallelogram, hexagon or document shape when you need one.
- Above about 30 nodes, the skill offers to split the diagram into an overview plus detail diagrams. You choose.

The drawing work runs in a subagent, so it stays out of your conversation. It writes the Excalidraw scene, lints it with `@excalidraw/cli check`, renders it and looks at the render, for up to 3 rounds, then hands over the image with any issues it couldn't fix, named by element id.

## Project style

By default, every diagram role (process, decision, datastore, actor, external system, zone, note…) gets its own colour and shape, in Excalidraw's hand-drawn look. A project can override that in a Markdown style file, key by key, and point at it from its steering file (`AGENTS.md`, `CLAUDE.md`):

```markdown
Diagrams follow the project diagram style in `docs/diagram-style.md`.
```

A minimal `docs/diagram-style.md`, with only the keys that differ from the default:

```markdown
# Diagram style: ledgerline

## Globals
- fontFamily: 2
- roughness: 0

## Roles
| Diagram role | Shape | Fill | Stroke | Icon |
| --- | --- | --- | --- | --- |
| `node` | | `#96f2d7` | | |
| `datastore` | | | | icons/postgresql.svg |

## Removed roles
- `actor`

## Notes
Kafka topics are `datastore` boxes whose label starts with "topic:". Our own services are `node`; anything run by another team is `external`.
```

The skill never searches for a style file; with no pointer it uses the default. A transparent background comes back white, so the diagram stays visible in dark mode. Ask the skill to "write a style file for this project" and it fills in the skeleton for you.

## Examples

Each image below was drawn by the skill from the prompt under it, with no hand touch-ups. Open any of them in excalidraw.com or the VS Code Excalidraw extension to edit it.

### Flowchart

![Flowchart](examples/flowchart.excalidraw.png)

```text
/diagrams:excalidraw a flowchart of our support ticket triage into docs/skills/excalidraw/examples/flowchart. Start "Ticket received" → "Classify ticket" → decision "Is it a bug?". Yes → "Reproduce" → decision "Reproduced?". Yes → "Fix and release" → end "Resolved". No → "Ask reporter for details", which loops back to "Reproduce". "Is it a bug?" no → "Answer from docs" → end "Answered". Label the decisions' outgoing arrows "yes" and "no".
```

### Dependency diagram

![Dependency diagram](examples/dependencies.excalidraw.png)

```text
/diagrams:excalidraw a dependency diagram of our monorepo into docs/skills/excalidraw/examples/dependencies. Zone "Apps": web, admin. Zone "Libraries": ui, api-client, design-tokens, schemas. Zone "Services": api, auth. web and admin depend on ui and api-client; ui depends on design-tokens; api-client depends on schemas; api depends on schemas and auth; api and auth both read the Postgres database (a datastore, outside the zones).
```

### Sequence diagram

![Sequence diagram](examples/sequence.excalidraw.png)

```text
/diagrams:excalidraw a sequence diagram of a card payment into docs/skills/excalidraw/examples/sequence. Shopper clicks "Pay" on the Checkout page (sync); Checkout page calls Payments API "create payment" (sync); Payments API calls Stripe "confirm card" (sync); opt [3-D Secure required]: Stripe asks Shopper "challenge" and Shopper replies "code"; Stripe replies "succeeded" to Payments API; Payments API publishes "PaymentSucceeded" to the Event bus asynchronously; Payments API replies "receipt" to Checkout page; Checkout page shows "thank you" to Shopper.
```

### Class diagram

![Class diagram](examples/class.excalidraw.png)

```text
/diagrams:excalidraw a UML class diagram of our library model into docs/skills/excalidraw/examples/class. Abstract class LoanItem (id: UUID; dueDate(): Date) with subclasses Book (isbn: String) and Dvd (minutes: int). Member (name: String; borrow(item: LoanItem): Loan) is associated with Loan, 1 to 0..* loans. Loan (start: Date, end: Date) navigates to its LoanItem, 0..* to 1. Library is composed of 1..* Shelf, and Shelf aggregates 0..* LoanItem. Interface Notifier with send(member: Member); EmailNotifier implements Notifier; Library depends on Notifier.
```

### ER diagram

![ER diagram](examples/er.excalidraw.png)

```text
/diagrams:excalidraw an ER diagram of our blog schema into docs/skills/excalidraw/examples/er. author (PK id, name, email) writes zero or many posts; each post (PK id, FK author_id, title, published_at) has exactly one author. A post has zero or many comments (PK id, FK post_id, body); each comment belongs to exactly one post. Posts and tags (PK id, name) are many-to-many through post_tag (PK FK post_id, PK FK tag_id): a post has zero or many post_tag rows, a tag has zero or many, and each post_tag row has exactly one post and exactly one tag.
```

### Swimlane (BPMN-lite)

![Swimlane (BPMN-lite)](examples/swimlane.excalidraw.png)

```text
/diagrams:excalidraw a swimlane diagram of employee onboarding into docs/skills/excalidraw/examples/swimlane, with lanes HR, IT and Manager. HR receives the signed contract and creates the employee record. Then, in parallel, IT sets up the laptop and accounts while the Manager prepares the first-week plan. When IT is done it checks whether the laptop is ready; if not, IT lends a spare laptop. When both sides are done, the Manager welcomes the new hire on day one, and onboarding ends.
```

### Mind map

![Mind map](examples/mindmap.excalidraw.png)

```text
/diagrams:excalidraw a mind map for planning our team offsite into docs/skills/excalidraw/examples/mindmap. Centre: "Team offsite". Venue: city hotel, countryside house. Agenda: retro, roadmap, workshop (with "design sprint" and "hackathon" under it). Social: dinner, hike. Logistics: travel, budget, dietary needs.
```

### Data flow diagram

![Data flow diagram](examples/dfd.excalidraw.png)

```text
/diagrams:excalidraw a level-1 data flow diagram of our ride booking into docs/skills/excalidraw/examples/dfd. Rider sends a ride request to "Match driver", which reads available drivers from the Drivers store and sends a ride offer to the Driver. Driver sends an acceptance to "Start trip", which writes the trip to the Trips store. "Charge rider" reads finished trips from the Trips store, sends the charge to the Payment provider, and sends a receipt to the Rider.
```

### C4 container diagram

![C4 container diagram](examples/c4.excalidraw.png)

```text
/diagrams:excalidraw a C4 container diagram of our newsletter platform into docs/skills/excalidraw/examples/c4. People: Subscriber and Editor. Inside the Newsletter platform: Web app (Next.js), Admin SPA (Vue), API (Node.js), Mailer worker (Go) and the Content database (PostgreSQL). Outside: Email provider (Amazon SES). The Subscriber signs up through the Web app; the Editor writes issues in the Admin SPA; both front ends call the API over HTTPS/JSON. The API reads and writes the Content database over SQL and queues send jobs for the Mailer worker, which sends emails through the Email provider over SMTP. The Email provider delivers the emails to the Subscriber.
```

### Editing a hand-made drawing

Before: a sketch drawn by hand in excalidraw.com, with free-text labels, random ids and old-style arrow bindings.

![Hand-made sketch of a URL shortener, before the edit](examples/edit-before.excalidraw.png)

After: the skill added the worker and its two arrows in the sketch's own style. The other 14 elements are unchanged.

![The same sketch after the edit](examples/edit.excalidraw.png)

```text
/diagrams:excalidraw in docs/skills/excalidraw/examples/edit.excalidraw.png, add an "analytics worker" that receives "click events" from the shortener API and writes daily counts to postgres.
```

## What it adds over asking Claude directly

- One file that renders as an image and reopens editable.
- Raw Excalidraw JSON with readable ids, and edits that patch by id instead of laying the drawing out again.
- `check` plus a visual review loop of up to 3 rounds.
- Exact text measurement, so the VS Code extension doesn't clip labels.
- Layout guidance, plus per-type guidance for sequence, class, ER, swimlane, mind map, DFD and C4.
- A default style with a meaning per diagram role, which a project can override.
- Edits any Excalidraw drawing, whoever made it.
- Stops instead of degrading when Node or a browser is missing.

## Limitations

- **Optimisers delete the scene.** SVGO, image CDNs and PNG optimisers that strip text chunks remove the embedded scene: the image still shows, but no longer reopens editable. Keep editable images out of such pipelines.
- **SVG on Azure DevOps is unproven.** PNG renders there; prefer it.
- **Crow's feet show as plain arrowheads in the VS Code extension**, which predates them. The cardinalities are kept, and excalidraw.com and the rendered image draw them correctly.
- **What it refuses to edit**:
  - an image with no embedded scene (export it again from Excalidraw with "Embed scene" on), or one whose `image` elements lack their file data;
  - within an edit, moving a locked element you didn't name, moving an element out of its frame, or moving one end of a bound elbow arrow. It carries out the rest of the edit and says what it left alone.
- **It warns** about sticky notes, which the VS Code extension drops, and about elements newer than its renderer.
- **Notation is "lite".** What Excalidraw can't draw (BPMN task icons, italics, dash-dot lines) is simplified and the skill says so. For executable BPMN or a model a tool will read, use a dedicated tool.

## Maintaining

Changing the skill? Read [`MAINTAINING.md`](MAINTAINING.md) first.
