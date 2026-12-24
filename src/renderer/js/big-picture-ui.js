// The Big picture on the screen: the tab of the profile window, the small one in the window of a completed puzzle, the album.
// The rules are in src/shared/big-picture.js. Off by default, switched on in the profile.

import { generatePuzzle } from '../../shared/geometry.js';
import { BIG_NEXT, bigTotal, startBig, tileOrder, TILES_PER_LEVEL } from '../../shared/big-picture.js';
import { shownItems } from '../../shared/content-policy.js';
import { contentVisibility } from '../../shared/library-logic.js';
import { el, modal, toast, confirmBox } from './ui.js';
import { iconSvg } from './icons.js';
import { platform } from './platform.js';
import { getSettings } from './settings.js';
import { adultOpen, getProfile, updateProfile } from './profile.js';
import { piecePath } from './sprites.js';
import { openGalleryViewer } from './gallery-viewer.js';
import { boardWishLine, openBoardRoll, rollAndSave, rollConfig, canRoll } from './board-roll-ui.js';
import { drawFromGallery, galleryWishLine } from './gallery-roll-ui.js';
import { t, getLang } from './i18n.js';

const view = () => getSettings().libraryView || {};
const visOf = (item) => contentVisibility({ meta: { rating: item.rating } }, view());
const isStill = (x) => !x.isVideo;
const day = (ts) => new Date(ts).toLocaleDateString(getLang(), { day: 'numeric', month: 'short', year: 'numeric' });

