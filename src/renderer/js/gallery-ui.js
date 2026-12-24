// Local Image Gallery & Packs view inside Lobby:
// Bulk file/folder import with SHA-256 dedup, Packs, auto-tags + Booru MD5 lookup,
// "hide already used" filter, multi-select, and random image pool -> Create Room.

import { MAX_PICTURES } from '../../shared/sheet.js';
import { el, modal, toast, confirmBox, promptBox, contextMenu, PALETTE } from './ui.js';
import { iconSvg } from './icons.js';
import { platform } from './platform.js';
import { shownItems } from '../../shared/content-policy.js';
import { adultOpen, getProfile } from './profile.js';
import { getSettings, setSettings } from './settings.js';
import { t } from './i18n.js';
import { CONTENT_RATINGS, CONTENT_RATING_MAP, reorderTreeNode, moveTreeNodeStep } from '../../shared/library-logic.js';
import {
  defaultGalleryView, filterAndSortGallery, collectGalleryCounts,
  collectGalleryTagCounts, isGalleryItemUsed, isVideoMime, needsTagLookup, areBooruTagsCut, INBOX_PACK_ID, packDisplayPath,
} from '../../shared/gallery-logic.js';
import { BOORU_SITES, BOORU_DEFAULT_SITE, BOORU_MAX_LIMIT, cleanBooruPackLabel } from '../../shared/booru.js';
import {
  createTagEditor, createRatingPicker, openFolderDialog,
  openContentPolicyPopover, closeLibraryPopover,
} from './library-ui.js';
import { openBooruBrowserModal } from './booru-browser.js';
import { openGalleryViewer } from './gallery-viewer.js';
import { openBoardRoll } from './board-roll-ui.js';
import { ThumbLoader } from './thumb-loader.js';
import { openSettings } from './settings-ui.js';

const CARDS_PER_STEP = 120; // cards built at once; the rest are added while scrolling
const PRELOAD_MARGIN = '600px';

const GALLERY_SORTS = [
  { id: 'addedAt',   name: 'Date added' },
  { id: 'name',      name: 'Name' },
  { id: 'pixels',    name: 'Resolution' },
  { id: 'usedCount', name: 'Times used' },
];

export class GalleryView {
  constructor({ sharedPolicy, onPolicyChange, onCreateFromGallery }) {
    this.sharedPolicy = sharedPolicy;
    this.onPolicyChange = onPolicyChange;
    this.onCreateFromGallery = onCreateFromGallery;
    this.items = [];
    this.packs = [];
    this.revealedIds = new Set();
    this.selectMode = false;
    this.selectedIds = new Set();
    this.tagSearch = '';
    this.busyLookup = false;
    this.jobs = [];
    this.queueOpen = false;
    this.collapsedPacks = new Set();
    this._refreshTimer = null;
    this._thumbPending = new Set();
    this.thumbs = new ThumbLoader((ids) => platform.galleryThumbs(ids));
    this._thumbEls = new Map(); // item id -> thumbnail box of the current grid
    this._gridObservers = [];
    this._cardsShown = 0;
    this.view = { ...defaultGalleryView(), sidebarOpen: window.innerWidth > 820 && !platform.caps.mobile };

    this.sidebarEl = el('aside', { class: 'lib-sidebar' });
    this.toolbarEl = el('div', { class: 'lib-toolbar gal-toolbar' });
    this.jobBarEl = el('div', { class: 'gal-job-bar ad-only hidden' });
    this.activeBarEl = el('div', { class: 'lib-active-bar hidden' });
    this.batchBarEl = el('div', { class: 'lib-batch-bar hidden' });
    this.contentEl = el('div', { class: 'lib-content' });
    this.root = el('div', {
      class: 'lib-layout',
      onclick: (e) => { if (e.target === this.root) this._setView({ sidebarOpen: false }); }, // the dimmed area beside the open sidebar (phone)
    },
      this.sidebarEl,
      el('div', { class: 'lib-main' }, this.toolbarEl, this.jobBarEl, this.activeBarEl, this.batchBarEl, this.contentEl),
    );
    this.buildToolbar();
    this._offProg = platform.onBooruProgress((msg) => this._onBooruUpdate(msg));
    this._syncQueueState();
  }

  async _syncQueueState() {
    if (!platform.caps.gallery) return;
    try {
      const st = await platform.galleryBooruQueueState();
      if (Array.isArray(st?.jobs)) {
        this._pauseIfClosed(st.jobs);
        this.jobs = st.jobs;
        this._renderQueuePanel();
      }
    } catch {}
  }

  /** Downloads do not go on behind the back of a closed profile; the queue is kept and can be resumed. */
  _pauseIfClosed(jobs) {
    if (adultOpen()) return;
    for (const j of jobs) if (j.status === 'running' || j.status === 'queued') Promise.resolve(platform.galleryBooruPause(j.id)).catch(() => {});
  }

  _onBooruUpdate(msg) {
    if (!msg) return;
    if (Array.isArray(msg.jobs)) {
      this.jobs = msg.jobs;
      this._renderQueuePanel();
    }
    const ev = msg.event;
    if (ev?.type === 'job_done') {
      clearTimeout(this._refreshTimer);
      this._refreshTimer = null;
      if (!this.root.classList.contains('hidden')) this.refresh();
    } else if (ev?.type === 'item_added') {
      if (!this.root.classList.contains('hidden') && !this._refreshTimer) {
        this._refreshTimer = setTimeout(() => {
          this._refreshTimer = null;
          if (!this.root.classList.contains('hidden')) this.refresh();
        }, 1400);
      }
    }
  }

  _jobPct(j) {
    if (j.kind === 'download') {
      return j.limit > 0 ? Math.min(100, Math.round((j.downloaded / j.limit) * 100)) : 0;
    }
    if (j.kind === 'download_posts') {
      const done = (j.downloaded || 0) + (j.duplicates || 0) + (j.errors || 0);
      return j.limit > 0 ? Math.min(100, Math.round((done / j.limit) * 100)) : 0;
    }
    return j.total > 0 ? Math.min(100, Math.round((j.done / j.total) * 100)) : 0;
  }

  _jobSummaryText(j) {
    if (j.kind === 'download' || j.kind === 'download_posts') {
      const parts = [j.statusText ? t(j.statusText) : `${t('Downloading')} ${j.downloaded} / ${j.limit}`];
      if (j.status !== 'running' && j.status !== 'queued') {
        parts[0] = `${t('Downloaded')}: ${j.downloaded} / ${j.limit}`;
        if (j.caughtUp) parts.push(t('Caught up'));
        if (!j.downloaded && j.skippedFilter > 0) parts.push(`${t('Skipped by filters')}: ${j.skippedFilter}`);
        if (j.note) parts.push(t(j.note));
        if (j.status === 'error') parts.push(t(j.statusText));
      }
      if (j.duplicates > 0) parts.push(`${t('duplicates skipped')}: ${j.duplicates}`);
      if (j.errors > 0) parts.push(`${t('Errors')}: ${j.errors}`);
      if (j.page > 1 && (j.status === 'paused' || j.status === 'running')) parts.push(`p.${j.page}`);
      return `[${j.site}] ${j.label} · ${parts.join(' · ')}`;
    }
    const parts = [`${t('Auto-tagging')}: ${j.done} / ${j.total}`, `${t('Matched')}: ${j.matched}`];
    if (j.skippedAlreadyTagged > 0) parts.push(`${t('Skipped already tagged')}: ${j.skippedAlreadyTagged}`);
    return parts.join(' · ');
  }

  _statusLabel(st) {
    if (st === 'running') return 'Running';
    if (st === 'queued') return 'Queued';
    if (st === 'paused') return 'Paused';
    if (st === 'done') return 'Done';
    if (st === 'canceled') return 'Stopped';
    if (st === 'error') return 'Error';
    return st || '';
  }

