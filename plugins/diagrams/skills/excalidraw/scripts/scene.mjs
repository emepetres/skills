#!/usr/bin/env node
// scene.mjs: puts the Excalidraw scene into an editable image. Node built-ins only.
//
//   embed <png> <scene>   Writes <scene> into <png>, in place, as Excalidraw's own tEXt chunk,
//                         replacing any Excalidraw scene the PNG already carries.
//
// The chunk mirrors upstream encodePngMetadata (packages/excalidraw/data/image.ts):
// keyword application/vnd.excalidraw+json, text = JSON of
// {version: "1", encoding: "bstring", compressed: true, encoded: <deflated UTF-8 as a Latin-1 byte string>}.
// tEXt is Latin-1, so the encoded form is the one that keeps non-ASCII labels intact.

import { readFileSync, writeFileSync } from "node:fs";
import * as zlib from "node:zlib"; // a namespace import, so Node without zlib.crc32 still reaches the version check

const USAGE = "usage: scene.mjs embed <png> <scene>";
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

const isSceneChunk = (chunk) => chunk.type === "tEXt" && chunk.data.toString("latin1").startsWith(`${KEY}\0`);

function fail(message) {
  console.error(`scene.mjs: ${message}`);
  process.exit(1);
}

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 2)) {
  fail(`needs Node.js 22.2 or newer; this is ${process.versions.node}. Install a current LTS from https://nodejs.org.`);
}

const [command, ...args] = process.argv.slice(2);
if (command !== "embed" || args.length !== 2) fail(USAGE);
try {
  embed(...args);
} catch (error) {
  fail(error instanceof Refusal || error.code ? error.message : error.stack);
}
