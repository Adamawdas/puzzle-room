// Looking at gallery pictures and videos in full size: arrows go through the shown list, the puzzle is made from here.

import { el } from './ui.js';
import { iconSvg } from './icons.js';
import { platform } from './platform.js';
import { openMediaStage } from './media-stage.js';
import { isVideoMime } from '../../shared/gallery-logic.js';

const KEEP = 5; // files kept in memory: the current one and its neighbours

const fmtSize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n > 0 ? `${Math.max(1, Math.round(n / 1024))} KB` : '');
const isVid = (x) => !!(x.isVideo || isVideoMime(x.mime));

/**
 * @param items     gallery items in the order of the grid
 * @param thumbOf   (id) => data URL or null, shown until the file is read
 * @param blurred   (item) => boolean, sensitive pictures that were not revealed yet
 * @param reveal    (item) => void
 * @param actions   (item, close) => [{ icon, label, kind, cls, onClick }]
 * @param onTag     (tag) => void, optional
 */
export function openGalleryViewer({ items, index = 0, thumbOf = () => null, blurred = () => false, reveal = null, actions = () => [], onTag = null }) {
  if (!items.length) return null;
  let cur = Math.max(0, Math.min(items.length - 1, index)), token = 0;
  const urls = new Map(); // id -> Promise<blob url | null>
  const drop = (id) => { urls.get(id)?.then((u) => u && URL.revokeObjectURL(u)); urls.delete(id); };
  const fileUrl = (item) => {
    let p = urls.get(item.id);
    if (p) urls.delete(item.id); // becomes the newest
    else p = platform.galleryReadFile(item.id).then((f) => URL.createObjectURL(new Blob([f.data], { type: f.mime || item.mime })), () => null);
    urls.set(item.id, p);
    while (urls.size > KEEP) drop(urls.keys().next().value);
    return p;
  };

  const st = openMediaStage({
    cls: 'gal-viewer',
    onStep: (d) => { if (items[cur + d]) { cur += d; show(); } },
    onKey: (e) => {
      const vid = st.mediaBox.querySelector('video');
      if (e.key === 'Enter' && !e.target.closest?.('button')) { st.sidebar.querySelector('.bb-lb-acts .primary')?.click(); return true; }
      if (e.key !== ' ' || !vid) return false;
      if (vid.paused) vid.play().catch(() => {}); else vid.pause();
      return true;
    },
    onClose: () => { token++; for (const id of [...urls.keys()]) drop(id); },
  });

  async function show() {
    const my = ++token, item = items[cur], video = isVid(item), veil = blurred(item);
    st.reset();
    st.prevBtn.disabled = !items[cur - 1];
    st.nextBtn.disabled = !items[cur + 1];
    st.stage.querySelector('.gal-blur-veil')?.remove();
    const pill = (text) => (text ? el('span', { class: 'bb-meta-pill', 'data-notr': '' }, text) : null);
    const dur = video && item.duration ? `${Math.floor(item.duration / 60)}:${String(Math.floor(item.duration % 60)).padStart(2, '0')}` : '';
    st.sidebar.replaceChildren(
      el('div', { class: 'bb-lb-side-head' },
        el('span', { class: 'sp-muted', 'data-notr': '' }, `${cur + 1} / ${items.length}`),
        el('button', { type: 'button', class: 'icon-btn', 'data-tip': 'Close (Esc)', html: iconSvg('close', 18), onclick: () => st.close() })),
      el('div', { class: 'bb-lb-title', 'data-notr': '' }, item.name),
      el('div', { class: 'bb-lb-meta' },
        pill((item.mime || '').split('/')[1]?.replace('jpeg', 'jpg').toUpperCase()), pill(item.width && item.height ? `${item.width}×${item.height}` : ''), pill(fmtSize(item.size)), pill(dur),
        el('span', { class: `rating-pill ad-only rating-${item.rating || 'sfw'}` }, (item.rating || 'sfw').toUpperCase())),
      el('div', { class: 'bb-lb-acts' }, ...actions(item, st.close).filter(Boolean).map((a) => el('button', {
        type: 'button', class: `btn ${a.kind || ''} ${a.cls || ''}`, html: iconSvg(a.icon, 15), onclick: a.onClick,
      }, el('span', {}, a.label)))),
      ...(item.tags?.length ? [
        el('div', { class: 'bb-lb-tags-lbl' }, 'Tags'),
        el('div', { class: 'bb-lb-tags' }, ...item.tags.map((tag) => el('button', {
          type: 'button', class: 'gal-tag bb-lb-tag' + (tag.startsWith('meta:') ? ' meta' : ''), 'data-notr': '',
          onclick: onTag ? () => { st.close(); onTag(tag); } : null,
        }, tag)))] : []));

    const thumb = thumbOf(item.id);
    const img = el('img', { class: 'bb-lb-img' + (thumb && item.width ? ' sized' : ''), alt: '', draggable: 'false', src: thumb || null, width: item.width || null, height: item.height || null });
    st.mediaBox.replaceChildren(img);
    st.mediaBox.classList.toggle('blurred', veil);
    if (veil) {
      st.spinner.classList.add('hidden');
      st.stage.append(el('div', { class: 'gal-blur-veil' },
        el('span', { class: `rating-pill rating-${item.rating}` }, String(item.rating).toUpperCase()),
        el('button', { type: 'button', class: 'btn', html: iconSvg('eye', 15), onclick: () => { reveal?.(item); show(); } }, el('span', {}, 'Show'))));
      return;
    }
    st.spinner.classList.remove('hidden');
    const url = await fileUrl(item);
    if (my !== token) return;
    const fail = () => { if (my === token) st.mediaBox.replaceChildren(el('div', { class: 'bb-lb-fail' }, 'Could not open this file')); };
    st.spinner.classList.add('hidden');
    if (!url) { fail(); return; }
    if (video) {
      const vid = el('video', { class: 'bb-lb-img', controls: true, loop: true, playsinline: true, width: item.width || null, height: item.height || null, poster: thumb || null });
      vid.muted = true; // starts by itself without a sound, the sound is one click away
      vid.autoplay = true;
      vid.addEventListener('error', fail);
      vid.src = url;
      st.mediaBox.replaceChildren(vid);
    } else {
      const full = el('img', { class: 'bb-lb-img', alt: '', draggable: 'false' });
      full.addEventListener('error', fail);
      full.src = url;
      try { await full.decode(); } catch {}
      if (my !== token) return;
      if (full.naturalWidth) st.mediaBox.replaceChildren(full);
    }
    const next = items[cur + 1];
    if (next && !isVid(next) && !blurred(next)) fileUrl(next);
  }
  show();
  return st;
}
