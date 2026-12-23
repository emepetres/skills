#!/usr/bin/env node
// scene.mjs: moves the Excalidraw scene in and out of an editable image, and patches it. Node built-ins only.
//
//   embed <png> <scene>              Writes <scene> into <png>, in place, as Excalidraw's own tEXt chunk,
//                                    replacing any Excalidraw scene the PNG already carries.
//   extract <image|.excalidraw> <scene>
//                                    Writes the scene a *.excalidraw.png, *.excalidraw.svg or plain .excalidraw
//                                    carries to <scene>, losslessly, one element per line with `files` last.
//                                    Refuses an image with no scene and an image element with no file data;
//                                    warns on sticky notes and on features newer than the CLI renderer.
//   move <scene> <ids> <dx> <dy>     Translates the comma-separated elements, in place, with what they carry:
//                                    their whole group, a frame's children, bound text, icons and free text lying on them.
//                                    Re-anchors only the first and last point of each arrow bound to them.
//                                    Refuses the whole call on frame exits, bound elbow arrows, and locked
//                                    elements that weren't named.
//   fit <scene> <ids...>             Sizes each given text to what the editor measures, so the VS Code
//                                    extension doesn't clip it. Bound text wraps to its container and
//                                    re-centres in it; other text keeps its anchor. Never resizes a box:
//                                    a word wider than its box is reported on stdout.
//   icon <scene> <node> <source>     Puts an icon in the top-left corner of a rectangle node, in place. <source> is
//                                    a Lucide name, an .svg path, a pinned https://cdn.jsdelivr.net URL, or none.
//   ink <scene> <plan>               Draws an illustration's plan, {ink?, parts: [...]} in paint order (a part: see ink.mjs),
//                                    creating <scene> if needed. A part already drawn as the plan has it is left alone;
//                                    a changed one is redrawn, a new one goes in after the part before it, and
//                                    {id, remove: true} deletes one, if it is there. Parts the plan leaves out stay, and are named.
//   plan <scene> <plan>              Writes the plan <scene> was drawn from, to edit and hand back to ink.
//
// Font tables: measured from @excalidraw/cli@1.4.0 by gen-font-metrics.mjs, at the end of this file.
//
// Ported in part from Excalidraw (https://github.com/excalidraw/excalidraw, MIT, see ../LICENSE-excalidraw):
// the bound-text box in fit (TEXT_BOX) follows packages/element/src/textElement.ts.
//
// embed: the chunk takes upstream's format (encodePngMetadata, packages/excalidraw/data/image.ts), written here
// in front of any other tEXt rather than before IEND, since decoders read only the first tEXt:
// keyword application/vnd.excalidraw+json, text = JSON of
// {version: "1", encoding: "bstring", compressed: true, encoded: <deflated UTF-8 as a Latin-1 byte string>}.
// tEXt is Latin-1, so the encoded form is the one that keeps non-ASCII labels intact.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import * as zlib from "node:zlib"; // a namespace import, so Node without zlib.crc32 still reaches the version check
import { partElements, PlanError } from "./ink.mjs";

const USAGE = [
  "usage: scene.mjs embed <png> <scene>",
  "       scene.mjs extract <image|.excalidraw> <scene>",
  "       scene.mjs move <scene> <ids> <dx> <dy>",
  "       scene.mjs fit <scene> <ids...>",
  "       scene.mjs icon <scene> <node> <lucide-name|svg-path|jsdelivr-url|none>",
  "       scene.mjs ink <scene> <plan>",
  "       scene.mjs plan <scene> <plan>",
].join("\n");
const KEY = "application/vnd.excalidraw+json";
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

class Refusal extends Error {}

function embed(pngPath, scenePath) {
  const scene = readFileSync(scenePath, "utf8");
  try {
    JSON.parse(scene);
  } catch (error) {
    throw new Refusal(`${scenePath} is not valid JSON: ${error.message}`);
  }
  const png = readFileSync(pngPath);
  const chunks = pngChunks(png, pngPath);

  const encoded = {
    version: "1",
    encoding: "bstring",
    compressed: true,
    encoded: zlib.deflateSync(Buffer.from(scene, "utf8")).toString("latin1"),
  };
  const sceneChunk = makeChunk("tEXt", Buffer.from(`${KEY}\0${JSON.stringify(encoded)}`, "latin1"));

  // Editors read the first tEXt chunk only, so the scene goes in front of every other tEXt, else before IEND.
  const at = chunks.findIndex((chunk) => chunk.type === "tEXt" || chunk.type === "IEND");
  const parts = [PNG_SIGNATURE];
  chunks.forEach((chunk, i) => {
    if (i === at) parts.push(sceneChunk);
    if (!isSceneChunk(chunk)) parts.push(chunk.bytes);
  });
  writeFileSync(pngPath, Buffer.concat(parts));
}

function pngChunks(png, path) {
  if (png.length < 8 || !png.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Refusal(`${path} is not a PNG`);
  const chunks = [];
  for (let i = 8; i < png.length; ) {
    const end = i + 12 <= png.length ? i + 12 + png.readUInt32BE(i) : Infinity;
    if (end > png.length) throw new Refusal(`${path} is a truncated PNG`);
    chunks.push({ type: png.toString("latin1", i + 4, i + 8), data: png.subarray(i + 8, end - 4), bytes: png.subarray(i, end) });
    i = end;
  }
  if (chunks.at(-1)?.type !== "IEND") throw new Refusal(`${path} is a PNG with no IEND chunk at its end`);
  return chunks;
}

function makeChunk(type, data) {
  const typeBytes = Buffer.from(type, "latin1");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([typeBytes, data])));
  return Buffer.concat([length, typeBytes, data, crc]);
}