async function galleryItems() {
  const data = await platform.galleryList();
  return shownItems(data?.items || [], getProfile(), (x) => x.rating);
}
async function loadImage(id) {
  const f = await platform.galleryReadFile(id);
  const url = URL.createObjectURL(new Blob([f.data], { type: f.mime }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await createImageBitmap(img, { resizeWidth: Math.min(1400, img.naturalWidth), resizeQuality: 'high' });
  } finally { URL.revokeObjectURL(url); }
}

/** Draws the picture under its tiles. Newly opened tiles fly away one after another. */
function drawBig(canvas, img, cur, { animate = false, onDone = null } = {}) {
  const W = 1000, H = Math.round((W * cur.h) / cur.w);
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const geo = generatePuzzle({ cols: cur.cols, rows: cur.rows, width: W, height: H, seed: `big${cur.seed}`, chaos: 1 });
  const paths = geo.pieces.map(piecePath), order = tileOrder(cur);
  const css = getComputedStyle(document.documentElement), base = css.getPropertyValue('--bg3').trim() || '#362d25', line = css.getPropertyValue('--line').trim() || '#4b3f33';
  const box = (i) => { const x = i % cur.cols, y = (i / cur.cols) | 0; return [((x + 0.5) * W) / cur.cols, ((y + 0.5) * H) / cur.rows]; };
  const tile = (i) => {
    g.fillStyle = base; g.fill(paths[i]);
    g.globalAlpha *= 0.05 + ((i * 37) % 11) / 90; g.fillStyle = i % 2 ? '#fff' : '#000'; g.fill(paths[i]);
  };
  const from = animate ? Math.min(cur.seen, cur.open) : cur.open;
  const fresh = order.slice(from, cur.open), closed = order.slice(cur.open), gap = Math.min(110, 2200 / Math.max(1, fresh.length));
  const paint = (time) => {
    g.globalAlpha = 1;
    g.drawImage(img, 0, 0, W, H);
    g.lineWidth = 2; g.strokeStyle = line;
    for (const i of closed) { g.globalAlpha = 1; tile(i); g.globalAlpha = 1; g.stroke(paths[i]); }
    let busy = false;
    fresh.forEach((i, n) => {
      const k = Math.max(0, Math.min(1, (time - 350 - n * gap) / 520));
      if (k >= 1) return;
      busy = true;
      const [cx, cy] = box(i), s = 1 + k * 0.5;
      g.save(); g.translate(cx, cy - k * 26); g.rotate(k * (i % 2 ? 0.35 : -0.35)); g.scale(s, s); g.translate(-cx, -cy);
      g.globalAlpha = 1 - k; tile(i); g.globalAlpha = 1 - k; g.stroke(paths[i]);
      if (k > 0) { g.globalAlpha = (1 - k) * 0.6; g.fillStyle = '#fff'; g.fill(paths[i]); }
      g.restore();
    });
    return busy;
  };
  if (!fresh.length || getSettings().animations === false) { paint(1e9); onDone?.(); return; }
  const t0 = performance.now();
  const step = (now) => {
    if (!canvas.isConnected && now - t0 > 500) return;
    if (paint(now - t0)) requestAnimationFrame(step); else onDone?.();
  };
  requestAnimationFrame(step);
}

function markSeen(cur) {
  if (cur.seen === cur.open) return;
  cur.seen = cur.open;
  updateProfile({ big: getProfile().big });
}

/** The picture with its tiles, or an explanation why it is not shown. `state.missing` is set when the file is gone. */
function bigCanvas(cur, { onReady = null } = {}) {
  const box = el('div', { class: 'big-box', style: { aspectRatio: `${cur.w} / ${cur.h}` } }, el('span', { class: 'bb-spin lg' }));
  const note = (icon, text, btn = null) => box.replaceChildren(el('div', { class: 'big-note' }, el('span', { html: iconSvg(icon, 28) }), el('span', {}, text), btn));
  (async () => {
    const item = (await platform.galleryList())?.items?.find((x) => x.id === cur.itemId);
    if (!item) { note('image', 'This picture is no longer in the gallery. Choose another one: opened tiles are not lost'); onReady?.({ missing: true }); return; }
    const draw = async () => {
      try {
        const img = await loadImage(cur.itemId), cv = el('canvas', { class: 'big-canvas' });
        box.replaceChildren(cv);
        drawBig(cv, img, cur, { animate: true, onDone: () => { markSeen(cur); img.close?.(); } });
        onReady?.({ item });
      } catch { note('image', 'Could not open this file'); onReady?.({ missing: true }); }
    };
    const vis = !adultOpen() && (item.rating || 'sfw') !== 'sfw' ? 'hide' : visOf(item);
    if (vis === 'show') await draw();
    else if (vis === 'hide') { note('eyeOff', 'The picture is hidden by the current settings'); onReady?.({}); }
    else { note('eyeOff', 'Sensitive picture', el('button', { class: 'btn small', onclick: draw }, 'Show')); onReady?.({}); }
  })();
  return box;
}

const meter = (cur) => el('div', { class: 'big-meter' },
  el('div', { class: 'pbar' }, el('div', { class: 'pbar-fill', style: { width: Math.round((cur.open / bigTotal(cur)) * 100) + '%' } })),
  el('span', { class: 'sp-muted', 'data-notr': '' }, `${cur.open} / ${bigTotal(cur)}`));

/** For the window of a completed puzzle; null when nothing was opened. */
export function bigResult(res) {
  const big = getProfile()?.big;
  if (!res || !big?.on) return null;
  const head = el('div', { class: 'big-res-head' }, el('b', {}, res.done ? 'The picture is complete!' : 'Big picture'), el('span', { class: 'complete-xp' }, `${t('New tiles')}: ${res.tiles}`));
  if (!big.cur || (!res.gained && !res.done)) return el('div', { class: 'big-res' }, head, el('span', { class: 'sp-muted' }, 'The tiles wait for the next picture. Choose it in the profile'));
  return el('div', { class: 'big-res' }, head, bigCanvas(big.cur), meter(big.cur));
}

// ---------- choosing a picture ----------
async function begin(item, opts) {
  const big = getProfile().big;
  startBig(big, item, opts);
  await updateProfile({ big });
}
/** A random still picture by the wishes for the gallery: not the current one, and those from the album only at the end. */
async function randomFrom(big) {
  const [item] = await drawFromGallery(1, { stills: true, skip: new Set([big.cur?.itemId]), last: new Set(big.album.map((x) => x.itemId)) });
  return item || null;
}
async function randomGallery() {
  const item = await randomFrom(getProfile().big);
  if (!item) return false;
  await begin(item, { secret: true });
  return true;
}

/** After a finished picture: takes the next one by itself when the player asked for that. Safe to call at any time. */
let advancing = false;
export async function advanceBig() {
  const big = getProfile()?.big;
  if (advancing || !big?.on || big.next === 'ask' || (big.cur && (!big.cur.doneAt || big.cur.seen < big.cur.open))) return;
  advancing = true;
  try {
    const id = getProfile().id;
    if (big.next === 'gallery') {
      const item = await randomFrom(big);
      if (item && getProfile().id === id) await begin(item, { secret: true });
    } else if (canRoll()) {
      const { item } = await rollAndSave(rollConfig());
      if (item && getProfile().id === id) await begin(item, { secret: true });
    }
  } catch (e) { console.warn('Big picture:', e); } finally { advancing = false; }
}

function openPicker(onPick) {
  const grid = el('div', { class: 'big-pick' }, el('span', { class: 'bb-spin lg' }));
  const m = modal({ title: 'Choose a picture', width: 820, body: grid });
  galleryItems().then(async (all) => {
    const items = all.filter((x) => isStill(x) && visOf(x) !== 'hide').sort((a, b) => b.addedAt - a.addedAt);
    if (!items.length) { grid.replaceChildren(el('div', { class: 'sp-muted' }, 'Your image gallery is empty')); return; }
    const boxes = new Map();
    grid.replaceChildren(...items.map((x) => {
      const b = el('button', { type: 'button', class: 'big-pick-card' + (visOf(x) === 'blur' ? ' blurred' : ''), title: x.name, 'data-id': x.id, onclick: () => { m.close(); onPick(x); } });
      boxes.set(x.id, b);
      return b;
    }));
    const obs = new IntersectionObserver(async (seen) => {
      const ids = seen.filter((s) => s.isIntersecting).map((s) => { obs.unobserve(s.target); return s.target.dataset.id; });
      for (let i = 0; i < ids.length; i += 48) {
        const thumbs = await platform.galleryThumbs(ids.slice(i, i + 48));
        for (const [id, src] of Object.entries(thumbs || {})) if (src) boxes.get(id)?.append(el('img', { src, alt: '' }));
      }
    }, { rootMargin: '300px' });
    for (const b of boxes.values()) obs.observe(b);
  });
}

// ---------- the tab ----------
export function renderBig(p, pane, { onChange }) {
  const big = p.big, cur = big.cur, done = !!cur?.doneAt;
  const rerender = () => onChange();
  const confirmSwap = async () => !cur || done || await confirmBox('Start another picture? Opened tiles will move to the new one.', 'Start', 'primary');
  const pick = async () => { if (await confirmSwap()) openPicker(async (x) => { await begin(x); rerender(); }); };
  const chooser = (big2) => el('div', { class: 'big-acts' },
    el('button', { class: 'btn' + (big2 ? ' primary' : ''), html: iconSvg('image', 16), onclick: pick }, el('span', {}, 'Choose from the gallery')),
    el('button', { class: 'btn', 'data-tip': 'You will not know what it is until the tiles open', html: iconSvg('shuffle', 16), onclick: async () => { if (await confirmSwap() && await randomGallery()) rerender(); } }, el('span', {}, 'Random picture')),
    platform.caps.booru ? el('button', {
      class: 'btn ad-only', html: iconSvg('sparkle', 16),
      onclick: async () => { if (await confirmSwap()) openBoardRoll({ takeLabel: 'Use as the big picture', onTake: async (item) => { await begin(item); rerender(); } }); },
    }, el('span', {}, 'Random from art boards')) : null);

  const nextSel = el('select', { class: 'input small', onchange: async (e) => { big.next = e.target.value; await updateProfile({ big }); } },
    ...BIG_NEXT.filter(([id]) => id !== 'boards' || canRoll()).map(([id, name]) => el('option', { value: id, selected: big.next === id }, name)));

  // the name follows the same setting as the cards of the gallery
  const names = !!getSettings().showGalleryNames;
  const title = !cur ? null : cur.secret ? el('b', {}, 'Mystery picture') : names ? el('b', { 'data-notr': '' }, cur.name) : null;
  const main = cur
    ? [
      bigCanvas(cur, { onReady: () => {} }),
      meter(cur),
      el('div', { class: 'big-title' },
        title,
        el('span', { class: 'sp-muted' }, `${t('Puzzles completed')}: ${cur.puzzles}`)),
      done ? el('p', { class: 'big-done' }, 'The picture is complete and waits in the album. Choose the next one!') : null,
      chooser(done),
    ]
    : [el('div', { class: 'big-start' },
      el('span', { class: 'big-start-ic', html: iconSvg('image', 40) }),
      el('b', {}, 'Choose the first picture'),
      el('span', { class: 'sp-muted' }, 'It will be covered with about a hundred tiles. Completed puzzles open them')),
    chooser(true)];

  const album = [...big.album].reverse();
  const albumBox = el('div', { class: 'big-album' });
  if (album.length) {
    (async () => {
      const items = new Map((await galleryItems()).map((x) => [x.id, x]));
      const list = album.map((x) => ({ ...x, item: items.get(x.itemId) })).filter((x) => x.item && visOf(x.item) !== 'hide');
      const thumbs = {};
      for (let i = 0; i < list.length; i += 48) Object.assign(thumbs, await platform.galleryThumbs(list.slice(i, i + 48).map((x) => x.itemId)));
      const shown = new Set();
      albumBox.replaceChildren(...list.map((x, i) => el('button', {
        type: 'button', class: 'big-album-card' + (visOf(x.item) === 'blur' ? ' blurred' : ''), title: x.name,
        onclick: () => openGalleryViewer({
          items: list.map((y) => y.item), index: i, thumbOf: (id) => thumbs[id],
          blurred: (it) => visOf(it) === 'blur' && !shown.has(it.id), reveal: (it) => shown.add(it.id),
        }),
      }, el('span', { class: 'big-album-pic' }, thumbs[x.itemId] ? el('img', { src: thumbs[x.itemId], alt: '' }) : null),
      names ? el('span', { class: 'big-album-name', 'data-notr': '' }, x.name) : null, el('span', { class: 'sp-muted', 'data-notr': '' }, day(x.doneAt)))));
    })();
  }

  pane.replaceChildren(...[
    el('div', { class: 'prof-section big-main' }, el('div', { class: 'set-section-title' }, 'Big picture'), ...main.filter(Boolean)),
    el('div', { class: 'prof-section' },
      el('div', { class: 'big-rule' }, el('span', { html: iconSvg('shape', 16) }), el('span', {}, 'One tile for every 50 pieces of a completed puzzle')),
      el('div', { class: 'big-rule f-levels' }, el('span', { html: iconSvg('crown', 16) }), el('span', {}, `${TILES_PER_LEVEL} tiles for a new level`)),
      big.bank ? el('div', { class: 'big-rule' }, el('span', { html: iconSvg('box', 16) }), el('span', {}, `Tiles waiting for the next picture: ${big.bank}`)) : null,
      el('label', { class: 'big-next' }, el('span', {}, 'The next picture'), nextSel)),
    el('div', { class: 'prof-section' }, el('div', { class: 'set-section-title' }, 'How random pictures are chosen'),
      el('div', { class: 'big-wish' }, el('b', {}, 'From the gallery'), galleryWishLine({ stills: true })),
      canRoll() ? el('div', { class: 'big-wish ad-only' }, el('b', {}, 'From art boards'), boardWishLine()) : null),
    album.length ? el('div', { class: 'prof-section' }, el('div', { class: 'set-section-title' }, 'Album'), albumBox) : null,
  ].filter(Boolean));
}
