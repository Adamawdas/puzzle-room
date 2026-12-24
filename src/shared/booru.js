// Art-board ("booru") downloads and tag lookup, shared by the desktop and Android backends.
// Supports e621, Gelbooru, Danbooru, Rule34, Safebooru, e926, Yande.re and Konachan
// with optional rating filter (any / sfw / nsfw) and optional per-site API credentials.
// Zero Node/DOM dependencies: the caller passes in how to fetch things and where to store them.

import {
  sanitizeGalleryTags, sanitizeBooruTags, setBooruInfo, areBooruTagsCut, inferRatingFromTags, GALLERY_FILE_EXTS,
} from './gallery-logic.js';

const enc = encodeURIComponent;

function appendKeyParams(url, cred) {
  if (!cred?.apiKey) return url;
  const sep = url.includes('?') ? '&' : '?';
  let q = `${sep}api_key=${enc(cred.apiKey)}`;
  if (cred.userId) q += `&user_id=${enc(cred.userId)}`;
  return url + q;
}

/** Reads the `&api_key=...&user_id=...` line that Gelbooru and Rule34 show in the account options. */
export function parseBooruCredentials(text) {
  const s = String(text || '').trim();
  if (!/(?:^|[?&])api_key=/.test(s)) return null;
  const p = new URLSearchParams(s.slice(s.indexOf('?') + 1));
  return { apiKey: (p.get('api_key') || '').trim(), userId: (p.get('user_id') || '').trim() };
}

export function authHeaderForSite(site, cred) {
  if (!cred?.login || !cred?.apiKey) return '';
  if (site === 'e621' || site === 'e926' || site === 'danbooru') {
    const raw = `${cred.login}:${cred.apiKey}`;
    if (typeof btoa === 'function') return 'Basic ' + btoa(raw);
    if (typeof Buffer !== 'undefined') return 'Basic ' + Buffer.from(raw, 'utf8').toString('base64');
  }
  return '';
}

const SITES = {
  e621: {
    name: 'e621', desc: 'Full archive, animations & rich tags',
    hosts: ['e621.net', 'e6ai.net', 'static1.e621.net'],
    safe: ['s'],
    search: (tags, limit, page) => `https://e621.net/posts.json?tags=${enc(tags)}&limit=${limit}&page=${page}`,
    post: (id) => `https://e621.net/posts/${id}.json`,
    postId: (u) => u.pathname.match(/\/posts\/(\d+)/)?.[1],
    maxTerms: 40, pause: 650,
  },
  gelbooru: {
    name: 'Gelbooru', desc: 'Huge anime/art archive (needs a free API key)',
    needsKey: true, colonSort: true,
    hosts: ['gelbooru.com'],
    safe: ['general', 'safe'],
    search: (tags, limit, page, cred) => appendKeyParams(`https://gelbooru.com/index.php?page=dapi&s=post&q=index&json=1&tags=${enc(tags)}&limit=${limit}&pid=${page - 1}`, cred),
    post: (id, cred) => appendKeyParams(`https://gelbooru.com/index.php?page=dapi&s=post&q=index&json=1&id=${id}`, cred),
    postId: (u) => u.searchParams.get('id'),
    maxTerms: 40, pause: 250,
  },
  danbooru: {
    name: 'Danbooru', desc: 'Curated illustrations & detailed tags',
    hosts: ['danbooru.donmai.us', 'cdn.donmai.us', 'safebooru.donmai.us'],
    safe: ['g'],
    search: (tags, limit, page) => `https://danbooru.donmai.us/posts.json?tags=${enc(tags)}&limit=${limit}&page=${page}`,
    post: (id) => `https://danbooru.donmai.us/posts/${id}.json`,
    postId: (u) => u.pathname.match(/\/posts\/(\d+)/)?.[1],
    maxTerms: 2, freeTerm: /^(?:order|random|limit):/i, pause: 250, // these do not count towards its limit of two tags
  },
  rule34: {
    name: 'Rule34', desc: 'Large adult archive (needs a free API key)',
    needsKey: true, colonSort: true,
    hosts: ['rule34.xxx', 'api.rule34.xxx'],
    safe: ['safe', 'general'],
    search: (tags, limit, page, cred) => appendKeyParams(`https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&json=1&tags=${enc(tags)}&limit=${limit}&pid=${page - 1}`, cred),
    post: (id, cred) => appendKeyParams(`https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&json=1&id=${id}`, cred),
    postId: (u) => u.searchParams.get('id'),
    maxTerms: 40, pause: 250,
  },
  safebooru: {
    name: 'Safebooru', desc: 'Safe-for-work anime & art',
    colonSort: true,
    hosts: ['safebooru.org'],
    safe: ['safe', 'general'],
    search: (tags, limit, page) => `https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&tags=${enc(tags)}&limit=${limit}&pid=${page - 1}`,
    post: (id) => `https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&id=${id}`,
    postId: (u) => u.searchParams.get('id'),
    maxTerms: 20, pause: 150,
  },
  e926: {
    name: 'e926', desc: 'Safe-for-work e621 mirror',
    hosts: ['e926.net', 'static1.e926.net'],
    safe: ['s'],
    search: (tags, limit, page) => `https://e926.net/posts.json?tags=${enc(tags)}&limit=${limit}&page=${page}`,
    post: (id) => `https://e926.net/posts/${id}.json`,
    postId: (u) => u.pathname.match(/\/posts\/(\d+)/)?.[1],
    maxTerms: 40, pause: 600,
  },
  yandere: {
    name: 'Yande.re', desc: 'High-res anime art & scans',
    hosts: ['yande.re'],
    safe: ['s'],
    search: (tags, limit, page) => `https://yande.re/post.json?tags=${enc(tags)}&limit=${limit}&page=${page}`,
    post: (id) => `https://yande.re/post.json?tags=${enc('id:' + id)}`,
    postId: (u) => u.pathname.match(/\/post\/show\/(\d+)/)?.[1],
    maxTerms: 6, pause: 250,
  },
  konachan: {
    name: 'Konachan', desc: 'High-res wallpapers',
    hosts: ['konachan.com', 'konachan.net'],
    safe: ['s'],
    search: (tags, limit, page) => `https://konachan.com/post.json?tags=${enc(tags)}&limit=${limit}&page=${page}`,
    post: (id) => `https://konachan.com/post.json?tags=${enc('id:' + id)}`,
    postId: (u) => u.pathname.match(/\/post\/show\/(\d+)/)?.[1],
    maxTerms: 6, pause: 250,
  },
  // Open-access Fine Art Museums & Public Domain Galleries (free, no API key required)
  cma: {
    name: 'Cleveland Museum of Art', desc: 'Open Access CC0 paintings & fine art (free, HD)',
    group: 'museum', noAuth: true, noMd5: true, pageSize: 50,
    hosts: ['clevelandart.org', 'openaccess-api.clevelandart.org', 'openaccess-cdn.clevelandart.org'],
    safe: ['s'],
    search: (q, limit, page) => `https://openaccess-api.clevelandart.org/api/artworks/?q=${enc(q)}&has_image=1&cc0=1&limit=${Math.min(50, limit)}&skip=${(page - 1) * Math.min(50, limit)}`,
    post: (id) => `https://openaccess-api.clevelandart.org/api/artworks/${id}`,
    postId: (u) => u.pathname.match(/\/artworks\/(\d+)/)?.[1],
    maxTerms: 20, pause: 180,
  },
  met: {
    name: 'Metropolitan Museum', desc: 'Open Access masterpieces from The Met (free, high-res)',
    group: 'museum', noAuth: true, noMd5: true, twoStep: true, pageSize: 25,
    hosts: ['metmuseum.org', 'www.metmuseum.org', 'collectionapi.metmuseum.org', 'images.metmuseum.org'],
    safe: ['s'],
    search: (q, limit, page) => `https://collectionapi.metmuseum.org/public/collection/v1.1/search?hasImages=true&q=${enc(q)}&limit=${Math.min(25, limit)}&offset=${(page - 1) * Math.min(25, limit)}`,
    post: (id) => `https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`,
    postId: (u) => u.pathname.match(/\/(?:search|objects)\/(\d+)/)?.[1],
    maxTerms: 20, pause: 150,
  },
  nasa: {
    name: 'NASA Space Library', desc: 'Hubble, Webb nebulae, planets & Earth from space (free, HD)',
    group: 'museum', noAuth: true, noMd5: true, pageSize: 50,
    hosts: ['images.nasa.gov', 'images-api.nasa.gov', 'images-assets.nasa.gov'],
    safe: ['s'],
    search: (q, limit, page) => `https://images-api.nasa.gov/search?q=${enc(q)}&media_type=image&page=${page}&page_size=${Math.min(50, limit)}`,
    post: (id) => `https://images-api.nasa.gov/search?nasa_id=${enc(id)}&media_type=image`,
    postId: () => null,
    maxTerms: 20, pause: 180,
  },
  wikimedia: {
    name: 'Wikimedia Commons', desc: 'Classic paintings, landscapes & castles (free)',
    group: 'museum', noAuth: true, noMd5: true, pageSize: 40,
    hosts: ['commons.wikimedia.org', 'upload.wikimedia.org'],
    safe: ['s'],
    search: (q, limit, page) => `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrsearch=${enc(q)}&gsrlimit=${Math.min(50, limit)}&gsroffset=${(page - 1) * Math.min(50, limit)}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=2200`,
    post: (id) => `https://commons.wikimedia.org/w/api.php?action=query&format=json&pageids=${id}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=2200`,
    postId: (u) => u.searchParams.get('curid'),
    maxTerms: 20, pause: 250,
  },
};

