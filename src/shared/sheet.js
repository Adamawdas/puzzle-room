// Puzzles made of many pictures. All pictures lie on one big image (the sheet), each one is cut on its own,
// so the renderer, the network and the storage still work with one image. `puzzle.parts` describes the pictures:
// [{ x, y, w, h, cols, rows }] in pixels of the sheet. A puzzle without `parts` is an ordinary one.

import { generatePuzzle, chooseGrid } from './geometry.js';
import { makeRng } from './rng.js';

/** Tags of a picture count for achievements when it has at least this many pieces, on average over the sheet. */
export const MIN_TAGGED_PICTURE = 100;
export const MAX_PICTURES = 40;
export const MIN_PICTURE_PIECES = 6;
export const MAX_SHEET_PIECES = 5000;
/** How the pieces lie at the start: around the middle, all in one heap, or every picture on its own. */
export const LAYOUTS = ['ring', 'heap', 'parts'];

/**
 * Pure ESM 2D bin packer (potpack algorithm).
 * Mutates each item `{ w, h }` to add `{ x, y }` and returns `{ w, h, fill }`.
 */
export function potpack(boxes, startWidth = 0) {
  let area = 0, maxWidth = 0;
  for (const box of boxes) {
    area += box.w * box.h;
    if (box.w > maxWidth) maxWidth = box.w;
  }
  const sorted = [...boxes].sort((a, b) => (b.h - a.h) || (b.w - a.w));
  const initW = Math.max(startWidth || Math.ceil(Math.sqrt(area / 0.95)), maxWidth);
  const spaces = [{ x: 0, y: 0, w: initW, h: Infinity }];
  let width = 0, height = 0;

  for (const box of sorted) {
    for (let i = spaces.length - 1; i >= 0; i--) {
      const space = spaces[i];
      if (box.w > space.w || box.h > space.h) continue;
      box.x = space.x;
      box.y = space.y;
      height = Math.max(height, box.y + box.h);
      width = Math.max(width, box.x + box.w);

      if (box.w === space.w && box.h === space.h) {
        const last = spaces.pop();
        if (i < spaces.length) spaces[i] = last;
      } else if (box.h === space.h) {
        space.x += box.w;
        space.w -= box.w;
      } else if (box.w === space.w) {
        space.y += box.h;
        space.h -= box.h;
      } else {
        spaces.push({ x: space.x + box.w, y: space.y, w: space.w - box.w, h: box.h });
        space.y += box.h;
        space.h -= box.h;
      }
      break;
    }
  }
  return { w: width, h: height, fill: area / Math.max(1, width * height) };
}

export function sanitizeParts(raw) {
  if (!Array.isArray(raw) || raw.length < 2) return null;
  const out = [];
  for (const p of raw.slice(0, MAX_PICTURES)) {
    const q = { x: +p?.x, y: +p?.y, w: +p?.w, h: +p?.h, cols: p?.cols | 0, rows: p?.rows | 0 };
    if (![q.x, q.y, q.w, q.h].every(Number.isFinite) || q.x < 0 || q.y < 0 || q.w <= 0 || q.h <= 0 || q.cols < 1 || q.rows < 1) return null;
    out.push(q);
  }
  return out.reduce((n, p) => n + p.cols * p.rows, 0) <= MAX_SHEET_PIECES * 2 ? out : null;
}

export const picturesOf = (puzzle) => puzzle?.parts?.length || 1;

/** 0..1 for a room: every join brings two groups together, at the end each picture is one group. */
export function progressOf(pieces, groups, pictures = 1) {
  return pieces <= pictures ? 1 : Math.max(0, Math.min(1, (pieces - groups) / (pieces - pictures)));
}

/** The cut of a room: one picture, or all pictures of a sheet with common piece ids. */
export function roomGeometry(puzzle, image) {
  const parts = sanitizeParts(puzzle.parts);
  if (!parts) return generatePuzzle({ ...puzzle, width: image.width, height: image.height });
  const pieces = [], from = [], geos = [];
  parts.forEach((p, part) => {
    const g = generatePuzzle({ ...puzzle, cols: p.cols, rows: p.rows, width: p.w, height: p.h, seed: `${puzzle.seed}:${part}` });
    const first = pieces.length;
    from.push(first); geos.push(g);
    for (const q of g.pieces) {
      const outline = q.outline.map((v, i) => v + (i % 2 ? p.y : p.x));
      const box = (b) => ({ x0: b.x0 + p.x, y0: b.y0 + p.y, x1: b.x1 + p.x, y1: b.y1 + p.y });
      pieces.push({ ...q, id: first + q.id, part, outline, core: box(q.core), bbox: box(q.bbox), center: { x: q.center.x + p.x, y: q.center.y + p.y } });
    }
  });
  return {
    cols: pieces.length, rows: 1, width: image.width, height: image.height, count: pieces.length,
    pw: Math.max(...geos.map((g) => g.pw)), ph: Math.max(...geos.map((g) => g.ph)),
    chaos: geos[0].chaos, square: geos[0].square, pieces, parts,
    neighbors(id) {
      const k = pieces[id].part;
      return geos[k].neighbors(id - from[k]).map((n) => n + from[k]);
    },
  };
}

/**
 * Places pictures on a sheet. Every picture gets about the same number of pieces and all pieces have about the same size.
 * @param sizes   [{ w, h }] of the source pictures
 * @returns { width, height, piece, count, parts: [{ x, y, w, h, cols, rows }] }, w and h may ask for a small crop
 */
