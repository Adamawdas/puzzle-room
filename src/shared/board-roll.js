// Random pictures from art boards and museums: what to look for, how good it must be, what to leave out.
// Pure logic: the caller gives a search function (platform.galleryBooruSearch).

import { BOORU_SITES } from './booru.js';
import { ROLL_SHAPES, ROLL_SIZES, fitsShape, oneOf, sanitizeGalleryRoll } from './gallery-roll.js';

export { ROLL_SHAPES, ROLL_SIZES };

/** What "good", "great" and "best" mean on each board: the same picture gets very different scores. */
export const SCORE_STEPS = {
  danbooru: [20, 50, 120], safebooru: [2, 4, 8], yandere: [20, 45, 100], konachan: [30, 90, 200],
  e621: [50, 200, 600], e926: [50, 200, 500], gelbooru: [10, 40, 100], rule34: [50, 200, 600],
};
export const ROLL_QUALITY = [['any', 'Any'], ['good', 'Good'], ['great', 'Great'], ['best', 'Best only']];

/** Ready-made exclusions: things that make a poor puzzle. */
export const ROLL_SKIPS = [
  { id: 'ai',     name: 'AI pictures',         tags: ['ai_generated', 'ai-generated', 'ai_assisted', 'ai-assisted', 'stable_diffusion', 'novelai'] },
  { id: 'comic',  name: 'Comics and text',     tags: ['comic', '4koma', 'text_focus', 'manga', 'speech_bubble', 'dialogue', 'text'] },
  { id: 'sketch', name: 'Sketches',            tags: ['sketch', 'lineart', 'unfinished', 'monochrome', 'greyscale', 'spot_color'] },
  { id: 'plain',  name: 'Empty backgrounds',   tags: ['simple_background', 'white_background', 'grey_background', 'transparent_background', 'transparent', 'black_background'] },
  { id: 'lowres', name: 'Low quality scans',   tags: ['lowres', 'meta:lowres', 'jpeg_artifacts', 'blurry', 'scan_artifacts', 'bad_anatomy', 'duplicate'] },
  { id: 'gore',   name: 'Gore and dirt',       tags: ['gore', 'guro', 'scat', 'blood', 'vore', 'watersports', 'nightmare_fuel'] },
];

const BASE = {
  sites: ['danbooru'], tags: '', exclude: '', skips: ['ai', 'comic', 'sketch', 'plain', 'lowres', 'gore'],
  quality: 'good', rating: 'sfw', shape: 'any', minSide: 1000,
};
export const ROLL_PRESETS = [
  { id: 'best',      icon: 'star',    name: 'Best of the boards', cfg: { sites: ['danbooru', 'yandere', 'konachan', 'safebooru'], quality: 'great' } },
  { id: 'views',     icon: 'image',   name: 'Views and cities',   cfg: { sites: ['danbooru', 'safebooru', 'konachan'], tags: 'scenery, landscape, cityscape, night_sky, forest, ocean' } },
  { id: 'wallpaper', icon: 'expand',  name: 'Wallpapers',         cfg: { sites: ['konachan', 'yandere'], shape: 'wide', minSide: 1600 } },
  { id: 'museum',    icon: 'frame',   name: 'Museum walk',        cfg: { sites: ['cma', 'met', 'wikimedia'], tags: 'landscape, seascape, garden, still life, village, mountains, winter', skips: [], quality: 'any' } },
  { id: 'space',     icon: 'sparkle', name: 'Deep space',              cfg: { sites: ['nasa'], tags: 'nebula, galaxy, aurora, saturn, jupiter, earth', skips: [], quality: 'any' } },
  { id: 'furry',     icon: 'heart',   name: 'Fluffy',             cfg: { sites: ['e926', 'e621'], quality: 'great' } },
  { id: 'spicy',     icon: 'color',    name: 'Spicy pictures',              cfg: { sites: ['danbooru', 'e621', 'rule34', 'gelbooru'], rating: 'nsfw', quality: 'great' } },
].map((p) => ({ ...p, cfg: { ...BASE, ...p.cfg } }));

const SITE = new Map(BOORU_SITES.map((s) => [s.id, s]));

export function sanitizeRoll(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const sites = (Array.isArray(r.sites) ? r.sites : BASE.sites).filter((s) => SITE.has(s));
  return {
    sites: [...new Set(sites)],
    tags: String(r.tags ?? '').slice(0, 600),
    exclude: String(r.exclude ?? '').slice(0, 600),
    skips: (Array.isArray(r.skips) ? r.skips : BASE.skips).filter((s) => ROLL_SKIPS.some((x) => x.id === s)),
    quality: oneOf(r.quality, ROLL_QUALITY, BASE.quality),
    rating: ['sfw', 'nsfw', 'any'].includes(r.rating) ? r.rating : 'sfw',
    shape: oneOf(r.shape, ROLL_SHAPES, 'any'),
    minSide: oneOf(Number(r.minSide), ROLL_SIZES, 1000),
  };
}
const own = (list) => (Array.isArray(list) ? list : []);
export const sanitizeOwnPresets = (list) => own(list).filter((p) => p && typeof p.name === 'string' && p.name.trim()).slice(0, 30)
  .map((p, i) => ({ id: String(p.id || 'own_' + i).slice(0, 40), name: p.name.trim().slice(0, 40), cfg: sanitizeRoll(p.cfg) }));