export const BOORU_SITES = Object.entries(SITES).map(([id, s]) => ({
  id, name: s.name, desc: s.desc, group: s.group || 'booru', noAuth: !!s.noAuth, needsKey: !!s.needsKey,
}));
export const BOORU_DEFAULT_SITE = 'e621';
export const BOORU_MAX_LIMIT = 1000;

const hostIs = (host, base) => host === base || host.endsWith('.' + base);
const isMd5 = (s) => typeof s === 'string' && /^[0-9a-f]{32}$/.test(s);
const VIDEO_EXTS = ['mp4', 'm4v', 'webm', 'mov', 'ogv'];

export function isRefusedHost() { return false; }

export function isBooruSite(id) { return typeof id === 'string' && Object.hasOwn(SITES, id); }

/** True when the board's rating value represents its safe/general category. */
export function isSafeBooruRating(site, rating) {
  if (!isBooruSite(site) || typeof rating !== 'string') return false;
  return SITES[site].safe.includes(rating.trim().toLowerCase());
}

/** Normalizes a board rating + tags into gallery content rating: 'sfw' | 'nsfw' | 'nsfl'. */
export function normalizeBooruRating(site, rawRating, tags = []) {
  const fromTags = inferRatingFromTags(tags);
  if (fromTags === 'nsfl') return 'nsfl';
  const r = typeof rawRating === 'string' ? rawRating.trim().toLowerCase() : '';
  if (!r) return fromTags;
  if (isSafeBooruRating(site, r)) return fromTags === 'nsfw' ? 'nsfw' : 'sfw';
  if (['e', 'explicit', 'q', 'questionable', 's', 'sensitive', 'nsfw'].includes(r)) return 'nsfw';
  return fromTags;
}

// Maps museum metadata phrases (artist, style, medium, subjects, Wikimedia categories) to clean Booru-compatible tags
const MUSEUM_KEYWORD_TAGS = [
  [/leonardo\s+da\s+vinci|da\s+vinci|mona\s+lisa/i, 'leonardo_da_vinci'],
  [/van\s+gogh/i, 'vincent_van_gogh'],
  [/starry\s+night/i, 'starry_night'],
  [/claude\s+monet|\bmonet\b/i, 'claude_monet'],
  [/water\s+lilies/i, 'water_lilies'],
  [/renoir/i, 'pierre-auguste_renoir'],
  [/hokusai/i, 'katsushika_hokusai'],
  [/hiroshige/i, 'utagawa_hiroshige'],
  [/ukiyo[- ]?e|woodblock/i, 'ukiyo-e'],
  [/alphonse\s+mucha|\bmucha\b/i, 'alphonse_mucha'],
  [/gustav\s+klimt|\bklimt\b/i, 'gustav_klimt'],
  [/art\s+nouveau/i, 'art_nouveau'],
  [/salvador\s+dal[ií]|\bdal[ií]\b/i, 'salvador_dali'],
  [/magritte/i, 'rene_magritte'],
  [/surreal/i, 'surrealism'],
  [/vermeer/i, 'johannes_vermeer'],
  [/rembrandt/i, 'rembrandt'],
  [/baroque/i, 'baroque'],
  [/botticelli/i, 'sandro_botticelli'],
  [/michelangelo/i, 'michelangelo'],
  [/raphael/i, 'raphael'],
  [/caravaggio/i, 'caravaggio'],
  [/renaissance/i, 'renaissance'],
  [/edvard\s+munch|\bmunch\b/i, 'edvard_munch'],
  [/goya/i, 'francisco_goya'],
  [/expressionis/i, 'expressionism'],
  [/impressionis/i, 'impressionism'],
  [/picasso/i, 'pablo_picasso'],
  [/kandinsky/i, 'wassily_kandinsky'],
  [/mondrian/i, 'piet_mondrian'],
  [/cubis/i, 'cubism'],
  [/beksinsk/i, 'zdzislaw_beksinski'],
  [/bosch/i, 'hieronymus_bosch'],
  [/aivazovsky/i, 'ivan_aivazovsky'],
  [/caspar\s+david\s+friedrich/i, 'caspar_david_friedrich'],
  [/turner/i, 'j._m._w._turner'],
  [/romanticis/i, 'romanticism'],
  [/oil\s+on\s+|oil\s+paint/i, 'oil_painting_(medium)'],
  [/watercolou?r/i, 'watercolor_(medium)'],
  [/gouache/i, 'gouache_(medium)'],
  [/pastel/i, 'pastel_(medium)'],
  [/stained\s+glass/i, 'stained_glass'],
  [/mosaic/i, 'mosaic'],
  [/tapestry/i, 'tapestry'],
  [/fresco/i, 'fresco'],
  [/painting|canvas|drawing|etching|engraving/i, 'traditional_media'],
  [/landscape|scenery|countryside|valley/i, 'landscape'],
  [/mountain|alps|peak|fuji|volcano/i, 'mountains'],
  [/forest|woods|trees|jungle/i, 'forest'],
  [/seascape|ocean|waves|beach|lighthouse|coast/i, 'ocean'],
  [/river|lake|waterfall|pond/i, 'river'],
  [/flower|rose|sunflower|lotus|garden|sakura|blossom/i, 'flowers'],
  [/desert|dune|pyramid|oasis/i, 'desert'],
  [/snow|winter|glacier|aurora/i, 'snow'],
  [/autumn|fall\s+foliage|maple/i, 'autumn'],
  [/meadow|grassland|pastoral|hills/i, 'meadow'],
  [/cloud|sky|rainbow/i, 'clouds'],
  [/sunset|sunrise|twilight|dusk|dawn/i, 'sunset'],
  [/night|moon|starry|milky\s+way/i, 'starry_sky'],
  [/rain|storm|thunder|fog|mist/i, 'rain'],
  [/nebula|galaxy|cosmos|planet|hubble|james\s+webb|space/i, 'space'],
  [/cityscape|skyline|street|bridge/i, 'cityscape'],
  [/castle|cathedral|church|gothic|ruins|temple/i, 'castle'],
  [/shrine|torii|pagoda|kyoto/i, 'shrine'],
  [/venice|canal|village|windmill/i, 'european_architecture'],
  [/library|interior|bookshelf/i, 'library'],
  [/train|sailing\s+ship|ship|vessel|boat/i, 'sailing_ship'],
  [/still\s+life|fruit|wine|vase/i, 'still_life'],
  [/music|piano|violin|guitar|concert/i, 'music'],
  [/\bcats?\b|kitten|tiger|lion|leopard/i, 'cat'],
  [/\bdogs?\b|wolf|fox/i, 'dog'],
  [/\bbirds?\b|owl|eagle|swan|crane|raven/i, 'bird'],
  [/whale|dolphin|fish|koi|octopus/i, 'whale'],
  [/\bdeer\b|stag|horse|rabbit/i, 'deer'],
  [/butterfly|dragonfly/i, 'butterfly'],
  [/dragon|phoenix|mytholog/i, 'dragon'],
  [/portrait|self[- ]portrait/i, 'portrait'],
  [/engraving|etching|monochrome|charcoal|ink\s+wash|sumi/i, 'monochrome'],
  [/knight|samurai|armor|battle/i, 'knight'],
  [/\bmap\b|atlas|compass|globe|astrolog/i, 'map'],
];

