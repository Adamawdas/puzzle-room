// Random pictures from the player's own gallery: what may be taken and what goes first. Pure logic.
// The wishes are kept in the profile next to those for art boards (`profile.roll.gal`).

import { filterAndSortGallery, isGalleryItemUsed, isVideoMime } from './gallery-logic.js';

export const ROLL_SHAPES = [['any', 'Any shape'], ['wide', 'Wide'], ['tall', 'Tall'], ['square', 'Square']];
export const ROLL_SIZES = [[0, 'Any size'], [1000, '1000+ px'], [1600, '1600+ px'], [2400, '2400+ px']];
export const GAL_USED = [['first', 'Unused first'], ['only', 'Only unused'], ['any', 'All alike']];
export const GAL_KINDS = [['any', 'Everything'], ['image', 'Pictures'], ['video', 'Videos']];

export const oneOf = (v, list, def) => (list.some(([id]) => id === v) ? v : def);

/** Shape and size of a picture; an unknown size fits everything. */
export function fitsShape(w, h, { shape, minSide }) {
  if (!w || !h) return true;
  if (minSide && Math.max(w, h) < minSide) return false;
  const a = w / h;
  return !(shape === 'wide' && a < 1.2 || shape === 'tall' && a > 0.84 || shape === 'square' && (a < 0.8 || a > 1.25));
}

export function sanitizeGalleryRoll(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    search: String(r.search ?? '').slice(0, 300),
    packId: typeof r.packId === 'string' && r.packId ? r.packId.slice(0, 64) : 'all', // 'all' | 'none' | id
    used: oneOf(r.used, GAL_USED, 'first'),
    kind: oneOf(r.kind, GAL_KINDS, 'any'),
    rating: ['any', 'sfw', 'nsfw', 'nsfl'].includes(r.rating) ? r.rating : 'any',
    shape: oneOf(r.shape, ROLL_SHAPES, 'any'),
    minSide: oneOf(Number(r.minSide), ROLL_SIZES, 0),
  };
}

/**
 * Gallery items that fit the wishes. `view` brings the rules for sensitive pictures (hidden ones are never taken),
 * `stills` leaves videos out.
 */
export function galleryRollPool(items, raw, { packs = [], view = {}, stills = false } = {}) {
  const cfg = sanitizeGalleryRoll(raw);
  const packId = cfg.packId === 'none' || packs.some((p) => p.id === cfg.packId) ? cfg.packId : 'all'; // a deleted pack
  const { nsfwMode, nsflMode, safeMode } = view;
  const list = filterAndSortGallery(items, {
    ...(nsfwMode ? { nsfwMode } : {}), ...(nsflMode ? { nsflMode } : {}), safeMode: !!safeMode,
    search: cfg.search, packId, showUsed: cfg.used !== 'only', onlyRating: cfg.rating === 'any' ? 'all' : cfg.rating,
  }, packs);
  return list.filter((x) => {
    const video = !!(x.isVideo || isVideoMime(x.mime));
    if (video ? stills || cfg.kind === 'image' : cfg.kind === 'video' && !stills) return false;
    return fitsShape(x.width, x.height, cfg);
  });
}

/** Up to `n` different items at random. With "Unused first" used ones come only when the others have run out. */
export function drawItems(pool, n, used = 'first', rnd = Math.random) {
  return pool.map((x) => [used === 'first' && isGalleryItemUsed(x) ? 1 : 0, rnd(), x])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, n).map((x) => x[2]);
}