  _renderQueuePanel() {
    const jobs = this.jobs || [];
    const active = jobs.find((j) => j.status === 'running');
    const pendingCnt = jobs.filter((j) => j.status === 'running' || j.status === 'queued').length;
    const pausedCnt = jobs.filter((j) => j.status === 'paused').length;
    const doneCnt = jobs.filter((j) => j.status === 'done' || j.status === 'canceled' || j.status === 'error').length;

    if (this.queueBtn) {
      this.queueBtn.classList.toggle('hidden', jobs.length === 0);
      this.queueBtn.classList.toggle('on', this.queueOpen || pendingCnt > 0);
      const badge = pendingCnt > 0 ? pendingCnt : (pausedCnt > 0 ? pausedCnt : jobs.length);
      const btnText = `${t('Queue')} (${badge})`;
      if (this._queueBtnText !== btnText) {
        this._queueBtnText = btnText;
        const lbl = this.queueBtn.querySelector('span');
        if (lbl) lbl.textContent = btnText;
        else this.queueBtn.innerHTML = iconSvg('list', 16) + `<span>${btnText}</span>`;
      }
    }

    const shouldShow = pendingCnt > 0 || pausedCnt > 0 || (this.queueOpen && jobs.length > 0);
    if (!shouldShow) {
      this._queueDomSig = null;
      this._queueRefs = null;
      this.jobBarEl.classList.add('hidden');
      this.jobBarEl.innerHTML = '';
      return;
    }
    this.jobBarEl.classList.remove('hidden');

    const headJob = active || jobs.find((j) => j.status === 'queued') || jobs.find((j) => j.status === 'paused') || jobs[jobs.length - 1];
    const headPct = headJob ? this._jobPct(headJob) : 0;
    const headSummary = active
      ? this._jobSummaryText(active)
      : (pausedCnt > 0
        ? `${t('Downloads paused')}: ${pausedCnt}`
        : `${t('Download queue')}: ${jobs.length}`);

    // Keep DOM nodes stable across progress ticks so clicking Queue / Pause / Stop NEVER loses a click!
    const sig = JSON.stringify([
      this.queueOpen,
      active?.id || '',
      pausedCnt > 0,
      doneCnt > 0,
      jobs.map((j) => [j.id, j.status, j.packId || '']),
    ]);
    if (sig === this._queueDomSig && this._queueRefs) {
      if (this._queueRefs.headTxt) this._queueRefs.headTxt.textContent = headSummary;
      if (this._queueRefs.headFill) this._queueRefs.headFill.style.width = headPct + '%';
      for (const j of jobs) {
        const ref = this._queueRefs.rows.get(j.id);
        if (!ref) continue;
        if (ref.txt) ref.txt.textContent = this._jobSummaryText(j);
        if (ref.fill) ref.fill.style.width = this._jobPct(j) + '%';
      }
      return;
    }
    this._queueDomSig = sig;
    const refs = { headTxt: null, headFill: null, rows: new Map() };
    this._queueRefs = refs;

    const headActs = el('div', { class: 'gal-job-acts' });
    if (active) {
      headActs.append(
        el('button', {
          type: 'button', class: 'btn small',
          onclick: () => platform.galleryBooruPause(active.id),
        }, 'Pause'),
        el('button', {
          type: 'button', class: 'btn small danger',
          onclick: () => platform.galleryCancelBooru(active.id),
        }, 'Stop'),
      );
    } else if (pausedCnt > 0) {
      const firstPaused = jobs.find((j) => j.status === 'paused');
      if (firstPaused) {
        headActs.append(el('button', {
          type: 'button', class: 'btn small primary',
          onclick: () => platform.galleryBooruResume(firstPaused.id),
        }, 'Resume'));
      }
    }
    headActs.append(el('button', {
      type: 'button', class: 'btn small ghost',
      onclick: () => { this.queueOpen = !this.queueOpen; this._renderQueuePanel(); },
    }, this.queueOpen ? 'Hide queue' : `${t('Queue')} (${jobs.length})`));

    refs.headTxt = el('div', { class: 'gal-job-txt', 'data-notr': '' }, headSummary);
    refs.headFill = active ? el('div', { class: 'pbar-fill', style: { width: headPct + '%' } }) : null;
    const headRow = el('div', { class: 'gal-job-head' },
      el('div', { class: 'gal-job-info' },
        refs.headTxt,
        refs.headFill ? el('div', { class: 'pbar' }, refs.headFill) : null),
      headActs);

    if (!this.queueOpen) {
      this.jobBarEl.replaceChildren(headRow);
      return;
    }

    const listEl = el('div', { class: 'gal-queue-list' });
    for (const j of [...jobs].reverse()) {
      const pct = this._jobPct(j);
      const rowActs = el('div', { class: 'gal-job-acts' });
      if (j.status === 'running' || j.status === 'queued') {
        rowActs.append(
          el('button', { type: 'button', class: 'btn small', onclick: () => platform.galleryBooruPause(j.id) }, 'Pause'),
          el('button', { type: 'button', class: 'btn small danger', onclick: () => platform.galleryCancelBooru(j.id) }, 'Stop'),
        );
      } else if (j.status === 'paused' || j.status === 'error') {
        rowActs.append(
          el('button', { type: 'button', class: 'btn small primary', onclick: () => platform.galleryBooruResume(j.id) }, 'Resume'),
          el('button', { type: 'button', class: 'btn small ghost', onclick: () => platform.galleryBooruRemove(j.id) }, 'Remove'),
        );
      } else {
        if ((j.kind === 'download' || j.kind === 'download_posts') && j.packId) {
          rowActs.append(el('button', {
            type: 'button', class: 'btn small',
            onclick: () => this._setView({ packId: j.packId }),
          }, 'Open'));
        }
        if (j.kind === 'download') {
          rowActs.append(el('button', {
            type: 'button', class: 'btn small',
            'data-tip': 'Download only new posts since last sync',
            onclick: async () => {
              await platform.galleryBooruRecheck(j.id);
              toast('Checking for new posts…', 'info', 2200);
            },
          }, 'Check new'));
        }
        rowActs.append(el('button', { type: 'button', class: 'btn small ghost', onclick: () => platform.galleryBooruRemove(j.id) }, 'Remove'));
      }

      const rowTxt = el('div', { class: 'gal-job-txt', 'data-notr': '' }, this._jobSummaryText(j));
      const rowFill = (j.status === 'running' || j.status === 'paused')
        ? el('div', { class: 'pbar-fill', style: { width: pct + '%' } })
        : null;
      refs.rows.set(j.id, { txt: rowTxt, fill: rowFill });

      listEl.append(el('div', { class: `gal-queue-item st-${j.status}` },
        el('span', { class: `gal-q-pill st-${j.status}` }, this._statusLabel(j.status)),
        el('div', { class: 'gal-job-info' },
          rowTxt,
          rowFill ? el('div', { class: 'pbar' }, rowFill) : null),
        rowActs));
    }

    const foot = doneCnt > 0
      ? el('div', { class: 'gal-queue-foot' },
          el('span', { class: 'sp-muted' }, 'Downloads keep running in the background while you solve puzzles.'),
          el('button', { type: 'button', class: 'btn small ghost', onclick: () => platform.galleryBooruClearDone() }, 'Clear finished'))
      : el('div', { class: 'gal-queue-foot' },
          el('span', { class: 'sp-muted' }, 'Downloads keep running in the background while you solve puzzles.'));

    this.jobBarEl.replaceChildren(headRow, listEl, foot);
  }

  _effectiveView() {
    const pol = this.sharedPolicy?.() || {};
    return {
      ...this.view,
      safeMode: !!pol.safeMode,
      nsfwMode: pol.nsfwMode || 'blur',
      nsflMode: pol.nsflMode || 'blur',
    };
  }

  _setView(patch) {
    this.view = { ...this.view, ...patch };
    if (Object.keys(patch).some((k) => k !== 'sidebarOpen')) this._cardsShown = 0; // another set of pictures
    this.render();
  }

  async refresh() {
    if (!platform.caps.gallery) return;
    const [data, qst] = await Promise.all([
      platform.galleryList(),
      platform.galleryBooruQueueState().catch(() => null),
    ]);
    this.packs = Array.isArray(data?.packs) ? data.packs : [];
    const all = Array.isArray(data?.items) ? data.items : [];
    this.items = shownItems(all, getProfile(), (x) => x.rating);
    // packs with nothing but hidden pictures: this.packs itself stays whole, because it is saved back
    this.hiddenPacks = new Set();
    if (!adultOpen()) {
      const used = new Set(this.items.map((x) => x.packId)), byId = new Map(this.packs.map((p) => [p.id, p]));
      const keep = new Set();
      const up = (id) => { for (let p = byId.get(id); p && !keep.has(p.id); p = byId.get(p.parentId)) keep.add(p.id); };
      const full = new Set(all.map((x) => x.packId));
      const hasFull = new Set();
      for (const id of full) for (let p = byId.get(id); p && !hasFull.has(p.id); p = byId.get(p.parentId)) hasFull.add(p.id);
      for (const id of used) up(id);
      for (const p of this.packs) if (hasFull.has(p.id) && !keep.has(p.id)) this.hiddenPacks.add(p.id);
    }
    if (Array.isArray(qst?.jobs)) { this._pauseIfClosed(qst.jobs); this.jobs = qst.jobs; }
    const ids = new Set(this.items.map((x) => x.id));
    for (const id of [...this.selectedIds]) if (!ids.has(id)) this.selectedIds.delete(id);
    this.thumbs.retain(ids);
    this._renderQueuePanel();
    this.render();
  }