function stripHtmlText(v) {
  return String(v || '').replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
}

function extractMuseumTags(fields = []) {
  const raw = ['fine_art'];
  const joined = fields.filter(Boolean).map(stripHtmlText).join(' | ');
  for (const [re, tag] of MUSEUM_KEYWORD_TAGS) {
    if (re.test(joined)) raw.push(tag);
  }
  for (const f of fields) {
    const clean = stripHtmlText(f);
    if (!clean || clean.length > 60) continue;
    const slug = clean.toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s_-]+/g, ' ')
      .trim().replace(/\s+/g, '_');
    if (slug.length >= 3 && slug.length <= 36 && !/^\d+$/.test(slug)) raw.push(slug);
  }
  return sanitizeGalleryTags(raw);
}

const isHttpUrl = (u) => typeof u === 'string' && /^https?:\/\//i.test(u);

export function booruPostKey(post) {
  if (!post || typeof post !== 'object') return '';
  return `${post.site || ''}:${post.id || post.md5 || post.imageUrl || ''}`;
}

function parseCmaPost(a) {
  if (!a || typeof a !== 'object' || !a.images) return null;
  const imageUrl = [a.images.print?.url, a.images.web?.url].find(isHttpUrl) || '';
  if (!imageUrl) return null;
  const thumbUrl = [a.images.web?.url, a.images.print?.url].find(isHttpUrl) || imageUrl;
  const ext = (imageUrl.match(/\.([a-z0-9]{2,5})(?:$|\?)/i)?.[1] || 'jpg').toLowerCase();
  const creators = Array.isArray(a.creators) ? a.creators.map((c) => c?.description).filter(Boolean) : [];
  const culture = Array.isArray(a.culture) ? a.culture : [a.culture];
  const tags = extractMuseumTags([
    ...creators, a.title, a.technique, a.type, a.department, ...culture,
  ]);
  return {
    id: a.id ? String(a.id) : '',
    site: 'cma',
    rating: 'sfw',
    safe: true,
    tags,
    source: typeof a.url === 'string' && a.url ? a.url : 'https://www.clevelandart.org/',
    imageUrl,
    previewUrl: thumbUrl,
    thumbUrl,
    width: Number(a.images.print?.width || a.images.web?.width) || 0,
    height: Number(a.images.print?.height || a.images.web?.height) || 0,
    title: stripHtmlText(a.title).slice(0, 140),
    artist: stripHtmlText(creators[0] || '').slice(0, 100),
    md5: '',
    ext: GALLERY_FILE_EXTS.has(ext) ? ext : 'jpg',
    isVideo: false,
  };
}

function parseNasaPost(item) {
  if (!item || typeof item !== 'object' || !Array.isArray(item.links)) return null;
  const meta = Array.isArray(item.data) ? item.data[0] : item.data;
  if (!meta) return null;
  const isImgUrl = (u) => isHttpUrl(u) && /\.(?:jpe?g|png|webp)(?:$|\?)/i.test(u);
  const canonical = item.links.find((l) => l.rel === 'canonical' && isImgUrl(l.href));
  const preview = item.links.find((l) => l.rel === 'preview' && isImgUrl(l.href));
  const medium = item.links.find((l) => l.render === 'image' && isImgUrl(l.href));
  const imageUrl = canonical?.href || medium?.href || preview?.href || '';
  if (!imageUrl) return null;
  const thumbUrl = preview?.href || medium?.href || imageUrl;
  const previewUrl = medium?.href || preview?.href || imageUrl;
  const extMatch = imageUrl.match(/\.([a-z0-9]{2,5})(?:$|\?)/i)?.[1]?.toLowerCase() || 'jpg';
  const ext = extMatch === 'jpeg' ? 'jpg' : extMatch;
  const kw = Array.isArray(meta.keywords) ? meta.keywords : [];
  const tags = sanitizeGalleryTags(['space', 'outer_space', ...extractMuseumTags([meta.title, meta.center, ...kw, String(meta.description || '').slice(0, 240)])]);
  const id = String(meta.nasa_id || '').replace(/[^a-z0-9_-]/gi, '') || '';
  return {
    id,
    site: 'nasa',
    rating: 'sfw',
    safe: true,
    tags,
    source: id ? `https://images.nasa.gov/details/${id}` : 'https://images.nasa.gov/',
    imageUrl,
    previewUrl,
    thumbUrl,
    width: 0,
    height: 0,
    title: stripHtmlText(meta.title).slice(0, 140),
    artist: stripHtmlText(meta.photographer || meta.center || 'NASA').slice(0, 100),
    md5: '',
    ext: GALLERY_FILE_EXTS.has(ext) ? ext : 'jpg',
    isVideo: false,
  };
}

function parseMetPost(obj) {
  if (!obj || typeof obj !== 'object' || !obj.objectID) return null;
  if (obj.isPublicDomain === false) return null;
  const imageUrl = [obj.primaryImage, obj.primaryImageSmall].find(isHttpUrl) || '';
  if (!imageUrl) return null;
  const thumbUrl = [obj.primaryImageSmall, obj.primaryImage].find(isHttpUrl) || imageUrl;
  const ext = (imageUrl.match(/\.([a-z0-9]{2,5})(?:$|\?)/i)?.[1] || 'jpg').toLowerCase();
  const tags = extractMuseumTags([
    obj.artistDisplayName, obj.medium, obj.classification, obj.department, obj.culture, obj.period, obj.title,
    ...(Array.isArray(obj.tags) ? obj.tags.map((t) => t?.term) : []),
  ]);
  return {
    id: String(obj.objectID),
    site: 'met',
    rating: 'sfw',
    safe: true,
    tags,
    source: typeof obj.objectURL === 'string' && obj.objectURL ? obj.objectURL : `https://www.metmuseum.org/art/collection/search/${obj.objectID}`,
    imageUrl,
    previewUrl: thumbUrl,
    thumbUrl,
    width: 0,
    height: 0,
    title: stripHtmlText(obj.title).slice(0, 140),
    artist: stripHtmlText(obj.artistDisplayName || obj.culture || '').slice(0, 100),
    md5: '',
    ext: GALLERY_FILE_EXTS.has(ext) ? ext : 'jpg',
    isVideo: false,
  };
}