// extract: the scene is detected by content, not by extension, as upstream's decoders do (data/image.ts, data/encode.ts):
// - PNG: the tEXt chunk keyed application/vnd.excalidraw+json, holding raw scene JSON or the encoded wrapper;
//   upstream reads only the first tEXt, so a scene behind another tEXt is read here but warned about;
// - SVG: the payload comment, version 1 (or none) base64 of UTF-8, version 2 base64 of a byte string, either one
//   holding raw scene JSON or the encoded wrapper;
// - anything else: plain scene JSON.
function extract(sourcePath, scenePath) {
  const bytes = readFileSync(sourcePath);
  let text;
  if (bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    const texts = pngChunks(bytes, sourcePath).filter((c) => c.type === "tEXt");
    const chunk = texts.find(isSceneChunk);
    if (!chunk) throw new Refusal(noScene(sourcePath));
    if (chunk !== texts[0]) {
      const keyword = texts[0].data.toString("latin1").split("\0")[0];
      warn(`${sourcePath}'s first tEXt chunk is "${keyword}", and editors read only that one, so they can't open its scene: writing it back with embed fixes it`);
    }
    text = unwrap(chunk.data.toString("latin1").slice(KEY.length + 1), sourcePath);
  } else {
    const source = bytes.toString("utf8");
    const payload = source.match(/<!-- payload-start -->\s*([A-Za-z0-9+/=\s]*?)\s*<!-- payload-end -->/);
    if (payload && source.includes(`payload-type:${KEY}`)) {
      const version = Number(source.match(/<!-- payload-version:(\d+) -->/)?.[1] ?? 1);
      text = unwrap(Buffer.from(payload[1], "base64").toString(version === 1 ? "utf8" : "latin1"), sourcePath);
    } else if (/^\s*<|^\s*$/.test(source)) {
      throw new Refusal(noScene(sourcePath));
    } else {
      text = source;
    }
  }
  const scene = parseScene(text, sourcePath);
  const live = scene.elements.filter((element) => !element.isDeleted);
  const missing = live.filter((element) => element.type === "image" && !scene.files?.[element.fileId]?.dataURL);
  if (missing.length) {
    throw new Refusal(`image ${missing.map((e) => e.id).join(", ")} in ${sourcePath} has no file data, so the drawing can't be rendered`);
  }
  for (const element of live) {
    if (element.type === "stickynote") warn(`sticky note ${element.id}: the VS Code extension drops sticky notes when it opens the drawing`);
    else if (!RENDERER_TYPES.has(element.type)) warn(`${element.id} is a ${element.type}, newer than the CLI renderer: it may render wrong`);
    for (const [type, key, what] of NEWER_THAN_RENDERER) {
      if (element.type === type && element[key] != null) warn(`${element.id} uses ${what}, newer than the CLI renderer: it may render wrong`);
    }
  }
  writeFileSync(scenePath, serialize(scene));
}

// What the pinned CLI renderer (@excalidraw/utils 0.1.5, about Excalidraw master of 2026-09-10) knows,
// and the newer features found since. Kept data, possibly drawn wrong.
const RENDERER_TYPES = new Set(["rectangle", "diamond", "ellipse", "arrow", "line", "freedraw", "text", "image", "frame", "magicframe", "embeddable", "iframe", "selection", "stickynote"]);
const NEWER_THAN_RENDERER = [["ellipse", "arc", "an ellipse arc (wedge, 2026-12-08)"]];

const noScene = (path) => `${path} carries no Excalidraw scene, so it can't be edited: export it again from Excalidraw with "Embed scene" on`;

// The embedded text is either the scene itself or {encoding: "bstring", compressed, encoded}.
function unwrap(text, path) {
  let wrapper;
  try {
    wrapper = JSON.parse(text);
  } catch {
    throw new Refusal(`${path} carries an Excalidraw scene in an encoding this script doesn't read`);
  }
  if (wrapper === null || typeof wrapper !== "object" || !("encoded" in wrapper)) return text;
  if (wrapper.encoding !== "bstring" || typeof wrapper.encoded !== "string") {
    throw new Refusal(`${path} carries an Excalidraw scene in an encoding this script doesn't read`);
  }
  const raw = Buffer.from(wrapper.encoded, "latin1");
  return (wrapper.compressed ? zlib.inflateSync(raw) : raw).toString("utf8");
}

function parseScene(text, path) {
  let scene;
  try {
    scene = JSON.parse(text);
  } catch (error) {
    throw new Refusal(`${path} is not valid JSON: ${error.message}`);
  }
  if (!Array.isArray(scene?.elements)) throw new Refusal(`${path} is not an Excalidraw scene: it has no elements array`);
  return scene;
}

// One element per line, so a host edit tool can patch an element by its id; `files` last, since it can be huge.
function serialize(scene) {
  const keys = [...Object.keys(scene).filter((key) => key !== "files"), ...("files" in scene ? ["files"] : [])];
  const lines = keys.map((key) => {
    const value = scene[key];
    if (key === "elements") return `  "elements": [${value.length ? `\n${value.map((e) => `    ${JSON.stringify(e)}`).join(",\n")}\n  ` : ""}]`;
    if (key === "files" && value && typeof value === "object" && Object.keys(value).length) {
      const entries = Object.entries(value).map(([id, file]) => `    ${JSON.stringify(id)}: ${JSON.stringify(file)}`);
      return `  "files": {\n${entries.join(",\n")}\n  }`;
    }
    return `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`;
  });
  return `{\n${lines.join(",\n")}\n}\n`;
}

