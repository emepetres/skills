// ink.mjs: turns one part of an illustration's plan into pen strokes. Pure geometry; scene.mjs does the file work.
//
// A part: {id, d, object?, fill?, hatch?, w?, lift?, color?, shift?}, painted in the order fill, hatch, contour.
//   d       SVG path data, every command, in scene coordinates; several subpaths make several outlines
//   object  the thing the part belongs to: its parts share a group, so the editors and `move` carry it whole
//   fill    "paper" (the background, hiding what is behind) or a colour
//   hatch   {angle | along, gap, w, cross, fade}, clipped to d (even-odd, so an inner subpath is a hole)
//             angle  degrees, 0 horizontal, 45 rising to the right
//             along  [d1, d2]: every stroke runs the way the guides do; the first follows d1, the last d2, those between blend
//             gap    px between strokes; cross: true or an angle, a second layer; fade: [start, end], the most px
//                    each stroke is cut short at that end, at random
//   w       contour width in px; left out, the part has no contour
//   lift    false draws each subpath of the contour as one stroke, corners included
//   shift   [dx, dy] added to everything: `plan` writes it for a part moved since it was drawn
//
// The same part always gives the same strokes: the randomness is seeded by its id.

export class PlanError extends Error {}
const KEYS = new Set(["id", "d", "object", "fill", "hatch", "w", "lift", "color", "shift"]);
const HATCH_KEYS = new Set(["angle", "along", "gap", "w", "cross", "fade"]);
const HATCH = { gap: 7, w: 1.2, crossTurn: 65, minLength: 2.5 };
const PX_PER_STROKE_WIDTH = 5.5; // drawn px per unit of a freedraw's strokeWidth, at the pressures used here
const CORNER = Math.PI / 6; // a sharper turn lifts the pen
const round = (value) => Math.round(value * 10) / 10;
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function partElements(part, paper) {
  validate(part);
  const fail = (message) => { throw new PlanError(`part ${part.id}: ${message}`); };
  const random = seeded(part.id);
  const jitter = (amount) => (random() * 2 - 1) * amount;
  const subpaths = parsePath(part.d, fail);
  const elements = [];
  const color = part.color ?? "#1e1e1e";
  const [dx, dy] = part.shift ?? [0, 0];

  const add = (type, points, style) => {
    const [x, y] = points[0].map(round);
    const relative = points.map((p) => [round(p[0] - x), round(p[1] - y)]);
    const xs = relative.map((p) => p[0]), ys = relative.map((p) => p[1]);
    elements.push({
      id: `${part.id}:${elements.length}`, type, x: round(x + dx), y: round(y + dy),
      width: round(Math.max(...xs) - Math.min(...xs)), height: round(Math.max(...ys) - Math.min(...ys)),
      points: relative, strokeColor: color, backgroundColor: "transparent", fillStyle: "solid", roughness: 0, roundness: null, ...style,
    });
  };
  // A hand's wobble: a new offset every 30 px, blended in between, so close points don't zigzag.
  const drift = (points, wobble) => {
    const total = length(points), knots = Array.from({ length: Math.ceil(total / 30) + 2 }, () => jitter(wobble));
    return (i) => {
      const at = ((i / (points.length - 1)) * total) / 30, k = Math.floor(at);
      return knots[k] + (knots[k + 1] - knots[k]) * (at - k);
    };
  };
  const pen = (points, w, wobble, pressure) => {
    const last = points.length - 1;
    const [driftX, driftY] = [drift(points, wobble), drift(points, wobble)];
    add("freedraw", points.map((p, i) => [p[0] + driftX(i), p[1] + driftY(i)]), {
      strokeWidth: Math.round((w / PX_PER_STROKE_WIDTH) * 1000) / 1000, simulatePressure: false,
      pressures: points.map((_, i) => Math.round((pressure(i / last) + jitter(0.04)) * 100) / 100),
    });
  };

  if (part.fill) {
    for (const { points } of subpaths) {
      const closed = dist(points[0], points.at(-1)) < 0.05 ? [...points.slice(0, -1), points[0]] : [...points, points[0]];
      add("line", closed, { polygon: true, strokeColor: "transparent", strokeWidth: 1, backgroundColor: part.fill === "paper" ? paper : part.fill });
    }
  }
  if (part.hatch) {
    const { gap = HATCH.gap, w = HATCH.w, fade = [0, 0], cross } = part.hatch;
    const outlines = subpaths.map(({ points }) => points);
    const layer = (lines) => {
      for (const line of lines) {
        for (const run of clip(line, outlines)) {
          const cut = trim(run, random() * fade[0] + random() * Math.min(1.5, length(run) * 0.08), random() * fade[1] + random() * Math.min(2.5, length(run) * 0.12));
          if (cut) pen(resample(cut, Math.min(20, Math.max(4, length(cut) / 4))), w, 0.3, (t) => 0.58 - 0.25 * t);
        }
      }
    };
    const angle = part.hatch.angle ?? 45;
    layer(part.hatch.along ? guided(part.hatch.along.map((d) => parsePath(d, fail)[0].points), gap, jitter) : straight(outlines, angle, gap, jitter));
    if (cross !== undefined && cross !== false) layer(straight(outlines, cross === true ? angle + HATCH.crossTurn : cross, gap * 1.15, jitter));
  }
  if (part.w) {
    for (const { points, closed } of subpaths) {
      const strokes = part.lift === false ? [points] : splitAtCorners(points);
      for (const stroke of strokes) {
        const loop = closed && strokes.length === 1; // the pen runs a little past where it started
        const line = loop ? [...stroke, ...resample(stroke, 4).slice(1, 6)] : stroke;
        if (length(line) < 0.5) continue;
        pen(resample(line, part.lift === false ? 2 : stroke.length > 2 ? Math.min(4, Math.max(2, length(line) / 8)) : Math.min(20, Math.max(3, length(line) / 6))), part.w, Math.min(0.9, part.w / 3), (t) => 0.4 + 0.25 * Math.sin(Math.PI * t));
      }
    }
  }
  if (!elements.length) fail("draws nothing: it needs a fill, a w, or a hatch with room for a stroke");
  const groupIds = [...(elements.length > 1 ? [`${part.id}-g`] : []), ...(part.object ? [`${part.object}-g`] : [])];
  return elements.map((element) => ({ ...element, groupIds }));
}