  buildToolbar() {
    this.sidebarBtn = el('button', {
      class: 'btn icon-only',
      'data-tip': 'Sidebar',
      html: iconSvg('sidebar', 17),
      onclick: () => this._setView({ sidebarOpen: !this.view.sidebarOpen }),
    });

    this.searchIn = el('input', {
      class: 'lib-search-input',
      value: this.view.search || '',
      placeholder: 'Search tags: meta:highres -meta:animated tag*…',
    });
    this.searchClearBtn = el('button', {
      type: 'button',
      class: 'lib-search-clear hidden',
      onclick: () => {
        this.searchIn.value = '';
        this._setView({ search: '' });
        this.searchIn.focus();
      },
    }, '×');
    this.searchIn.addEventListener('input', () => this._setView({ search: this.searchIn.value }));
    const searchWrap = el('div', { class: 'lib-search' },
      el('span', { class: 'lib-search-ico', html: iconSvg('search', 15) }),
      this.searchIn,
      this.searchClearBtn);

    this.sortSel = el('select', { class: 'lib-select', 'data-tip': 'Sort by' },
      ...GALLERY_SORTS.map((s) => el('option', { value: s.id }, s.name)));
    this.sortSel.addEventListener('change', () => this._setView({ sortBy: this.sortSel.value }));

    this.sortDirBtn = el('button', {
      class: 'btn icon-only',
      'data-tip': 'Sort direction',
      onclick: () => this._setView({ sortDir: this.view.sortDir === 'asc' ? 'desc' : 'asc' }),
    });

    this.policyLabelEl = el('span', {});
    this.policyBtn = el('button', {
      class: 'btn lib-tool-btn lib-policy-btn ad-only',
      'data-tip': 'NSFW / NSFL & Safe mode settings (Alt+H)',
      onclick: () => openContentPolicyPopover(this.policyBtn, this._effectiveView(), this.lastCounts, (next) => {
        this.onPolicyChange?.({ safeMode: next.safeMode, nsfwMode: next.nsfwMode, nsflMode: next.nsflMode });
        this.render();
      }),
    }, el('span', { html: iconSvg('shield', 16) }), this.policyLabelEl);

    this.selectBtn = el('button', {
      class: 'btn icon-only',
      'data-tip': 'Select images',
      html: iconSvg('checkSquare', 17),
      onclick: () => {
        this.selectMode = !this.selectMode;
        if (!this.selectMode) this.selectedIds.clear();
        this.render();
      },
    });

    const addBtn = el('button', {
      class: 'btn lib-tool-btn gal-fold',
      'data-tip': 'Add pictures',
      onclick: () => {
        const r = addBtn.getBoundingClientRect();
        contextMenu(r.left, r.bottom + 4, [
          { icon: 'upload', label: 'Add files', action: () => this.importFiles() },
          platform.caps.dataDir ? { icon: 'folderPlus', label: 'Add pack', action: () => this.importFolder() } : null,
          platform.caps.booru && adultOpen() ? { icon: 'link', label: 'Add URL', action: () => this.promptImportUrl() } : null,
        ], addBtn);
      },
      html: iconSvg('plus', 16) + '<span>Add</span>',
    });

    const browseOnlineBtn = !platform.caps.booru ? null : el('button', {
      class: 'btn lib-tool-btn gal-fold ad-only',
      'data-tip': 'Browse, zoom and inspect images from Booru & free Museums before downloading',
      onclick: () => this.openBooruBrowser(),
      html: iconSvg('eye', 16) + '<span>Browse</span>',
    });

    const booruDlBtn = !platform.caps.booru ? null : el('button', {
      class: 'btn lib-tool-btn gal-fold ad-only',
      'data-tip': 'Hydrus-style bulk download by tags or artist from Booru boards & Museums',
      onclick: () => this.openBooruDownloadModal(),
      html: iconSvg('download', 16) + '<span>Booru</span>',
    });

    const rollBtn = !platform.caps.booru ? null : el('button', {
      class: 'btn lib-tool-btn gal-fold ad-only',
      'data-tip': 'A random good picture from art boards and museums',
      onclick: () => openBoardRoll({ onTake: (x) => this.onCreateFromGallery?.([x]), onSaved: () => this.refresh() }),
      html: iconSvg('sparkle', 16) + '<span>Surprise</span>',
    });

    this.queueBtn = el('button', {
      class: 'btn lib-tool-btn gal-fold-first ad-only hidden',
      'data-tip': 'Show or hide background download queue',
      onclick: () => { this.queueOpen = !this.queueOpen; this._renderQueuePanel(); },
      html: iconSvg('list', 16) + '<span>Queue</span>',
    });

    this.tagUntaggedBtn = el('button', {
      class: 'btn lib-tool-btn gal-fold-first ad-only hidden',
      'data-tip': 'Look up pictures without tags or with an incomplete list of them (by file hash, on art boards)',
      onclick: () => this.tagAllUntagged(),
      html: iconSvg('tag', 16) + '<span>Find missing tags</span>',
    });

    this.randomBtn = el('button', {
      class: 'btn primary lib-new-btn',
      'data-tip': 'Pick a random image from selection or current view',
      onclick: () => this.launchRandomFromCurrent(),
      html: iconSvg('shuffle', 16) + '<span>Random puzzle</span>',
    });

    this.toolbarEl.replaceChildren(...[
      this.sidebarBtn,
      searchWrap,
      el('div', { class: 'lib-sort-grp' }, this.sortSel, this.sortDirBtn),
      this.policyBtn,
      this.selectBtn,
      addBtn,
      browseOnlineBtn,
      booruDlBtn,
      rollBtn,
      this.queueBtn,
      this.tagUntaggedBtn,
      this.randomBtn,
    ].filter(Boolean));
  }

  _currentTargetPackId() {
    if (this.view.packId && this.view.packId !== 'all' && this.view.packId !== 'none') return this.view.packId;
    return null;
  }

  async importFiles() {
    const res = await platform.galleryPickFiles({ packId: this._currentTargetPackId() });
    if (res?.canceled) return;
    this._toastImportResult(res);
    await this.refresh();
  }

  async importFolder() {
    const res = await platform.galleryPickFolder({ packId: null });
    if (res?.canceled) return;
    this._toastImportResult(res);
    await this.refresh();
  }

  async importDroppedFiles(fileList) {
    const files = [...(fileList || [])].filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/') || /\.(mp4|m4v|webm|mov|ogv)$/i.test(f.name || ''));
    if (!files.length) return;
    const entries = [];
    for (const f of files) {
      try {
        entries.push({ name: f.name || 'media.jpg', data: await f.arrayBuffer() });
      } catch {}
    }
    if (!entries.length) return;
    const res = await platform.galleryImportBuffers(entries, { packId: this._currentTargetPackId() });
    this._toastImportResult(res);
    await this.refresh();
  }

  _showThumb(id, url) {
    const box = this._thumbEls.get(id);
    if (!box || !url) return;
    const img = box.querySelector(':scope > img');
    if (img) { img.src = url; return; }
    box.querySelector(':scope > .gal-vid-ph')?.remove();
    box.prepend(el('img', { src: url, alt: '', decoding: 'async' }));
  }

  async _loadThumb(item) {
    if (item.needsThumb) { this._ensureVideoThumb(item); return; }
    this._showThumb(item.id, await this.thumbs.load(item.id));
  }

