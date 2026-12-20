#!/usr/bin/env node
// scene.mjs: moves the Excalidraw scene in and out of an editable image, and patches it. Node built-ins only.
//
//   embed <png> <scene>              Writes <scene> into <png>, in place, as Excalidraw's own tEXt chunk,
//                                    replacing any Excalidraw scene the PNG already carries.
//   extract <image|.excalidraw> <scene>
//                                    Writes the scene a *.excalidraw.png, *.excalidraw.svg or plain .excalidraw
//                                    carries to <scene>, losslessly, one element per line with `files` last.
//   move <scene> <ids> <dx> <dy>     Translates the comma-separated elements and their bound text, in place.
//                                    Re-anchors only the first and last point of each arrow bound to them.
//   icon <scene> <node> <source>     Puts an icon in the top-left corner of a rectangle node, in place. <source> is
//                                    a Lucide name, an .svg path, a pinned https://cdn.jsdelivr.net URL, or none.
//
// The chunk mirrors upstream encodePngMetadata (packages/excalidraw/data/image.ts):
// keyword application/vnd.excalidraw+json, text = JSON of
// {version: "1", encoding: "bstring", compressed: true, encoded: <deflated UTF-8 as a Latin-1 byte string>}.
// tEXt is Latin-1, so the encoded form is the one that keeps non-ASCII labels intact.

import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import * as zlib from "node:zlib"; // a namespace import, so Node without zlib.crc32 still reaches the version check

const USAGE = [
  "usage: scene.mjs embed <png> <scene>",
  "       scene.mjs extract <image|.excalidraw> <scene>",
  "       scene.mjs move <scene> <ids> <dx> <dy>",
  "       scene.mjs icon <scene> <node> <lucide-name|svg-path|jsdelivr-url|none>",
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

// extract: the scene is detected by content, not by extension.
// Reads the variants this skill writes: PNG tEXt and SVG payload v2 holding the encoded wrapper, and plain JSON.
function extract(sourcePath, scenePath) {
  const bytes = readFileSync(sourcePath);
  let text;
  if (bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    const chunk = pngChunks(bytes, sourcePath).find(isSceneChunk);
    if (!chunk) throw new Refusal(`${sourcePath} carries no Excalidraw scene`);
    text = decodeWrapper(chunk.data.toString("latin1").slice(KEY.length + 1), sourcePath);
  } else {
    const source = bytes.toString("utf8");
    const payload = source.match(/<!-- payload-start -->\s*([A-Za-z0-9+/=\s]*?)\s*<!-- payload-end -->/);
    if (payload && source.includes(`payload-type:${KEY}`)) {
      text = decodeWrapper(Buffer.from(payload[1], "base64").toString("latin1"), sourcePath);
    } else if (/^\s*<|^\s*$/.test(source)) {
      throw new Refusal(`${sourcePath} carries no Excalidraw scene`);
    } else {
      text = source;
    }
  }
  writeFileSync(scenePath, serialize(parseScene(text, sourcePath)));
}

function decodeWrapper(text, path) {
  let wrapper;
  try {
    wrapper = JSON.parse(text);
  } catch {
    throw new Refusal(`${path} carries an Excalidraw scene in an encoding this script doesn't read`);
  }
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
  const movedShapes = new Set([...ids].filter((id) => !isArrow(byId.get(id))));
  const whole = new Set([...ids].filter((id) => isArrow(byId.get(id))));
  for (const element of scene.elements) {
    if (isArrow(element) && movedShapes.has(boundTo(element, "startBinding")) && movedShapes.has(boundTo(element, "endBinding"))) {
      whole.add(element.id);
    }
  }
  const oldBoxes = new Map([...movedShapes].map((id) => [id, box(byId.get(id))]));

  const translate = (element) => {
    element.x += dx;
    element.y += dy;
  };
  for (const element of scene.elements) {
    if (movedShapes.has(element.id) || whole.has(element.id)) translate(element);
    else if (element.type === "image" && movedShapes.has(element.id.replace(/-icon$/, ""))) translate(element);
    else if (element.type === "text" && (movedShapes.has(element.containerId) || whole.has(element.containerId))) translate(element);
  }

  for (const arrow of scene.elements) {
    if (!isArrow(arrow) || whole.has(arrow.id)) continue;
    const ends = ["startBinding", "endBinding"].filter((end) => movedShapes.has(boundTo(arrow, end)));
    if (!ends.length) continue;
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
  icon: [icon, 3],
};

const [command, ...args] = process.argv.slice(2);
const [run, arity] = COMMANDS[command] ?? [];
if (!run || args.length !== arity) fail(USAGE);
try {
  await run(...args);
} catch (error) {
  fail(error instanceof Refusal || error.code ? error.message : error.stack);
}