// move: arrows are found through their bindings' elementId, not through the shape's boundElements,
// which hand-made and legacy drawings often leave incomplete.
function move(scenePath, idList, dxText, dyText) {
  const [dx, dy] = [Number(dxText), Number(dyText)];
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) throw new Refusal(`dx and dy must be numbers, got ${dxText} ${dyText}`);
  const scene = parseScene(readFileSync(scenePath, "utf8"), scenePath);
  const byId = new Map(scene.elements.map((element) => [element.id, element]));
  const ids = new Set(idList.split(",").map((id) => id.trim()).filter(Boolean));
  const unknown = [...ids].filter((id) => !byId.has(id));
  if (unknown.length) throw new Refusal(`no element with id ${unknown.join(", ")} in ${scenePath}`);

  const isBindableArrow = (element) => element.type === "arrow"; // a line takes no binding
  const boundTo = (arrow, end) => arrow[end]?.elementId;
  const carried = carriedWith(scene.elements, ids);
  const movedShapes = new Set([...carried].filter((id) => !isBindableArrow(byId.get(id))));
  const whole = new Set([...carried].filter((id) => isBindableArrow(byId.get(id))));
  for (const element of scene.elements) {
    if (isBindableArrow(element) && movedShapes.has(boundTo(element, "startBinding")) && movedShapes.has(boundTo(element, "endBinding"))) {
      whole.add(element.id);
    }
  }
  const translated = scene.elements.filter((element) =>
    movedShapes.has(element.id) || whole.has(element.id) ||
    (element.type === "text" && (movedShapes.has(element.containerId) || whole.has(element.containerId))));
  const reanchored = scene.elements.filter((element) =>
    isBindableArrow(element) && !whole.has(element.id) && [boundTo(element, "startBinding"), boundTo(element, "endBinding")].some((id) => movedShapes.has(id)));

  // Refusals: the whole call is refused and the scene left as it was, so the rest of the edit can go ahead.
  const refusals = [];
  for (const element of translated) {
    const named = ids.has(element.id) || (element.type === "image" && ids.has(element.id.replace(/-icon$/, "")));
    if (element.locked && !named) refusals.push(`${element.id} is locked: name it to move it anyway`);
  }
  for (const element of translated) {
    const frame = byId.get(element.frameId);
    if (!frame || translated.includes(frame)) continue;
    const { x, y, width, height } = extent(element);
    if (!contains(frame, { x: x + dx, y: y + dy, width, height })) refusals.push(`${element.id} would leave frame ${frame.id}, which clips it`);
  }
  for (const arrow of reanchored) {
    if (arrow.elbowed) refusals.push(`${arrow.id} is a bound elbow arrow: moving one end would bend it diagonally`);
  }
  if (refusals.length) throw new Refusal(`move refused, scene unchanged:\n  ${refusals.join("\n  ")}`);

  const oldBoxes = new Map([...movedShapes].map((id) => [id, box(byId.get(id))]));
  for (const element of translated) {
    element.x += dx;
    element.y += dy;
  }

  for (const arrow of reanchored) {
    const ends = ["startBinding", "endBinding"].filter((end) => movedShapes.has(boundTo(arrow, end)));
    const before = labelAnchor(arrow);
    const points = arrow.points.map(([px, py]) => [arrow.x + px, arrow.y + py]);
    for (const end of ends) {
      const index = end === "startBinding" ? 0 : points.length - 1;
      const shape = byId.get(arrow[end].elementId);
      const fixedPoint = arrow[end].fixedPoint ?? nearestFixedPoint(oldBoxes.get(shape.id), points[index]);
      const gap = orbitGap(arrow);
      arrow[end] = { ...arrow[end], mode: "orbit", fixedPoint, gap };
      delete arrow[end].focus;
      points[index] = orbitPoint(box(shape), fixedPoint, gap);
    }
    const [x0, y0] = points[0];
    arrow.x = x0;
    arrow.y = y0;
    arrow.points = points.map(([px, py]) => [round(px - x0), round(py - y0)]);
    const xs = arrow.points.map((p) => p[0]), ys = arrow.points.map((p) => p[1]);
    arrow.width = round(Math.max(...xs) - Math.min(...xs));
    arrow.height = round(Math.max(...ys) - Math.min(...ys));
    const after = labelAnchor(arrow);
    for (const label of scene.elements) {
      if (label.type === "text" && label.containerId === arrow.id) {
        label.x += after[0] - before[0];
        label.y += after[1] - before[1];
      }
    }
  }
  writeFileSync(scenePath, serialize(scene));
}

// What a move carries along with the named elements: their whole outermost group, a frame's children,
// their <node>-icon, and free text whose innermost enclosing shape moves. Hand-made drawings label shapes with free text
// laid over them or grouped with them far more often than with bound text.
function carriedWith(elements, ids) {
  const carried = new Set(ids);
  for (let size = -1; size !== carried.size; ) {
    size = carried.size;
    const groups = new Set(elements.filter((e) => carried.has(e.id) && e.groupIds?.length).map((e) => e.groupIds.at(-1)));
    for (const element of elements) {
      const icon = element.type === "image" && carried.has(element.id.replace(/-icon$/, ""));
      if (icon || element.groupIds?.some((group) => groups.has(group)) || carried.has(element.frameId)) carried.add(element.id);
    }
  }
  const shapes = elements.filter((e) => CONTAINERS.has(e.type) && !e.isDeleted);
  for (const text of elements) {
    if (text.type !== "text" || text.containerId || carried.has(text.id)) continue;
    const inside = shapes.filter((shape) => contains(shape, text));
    const innermost = inside.sort((a, b) => a.width * a.height - b.width * b.height)[0];
    if (innermost && carried.has(innermost.id)) carried.add(text.id);
  }
  return carried;
}

const CONTAINERS = new Set(["rectangle", "diamond", "ellipse", "stickynote"]);
const contains = (outer, inner) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

