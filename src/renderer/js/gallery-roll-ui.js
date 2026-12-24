// Random pictures from the own gallery: the dialog, a pick without questions and the line that tells how pictures are chosen.
// The choice itself is in src/shared/gallery-roll.js.

import { GAL_KINDS, GAL_USED, ROLL_SHAPES, ROLL_SIZES, drawItems, galleryRollPool, sanitizeGalleryRoll } from '../../shared/gallery-roll.js';
import { packDisplayPath } from '../../shared/gallery-logic.js';
import { shownItems } from '../../shared/content-policy.js';
import { el, modal, toast } from './ui.js';
import { iconSvg } from './icons.js';
import { platform } from './platform.js';
import { getSettings } from './settings.js';
import { adultOpen, getProfile, rollData, saveRollData } from './profile.js';

const config = () => {
  const cfg = sanitizeGalleryRoll(rollData().gal);
  return adultOpen() ? cfg : { ...cfg, rating: 'any' };
};
const nameOf = (list, id) => list.find(([x]) => x === id)?.[1] || '';

async function loadGallery() {
  const data = await platform.galleryList();
  return { items: shownItems(data?.items || [], getProfile(), (x) => x.rating), packs: data?.packs || [] };
}
const poolOf = ({ items, packs }, cfg, stills) => galleryRollPool(items, cfg, { packs, stills, view: getSettings().libraryView || {} });

/** Takes up to `n` random pictures by the saved wishes. `last`: ids to take only when nothing else is left. */
export async function drawFromGallery(n, { skip = new Set(), last = new Set(), stills = false } = {}) {
  const cfg = config(), data = await loadGallery();
  const pool = poolOf(data, cfg, stills).filter((x) => !skip.has(x.id)), fresh = pool.filter((x) => !last.has(x.id));
  if (!pool.length) toast(data.items.length ? 'Nothing in the gallery fits these wishes' : 'Your image gallery is empty', 'info', 3000);
  return drawItems(fresh.length ? fresh : pool, n, cfg.used);
}

/**
 * A line that shows by what rules random pictures are taken, with a button to change them.
 * @param tell  () => Promise<nodes> | nodes
 * @param open  (onClose) => void, opens the settings
 */
export function wishLine(tell, open, cls = '') {
  const pills = el('span', { class: 'wish-pills' });
  const render = async () => pills.replaceChildren(...(await tell()).filter(Boolean));
  render();
  return el('div', { class: 'wish-line ' + cls }, pills,
    el('button', { type: 'button', class: 'btn small', html: iconSvg('sliders', 13), onclick: () => open(render) }, el('span', {}, 'What to pick')));
}
/** One pill; `own` marks names written by the player, they are not translated. */
export const wishPill = (text, own = false) => (text ? el('span', { class: 'wish-pill', ...(own ? { 'data-notr': '' } : {}) }, text) : null);

export const galleryWishLine = ({ stills = false } = {}) => wishLine(async () => {
  const cfg = config(), data = await loadGallery();
  const pack = cfg.packId === 'none' ? wishPill('Without a pack') : wishPill(packDisplayPath(data.packs, cfg.packId), true) || wishPill('Whole gallery');
  return [
    pack, wishPill(cfg.search.trim(), true), wishPill(nameOf(GAL_USED, cfg.used)),
    cfg.kind !== 'any' && !stills ? wishPill(nameOf(GAL_KINDS, cfg.kind)) : null,
    cfg.rating !== 'any' ? wishPill(cfg.rating.toUpperCase(), true) : null,
    cfg.shape !== 'any' ? wishPill(nameOf(ROLL_SHAPES, cfg.shape)) : null, cfg.minSide ? wishPill(nameOf(ROLL_SIZES, cfg.minSide)) : null,
    wishPill(`fits: ${poolOf(data, cfg, stills).length}`),
  ];
}, (done) => openGalleryRoll({ stills, onClose: done }));

/**
 * @param takeLabel  text of the main button
 * @param onTake     (gallery item) => void. Without it the dialog only changes the wishes
 * @param stills     only pictures, no videos
 */