function parseWikimediaPost(page) {
  if (!page || typeof page !== 'object' || !Array.isArray(page.imageinfo) || !page.imageinfo.length) return null;
  const ii = page.imageinfo[0];
  const rawUrl = (ii.thumburl && isHttpUrl(ii.thumburl)) ? ii.thumburl : (ii.url || '');
  if (!isHttpUrl(rawUrl)) return null;
  const extMatch = rawUrl.match(/\.([a-z0-9]{2,5})(?:$|\?)/i)?.[1]?.toLowerCase() || '';
  const ext = extMatch === 'jpeg' ? 'jpg' : extMatch;
  if (!GALLERY_FILE_EXTS.has(ext) || VIDEO_EXTS.includes(ext)) return null;
  const thumbUrl = /\/\d+px-[^/]+$/.test(rawUrl) ? rawUrl.replace(/\/\d+px-([^/]+)$/, '/480px-$1') : rawUrl;
  const meta = ii.extmetadata || {};
  const cats = String(meta.Categories?.value || '').split('|').slice(0, 12);
  const titleClean = String(page.title || '').replace(/^File:/i, '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_/g, ' ');
  const tags = extractMuseumTags([meta.Artist?.value, meta.ObjectName?.value, titleClean, ...cats]);
  return {
    id: page.pageid ? String(page.pageid) : '',
    site: 'wikimedia',
    rating: 'sfw',
    safe: true,
    tags,
    source: ii.descriptionurl || (page.pageid ? `https://commons.wikimedia.org/?curid=${page.pageid}` : 'https://commons.wikimedia.org/'),
    imageUrl: rawUrl,
    previewUrl: rawUrl,
    thumbUrl,
    width: Number(ii.width) || 0,
    height: Number(ii.height) || 0,
    title: stripHtmlText(titleClean).slice(0, 140),
    artist: stripHtmlText(meta.Artist?.value || '').slice(0, 100),
    md5: '',
    ext,
    isVideo: false,
  };
}

/** Normalizes one post of any supported board or museum. */
export function parseBooruPost(site, post) {
  if (!isBooruSite(site) || !post || typeof post !== 'object') return null;
  if (site === 'cma') return parseCmaPost(post);
  if (site === 'met') return parseMetPost(post);
  if (site === 'nasa') return parseNasaPost(post);
  if (site === 'wikimedia') return parseWikimediaPost(post);
  const raw = [];
  const push = (tk, isMeta = false) => {
    if (!tk || typeof tk !== 'string') return;
    if (/^(animated|animated_gif|animated_png|webm|mp4)$/.test(tk)) raw.push('meta:animated');
    else if (isMeta && /^(highres|absurdres|lowres)$/.test(tk)) raw.push('meta:' + tk);
    else raw.push(tk);
  };
  const words = (v) => (typeof v === 'string' ? v.split(/\s+/).filter(Boolean) : []);
  if (Array.isArray(post.tags)) for (const tk of post.tags) push(tk);
  else if (post.tags && typeof post.tags === 'object') {
    for (const [cat, list] of Object.entries(post.tags)) {
      if (cat === 'invalid' || !Array.isArray(list)) continue;
      for (const tk of list) push(tk, cat === 'meta');
    }
  }
  for (const tk of words(post.tag_string_meta)) push(tk, true);
  for (const f of ['tag_string_artist', 'tag_string_character', 'tag_string_copyright', 'tag_string_general', 'tags']) {
    for (const tk of words(post[f])) push(tk);
  }

  const plain = raw.map((x) => x.toLowerCase());
  const rating = normalizeBooruRating(site, post.rating, plain);
  const safe = rating === 'sfw' && isSafeBooruRating(site, post.rating);

  const src = typeof post.source === 'string' ? post.source : (Array.isArray(post.sources) ? post.sources[0] : '');
  const imageUrl = [
    post.files?.original?.url, post.files?.sample?.jpg, post.file?.url, post.file_url,
    post.large_file_url, post.sample?.url, post.sample_url,
  ].find(isHttpUrl) || '';
  const previewUrl = [
    post.sample?.url, post.sample_url, post.large_file_url, post.files?.sample?.jpg, imageUrl,
  ].find(isHttpUrl) || imageUrl;
  const thumbUrl = [
    post.preview?.url, post.preview_file_url, post.preview_url, post.files?.preview?.jpg, post.files?.preview?.url, previewUrl, imageUrl,
  ].find(isHttpUrl) || imageUrl;
  const md5 = String(post.files?.meta?.md5 || post.file?.md5 || post.md5 || post.hash || '').toLowerCase();
  const ext = String(post.files?.meta?.ext || post.file?.ext || post.file_ext
    || imageUrl.match(/\.([a-z0-9]{2,5})(?:$|\?)/i)?.[1] || '').toLowerCase();
  const artistTag = (Array.isArray(post.tags?.artist) && post.tags.artist[0])
    || words(post.tag_string_artist)[0] || '';
  return {
    id: post.id ? String(post.id) : '',
    site,
    rating,
    safe,
    tags: sanitizeBooruTags(raw),
    source: typeof src === 'string' ? src.trim().slice(0, 200) : '',
    imageUrl,
    previewUrl,
    thumbUrl,
    width: Number(post.files?.original?.width || post.file?.width || post.image_width || post.width) || 0,
    height: Number(post.files?.original?.height || post.file?.height || post.image_height || post.height) || 0,
    score: Number(post.stats?.score?.total ?? post.score?.total ?? post.score) || 0,
    title: post.id ? `#${post.id}` : '',
    artist: String(artistTag || '').replace(/_/g, ' ').slice(0, 80),
    md5: isMd5(md5) ? md5 : '',
    ext,
    isVideo: VIDEO_EXTS.includes(ext),
  };
}

/** Normalizes a JSON answer (list, {posts}, {post}, museum responses, or a single post). */
export function parseBooruPosts(site, data) {
  if (site === 'cma') {
    const list = Array.isArray(data?.data) ? data.data : (data?.data && typeof data.data === 'object' ? [data.data] : []);
    return list.map((p) => parseBooruPost('cma', p)).filter(Boolean);
  }
  if (site === 'met') {
    const list = Array.isArray(data) ? data : (data?.objectID ? [data] : []);
    return list.map((p) => parseBooruPost('met', p)).filter(Boolean);
  }
  if (site === 'nasa') {
    const items = Array.isArray(data?.collection?.items) ? data.collection.items : [];
    return items.map((p) => parseBooruPost('nasa', p)).filter(Boolean);
  }
  if (site === 'wikimedia') {
    const pages = data?.query?.pages && typeof data.query.pages === 'object' ? Object.values(data.query.pages) : [];
    return pages.map((p) => parseBooruPost('wikimedia', p)).filter(Boolean);
  }
  let list = [];
  if (Array.isArray(data)) list = data;
  else if (Array.isArray(data?.posts)) list = data.posts;
  else if (Array.isArray(data?.post)) list = data.post;
  else if (data?.post && typeof data.post === 'object') list = [data.post];
  else if (data && typeof data === 'object' && (data.id || data.tag_string || data.tags || data.file)) list = [data];
  return list.map((p) => parseBooruPost(site, p)).filter(Boolean);
}

/** Splits a pasted link into board, post number, MD5 and search query. */
export function parseBooruUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(s)) return null;
  let u;
  try { u = new URL(s); } catch { return null; }
  const host = u.hostname.toLowerCase();
  const md5 = (u.pathname.match(/(?:^|[/_-])([0-9a-f]{32})(?:\.[a-z0-9]{2,5}|$)/i)
    || u.search.match(/(?:md5(?:[=:]|%3A))([0-9a-f]{32})/i))?.[1]?.toLowerCase() || null;
  const site = Object.keys(SITES).find((id) => SITES[id].hosts.some((h) => hostIs(host, h))) || null;
  const pid = site ? SITES[site].postId(u) : null;
  return {
    url: u.href,
    host,
    site,
    refused: false,
    postId: pid && /^\d{1,12}$/.test(pid) ? pid : null,
    md5,
    isDirectImage: /\.(?:jpe?g|png|webp|gif|bmp|avif|mp4|webm|mov|m4v|ogv)$/i.test(u.pathname),
    searchTags: u.searchParams.get('tags') || '',
  };
}

/** Pack name for a query: without exclusions and service terms. */
export function cleanBooruPackLabel(rawTags = '', site = '') {
  let s = String(rawTags || '').trim();
  if (/^https?:\/\//i.test(s)) {
    const pu = parseBooruUrl(s);
    s = pu?.searchTags ? pu.searchTags.trim() : '';
    if (!site && pu?.site) site = pu.site;
  }
  const label = s.split(/[\s,]+/).filter((tk) => tk && !tk.startsWith('-') && !SERVICE_TERM.test(tk)).join(' ');
  return (label || SITES[site]?.name || 'Booru').slice(0, 40);
}
const SERVICE_TERM = /^-?(?:rating|random|order|sort|score|favcount|status|type|date|id|limit|user|pool):/i;

/** Boards name the same sorting differently: `sort:score:asc` (Gelbooru family) and `order:score_asc` (the rest). */
function sortTermFor(cfg, term) {
  const m = /^(?:sort|order):([a-z_]+?)(?:[:_](asc|desc))?$/i.exec(term);
  if (!m) return term;
  const field = m[1].toLowerCase(), asc = m[2]?.toLowerCase() === 'asc';
  return cfg.colonSort ? `sort:${field}${asc ? ':asc' : ''}` : `order:${field}${asc ? '_asc' : ''}`;
}

/** The query in the form this board understands. */
function boardQuery(cfg, include, exclude) {
  if (cfg.group === 'museum') return include.filter((x) => !/^(?:sort|order):/i.test(x)).slice(0, cfg.maxTerms).join(' ');
  const terms = [...include.map((x) => sortTermFor(cfg, x)), ...exclude.map((x) => '-' + x)];
  let room = cfg.maxTerms;
  return terms.filter((x) => cfg.freeTerm?.test(x) || room-- > 0).join(' ');
}