function validate(part) {
  const fail = (message) => { throw new PlanError(`part ${part?.id ?? JSON.stringify(part)}: ${message}`); };
  const positive = (value) => typeof value === "number" && Number.isFinite(value) && value > 0;
  const pair = (value) => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);
  if (typeof part?.id !== "string" || !/^[^\s,:]+$/.test(part.id)) fail("needs an id with no spaces, commas or colons");
  if (typeof part.d !== "string") fail("needs a path in d");
  for (const key of Object.keys(part)) if (!KEYS.has(key)) fail(`unknown key ${key}; a part takes ${[...KEYS].join(", ")}`);
  if (part.w !== undefined && !positive(part.w)) fail("w is a width in px, above 0");
  if (part.lift !== undefined && typeof part.lift !== "boolean") fail("lift is true or false");
  if (part.shift !== undefined && !pair(part.shift)) fail("shift is [dx, dy]");
  const hatch = part.hatch;
  if (hatch === undefined) return;
  if (hatch === null || typeof hatch !== "object") fail("hatch is an object");
  for (const key of Object.keys(hatch)) if (!HATCH_KEYS.has(key)) fail(`unknown hatch key ${key}; a hatch takes ${[...HATCH_KEYS].join(", ")}`);
  if (hatch.gap !== undefined && !(hatch.gap >= 2)) fail("hatch.gap is 2 px or more");
  if (hatch.w !== undefined && !positive(hatch.w)) fail("hatch.w is a width in px, above 0");
  if (hatch.angle !== undefined && !Number.isFinite(hatch.angle)) fail("hatch.angle is a number of degrees");
  if (hatch.cross !== undefined && typeof hatch.cross !== "boolean" && !Number.isFinite(hatch.cross)) fail("hatch.cross is true or an angle");
  if (hatch.fade !== undefined && !pair(hatch.fade)) fail("hatch.fade is [start, end]");
  if (hatch.along !== undefined && !(Array.isArray(hatch.along) && hatch.along.length === 2 && hatch.along.every((d) => typeof d === "string"))) {
    fail("hatch.along is two paths, [d1, d2]");
  }
}

function seeded(text) {
  let state = 2166136261;
  for (const char of text) state = Math.imul(state ^ char.codePointAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function length(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1], points[i]);
  return total;
}