export function openGalleryRoll({ takeLabel = 'Make puzzle', onTake = null, stills = false, onClose = null } = {}) {
  let cfg = config(), data = { items: [], packs: [] }, pool = [], item = null, token = 0, url = null, timer = 0;
  const seen = new Set();
  const form = el('div', { class: 'roll-form' }), count = el('div', { class: 'roll-count' });
  const save = () => saveRollData({ gal: adultOpen() ? cfg : { ...cfg, rating: sanitizeGalleryRoll(rollData().gal).rating } });
  const recount = () => {
    pool = poolOf(data, cfg, stills);
    count.classList.toggle('none', !pool.length);
    count.textContent = `Suitable pictures: ${pool.length}`;
  };
  const changed = () => { save(); recount(); seen.clear(); if (onTake) roll(); };
  const set = (patch) => { cfg = sanitizeGalleryRoll({ ...cfg, ...patch }); renderForm(); changed(); };
  const field = (name, body, hint = null, cls = '') => el('div', { class: 'field ' + cls }, el('span', { class: 'field-label' }, name), body, hint ? el('div', { class: 'set-hint' }, hint) : null);
  const seg = (key, list) => el('div', { class: 'seg wrap' }, ...list.map(([id, name]) => el('button', { type: 'button', class: 'seg-btn' + (cfg[key] === id ? ' on' : ''), onclick: () => set({ [key]: id }) }, name)));

  const search = el('input', { class: 'input', value: cfg.search, placeholder: 'forest cat -sketch', maxlength: 300 });
  search.addEventListener('input', () => { cfg = { ...cfg, search: search.value }; clearTimeout(timer); timer = setTimeout(changed, 250); });
  function renderForm() {
    const packs = data.packs.map((p) => [p.id, packDisplayPath(data.packs, p.id)]).sort((a, b) => a[1].localeCompare(b[1]));
    const packSel = el('select', { class: 'input', onchange: (e) => set({ packId: e.target.value }) },
      el('option', { value: 'all' }, 'Whole gallery'), el('option', { value: 'none', selected: cfg.packId === 'none' }, 'Without a pack'),
      ...packs.map(([id, name]) => el('option', { value: id, selected: cfg.packId === id, 'data-notr': '' }, name)));
    form.replaceChildren(...[
      count,
      field('Tags and names', search, 'The same search as in the gallery. Empty: anything'),
      field('From where', packSel),
      field('Already used in puzzles', seg('used', GAL_USED)),
      stills ? null : field('What to take', seg('kind', GAL_KINDS)),
      field('Content rating', seg('rating', [['any', 'Any'], ['sfw', 'SFW'], ['nsfw', 'NSFW'], ['nsfl', 'NSFL']]), null, 'ad-only'),
      field('Shape', seg('shape', ROLL_SHAPES)),
      field('Size', seg('minSide', ROLL_SIZES)),
    ].filter(Boolean));
  }

  // ---------- the picture ----------
  const stage = el('div', { class: 'roll-stage' }), info = el('div', { class: 'roll-info' });
  const btn = (kind, icon, label, onclick) => el('button', { type: 'button', class: 'btn ' + kind, html: iconSvg(icon, 16), onclick }, el('span', {}, label));
  const takeBtn = btn('primary', 'play', takeLabel, () => { const x = item; m.close(); onTake(x); });
  const againBtn = btn('', 'shuffle', 'Roll again', () => roll());
  const free = () => { if (url) URL.revokeObjectURL(url); url = null; };

  async function roll() {
    const my = ++token;
    free();
    let left = pool.filter((x) => !seen.has(x.id));
    if (!left.length) { seen.clear(); left = pool; }
    item = drawItems(left, 1, cfg.used)[0] || null;
    takeBtn.disabled = !item; againBtn.disabled = pool.length < 2;
    info.replaceChildren();
    if (!item) {
      stage.replaceChildren(el('div', { class: 'big-note' }, el('span', { html: iconSvg('search', 30) }), el('span', {}, data.items.length ? 'Nothing in the gallery fits these wishes' : 'Your image gallery is empty')));
      return;
    }
    seen.add(item.id);
    const x = item, hide = x._vis === 'blur';
    const img = el('img', { alt: '', class: hide ? 'blurred' : '' });
    stage.replaceChildren(...[img, hide ? el('button', { type: 'button', class: 'btn small roll-show', html: iconSvg('eye', 14), onclick: (e) => { img.classList.remove('blurred'); e.currentTarget.remove(); } }, el('span', {}, 'Show')) : null].filter(Boolean));
    info.replaceChildren(...[wishPill(x.width && x.height ? `${x.width}×${x.height}` : '', true), x._used ? wishPill('Already used') : null, ...(x.tags || []).filter((s) => !s.startsWith('meta:')).slice(0, 6).map((s) => wishPill(s, true))].filter(Boolean));
    const thumb = (await platform.galleryThumbs([x.id]))?.[x.id];
    if (my !== token) return;
    if (thumb) img.src = thumb;
    if (x.isVideo) return;
    try {
      const f = await platform.galleryReadFile(x.id);
      if (my !== token) return;
      url = URL.createObjectURL(new Blob([f.data], { type: f.mime || x.mime }));
      img.src = url;
    } catch { /* the thumbnail stays */ }
  }

  const m = modal({
    title: 'Random from the gallery', width: onTake ? 1040 : 560, cls: 'roll-modal' + (onTake ? '' : ' setup'),
    body: onTake ? el('div', { class: 'roll-wrap' }, form, el('div', { class: 'roll-side' }, stage, info, el('div', { class: 'roll-acts' }, againBtn, takeBtn))) : form,
    buttons: onTake ? undefined : [{ label: 'Done', kind: 'primary' }],
    onClose: () => { token++; clearTimeout(timer); free(); save(); onClose?.(); },
  });
  loadGallery().then((d) => { data = d; renderForm(); recount(); if (onTake) roll(); });
  return m;
}
