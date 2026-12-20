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
//                                    their whole group, a frame's children, bound text and free text lying on them.
//                                    Re-anchors only the first and last point of each arrow bound to them.
//                                    Refuses the whole call on frame exits, bound elbow arrows, and locked
//                                    elements that weren't named.
//
// The chunk mirrors upstream encodePngMetadata (packages/excalidraw/data/image.ts):
// keyword application/vnd.excalidraw+json, text = JSON of
// {version: "1", encoding: "bstring", compressed: true, encoded: <deflated UTF-8 as a Latin-1 byte string>}.
// tEXt is Latin-1, so the encoded form is the one that keeps non-ASCII labels intact.

import { readFileSync, writeFileSync } from "node:fs";
import * as zlib from "node:zlib"; // a namespace import, so Node without zlib.crc32 still reaches the version check

const USAGE = [
  "usage: scene.mjs embed <png> <scene>",
  "       scene.mjs extract <image|.excalidraw> <scene>",
  "       scene.mjs move <scene> <ids> <dx> <dy>",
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

  const parts = [PNG_SIGNATURE];
  for (const chunk of chunks) {
    if (chunk.type === "IEND") parts.push(sceneChunk);
    if (!isSceneChunk(chunk)) parts.push(chunk.bytes);
  }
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
// - PNG: the first tEXt chunk only, keyword application/vnd.excalidraw+json, holding raw scene JSON or the encoded wrapper;
// - SVG: the payload comment, version 1 (or none) base64 of UTF-8, version 2 base64 of a byte string, either one
//   holding raw scene JSON or the encoded wrapper;
// - anything else: plain scene JSON.
function extract(sourcePath, scenePath) {
  const bytes = readFileSync(sourcePath);
  let text;
  if (bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    const chunk = pngChunks(bytes, sourcePath).find((c) => c.type === "tEXt");
    if (!chunk || !isSceneChunk(chunk)) throw new Refusal(noScene(sourcePath));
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

  const isArrow = (element) => element.type === "arrow";
  const boundTo = (arrow, end) => arrow[end]?.elementId;
  const carried = carriedWith(scene.elements, ids);
  const movedShapes = new Set([...carried].filter((id) => !isArrow(byId.get(id))));
  const whole = new Set([...carried].filter((id) => isArrow(byId.get(id))));
  for (const element of scene.elements) {
    if (isArrow(element) && movedShapes.has(boundTo(element, "startBinding")) && movedShapes.has(boundTo(element, "endBinding"))) {
      whole.add(element.id);
    }
  }
  const translated = scene.elements.filter((element) =>
    movedShapes.has(element.id) || whole.has(element.id) ||
    (element.type === "text" && (movedShapes.has(element.containerId) || whole.has(element.containerId))));
  const reanchored = scene.elements.filter((element) =>
    isArrow(element) && !whole.has(element.id) && [boundTo(element, "startBinding"), boundTo(element, "endBinding")].some((id) => movedShapes.has(id)));

  // Refusals: the whole call is refused and the scene left as it was, so the rest of the edit can go ahead.
  const refusals = [];
  for (const element of translated) {
    if (element.locked && !ids.has(element.id)) refusals.push(`${element.id} is locked: name it to move it anyway`);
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
      const gap = 5 + (arrow.strokeWidth ?? 2) / 2;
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
// and free text whose innermost enclosing shape moves. Hand-made drawings label shapes with free text
// laid over them or grouped with them far more often than with bound text.
function carriedWith(elements, ids) {
  const carried = new Set(ids);
  for (let size = -1; size !== carried.size; ) {
    size = carried.size;
    const groups = new Set(elements.filter((e) => carried.has(e.id) && e.groupIds?.length).map((e) => e.groupIds.at(-1)));
    for (const element of elements) {
      if (element.groupIds?.some((group) => groups.has(group)) || carried.has(element.frameId)) carried.add(element.id);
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

const box = (element) => ({ x: element.x, y: element.y, width: element.width, height: element.height });

// Where Excalidraw centres an arrow's label: the middle point, or the middle of the middle segment.
function labelAnchor(arrow) {
  const points = arrow.points, half = Math.floor(points.length / 2);
  const [px, py] = points.length % 2 ? points[half] : [(points[half - 1][0] + points[half][0]) / 2, (points[half - 1][1] + points[half][1]) / 2];
  return [arrow.x + px, arrow.y + py];
}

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
};

const [command, ...args] = process.argv.slice(2);
const [run, arity] = COMMANDS[command] ?? [];
if (!run || args.length !== arity) fail(USAGE);
try {
  run(...args);
} catch (error) {
  fail(error instanceof Refusal || error.code ? error.message : error.stack);
}
