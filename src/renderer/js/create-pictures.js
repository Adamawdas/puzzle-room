// Several pictures in one puzzle: the list in the creation dialog and the sheet all pictures are drawn on.

import { MAX_PICTURES, planSheet } from '../../shared/sheet.js';
import { el, toast } from './ui.js';
import { iconSvg } from './icons.js';
import { platform } from './platform.js';

const isVideoType = (type, name = '') => String(type).startsWith('video/') || /\.(mp4|m4v|webm|mov|ogv)$/i.test(name);
const RATING_ORDER = ['sfw', 'nsfw', 'nsfl'];
export const strictestRating = (list) => list.reduce((a, b) => (RATING_ORDER.indexOf(b) > RATING_ORDER.indexOf(a) ? b : a), 'sfw');

/** A picture ready to be drawn, for a video its frame near the start. Call `free` afterwards. */
async function openMedia(blob, name) {
  if (!isVideoType(blob.type, name)) {
    const bmp = await createImageBitmap(blob);
    return { src: bmp, w: bmp.width, h: bmp.height, free: () => bmp.close() };
  }
  const url = URL.createObjectURL(blob), v = document.createElement('video');
  const free = () => { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); };
  const wait = (ev, go) => new Promise((res, rej) => {
    const timer = setTimeout(() => rej(new Error('Unsupported video format')), 15000);
    v.addEventListener(ev, () => { clearTimeout(timer); res(); }, { once: true });
    v.addEventListener('error', () => { clearTimeout(timer); rej(new Error('Unsupported video format')); }, { once: true });
    go();
  });
  try {
    Object.assign(v, { muted: true, playsInline: true, preload: 'auto' });
    await wait('loadeddata', () => { v.src = url; });
    if (Number.isFinite(v.duration) && v.duration > 1) await wait('seeked', () => { v.currentTime = Math.min(3, v.duration * 0.1); });
    return { src: v, w: v.videoWidth, h: v.videoHeight, free };
  } catch (e) { free(); throw e; }
}

const sizeOfImage = (url) => new Promise((res) => {
  const i = new Image();
  i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight });
  i.onerror = () => res(null);
  i.src = url;
});

/**
 * The list of chosen pictures.
 * @param onChange  called after every change
 * @param sources   [{ icon, label, cls, line, add: (howMany, have, put) => Promise, steps: [1, 5, 10] }], `line` tells what is picked
 */