/** Turns a refusal into a message that says what to do about it. */
function boardError(cfg, { status = 0, text = '' }, cred) {
  if (cfg.needsKey && (status === 401 || status === 403 || /authenticat|api.?key/i.test(text))) {
    return new Error(cred?.apiKey
      ? `${cfg.name} did not accept the API key. Check it in Settings -> General.`
      : `${cfg.name} now needs a free API key. Add it in Settings -> General.`);
  }
  if (status === 429) return new Error(`${cfg.name} asks to slow down. Try again in a minute.`);
  if (text) return new Error(`${cfg.name}: ${text.slice(0, 160)}`);
  return new Error(status ? `${cfg.name} answered with an error (${status})` : `${cfg.name} did not answer`);
}

/** Search answer of a board. Throws when it refused, so that a refusal never looks like "nothing found". */
async function askBoard(fetchJson, cfg, url, reqOpts, cred) {
  let json;
  try { json = await fetchJson(url, { ...reqOpts, strict: true }); } catch (e) { throw boardError(cfg, { status: e?.status }, cred); }
  if (json == null) throw boardError(cfg, {}, cred);
  if (typeof json === 'string') throw boardError(cfg, { text: json }, cred);
  if (json.error?.info) throw boardError(cfg, { text: String(json.error.info) }, cred);
  if (json.success === false) throw boardError(cfg, { text: String(json.message || json.reason || json.error || '') }, cred);
  return json;
}

/** Explains an empty first page: which of the tags the board does not know, if any. */
async function explainEmpty(fetchJson, site, include, reqOpts, cred, stop = () => false) {
  const cfg = SITES[site];
  if (cfg.group === 'museum') return '';
  const missing = [];
  for (const tag of include.filter((x) => !SERVICE_TERM.test(x) && !/[*~]/.test(x)).slice(0, 6)) {
    if (stop()) return '';
    try {
      const json = await askBoard(fetchJson, cfg, cfg.search(tag, 1, 1, cred), reqOpts, cred);
      if (!parseBooruPosts(site, json).length) missing.push(tag);
    } catch { return ''; }
    await sleep(Math.min(250, cfg.pause));
  }
  return missing.length ? `No posts with this tag on ${cfg.name}: ${missing.join(' ')}` : 'No posts match all of these tags together';
}

// ---------- network ----------
export async function lookupBooruPost(fetchJson, site, postId, cred = null) {
  if (!isBooruSite(site) || !/^\d{1,12}$/.test(String(postId || ''))) return null;
  const auth = authHeaderForSite(site, cred);
  const json = await fetchJson(SITES[site].post(postId, cred), auth ? { auth } : undefined);
  return parseBooruPosts(site, json)[0] || null;
}

export async function lookupBooruMd5(fetchJson, md5, preferredSite = null, creds = null) {
  if (!isMd5(md5)) return null;
  const ids = Object.keys(SITES).filter((id) => !SITES[id].noMd5);
  if (isBooruSite(preferredSite) && !SITES[preferredSite].noMd5) ids.sort((a, b) => (b === preferredSite) - (a === preferredSite));
  for (const id of ids) {
    const cred = creds?.[id] || null;
    const auth = authHeaderForSite(id, cred);
    const json = await fetchJson(SITES[id].search('md5:' + md5, 1, 1, cred), auth ? { auth } : undefined);
    // the board must confirm the hash: some answer an unknown query with unrelated posts
    const hit = parseBooruPosts(id, json).find((p) => p.md5 === md5 && p.tags.length);
    if (hit) return hit;
  }
  return null;
}

/**
 * Resolves a pasted link: board post links fetch image + tags via API; direct image links
 * also look up metadata if a board/MD5 is recognized, falling back to downloading the URL directly.
 */
export async function resolveImageUrl(fetchJson, rawUrl, creds = null) {
  const p = parseBooruUrl(rawUrl);
  if (!p) throw new Error('That does not look like a link to a picture');
  if (!p.site) {
    const post = p.md5 ? await lookupBooruMd5(fetchJson, p.md5, null, creds) : null;
    return { imageUrl: p.url, referer: '', post };
  }
  const cred = creds?.[p.site] || null;
  const post = p.postId
    ? await lookupBooruPost(fetchJson, p.site, p.postId, cred)
    : (p.md5 ? await lookupBooruMd5(fetchJson, p.md5, p.site, creds) : null);
  if (post?.imageUrl) return { imageUrl: post.imageUrl, referer: p.url, post };
  if (p.isDirectImage) return { imageUrl: p.url, referer: '', post };
  throw new Error('Could not find a picture at this link');
}

// ---------- background queue ----------
const splitTerms = (s) => String(s || '').trim().split(/[\s,]+/).filter(Boolean);

/** Turns the dialog's options into a clean download job. */
export function createDownloadJob(id, opts = {}) {
  let site = String(opts.site || BOORU_DEFAULT_SITE).toLowerCase();
  let query = String(opts.tags || '').trim();
  if (/^https?:\/\//i.test(query)) {
    const pu = parseBooruUrl(query);
    if (!pu?.site) throw new Error('This site is not supported');
    site = pu.site;
    query = pu.searchTags.trim();
  }
  if (!isBooruSite(site)) throw new Error('This site is not supported');
  const include = [];
  const exclude = new Set(splitTerms(opts.excludeTags).map((x) => x.replace(/^-+/, '').toLowerCase()).filter(Boolean));
  for (const tk of splitTerms(query)) {
    if (tk.startsWith('-')) { if (tk.length > 1) exclude.add(tk.slice(1).toLowerCase()); } else include.push(tk.slice(0, 80));
  }
  if (!include.length) throw new Error('Enter at least one tag or artist name');
  const tags = include.slice(0, 30).join(' ');
  const packId = typeof opts.packId === 'string' && opts.packId ? opts.packId : null;
  let autoPackName = '';
  if (!packId && (opts.autoPackName || opts.useInbox)) {
    const n = String(opts.autoPackName || '').trim();
    autoPackName = (n && !/^https?:\/\//i.test(n) ? n : cleanBooruPackLabel(tags, site)).slice(0, 40);
  }
  const ratingFilter = ['any', 'sfw', 'nsfw'].includes(opts.ratingFilter) ? opts.ratingFilter : 'any';
  const now = Date.now();
  return {
    id, kind: 'download', site, tags,
    excludeTags: [...exclude].slice(0, 40).join(' '),
    label: autoPackName || cleanBooruPackLabel(tags, site),
    limit: Math.max(1, Math.min(BOORU_MAX_LIMIT, Math.round(Number(opts.limit)) || 100)),
    mediaFilter: ['all', 'image', 'video'].includes(opts.mediaFilter) ? opts.mediaFilter : 'all',
    ratingFilter,
    syncMode: opts.syncMode === 'new_only' ? 'new_only' : 'fill',
    packId, autoPackName,
    parentPackId: opts.parentPackId || (opts.useInbox ? 'pk_inbox' : null),
    status: 'queued', statusText: 'Queued', page: 1,
    downloaded: 0, duplicates: 0, skippedFilter: 0, errors: 0, consecutiveDups: 0, caughtUp: false,
    createdAt: now, updatedAt: now,
  };
}

export function sanitizeSelectedPost(post) {
  if (!post || typeof post !== 'object') return null;
  const site = String(post.site || '').toLowerCase();
  if (!isBooruSite(site) || !isHttpUrl(post.imageUrl)) return null;
  const extRaw = String(post.ext || post.imageUrl.match(/\.([a-z0-9]{2,5})(?:$|\?)/i)?.[1] || 'jpg').toLowerCase();
  const ext = extRaw === 'jpeg' ? 'jpg' : extRaw;
  if (!GALLERY_FILE_EXTS.has(ext)) return null;
  return {
    site,
    id: String(post.id || '').slice(0, 64),
    imageUrl: String(post.imageUrl).slice(0, 2000),
    tags: sanitizeBooruTags(Array.isArray(post.tags) ? post.tags : []),
    rating: ['sfw', 'nsfw', 'nsfl'].includes(post.rating) ? post.rating : 'sfw',
    source: typeof post.source === 'string' ? post.source.trim().slice(0, 200) : '',
    md5: isMd5(String(post.md5 || '').toLowerCase()) ? String(post.md5).toLowerCase() : '',
    ext,
    title: typeof post.title === 'string' ? post.title.trim().slice(0, 140) : '',
    isVideo: VIDEO_EXTS.includes(ext),
  };
}

/**
 * The page a file is asked from: the board itself. Not the source of the picture (Pixiv and so on):
 * Yande.re answers with a web page instead of the file when the request comes from another site.
 */
export function boardReferer(site) {
  const post = SITES[site]?.post;
  try { return post ? new URL(post('1')).origin + '/' : ''; } catch { return ''; }
}

function postFilename(post) {
  const safeTitle = post.title && !post.title.startsWith('#')
    ? post.title.replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 56)
    : '';
  const suffix = `${post.site}_${post.id || post.md5 || Date.now()}`;
  return safeTitle ? `${safeTitle} (${suffix}).${post.ext}` : `${suffix}.${post.ext}`;
}