export function planSheet(sizes, target, { maxPixels = 40e6, maxSide = 8192, maxPiece = 170 } = {}) {
  const n = sizes.length;
  const each = Math.max(MIN_PICTURE_PIECES, Math.min(MAX_SHEET_PIECES / n, target / n));
  const U = 100, gap = U * 0.6; // everything in units of a 100 px piece, scaled at the end
  const boxes = sizes.map(({ w, h }) => {
    const g = chooseGrid(each, w, h);
    const k = Math.sqrt((g.aspect * g.rows) / g.cols); // sides of a piece are U*k and U/k
    return { cols: g.cols, rows: g.rows, w: g.cols * U * k + gap, h: (g.rows * U) / k + gap };
  });
  // the best of several widths: little empty space and a shape close to a screen lying on its side
  const side = Math.sqrt(boxes.reduce((a, b) => a + b.w * b.h, 0));
  let size = null, best = Infinity, bestK = 1;
  for (const k of [1, 1.1, 1.2, 1.3, 1.45, 1.6, 1.8, 2, 0]) {
    size = potpack(boxes, side * (k || bestK)); // the last round repeats the best one, potpack writes into the boxes
    const cost = Math.abs(Math.log(size.w / size.h / 1.5)) + (1 / size.fill - 1);
    if (k && cost < best) { best = cost; bestK = k; }
  }
  const W = size.w + gap, H = size.h + gap;
  const s = Math.min(maxPiece / U, maxSide / Math.max(W, H), Math.sqrt(maxPixels / (W * H)));
  const px = (v) => Math.round(v * s);
  return {
    width: Math.floor(W * s), height: Math.floor(H * s), piece: Math.round(U * s),
    count: boxes.reduce((a, b) => a + b.cols * b.rows, 0),
    parts: boxes.map((b) => ({ x: px(b.x + gap), y: px(b.y + gap), w: px(b.w - gap), h: px(b.h - gap), cols: b.cols, rows: b.rows })),
  };
}

/**
 * All pieces in one well mixed heap around a point. Loose enough to see and take every piece.
 * @returns [{ x, y }] centres of n pieces in random order
 */
export function heapSpots(n, size, rng = makeRng('heap'), cx = 0, cy = 0) {
  const R = Math.sqrt(n / Math.PI) * size * 1.12, turn = rng.next() * Math.PI * 2, out = [];
  for (let i = 0; i < n; i++) { // sunflower with a jitter: even, but not a pattern
    const r = Math.sqrt((i + 0.5) / n) * R, a = turn + i * 2.399963;
    out.push({ x: cx + Math.cos(a) * r + rng.sym(size * 0.4), y: cy + Math.sin(a) * r + rng.sym(size * 0.4) });
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Pieces of every picture in a block of its own around the assembly area.
 * @param counts  number of pieces of every picture, zero is fine
 * @param grow    may the board become larger when there is not enough room
 * @returns { board, spots: [[{ x, y }]] } or null when the blocks do not fit
 */
export function partSpots(counts, size, board, area, { order = 1, rng = makeRng('parts'), grow = false } = {}) {
  const most = Math.max(...counts), shown = counts.map((n, i) => ({ n, i })).filter((x) => x.n);
  const mess = 1 - Math.max(0, Math.min(1, order));
  const cols = Math.max(1, Math.ceil(Math.sqrt(most * 1.3))), rows = Math.ceil(most / cols);
  let B = board, cell = size * 1.4, slots = [];
  for (let k = 0; k < 60; k++) {
    const w = cols * cell + size * 0.9, h = rows * cell + size * 0.9;
    slots = [];
    const nx = Math.floor((B.x1 - B.x0) / w), ny = Math.floor((B.y1 - B.y0) / h);
    const ox = (B.x0 + B.x1 - nx * w) / 2, oy = (B.y0 + B.y1 - ny * h) / 2;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x0 = ox + i * w, y0 = oy + j * h;
      if (x0 + w > area.x0 && x0 < area.x1 && y0 + h > area.y0 && y0 < area.y1) continue;
      const cx = x0 + w / 2, cy = y0 + h / 2;
      slots.push({ x: cx, y: cy, d: Math.max(area.x0 - cx, 0, cx - area.x1) + Math.max(area.y0 - cy, 0, cy - area.y1) });
    }
    if (slots.length >= shown.length) break;
    if (cell > size * 1.12) cell *= 0.95;
    else if (grow) B = { x0: B.x0 * 1.06, y0: B.y0 * 1.06, x1: B.x1 * 1.06, y1: B.y1 * 1.06 };
    else return null;
  }
  if (slots.length < shown.length) return null;
  slots = slots.sort((a, b) => a.d - b.d).slice(0, shown.length).sort((a, b) => (a.y - b.y) || (a.x - b.x));
  const spots = counts.map(() => []);
  shown.forEach(({ n, i }, at) => {
    const c = slots[at], own = Math.max(1, Math.ceil(Math.sqrt(n * 1.3))), lines = Math.ceil(n / own);
    const list = Array.from({ length: n }, (_, k) => ({
      x: c.x + ((k % own) - (own - 1) / 2) * cell + rng.sym(cell * 0.9 * mess),
      y: c.y + (Math.floor(k / own) - (lines - 1) / 2) * cell + rng.sym(cell * 0.9 * mess),
    }));
    for (let a = list.length - 1; a > 0; a--) { // the block is neat, but it does not give away the picture
      const b = Math.floor(rng.next() * (a + 1));
      [list[a], list[b]] = [list[b], list[a]];
    }
    spots[i] = list;
  });
  return { board: B, spots };
}
