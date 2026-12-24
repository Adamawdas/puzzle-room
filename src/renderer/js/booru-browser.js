// Visual online preview browser & interactive zoom/pan/rotate lightbox
// for all 8 Booru boards and 4 open-access Museum / Space galleries.
// All remote images are fetched through platform.galleryFetchPreview (safe-fetch / AndroidBridge)
// and rendered via blob: URLs to keep strict CSP intact.

import { el, modal, toast } from './ui.js';
import { iconSvg } from './icons.js';
import { openMediaStage } from './media-stage.js';
import { platform } from './platform.js';
import { getSettings, setSettings } from './settings.js';
import { t } from './i18n.js';
import { INBOX_PACK_ID } from '../../shared/gallery-logic.js';
import {
  BOORU_SITES, BOORU_DEFAULT_SITE, cleanBooruPackLabel, booruPostKey,
} from '../../shared/booru.js';

const MUSEUM_PRESETS = [
  'Vincent van Gogh', 'Claude Monet', 'Hokusai', 'Rembrandt',
  'Leonardo da Vinci', 'Landscape', 'Seascape', 'Nebula', 'Galaxy',
];
const BROWSE_LIMIT_OPTIONS = [24, 50, 100, 200];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class PreviewLoader {
  constructor(maxConcurrent = 6) {
    this.maxConcurrent = maxConcurrent;
    this.active = 0;
    this.queue = [];
    this.cache = new Map();     // url -> blobUrl | null
    this.inflight = new Map();  // url -> Promise<blobUrl | null>
    this.disposed = false;
  }

  getCached(url) {
    return url ? (this.cache.get(url) || null) : null;
  }

  load(url, opts = {}, priority = false) {
    if (!url || this.disposed) return Promise.resolve(null);
    if (this.cache.has(url)) return Promise.resolve(this.cache.get(url));
    if (this.inflight.has(url)) return this.inflight.get(url);

    let resolveFn;
    const promise = new Promise((res) => { resolveFn = res; });
    this.inflight.set(url, promise);
    const task = { url, opts, resolve: resolveFn };
    if (priority) this.queue.unshift(task);
    else this.queue.push(task);
    this._pump();
    return promise;
  }

  _pump() {
    while (!this.disposed && this.active < this.maxConcurrent && this.queue.length) {
      const task = this.queue.shift();
      this.active++;
      platform.galleryFetchPreview(task.url, task.opts)
        .then((res) => {
          if (this.disposed || !res?.data) {
            task.resolve(null);
            return;
          }
          const blobUrl = URL.createObjectURL(new Blob([res.data], { type: res.mime || 'image/jpeg' }));
          this.cache.set(task.url, blobUrl);
          task.resolve(blobUrl);
        })
        .catch(() => {
          if (!this.disposed) this.cache.set(task.url, null);
          task.resolve(null);
        })
        .finally(() => {
          this.inflight.delete(task.url);
          this.active--;
          this._pump();
        });
    }
  }

  dispose() {
    this.disposed = true;
    for (const task of this.queue) task.resolve(null);
    this.queue.length = 0;
    for (const url of this.cache.values()) {
      if (url) { try { URL.revokeObjectURL(url); } catch {} }
    }
    this.cache.clear();
    this.inflight.clear();
  }
}

