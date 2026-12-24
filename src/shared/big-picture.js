// The Big picture: an optional long goal. A picture from the gallery is covered with about a hundred tiles,
// completed puzzles and new levels open them, a finished picture goes to the album. Pure logic.

import { mulberry32 } from './rng.js';

export const TILES_PER_LEVEL = 5;
const PIECES_PER_TILE = 50;
const ALBUM_MAX = 500, BANK_MAX = 2000;
const ID_RE = /^[a-z0-9_-]{1,64}$/i;
const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v)) || 0));
const text = (v) => String(v || '').trim().slice(0, 80);

/** What happens when a picture is finished: wait for the player, or take a random one. */
export const BIG_NEXT = [['ask', 'I choose it'], ['gallery', 'Random from the gallery'], ['boards', 'Random from art boards']];

export function sanitizeBig(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const c = r.cur;
  let cur = null;
  if (c && ID_RE.test(c.itemId || '')) {
    const cols = int(c.cols, 2, 40), rows = int(c.rows, 2, 40);
    cur = {
      itemId: c.itemId, name: text(c.name), w: int(c.w, 1, 1e5), h: int(c.h, 1, 1e5), cols, rows, seed: int(c.seed, 1, 2 ** 31 - 1),
      open: int(c.open, 0, cols * rows), seen: int(c.seen, 0, cols * rows), secret: !!c.secret,
      puzzles: int(c.puzzles, 0, 1e6), startedAt: int(c.startedAt, 0, 1e14), doneAt: int(c.doneAt, 0, 1e14),
    };
  }
  return {
    on: r.on === true,
    next: BIG_NEXT.some(([id]) => id === r.next) ? r.next : 'ask',
    bank: int(r.bank, 0, BANK_MAX),   // opened tiles that wait for a picture
    carry: Math.max(0, Math.min(0.999, Number(r.carry) || 0)), // a small puzzle gives a part of a tile
    cur,
    album: (Array.isArray(r.album) ? r.album : []).filter((x) => x && ID_RE.test(x.itemId || '')).slice(-ALBUM_MAX)
      .map((x) => ({ itemId: x.itemId, name: text(x.name), startedAt: int(x.startedAt, 0, 1e14), doneAt: int(x.doneAt, 0, 1e14), puzzles: int(x.puzzles, 0, 1e6) })),
  };
}

export const bigTotal = (cur) => (cur ? cur.cols * cur.rows : 0);
export const tilesForPieces = (pieces) => Math.max(0, pieces | 0) / PIECES_PER_TILE;

/** Tiles in the order they open: always the same for one picture. */
export function tileOrder(cur) {
  const n = bigTotal(cur), out = Array.from({ length: n }, (_, i) => i), rnd = mulberry32(cur.seed);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Opens tiles; what does not fit waits for the next picture. */
export function addTiles(big, n, now = Date.now()) {
  let left = Math.max(0, n | 0), gained = 0, done = false;
  const c = big.cur;
  if (c && !c.doneAt) {
    gained = Math.min(left, bigTotal(c) - c.open);
    c.open += gained;
    left -= gained;
    if (c.open >= bigTotal(c)) {
      done = true;
      c.doneAt = now;
      c.secret = false;
      big.album.push({ itemId: c.itemId, name: c.name, startedAt: c.startedAt, doneAt: now, puzzles: c.puzzles });
      if (big.album.length > ALBUM_MAX) big.album.shift();
    }
  }
  big.bank = Math.min(BANK_MAX, big.bank + left);
  return { gained, banked: left, open: c?.open || 0, total: bigTotal(c), done };
}

/** Starts a new picture. Tiles of an unfinished one are not lost, they move to the new one. */
export function startBig(big, item, { now = Date.now(), rnd = Math.random, secret = false } = {}) {
  const w = item.width || 1, h = item.height || 1;
  const cols = Math.max(5, Math.min(20, Math.round(Math.sqrt(100 * (w / h)))));
  const rows = Math.max(5, Math.min(20, Math.round(100 / cols)));
  const ready = big.bank + (big.cur && !big.cur.doneAt ? big.cur.open : 0);
  const puzzles = big.cur && !big.cur.doneAt ? big.cur.puzzles : 0;
  big.cur = {
    itemId: item.id, name: text(item.name), w, h, cols, rows, seed: 1 + Math.floor(rnd() * (2 ** 31 - 2)),
    open: 0, seen: 0, secret: !!secret, puzzles, startedAt: now, doneAt: 0,
  };
  big.bank = 0;
  return addTiles(big, ready, now);
}

/** A completed puzzle and new levels. Returns null when nothing has changed on the screen. */
export function growBig(big, { pieces = 0, levels = 0 }, now = Date.now()) {
  if (!big?.on || (!pieces && !levels)) return null;
  const sum = big.carry + tilesForPieces(pieces) + Math.max(0, levels) * TILES_PER_LEVEL + 1e-9;
  const n = Math.floor(sum);
  big.carry = Math.max(0, sum - n - 1e-9);
  if (pieces && big.cur && !big.cur.doneAt) big.cur.puzzles++;
  return n ? { ...addTiles(big, n, now), tiles: n } : null;
}