// Evenly spaced points along a polyline, about `step` px apart, both ends kept.
function resample(points, step) {
  const total = length(points), count = Math.max(1, Math.round(total / step));
  const out = [points[0]];
  let walked = 0, i = 1;
  for (let k = 1; k < count; k++) {
    const target = (total * k) / count;
    while (i < points.length - 1 && walked + dist(points[i - 1], points[i]) < target) walked += dist(points[i - 1], points[i++]);
    const segment = dist(points[i - 1], points[i]);
    out.push(segment ? lerp(points[i - 1], points[i], Math.min(1, (target - walked) / segment)) : points[i]);
  }
  out.push(points.at(-1));
  return out;
}

function trim(points, start, end) {
  const total = length(points);
  if (total - start - end < HATCH.minLength) return null;
  const fine = resample(points, 1), per = total / (fine.length - 1);
  return fine.slice(Math.round(start / per), fine.length - Math.round(end / per));
}

function splitAtCorners(points) {
  const strokes = [[points[0]]];
  for (let i = 1; i < points.length; i++) {
    strokes.at(-1).push(points[i]);
    const next = points[i + 1];
    if (!next) break;
    const turn = Math.atan2(next[1] - points[i][1], next[0] - points[i][0]) - Math.atan2(points[i][1] - points[i - 1][1], points[i][0] - points[i - 1][0]);
    if (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > CORNER) strokes.push([points[i]]);
  }
  return strokes;
}

function straight(outlines, degrees, gap, jitter) {
  const angle = (-degrees * Math.PI) / 180, [c, s] = [Math.cos(angle), Math.sin(angle)];
  const turned = outlines.flat().map(([x, y]) => [x * c + y * s, y * c - x * s]);
  const [us, vs] = [turned.map((p) => p[0]), turned.map((p) => p[1])];
  const [u0, u1, v0, v1] = [min(us) - 1, max(us) + 1, min(vs), max(vs)];
  const lines = [];
  for (let v = v0 + gap / 2; v < v1; v += gap + jitter(gap * 0.12)) lines.push([[u0 * c - v * s, u0 * s + v * c], [u1 * c - v * s, u1 * s + v * c]]);
  return lines;
}

function guided([from, to], gap, jitter) {
  const steps = 48;
  const [a, b] = [from, to].map((guide) => { const step = length(guide) / steps; return step ? resample(guide, step) : Array(steps + 1).fill(guide[0]); });
  const apart = a.reduce((sum, p, i) => sum + dist(p, b[i]), 0) / a.length;
  const count = Math.max(1, Math.round(apart / gap));
  return Array.from({ length: count }, (_, k) => {
    const t = (k + 0.5 + jitter(0.12)) / count;
    return a.map((p, i) => lerp(p, b[i], t));
  });
}

// The runs of a line that fall inside the outlines, by the even-odd rule.
function clip(line, outlines) {
  const runs = [];
  let run = null;
  for (const point of resample(line, 1.5)) {
    if (!inside(point, outlines)) run = null;
    else if (run) run.push(point);
    else runs.push((run = [point]));
  }
  return runs.filter((r) => r.length > 1);
}

function inside([x, y], outlines) {
  let odd = false;
  for (const points of outlines) {
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [[xi, yi], [xj, yj]] = [points[i], points[j]];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd;
    }
  }
  return odd;
}

const min = (values) => values.reduce((a, b) => Math.min(a, b), Infinity);
const max = (values) => values.reduce((a, b) => Math.max(a, b), -Infinity);

// SVG path data, flattened to one polyline per subpath.
const ARITY = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

