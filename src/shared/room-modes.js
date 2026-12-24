// Optional challenge modes of a room: Sticky, Rot and hidden names. Pure rules, used by the room engine and by the screen.

import { makeRng } from './rng.js';

/** Sticky: this many pieces can be in hand until one of them is joined. */
export const STICKY_MAX = 2;
/** Two pieces may have no free neighbour (it is deep in a heap), so after this time they can be let go. */
export const STICKY_FREE_MS = 60_000;
/** Rot: a piece loses its picture in this much play time after the last join. Pauses do not count. */
export const ROT_MS = 10 * 60_000;

/** How rotten a part is, 0..1. `fresh` is the play time of its last join, `rotAt` the moment the mode was switched on. */
export function rotLevel(state, g) {
  if (!state.options?.rot || state.stats?.completedAt) return 0;
  const age = (state.stats?.activeMs || 0) - Math.max(g.fresh || 0, state.options.rotAt || 0);
  return Math.max(0, Math.min(1, age / ROT_MS));
}

/** Rewards need a mode that was on almost from the start (the first tenth of the play time), not switched on for the last piece. */
export function modeCounts(state, key) {
  const o = state.options || {};
  return !!o[key] && (o[key + 'At'] || 0) <= (state.stats?.activeMs || 0) * 0.1;
}

const ADJ = ['Quiet', 'Brave', 'Sleepy', 'Clever', 'Merry', 'Shy', 'Swift', 'Lucky', 'Curious', 'Gentle', 'Grumpy', 'Mighty'];
const WHO = ['Fox', 'Owl', 'Otter', 'Badger', 'Heron', 'Lynx', 'Hedgehog', 'Raven', 'Panda', 'Moth', 'Seal', 'Wolf', 'Hare', 'Crab', 'Koala', 'Newt', 'Yak', 'Toad'];
const COLORS = ['#e0a030', '#52c480', '#4da6ff', '#b47cff', '#ff7d6e', '#3cc8c8', '#ff8fc7', '#a3c244', '#c89b6d', '#8f9bff'];
/** The name of a player in a room with hidden names. The same player gets the same one, so points and rights stay. */
export function aliasOf(roomId, name) {
  const rng = makeRng(`alias:${roomId}:${String(name).trim().toLowerCase()}`);
  return { name: `${ADJ[rng.int(0, ADJ.length - 1)]} ${WHO[rng.int(0, WHO.length - 1)]}`, color: COLORS[rng.int(0, COLORS.length - 1)] };
}