  async _ensureVideoThumb(item) {
    if (this._thumbPending.has(item.id)) return;
    this._thumbPending.add(item.id);
    let url = null;
    try {
      const f = await platform.galleryReadFile(item.id);
      url = URL.createObjectURL(new Blob([f.data], { type: f.mime || 'video/mp4' }));
      const vid = document.createElement('video');
      vid.muted = true;
      vid.playsInline = true;
      vid.preload = 'auto';
      vid.src = url;
      await new Promise((res, rej) => {
        const ok = () => { clean(); res(); };
        const err = () => { clean(); rej(new Error('video decode failed')); };
        const clean = () => { vid.removeEventListener('loadeddata', ok); vid.removeEventListener('error', err); };
        vid.addEventListener('loadeddata', ok, { once: true });
        vid.addEventListener('error', err, { once: true });
      });
      const seekT = Number.isFinite(vid.duration) && vid.duration > 0.3 ? Math.min(0.6, vid.duration * 0.1) : 0;
      if (seekT > 0.01) {
        await new Promise((res) => {
          const done = () => res();
          vid.addEventListener('seeked', done, { once: true });
          setTimeout(done, 800);
          vid.currentTime = seekT;
        });
      }
      const vw = vid.videoWidth || 320, vh = vid.videoHeight || 240;
      const sc = Math.min(1, 380 / Math.max(vw, vh));
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(vw * sc));
      cv.height = Math.max(1, Math.round(vh * sc));
      cv.getContext('2d').drawImage(vid, 0, 0, cv.width, cv.height);
      const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.82));
      if (blob) {
        const buf = await blob.arrayBuffer();
        await platform.gallerySaveThumb(item.id, buf, { width: vw, height: vh, duration: vid.duration || 0 });
        const dataUrl = cv.toDataURL('image/jpeg', 0.82);
        this.thumbs.set(item.id, dataUrl);
        this._thumbPending.delete(item.id);
        // the list may have been reloaded while the frame was being made
        for (const it of new Set([item, this.items.find((x) => x.id === item.id)])) if (it) it.needsThumb = false;
        item.width = vw;
        item.height = vh;
        if (Number.isFinite(vid.duration) && vid.duration > 0) item.duration = Math.round(vid.duration * 10) / 10;
        this._showThumb(item.id, dataUrl);
      }
    } catch {} finally {
      if (url) { try { URL.revokeObjectURL(url); } catch {} }
    }
  }

  _toastImportResult(res) {
    if (!res) return;
    const parts = [];
    if (res.added > 0) parts.push(`${t('Added')}: ${res.added}`);
    if (res.duplicates > 0) parts.push(`${t('duplicates skipped')}: ${res.duplicates}`);
    if (!parts.length) toast('No new images found (all duplicates or unsupported)', 'info', 3000);
    else toast(parts.join(' · '), 'info', 3500);
  }

  async promptImportUrl() {
    const url = await promptBox('Paste a Gelbooru / Danbooru / e621 / Safebooru / Rule34 post URL or direct image URL', '');
    if (url && url.trim()) await this.importFromUrl(url.trim());
  }

  async importFromUrl(url) {
    if (!url || !/^https?:\/\//i.test(url)) return;
    toast('Downloading image from URL…', 'info', 2500);
    try {
      const creds = getSettings().booruCreds || {};
      const res = await platform.galleryImportUrl(url, { packId: this._currentTargetPackId(), credentials: creds });
      if (res?.booruMatched) toast('Imported with Booru tags', 'info', 3200);
      else this._toastImportResult(res);
      await this.refresh();
    } catch (e) {
      toast('Error: ' + e.message, 'error', 4000);
    }
  }

  /** Pictures on screen without tags, plus all pictures whose tags were cut: those are often used ones, hidden by default. */
  _needTags(shown) {
    return [...new Set([...shown.filter(needsTagLookup), ...this.items.filter(areBooruTagsCut)])];
  }

  async tagAllUntagged() {
    const list = this._needTags(this._lastFiltered || this.items);
    if (!list.length) {
      toast('All visible items already have tags', 'info', 2200);
      return;
    }
    await this.runBooruLookup(list.map((x) => x.id));
  }

  _packSelectOptions(selectedId = null) {
    const byParent = new Map();
    for (const p of this.packs) {
      const k = p.parentId || '';
      if (!byParent.has(k)) byParent.set(k, []);
      byParent.get(k).push(p);
    }
    const opts = [];
    const walk = (pid, depth) => {
      for (const p of byParent.get(pid) || []) {
        if (this.hiddenPacks?.has(p.id)) continue;
        const prefix = depth > 0 ? '\u00a0\u00a0'.repeat(depth) + '↳ ' : '';
        opts.push(el('option', { value: p.id, selected: p.id === selectedId, 'data-notr': '' }, prefix + p.name));
        walk(p.id, depth + 1);
      }
    };
    walk('', 0);
    return opts;
  }

  openBooruBrowser(initial = {}) {
    openBooruBrowserModal({
      packs: this.packs,
      packOptionsFn: (sel) => this._packSelectOptions(sel),
      policy: this._effectiveView(),
      initial,
      onGalleryChanged: () => this.refresh(),
      onQueueChanged: () => this._syncQueueState(),
      onCreateFromItemId: async (itemId) => {
        await this.refresh();
        const found = this.items.find((x) => x.id === itemId);
        if (found) this.onCreateFromGallery?.([found]);
      },
    });
  }

  openBooruDownloadModal(initial = {}) {
    let site = initial.site && BOORU_SITES.some((s) => s.id === initial.site) ? initial.site : BOORU_DEFAULT_SITE;
    let mediaFilter = initial.mediaFilter || 'all';
    let ratingFilter = initial.ratingFilter || 'any';
    let syncMode = 'fill';
    let limit = 100;
    const hasActive = (this.jobs || []).some((j) => j.status === 'running' || j.status === 'queued');

    const booruGroup = el('optgroup', { label: t('Art boards (Booru)') }, ...BOORU_SITES.filter((s) => s.group !== 'museum').map((s) =>
      el('option', { value: s.id, selected: s.id === site }, `${s.name} - ${t(s.desc)}`)));
    const museumGroup = el('optgroup', { label: t('Museums & Fine Art (Free)') }, ...BOORU_SITES.filter((s) => s.group === 'museum').map((s) =>
      el('option', { value: s.id, selected: s.id === site }, `${s.name} - ${t(s.desc)}`)));
    const siteSel = el('select', { class: 'input' }, booruGroup, museumGroup);
    const tagsIn = el('input', { class: 'input', value: initial.tags || '', placeholder: 'e.g. artist_name or paste e621 / gelbooru search URL' });
    const museumPresets = [
      'Vincent van Gogh', 'Claude Monet', 'Hokusai', 'Rembrandt',
      'Leonardo da Vinci', 'Landscape', 'Seascape', 'Nebula', 'Galaxy',
    ];
    const museumPresetRow = el('div', { class: 'presets', style: { display: 'none', marginTop: '4px' } },
      ...museumPresets.map((q) => el('button', {
        type: 'button',
        class: 'chip',
        'data-notr': '',
        onclick: () => { tagsIn.value = q; tagsIn.focus(); },
      }, q)));
    const excIn = el('input', { class: 'input', value: initial.excludeTags || '', placeholder: 'e.g. comic monochrome lowres' });
    const limitIn = el('input', { class: 'input small', type: 'number', min: 1, max: BOORU_MAX_LIMIT, value: limit });
    const limitChips = el('div', { class: 'presets' }, ...[20, 50, 100, 250, 500, 1000].map((n) =>
      el('button', {
        type: 'button',
        class: 'chip' + (n === limit ? ' on' : ''),
        onclick: (e) => {
          limit = n;
          limitIn.value = n;
          for (const b of limitChips.children) b.classList.remove('on');
          e.currentTarget.classList.add('on');
        },
      }, String(n))));
    limitIn.addEventListener('input', () => { limit = Math.max(1, Math.min(BOORU_MAX_LIMIT, +limitIn.value || 1)); });

    const packSel = el('select', { class: 'input' },
      el('option', { value: '__inbox_auto__', selected: true }, 'Inbox / author subfolder (auto)'),
      el('option', { value: INBOX_PACK_ID }, 'Inbox (directly)'),
      el('option', { value: '__auto__' }, 'Auto top-level pack'),
      el('option', { value: '' }, 'Unsorted'),
      ...this._packSelectOptions());

    const seg = (opts, cur, onSet) => {
      const box = el('div', { class: 'seg' });
      for (const [val, lbl] of opts) {
        box.append(el('button', {
          type: 'button',
          class: 'seg-btn' + (cur === val ? ' on' : ''),
          onclick: (e) => {
            onSet(val);
            for (const b of box.children) b.classList.remove('on');
            e.currentTarget.classList.add('on');
          },
        }, lbl));
      }
      return box;
    };

    const apiHint = el('div', { class: 'set-hint' });
    const syncSiteUi = () => {
      const info = BOORU_SITES.find((s) => s.id === site);
      const isMuseum = info?.group === 'museum';
      museumPresetRow.style.display = isMuseum ? 'flex' : 'none';
      tagsIn.placeholder = t(isMuseum
        ? 'e.g. Vincent van Gogh, Claude Monet, landscape, starry night'
        : 'e.g. artist_name or paste e621 / gelbooru search URL');
      if (info?.noAuth) {
        apiHint.classList.add('hidden');
      } else {
        const c = (getSettings().booruCreds || {})[site];
        const hasCred = !!(c && (c.apiKey || c.userId || c.login));
        const keyMissing = !!info?.needsKey && !c?.apiKey;
        apiHint.classList.remove('hidden');
        apiHint.classList.toggle('need-key', keyMissing);
        if (keyMissing) {
          apiHint.replaceChildren(
            el('span', {}, 'This site needs a free API key'),
            el('button', { type: 'button', class: 'btn small', onclick: () => {
              openSettings(null, 'general');
              document.querySelector('.api-keys-list')?.scrollIntoView({ block: 'center' });
            } }, 'Add API key'));
        } else {
          apiHint.textContent = hasCred
            ? `${info?.name || site}: ${t('API key configured in Settings')}`
            : t('API keys (optional) are configured once in Settings -> General.');
        }
      }
    };
    siteSel.addEventListener('change', () => { site = siteSel.value; syncSiteUi(); });
    tagsIn.addEventListener('focus', syncSiteUi); // a key may have just been added in Settings
    syncSiteUi();

    const startDownload = async () => {
      const q = tagsIn.value.trim();
      const ex = excIn.value.trim();
      if (!q) {
        toast('Enter at least one tag or artist name', 'warn', 2400);
        tagsIn.focus();
        return false;
      }
      const allCreds = getSettings().booruCreds || {};
      const siteCred = allCreds[site] || null;
      const packChoice = packSel.value;
      const useInbox = packChoice === '__inbox_auto__';
      const packId = (packChoice && packChoice !== '__auto__' && packChoice !== '__inbox_auto__') ? packChoice : null;
      const autoPackName = useInbox
        ? cleanBooruPackLabel(q, site)
        : (packChoice === '__auto__' ? cleanBooruPackLabel(q, site) : '');

      try {
        await platform.galleryBooruEnqueueDownload({
          site,
          tags: q,
          excludeTags: ex,
          limit,
          mediaFilter,
          ratingFilter,
          syncMode,
          packId,
          useInbox,
          autoPackName,
          credentials: siteCred,
        });
        toast('Added to download queue - continues while you solve puzzles', 'info', 3400);
        await this._syncQueueState();
      } catch (e) {
        toast('Error: ' + e.message, 'error', 4500);
        return false;
      }
      return true;
    };

    modal({
      title: 'Booru batch download',
      width: 580,
      body: el('div', { class: 'settings' },
        el('div', { class: 'set-hint', style: { marginBottom: '8px' } }, 'Downloads posts by tags or artist directly into your Gallery with all tags and ratings. Duplicates are skipped via MD5/SHA-256, and downloads keep running while you solve puzzles.'),
        el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Site'), siteSel),
        apiHint,
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Tags / artist (space-separated)'), tagsIn, museumPresetRow),
        el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Exclude tags (optional)'), excIn),
        el('div', { class: 'field' },
          el('span', { class: 'field-label' }, 'Media type'),
          seg([['all', 'Images & videos'], ['image', 'Images only'], ['video', 'Videos / animated']], mediaFilter, (v) => { mediaFilter = v; })),
        el('div', { class: 'field' },
          el('span', { class: 'field-label' }, 'Rating'),
          seg([['any', 'Any'], ['sfw', 'Safe only'], ['nsfw', 'NSFW only']], ratingFilter, (v) => { ratingFilter = v; })),
        el('div', { class: 'field' },
          el('span', { class: 'field-label' }, 'If some posts already exist'),
          seg([['fill', 'Skip duplicates & get N new'], ['new_only', 'New posts only (stop when caught up)']], syncMode, (v) => { syncMode = v; })),
        el('div', { class: 'field' },
          el('span', { class: 'field-label' }, 'Maximum files to download'),
          el('div', { class: 'row' }, limitIn, limitChips)),
        el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Save into pack'), packSel)),
      buttons: [
        { label: 'Cancel' },
        {
          label: 'Browse & preview',
          onClick: () => {
            const snap = {
              site,
              tags: tagsIn.value.trim(),
              excludeTags: excIn.value.trim(),
              mediaFilter,
              ratingFilter,
              packChoice: packSel.value,
              autoSearch: !!tagsIn.value.trim(),
            };
            setTimeout(() => this.openBooruBrowser(snap), 20);
          },
        },
        { label: hasActive ? 'Add to queue' : 'Start download', kind: 'primary', onClick: startDownload },
      ],
    });
    setTimeout(() => tagsIn.focus(), 30);
  }

  destroy() {
    clearTimeout(this._refreshTimer);
    this._refreshTimer = null;
    this._dropGridObservers();
    this._offProg?.();
    this._offProg = null;
  }

  async runBooruLookup(ids, opts = {}) {
    if (!ids.length) return;
    const isSingle = ids.length === 1;
    try {
      const res = await platform.galleryBooruEnqueueTag(ids, {
        ...opts,
        credentials: getSettings().booruCreds || {},
        force: isSingle ? true : !!opts.force,
        skipTagged: isSingle ? false : (opts.skipTagged !== false),
      });
      if (!res?.toScan) {
        toast('All selected items already have tags', 'info', 2800);
        return;
      }
      if (res.skippedAlreadyTagged > 0) {
        toast(`${t('Queued for auto-tag')}: ${res.toScan} (${t('Skipped already tagged')}: ${res.skippedAlreadyTagged})`, 'info', 3400);
      } else {
        toast(`${t('Looking up tags')} (${res.toScan})…`, 'info', 2600);
      }
      await this._syncQueueState();
    } catch (e) {
      toast('Error: ' + e.message, 'error');
    }
  }

  launchRandomFromCurrent() {
    const ev = this._effectiveView();
    const visible = filterAndSortGallery(this.items, ev, this.packs);
    let pool = visible;
    if (this.selectedIds.size > 0) {
      const chosen = visible.filter((x) => this.selectedIds.has(x.id));
      if (chosen.length) pool = chosen;
    }
    if (!pool.length) {
      toast('No images available in the current view', 'warn', 2500);
      return;
    }
    this.onCreateFromGallery?.(pool);
  }

  render() {
    const v = this._effectiveView();
    const counts = collectGalleryCounts(this.items, v, this.packs);
    this.lastCounts = counts;
    const tagCounts = collectGalleryTagCounts(this.items, v);

    if (this.view.packId !== 'all' && this.view.packId !== 'none' && !this.packs.some((p) => p.id === this.view.packId)) {
      this.view.packId = 'all';
    }

    const filtered = filterAndSortGallery(this.items, v, this.packs);
    this._lastFiltered = filtered;

    // Update toolbar controls
    this.root.classList.toggle('sidebar-collapsed', !v.sidebarOpen);
    this.sidebarBtn.classList.toggle('on', !!v.sidebarOpen);
    this.searchClearBtn.classList.toggle('hidden', !v.search);
    this.sortSel.value = v.sortBy || 'addedAt';
    this.sortDirBtn.innerHTML = iconSvg(v.sortDir === 'asc' ? 'sortAsc' : 'sortDesc', 17);
    this.selectBtn.classList.toggle('on', this.selectMode);
    this.policyBtn.classList.toggle('safe-on', !!v.safeMode);
    this.policyBtn.classList.toggle('show-on', !v.safeMode && (v.nsfwMode === 'show' || v.nsflMode === 'show'));
    if (v.safeMode) this.policyLabelEl.textContent = 'Safe mode';
    else if (counts.hiddenSensitive > 0) this.policyLabelEl.textContent = `Content (−${counts.hiddenSensitive})`;
    else if (v.nsfwMode === 'show' && v.nsflMode === 'show') this.policyLabelEl.textContent = 'All visible';
    else this.policyLabelEl.textContent = 'Content';

    const selCount = this.selectedIds.size;
    const untaggedCnt = this._needTags(filtered).length;
    this.tagUntaggedBtn.classList.toggle('hidden', untaggedCnt === 0 || !platform.caps.booru);
    this.tagUntaggedBtn.disabled = false;
    this.tagUntaggedBtn.innerHTML = iconSvg('tag', 16) + `<span>${t('Find missing tags')} (${untaggedCnt})</span>`;
    this.randomBtn.disabled = filtered.length === 0;
    this.randomBtn.innerHTML = iconSvg('shuffle', 16) + `<span>${selCount > 0 ? `${t('Random puzzle')} (${selCount})` : t('Random puzzle')}</span>`;

    this.renderSidebar(v, counts, tagCounts);
    this.renderActiveBar(v, filtered.length);
    this.renderBatchBar(filtered);
    this.renderGrid(v, filtered);
  }

  _openEditPack(p) {
    openFolderDialog(p, {
      folders: this.packs,
      onSave: async (upd) => {
        const next = this.packs.map((x) => (x.id === p.id ? { ...p, ...upd } : x));
        await platform.gallerySavePacks(next);
        await this.refresh();
      },
      onDelete: async (pid) => {
        const next = this.packs.filter((x) => x.id !== pid);
        await platform.gallerySavePacks(next);
        if (this.view.packId === pid) this.view.packId = 'all';
        await this.refresh();
      },
    });
  }

  _openNewPack(defaultParentId = null) {
    openFolderDialog(null, {
      folders: this.packs,
      defaultParentId,
      onSave: async (nf) => {
        if (nf.parentId) this.collapsedPacks.delete(nf.parentId);
        await platform.gallerySavePacks([...this.packs, nf]);
        this._setView({ packId: nf.id });
        await this.refresh();
      },
    });
  }

  async _movePackStep(id, dir) {
    const next = moveTreeNodeStep(this.packs, id, dir);
    if (next === this.packs) return;
    await platform.gallerySavePacks(next);
    await this.refresh();
  }

  async _dropPack(dragId, targetId, position) {
    const next = reorderTreeNode(this.packs, dragId, targetId, position);
    if (next === this.packs) return;
    if (position === 'inside' && targetId) this.collapsedPacks.delete(targetId);
    await platform.gallerySavePacks(next);
    await this.refresh();
  }

  _packMenu(p, e) {
    const sibs = this.packs.filter((x) => (x.parentId || null) === (p.parentId || null));
    const idx = sibs.findIndex((x) => x.id === p.id);
    const items = [
      { icon: 'folderPlus', label: 'New subfolder', action: () => this._openNewPack(p.id) },
      { icon: 'edit', label: 'Edit pack', action: () => this._openEditPack(p) },
      '-',
    ];
    if (idx > 0) items.push({ icon: 'sortAsc', label: 'Move up', action: () => this._movePackStep(p.id, -1) });
    if (idx >= 0 && idx < sibs.length - 1) items.push({ icon: 'sortDesc', label: 'Move down', action: () => this._movePackStep(p.id, 1) });
    if (p.parentId) items.push({ icon: 'folder', label: 'Move to top level', action: () => this._dropPack(p.id, null, 'root_end') });
    items.push('-', {
      icon: 'trash',
      label: 'Delete pack',
      action: async () => {
        if (!(await confirmBox(`Delete pack "${p.name}"? Images will stay in your gallery without a pack.`, 'Delete'))) return;
        const next = this.packs.filter((x) => x.id !== p.id);
        await platform.gallerySavePacks(next);
        if (this.view.packId === p.id) this.view.packId = 'all';
        await this.refresh();
      },
    });
    contextMenu(e.clientX, e.clientY, items);
  }

  renderSidebar(v, counts, tagCounts) {
    this.sidebarEl.innerHTML = '';

    // Packs / Folders (hierarchical, collapsible, drag-and-drop reorderable & nestable)
    const packList = el('div', { class: 'lib-nav-list' });
    const clearDropCls = (node) => node.classList.remove('drop-over', 'drop-before', 'drop-after', 'drop-inside');
    const addPackRow = (id, name, icon, count, extra = {}) => {
      const active = v.packId === id;
      const cls = 'lib-nav-item'
        + (active ? ' on' : '')
        + (extra.actions ? ' folder-item' : '')
        + (extra.depth > 0 ? ' child-pack' : '');
      const row = el('div', {
        class: cls,
        draggable: extra.pack ? 'true' : undefined,
        style: extra.depth > 0 ? { paddingLeft: (10 + Math.min(4, extra.depth) * 16) + 'px' } : null,
        onclick: () => this._setView({ packId: id }),
        oncontextmenu: extra.pack ? (e) => { e.preventDefault(); this._packMenu(extra.pack, e); } : undefined,
      },
        extra.toggle || null,
        el('span', { class: 'lib-nav-ico', style: extra.color ? { color: extra.color } : null, html: iconSvg(icon, 16) }),
        el('span', { class: 'lib-nav-lbl', ...(extra.raw ? { 'data-notr': '' } : {}) }, name),
        extra.actions || null,
        el('span', { class: 'lib-nav-cnt', 'data-notr': '' }, String(count || 0)));

      if (extra.pack) {
        const p = extra.pack;
        row.addEventListener('dragstart', (e) => {
          e.stopPropagation();
          e.dataTransfer.setData('application/x-pr-pack', p.id);
          e.dataTransfer.effectAllowed = 'move';
          row.classList.add('dragging');
        });
        row.addEventListener('dragend', () => row.classList.remove('dragging'));
        row.addEventListener('dragover', (e) => {
          const types = e.dataTransfer?.types;
          if (types?.includes('application/x-pr-pack')) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            const r = row.getBoundingClientRect();
            const frac = (e.clientY - r.top) / Math.max(1, r.height);
            clearDropCls(row);
            if (frac < 0.28) row.classList.add('drop-before');
            else if (frac > 0.72) row.classList.add('drop-after');
            else row.classList.add('drop-inside');
          } else if (types?.includes('application/x-pr-gal-item')) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            clearDropCls(row);
            row.classList.add('drop-over');
          }
        });
        row.addEventListener('dragleave', () => clearDropCls(row));
        row.addEventListener('drop', async (e) => {
          const dragPackId = e.dataTransfer?.getData('application/x-pr-pack');
          const dragItems = e.dataTransfer?.getData('application/x-pr-gal-item');
          const r = row.getBoundingClientRect();
          const frac = (e.clientY - r.top) / Math.max(1, r.height);
          clearDropCls(row);
          if (dragPackId) {
            e.preventDefault();
            e.stopPropagation();
            const pos = frac < 0.28 ? 'before' : (frac > 0.72 ? 'after' : 'inside');
            await this._dropPack(dragPackId, p.id, pos);
          } else if (dragItems) {
            e.preventDefault();
            e.stopPropagation();
            const ids = dragItems.split(',').filter(Boolean);
            if (ids.length) {
              await platform.galleryBatchMeta(ids, { packId: p.id });
              toast(`Moved to "${p.name}"`, 'info', 1800);
              await this.refresh();
            }
          }
        });
      } else if (id === 'all' || id === 'none') {
        row.addEventListener('dragover', (e) => {
          const types = e.dataTransfer?.types;
          if (types?.includes('application/x-pr-pack') || (id === 'none' && types?.includes('application/x-pr-gal-item'))) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            row.classList.add('drop-over');
          }
        });
        row.addEventListener('dragleave', () => clearDropCls(row));
        row.addEventListener('drop', async (e) => {
          clearDropCls(row);
          const dragPackId = e.dataTransfer?.getData('application/x-pr-pack');
          const dragItems = e.dataTransfer?.getData('application/x-pr-gal-item');
          if (dragPackId) {
            e.preventDefault();
            e.stopPropagation();
            await this._dropPack(dragPackId, null, 'root_end');
          } else if (id === 'none' && dragItems) {
            e.preventDefault();
            e.stopPropagation();
            const ids = dragItems.split(',').filter(Boolean);
            if (ids.length) {
              await platform.galleryBatchMeta(ids, { packId: null });
              toast('Moved to Unsorted', 'info', 1800);
              await this.refresh();
            }
          }
        });
      }
      packList.append(row);
    };

    addPackRow('all', 'All images', 'image', counts.pack.all);
    if (counts.pack.none > 0 || this.packs.length > 0) {
      addPackRow('none', 'Unsorted', 'folder', counts.pack.none);
    }

    const byParent = new Map();
    for (const p of this.packs) {
      const k = p.parentId || '';
      if (!byParent.has(k)) byParent.set(k, []);
      byParent.get(k).push(p);
    }
    const renderPackTree = (parentKey, depth) => {
      const list = byParent.get(parentKey) || [];
      for (const p of list) {
        if (this.hiddenPacks?.has(p.id)) continue;
        const children = (byParent.get(p.id) || []).filter((x) => !this.hiddenPacks?.has(x.id));
        const hasKids = children.length > 0;
        const collapsed = this.collapsedPacks.has(p.id);
        const toggle = hasKids
          ? el('button', {
              type: 'button',
              class: 'gal-pack-exp' + (collapsed ? ' collapsed' : ''),
              'data-tip': collapsed ? 'Expand' : 'Collapse',
              onclick: (e) => {
                e.stopPropagation();
                if (this.collapsedPacks.has(p.id)) this.collapsedPacks.delete(p.id);
                else this.collapsedPacks.add(p.id);
                this.renderSidebar(v, counts, tagCounts);
              },
            }, collapsed ? '▸' : '▾')
          : null;

        const actions = el('span', { class: 'gal-pack-acts' },
          el('button', {
            type: 'button', class: 'lib-folder-edit', 'data-tip': 'New subfolder', html: iconSvg('plus', 13),
            onclick: (e) => { e.stopPropagation(); this._openNewPack(p.id); },
          }),
          el('button', {
            type: 'button', class: 'lib-folder-edit', 'data-tip': 'Edit pack', html: iconSvg('edit', 13),
            onclick: (e) => { e.stopPropagation(); this._openEditPack(p); },
          }),
          el('button', {
            type: 'button', class: 'lib-folder-edit danger', 'data-tip': 'Delete pack', html: iconSvg('trash', 13),
            onclick: async (e) => {
              e.stopPropagation();
              if (!(await confirmBox(`Delete pack "${p.name}"? Images will stay in your gallery without a pack.`, 'Delete'))) return;
              const next = this.packs.filter((x) => x.id !== p.id);
              await platform.gallerySavePacks(next);
              if (this.view.packId === p.id) this.view.packId = 'all';
              await this.refresh();
            },
          }));
        addPackRow(p.id, p.name, p.icon || 'folder', counts.pack[p.id] || 0, {
          color: p.color,
          raw: true,
          actions,
          toggle,
          depth,
          pack: p,
        });
        if (hasKids && !collapsed) renderPackTree(p.id, depth + 1);
      }
    };
    renderPackTree('', 0);

    const packsSec = el('div', { class: 'lib-sb-sec' },
      el('div', { class: 'lib-sb-head' },
        el('span', {}, 'Image packs'),
        el('button', {
          type: 'button', class: 'lib-sb-add', 'data-tip': 'New pack', html: iconSvg('folderPlus', 15),
          onclick: () => this._openNewPack(null),
        })),
      packList);

    // Display & progress toggles
    const usedChk = el('input', {
      type: 'checkbox',
      checked: !!v.showUsed,
      onchange: () => this._setView({ showUsed: usedChk.checked }),
    });
    const namesChk = el('input', {
      type: 'checkbox',
      checked: !!getSettings().showGalleryNames,
      onchange: () => { setSettings({ showGalleryNames: namesChk.checked }); this.render(); },
    });
    const usedSec = el('div', { class: 'lib-sb-sec' },
      el('div', { class: 'lib-sb-head' }, el('span', {}, 'Display')),
      el('label', { class: 'check gal-used-toggle' },
        usedChk,
        el('span', {}, `Show already puzzled (${counts.usedCount})`)),
      el('label', { class: 'check gal-used-toggle' },
        namesChk,
        el('span', {}, 'Show names')));

    // Tags cloud
    const filteredTags = this.tagSearch
      ? tagCounts.filter((x) => x.tag.includes(this.tagSearch.toLowerCase()))
      : tagCounts;
    const tagBox = el('div', { class: 'lib-tag-cloud' });
    for (const { tag, count } of filteredTags.slice(0, 60)) {
      const isInc = v.includeTags.includes(tag);
      const isExc = v.excludeTags.includes(tag);
      const isMeta = tag.startsWith('meta:');
      tagBox.append(el('button', {
        type: 'button',
        class: 'lib-tag-pill' + (isInc ? ' inc' : isExc ? ' exc' : '') + (isMeta ? ' meta-tag' : ''),
        'data-notr': '',
        'data-tip': 'LMB - include / exclude · RMB - exclude',
        onclick: () => {
          let inc = [...v.includeTags], exc = [...v.excludeTags];
          if (isInc) inc = inc.filter((x) => x !== tag);
          else if (isExc) exc = exc.filter((x) => x !== tag);
          else inc.push(tag);
          this._setView({ includeTags: inc, excludeTags: exc });
        },
        oncontextmenu: (e) => {
          e.preventDefault();
          let inc = v.includeTags.filter((x) => x !== tag);
          let exc = [...v.excludeTags];
          if (isExc) exc = exc.filter((x) => x !== tag);
          else exc.push(tag);
          this._setView({ includeTags: inc, excludeTags: exc });
        },
      }, el('span', {}, tag), el('span', { class: 'lib-tag-cnt' }, String(count))));
    }
    if (!filteredTags.length) {
      tagBox.append(el('div', { class: 'lib-sb-empty' }, adultOpen() ? 'No tags yet. They come from file names, .txt files next to pictures and the tag search.' : 'No tags yet. They come from file names and .txt files next to pictures.'));
    }

    const tagSearchIn = el('input', {
      class: 'lib-tag-filter',
      value: this.tagSearch,
      placeholder: 'Filter tags…',
    });
    tagSearchIn.addEventListener('input', () => {
      this.tagSearch = tagSearchIn.value.trim();
      this.renderSidebar(v, counts, tagCounts);
      const inp = this.sidebarEl.querySelector('.lib-tag-filter');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    });

    const tagsSec = el('div', { class: 'lib-sb-sec' },
      el('div', { class: 'lib-sb-head' },
        el('span', {}, 'Tags'),
        el('button', {
          type: 'button', class: 'lib-tag-mode' + (v.tagMode === 'or' ? ' or' : ''), 'data-tip': 'Toggle AND / OR tag match',
          onclick: () => this._setView({ tagMode: v.tagMode === 'and' ? 'or' : 'and' }),
        }, v.tagMode === 'and' ? 'AND' : 'OR')),
      tagCounts.length > 8 ? tagSearchIn : null,
      tagBox);

    this.sidebarEl.append(packsSec, usedSec, tagsSec);
  }

  renderActiveBar(v, shownCount) {
    const chips = [];
    if (v.packId === 'none') chips.push({ lbl: 'Unsorted', clear: () => this._setView({ packId: 'all' }) });
    else if (v.packId !== 'all') {
      const lbl = packDisplayPath(this.packs, v.packId);
      if (lbl) chips.push({ lbl, raw: true, clear: () => this._setView({ packId: 'all' }) });
    }
    for (const tag of v.includeTags) chips.push({ lbl: '+' + tag, raw: true, clear: () => this._setView({ includeTags: v.includeTags.filter((x) => x !== tag) }) });
    for (const tag of v.excludeTags) chips.push({ lbl: '-' + tag, raw: true, exc: true, clear: () => this._setView({ excludeTags: v.excludeTags.filter((x) => x !== tag) }) });
    if (v.search) chips.push({ lbl: `"${v.search}"`, raw: true, clear: () => { this.searchIn.value = ''; this._setView({ search: '' }); } });

    if (!chips.length) {
      this.activeBarEl.classList.add('hidden');
      return;
    }
    this.activeBarEl.classList.remove('hidden');
    this.activeBarEl.replaceChildren(
      el('div', { class: 'lib-active-chips' },
        ...chips.map((c) => el('span', { class: 'lib-chip' + (c.exc ? ' exc' : '') },
          el('span', c.raw ? { 'data-notr': '' } : {}, c.lbl),
          el('button', { type: 'button', class: 'lib-chip-x', onclick: c.clear }, '×')))),
      el('div', { class: 'lib-active-right' },
        el('span', { class: 'sp-muted' }, `${t('Shown')}: ${shownCount}`),
        el('button', {
          type: 'button', class: 'btn small ghost',
          onclick: () => {
            this.searchIn.value = '';
            this._setView({ packId: 'all', includeTags: [], excludeTags: [], search: '' });
          },
        }, 'Reset')),
    );
  }

  renderBatchBar(filtered) {
    if (!this.selectMode && this.selectedIds.size === 0) {
      this.batchBarEl.classList.add('hidden');
      return;
    }
    this.batchBarEl.classList.remove('hidden');
    const sel = filtered.filter((x) => this.selectedIds.has(x.id));
    const selIds = sel.map((x) => x.id);
    const untaggedSelCount = sel.filter(needsTagLookup).length;
    const tagBtnLabel = selIds.length > 1 && untaggedSelCount < selIds.length
      ? `${t('Find tags')} (${untaggedSelCount})`
      : t('Find tags');
    this.batchBarEl.replaceChildren(
      el('span', { class: 'lib-batch-cnt' }, `${t('Selected')}: ${selIds.length}`),
      el('button', {
        class: 'btn small',
        onclick: () => { for (const x of filtered) this.selectedIds.add(x.id); this.render(); },
      }, 'Select all'),
      el('button', {
        class: 'btn small',
        onclick: () => {
          this.selectedIds.clear();
          for (const x of filtered) if (needsTagLookup(x)) this.selectedIds.add(x.id);
          this.render();
        },
      }, 'Select untagged'),
      el('button', {
        class: 'btn small',
        onclick: () => { this.selectedIds.clear(); this.selectMode = false; this.render(); },
      }, 'Cancel'),
      el('div', { class: 'tb-spacer' }),
      el('button', {
        class: 'btn small primary',
        disabled: !sel.length,
        onclick: () => this.onCreateFromGallery?.(sel),
        html: iconSvg('shuffle', 14) + `<span>${t('Random puzzle')} (${sel.length})</span>`,
      }),
      el('button', {
        class: 'btn small',
        disabled: sel.length < 2 || sel.length > MAX_PICTURES,
        'data-tip': `All selected pictures in one puzzle, up to ${MAX_PICTURES}`,
        onclick: () => this.onCreateFromGallery?.(sel, { together: true }),
        html: iconSvg('grid', 14) + `<span>${t('All in one puzzle')}</span>`,
      }),
      el('button', {
        class: 'btn small ad-only',
        disabled: !selIds.length || (selIds.length > 1 && untaggedSelCount === 0),
        'data-tip': selIds.length > 1 ? 'Automatically skips items that already have tags' : 'Look the picture up by its file hash',
        onclick: () => this.runBooruLookup(selIds),
        html: iconSvg('tag', 14) + `<span data-notr>${tagBtnLabel}</span>`,
      }),
      el('button', {
        class: 'btn small',
        disabled: !selIds.length,
        onclick: () => this.openBatchMetaModal(selIds),
      }, 'Pack & tags'),
      el('button', {
        class: 'btn small danger',
        disabled: !selIds.length,
        onclick: async () => {
          if (!(await confirmBox(`Delete ${selIds.length} images from gallery?`, 'Delete'))) return;
          await platform.galleryDelete(selIds);
          this.selectedIds.clear();
          await this.refresh();
        },
      }, 'Delete'),
    );
  }

  _dropGridObservers() {
    for (const o of this._gridObservers) o.disconnect();
    this._gridObservers = [];
    this._thumbEls.clear();
  }

  renderGrid(v, filtered) {
    this._dropGridObservers();
    this.contentEl.innerHTML = '';
    if (!this.items.length) {
      this.contentEl.append(el('div', { class: 'gal-empty' },
        el('div', { class: 'gal-empty-ic', html: iconSvg('image', 44) }),
        el('div', { class: 'gal-empty-title' }, 'Your image gallery is empty'),
        el('div', { class: 'sp-muted' }, 'Drop a pack of images here, import a folder, or add files. Duplicates are skipped automatically via SHA-256.'),
        el('div', { class: 'row', style: { justifyContent: 'center', marginTop: '10px' } },
          el('button', { class: 'btn primary', onclick: () => this.importFolder(), html: iconSvg('folderPlus', 16) + '<span>Import folder as pack</span>' }),
          el('button', { class: 'btn', onclick: () => this.importFiles(), html: iconSvg('upload', 16) + '<span>Import image files</span>' })),
      ));
      return;
    }
    if (!filtered.length) {
      this.contentEl.append(el('div', { class: 'gal-empty' },
        el('div', { class: 'gal-empty-title' }, 'No images match the current filter'),
        !v.showUsed && this.lastCounts?.usedCount > 0
          ? el('button', { class: 'btn small', onclick: () => this._setView({ showUsed: true }) }, `Show already puzzled (${this.lastCounts.usedCount})`)
          : el('button', { class: 'btn small', onclick: () => { this.searchIn.value = ''; this._setView({ packId: 'all', includeTags: [], excludeTags: [], search: '' }); } }, 'Reset filters')));
      return;
    }

    const showNames = !!getSettings().showGalleryNames;
    const packMap = new Map(this.packs.map((p) => [p.id, p]));
    const grid = el('div', { class: 'gal-grid' });
    // scrollMargin is what applies inside a scrollable box; rootMargin covers the window itself
    const near = { rootMargin: PRELOAD_MARGIN, scrollMargin: PRELOAD_MARGIN };
    const itemByBox = new WeakMap();
    const thumbObs = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        thumbObs.unobserve(e.target);
        this._loadThumb(itemByBox.get(e.target));
      }
    }, near);
    this._gridObservers.push(thumbObs);

    const buildCard = (item) => {
      const selected = this.selectedIds.has(item.id);
      const blurred = item._vis === 'blur' && !this.revealedIds.has(item.id);
      const pack = item._packId ? packMap.get(item._packId) : null;
      const used = isGalleryItemUsed(item);
      const isVid = !!(item.isVideo || isVideoMime(item.mime));
      const rating = item.rating || 'sfw';
      const dimText = item.width && item.height ? `${item.width}×${item.height}` : '';
      const durText = isVid && item.duration ? `${Math.floor(item.duration / 60)}:${String(Math.floor(item.duration % 60)).padStart(2, '0')}` : '';

      const cachedThumb = this.thumbs.get(item.id);
      const thumb = el('div', { class: 'gal-thumb' + (blurred ? ' blurred' : '') },
        cachedThumb
          ? el('img', { src: cachedThumb, alt: '' })
          : (isVid ? el('div', { class: 'gal-vid-ph', html: iconSvg('film', 30) }) : null),
        blurred ? el('div', { class: 'gal-blur-veil' },
          el('span', { class: `rating-pill rating-${rating}` }, rating.toUpperCase()),
          el('button', {
            type: 'button', class: 'btn small',
            onclick: (e) => { e.stopPropagation(); this.revealedIds.add(item.id); this.render(); },
            html: iconSvg('eye', 14) + '<span>Show</span>',
          })) : null,
        el('div', { class: 'gal-badges' },
          isVid
            ? el('span', { class: 'gal-badge vid', 'data-notr': '' }, durText ? `VIDEO · ${durText}` : 'VIDEO')
            : (item.animated ? el('span', { class: 'gal-badge anim' }, 'ANIM') : null),
          item.usageState === 'completed'
            ? el('span', { class: 'gal-badge used' }, 'Completed')
            : (used ? el('span', { class: 'gal-badge active' }, 'In puzzles') : null),
          !blurred && rating !== 'sfw' ? el('span', { class: `gal-badge r-${rating}` }, rating.toUpperCase()) : null),
        this.selectMode || selected
          ? el('span', { class: 'gal-chk' + (selected ? ' on' : '') }, selected ? '✓' : '')
          : null,
        el('div', { class: 'gal-qacts' },
          el('button', {
            type: 'button', class: 'gal-qbtn primary', 'data-tip': 'Make puzzle',
            html: iconSvg('play', 14),
            onclick: (e) => { e.stopPropagation(); this.onCreateFromGallery?.([item]); },
          }),
          el('button', {
            type: 'button', class: 'gal-qbtn ad-only', 'data-tip': 'Find tags',
            html: iconSvg('tag', 14),
            onclick: (e) => { e.stopPropagation(); this.runBooruLookup([item.id]); },
          }),
          el('button', {
            type: 'button', class: 'gal-qbtn', 'data-tip': 'Properties',
            html: iconSvg('edit', 14),
            onclick: (e) => { e.stopPropagation(); this.openItemMetaModal(item); },
          }),
          el('button', {
            type: 'button', class: 'gal-qbtn danger', 'data-tip': 'Delete',
            html: iconSvg('trash', 14),
            onclick: async (e) => {
              e.stopPropagation();
              if (!(await confirmBox(`Delete "${item.name}" from gallery?`, 'Delete'))) return;
              await platform.galleryDelete([item.id]);
              await this.refresh();
            },
          })),
      );
      this._thumbEls.set(item.id, thumb);
      if (!cachedThumb) {
        itemByBox.set(thumb, item);
        thumbObs.observe(thumb);
      }

      const tagsPreview = (item.tags || []).slice(0, 4);
      const hasInfo = showNames || !!pack || tagsPreview.length > 0;
      const tipTitle = [item.name, dimText, durText].filter(Boolean).join(' · ');
      const card = el('div', {
        class: 'gal-card' + (selected ? ' selected' : '') + (used ? ' is-used' : ''),
        draggable: 'true',
        title: tipTitle,
        ondragstart: (e) => {
          const ids = this.selectedIds.has(item.id) && this.selectedIds.size > 1 ? [...this.selectedIds] : [item.id];
          e.dataTransfer.setData('application/x-pr-gal-item', ids.join(','));
          e.dataTransfer.effectAllowed = 'move';
        },
        onclick: (e) => {
          if (this.selectMode || e.ctrlKey || e.metaKey || e.shiftKey) {
            if (!this.selectMode) this.selectMode = true;
            if (this.selectedIds.has(item.id)) this.selectedIds.delete(item.id);
            else this.selectedIds.add(item.id);
            this.render();
          } else {
            this.openViewer(item, filtered);
          }
        },
      },
        thumb,
        hasInfo
          ? el('div', { class: 'gal-info' },
              showNames ? el('div', { class: 'gal-name', 'data-notr': '', title: item.name }, item.name) : null,
              (pack || (showNames && dimText))
                ? el('div', { class: 'gal-meta' },
                    pack ? el('span', { class: 'gal-pack-pill', style: { '--pc': pack.color }, 'data-notr': '' }, pack.name) : null,
                    showNames && dimText ? el('span', { class: 'sp-muted', 'data-notr': '' }, dimText) : null)
                : null,
              tagsPreview.length
                ? el('div', { class: 'gal-tags' }, ...tagsPreview.map((tg) => el('span', { class: 'gal-tag' + (tg.startsWith('meta:') ? ' meta' : ''), 'data-notr': '' }, tg)))
                : null)
          : null);
      return card;
    };

    // Keep as many cards as were already open, so an edit does not throw the scroll position back
    const more = el('div', { class: 'gal-more' });
    let built = 0;
    const addCards = (upTo) => {
      const end = Math.min(filtered.length, upTo);
      const frag = document.createDocumentFragment();
      while (built < end) frag.append(buildCard(filtered[built++]));
      grid.append(frag);
      this._cardsShown = built;
    };
    addCards(Math.max(CARDS_PER_STEP, this._cardsShown));
    this.contentEl.append(grid);
    if (built >= filtered.length) return;
    this.contentEl.append(more);
    const moreObs = new IntersectionObserver((entries) => {
      if (!entries.at(-1).isIntersecting) return;
      moreObs.unobserve(more);
      addCards(built + CARDS_PER_STEP);
      if (built < filtered.length) moreObs.observe(more); // reports again if still near the screen
      else more.remove();
    }, near);
    this._gridObservers.push(moreObs);
    moreObs.observe(more);
  }

  /** Full size view; the arrows go through the pictures of the current filter. */
  openViewer(item, list) {
    openGalleryViewer({
      items: list, index: list.indexOf(item),
      thumbOf: (id) => this.thumbs.get(id),
      blurred: (x) => x._vis === 'blur' && !this.revealedIds.has(x.id),
      reveal: (x) => { this.revealedIds.add(x.id); this.render(); },
      onTag: (tag) => { this.searchIn.value = tag; this._setView({ search: tag }); },
      actions: (x, close) => [
        { icon: 'play', label: 'Make puzzle', kind: 'primary', onClick: () => { close(); this.onCreateFromGallery?.([x]); } },
        { icon: 'edit', label: 'Properties', onClick: () => { close(); this.openItemMetaModal(x); } },
        platform.caps.booru ? { icon: 'tag', label: 'Find tags', cls: 'ad-only', onClick: () => { close(); this.runBooruLookup([x.id]); } } : null,
      ],
    });
  }

  openItemMetaModal(item) {
    const nameIn = el('input', { class: 'input', value: item.name || '', maxlength: 80 });
    const packSel = el('select', { class: 'input' },
      el('option', { value: '', selected: !item.packId }, 'Unsorted'),
      ...this._packSelectOptions(item.packId));
    const ratingPicker = createRatingPicker(item.rating || 'sfw');
    const suggested = collectGalleryTagCounts(this.items, this._effectiveView()).map((x) => x.tag);
    const tagEd = createTagEditor({ tags: item.tags || [], suggestedTags: suggested });
    let resetUsed = false;
    const usedRow = isGalleryItemUsed(item)
      ? el('label', { class: 'check' },
          el('input', { type: 'checkbox', onchange: (e) => { resetUsed = e.target.checked; } }),
          el('span', {}, 'Mark as not puzzled yet'))
      : null;

    const booruHintIn = el('input', {
      class: 'input',
      value: item.source || '',
      placeholder: 'https://safebooru.org/index.php?page=post&s=view&id=…',
    });

    modal({
      title: 'Image properties',
      width: 540,
      body: el('div', { class: 'settings' },
        el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Name'), nameIn),
        el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Pack'), packSel),
        el('div', { class: 'field ad-only' }, el('span', { class: 'field-label' }, 'Content rating'), ratingPicker.root),
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Tags'), tagEd.root),
        el('label', { class: 'field ad-only' },
          el('span', { class: 'field-label' }, 'Link to the post this picture is from (optional)'),
          booruHintIn,
          el('div', { class: 'set-hint' }, 'Helps to find tags for pictures that were pasted from the clipboard')),
        usedRow,
        el('div', { class: 'sp-muted', 'data-notr': '' }, `MD5: ${item.md5} · ${item.width}×${item.height}`)),
      buttons: [
        ...(adultOpen() ? [{ label: 'Find tags', onClick: () => { this.runBooruLookup([item.id], { hintUrl: booruHintIn.value.trim() }); } }] : []),
        { label: 'Cancel' },
        {
          label: 'Save', kind: 'primary',
          onClick: async () => {
            const link = booruHintIn.value.trim();
            const newLink = adultOpen() && link !== (item.source || '');
            await platform.galleryUpdateMeta(item.id, {
              ...(newLink ? { source: link } : {}),
              name: nameIn.value.trim() || item.name,
              packId: packSel.value || null,
              rating: ratingPicker.getValue(),
              tags: tagEd.commit(),
              resetUsed,
            });
            await this.refresh();
            if (newLink && link && platform.caps.booru) await this.runBooruLookup([item.id], { hintUrl: link }); // a pasted link is there to find tags
          },
        },
      ],
    });
  }

  openBatchMetaModal(ids) {
    const packSel = el('select', { class: 'input' },
      el('option', { value: '__keep__' }, '- keep unchanged -'),
      el('option', { value: '__none__' }, 'Unsorted'),
      ...this._packSelectOptions());
    const ratingSel = el('select', { class: 'input' },
      el('option', { value: '__keep__' }, '- keep unchanged -'),
      ...CONTENT_RATINGS.map((r) => el('option', { value: r.id }, r.name)));
    const suggested = collectGalleryTagCounts(this.items, this._effectiveView()).map((x) => x.tag);
    const addTagsEd = createTagEditor({ tags: [], suggestedTags: suggested });
    const remTagsEd = createTagEditor({ tags: [], suggestedTags: suggested });
    let resetUsed = false;

    modal({
      title: 'Batch edit gallery images',
      width: 520,
      body: el('div', { class: 'settings' },
        el('div', { class: 'set-hint', style: { marginBottom: '10px' } }, `${t('Selected')}: ${ids.length}`),
        el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Pack'), packSel),
        el('label', { class: 'field ad-only' }, el('span', { class: 'field-label' }, 'Content rating'), ratingSel),
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Add tags'), addTagsEd.root),
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Remove tags'), remTagsEd.root),
        el('label', { class: 'check' },
          el('input', { type: 'checkbox', onchange: (e) => { resetUsed = e.target.checked; } }),
          el('span', {}, 'Mark selected as not puzzled yet'))),
      buttons: [
        { label: 'Cancel' },
        {
          label: 'Apply', kind: 'primary',
          onClick: async () => {
            const patch = {};
            if (packSel.value !== '__keep__') patch.packId = packSel.value === '__none__' ? null : packSel.value;
            if (ratingSel.value !== '__keep__') patch.rating = ratingSel.value;
            const addTags = addTagsEd.commit();
            const removeTags = remTagsEd.commit();
            if (addTags.length) patch.addTags = addTags;
            if (removeTags.length) patch.removeTags = removeTags;
            if (resetUsed) patch.resetUsed = true;
            if (Object.keys(patch).length) await platform.galleryBatchMeta(ids, patch);
            await this.refresh();
          },
        },
      ],
    });
  }
}