// An element's box; for arrows and lines, the box of their points.
function extent(element) {
  if (!Array.isArray(element.points) || !element.points.length) return box(element);
  const xs = element.points.map((p) => element.x + p[0]), ys = element.points.map((p) => element.y + p[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

// icon: the image element <node>-icon plus one `files` entry per distinct SVG.
// A failure leaves the scene untouched; the caller draws the node without its icon.
const ICON = { slot: 20, inset: 8, maxBytes: 100_000 };
const LUCIDE = "1.94.0"; // the lucide-static pin

async function icon(scenePath, nodeId, source) {
  const scene = parseScene(readFileSync(scenePath, "utf8"), scenePath);
  const node = scene.elements.find((element) => element.id === nodeId);
  const noIcon = (reason) => new Refusal(`no icon on ${nodeId}: ${reason}; the scene is unchanged`);
  if (!node) throw noIcon(`no element with id ${nodeId} in ${scenePath}`);
  if (source === "none") {
    removeIcon(scene, nodeId);
    writeFileSync(scenePath, serialize(scene));
    return console.log(`${nodeId} has no icon`);
  }
  if (node.type !== "rectangle") throw noIcon(`it is a ${node.type}, and icons go on rectangles only`);

  const label = scene.elements.find((element) => element.type === "text" && element.containerId === nodeId);
  const svg = normalizeSvg(await iconSource(source, noIcon), label?.strokeColor ?? "#1e1e1e", noIcon);
  const dataURL = `data:image/svg+xml;base64,${Buffer.from(svg.text, "utf8").toString("base64")}`;
  const fileId = createHash("sha1").update(dataURL).digest("hex");
  scene.files = scene.files && typeof scene.files === "object" ? scene.files : {};
  scene.files[fileId] ??= { mimeType: "image/svg+xml", id: fileId, dataURL, created: Date.now() };

  const scale = ICON.slot / Math.max(svg.width, svg.height);
  const [width, height] = [round(svg.width * scale), round(svg.height * scale)];
  const image = {
    id: `${nodeId}-icon`, type: "image",
    x: round(node.x + ICON.inset + (ICON.slot - width) / 2), y: round(node.y + ICON.inset + (ICON.slot - height) / 2), width, height,
    fileId, status: "saved", scale: [1, 1], crop: null, strokeColor: "transparent", backgroundColor: "transparent",
    roughness: 0, groupIds: [...(node.groupIds ?? [])], frameId: node.frameId ?? null, locked: node.locked ?? false,
  };
  removeIcon(scene, nodeId);
  const after = Math.max(scene.elements.indexOf(node), scene.elements.indexOf(label));
  scene.elements.splice(after + 1, 0, image);
  writeFileSync(scenePath, serialize(scene));
  console.log(`added ${image.id}`);
}

// Removes <node>-icon and its file, unless another image still uses that file.
function removeIcon(scene, nodeId) {
  const old = scene.elements.find((element) => element.id === `${nodeId}-icon`);
  if (!old) return;
  scene.elements.splice(scene.elements.indexOf(old), 1);
  if (!scene.elements.some((element) => element.fileId === old.fileId)) delete scene.files?.[old.fileId];
}

// A source is a URL, a path to an .svg, or a Lucide name; URLs must be cdn.jsdelivr.net, pinned to x.y.z or a commit.
async function iconSource(source, noIcon) {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(source)) {
    const url = URL.canParse(source) ? new URL(source) : null;
    if (url?.protocol !== "https:" || url.hostname !== "cdn.jsdelivr.net") throw noIcon(`${source} is not on https://cdn.jsdelivr.net, the only host icons come from`);
    if (!/@(\d+\.\d+\.\d+(-[\w.]+)?|[0-9a-f]{7,40})\//.test(url.pathname)) throw noIcon(`${source} is not pinned with @x.y.z or @<commit>`);
    return fetchSvg(source, noIcon);
  }
  if (/\.svg$/i.test(source) || /[\\/]/.test(source)) {
    try {
      return readFileSync(source, "utf8");
    } catch (error) {
      throw noIcon(`can't read ${source}: ${error.code ?? error.message}`);
    }
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(source)) throw noIcon(`${source} is neither a Lucide name, an .svg path nor a jsDelivr URL`);
  return fetchSvg(`https://cdn.jsdelivr.net/npm/lucide-static@${LUCIDE}/icons/${source}.svg`, noIcon, `${source} is not a Lucide icon`);
}

async function fetchSvg(url, noIcon, notFound = `${url} was not found`) {
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(15_000), redirect: "error" });
  } catch (error) {
    throw noIcon(`couldn't fetch ${url} (${error.cause?.code ?? error.name}); offline?`);
  }
  if (response.status === 404) throw noIcon(notFound);
  if (!response.ok) throw noIcon(`fetching ${url} gave HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > ICON.maxBytes) throw noIcon(`the SVG is over ${ICON.maxBytes / 1000} KB`);
  return bytes.toString("utf8");
}

// Validates the SVG, gives its root element width/height (from the viewBox, else its own), and paints currentColor in ink.
function normalizeSvg(text, ink, noIcon) {
  if (Buffer.byteLength(text, "utf8") > ICON.maxBytes) throw noIcon(`the SVG is over ${ICON.maxBytes / 1000} KB`);
  const body = text.replace(/^\uFEFF/, "").replace(/<\?xml[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>/g, "").trim();
  const root = body.match(/^<svg\b[^>]*>/);
  if (!root || !/<\/svg>$/.test(body)) throw noIcon("the source is not an SVG");
  if (/<script\b/i.test(body)) throw noIcon("the SVG carries a script");
  const attribute = (name) => root[0].match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`))?.[1];
  const viewBox = attribute("viewBox")?.trim().split(/[\s,]+/).map(Number);
  const pixels = (value) => (/^\s*[\d.]+\s*(px)?\s*$/.test(value ?? "") ? Number.parseFloat(value) : NaN);
  const [width, height] = viewBox?.length === 4 && viewBox[2] > 0 && viewBox[3] > 0 ? viewBox.slice(2) : [pixels(attribute("width")), pixels(attribute("height"))];
  if (!(width > 0 && height > 0)) throw noIcon("the SVG has no viewBox and no width/height in px to size it by");
  const tag = root[0].replace(/\s(width|height)\s*=\s*(["'])[^"']*\2/g, "").replace(/^<svg\b/, `<svg width="${width}" height="${height}"`);
  return { text: (tag + body.slice(root[0].length)).replace(/currentColor/gi, ink), width, height };
}

const box = (element) => ({ x: element.x, y: element.y, width: element.width, height: element.height });

// Where Excalidraw centres an arrow's label: the middle point, or the middle of the middle segment.
function labelAnchor(arrow) {
  const points = arrow.points, half = Math.floor(points.length / 2);
  const [px, py] = points.length % 2 ? points[half] : [(points[half - 1][0] + points[half][0]) / 2, (points[half - 1][1] + points[half][1]) / 2];
  return [arrow.x + px, arrow.y + py];
}

// The gap rules/scene.md's Arrows gives an orbit binding: 5 px plus half the arrow's stroke.
const orbitGap = (arrow) => 5 + (arrow.strokeWidth ?? 2) / 2;

// The attachment point on a shape's box, pushed `gap` px outward: across the edge it lies on, else away from the centre.
function orbitPoint({ x, y, width, height }, [fx, fy], gap) {
  const [px, py] = [x + fx * width, y + fy * height];
  let [nx, ny] = [fx <= 0 ? -1 : fx >= 1 ? 1 : 0, fy <= 0 ? -1 : fy >= 1 ? 1 : 0];
  if (nx && ny) [nx, ny] = [nx * Math.SQRT1_2, ny * Math.SQRT1_2];
  if (!nx && !ny) {
    const [cx, cy] = [fx - 0.5, fy - 0.5], length = Math.hypot(cx, cy) || 1;
    [nx, ny] = [cx / length, cy / length];
  }
  return [round(px + nx * gap), round(py + ny * gap)];
}

// A legacy binding carries no fixedPoint: take the point on the shape's old box nearest the arrow's old end.
function nearestFixedPoint({ x, y, width, height }, [ex, ey]) {
  let [px, py] = [Math.min(Math.max(ex, x), x + width), Math.min(Math.max(ey, y), y + height)];
  if (px > x && px < x + width && py > y && py < y + height) {
    const distances = [px - x, x + width - px, py - y, y + height - py], nearest = distances.indexOf(Math.min(...distances));
    if (nearest === 0) px = x;
    else if (nearest === 1) px = x + width;
    else if (nearest === 2) py = y;
    else py = y + height;
  }
  return [round((px - x) / width, 4), round((py - y) / height, 4)];
}

const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

const isSceneChunk = (chunk) => chunk.type === "tEXt" && chunk.data.toString("latin1").startsWith(`${KEY}\0`);

const warn = (message) => console.error(`scene.mjs: warning: ${message}`);

// fit: the editor stores each text's measured size and the VS Code extension clips the text to it,
// re-measuring only a text that is edited there. Widths come from the per-glyph advance tables at the
// end of this file, plus a margin for the kerning they ignore. Wrapping is greedy at spaces;
// the room it wraps to and the text's place in its container are upstream's (TEXT_BOX below).

const KERNING_MARGIN = 1.02;
const MISSING_GLYPH_EM = 1.0; // glyphs outside the tables: CJK measures 1.0 em in the CLI
const UNKNOWN_FONT_EM = 0.8;
const BOUND_TEXT_PADDING = 5;

function fit(scenePath, ...ids) {
  const scene = parseScene(readFileSync(scenePath, "utf8"), scenePath);
  const elements = new Map(scene.elements.map((element) => [element.id, element]));
  for (const id of ids) {
    const text = elements.get(id);
    if (!text) throw new Refusal(`no element with id ${id} in ${scenePath}`);
    if (text.type !== "text") throw new Refusal(`${id} is a ${text.type}, not a text`);
  }
  const fonts = fontMetrics();
  const warned = new Set();
  const report = [];
  for (const id of ids) {
    const text = elements.get(id);
    const font = fonts[text.fontFamily];
    if (!font && !warned.has(text.fontFamily)) {
      warned.add(text.fontFamily);
      warn(`fontFamily ${text.fontFamily} has no table; counting ${UNKNOWN_FONT_EM} em per character`);
    }
    const measure = (line) => lineWidth(line, font) * text.fontSize;
    const lineHeight = text.lineHeight ?? font?.lineHeight ?? 1.25;
    const container = text.containerId ? elements.get(text.containerId) : undefined;

    let lines = (text.originalText ?? text.text).split("\n");
    if (container) {
      // A node with an icon keeps its centred label clear of the icon's slot on both sides (28 px; rules/scene.md's Labels plans with it).
      const iconMargin = elements.has(`${container.id}-icon`) ? ICON.inset + ICON.slot : 0;
      const room = iconMargin ? Math.min(boundTextMaxWidth(container, text), container.width - 2 * iconMargin) : boundTextMaxWidth(container, text);
      lines = lines.flatMap((line) => wrap(line, room, measure, (word, width) =>
        report.push(`${id}: "${word}" is ${Math.ceil(width)} px wide; ${container.id} has room for ${room} px. Widen ${container.id}.`)));
      text.text = lines.join("\n");
    }
    const width = Math.ceil(Math.max(...lines.map(measure)) * KERNING_MARGIN * 100) / 100;
    const height = lines.length * text.fontSize * lineHeight;
    place(text, width, height, container);
  }
  writeFileSync(scenePath, serialize(scene));
  for (const line of report) console.log(line);
  console.log(`fitted ${ids.length} ${ids.length === 1 ? "text" : "texts"}: ${ids.join(", ")}`);
}

function fontMetrics() {
  const fonts = {};
  for (const [family, { name, lineHeight, advances }] of Object.entries(fontTables())) {
    const em = new Map();
    for (const [start, milliEms] of Object.entries(advances)) {
      milliEms.split(",").forEach((milliEm, i) => em.set(Number(start) + i, Number(milliEm) / 1000));
    }
    fonts[family] = { name, lineHeight, advance: (codePoint) => em.get(codePoint) };
  }
  return fonts;
}

function lineWidth(line, font) {
  let em = 0;
  for (const char of line.trimEnd()) em += font ? (font.advance(char.codePointAt(0)) ?? MISSING_GLYPH_EM) : UNKNOWN_FONT_EM;
  return em;
}

// Breaks at spaces only; a word wider than the room stays whole on its own line and is reported.
function wrap(line, room, measure, tooWide) {
  const lines = [];
  let current = null;
  for (const word of line.split(" ")) {
    const candidate = current === null ? word : `${current} ${word}`;
    if (current === null || measure(candidate) <= room) current = candidate;
    else {
      lines.push(current);
      current = word;
    }
    if (measure(word) > room) tooWide(word, measure(word));
  }
  lines.push(current);
  return lines;
}

const isArrow = (element) => element.type === "arrow" || element.type === "line";

// The box a container's bound text lays out in, per container type, as upstream's getBoundTextMaxWidth,
// getBoundTextMaxHeight and getContainerCoords compute it: the inset from the container's edge on each axis
// (before the padding) and the room along it. Every other container type is a rectangle.
const TEXT_BOX = {
  ellipse: { inset: (side) => (side / 2) * (1 - Math.SQRT1_2), room: (side) => Math.round((side / 2) * Math.SQRT2) },
  diamond: { inset: (side) => side / 4, room: (side) => Math.round(side / 2) },
  rectangle: { inset: () => 0, room: (side) => side },
};
const textBox = (container) => TEXT_BOX[container.type] ?? TEXT_BOX.rectangle;

function boundTextMaxWidth(container, text) {
  if (isArrow(container)) return Math.max(0.7 * container.width, text.fontSize * 11);
  return textBox(container).room(container.width) - BOUND_TEXT_PADDING * 2;
}

function boundTextMaxHeight(container) {
  return textBox(container).room(container.height) - BOUND_TEXT_PADDING * 2;
}

// Bound text takes the editor's position in its box. An arrow label keeps its centre, free text the
// edge its textAlign names; both keep their top.
function place(text, width, height, container) {
  if (container && !isArrow(container)) {
    const roomX = boundTextMaxWidth(container, text);
    const roomY = boundTextMaxHeight(container);
    const left = container.x + BOUND_TEXT_PADDING + textBox(container).inset(container.width);
    const top = container.y + BOUND_TEXT_PADDING + textBox(container).inset(container.height);
    text.x = text.textAlign === "left" ? left : text.textAlign === "right" ? left + roomX - width : left + (roomX - width) / 2;
    text.y = text.verticalAlign === "top" ? top : text.verticalAlign === "bottom" ? top + roomY - height : top + (roomY - height) / 2;
  } else if (container) {
    text.x += (text.width - width) / 2;
    text.y += (text.height - height) / 2;
  } else {
    if (text.textAlign === "center") text.x += (text.width - width) / 2;
    if (text.textAlign === "right") text.x += text.width - width;
  }
  text.width = width;
  text.height = height;
}

// ink and plan: a part's strokes are the elements <part>:0, <part>:1…, and the first carries the part itself in
// customData.ink, with `at`, where that element was drawn: how far it has moved since is the part's shift.
const PAPER = "#ffffff";
const HEAVY = 1500; // strokes; past this the editors drag

function ink(scenePath, planPath) {
  const scene = existsSync(scenePath)
    ? parseScene(readFileSync(scenePath, "utf8"), scenePath)
    : { type: "excalidraw", version: 2, elements: [], appState: { viewBackgroundColor: PAPER, exportBackground: true }, files: {} };
  let input;
  try {
    input = JSON.parse(readFileSync(planPath, "utf8"));
  } catch (error) {
    throw error instanceof SyntaxError ? new Refusal(`${planPath} is not valid JSON: ${error.message}`) : error;
  }
  if (!Array.isArray(input?.parts)) throw new Refusal(`${planPath} is not a plan: it has no parts array`);
  const twice = input.parts.map((part) => part?.id).filter((id, i, all) => all.indexOf(id) !== i);
  if (twice.length) throw new Refusal(`${planPath} has more than one part with id ${twice.join(", ")}`);

  const paper = scene.appState?.viewBackgroundColor ?? PAPER;
  const drawn = drawnParts(scene);
  const inPlan = new Set(input.parts.map((part) => part?.id));
  const counts = { drawn: 0, redrawn: 0, removed: 0, unchanged: 0 };
  const bad = [];
  let previous = null; // the last element of the part before, in paint order
  for (const raw of input.parts) {
    const old = drawn.get(raw?.id);
    if (raw?.remove) {
      if (!old) continue;
      warnRetouched(old, paper);
      scene.elements = scene.elements.filter((element) => !old.elements.includes(element));
      counts.removed++;
      continue;
    }
    const part = input.ink && !raw?.color ? { ...raw, color: input.ink } : raw;
    let elements = old?.elements;
    if (old?.part && canonical(old.part) === canonical(part)) counts.unchanged++;
    else {
      try {
        elements = partElements(part, paper);
      } catch (error) {
        if (!(error instanceof PlanError)) throw error;
        bad.push(error.message);
        continue;
      }
      elements[0].customData = { ink: { ...part, at: [elements[0].x, elements[0].y] } };
      if (old) warnRetouched(old, paper);
      counts[old ? "redrawn" : "drawn"]++;
    }
    let index = old ? scene.elements.indexOf(old.elements[0]) : -1;
    scene.elements = scene.elements.filter((element) => !old?.elements.includes(element));
    const after = previous ? scene.elements.indexOf(previous) + 1 : 0;
    if (index < after) index = previous ? after : scene.elements.findIndex((element) => inPlan.has(partOf(element)));
    scene.elements.splice(index < 0 ? scene.elements.length : index, 0, ...elements);
    previous = elements.at(-1);
  }
  if (bad.length) throw new Refusal(`the plan has parts that can't be drawn, scene unchanged:\n  ${bad.join("\n  ")}`);
  writeFileSync(scenePath, serialize(scene));
  const strokes = scene.elements.filter((element) => element.type === "freedraw").length;
  if (strokes > HEAVY) {
    const heaviest = [...drawnParts(scene).values()].sort((a, b) => b.elements.length - a.elements.length).slice(0, 8);
    warn(`${strokes} strokes: the editors slow down past ${HEAVY}. Heaviest parts: ${heaviest.map(({ id, elements }) => `${id} ${elements.length}`).join(", ")}`);
  }
  console.log(`${Object.entries(counts).map(([what, count]) => `${count} ${what}`).join(", ")}; ${strokes} strokes in the scene`);
  const left = [...drawnParts(scene).keys()].filter((id) => !inPlan.has(id));
  if (left.length) console.log(`not in the plan, left in the drawing: ${left.join(", ")}`);
}

function plan(scenePath, planPath) {
  const parts = drawnParts(parseScene(readFileSync(scenePath, "utf8"), scenePath));
  if (!parts.size) throw new Refusal(`${scenePath} has no parts drawn by ink: patch its elements by id instead`);
  const known = [...parts.values()].filter(({ id, part }) => part || warn(`part ${id} lost its plan with its first stroke: give it whole, under the same id, to redraw it`));
  writeFileSync(planPath, `{"parts": [\n${known.map(({ part }) => `  ${JSON.stringify(part)}`).join(",\n")}\n]}\n`);
  console.log(`${known.length} parts: ${known.map(({ id }) => id).join(", ")}`);
}

const partOf = (element) => element.id.match(/^([^\s,:]+):\d+$/)?.[1];

function drawnParts(scene) {
  const parts = new Map();
  for (const element of scene.elements) {
    const id = element.isDeleted ? undefined : partOf(element);
    if (!id) continue;
    if (!parts.has(id)) parts.set(id, { id, elements: [], part: null });
    const entry = parts.get(id);
    entry.elements.push(element);
    const stored = element.customData?.ink;
    if (!stored) continue;
    const { at, ...part } = stored;
    const [dx, dy] = part.shift ?? [0, 0];
    const shift = [round(dx + element.x - at[0]), round(dy + element.y - at[1])];
    delete part.shift;
    entry.part = shift[0] || shift[1] ? { ...part, shift } : part;
  }
  return parts;
}

// Strokes added to, taken from or changed in a part by hand, found by drawing it again.
function warnRetouched({ id, elements, part }, paper) {
  if (!part) return;
  const near = (a, b) => Math.abs(a - b) < 0.5;
  const byId = new Map(elements.map((element) => [element.id, element]));
  const fresh = partElements(part, paper);
  const same = fresh.length === elements.length && fresh.every((element) => {
    const now = byId.get(element.id);
    return now && ["x", "y", "width", "height"].every((key) => near(now[key], element[key])) && !now.angle &&
      now.points.length === element.points.length && now.strokeColor === element.strokeColor && near(now.strokeWidth * 10, element.strokeWidth * 10);
  });
  if (!same) warn(`part ${id} had been retouched by hand, and those retouches are gone`);
}

// Key order aside, two parts that read the same draw the same.
const canonical = (value) => JSON.stringify(value, (_, inner) =>
  inner && typeof inner === "object" && !Array.isArray(inner) ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1))) : inner);

