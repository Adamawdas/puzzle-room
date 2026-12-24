// "Roll a picture": random pictures from art boards and museums. The wishes and the choice are in src/shared/board-roll.js.

import {
  ROLL_PRESETS, ROLL_QUALITY, ROLL_SHAPES, ROLL_SIZES, ROLL_SKIPS, sanitizeRoll, rollPost, minScoreOf,
} from '../../shared/board-roll.js';
import { BOORU_SITES } from '../../shared/booru.js';
import { INBOX_PACK_ID } from '../../shared/gallery-logic.js';
import { el, modal, toast, promptBox, confirmBox } from './ui.js';
import { iconSvg } from './icons.js';
import { platform } from './platform.js';
import { getSettings } from './settings.js';
import { adultOpen, rollData, saveRollData } from './profile.js';
import { PreviewLoader } from './booru-browser.js';
import { wishLine, wishPill } from './gallery-roll-ui.js';
import { t } from './i18n.js';

const PACK = 'Random finds';
const creds = () => getSettings().booruCreds || {};
const safeMode = () => !!getSettings().libraryView?.safeMode;
const siteOf = (id) => BOORU_SITES.find((s) => s.id === id);

/** Is the whole feature available now? */
export const canRoll = () => !!platform.caps.booru && adultOpen();
/** The last wishes of the player; the safe mode allows only safe pictures. */
export function rollConfig(raw = rollData().cfg || ROLL_PRESETS[0].cfg) {
  const cfg = sanitizeRoll(raw);
  return safeMode() ? { ...cfg, rating: 'sfw' } : cfg;
}

async function savePost(post) {
  const res = await platform.galleryBooruImportPost(post, { autoPackName: t(PACK), parentPackId: INBOX_PACK_ID, credentials: creds()[post.site] || null });
  return (await platform.galleryList())?.items?.find((x) => x.id === res.itemId) || null;
}
/** Rolls and saves without asking. Returns { item, note }. */
export async function rollAndSave(cfg, ctx = {}) {
  const { post, note } = await rollPost((o) => platform.galleryBooruSearch(o), cfg, { ...ctx, creds: creds() });
  return post ? { item: await savePost(post), note: '' } : { item: null, note };
}

const sameCfg = (a, b) => JSON.stringify(rollConfig(a)) === JSON.stringify(rollConfig(b));
const nameIn = (list, id) => list.find(([x]) => x === id)?.[1] || '';
/** Tells by what rules pictures are taken from art boards, with a button to change them. */
export const boardWishLine = () => wishLine(() => {
  const cfg = rollConfig(), ready = ROLL_PRESETS.find((x) => sameCfg(x.cfg, cfg)), mine = rollData().presets.find((x) => sameCfg(x.cfg, cfg));
  return [
    ready ? wishPill(ready.name) : mine ? wishPill(mine.name, true) : null,
    wishPill(cfg.sites.map((s) => siteOf(s).name).join(', '), true) || wishPill('Choose at least one source'),
    wishPill(cfg.tags.trim(), true) || wishPill('Any theme'),
    wishPill(cfg.rating === 'any' ? 'SFW + NSFW' : cfg.rating.toUpperCase(), true),
    cfg.quality !== 'any' ? el('span', { class: 'wish-pill' }, el('span', {}, 'Quality'), ': ', el('span', {}, nameIn(ROLL_QUALITY, cfg.quality))) : null,
    cfg.shape !== 'any' ? wishPill(nameIn(ROLL_SHAPES, cfg.shape)) : null, cfg.minSide ? wishPill(nameIn(ROLL_SIZES, cfg.minSide)) : null,
  ];
}, (done) => openBoardRoll({ setup: true, onClose: done }), 'ad-only');

/**
 * @param setup      only the wishes, nothing is rolled
 * @param takeLabel  text of the main button
 * @param onTake     (gallery item) => void, after the picture is saved
 * @param onSaved    called whenever something was added to the gallery
 */