/**
 * Searches one page of posts for interactive visual preview (all 8 Booru boards + 4 Museum/Space sources).
 * Returns `{ site, query, page, posts, hasMore, note }`; `note` explains an empty answer.
 */
export async function searchBooruPage(fetchJson, opts = {}, cred = null) {
  let site = String(opts.site || BOORU_DEFAULT_SITE).toLowerCase();
  let rawQuery = String(opts.tags || '').trim();
  if (/^https?:\/\//i.test(rawQuery)) {
    const pu = parseBooruUrl(rawQuery);
    if (!pu?.site) throw new Error('This site is not supported');
    site = pu.site;
    rawQuery = pu.searchTags.trim();
  }
  if (!isBooruSite(site)) throw new Error('This site is not supported');
  const cfg = SITES[site];
  const include = [];
  const exclude = new Set(splitTerms(opts.excludeTags).map((x) => x.replace(/^-+/, '').toLowerCase()).filter(Boolean));
  for (const tk of splitTerms(rawQuery)) {
    if (tk.startsWith('-')) { if (tk.length > 1) exclude.add(tk.slice(1).toLowerCase()); }
    else include.push(tk.slice(0, 80));
  }
  if (!include.length) throw new Error('Enter at least one tag or artist name');

  const page = Math.max(1, Math.min(200, Math.round(Number(opts.page)) || 1));
  const reqLimit = Math.max(1, Math.min(cfg.pageSize || 100, Math.round(Number(opts.limit)) || (cfg.twoStep ? 16 : 24)));
  const mediaFilter = ['all', 'image', 'video'].includes(opts.mediaFilter) ? opts.mediaFilter : 'all';
  const ratingFilter = ['any', 'sfw', 'nsfw'].includes(opts.ratingFilter) ? opts.ratingFilter : 'any';
  const query = boardQuery(cfg, include, [...exclude]);
  const auth = authHeaderForSite(site, cred);
  const reqOpts = auth ? { auth } : undefined;

  let rawPosts = [];
  let hasMore = false;
  let note = '';
  if (cfg.twoStep) {
    const searchJson = await askBoard(fetchJson, cfg, cfg.search(query, reqLimit, page, cred), reqOpts, cred);
    const ids = Array.isArray(searchJson?.objectIDs) ? searchJson.objectIDs : [];
    hasMore = ids.length >= reqLimit;
    // Fetch object details in parallel batches of 5 for fast preview browsing
    for (let i = 0; i < ids.length; i += 5) {
      const batch = ids.slice(i, i + 5);
      const objs = await Promise.all(batch.map((oid) => fetchJson(cfg.post(oid, cred), reqOpts).catch(() => null)));
      for (const obj of objs) {
        const parsed = parseBooruPost(site, obj);
        if (parsed) rawPosts.push(parsed);
      }
    }
  } else {
    const json = await askBoard(fetchJson, cfg, cfg.search(query, reqLimit, page, cred), reqOpts, cred);
    rawPosts = parseBooruPosts(site, json);
    if (!rawPosts.length && page === 1 && !opts.quiet) note = await explainEmpty(fetchJson, site, include, reqOpts, cred);
    if (site === 'wikimedia') hasMore = Boolean(json?.continue?.gsroffset);
    else if (site === 'nasa') hasMore = Boolean(Array.isArray(json?.collection?.links) && json.collection.links.some((l) => l.rel === 'next'));
    else if (site === 'cma') hasMore = Array.isArray(json?.data) && json.data.length >= reqLimit;
    else hasMore = rawPosts.length >= Math.max(1, Math.floor(reqLimit * 0.5));
  }

  const posts = rawPosts.filter((post) => {
    if (!post.imageUrl || !GALLERY_FILE_EXTS.has(post.ext)) return false;
    if (!matchesRatingFilter(post, ratingFilter)) return false;
    const anim = post.isVideo || post.ext === 'gif' || post.tags.includes('meta:animated');
    if (mediaFilter === 'image' && post.isVideo) return false;
    if (mediaFilter === 'video' && !anim) return false;
    if (exclude.size && post.tags.some((x) => exclude.has(x))) return false;
    return true;
  });

  return { site, query: include.join(' '), page, posts, hasMore, note };
}

/** Downloads and saves a single inspected post with full verified Booru/Museum metadata. */
export async function importBooruPost(rawPost, io, opts = {}, cred = null) {
  const post = sanitizeSelectedPost(rawPost);
  if (!post) throw new Error('Invalid post');
  const auth = authHeaderForSite(post.site, cred);
  const bytes = await io.fetchBytes(post.imageUrl, { ...(auth ? { auth } : {}), referer: boardReferer(post.site) });
  if (io.stale?.()) throw new Error('The profile was switched during the download');
  const packId = io.packFor({
    packId: typeof opts.packId === 'string' && opts.packId ? opts.packId : null,
    autoPackName: opts.autoPackName || '',
    parentPackId: opts.parentPackId || (opts.useInbox ? 'pk_inbox' : null),
  });
  const res = await io.add(bytes, {
    filename: postFilename(post),
    packId,
    sidecar: { tags: post.tags, rating: post.rating, source: post.source },
  });
  if (res.status === 'invalid') throw new Error('This link does not lead to a picture or a video');
  if (res.item && (res.status === 'added' || ((!res.item.booruSource || areBooruTagsCut(res.item)) && post.tags?.length))) {
    setBooruInfo(res.item, post.site, post);
  }
  await io.save();
  return { status: res.status, item: res.item || null, packId, postKey: booruPostKey(post) };
}