function fail(message) {
  console.error(`scene.mjs: ${message}`);
  process.exit(1);
}

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 2)) {
  fail(`needs Node.js 22.2 or newer; this is ${process.versions.node}. Install a current LTS from https://nodejs.org.`);
}

const COMMANDS = {
  embed: [embed, 2],
  extract: [extract, 2],
  move: [move, 4],
  fit: [fit, 2, Infinity],
  icon: [icon, 3],
  ink: [ink, 2],
  plan: [plan, 2],
};

const [command, ...args] = process.argv.slice(2);
const [run, arity, maxArity = arity] = COMMANDS[command] ?? [];
if (!run || args.length < arity || args.length > maxArity) fail(USAGE);
try {
  await run(...args);
} catch (error) {
  fail(error instanceof Refusal || error instanceof PlanError || error.code ? error.message : error.stack);
}

// <font-metrics> Generated by gen-font-metrics.mjs; rerun it instead of editing by hand.
// Advances in 1/1000 em, one list per run of code points, keyed by the run's first code point.
function fontTables() {
  return {
    1: { name: "Virgil", lineHeight: 1.25, advances: {
      0x20: "500,296,328,797,803,939,719,266,415,338,516,625,257,411,274,500,688,271,712,681,640,618,640,538,765,609,242,258,605,617,485,466,805,656,727,644,780,674,574,789,551,545,634,613,599,766,644,726,661,705,678,608,804,714,517,746,598,516,797,491,500,500,544,826,437,667,508,502,569,547,486,501,494,219,328,487,263,633,467,554,493,546,430,543,565,568,523,609,562,469,572,573,168,496,841",
      0xa0: "500,154,453,781,556,516,266,556,606,649,444,661,584,0,620,763,412,587,421,422,262,495,537,312,419,313,391,641,718,730,818,561,652,781,656,656,656,656,1107,808,529,477,645,645,571,645,539,539,987,781,726,706,726,726,726,446,726,624,604,603,603,516,428,628,604,561,667,667,667,667,1011,502,678,616,668,630,222,314,219,219,489,578,510,554,554,554,554,837,505,540,539,513,513,469,535,469,656,667,656,667,656,667,808,502,808,502,808,502,808,502,987,736,987,569,645,547,645,547,645,547,645,547,645,547,789,501,789,501,789,501,789,501,551,494,551,494,539,219,539,219,539,337,539,219,539,219,872,503,594,328,672,509,500,599,263,599,263,599,401,599,438,706,408,615,467,615,467,615,467,573,723,556,726,554,726,554,726,554,1238,999,660,430,660,430,660,430,608,543,608,543,608,543,608,543,914,531,914,686,914,531,603,513,603,513,603,513,603,513,603,513,603,513,819,609,516,519,516,893,572,893,572,893,572,222",
      0x2010: "333,333,556,688,911,1000,413,552,494,406,833,222,487,513,313,333,556,556,322,350,274,548,677,250",
      0x2030: "1316,1325,188,354,354,219,417,417,312,413,287",
      0x20ac: "726",
      0x2122: "1028",
      0x2190: "1000,500,1000,500,1000,500",
      0x2212: "692",
      0x2260: "549,583,583,747,549,549",
    } },
    2: { name: "Helvetica", lineHeight: 1.15, advances: {
      0x20: "278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,489,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,262,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584",
      0xa0: "278,333,556,556,556,556,260,556,333,737,370,556,584,0,737,552,400,549,333,333,333,576,537,333,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500,667,556,667,556,667,556,722,500,722,500,722,500,722,500,722,615,722,556,667,556,667,556,667,556,667,556,667,556,778,556,778,556,778,556,778,556,722,556,722,556,278,278,278,278,278,278,278,222,278,278,735,444,500,222,667,500,500,556,222,556,222,556,292,556,334,556,222,722,556,722,556,722,556,604,723,556,778,556,778,556,778,556,1000,944,722,333,722,333,722,333,667,500,667,500,667,500,667,500,611,278,611,375,611,278,722,556,722,556,722,556,722,556,722,556,722,556,944,722,667,500,667,611,500,611,500,611,500,222",
      0x2010: "333,333,556,556,1000,1000,413,552,206,206,222,222,333,333,333,333,556,556,350,350,333,666,1000,250",
      0x2030: "1000,1325,188,354,354,219,417,417,312,333,333",
      0x20ac: "556",
      0x2122: "1000",
      0x2190: "1000,500,1000,500,1000,500",
      0x2212: "584",
      0x2260: "549,583,583,747,549,549",
    } },
    3: { name: "Cascadia", lineHeight: 1.2, advances: {
      0x20: "586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586",
      0xa0: "586,586,586,586,586,586,586,586,586,586,586,586,586,0,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586,586",
      0x2010: "586,586,550,586,586,586,550,586,586,586,586,586,586,586,586,550,586,586,586,350,586,666,586,250",
      0x2030: "586,1325,586,586,550,219,417,417,312,586,586",
      0x20ac: "586",
      0x2122: "586",
      0x2190: "586,586,586,586,586,586",
      0x2212: "586",
      0x2260: "586,586,586,586,586,586",
    } },
    5: { name: "Excalifont", lineHeight: 1.25, advances: {
      0x20: "400,314,371,783,721,928,718,218,441,402,525,550,257,411,274,381,664,427,700,608,585,618,640,558,636,629,264,298,550,550,550,466,829,676,761,629,780,707,661,780,573,545,569,613,543,766,605,767,698,768,736,622,857,730,592,786,628,564,832,472,409,497,510,670,600,576,555,504,605,537,415,555,567,244,418,533,225,663,526,600,537,539,412,543,553,548,552,720,591,530,572,504,299,544,669",
      0xa0: "400,290,489,710,556,656,299,556,600,858,422,649,584,0,650,600,412,550,333,333,600,576,643,200,600,333,422,668,762,762,868,455,676,676,676,676,676,676,1000,629,707,707,707,707,545,545,545,545,815,605,767,767,767,767,767,550,772,730,730,730,730,564,678,573,542,542,542,542,542,542,909,504,551,551,551,551,244,298,343,343,514,526,561,561,561,561,561,550,617,508,508,508,508,522,568,522,676,542,676,542,676,542,629,504,629,504,629,504,629,504,780,605,815,615,707,551,707,551,707,551,707,551,707,551,780,555,780,555,780,555,780,555,573,567,664,621,545,343,545,343,545,343,545,244,545,244,905,572,569,328,613,533,500,543,225,543,225,543,351,543,331,630,408,605,526,605,526,605,526,573,723,556,767,561,767,561,767,561,1210,920,736,412,736,412,736,412,622,543,622,543,622,543,622,543,857,553,857,553,857,608,730,508,730,508,730,508,730,508,730,508,730,548,786,720,564,522,564,832,572,832,572,832,572,222",
      0x2010: "333,333,556,702,935,1000,413,552,267,304,239,222,412,428,428,333,549,556,522,350,274,548,709,250",
      0x2030: "1298,1325,188,354,354,219,417,417,312,507,380",
      0x20ac: "713",
      0x2122: "1028",
      0x2190: "1000,500,1000,500,1000,500",
      0x2212: "550",
      0x2260: "549,583,583,747,549,549",
    } },
    6: { name: "Nunito", lineHeight: 1.25, advances: {
      0x20: "261,233,405,600,600,933,701,226,326,326,451,600,233,427,233,251,600,600,600,600,600,600,600,600,600,600,233,233,600,600,600,452,947,733,679,655,747,586,551,729,764,262,313,634,548,858,741,771,637,771,673,618,618,731,694,1104,655,604,593,324,290,324,600,500,361,533,587,456,587,534,324,590,572,237,241,508,301,861,572,560,587,587,365,483,343,565,540,866,530,539,466,361,270,361,600",
      0xa0: "261,233,600,600,600,600,270,551,478,815,330,453,600,0,815,507,373,600,380,380,361,600,596,233,407,380,342,453,898,942,898,457,733,733,733,733,733,733,971,655,586,586,586,586,262,262,262,262,747,741,771,771,771,771,771,600,771,731,731,731,731,604,639,624,533,533,533,533,533,533,862,456,534,534,534,534,237,253,256,241,565,572,560,560,560,560,560,600,560,565,565,565,565,539,587,539,733,533,733,533,733,533,655,456,655,456,655,456,655,456,747,587,747,587,586,534,586,534,586,534,586,534,586,534,729,590,729,590,729,590,729,590,764,572,802,572,262,274,262,245,262,248,262,237,262,237,593,444,313,260,634,508,508,548,301,548,301,548,305,548,341,548,301,741,572,741,572,741,572,572,741,572,771,560,771,560,771,560,1046,911,673,365,673,365,673,365,618,483,618,483,618,483,618,483,618,343,618,343,618,343,731,565,731,565,731,565,731,565,731,565,731,565,1104,866,604,539,604,593,466,593,466,593,466,222",
      0x2010: "333,333,556,500,1000,1000,413,552,233,233,233,222,405,405,405,333,329,556,524,350,333,666,700,250",
      0x2030: "1000,1325,226,405,354,219,417,417,312,266,266",
      0x20ac: "600",
      0x2122: "931",
      0x2190: "1000,500,1000,500,1000,500",
      0x2212: "600",
      0x2260: "549,583,583,747,549,549",
    } },
    7: { name: "Lilita One", lineHeight: 1.15, advances: {
      0x20: "188,287,460,833,531,798,667,301,430,422,557,602,305,525,229,573,639,406,525,528,598,524,575,500,570,565,277,277,484,580,450,584,867,655,594,561,616,493,472,621,644,429,462,620,435,907,648,696,570,706,590,531,502,628,661,953,683,615,563,385,587,385,687,636,350,517,520,424,565,486,375,516,501,273,271,531,272,788,551,513,555,511,396,450,368,544,521,752,557,537,454,362,628,362,459",
      0xa0: "188,287,528,490,728,659,415,617,457,693,506,773,613,0,701,552,386,595,352,305,357,572,780,309,402,283,366,732,839,848,868,584,655,655,655,655,655,655,917,546,488,488,488,488,432,432,432,432,620,657,696,696,696,696,696,610,696,628,628,628,628,615,595,672,517,517,517,517,517,517,685,424,486,486,486,486,267,267,267,267,574,551,513,513,513,513,513,611,513,544,544,544,544,537,628,524,667,556,667,556,667,556,722,500,722,500,722,500,722,500,722,615,722,556,667,556,667,556,667,556,667,556,667,556,778,556,778,556,778,556,778,556,722,556,722,556,278,278,278,278,278,278,278,222,278,249,735,444,500,222,667,500,500,556,222,556,222,556,292,556,334,469,381,722,556,722,556,722,556,604,723,556,778,556,778,556,778,556,877,774,722,333,722,333,722,333,667,500,667,500,667,500,536,450,611,278,611,375,611,278,722,556,722,556,722,556,722,556,722,556,722,556,944,722,667,500,615,611,500,611,500,563,454,222",
      0x2010: "333,333,556,469,789,1000,413,552,341,314,368,222,564,530,651,333,475,556,357,350,333,666,909,250",
      0x2030: "1000,1325,188,354,354,219,417,417,312,497,443",
      0x20ac: "574",
      0x2122: "803",
      0x2190: "1000,500,1000,500,1000,500",
      0x2212: "603",
      0x2260: "549,583,583,747,549,549",
    } },
    8: { name: "Comic Shanns", lineHeight: 1.25, advances: {
      0x20: "550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550",
      0xa0: "550,550,550,550,550,550,550,550,550,550,550,550,550,0,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,540,540,540,540,550,600,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,540,550,540,550,540,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,548,548,550,600,550,600,550,600,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550",
      0x2010: "550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,550,350,550,666,550,250",
      0x2030: "550,1325,550,550,550,219,417,417,312,550,550",
      0x20ac: "550",
      0x2122: "550",
      0x2190: "550,550,550,550,550,550",
      0x2212: "550",
      0x2260: "550,550,550,747,550,550",
    } },
    9: { name: "Liberation Sans", lineHeight: 1.15, advances: {
      0x20: "278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,489,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,262,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584",
      0xa0: "278,333,556,556,556,556,260,556,333,737,370,556,584,0,737,552,400,549,333,333,333,576,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500,667,556,667,556,667,556,722,500,722,500,722,500,722,500,722,615,722,556,667,556,667,556,667,556,667,556,667,556,778,556,778,556,778,556,778,556,722,556,722,556,278,278,278,278,278,278,278,222,278,278,735,444,500,222,667,500,500,556,222,556,222,556,292,556,334,556,222,722,556,722,556,722,556,604,723,556,778,556,778,556,778,556,1000,944,722,333,722,333,722,333,667,500,667,500,667,500,667,500,611,278,611,375,611,278,722,556,722,556,722,556,722,556,722,556,722,556,944,722,667,500,667,611,500,611,500,611,500,222",
      0x2010: "333,333,333,556,1000,1000,413,552,206,206,222,222,333,333,333,333,556,556,350,350,333,666,1000,250",
      0x2030: "1000,1325,188,354,354,219,417,417,312,333,333",
      0x20ac: "556",
      0x2122: "1000",
      0x2190: "1000,500,1000,500,1000,500",
      0x2212: "584",
      0x2260: "549,583,583,747,549,549",
    } },
  };
}
// </font-metrics>