function parsePath(d, fail) {
  const tokens = [...d.matchAll(/([a-zA-Z])|([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)|([^\s,])/gi)];
  const subpaths = [];
  let at = [0, 0], start = [0, 0], points = null, control = null, previous = "", index = 0;
  const begin = () => { if (!points) subpaths.push({ points: (points = [at]), closed: false }); };
  while (index < tokens.length) {
    const command = tokens[index][1];
    const kind = command?.toUpperCase();
    if (!(kind in ARITY)) fail(`bad path data at "${tokens[index][0]}" in "${d}"`);
    if (!subpaths.length && kind !== "M") fail(`a path starts with M: "${d}"`);
    index++;
    let repeat = 0;
    do {
      const values = tokens.slice(index, index + ARITY[kind]).map((token) => (token[2] === undefined ? NaN : Number(token[2])));
      if (values.length < ARITY[kind] || values.some(Number.isNaN)) fail(`${command} takes ${ARITY[kind]} numbers in "${d}"`);
      index += ARITY[kind];
      const base = command === kind ? [0, 0] : at;
      const pt = (i) => [values[i] + base[0], values[i + 1] + base[1]];
      const from = at;
      const reflected = (kinds) => (control && kinds.includes(previous) ? [2 * from[0] - control[0], 2 * from[1] - control[1]] : from);
      let next = null;
      if (kind === "M" && repeat === 0) {
        at = start = pt(0);
        points = null;
        begin();
      } else if (kind === "Z") {
        begin();
        if (dist(at, start) > 0.01) points.push(start);
        subpaths.at(-1).closed = true;
        at = start;
        points = null;
      } else {
        begin();
        if (kind === "C" || kind === "S") {
          const c1 = kind === "C" ? pt(0) : reflected("CS"), c2 = kind === "C" ? pt(2) : pt(0), end = kind === "C" ? pt(4) : pt(2);
          points.push(...curve([from, c1, c2, end]));
          [at, next] = [end, c2];
        } else if (kind === "Q" || kind === "T") {
          const c = kind === "Q" ? pt(0) : reflected("QT"), end = kind === "Q" ? pt(2) : pt(0);
          points.push(...curve([from, c, end]));
          [at, next] = [end, c];
        } else if (kind === "A") {
          at = pt(5);
          points.push(...arc(from, values, at));
        } else {
          at = kind === "H" ? [values[0] + base[0], from[1]] : kind === "V" ? [from[0], values[0] + base[1]] : pt(0);
          points.push(at);
        }
      }
      control = next;
      previous = kind;
      repeat++;
    } while (kind !== "Z" && index < tokens.length && tokens[index][2] !== undefined);
  }
  const drawn = subpaths
    .map((subpath) => ({ ...subpath, points: subpath.points.filter((p, i, all) => i === 0 || dist(p, all[i - 1]) > 0.01) }))
    .filter((subpath) => subpath.points.length > 1);
  if (!drawn.length) fail(`empty path "${d}"`);
  return drawn;
}

// de Casteljau, for any degree; the first point is already in the path.
function curve(controls) {
  const steps = Math.min(80, Math.max(8, Math.ceil(length(controls) / 6)));
  return Array.from({ length: steps }, (_, i) => {
    let level = controls;
    while (level.length > 1) level = level.slice(1).map((p, k) => lerp(level[k], p, (i + 1) / steps));
    return level[0];
  });
}

// SVG's endpoint-to-centre arc conversion (SVG 1.1, F.6.5).
function arc(from, [rx, ry, tilt, large, sweep], to) {
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (!rx || !ry || dist(from, to) < 0.01) return [to];
  const phi = (tilt * Math.PI) / 180, [c, s] = [Math.cos(phi), Math.sin(phi)];
  const [hx, hy] = [(from[0] - to[0]) / 2, (from[1] - to[1]) / 2];
  const [x, y] = [c * hx + s * hy, c * hy - s * hx];
  const grow = Math.sqrt(Math.max(1, (x / rx) ** 2 + (y / ry) ** 2));
  rx *= grow;
  ry *= grow;
  const root = Math.sqrt(Math.max(0, (rx * rx * ry * ry) / (rx * rx * y * y + ry * ry * x * x) - 1)) * (large === sweep ? -1 : 1);
  const [cx, cy] = [(root * rx * y) / ry, (-root * ry * x) / rx];
  const first = Math.atan2((y - cy) / ry, (x - cx) / rx);
  let turn = Math.atan2((-y - cy) / ry, (-x - cx) / rx) - first;
  if (sweep && turn < 0) turn += 2 * Math.PI;
  if (!sweep && turn > 0) turn -= 2 * Math.PI;
  const [mx, my] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const steps = Math.min(120, Math.max(8, Math.ceil((Math.abs(turn) * Math.max(rx, ry)) / 6)));
  return Array.from({ length: steps }, (_, i) => {
    if (i === steps - 1) return to;
    const t = first + (turn * (i + 1)) / steps, px = rx * Math.cos(t) + cx, py = ry * Math.sin(t) + cy;
    return [c * px - s * py + mx, s * px + c * py + my];
  });
}