/** Turns a manually picked list of posts from the Preview Browser into a background download job. */
export function createSelectedDownloadJob(id, posts = [], opts = {}) {
  const clean = (Array.isArray(posts) ? posts : []).map(sanitizeSelectedPost).filter(Boolean).slice(0, BOORU_MAX_LIMIT);
  if (!clean.length) throw new Error('Select at least one image to download');
  const site = clean[0].site;
  const packId = typeof opts.packId === 'string' && opts.packId ? opts.packId : null;
  let autoPackName = '';
  if (!packId && (opts.autoPackName || opts.useInbox)) {
    const n = String(opts.autoPackName || '').trim();
    autoPackName = (n && !/^https?:\/\//i.test(n) ? n : cleanBooruPackLabel(opts.tags || '', site)).slice(0, 40);
  }
  const now = Date.now();
  return {
    id, kind: 'download_posts', site,
    label: String(opts.label || autoPackName || `${SITES[site]?.name || 'Booru'} (${clean.length})`).slice(0, 48),
    limit: clean.length,
    pendingPosts: clean,
    packId, autoPackName,
    parentPackId: opts.parentPackId || (opts.useInbox ? 'pk_inbox' : null),
    status: 'queued', statusText: 'Queued',
    downloaded: 0, duplicates: 0, errors: 0,
    createdAt: now, updatedAt: now,
  };
}

/** Jobs read from disk: running ones become paused, unknown sites become errors. */
export function restoreJobs(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(-40).filter((j) => j && typeof j === 'object' && typeof j.id === 'string').map((j) => {
    const { _req, credentials, ...job } = j;
    if (job.status === 'running' || job.status === 'queued') { job.status = 'paused'; job.statusText = 'Paused'; }
    if (job.kind === 'download') {
      if (!['any', 'sfw', 'nsfw'].includes(job.ratingFilter)) job.ratingFilter = 'any';
      if (!isBooruSite(job.site) && job.status !== 'done') {
        job.status = 'error'; job.statusText = 'This site is not supported';
      }
    }
    if (job.kind === 'download_posts') {
      job.pendingPosts = Array.isArray(job.pendingPosts) ? job.pendingPosts.map(sanitizeSelectedPost).filter(Boolean) : [];
    }
    if (job.kind === 'tag' && !Array.isArray(job.pendingIds)) job.pendingIds = [];
    return job;
  });
}

export function publicJob(j) {
  if (!j) return null;
  const { _req, pendingIds, pendingPosts, credentials, ...rest } = j;
  const pendingCount = Array.isArray(pendingIds)
    ? pendingIds.length
    : (Array.isArray(pendingPosts) ? pendingPosts.length : 0);
  return { ...rest, pendingCount };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CAUGHT_UP_STREAK = 25;

function finishJob(job) {
  const st = job._req === 'pause' ? 'paused' : job._req === 'cancel' ? 'canceled' : 'done';
  job.status = st;
  job.statusText = st === 'paused' ? 'Paused' : st === 'canceled' ? 'Canceled' : (job.caughtUp ? 'Caught up' : 'Done');
  delete job._req;
  job.updatedAt = Date.now();
}
function failJob(job, e) {
  job.status = 'error';
  job.statusText = e?.message || 'Error';
  delete job._req;
  job.updatedAt = Date.now();
}

function matchesRatingFilter(post, filter) {
  if (!filter || filter === 'any') return true;
  if (filter === 'sfw') return post.rating === 'sfw';
  if (filter === 'nsfw') return post.rating === 'nsfw' || post.rating === 'nsfl';
  return true;
}

/**
 * Downloads posts for a job. `io` is what a backend provides:
 *   stale()                        - the profile was switched, stop touching anything
 *   fetchJson(url, opts), fetchBytes(url, opts)
 *   knownMd5()                     - Set of hashes already in the gallery
 *   packFor(job)                   - pack id for new pictures, created on first use
 *   add(bytes, meta)               - stores one file, returns { status, item }
 *   save(), saveJobs()             - persist the gallery / the queue
 *   emit(event)                    - progress for the UI
 */
export async function runDownloadJob(job, io, cred = null) {
  const cfg = SITES[job.site];
  if (!isBooruSite(job.site)) { failJob(job, new Error('This site is not supported')); return; }
  const stop = () => !!job._req || io.stale();
  const include = splitTerms(job.tags);
  const exclude = splitTerms(job.excludeTags);
  if (!include.length) { failJob(job, new Error('Enter at least one tag or artist name')); return; }
  const query = boardQuery(cfg, include, exclude);
  const banned = new Set(exclude);
  const known = io.knownMd5();
  const pageSize = cfg.pageSize || 100;
  const maxPages = Math.min(80, Math.ceil((job.limit * 4) / pageSize) + 10);
  const auth = authHeaderForSite(job.site, cred);
  const reqOpts = auth ? { auth } : undefined;
  // a refusal on a later page only ends the job: what was already downloaded stays
  const askPage = (url) => askBoard(io.fetchJson, cfg, url, reqOpts, cred).catch((e) => { if (job.page === 1) throw e; return null; });
  delete job.note;
  job.status = 'running';
  job.statusText = `Searching ${cfg.name}…`;
  io.emit(null);
  try {
    while (job.downloaded < job.limit && job.page <= maxPages && !stop()) {
      job.statusText = `Fetching page ${job.page}…`;
      io.emit(null);
      let posts = [];
      let hasMoreTwoStep = false;
      if (cfg.twoStep) {
        const searchJson = await askPage(cfg.search(query, pageSize, job.page, cred));
        if (stop()) break;
        const ids = Array.isArray(searchJson?.objectIDs) ? searchJson.objectIDs : [];
        if (!ids.length) break;
        hasMoreTwoStep = ids.length >= pageSize;
        for (const oid of ids) {
          if (stop()) break;
          const obj = await io.fetchJson(cfg.post(oid, cred), reqOpts);
          if (stop()) break;
          const parsed = parseBooruPost(job.site, obj);
          if (parsed) posts.push(parsed);
          if (!stop()) await sleep(Math.min(120, cfg.pause));
        }
      } else {
        const json = await askPage(cfg.search(query, pageSize, job.page, cred));
        if (stop()) break;
        posts = parseBooruPosts(job.site, json);
      }
      if (!posts.length) {
        if (hasMoreTwoStep) { job.page++; continue; }
        if (job.page === 1 && !job.downloaded) job.note = await explainEmpty(io.fetchJson, job.site, include, reqOpts, cred, stop);
        break;
      }
      let added = 0, dups = 0;
      for (const post of posts) {
        if (stop() || job.downloaded >= job.limit) break;
        const anim = post.isVideo || post.ext === 'gif' || post.tags.includes('meta:animated');
        if (!matchesRatingFilter(post, job.ratingFilter) || !post.imageUrl || !GALLERY_FILE_EXTS.has(post.ext)
          || (job.mediaFilter === 'image' && post.isVideo)
          || (job.mediaFilter === 'video' && !anim)
          || post.tags.some((x) => banned.has(x))) { job.skippedFilter++; continue; }
        let dup = !!(post.md5 && known.has(post.md5));
        if (!dup) {
          job.statusText = `Downloading ${job.downloaded + 1} / ${job.limit} (p.${job.page})…`;
          io.emit(null);
          try {
            const bytes = await io.fetchBytes(post.imageUrl);
            if (io.stale()) return;
            const res = await io.add(bytes, {
              filename: `${job.site}_${post.id || post.md5 || Date.now()}.${post.ext}`,
              packId: io.packFor(job),
              sidecar: { tags: post.tags, rating: post.rating, source: post.source },
            });
            if (res.status === 'added') {
              setBooruInfo(res.item, job.site, post);
              known.add(res.item.md5);
              job.downloaded++; added++; job.consecutiveDups = 0;
              await io.save();
              await io.saveJobs();
              io.emit({ type: 'item_added', jobId: job.id, packId: job.packId });
            } else if (res.status === 'duplicate') {
              if (res.item && (!res.item.booruSource || areBooruTagsCut(res.item)) && post.tags?.length) {
                setBooruInfo(res.item, job.site, post);
                await io.save();
              }
              dup = true;
            } else job.errors++;
            if (post.md5) known.add(post.md5);
          } catch { job.errors++; }
          job.updatedAt = Date.now();
          if (!stop()) await sleep(cfg.pause);
        }
        if (dup) {
          job.duplicates++; dups++; job.consecutiveDups++;
          if (job.syncMode === 'new_only' && job.consecutiveDups >= CAUGHT_UP_STREAK) { job.caughtUp = true; break; }
        }
      }
      if (io.stale()) return;
      if (job.syncMode === 'new_only' && !added && dups >= 10) job.caughtUp = true;
      if (job.caughtUp || job._req || (cfg.twoStep && !hasMoreTwoStep)) break;
      job.page++; // only after the page is finished, so that resuming never skips posts
      await io.saveJobs();
      if (job.downloaded < job.limit) await sleep(cfg.pause);
    }
    if (io.stale()) return;
    finishJob(job);
  } catch (e) {
    if (!io.stale()) failJob(job, e);
  }
}

/** Downloads a manually selected list of posts from the interactive Preview Browser. */
export async function runDownloadPostsJob(job, io, cred = null) {
  const stop = () => !!job._req || io.stale();
  const known = io.knownMd5();
  job.status = 'running';
  try {
    while (job.pendingPosts.length && !stop()) {
      const post = job.pendingPosts[0];
      const cfg = SITES[post.site] || SITES[job.site] || { pause: 200 };
      const doneSoFar = job.downloaded + job.duplicates + job.errors;
      job.statusText = `Downloading ${doneSoFar + 1} / ${job.limit}…`;
      io.emit(null);
      let dup = !!(post.md5 && known.has(post.md5));
      if (!dup) {
        try {
          const auth = authHeaderForSite(post.site, cred);
          const bytes = await io.fetchBytes(post.imageUrl, { ...(auth ? { auth } : {}), referer: boardReferer(post.site) });
          if (io.stale()) return;
          const res = await io.add(bytes, {
            filename: postFilename(post),
            packId: io.packFor(job),
            sidecar: { tags: post.tags, rating: post.rating, source: post.source },
          });
          if (res.status === 'added') {
            setBooruInfo(res.item, post.site, post);
            known.add(res.item.md5);
            job.downloaded++;
            await io.save();
            io.emit({ type: 'item_added', jobId: job.id, packId: job.packId, postKey: booruPostKey(post), itemId: res.item.id });
          } else if (res.status === 'duplicate') {
            if (res.item && (!res.item.booruSource || areBooruTagsCut(res.item)) && post.tags?.length) {
              setBooruInfo(res.item, post.site, post);
              await io.save();
            }
            dup = true;
            io.emit({ type: 'item_added', jobId: job.id, packId: job.packId, postKey: booruPostKey(post), itemId: res.item?.id || null });
          } else job.errors++;
          if (post.md5) known.add(post.md5);
        } catch { job.errors++; }
      }
      if (dup) job.duplicates++;
      job.pendingPosts.shift();
      job.updatedAt = Date.now();
      await io.saveJobs();
      if (job.pendingPosts.length && !stop()) await sleep(Math.min(250, cfg.pause || 180));
    }
    if (io.stale()) return;
    finishJob(job);
  } catch (e) {
    if (!io.stale()) failJob(job, e);
  }
}

/** Looks pictures up by file hash and adds the tags and rating that were found. */
export async function runTagJob(job, io, creds = null) {
  const hint = job.hintUrl ? parseBooruUrl(job.hintUrl) : null;
  const hintMd5 = isMd5(String(job.hintUrl || '').toLowerCase()) ? job.hintUrl.toLowerCase() : hint?.md5;
  const stop = () => !!job._req || io.stale();
  job.status = 'running';
  try {
    while (job.pendingIds.length && !stop()) {
      job.statusText = `Auto-tagging ${job.done + 1} / ${job.total}…`;
      io.emit(null);
      const item = io.item(job.pendingIds[0]);
      let found = null;
      if (item) {
        if (hint?.site && hint.postId) found = await lookupBooruPost(io.fetchJson, hint.site, hint.postId, creds?.[hint.site]);
        for (const md5 of new Set([hintMd5, item.md5, item.md5FromName])) {
          if (found || stop()) break;
          found = await lookupBooruMd5(io.fetchJson, md5, hint?.site || item.booruSource, creds);
        }
        // resized or re-saved pictures have another hash: use the link kept with the picture
        const kept = !found && !hint && !stop() ? parseBooruUrl(item.source) : null;
        if (kept?.site && kept.postId) found = await lookupBooruPost(io.fetchJson, kept.site, kept.postId, creds?.[kept.site]);
        if (stop()) break;
      }
      job.pendingIds.shift();
      job.done++;
      if (found?.tags.length) {
        item.tags = sanitizeGalleryTags([...(item.tags || []), ...found.tags]);
        if (found.rating && (!item.rating || item.rating === 'sfw')) item.rating = found.rating;
        item.source ||= found.source;
        setBooruInfo(item, found.site, found);
        item.booruFull = true;
        job.matched++;
        await io.save();
      }
      job.updatedAt = Date.now();
      await io.saveJobs();
      if (job.pendingIds.length && !stop()) await sleep(220);
    }
    if (io.stale()) return;
    finishJob(job);
  } catch (e) {
    if (!io.stale()) failJob(job, e);
  }
}

/**
 * The queue itself: one job at a time, survives restarts (as paused), pausable.
 * `io` as above plus item(id) and storeJobs(list). A backend makes a new queue per profile.
 */
export class BooruQueue {
  constructor(io, saved = []) {
    this.io = { ...io, stale: () => this.closed, saveJobs: () => this.save(), emit: (ev) => this.emit(ev) };
    this.jobs = restoreJobs(saved);
    this.creds = new Map(); // in-memory credentials per job id (never written to disk)
    this.running = false;
    this.closed = false;
    this.seq = 0;
  }

  state() { return { jobs: this.jobs.map(publicJob) }; }
  emit(event = null) { if (!this.closed) this.io.onChange?.({ ...this.state(), event }); }
  save() { return this.io.storeJobs(this.jobs.slice(-40).map(({ _req, credentials, ...rest }) => rest)); }
  find(id) { return this.jobs.find((j) => j.id === id) || null; }
  newId(p) { return `${p}_${Date.now().toString(36)}_${(this.seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`; }

  /** Stops for good (profile switch): whatever was running is kept as paused. */
  close() {
    for (const j of this.jobs) if (j.status === 'running') { j.status = 'paused'; j.statusText = 'Paused'; delete j._req; }
    const p = this.save();
    this.closed = true;
    return p;
  }

  push(job, cred = null) {
    if (cred) this.creds.set(job.id, cred);
    this.jobs.push(job);
    while (this.jobs.length > 40) {
      const i = this.jobs.findIndex((j) => ['done', 'canceled', 'error'].includes(j.status));
      if (i < 0) break;
      const [rem] = this.jobs.splice(i, 1);
      if (rem) this.creds.delete(rem.id);
    }
    this.changed();
    this.kick();
    return publicJob(job);
  }
  changed() { this.save(); this.emit(); }

  addDownload(opts = {}) {
    return this.push(createDownloadJob(this.newId('bj'), opts), opts.credentials || null);
  }

  addSelectedDownload(posts, opts = {}) {
    return this.push(createSelectedDownloadJob(this.newId('bs'), posts, opts), opts.credentials || null);
  }

  addTagging(ids, { hintUrl = '', total = ids.length, skippedAlreadyTagged = 0, credentials = null } = {}) {
    const now = Date.now();
    return this.push({
      id: this.newId('bt'), kind: 'tag', label: `Auto-tag (${total})`, hintUrl: String(hintUrl).slice(0, 500),
      pendingIds: [...ids], total, done: 0, matched: 0, skippedAlreadyTagged,
      status: 'queued', statusText: 'Queued', createdAt: now, updatedAt: now,
    }, credentials);
  }

  pause(id) {
    const j = this.find(id);
    if (j?.status === 'running') { j._req = 'pause'; j.statusText = 'Pausing…'; this.emit(); return true; }
    if (j?.status === 'queued') { j.status = 'paused'; j.statusText = 'Paused'; this.changed(); return true; }
    return false;
  }
  resume(id) {
    const j = this.find(id);
    if (!j || !['paused', 'error'].includes(j.status) || (j.kind === 'download' && !isBooruSite(j.site))) return false;
    delete j._req;
    j.status = 'queued'; j.statusText = 'Queued';
    this.changed(); this.kick();
    return true;
  }
  cancel(id = null) {
    const j = id ? this.find(id) : this.jobs.find((x) => x.status === 'running');
    if (!j) return false;
    if (j.status === 'running') j._req = 'cancel';
    else if (j.status === 'queued' || j.status === 'paused') { j.status = 'canceled'; j.statusText = 'Canceled'; this.changed(); }
    return true;
  }
  remove(id) {
    const j = this.find(id);
    if (!j) return false;
    if (j.status === 'running') j._req = 'cancel';
    this.jobs = this.jobs.filter((x) => x !== j);
    this.creds.delete(id);
    this.changed();
    return true;
  }
  clearFinished() {
    const n = this.jobs.length;
    this.jobs = this.jobs.filter((j) => {
      const done = ['done', 'canceled', 'error'].includes(j.status);
      if (done) this.creds.delete(j.id);
      return !done;
    });
    if (this.jobs.length !== n) this.changed();
    return n - this.jobs.length;
  }
  recheck(id) {
    const old = this.find(id);
    if (old?.kind !== 'download') return null;
    return this.addDownload({ ...old, syncMode: 'new_only', credentials: this.creds.get(old.id) || null });
  }

  async kick() {
    if (this.running || this.closed) return;
    this.running = true;
    try {
      let job;
      while (!this.closed && (job = this.jobs.find((j) => j.status === 'queued'))) {
        const cred = this.creds.get(job.id) || null;
        if (job.kind === 'download') await runDownloadJob(job, this.io, cred);
        else if (job.kind === 'download_posts') await runDownloadPostsJob(job, this.io, cred);
        else if (job.kind === 'tag') await runTagJob(job, this.io, cred);
        else failJob(job, new Error('Unknown job'));
        if (this.closed) return;
        await this.save();
        this.emit(['done', 'error'].includes(job.status) ? { type: 'job_done', job: publicJob(job) } : null);
      }
    } finally { this.running = false; }
  }
}