/** What a profile keeps: the last wishes (null: never used), the player's own sets and the wishes for the own gallery. */
export const sanitizeRollData = (raw) => ({
  cfg: raw?.cfg ? sanitizeRoll(raw.cfg) : null, presets: sanitizeOwnPresets(raw?.presets), gal: sanitizeGalleryRoll(raw?.gal),
});

/** "a b, c" means: either a and b together, or c. */
export const rollThemes = (tags) => String(tags || '').split(/[,\n]+/).map((x) => x.trim()).filter(Boolean);
export const minScoreOf = (site, quality) => SCORE_STEPS[site]?.[['good', 'great', 'best'].indexOf(quality)] || 0;
/** Only-safe sources have nothing for an nsfw roll. */
const ONLY_SAFE = new Set(['safebooru', 'e926', ...BOORU_SITES.filter((s) => s.group === 'museum').map((s) => s.id)]);
const RATING_TERM = { e621: 's', yandere: 's', konachan: 's', gelbooru: 'general' };

/** One search request for a board. Everything it cannot express is checked on the answer by `fits`. */
export function rollQuery(site, cfg, rnd = Math.random) {
  const themes = rollThemes(cfg.tags);
  const theme = themes.length ? themes[Math.floor(rnd() * themes.length)] : '';
  if (SITE.get(site)?.group === 'museum') {
    // museums cannot shuffle: take a random page of an ordinary search
    return { site, tags: (theme || 'landscape').replace(/_/g, ' '), page: 1 + Math.floor(rnd() * 5), limit: site === 'met' ? 12 : 40 };
  }
  const min = minScoreOf(site, cfg.quality);
  const terms = theme ? theme.split(/\s+/) : [];
  // Danbooru cannot shuffle the whole archive, but gives a random handful of it
  terms.push(site === 'danbooru' && !terms.length ? 'random:100' : 'order:random');
  if (min) terms.push(site === 'yandere' || site === 'konachan' ? `score:${min}..` : `score:>=${min}`);
  const safe = RATING_TERM[site];
  if (safe && cfg.rating !== 'any') terms.push(`${cfg.rating === 'nsfw' ? '-' : ''}rating:${safe}`);
  return { site, tags: terms.join(' '), page: 1, limit: 100 };
}

const skipSet = (cfg) => new Set([
  ...cfg.skips.flatMap((id) => ROLL_SKIPS.find((x) => x.id === id).tags),
  ...cfg.exclude.toLowerCase().split(/[\s,]+/).map((x) => x.replace(/^-+/, '')).filter(Boolean),
]);

/** Does the post fit the wishes? */
export function fitsRoll(post, cfg, banned = skipSet(cfg)) {
  if (!post?.imageUrl || post.isVideo || post.ext === 'gif') return false;
  if (cfg.rating === 'sfw' && post.rating !== 'sfw') return false;
  if (cfg.rating === 'nsfw' && post.rating === 'sfw') return false;
  if (post.tags.some((x) => banned.has(x))) return false;
  const min = minScoreOf(post.site, cfg.quality);
  if (min && (post.score || 0) < min) return false;
  return fitsShape(post.width, post.height, cfg); // NASA and The Met do not tell the size
}

/** Boards this roll can really use: with a key where one is needed, and with pictures of the wanted rating. */
export function rollSites(cfg, creds = {}) {
  return cfg.sites.filter((s) => (!SITE.get(s).needsKey || creds[s]?.apiKey) && !(cfg.rating === 'nsfw' && ONLY_SAFE.has(s)));
}

/**
 * Rolls one picture. `seen` is a Set of `site:id` that were already offered; `pools` keeps the rest of the last
 * answers, so that rolling again does not ask the board every time (give a new Map when the wishes change).
 * Returns { post, note }: when nothing was found, `note` explains why.
 */
export async function rollPost(search, rawCfg, { creds = {}, seen = new Set(), pools = new Map(), rnd = Math.random, tries = 6, stop = () => false } = {}) {
  const cfg = sanitizeRoll(rawCfg);
  const sites = rollSites(cfg, creds);
  if (!cfg.sites.length) return { post: null, note: 'Choose at least one source' };
  if (!sites.length) return { post: null, note: 'The chosen sources need an API key or have no pictures with this rating' };
  const banned = skipSet(cfg);
  let note = '';
  for (let i = 0, at = Math.floor(rnd() * sites.length); i < tries && !stop(); i++, at++) {
    const site = sites[at % sites.length];
    const query = rollQuery(site, cfg, rnd), key = `${site} ${query.tags}`;
    let good = (pools.get(key) || []).filter((p) => !seen.has(`${p.site}:${p.id}`));
    if (!good.length) {
      try {
        const { posts } = await search({ ...query, quiet: true, credentials: creds[site] || null });
        good = posts.filter((p) => !p.inGallery && !seen.has(`${p.site}:${p.id}`) && fitsRoll(p, cfg, banned));
      } catch (e) { note = e.message; continue; }
    }
    if (!good.length) continue;
    const post = good[Math.floor(rnd() * good.length)];
    seen.add(`${post.site}:${post.id}`);
    pools.set(key, good.slice(0, 12)); // a few from one answer, then a fresh handful
    return { post, note: '' };
  }
  return { post: null, note: note || 'Nothing fits these wishes. Try other tags or lower the quality' };
}