export function createPictureList({ onChange, onFiles, onLeave, sources = [] }) {
  const items = []; // { item, file, name, w, h, url, rating }
  const grid = el('div', { class: 'pics-grid' });
  const title = el('b', {});
  const buttons = [];
  let busy = false;
  const root = el('div', { class: 'pics hidden' },
    el('div', { class: 'pics-head' }, title, el('div', { class: 'tb-spacer' }), el('button', { type: 'button', class: 'btn small', onclick: () => { clear(); onLeave(); } }, 'Back to one picture')),
    grid,
    el('div', { class: 'pics-add' },
      el('button', { type: 'button', class: 'btn small', html: iconSvg('plus', 14), onclick: () => onFiles() }, el('span', {}, 'Files')),
      ...sources.map((s) => el('div', { class: 'pics-src ' + (s.cls || '') }, el('span', { class: 'pics-src-name', html: iconSvg(s.icon, 14) }, el('span', {}, s.label)),
        ...s.steps.map((n) => {
          const b = el('button', { type: 'button', class: 'chip', 'data-notr': '', onclick: () => addFrom(s, n) }, '+' + n);
          buttons.push(b);
          return b;
        }), s.line || ''))));

  function render() {
    title.textContent = `Pictures: ${items.length}`;
    grid.replaceChildren(...items.map((x) => el('div', { class: 'pics-cell', 'data-tip': x.name, 'data-notr': '' },
      x.url ? el('img', { src: x.url, alt: '', draggable: 'false' }) : el('span', { class: 'pics-none', html: iconSvg('film', 22) }),
      el('button', { type: 'button', class: 'pics-del', 'aria-label': 'Remove', html: iconSvg('close', 12), onclick: () => { drop(x); render(); onChange(); } }))));
    if (!items.length) grid.append(el('div', { class: 'sp-muted pics-empty' }, 'Add two or more pictures: every one becomes a puzzle of its own on a common table'));
  }
  function drop(x) {
    const i = items.indexOf(x);
    if (i >= 0) items.splice(i, 1);
    if (x.file && x.url) URL.revokeObjectURL(x.url);
  }
  function clear() { for (const x of [...items]) drop(x); render(); }
  function room() {
    const left = MAX_PICTURES - items.length;
    if (left <= 0) toast(`No more than ${MAX_PICTURES} pictures in one puzzle`, 'info');
    return Math.max(0, left);
  }

  async function addItems(list) {
    const fresh = list.filter((x) => x && !items.some((y) => y.item?.id === x.id)).slice(0, room());
    const thumbs = fresh.length ? await platform.galleryThumbs(fresh.map((x) => x.id)) : {};
    for (const x of fresh) {
      const url = thumbs?.[x.id] || null;
      const size = (url && await sizeOfImage(url)) || { w: x.width || 4, h: x.height || 3 };
      items.push({ item: x, file: null, name: x.name || '', ...size, url, rating: x.rating || 'sfw' });
    }
    render(); onChange();
  }
  async function addFiles(files) {
    let bad = 0;
    for (const f of [...files].slice(0, room())) {
      try {
        const m = await openMedia(f, f.name);
        const s = Math.min(1, 240 / Math.max(m.w, m.h)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(m.w * s)); c.height = Math.max(1, Math.round(m.h * s));
        c.getContext('2d').drawImage(m.src, 0, 0, c.width, c.height);
        const { w, h } = m;
        m.free();
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
        items.push({ item: null, file: f, name: f.name || '', w, h, url: URL.createObjectURL(blob), rating: 'sfw' });
        render();
      } catch { bad++; }
    }
    if (bad) toast(`Files that could not be opened: ${bad}`, 'warn');
    onChange();
  }
  async function addFrom(source, n) {
    if (busy || !room()) return;
    busy = true;
    for (const b of buttons) b.disabled = true;
    try {
      await source.add(Math.min(n, room()), new Set(items.map((x) => x.item?.id)), (one) => addItems([one]));
    } catch (e) { toast('Error: ' + e.message, 'error'); }
    busy = false;
    for (const b of buttons) b.disabled = false;
  }
  render();
  return { root, items, addItems, addFiles, clear };
}

/** Draws all pictures on one sheet, one after another so that big originals are not in memory together. */
export async function composeSheet(items, target, onStep = null) {
  const plan = planSheet(items.map((x) => ({ w: x.w, h: x.h })), target, platform.caps.mobile ? { maxPixels: 14e6, maxSide: 4096 } : {});
  const canvas = document.createElement('canvas');
  canvas.width = plan.width; canvas.height = plan.height;
  const g = canvas.getContext('2d');
  g.fillStyle = '#1a1612'; g.fillRect(0, 0, plan.width, plan.height);
  g.imageSmoothingQuality = 'high';
  for (const [i, x] of items.entries()) {
    onStep?.(i + 1, items.length);
    const f = x.file ? null : await platform.galleryReadFile(x.item.id);
    const m = await openMedia(x.file || new Blob([f.data], { type: f.mime || 'image/jpeg' }), x.name);
    const p = plan.parts[i], k = Math.min(m.w / p.w, m.h / p.h), w = p.w * k, h = p.h * k; // the middle of the picture
    const from = [(m.w - w) / 2, (m.h - h) / 2, w, h];
    const edge = Math.ceil(plan.piece * 0.1); // a wider copy below: far zoom must not mix the dark gap into the edges
    g.drawImage(m.src, ...from, p.x - edge, p.y - edge, p.w + edge * 2, p.h + edge * 2);
    g.drawImage(m.src, ...from, p.x, p.y, p.w, p.h);
    m.free();
  }
  return { canvas, plan };
}