export function openBooruBrowserModal({
  packs = [],
  packOptionsFn = () => [],
  policy = {},
  initial = {},
  onGalleryChanged = null,
  onQueueChanged = null,
  onCreateFromItemId = null,
} = {}) {
  const safeMode = !!policy.safeMode;
  const nsfwMode = safeMode ? 'hide' : (policy.nsfwMode || 'blur');
  const nsflMode = safeMode ? 'hide' : (policy.nsflMode || 'blur');

  const savedSettings = getSettings();
  let site = initial.site && BOORU_SITES.some((s) => s.id === initial.site) ? initial.site : BOORU_DEFAULT_SITE;
  let mediaFilter = initial.mediaFilter || 'all';
  let ratingFilter = safeMode ? 'sfw' : (initial.ratingFilter || 'any');
  let hideSaved = initial.hideSaved !== undefined ? !!initial.hideSaved : !!savedSettings.booruHideSaved;
  let batchSize = BROWSE_LIMIT_OPTIONS.includes(Number(savedSettings.booruBrowseLimit)) ? Number(savedSettings.booruBrowseLimit) : 24;
  let activePageLimit = 24;
  let page = 1;
  let hasMore = false;
  let loading = false;
  let stopRequested = false;
  let searchSeq = 0;
  let posts = [];
  let postIndexByKey = new Map();
  let lastQuery = '';
  const selectedKeys = new Set();
  const savedKeys = new Set();        // postKey -> already in gallery
  const sessionSavedKeys = new Set(); // postKey -> saved during this browse session (kept visible until toggled/re-searched)
  const savedItemIds = new Map();     // postKey -> gallery itemId (for Make puzzle)
  const downloadingKeys = new Set();
  const revealedKeys = new Set();
  const cardRefs = new Map();         // postKey -> { card, thumb, chk, badgeWrap, dlBtn, observed }

  const loader = new PreviewLoader(6);
  let lightboxClose = null;
  let lightboxSync = null;

  function isPostVisible(post) {
    if (!post) return false;
    if (!hideSaved) return true;
    const key = booruPostKey(post);
    if (!savedKeys.has(key)) return true;
    return sessionSavedKeys.has(key);
  }

  function getVisibleIndices(includeIdx = -1) {
    const out = [];
    for (let i = 0; i < posts.length; i++) {
      if (i === includeIdx || isPostVisible(posts[i])) out.push(i);
    }
    return out;
  }

  // Live updates when a queued download_posts job finishes an item
  const offProgress = platform.onBooruProgress((msg) => {
    const ev = msg?.event;
    if (ev?.type === 'item_added' && ev.postKey) {
      savedKeys.add(ev.postKey);
      sessionSavedKeys.add(ev.postKey);
      if (ev.itemId) savedItemIds.set(ev.postKey, ev.itemId);
      selectedKeys.delete(ev.postKey);
      syncCardState(ev.postKey);
      updateFooter();
      lightboxSync?.();
    }
  });

  // ---------- Controls ----------
  const booruGroup = el('optgroup', { label: t('Art boards (Booru)') }, ...BOORU_SITES.filter((s) => s.group !== 'museum').map((s) =>
    el('option', { value: s.id, selected: s.id === site }, `${s.name} - ${t(s.desc)}`)));
  const museumGroup = el('optgroup', { label: t('Museums & Fine Art (Free)') }, ...BOORU_SITES.filter((s) => s.group === 'museum').map((s) =>
    el('option', { value: s.id, selected: s.id === site }, `${s.name} - ${t(s.desc)}`)));
  const siteSel = el('select', { class: 'input bb-site-sel' }, booruGroup, museumGroup);

  const queryIn = el('input', {
    class: 'input bb-query-in',
    value: initial.tags || '',
    placeholder: 'e.g. artist_name or paste search URL',
  });
  const searchBtn = el('button', {
    type: 'button',
    class: 'btn primary bb-search-btn',
    html: iconSvg('search', 15) + `<span>${t('Search')}</span>`,
    onclick: () => runSearch(true),
  });

  const excIn = el('input', {
    class: 'input bb-exc-in',
    value: initial.excludeTags || '',
    placeholder: 'Exclude tags (optional)',
  });

  const makeSeg = (opts, cur, onSet, { notr = false } = {}) => {
    const box = el('div', { class: 'seg bb-seg' });
    const btns = [];
    for (const [val, lbl] of opts) {
      const b = el('button', {
        type: 'button',
        class: 'seg-btn' + (cur === val ? ' on' : ''),
        ...(notr ? { 'data-notr': '' } : {}),
        onclick: () => {
          onSet(val);
          for (const x of btns) x.classList.remove('on');
          b.classList.add('on');
        },
      }, lbl);
      btns.push(b);
      box.append(b);
    }
    return box;
  };

  const mediaSegWrap = el('div', { class: 'bb-filter-grp' },
    makeSeg([['all', 'All'], ['image', 'Images'], ['video', 'Videos']], mediaFilter, (v) => { mediaFilter = v; }));
  const ratingSegWrap = safeMode
    ? el('span', { class: 'bb-safe-pill' }, 'SFW')
    : el('div', { class: 'bb-filter-grp' },
        makeSeg([['any', 'Any'], ['sfw', 'SFW'], ['nsfw', 'NSFW']], ratingFilter, (v) => { ratingFilter = v; }));

  const hideSavedIn = el('input', { type: 'checkbox', checked: hideSaved });
  hideSavedIn.addEventListener('change', () => {
    hideSaved = hideSavedIn.checked;
    sessionSavedKeys.clear();
    setSettings({ booruHideSaved: hideSaved });
    applyVisibilityFilter();
  });
  const hideSavedLbl = el('label', {
    class: 'bb-hide-saved',
    'data-tip': 'Skip images that are already in your gallery',
  }, hideSavedIn, el('span', {}, 'Hide saved'));

  const limitWrap = el('div', {
    class: 'bb-limit-grp',
    'data-tip': 'How many results to load per search or Load more',
  },
    el('span', { class: 'sp-muted' }, 'Load'),
    makeSeg(BROWSE_LIMIT_OPTIONS.map((n) => [n, String(n)]), batchSize, (n) => {
      batchSize = n;
      setSettings({ booruBrowseLimit: batchSize });
      updateLoadMoreLabel();
    }, { notr: true }));

  const filterRow = el('div', { class: 'bb-filter-row' },
    excIn,
    mediaSegWrap,
    ratingSegWrap,
    hideSavedLbl,
    limitWrap);

  const museumPresetRow = el('div', { class: 'presets bb-presets' },
    ...MUSEUM_PRESETS.map((q) => el('button', {
      type: 'button',
      class: 'chip',
      'data-notr': '',
      onclick: () => { queryIn.value = q; runSearch(true); },
    }, q)));

  const packSel = el('select', { class: 'input bb-pack-sel' },
    el('option', { value: '__inbox_auto__', selected: !initial.packChoice || initial.packChoice === '__inbox_auto__' }, 'Inbox / author subfolder (auto)'),
    el('option', { value: INBOX_PACK_ID, selected: initial.packChoice === INBOX_PACK_ID }, 'Inbox (directly)'),
    el('option', { value: '__auto__', selected: initial.packChoice === '__auto__' }, 'Auto top-level pack'),
    el('option', { value: '', selected: initial.packChoice === '' }, 'Unsorted'),
    ...packOptionsFn(initial.packChoice && !['__inbox_auto__', '__auto__', INBOX_PACK_ID].includes(initial.packChoice) ? initial.packChoice : null));

  const statusLine = el('div', { class: 'bb-status sp-muted' });
  const gridWrap = el('div', { class: 'bb-grid-wrap' });
  const gridEl = el('div', { class: 'bb-grid' });
  const loadMoreBtn = el('button', {
    type: 'button',
    class: 'btn bb-more-btn hidden',
    onclick: () => runSearch(false),
  }, `Load more (+${batchSize})`);
  const stopLoadBtn = el('button', {
    type: 'button',
    class: 'btn small danger hidden',
    onclick: () => { stopRequested = true; stopLoadBtn.disabled = true; },
  }, 'Stop');
  const moreRow = el('div', { class: 'bb-more-row' }, loadMoreBtn, stopLoadBtn);
  const emptyTitleEl = el('div', { class: 'bb-empty-title' }, 'Search art boards or free museums');
  const emptySubEl = el('div', { class: 'sp-muted' }, 'Inspect, zoom and rotate any image before saving favorites individually or as a batch.');
  const emptyActionsEl = el('div', { class: 'bb-empty-acts hidden' });
  const emptyEl = el('div', { class: 'bb-empty' },
    el('div', { class: 'bb-empty-ic', html: iconSvg('search', 38) }),
    emptyTitleEl,
    emptySubEl,
    emptyActionsEl);
  gridWrap.append(emptyEl, gridEl, moreRow);

  // Bottom bar
  const selCountEl = el('span', { class: 'bb-sel-cnt' }, `${t('Selected')}: 0`);
  const selAllBtn = el('button', {
    type: 'button',
    class: 'btn bb-foot-btn',
    disabled: true,
    onclick: () => {
      const visible = posts.filter((p) => isPostVisible(p));
      const unsaved = visible.filter((p) => !savedKeys.has(booruPostKey(p)));
      const target = unsaved.length ? unsaved : visible;
      for (const p of target) selectedKeys.add(booruPostKey(p));
      for (const k of cardRefs.keys()) syncCardState(k);
      updateFooter();
    },
  }, 'Select all');
  const selClearBtn = el('button', {
    type: 'button',
    class: 'btn ghost bb-foot-btn',
    disabled: true,
    onclick: () => {
      selectedKeys.clear();
      for (const k of cardRefs.keys()) syncCardState(k);
      updateFooter();
    },
  }, 'Clear');
  const dlSelectedBtn = el('button', {
    type: 'button',
    class: 'btn primary bb-dl-btn',
    disabled: true,
    onclick: () => downloadSelected(),
    html: iconSvg('download', 16) + `<span>${t('Download selected')}</span>`,
  });

  const footBar = el('div', { class: 'bb-foot' },
    el('div', { class: 'bb-foot-left' }, selCountEl, selAllBtn, selClearBtn),
    el('div', { class: 'bb-foot-right' },
      el('div', { class: 'bb-pack-wrap' },
        el('span', { class: 'sp-muted bb-pack-lbl' }, 'Pack'),
        packSel),
      dlSelectedBtn));

  // ---------- Helpers ----------
  function getSiteCred(s = site) {
    const info = BOORU_SITES.find((x) => x.id === s);
    if (info?.noAuth) return null;
    return (getSettings().booruCreds || {})[s] || null;
  }

  function getPackTarget(queryText = lastQuery || queryIn.value.trim(), s = site) {
    const choice = packSel.value;
    const useInbox = choice === '__inbox_auto__';
    const packId = (choice && choice !== '__auto__' && choice !== '__inbox_auto__') ? choice : null;
    const autoPackName = (useInbox || choice === '__auto__') ? cleanBooruPackLabel(queryText, s) : '';
    return { packId, useInbox, autoPackName };
  }

  function syncSiteUi() {
    const info = BOORU_SITES.find((s) => s.id === site);
    const isMuseum = info?.group === 'museum';
    museumPresetRow.style.display = isMuseum ? 'flex' : 'none';
    mediaSegWrap.style.display = isMuseum ? 'none' : '';
    ratingSegWrap.style.display = isMuseum ? 'none' : '';
    queryIn.placeholder = t(isMuseum
      ? 'e.g. Vincent van Gogh, Claude Monet, landscape, starry night'
      : 'e.g. artist_name or paste e621 / gelbooru search URL');
  }

  siteSel.addEventListener('change', () => {
    site = siteSel.value;
    syncSiteUi();
  });
  queryIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); runSearch(true); }
  });
  excIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); runSearch(true); }
  });
  syncSiteUi();

  function isBlurredPost(post, key) {
    if (revealedKeys.has(key)) return false;
    if (post.rating === 'nsfl') return nsflMode === 'blur' || nsflMode === 'hide';
    if (post.rating === 'nsfw') return nsfwMode === 'blur' || nsfwMode === 'hide';
    return false;
  }

  function updateLoadMoreLabel() {
    if (!loading) loadMoreBtn.textContent = `${t('Load more')} (+${batchSize})`;
  }

  function updateFooter() {
    const visibleCount = posts.reduce((acc, p) => acc + (isPostVisible(p) ? 1 : 0), 0);
    const n = selectedKeys.size;
    selCountEl.textContent = `${t('Selected')}: ${n}`;
    selAllBtn.disabled = visibleCount === 0;
    selClearBtn.disabled = n === 0;
    dlSelectedBtn.disabled = n === 0;
    const lbl = dlSelectedBtn.querySelector('span');
    if (lbl) lbl.textContent = n > 0 ? `${t('Download selected')} (${n})` : t('Download selected');
  }

  let emptyNote = ''; // why the board found nothing
  function updateStatusAndEmpty(hadError = false) {
    if (hadError && !posts.length) return;
    let visCount = 0;
    let hiddenCount = 0;
    for (const p of posts) {
      if (isPostVisible(p)) visCount++;
      else hiddenCount++;
    }
    const siteObj = BOORU_SITES.find((s) => s.id === site);
    if (!posts.length) {
      emptyEl.classList.remove('hidden');
      emptyTitleEl.textContent = t('Nothing found');
      emptySubEl.textContent = t(emptyNote || 'Try different tags, another artist name, or another site.');
      emptyActionsEl.classList.add('hidden');
      emptyActionsEl.innerHTML = '';
      statusLine.textContent = `${t('Results')}: 0`;
    } else if (visCount === 0 && hiddenCount > 0) {
      emptyEl.classList.remove('hidden');
      emptyTitleEl.textContent = t('All loaded results are already in your gallery');
      emptySubEl.textContent = t('Load more pages or uncheck "Hide saved" to view them.');
      emptyActionsEl.classList.remove('hidden');
      emptyActionsEl.replaceChildren(
        hasMore
          ? el('button', { type: 'button', class: 'btn small primary', onclick: () => runSearch(false) }, `${t('Load more')} (+${batchSize})`)
          : null,
        el('button', {
          type: 'button',
          class: 'btn small',
          onclick: () => {
            hideSaved = false;
            hideSavedIn.checked = false;
            setSettings({ booruHideSaved: false });
            applyVisibilityFilter();
          },
        }, 'Show saved'),
      );
      statusLine.textContent = `${siteObj?.name || site} · ${t('Results')}: 0 · ${hiddenCount} ${t('saved hidden')} (${t('page')} ${page})`;
    } else {
      emptyEl.classList.add('hidden');
      emptyActionsEl.classList.add('hidden');
      const hiddenPart = hiddenCount > 0 ? ` · ${hiddenCount} ${t('saved hidden')}` : '';
      statusLine.textContent = `${siteObj?.name || site} · ${t('Results')}: ${visCount}${hiddenPart} (${t('page')} ${page})`;
    }
    loadMoreBtn.classList.toggle('hidden', !hasMore || visCount === 0);
    updateLoadMoreLabel();
    updateFooter();
  }

  function applyVisibilityFilter() {
    for (const p of posts) {
      const key = booruPostKey(p);
      const ref = cardRefs.get(key);
      if (!ref) continue;
      const vis = isPostVisible(p);
      ref.card.classList.toggle('hidden', !vis);
      if (!vis) {
        selectedKeys.delete(key);
        syncCardState(key);
      } else if (!ref.observed) {
        ref.observed = true;
        ioObs.observe(ref.thumb);
      }
    }
    if (posts.length || lastQuery) updateStatusAndEmpty();
    else updateFooter();
  }

  function syncCardState(key) {
    const ref = cardRefs.get(key);
    if (!ref) return;
    const sel = selectedKeys.has(key);
    const saved = savedKeys.has(key);
    const busy = downloadingKeys.has(key);
    ref.card.classList.toggle('selected', sel);
    ref.card.classList.toggle('saved', saved);
    ref.chk.classList.toggle('on', sel);
    ref.chk.textContent = sel ? '✓' : '';
    if (ref.savedBadge) ref.savedBadge.classList.toggle('hidden', !saved);
    if (ref.dlBtn) {
      ref.dlBtn.disabled = busy;
      ref.dlBtn.classList.toggle('saved', saved);
      ref.dlBtn.innerHTML = busy
        ? '<span class="bb-spin"></span>'
        : iconSvg(saved ? 'check' : 'download', 14);
      ref.dlBtn.setAttribute('data-tip', t(saved ? 'Saved in gallery' : 'Download this image'));
    }
  }

  async function downloadSinglePost(post) {
    const key = booruPostKey(post);
    if (downloadingKeys.has(key)) return null;
    downloadingKeys.add(key);
    syncCardState(key);
    lightboxSync?.();
    try {
      const target = getPackTarget(lastQuery || queryIn.value.trim(), post.site);
      const res = await platform.galleryBooruImportPost(post, {
        ...target,
        credentials: getSiteCred(post.site),
      });
      savedKeys.add(key);
      sessionSavedKeys.add(key);
      if (res?.itemId) savedItemIds.set(key, res.itemId);
      selectedKeys.delete(key);
      if (res?.status === 'duplicate') toast('Already in gallery', 'info', 2200);
      else toast('Saved to gallery', 'info', 2200);
      onGalleryChanged?.();
      return res;
    } catch (e) {
      toast('Error: ' + e.message, 'error', 3600);
      return null;
    } finally {
      downloadingKeys.delete(key);
      syncCardState(key);
      updateFooter();
      lightboxSync?.();
    }
  }

  async function downloadSelected() {
    const chosen = posts.filter((p) => selectedKeys.has(booruPostKey(p)));
    if (!chosen.length) return;
    if (chosen.length === 1) {
      await downloadSinglePost(chosen[0]);
      return;
    }
    const target = getPackTarget(lastQuery || queryIn.value.trim(), site);
    try {
      await platform.galleryBooruEnqueuePosts(chosen, {
        ...target,
        tags: lastQuery || queryIn.value.trim(),
        label: `${cleanBooruPackLabel(lastQuery || queryIn.value.trim(), site)} (${chosen.length})`,
        credentials: getSiteCred(site),
      });
      toast(`${t('Queued for download')}: ${chosen.length}`, 'info', 3000);
      selectedKeys.clear();
      for (const k of cardRefs.keys()) syncCardState(k);
      updateFooter();
      onQueueChanged?.();
    } catch (e) {
      toast('Error: ' + e.message, 'error', 4000);
    }
  }

  // Lazy thumbnail loader using IntersectionObserver inside the scrollable grid
  const ioObs = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const thumbEl = entry.target;
      ioObs.unobserve(thumbEl);
      const url = thumbEl.dataset.thumbUrl;
      const pSite = thumbEl.dataset.postSite;
      const ref = thumbEl.dataset.postSource || '';
      if (!url) continue;
      const cached = loader.getCached(url);
      if (cached) {
        mountThumbImg(thumbEl, cached);
        continue;
      }
      loader.load(url, { site: pSite, credentials: getSiteCred(pSite), referer: ref }, false)
        .then((blobUrl) => {
          if (!thumbEl.isConnected) return;
          if (blobUrl) mountThumbImg(thumbEl, blobUrl);
          else {
            thumbEl.classList.add('err');
            const ph = thumbEl.querySelector('.bb-ph');
            if (ph) ph.textContent = '!';
          }
        });
    }
  }, { root: gridWrap, rootMargin: '240px 0px' });

  function mountThumbImg(thumbEl, blobUrl) {
    const ph = thumbEl.querySelector('.bb-ph');
    const img = el('img', { src: blobUrl, alt: '', decoding: 'async' });
    if (ph) ph.replaceWith(img);
    else thumbEl.prepend(img);
  }

  function makeCard(post, idx) {
    const key = booruPostKey(post);
    if (post.inGallery) savedKeys.add(key);
    const saved = savedKeys.has(key);
    const visible = isPostVisible(post);
    const blurred = isBlurredPost(post, key);
    const isAnim = post.isVideo || post.ext === 'gif' || post.tags?.includes('meta:animated');
    const dimText = post.width && post.height ? `${post.width}×${post.height}` : '';

    const chk = el('button', {
      type: 'button',
      class: 'bb-chk' + (selectedKeys.has(key) ? ' on' : ''),
      'data-tip': 'Select for batch download',
      onclick: (e) => {
        e.stopPropagation();
        if (selectedKeys.has(key)) selectedKeys.delete(key);
        else selectedKeys.add(key);
        syncCardState(key);
        updateFooter();
      },
    }, selectedKeys.has(key) ? '✓' : '');

    const savedBadge = el('span', { class: 'gal-badge used' + (saved ? '' : ' hidden') }, 'Saved');
    const dlBtn = el('button', {
      type: 'button',
      class: 'gal-qbtn' + (saved ? ' saved' : ' primary'),
      'data-tip': saved ? 'Saved in gallery' : 'Download this image',
      html: iconSvg(saved ? 'check' : 'download', 14),
      onclick: (e) => {
        e.stopPropagation();
        downloadSinglePost(post);
      },
    });
    const inspectBtn = el('button', {
      type: 'button',
      class: 'gal-qbtn',
      'data-tip': 'Inspect, zoom & rotate',
      html: iconSvg('zoomIn', 14),
      onclick: (e) => {
        e.stopPropagation();
        openLightbox(idx);
      },
    });

    const veil = blurred ? el('div', { class: 'gal-blur-veil' },
      el('span', { class: `rating-pill rating-${post.rating}` }, post.rating.toUpperCase()),
      el('button', {
        type: 'button', class: 'btn small',
        onclick: (e) => {
          e.stopPropagation();
          revealedKeys.add(key);
          thumb.classList.remove('blurred');
          veil.remove();
        },
        html: iconSvg('eye', 14) + `<span>${t('Show')}</span>`,
      })) : null;

    const thumb = el('div', {
      class: 'bb-thumb' + (blurred ? ' blurred' : ''),
      'data-thumb-url': post.thumbUrl || post.previewUrl || post.imageUrl,
      'data-post-site': post.site,
      'data-post-source': post.source || '',
    },
      el('div', { class: 'bb-ph' }, el('span', { class: 'bb-spin' })),
      veil,
      chk,
      el('div', { class: 'gal-badges' },
        post.isVideo ? el('span', { class: 'gal-badge vid' }, 'VIDEO')
          : (isAnim ? el('span', { class: 'gal-badge anim' }, 'ANIM') : null),
        savedBadge,
        !blurred && post.rating !== 'sfw' ? el('span', { class: `gal-badge r-${post.rating}` }, post.rating.toUpperCase()) : null),
      el('div', { class: 'gal-qacts' }, inspectBtn, dlBtn));

    const labelMain = post.title || (post.id ? `#${post.id}` : '');
    const labelSub = post.artist || dimText || (post.tags || []).slice(0, 2).join(', ');
    const card = el('div', {
      class: 'bb-card' + (selectedKeys.has(key) ? ' selected' : '') + (saved ? ' saved' : '') + (visible ? '' : ' hidden'),
      onclick: (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) {
          if (selectedKeys.has(key)) selectedKeys.delete(key);
          else selectedKeys.add(key);
          syncCardState(key);
          updateFooter();
        } else if (isBlurredPost(post, key)) {
          revealedKeys.add(key);
          thumb.classList.remove('blurred');
          veil?.remove();
        } else {
          openLightbox(idx);
        }
      },
    },
      thumb,
      el('div', { class: 'bb-card-info' },
        el('div', { class: 'bb-card-title', 'data-notr': '', title: labelMain }, labelMain || post.site),
        labelSub ? el('div', { class: 'bb-card-sub', 'data-notr': '', title: labelSub }, labelSub) : null));

    const ref = { card, thumb, chk, savedBadge, dlBtn, observed: false };
    cardRefs.set(key, ref);
    if (visible) {
      ref.observed = true;
      ioObs.observe(thumb);
    }
    return card;
  }

  function sitePageCap(siteId) {
    if (siteId === 'met') return 20;
    if (siteId === 'wikimedia') return 40;
    if (siteId === 'cma' || siteId === 'nasa') return 50;
    return 100;
  }

  async function runSearch(reset = true) {
    const q = queryIn.value.trim();
    if (!q) {
      toast('Enter at least one tag or artist name', 'warn', 2400);
      queryIn.focus();
      return;
    }
    if (loading && !reset) return;
    const mySeq = ++searchSeq;
    loading = true;
    stopRequested = false;
    searchBtn.disabled = true;
    loadMoreBtn.disabled = true;
    stopLoadBtn.disabled = false;
    stopLoadBtn.classList.toggle('hidden', batchSize <= 24 && !hideSaved);
    if (reset) {
      posts = [];
      postIndexByKey.clear();
      selectedKeys.clear();
      sessionSavedKeys.clear();
      cardRefs.clear();
      ioObs.disconnect();
      gridEl.innerHTML = '';
      emptyEl.classList.add('hidden');
      loadMoreBtn.classList.add('hidden');
      activePageLimit = Math.min(sitePageCap(site), Math.max(24, batchSize));
      page = 0;
      hasMore = true;
      statusLine.textContent = `${t('Searching')}…`;
    } else {
      loadMoreBtn.textContent = `${t('Loading')}…`;
    }

    let hadError = false;
    try {
      let addedVisible = 0;
      let pagesFetched = 0;
      const targetVisible = batchSize;
      const maxPagesThisRun = Math.min(12, Math.ceil(targetVisible / Math.max(1, activePageLimit)) + (hideSaved ? 6 : 2));

      while (addedVisible < targetVisible && pagesFetched < maxPagesThisRun && (pagesFetched === 0 || hasMore)) {
        if (mySeq !== searchSeq || stopRequested || loader.disposed) break;
        const nextPage = page + 1;
        const info = BOORU_SITES.find((s) => s.id === site);
        const isMuseum = info?.group === 'museum';
        const res = await platform.galleryBooruSearch({
          site,
          tags: q,
          excludeTags: excIn.value.trim(),
          page: nextPage,
          limit: activePageLimit,
          mediaFilter: isMuseum ? 'all' : mediaFilter,
          ratingFilter: safeMode ? 'sfw' : (isMuseum ? 'any' : ratingFilter),
          credentials: getSiteCred(site),
        });
        if (mySeq !== searchSeq || loader.disposed) return;

        if (pagesFetched === 0 && reset && res.site && res.site !== site) {
          site = res.site;
          siteSel.value = site;
          syncSiteUi();
          // Re-clamp activePageLimit if pasted URL switched to a museum with a smaller cap
          activePageLimit = Math.min(activePageLimit, sitePageCap(site));
        }
        lastQuery = res.query || q;
        page = res.page || nextPage;
        hasMore = !!res.hasMore;
        emptyNote = res.note || '';
        pagesFetched++;

        const frag = document.createDocumentFragment();
        let addedThisPage = 0;
        for (const p of res.posts || []) {
          if (safeMode && p.rating !== 'sfw') continue;
          if (p.rating === 'nsfw' && nsfwMode === 'hide') continue;
          if (p.rating === 'nsfl' && nsflMode === 'hide') continue;
          const key = booruPostKey(p);
          if (postIndexByKey.has(key)) continue;
          if (p.inGallery) savedKeys.add(key);
          const idx = posts.length;
          posts.push(p);
          postIndexByKey.set(key, idx);
          frag.append(makeCard(p, idx));
          addedThisPage++;
          if (isPostVisible(p)) addedVisible++;
        }
        if (addedThisPage) gridEl.append(frag);

        // Live progress update between multi-page fetches
        if (addedVisible < targetVisible && hasMore && pagesFetched < maxPagesThisRun && !stopRequested) {
          stopLoadBtn.classList.remove('hidden');
          const totalVis = posts.reduce((acc, p) => acc + (isPostVisible(p) ? 1 : 0), 0);
          statusLine.textContent = `${t('Loading')}… ${addedVisible} / ${targetVisible} (${t('Results')}: ${totalVis}, ${t('page')} ${page})`;
          loadMoreBtn.textContent = `${t('Loading')}… (${addedVisible}/${targetVisible})`;
          if (!addedThisPage && (res.posts || []).length === 0) break;
          await sleep(isMuseum ? 180 : 250);
        } else {
          break;
        }
      }

      if (mySeq !== searchSeq || loader.disposed) return;
      updateStatusAndEmpty(false);
    } catch (e) {
      if (mySeq !== searchSeq || loader.disposed) return;
      hadError = true;
      const msg = t(String(e.message).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
      statusLine.textContent = `${t('Error')}: ${msg}`;
      toast('Error: ' + msg, 'error', 6000);
      if (!posts.length) {
        emptyEl.classList.remove('hidden');
        emptyTitleEl.textContent = t('Search failed');
        emptySubEl.textContent = msg;
        emptyActionsEl.classList.add('hidden');
      } else {
        updateStatusAndEmpty(true);
      }
    } finally {
      if (mySeq === searchSeq) {
        loading = false;
        stopRequested = false;
        searchBtn.disabled = false;
        loadMoreBtn.disabled = false;
        stopLoadBtn.disabled = false;
        stopLoadBtn.classList.add('hidden');
        if (!hadError || posts.length) updateLoadMoreLabel();
      }
    }
  }

  // ---------- Interactive Zoom / Pan / Rotate Lightbox ----------
  function openLightbox(startIndex) {
    if (!posts.length) return;
    lightboxClose?.();

    let curIdx = Math.max(0, Math.min(posts.length - 1, startIndex));
    let hdLoadedForKey = null;
    let loadToken = 0;
    let mediaEl = null;

    const { root: ov, mediaBox, spinner, sidebar, prevBtn, nextBtn, reset: resetView, close: closeLb } = openMediaStage({
      onStep: (d) => step(d),
      onZoom: (z) => { if (z > 2.2) maybeLoadFullHd(); },
      onKey: (e) => {
        if (e.key === ' ') sbSelBtn.click();
        else if (e.key === 'd' || e.key === 'D') sbDlBtn.click();
        else return false;
        return true;
      },
      onClose: () => {
        if (lightboxClose === closeLb) lightboxClose = null;
        if (lightboxSync === syncSidebarActions) lightboxSync = null;
      },
    });

    // Right info & actions sidebar
    const sbTitle = el('div', { class: 'bb-lb-title', 'data-notr': '' });
    const sbArtist = el('div', { class: 'bb-lb-artist', 'data-notr': '' });
    const sbMeta = el('div', { class: 'bb-lb-meta' });
    const sbIndex = el('span', { class: 'sp-muted', 'data-notr': '' });
    const sbSelBtn = el('button', {
      type: 'button', class: 'btn',
      onclick: () => {
        const post = posts[curIdx];
        if (!post) return;
        const key = booruPostKey(post);
        if (selectedKeys.has(key)) selectedKeys.delete(key);
        else selectedKeys.add(key);
        syncCardState(key);
        updateFooter();
        syncSidebarActions();
      },
    });
    const sbDlBtn = el('button', {
      type: 'button', class: 'btn primary',
      onclick: async () => {
        const post = posts[curIdx];
        if (!post) return;
        await downloadSinglePost(post);
        syncSidebarActions();
      },
    });
    const sbPuzzleBtn = el('button', {
      type: 'button', class: 'btn primary hidden',
      html: iconSvg('play', 14) + `<span>${t('Make puzzle')}</span>`,
      onclick: () => {
        const post = posts[curIdx];
        const key = post ? booruPostKey(post) : '';
        const itemId = savedItemIds.get(key);
        if (!itemId) return;
        closeLb();
        dlg.close();
        onCreateFromItemId?.(itemId);
      },
    });
    const sbHdBtn = el('button', {
      type: 'button', class: 'btn small ghost hidden',
      onclick: () => maybeLoadFullHd(true),
    }, 'Load Full HD');
    const sbTags = el('div', { class: 'bb-lb-tags' });

    sidebar.append(
      el('div', { class: 'bb-lb-side-head' },
        sbIndex,
        el('button', { type: 'button', class: 'icon-btn', 'data-tip': 'Close (Esc)', html: iconSvg('close', 18), onclick: () => closeLb() })),
      sbTitle,
      sbArtist,
      sbMeta,
      el('div', { class: 'bb-lb-acts' }, sbDlBtn, sbSelBtn, sbPuzzleBtn, sbHdBtn),
      el('div', { class: 'bb-lb-tags-lbl' }, 'Tags'),
      sbTags);

    function syncSidebarActions() {
      const post = posts[curIdx];
      if (!post) return;
      const key = booruPostKey(post);
      const sel = selectedKeys.has(key);
      const saved = savedKeys.has(key);
      const busy = downloadingKeys.has(key);
      sbSelBtn.className = 'btn' + (sel ? ' on' : '');
      sbSelBtn.innerHTML = iconSvg(sel ? 'checkSquare' : 'check', 14) + `<span>${t(sel ? 'Selected' : 'Select')}</span>`;
      sbDlBtn.disabled = busy;
      sbDlBtn.className = 'btn ' + (saved ? '' : 'primary');
      sbDlBtn.innerHTML = busy
        ? `<span class="bb-spin"></span><span>${t('Downloading')}…</span>`
        : (iconSvg(saved ? 'check' : 'download', 14) + `<span>${t(saved ? 'Saved in gallery' : 'Download now')}</span>`);
      sbPuzzleBtn.classList.toggle('hidden', !savedItemIds.get(key) || !onCreateFromItemId);
      const hasDistinctHd = !post.isVideo && post.imageUrl && post.previewUrl && post.imageUrl !== post.previewUrl;
      sbHdBtn.classList.toggle('hidden', !hasDistinctHd || hdLoadedForKey === key);
    }

    async function maybeLoadFullHd(forceToast = false) {
      const post = posts[curIdx];
      if (!post || post.isVideo || !post.imageUrl || post.imageUrl === post.previewUrl) return;
      const key = booruPostKey(post);
      if (hdLoadedForKey === key) return;
      hdLoadedForKey = key;
      sbHdBtn.disabled = true;
      sbHdBtn.textContent = `${t('Loading')}…`;
      const myTok = loadToken;
      spinner.classList.remove('hidden');
      const url = await loader.load(post.imageUrl, { site: post.site, credentials: getSiteCred(post.site), referer: post.source || '' }, true);
      if (myTok !== loadToken || !ov.isConnected) return;
      spinner.classList.add('hidden');
      sbHdBtn.disabled = false;
      sbHdBtn.textContent = t('Load Full HD');
      if (url && mediaEl && mediaEl.tagName === 'IMG') {
        mediaEl.src = url;
        sbHdBtn.classList.add('hidden');
      } else {
        hdLoadedForKey = null;
        if (forceToast) toast('Could not load full resolution', 'warn', 2400);
      }
    }

    async function showCurrent() {
      const post = posts[curIdx];
      if (!post) return;
      const myTok = ++loadToken;
      hdLoadedForKey = null;
      resetView();

      const vis = getVisibleIndices(curIdx);
      const visPos = vis.indexOf(curIdx);
      prevBtn.disabled = visPos <= 0;
      nextBtn.disabled = visPos < 0 || visPos >= vis.length - 1;
      sbIndex.textContent = `${visPos + 1} / ${vis.length}`;
      const siteInfo = BOORU_SITES.find((s) => s.id === post.site);
      sbTitle.textContent = post.title || `${siteInfo?.name || post.site} #${post.id}`;
      sbArtist.textContent = post.artist || '';
      sbArtist.classList.toggle('hidden', !post.artist);

      const pills = [
        el('span', { class: 'bb-meta-pill', 'data-notr': '' }, siteInfo?.name || post.site),
        post.ext ? el('span', { class: 'bb-meta-pill', 'data-notr': '' }, post.ext.toUpperCase()) : null,
        post.width && post.height ? el('span', { class: 'bb-meta-pill', 'data-notr': '' }, `${post.width}×${post.height}`) : null,
        el('span', { class: `rating-pill rating-${post.rating || 'sfw'}` }, (post.rating || 'sfw').toUpperCase()),
      ];
      sbMeta.replaceChildren(...pills.filter(Boolean));

      sbTags.replaceChildren(
        ...(post.tags || []).slice(0, 60).map((tg) => el('button', {
          type: 'button',
          class: 'gal-tag bb-lb-tag' + (tg.startsWith('meta:') ? ' meta' : ''),
          'data-notr': '',
          'data-tip': 'Click to search this tag',
          onclick: () => {
            closeLb();
            queryIn.value = tg;
            runSearch(true);
          },
        }, tg)),
      );
      syncSidebarActions();

      // Immediately show cached thumbnail while fetching higher-res preview
      const thumbCached = loader.getCached(post.thumbUrl);
      mediaBox.innerHTML = '';
      if (post.isVideo) {
        const vid = el('video', {
          class: 'bb-lb-img',
          controls: true,
          loop: true,
          autoplay: true,
          muted: true,
          playsinline: true,
        });
        mediaEl = vid;
        mediaBox.append(vid);
        spinner.classList.remove('hidden');
        const vidUrl = await loader.load(post.imageUrl, { site: post.site, credentials: getSiteCred(post.site), referer: post.source || '' }, true);
        if (myTok !== loadToken || !ov.isConnected) return;
        spinner.classList.add('hidden');
        if (vidUrl) vid.src = vidUrl;
      } else {
        const img = el('img', { class: 'bb-lb-img', alt: '', draggable: 'false' });
        if (thumbCached) img.src = thumbCached;
        mediaEl = img;
        mediaBox.append(img);
        const targetUrl = post.previewUrl || post.imageUrl;
        const cachedPrev = loader.getCached(targetUrl);
        if (cachedPrev) {
          img.src = cachedPrev;
          spinner.classList.add('hidden');
        } else {
          spinner.classList.remove('hidden');
          const url = await loader.load(targetUrl, { site: post.site, credentials: getSiteCred(post.site), referer: post.source || '' }, true);
          if (myTok !== loadToken || !ov.isConnected) return;
          spinner.classList.add('hidden');
          if (url) img.src = url;
        }
        // Pre-warm next visible image preview for instant arrow navigation
        const nextIdx = visPos >= 0 && visPos + 1 < vis.length ? vis[visPos + 1] : -1;
        const nextPost = nextIdx >= 0 ? posts[nextIdx] : null;
        if (nextPost && !nextPost.isVideo && nextPost.previewUrl) {
          loader.load(nextPost.previewUrl, { site: nextPost.site, credentials: getSiteCred(nextPost.site), referer: nextPost.source || '' }, false);
        }
      }
    }

    function step(delta) {
      const vis = getVisibleIndices(curIdx);
      const pos = vis.indexOf(curIdx);
      const nextPos = pos + delta;
      if (pos < 0 || nextPos < 0 || nextPos >= vis.length) return;
      curIdx = vis[nextPos];
      showCurrent();
    }

    lightboxClose = closeLb;
    lightboxSync = syncSidebarActions;
    showCurrent();
  }

  // ---------- Modal Assembly ----------
  const body = el('div', { class: 'bb-root' },
    el('div', { class: 'bb-top' },
      el('div', { class: 'bb-search-row' }, siteSel, queryIn, searchBtn),
      museumPresetRow,
      filterRow,
      statusLine),
    gridWrap,
    footBar);

  const dlg = modal({
    title: 'Browse & preview',
    width: 1120,
    cls: 'bb-modal',
    body,
    onClose: () => {
      lightboxClose?.();
      ioObs.disconnect();
      offProgress?.();
      loader.dispose();
    },
  });

  if (initial.autoSearch && queryIn.value.trim()) {
    runSearch(true);
  } else {
    setTimeout(() => queryIn.focus(), 30);
  }
  return dlg;
}
