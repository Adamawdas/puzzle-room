// Content rules in one place (pure logic). Other modules only import the checks from here.

import { hashSeed } from './rng.js';

// ---------- After Dark is hidden until the owner of the profile opens it ----------
// While closed the game is plain: no ratings, no rated rooms or pictures, no downloads, no online browser.
// Only fingerprints of the code are kept here. Never write the code itself in the sources, tests or documents.
const GATE = [579372015, 1528733285];
export function isAfterDarkCode(text) {
  const s = String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  return hashSeed('gate:' + s) === GATE[0] && hashSeed(s + ':gate') === GATE[1];
}

/** Is After Dark open in this profile? Closed by default, also in profiles made before the gate. */
export const afterDarkOpen = (profile) => profile?.afterDark === true;

// These need pictures from the online sources, which are closed too
const ONLINE = /^(booru|museum)_/;
// These need more achievements than a closed profile has, so they would give the rest away
const TOO_MANY = new Set(['ach_400', 'ach_450', 'ach_500', 'ach_550']);
/** While closed such an achievement is neither shown nor given. Counters keep running, so opening gives everything earned. */
export const achHidden = (a, profile) => !afterDarkOpen(profile) && !!a && (a.cat === 'after_dark' || a.cat === 'art' || ONLINE.test(a.id) || TOO_MANY.has(a.id));

/** Rooms and pictures a closed profile may see: only those rated as regular ones. The rest stays on the disk. */
export const shownItems = (list, profile, ratingOf) => (afterDarkOpen(profile) ? list : (list || []).filter((x) => (ratingOf(x) || 'sfw') === 'sfw'));