export function openBoardRoll({ takeLabel = 'Make puzzle', onTake, onSaved = null, setup = false, onClose = null } = {}) {
  let cfg = rollConfig(), post = null, busy = false, seq = 0, pools = new Map();
  const seen = new Set(), saved = new Map(); // post key -> gallery item
  const loader = new PreviewLoader(2);
  const own = () => rollData().presets;
  const set = (patch) => { cfg = rollConfig({ ...cfg, ...patch }); pools = new Map(); remember(); renderForm(); };
  // the safe mode only overrides the rating for now, the player's choice stays saved
  const remember = () => saveRollData({ cfg: safeMode() ? { ...cfg, rating: sanitizeRoll(rollData().cfg).rating } : cfg });
  const same = (a) => sameCfg(a, cfg);

  // ---------- the wishes ----------
  const form = el('div', { class: 'roll-form' });
  const text = (key, placeholder) => {
    const i = el('input', { class: 'input', value: cfg[key], placeholder, maxlength: 600 });
    // saved while typing, so closing the window loses nothing
    i.addEventListener('input', () => { cfg = { ...cfg, [key]: i.value }; pools = new Map(); remember(); });
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') roll(); });
    return i;
  };
  const seg = (key, list) => el('div', { class: 'seg wrap' }, ...list.map(([id, name]) => el('button', { type: 'button', class: 'seg-btn' + (cfg[key] === id ? ' on' : ''), onclick: () => set({ [key]: id }) }, name)));
  const toggleIn = (key, id) => set({ [key]: cfg[key].includes(id) ? cfg[key].filter((x) => x !== id) : [...cfg[key], id] });
  const field = (name, ...body) => el('div', { class: 'field' }, el('span', { class: 'field-label' }, name), ...body);
  const siteChip = (s) => {
    const noKey = s.needsKey && !creds()[s.id]?.apiKey;
    return el('button', {
      type: 'button', class: 'chip' + (cfg.sites.includes(s.id) ? ' on' : '') + (noKey ? ' dim' : ''), 'data-notr': '',
      'data-tip': noKey ? t('Needs an API key: Settings - General') : t(s.desc), onclick: () => toggleIn('sites', s.id),
    }, s.name);
  };
  function renderForm() {
    const mine = own();
    const scores = cfg.sites.filter((s) => minScoreOf(s, cfg.quality)).map((s) => `${siteOf(s).name} ${minScoreOf(s, cfg.quality)}+`).join(' · ');
    form.replaceChildren(
      field('Ready sets', el('div', { class: 'presets' },
        ...ROLL_PRESETS.filter((x) => x.cfg.rating === 'sfw' || !safeMode()).map((x) => el('button', { type: 'button', class: 'chip roll-preset' + (same(x.cfg) ? ' on' : ''), html: iconSvg(x.icon, 13), onclick: () => { set(x.cfg); roll(); } }, el('span', {}, x.name))),
        ...mine.map((x) => el('span', { class: 'chip roll-preset own' + (same(x.cfg) ? ' on' : '') },
          el('button', { type: 'button', class: 'roll-own-name', 'data-notr': '', onclick: () => { set(x.cfg); roll(); } }, x.name),
          el('button', { type: 'button', class: 'roll-own-del', 'data-tip': 'Delete', html: iconSvg('close', 11), onclick: async () => { if (await confirmBox(`Delete the set "${x.name}"?`, 'Delete')) { saveRollData({ presets: own().filter((y) => y.id !== x.id) }); renderForm(); } } }))),
        el('button', {
          type: 'button', class: 'chip roll-preset', html: iconSvg('plus', 13),
          onclick: async () => {
            const name = (await promptBox('Name of the new set', ''))?.trim();
            if (name) { saveRollData({ presets: [...own(), { id: 'own_' + Date.now().toString(36), name, cfg }].slice(-30) }); renderForm(); }
          },
        }, el('span', {}, 'Save as my set')))),
      field('Where to look', el('div', { class: 'presets' }, ...BOORU_SITES.filter((s) => s.group !== 'museum').map(siteChip)),
        el('div', { class: 'presets' }, ...BOORU_SITES.filter((s) => s.group === 'museum').map(siteChip))),
      field('Themes', text('tags', 'forest, night_sky city, cat'), el('div', { class: 'set-hint' }, 'A comma means "any of these", tags without a comma are looked for together. Empty: anything')),
      field('Quality', seg('quality', ROLL_QUALITY), el('div', { class: 'set-hint' }, scores ? el('span', {}, 'Lowest score: ', el('span', { 'data-notr': '' }, scores)) : 'Every score is fine')),
      safeMode() ? '' : field('Content rating', seg('rating', [['sfw', 'SFW'], ['nsfw', 'NSFW'], ['any', 'Any']])),
      field('Shape', seg('shape', ROLL_SHAPES)),
      field('Size', seg('minSide', ROLL_SIZES)),
      field('Leave out', el('div', { class: 'presets' }, ...ROLL_SKIPS.map((x) => el('button', { type: 'button', class: 'chip' + (cfg.skips.includes(x.id) ? ' on' : ''), onclick: () => toggleIn('skips', x.id) }, x.name))),
        text('exclude', 'More tags to leave out')));
  }

  // ---------- the picture ----------
  const stage = el('div', { class: 'roll-stage' });
  const info = el('div', { class: 'roll-info' });
  const btn = (kind, icon, label, onclick) => el('button', { type: 'button', class: 'btn ' + kind, html: iconSvg(icon, 16), onclick }, el('span', {}, label));
  const takeBtn = btn('primary', 'play', takeLabel, () => save(true));
  const saveBtn = btn('', 'download', 'Only save', () => save(false));
  const rollBtn = btn('', 'shuffle', 'Roll again', () => roll());
  const sync = () => { takeBtn.disabled = saveBtn.disabled = busy || !post; rollBtn.disabled = busy; };
  const say = (icon, msg) => stage.replaceChildren(el('div', { class: 'big-note' }, el('span', { html: iconSvg(icon, 30) }), el('span', {}, msg)));

  async function roll() {
    if (busy || setup) return;
    const my = ++seq;
    busy = true; post = null; sync();
    info.replaceChildren();
    stage.replaceChildren(el('span', { class: 'bb-spin lg' }));
    let note = '', url = null;
    for (let i = 0; i < 3 && !url; i++) { // a picture that does not load is skipped by itself
      try { ({ post, note } = await rollPost((o) => platform.galleryBooruSearch(o), cfg, { creds: creds(), seen, pools, stop: () => my !== seq })); } catch (e) { post = null; note = e.message; }
      if (my !== seq) return;
      if (!post) { busy = false; sync(); say('search', note); return; }
      const opts = { site: post.site, credentials: creds()[post.site] || null };
      url = await loader.load(post.previewUrl || post.imageUrl, opts, true) || await loader.load(post.imageUrl, opts, true);
      if (my !== seq) return;
    }
    busy = false; sync();
    if (!url) { post = null; sync(); say('alert', 'This picture did not load. Roll again'); return; }
    stage.replaceChildren(el('img', { src: url, alt: '' }));
    info.replaceChildren(...[
      el('span', { class: 'bb-meta-pill', 'data-notr': '' }, `${siteOf(post.site).name} #${post.id}`),
      post.score ? el('span', { class: 'bb-meta-pill', 'data-notr': '' }, `★ ${post.score}`) : null,
      post.width && post.height ? el('span', { class: 'bb-meta-pill', 'data-notr': '' }, `${post.width}×${post.height}`) : null,
      post.rating !== 'sfw' ? el('span', { class: `rating-pill rating-${post.rating}` }, post.rating.toUpperCase()) : null,
      post.artist || post.title ? el('span', { class: 'roll-title', 'data-notr': '' }, [post.artist, siteOf(post.site).group === 'museum' ? post.title : ''].filter(Boolean).join(' - ')) : null,
    ].filter(Boolean));
  }
  async function save(take) {
    if (!post || busy) return;
    const key = `${post.site}:${post.id}`;
    busy = true; sync();
    try {
      const item = saved.get(key) || await savePost(post);
      if (!item) throw new Error(t('This picture did not load. Roll again'));
      if (!saved.has(key)) onSaved?.();
      saved.set(key, item);
      if (take) { m.close(); onTake?.(item); return; }
      toast('Saved to gallery', 'info', 2000);
    } catch (e) { toast(e.message, 'error', 4000); }
    busy = false; sync();
  }

  renderForm();
  sync();
  const m = modal({
    title: setup ? 'Random from art boards' : 'Roll a picture', width: setup ? 640 : 1040, cls: 'roll-modal' + (setup ? ' setup' : ''),
    buttons: setup ? [{ label: 'Done', kind: 'primary' }] : undefined,
    body: setup ? form : el('div', { class: 'roll-wrap' }, form, el('div', { class: 'roll-side' }, stage, info, el('div', { class: 'roll-acts' }, rollBtn, saveBtn, takeBtn))),
    onClose: () => { seq++; loader.dispose(); onClose?.(); },
  });
  roll();
  return m;
}
