// Room creation dialog: crop, piece count, smart gameplay randomizer, image complexity analysis, and rules.

import { CHEATS, RULE_PRESETS, matchRulePreset, rulePresetById } from './rules.js';
import { el, modal, toast } from './ui.js';
import { CUT_STYLES, MAX_CHAOS, cutStyleName, generatePuzzle, chooseGrid } from '../../shared/geometry.js';
import { DEFAULT_OPTIONS, mixTags } from '../../shared/room-logic.js';
import { RANDOM_INTENSITIES, analyzeImageData, rollSmartPuzzle } from '../../shared/image-analysis.js';
import { MAX_PICTURES, MIN_PICTURE_PIECES, MIN_TAGGED_PICTURE } from '../../shared/sheet.js';
import { createPictureList, composeSheet, strictestRating } from './create-pictures.js';
import { boardWishLine, canRoll, rollAndSave, rollConfig as boardWishes } from './board-roll-ui.js';
import { drawFromGallery, galleryWishLine, openGalleryRoll } from './gallery-roll-ui.js';
import { piecePath } from './sprites.js';
import { recordEvent } from './profile.js';
import { createTagEditor, createRatingPicker } from './library-ui.js';
import { iconSvg } from './icons.js';
import { platform } from './platform.js';
import { getSettings } from './settings.js';
import { t } from './i18n.js';

const PREVIEW_W = 560, PREVIEW_H = 400;
const MIN_PIECE_PX = 96; // smaller pieces look blurry, so small images are upscaled
const MAX_SIDE = 8192;
const SOFT_MAX_SIDE = 4096;

const ORDER_LABELS = ['Chaos', 'Scattered', 'Tidy', 'Perfect'];

function labeledSlider({ min, max, step, value, labels, onInput }) {
  const input = el('input', { type: 'range', min, max, step, value, class: 'lab-range' });
  const marks = el('div', { class: 'lab-marks' }, ...labels.map((l, i) => el('span', {
    class: 'lab-mark', style: { left: (i / (labels.length - 1)) * 100 + '%' },
    onclick: () => { input.value = min + ((max - min) * i) / (labels.length - 1); input.dispatchEvent(new Event('input')); },
  }, l)));
  const update = () => {
    const t0 = (input.value - min) / (max - min);
    const idx = Math.round(t0 * (labels.length - 1));
    marks.querySelectorAll('.lab-mark').forEach((m, i) => m.classList.toggle('on', i === idx));
    input.style.setProperty('--p', t0 * 100 + '%');
  };
  input.addEventListener('input', () => { update(); onInput(+input.value); });
  update();
  const setValue = (v) => { input.value = v; update(); };
  return { root: el('div', { class: 'lab-slider' }, input, marks), input, setValue };
}

export function openCreateDialog(onCreated, initialFile, opts = {}) {
  const folders = Array.isArray(opts.folders) ? opts.folders : [];
  const suggestedTags = Array.isArray(opts.suggestedTags) ? opts.suggestedTags : [];
  const galleryPool = Array.isArray(opts.galleryPool) && opts.galleryPool.length ? opts.galleryPool : null;
  const st = {
    src: null,       // original ImageBitmap or HTMLCanvasElement (current video frame)
    sourceFile: null, // original uploaded/dropped/pasted File for auto-adding to gallery
    video: null,     // HTMLVideoElement when source is a video
    videoUrl: null,
    isVideo: false,
    videoAnimated: true,
    prev: null,      // downscaled preview canvas
    analysis: null,  // image complexity analysis for current crop
    analysisKey: '',
    galleryPool,
    galleryItem: null, // currently loaded item from galleryPool
    name: '',
    countMode: getSettings().defaultCreateMode === 'exact' ? 'exact' : 'random', // exact | random
    target: 500,
    randIntensity: 'balanced',
    randMin: RANDOM_INTENSITIES.balanced.min,
    randMax: RANDOM_INTENSITIES.balanced.max,
    randSecret: true,
    smartBalance: true,
    rollCount: true,
    rollCut: true,
    rollRotation: true,
    rollFlip: true,
    rollLayout: true,
    rollRules: false,
    lastRollSummary: '',
    grid: null,
    crop: { cx: 0.5, cy: 0.5, zoom: 1 },
    chaos: 1, square: false,
    order: 85, box: false,
    multi: false,    // several pictures in one puzzle, the list is in `pics`
    layout: 'ring',  // ring | heap | parts, see LAYOUTS in sheet.js
    rotation: false, flip: false,
    sticky: false, rot: false, anon: false,
    backFit: 'crop', backRot: 0,
    noStacking: true, noLock: false, noMultiSelect: false, noRectSelect: false, fairLight: true, record: true,
    folderId: opts.defaultFolderId && folders.some((f) => f.id === opts.defaultFolderId) ? opts.defaultFolderId : null,
    rating: 'sfw',
  };
  const defPreset = rulePresetById(getSettings().defaultRulePreset) || rulePresetById('fair');
  for (const [k] of CHEATS) st[k] = defPreset ? !!defPreset.patch[k] : true;
  st.lockRules = defPreset?.id === 'fair';

  // ---------- left side: picture / video, crop, and live image complexity ----------
  const fileInput = el('input', { type: 'file', accept: 'image/*,video/*', multiple: true, style: { display: 'none' } });
  const drop = el('div', { class: 'drop-zone' }, el('div', { class: 'dz-icon', html: iconSvg('image', 54) }), el('div', { class: 'dz-title' }, 'Choose a picture or video'), el('div', { class: 'sp-muted' }, 'click, drop files or Ctrl+V'));
  const poolMysteryBox = el('div', { class: 'pool-mystery hidden' },
    el('div', { class: 'pool-mystery-q' }, '?'),
    el('div', { class: 'pool-mystery-title' }, galleryPool ? `${t('Mystery picture from')} ${galleryPool.length} ${t('images')}` : ''),
    el('div', { class: 'sp-muted' }, 'One random image will be picked and smart-balanced when you create the room'));
  const cv = el('canvas', { class: 'cut-preview hidden' });
  // where else a picture can come from; only while nothing is chosen
  const sources = !platform.caps.gallery || galleryPool || initialFile ? null : el('div', { class: 'create-sources' },
    el('button', { type: 'button', class: 'btn', html: iconSvg('grid', 15), onclick: () => setMulti(true) }, el('span', {}, 'Several pictures')),
    el('button', { type: 'button', class: 'btn', html: iconSvg('shuffle', 15), onclick: () => openGalleryRoll({ takeLabel: 'Take this picture', onTake: (item) => { nameIn.value = ''; loadGalleryItem(item); } }) }, el('span', {}, 'Random from the gallery')),
    platform.caps.booru && opts.onRoll ? el('button', { type: 'button', class: 'btn ad-only', html: iconSvg('sparkle', 15), onclick: () => { m.close(); opts.onRoll(); } }, el('span', {}, 'Random from art boards')) : null);
  /** Tags of the chosen pictures follow the list; tags written or removed by hand stay as the player left them. */
  let picTags = [];
  const dropped = new Set();
  function syncPicTags() {
    const now = tagEditor.getTags();
    for (const tag of picTags) if (!now.includes(tag)) dropped.add(tag);
    const own = now.filter((tag) => !picTags.includes(tag));
    picTags = mixTags(pics.items.map((x) => x.item?.tags || [])).filter((tag) => !dropped.has(tag) && !own.includes(tag));
    tagEditor.setTags([...own, ...picTags]);
    picTags = tagEditor.getTags().filter((tag) => !own.includes(tag)); // the list has a limit
  }
  const pics = createPictureList({
    onFiles: () => fileInput.click(),
    onLeave: () => setMulti(false),
    onChange: () => {
      const most = strictestRating([ratingPicker.getValue(), ...pics.items.map((x) => x.rating)]);
      if (most !== ratingPicker.getValue()) { st.rating = most; ratingPicker.setValue?.(most); }
      createBtn.disabled = planBtn.disabled = pics.items.length < 2;
      syncPicTags();
      updateGrid();
    },
    sources: [
      platform.caps.gallery ? { icon: 'shuffle', label: 'Random from the gallery', line: galleryWishLine(), steps: [1, 5, 10], add: async (n, have, put) => {
        for (const x of await drawFromGallery(n, { skip: have })) await put(x);
      } } : null,
      canRoll() ? { icon: 'sparkle', cls: 'ad-only', label: 'From art boards', line: boardWishLine(), steps: [1, 5, 10], add: async (n, have, put) => {
        const ctx = { seen: new Set(), pools: new Map() };
        for (let i = 0; i < n && !closed; i++) {
          const { item, note } = await rollAndSave(boardWishes(), ctx);
          if (!item) { toast(note, 'info'); break; }
          await put(item);
        }
      } } : null,
    ].filter(Boolean),
  });
  let closed = false;
  function setMulti(on) {
    st.multi = on;
    if (on) {
      cleanupVideo();
      Object.assign(st, { src: null, prev: null, analysis: null, analysisKey: '', galleryItem: null, sourceFile: null, backFile: null });
      renderBack();
      for (const x of [cv, cropHint, zoomRow, analysisBox, poolMysteryBox, poolBar]) x.classList.add('hidden');
    } else {
      if (st.layout === 'parts') st.layout = 'ring';
      drop.classList.remove('hidden');
      countInfo.textContent = '';
    }
    wrap.classList.toggle('hidden', on);
    sources?.classList.toggle('hidden', on);
    pics.root.classList.toggle('hidden', !on);
    backBox.classList.toggle('hidden', on);
    createBtn.disabled = planBtn.disabled = !on || pics.items.length < 2;
    renderLayout();
    updateGrid();
  }
  const isMedia = (x) => x.type.startsWith('image/') || x.type.startsWith('video/');
  /** One file goes through cropping, several make one puzzle of many pictures. */
  async function takeFiles(files) {
    const list = [...files].filter(isMedia);
    if (!list.length) return;
    if (!st.multi && list.length === 1) { loadFile(list[0]); return; }
    if (!st.multi) setMulti(true);
    await pics.addFiles(list);
  }
  const wrap = el('div', { class: 'preview-wrap' }, drop, poolMysteryBox, cv, fileInput);
  const poolBar = el('div', { class: 'pool-bar hidden' });
  const cropHint = el('div', { class: 'sp-muted center crop-hint hidden' }, 'Drag the frame to choose part of the picture · wheel - zoom');
  const zoomRow = el('div', { class: 'row crop-zoom hidden' });
  const zoomIn = el('input', { type: 'range', min: 1, max: 4, step: 0.01, value: 1 });
  zoomIn.addEventListener('input', () => { st.crop.zoom = +zoomIn.value; clampCrop(); draw(); });
  zoomRow.append(el('span', { class: 'sp-muted' }, 'Crop'), zoomIn,
    el('button', { class: 'btn small', onclick: () => { st.crop = { cx: 0.5, cy: 0.5, zoom: 1 }; zoomIn.value = 1; draw(); } }, 'Reset'),
    el('button', { class: 'btn small', onclick: () => fileInput.click() }, 'Another picture'));
  const analysisBox = el('div', { class: 'img-analysis hidden' });
  const analysisCv = document.createElement('canvas');
  const vidScrub = el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: 0 });
  const vidTimeLbl = el('span', { class: 'sp-muted', 'data-notr': '' }, '0:00');
  const vidAnimChk = el('input', { type: 'checkbox', checked: true });
  vidAnimChk.addEventListener('change', () => { st.videoAnimated = vidAnimChk.checked; });
  const videoBar = el('div', { class: 'video-bar hidden' },
    el('div', { class: 'row', style: { margin: 0, width: '100%' } },
      el('span', { class: 'sp-muted' }, 'Video frame'),
      vidScrub,
      vidTimeLbl),
    el('label', { class: 'check', style: { margin: '4px 0 0' } },
      vidAnimChk,
      el('span', {}, 'Animated video puzzle (play live on pieces)')));
  vidScrub.addEventListener('input', () => {
    if (!st.video) return;
    st.video.currentTime = +vidScrub.value;
  });

  // ---------- right side ----------
  const nameIn = el('input', { class: 'input', placeholder: 'Room name', maxlength: 80 });
  const countIn = el('input', { class: 'input count-input', type: 'number', min: 2, max: 5000, value: st.target });
  const countInfo = el('div', { class: 'count-info' });
  const presets = el('div', { class: 'presets' });
  for (const n of [50, 100, 250, 450, 750, 1000, 1500, 2000, 2500]) {
    presets.append(el('button', { type: 'button', class: 'chip', onclick: () => { countIn.value = n; setCount(n); } }, n));
  }
  countIn.addEventListener('input', () => setCount(+countIn.value));

  // ---------- Full gameplay randomizer ----------
  const clampCount = (n) => Math.max(2, Math.min(5000, Math.round(n) || 2));
  const randBounds = () => {
    const a = clampCount(st.randMin), b = clampCount(st.randMax);
    return a <= b ? [a, b] : [b, a];
  };
  const effectiveBounds = () => {
    const [lo, hi] = randBounds();
    if (st.smartBalance && st.analysis && st.analysis.recommendedMax < hi) {
      return [lo, Math.max(lo, st.analysis.recommendedMax), true];
    }
    return [lo, hi, false];
  };

  const randMinIn = el('input', { class: 'input rand-input', type: 'number', min: 2, max: 5000, value: st.randMin });
  const randMaxIn = el('input', { class: 'input rand-input', type: 'number', min: 2, max: 5000, value: st.randMax });
  const intensityBtns = new Map();
  const intensityDesc = el('div', { class: 'set-hint' }, RANDOM_INTENSITIES[st.randIntensity].desc);
  const setIntensity = (id) => {
    const p = RANDOM_INTENSITIES[id];
    if (!p) return;
    st.randIntensity = id;
    st.randMin = p.min;
    st.randMax = p.max;
    randMinIn.value = p.min;
    randMaxIn.value = p.max;
    for (const [k, b] of intensityBtns) b.classList.toggle('on', k === id);
    intensityDesc.textContent = p.desc;
    if (!st.randSecret) rollNow();
    else { updateGrid(); draw(); }
  };
  const intensitySeg = el('div', { class: 'seg' }, ...Object.values(RANDOM_INTENSITIES).map((p) => {
    const b = el('button', {
      type: 'button',
      class: 'seg-btn' + (st.randIntensity === p.id ? ' on' : ''),
      onclick: () => setIntensity(p.id),
    }, p.name);
    intensityBtns.set(p.id, b);
    return b;
  }));

  const onRandRangeInput = () => {
    st.randMin = clampCount(+randMinIn.value);
    st.randMax = clampCount(+randMaxIn.value);
    updateGrid();
    draw();
  };
  randMinIn.addEventListener('input', onRandRangeInput);
  randMaxIn.addEventListener('input', onRandRangeInput);

  const rollToggleDefs = [
    ['rollCount', 'Pieces'],
    ['rollCut', 'Cut style'],
    ['rollRotation', 'Rotation'],
    ['rollFlip', 'Face down'],
    ['rollLayout', 'Layout / box'],
    ['rollRules', 'Rules / cheats'],
  ];
  const rollChips = new Map();
  const rollChipsWrap = el('div', { class: 'presets rand-chips' });
  const randRangeRow = el('div', { class: 'row rand-row' });
  for (const [key, label] of rollToggleDefs) {
    const btn = el('button', {
      type: 'button',
      class: 'chip' + (st[key] ? ' on' : ''),
      onclick: () => {
        st[key] = !st[key];
        btn.classList.toggle('on', st[key]);
        syncAutoBadges();
        updateGrid();
        draw();
      },
    }, label);
    rollChips.set(key, btn);
    rollChipsWrap.append(btn);
  }

  const smartBalIn = el('input', { type: 'checkbox', checked: st.smartBalance });
  smartBalIn.addEventListener('change', () => {
    st.smartBalance = smartBalIn.checked;
    renderAnalysis();
    updateGrid();
    draw();
  });
  const smartBalWrap = el('label', { class: 'check' }, smartBalIn, el('span', {}, 'Smart image balance',
    el('div', { class: 'set-hint' }, 'Checks for large solid-colour areas so flat pictures do not roll huge tedious grids')));

  const randSecretIn = el('input', { type: 'checkbox', checked: st.randSecret });
  randSecretIn.addEventListener('change', () => {
    st.randSecret = randSecretIn.checked;
    syncAutoBadges();
    if (!st.randSecret) rollNow();
    else {
      st.lastRollSummary = '';
      if (st.galleryPool && st.galleryPool.length > 1) showPoolMysteryState();
      updateGrid();
      draw();
    }
  });
  const randSecretWrap = el('label', { class: 'check' }, randSecretIn, el('span', {}, 'Mystery mode (roll secretly on create)',
    el('div', { class: 'set-hint' }, 'Hides rolled settings in the preview and picks a fresh surprise when you create the room')));

  const rollBtn = el('button', {
    type: 'button',
    class: 'btn small',
    onclick: () => rollNow(),
    html: iconSvg('shuffle', 15) + '<span>Roll & preview</span>',
  });
  randRangeRow.append(
    el('span', { class: 'sp-muted' }, 'From'), randMinIn,
    el('span', { class: 'sp-muted' }, 'to'), randMaxIn,
    rollBtn,
  );
  const randCapHint = el('div', { class: 'set-hint rand-cap-hint hidden' });
  const rollSummaryEl = el('div', { class: 'roll-summary hidden' });

  const exactPane = el('div', { class: 'row' }, countIn, presets);
  const randomPane = el('div', { class: 'rand-pane hidden' },
    el('div', { class: 'row rand-top' }, intensitySeg),
    intensityDesc,
    randRangeRow,
    randCapHint,
    el('div', { class: 'field-label', style: { marginTop: '4px' } }, 'What to randomize'),
    rollChipsWrap,
    smartBalWrap,
    randSecretWrap,
    rollSummaryEl);

  const countModeBtns = new Map();
  const setCountMode = (mode) => {
    st.countMode = mode;
    for (const [m, b] of countModeBtns) b.classList.toggle('on', m === mode);
    exactPane.classList.toggle('hidden', mode !== 'exact');
    randomPane.classList.toggle('hidden', mode !== 'random');
    syncAutoBadges();
    updateGrid();
    draw();
  };
  const countModeSeg = el('div', { class: 'seg' }, ...[['exact', 'Custom'], ['random', 'Randomize']].map(([mode, lbl]) => {
    const b = el('button', { type: 'button', class: 'seg-btn' + (st.countMode === mode ? ' on' : ''), onclick: () => setCountMode(mode) }, lbl);
    countModeBtns.set(mode, b);
    return b;
  }));

  // ---------- Cut, Layout, Game mode ----------
  let chaosRaf = 0;
  const chaosText = (v) => `${cutStyleName(v)} · ${v.toFixed(2)} - ${CUT_STYLES[Math.round(v)].desc}`;
  const chaos = labeledSlider({ min: 0, max: MAX_CHAOS, step: 0.05, value: st.chaos, labels: CUT_STYLES.map((c) => c.name), onInput: (v) => {
    st.chaos = v; chaosDesc.textContent = chaosText(v);
    cancelAnimationFrame(chaosRaf); chaosRaf = requestAnimationFrame(draw);
  } });
  const chaosDesc = el('div', { class: 'set-hint' }, chaosText(st.chaos));
  const square = check('No tabs (squares)', st.square, (v) => { st.square = v; chaos.root.classList.toggle('dim', v); draw(); });

  const layoutHint = el('div', { class: 'set-hint' });
  const layoutSeg = el('div', { class: 'seg wrap' });
  const LAYOUT_NAMES = {
    ring: ['Around the middle', 'Pieces stand around the assembly area in the middle of the table. The further right, the neater - like "OCD mode".'],
    heap: ['All in one heap', 'All pieces are mixed in one big heap in the middle of the table.'],
    parts: ['Every picture on its own', 'Pieces of every picture lie in a block of their own. The further left, the more they look like a pile.'],
  };
  function renderLayout() {
    layoutSeg.replaceChildren(...Object.entries(LAYOUT_NAMES).filter(([id]) => id !== 'parts' || st.multi).map(([id, [name]]) => el('button', {
      type: 'button', class: 'seg-btn' + (st.layout === id ? ' on' : ''),
      onclick: () => {
        st.layout = id;
        if (st.rollLayout) { st.rollLayout = false; rollChips.get('rollLayout').classList.remove('on'); syncAutoBadges(); } // chosen by hand, so no longer random
        renderLayout();
      },
    }, name)));
    layoutHint.textContent = LAYOUT_NAMES[st.layout][1];
    order.root.classList.toggle('hidden', st.layout === 'heap');
  }
  const order = labeledSlider({ min: 0, max: 100, step: 1, value: st.order, labels: ORDER_LABELS, onInput: (v) => { st.order = v; } });
  const box = check('Start from the box', st.box, (v) => { st.box = v; order.root.classList.toggle('dim', v); boxHint.classList.toggle('hidden', !v); },
    'Pieces are in a bag inside the box - you open it and pour them out all at once or by handfuls');
  const boxHint = el('div', { class: 'set-hint hidden' }, 'Box mode needs no layout: pieces are poured in a pile, and you can lay them out later with a button.');

  const rotation = check('Randomly rotate pieces', st.rotation, (v) => { st.rotation = v; }, 'Pieces lie rotated by 90/180/270° - turn them with ← → or RMB while holding');
  const sticky = check('Sticky', st.sticky, (v) => { st.sticky = v; }, 'You move only the first two pieces you take, until one of them is joined');
  const rot = check('Rot', st.rot, (v) => { st.rot = v; }, 'Pieces lose their picture in 10 minutes of play. A join makes them fresh again');
  const anon = check('Hidden names', st.anon, (v) => { st.anon = v; }, 'Players get invented names and colours. It cannot be changed later');
  const flip = check('Some pieces face down', st.flip, (v) => { st.flip = v; if (!v && st.backFile) { st.backFile = null; renderBack(); } }, 'Random, about half - flip them with a click or F');

  // Double-sided puzzle: second picture on the back
  const backInput = el('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
  const backBox = el('div', { class: 'back-pick' });
  const renderBack = () => {
    backBox.innerHTML = '';
    if (st.backFile) {
      const fitSeg = el('div', { class: 'seg' }, ...[['crop', 'Crop'], ['pad', 'Pad'], ['stretch', 'Stretch']].map(([v, lbl]) =>
        el('button', {
          type: 'button',
          class: 'seg-btn' + (st.backFit === v ? ' on' : ''),
          onclick: () => { st.backFit = v; renderBack(); },
        }, lbl)));
      const rotSeg = el('div', { class: 'seg' }, ...[[0, '0°'], [1, '90°'], [2, '180°'], [3, '270°']].map(([v, lbl]) =>
        el('button', {
          type: 'button',
          class: 'seg-btn' + (st.backRot === v ? ' on' : ''),
          onclick: () => { st.backRot = v; renderBack(); },
        }, lbl)));
      backBox.append(el('img', { src: URL.createObjectURL(st.backFile), style: { transform: `rotate(${st.backRot * 90}deg)` } }),
        el('div', {},
          el('div', {}, 'A second picture on the back'),
          el('div', { class: 'set-hint' }, 'Face-down pieces show it mirrored. You\'ll have to look closely to tell which side is the front.'),
          el('div', { class: 'row', style: { marginTop: '6px', gap: '6px', flexWrap: 'wrap' } }, fitSeg, rotSeg)),
        el('button', { class: 'btn small', onclick: () => { st.backFile = null; renderBack(); } }, 'Remove'));
    } else {
      backBox.append(el('button', { class: 'btn small', onclick: () => backInput.click() }, 'Double-sided puzzle: choose a picture for the back'),
        el('span', { class: 'set-hint' }, 'Turns on face-down pieces'));
    }
  };
  backInput.addEventListener('change', () => {
    if (!backInput.files[0]) return;
    st.backFile = backInput.files[0];
    if (!st.flip) { st.flip = true; flip.querySelector('input').checked = true; }
    renderBack();
  });
  renderBack();

  // ---------- Helpers & rules presets ----------
  const cheatInputs = [];
  const rulePresetBtns = new Map();
  const rulePresetDesc = el('div', { class: 'set-hint rules-preset-desc' });
  const syncRulePresets = () => {
    const cur = matchRulePreset(st);
    for (const [id, b] of rulePresetBtns) b.classList.toggle('on', id === cur);
    const matched = RULE_PRESETS.find((p) => p.id === cur);
    rulePresetDesc.textContent = matched ? matched.desc : 'Custom helper combination';
  };
  const lockRulesIn = el('input', { type: 'checkbox', checked: !!st.lockRules });
  lockRulesIn.addEventListener('change', () => { st.lockRules = lockRulesIn.checked; });
  const lockRulesEl = el('label', { class: 'check big rules-lock-row' },
    lockRulesIn,
    el('span', {}, 'Lock rules for this room',
      el('div', { class: 'set-hint' }, 'Disabled helpers and challenge settings cannot be turned back on mid-game')));
  const applyRulePreset = (p) => {
    if (!p) return;
    for (const [k, i] of cheatInputs) {
      st[k] = !!p.patch[k];
      i.checked = !st[k];
    }
    st.lockRules = p.id === 'fair';
    lockRulesIn.checked = st.lockRules;
    syncRulePresets();
  };
  const allow = (k, label, hint) => {
    const i = el('input', { type: 'checkbox', checked: !st[k] });
    i.addEventListener('change', () => { st[k] = !i.checked; syncRulePresets(); });
    cheatInputs.push([k, i]);
    return el('label', { class: 'check' }, i, el('span', {}, label, hint ? el('div', { class: 'set-hint' }, hint) : null));
  };
  const rulePresetBar = el('div', { class: 'seg rules-presets' }, ...RULE_PRESETS.map((p) => {
    const b = el('button', { type: 'button', class: 'seg-btn', onclick: () => applyRulePreset(p) }, p.name);
    rulePresetBtns.set(p.id, b);
    return b;
  }));
  const cheatEls = CHEATS.map(([k, label, hint]) => allow(k, label, hint));
  syncRulePresets();
  const restr = el('details', { class: 'restr' }, el('summary', {}, 'Fine-tune room rules'),
    el('div', { class: 'set-hint' }, 'Rules apply to every player in this room. You can change them later in the game with the "Room rules" button.'),
    check('No snapping in piles', st.noStacking, (v) => { st.noStacking = v; }, 'A piece won\'t snap while it lies on top of others or is covered by another'),
    check('Fair light', st.fairLight, (v) => { st.fairLight = v; }, 'The highlight doesn\'t give away a piece\'s rotation'),
    el('div', { class: 'rules-head' }, el('b', {}, 'Helpers - a check mark means "allowed"')),
    el('div', { class: 'rules-grid' }, ...cheatEls),
    check('No locking pieces', st.noLock, (v) => { st.noLock = v; }),
    check('No selecting several pieces', st.noMultiSelect, (v) => { st.noMultiSelect = v; }),
    check('No selection box', st.noRectSelect, (v) => { st.noRectSelect = v; }),
    check('Record moves for the assembly video', st.record, (v) => { st.record = v; }, 'Recorded only while pieces move'));

  // Library: folder, tags, content rating
  const folderSel = el('select', { class: 'input' },
    el('option', { value: '', selected: !st.folderId }, 'No folder'),
    ...folders.map((f) => el('option', { value: f.id, selected: st.folderId === f.id, 'data-notr': '' }, f.name)));
  folderSel.addEventListener('change', () => { st.folderId = folderSel.value || null; });
  const ratingPicker = createRatingPicker('sfw', (r) => { st.rating = r; });
  const tagEditor = createTagEditor({ tags: [], suggestedTags });

  const createBtn = el('button', { class: 'btn primary big', disabled: true, style: { flex: '1' } }, 'Create room');
  const planBtn = el('button', {
    class: 'btn big',
    disabled: true,
    'data-tip': 'Save puzzle to "Planned" without opening the table',
    html: iconSvg('bookmark', 17) + '<span>Plan</span>',
  });
  const createActions = el('div', { class: 'create-actions' }, createBtn, planBtn);

  function check(label, value, onChange, hint) {
    const i = el('input', { type: 'checkbox', checked: value });
    i.addEventListener('change', () => onChange(i.checked));
    return el('label', { class: 'check big' }, i, el('span', {}, label, hint ? el('div', { class: 'set-hint' }, hint) : null));
  }

  // ---------- Randomizer helpers ----------
  function rollConfig() {
    const [lo, hi] = randBounds();
    return {
      intensity: st.randIntensity,
      min: lo,
      max: hi,
      smartBalance: st.smartBalance,
      rollCount: st.rollCount,
      rollCut: st.rollCut,
      rollRotation: st.rollRotation,
      rollFlip: st.rollFlip,
      rollLayout: st.rollLayout,
      rollRules: st.rollRules,
      hasBackImage: !!st.backFile,
    };
  }

  function applyRolledState(rolled, syncUi = true) {
    if ('target' in rolled) {
      st.target = rolled.target;
      if (syncUi) countIn.value = rolled.target;
    }
    if ('square' in rolled) {
      st.square = rolled.square;
      if (syncUi) {
        square.querySelector('input').checked = st.square;
        chaos.root.classList.toggle('dim', st.square);
      }
    }
    if ('chaos' in rolled) {
      st.chaos = rolled.chaos;
      if (syncUi) {
        chaos.setValue(st.chaos);
        chaosDesc.textContent = chaosText(st.chaos);
      }
    }
    if ('rotation' in rolled) {
      st.rotation = rolled.rotation;
      if (syncUi) rotation.querySelector('input').checked = st.rotation;
    }
    if ('flip' in rolled) {
      st.flip = rolled.flip;
      if (syncUi) flip.querySelector('input').checked = st.flip;
    }
    if ('box' in rolled) {
      st.box = rolled.box;
      if (syncUi) {
        box.querySelector('input').checked = st.box;
        order.root.classList.toggle('dim', st.box);
        boxHint.classList.toggle('hidden', !st.box);
      }
    }
    if ('order' in rolled) {
      st.order = rolled.order;
      if (syncUi) order.setValue(st.order);
    }
    if ('rulePreset' in rolled) {
      const rp = rulePresetById(rolled.rulePreset);
      if (rp) {
        if (syncUi) applyRulePreset(rp);
        else {
          for (const [k] of CHEATS) st[k] = !!rp.patch[k];
          st.lockRules = rp.id === 'fair';
        }
      }
    }
  }

  function buildRollSummary(gridCount) {
    const parts = [];
    if (gridCount) parts.push(`${gridCount} ${t('pieces')}`);
    parts.push(st.square ? t('No tabs (squares)') : t(cutStyleName(st.chaos)));
    if (st.rotation) parts.push(t('with rotation'));
    if (st.flip) parts.push(t('with flipping'));
    parts.push(st.box ? t('Box mode') : t(ORDER_LABELS[Math.round((st.order / 100) * (ORDER_LABELS.length - 1))]));
    if (st.rollRules) {
      const rp = rulePresetById(matchRulePreset(st));
      if (rp) parts.push(t(rp.name));
    }
    return parts.join(' · ');
  }

  async function loadGalleryItem(item, { silentName = false } = {}) {
    if (!item) return false;
    try {
      const f = await platform.galleryReadFile(item.id);
      const mime = f.mime || 'image/jpeg';
      const ext = mime.startsWith('video/webm') ? '.webm' : mime.startsWith('video/') ? '.mp4' : '.jpg';
      const blob = new Blob([f.data], { type: mime });
      const fileObj = new File([blob], (f.name || 'Media') + ext, { type: mime });
      st.galleryItem = item;
      if (!silentName || !nameIn.value.trim()) nameIn.value = (f.name || item.name || 'Puzzle').slice(0, 80);
      if (f.rating) { st.rating = f.rating; ratingPicker.setValue?.(f.rating); }
      if (Array.isArray(f.tags) && f.tags.length && !tagEditor.getTags().length) {
        tagEditor.setTags(f.tags);
      }
      await loadFile(fileObj, { keepName: true, fromGallery: true });
      return true;
    } catch (e) {
      toast('Could not load gallery media: ' + e.message, 'error');
      return false;
    }
  }

  function showPoolMysteryState() {
    if (st.multi || !st.galleryPool || st.galleryPool.length < 2) return;
    poolMysteryBox.classList.remove('hidden');
    drop.classList.add('hidden');
    cv.classList.add('hidden');
    cropHint.classList.add('hidden');
    zoomRow.classList.add('hidden');
    analysisBox.classList.add('hidden');
    createBtn.disabled = false;
    planBtn.disabled = false;
  }

  async function rollNow() {
    if (!st.multi && st.galleryPool && st.galleryPool.length > 1) {
      const pick = st.galleryPool[Math.floor(Math.random() * st.galleryPool.length)];
      nameIn.value = '';
      tagEditor.setTags([]);
      poolMysteryBox.classList.add('hidden');
      await loadGalleryItem(pick, { silentName: false });
    }
    ensureAnalysis();
    const rolled = rollSmartPuzzle(rollConfig(), st.analysis);
    st.randSecret = false;
    randSecretIn.checked = false;
    applyRolledState(rolled, true);
    syncAutoBadges();
    updateGrid();
    st.lastRollSummary = buildRollSummary(st.grid?.count || st.target);
    rollSummaryEl.textContent = st.lastRollSummary;
    rollSummaryEl.classList.remove('hidden');
    draw();
  }

  // ---------- Image complexity analysis ----------
  function ensureAnalysis() {
    if (!st.src || !st.prev || !st.grid) return;
    const r = cropRect();
    const key = `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)}`;
    if (st.analysis && st.analysisKey === key) return;
    st.analysisKey = key;
    const scaleX = st.prev.width / st.src.width;
    const scaleY = st.prev.height / st.src.height;
    const sx = r.x * scaleX, sy = r.y * scaleY, sw = Math.max(1, r.w * scaleX), sh = Math.max(1, r.h * scaleY);
    const maxDim = 180;
    const s = Math.min(1, maxDim / Math.max(sw, sh));
    const aw = Math.max(16, Math.round(sw * s));
    const ah = Math.max(16, Math.round(sh * s));
    analysisCv.width = aw;
    analysisCv.height = ah;
    const ctx = analysisCv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(st.prev, sx, sy, sw, sh, 0, 0, aw, ah);
    const imgData = ctx.getImageData(0, 0, aw, ah);
    st.analysis = analyzeImageData(imgData.data, aw, ah);
    renderAnalysis();
  }

  function renderAnalysis() {
    const a = st.analysis;
    if (!a) { analysisBox.classList.add('hidden'); return; }
    analysisBox.classList.remove('hidden');
    const [lo, hi] = randBounds();
    const capText = a.recommendedMax < 2500 ? ` · ${t('suggested max')} ~${a.recommendedMax} ${t('pcs')}` : '';
    analysisBox.innerHTML = '';
    analysisBox.className = 'img-analysis ' + a.rating;
    analysisBox.append(
      el('div', { class: 'ia-head' },
        el('span', { class: 'ia-badge' }, a.label),
        el('span', { class: 'ia-meta' }, `${t('Detail')} ${a.richness}% · ${t('Flat areas')} ${a.flatPct}%${capText}`)),
      el('div', { class: 'ia-bar' }, el('div', { class: 'ia-fill', style: { width: a.richness + '%' } })),
    );

    if (st.countMode === 'random' && st.rollCount && st.smartBalance && a.recommendedMax < hi) {
      const effHi = Math.max(lo, a.recommendedMax);
      randCapHint.textContent = `${t('Smart balance capped max pieces to')} ${effHi} (${a.flatPct}% ${t('flat areas')})`;
      randCapHint.classList.remove('hidden');
    } else {
      randCapHint.classList.add('hidden');
    }
  }

  // ---------- Grid & preview ----------
  function setCount(n) {
    st.target = clampCount(n);
    updateGrid();
    draw();
  }
  function cropRect() {
    const W = st.src.width, H = st.src.height;
    const aspect = st.grid.aspect;
    let w = W, h = W / aspect;
    if (h > H) { h = H; w = H * aspect; }
    w /= st.crop.zoom; h /= st.crop.zoom;
    const x = Math.max(0, Math.min(W - w, st.crop.cx * W - w / 2));
    const y = Math.max(0, Math.min(H - h, st.crop.cy * H - h / 2));
    return { x, y, w, h };
  }
  function clampCrop() {
    if (!st.src) return;
    const r = cropRect();
    st.crop.cx = (r.x + r.w / 2) / st.src.width;
    st.crop.cy = (r.y + r.h / 2) / st.src.height;
  }
  function outputSize() {
    const r = cropRect();
    const srcPiece = Math.min(r.w / st.grid.cols, r.h / st.grid.rows);
    let s = 1;
    if (srcPiece < MIN_PIECE_PX) s = MIN_PIECE_PX / srcPiece;
    if (Math.max(r.w, r.h) * s > SOFT_MAX_SIDE) s = Math.max(MIN_PIECE_PX / srcPiece, SOFT_MAX_SIDE / Math.max(r.w, r.h));
    s = Math.min(s, MAX_SIDE / Math.max(r.w, r.h));
    return { w: Math.round(r.w * s), h: Math.round(r.h * s), piece: Math.round(srcPiece * s), upscaled: s > 1.01 };
  }
  function isMysteryHidden() {
    return st.countMode === 'random' && st.randSecret && (st.rollCount || st.rollCut);
  }
  const manyTarget = () => Math.max(pics.items.length * MIN_PICTURE_PIECES, st.target);
  function updateManyInfo() {
    const n = pics.items.length;
    countInfo.replaceChildren();
    if (n < 2) return;
    const secret = st.countMode === 'random' && st.randSecret && st.rollCount, [lo, hi] = randBounds();
    const each = (total) => Math.max(MIN_PICTURE_PIECES, Math.round(total / n));
    countInfo.append(
      el('div', { class: 'count-main ok' }, secret ? `Random: ${Math.max(lo, n * MIN_PICTURE_PIECES)} - ${Math.max(hi, n * MIN_PICTURE_PIECES)} pieces` : `Pictures: ${n}, about ${manyTarget()} pieces in total`),
      el('div', { class: 'set-hint' }, secret ? `About ${each(lo)} - ${each(hi)} pieces in every picture` : `About ${each(st.target)} pieces in every picture`));
    if (!secret && st.target / n < MIN_TAGGED_PICTURE && pics.items.some((x) => x.item?.booruSource)) {
      countInfo.append(el('div', { class: 'set-hint ad-only' }, `Board tags count for achievements from ${MIN_TAGGED_PICTURE} pieces in a picture`));
    }
  }
  function updateGrid() {
    if (st.multi) { updateManyInfo(); return; }
    if (!st.src) { countInfo.textContent = ''; return; }
    const secretCount = st.countMode === 'random' && st.randSecret && st.rollCount;
    const [lo, effHi, capped] = effectiveBounds();
    const previewTarget = secretCount ? Math.round((lo + effHi) / 2) : st.target;
    st.grid = chooseGrid(previewTarget, st.src.width, st.src.height);
    clampCrop();
    ensureAnalysis();
    const [lo2, effHi2, capped2] = effectiveBounds();
    if (secretCount) {
      countInfo.innerHTML = '';
      countInfo.append(...[
        el('div', { class: 'count-main ok' }, `Random: ${lo2} - ${effHi2} pieces`),
        el('div', { class: 'set-hint' }, capped2
          ? 'Smart image balance adjusted the upper limit so solid-colour regions stay fun.'
          : 'Exact puzzle setup will be rolled automatically when the room is created.'),
      ]);
      rollSummaryEl.classList.add('hidden');
      return;
    }
    const out = outputSize();
    const cropLoss = Math.round(st.grid.loss * 100);
    const prefix = st.countMode === 'random' ? 'Rolled: ' : '';
    countInfo.innerHTML = '';
    countInfo.append(...[
      el('div', { class: 'count-main' + (st.grid.exact ? ' ok' : ' warn') },
        `${prefix}${st.grid.cols} × ${st.grid.rows} = ${st.grid.count} pieces`, st.grid.exact ? ' ✓' : ''),
      !st.grid.exact ? el('div', { class: 'set-hint' }, `${st.target} does not divide evenly into a grid without heavy cropping - using the closest match.`) : null,
      el('div', { class: 'set-hint' },
        `piece ≈ ${out.piece} px · image ${out.w}×${out.h}` + (cropLoss ? ` · cropped ${cropLoss}%` : '') + (out.upscaled ? ' · upscaled for clarity' : '')),
    ].filter(Boolean));
  }

  let drawTimer = null;
  function draw() {
    clearTimeout(drawTimer);
    drawTimer = setTimeout(drawNow, 30);
  }
  let view = null;
  function drawNow() {
    if (!st.src) return;
    updateGrid();
    const W = st.src.width, H = st.src.height;
    const s = Math.min(PREVIEW_W / W, PREVIEW_H / H);
    const dpr = devicePixelRatio || 1;
    cv.width = Math.round(W * s * dpr); cv.height = Math.round(H * s * dpr);
    cv.style.width = Math.round(W * s) + 'px'; cv.style.height = Math.round(H * s) + 'px';
    view = { s };
    const g = cv.getContext('2d');
    g.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
    g.drawImage(st.prev, 0, 0, W, H);
    const r = cropRect();
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.beginPath(); g.rect(0, 0, W, H); g.rect(r.x, r.y, r.w, r.h); g.fill('evenodd');
    if (isMysteryHidden()) {
      const [lo, effHi] = effectiveBounds();
      g.save();
      g.strokeStyle = 'rgba(255,255,255,0.45)';
      g.lineWidth = 1.5 / s;
      g.setLineDash([8 / s, 6 / s]);
      g.strokeRect(r.x + 8 / s, r.y + 8 / s, Math.max(0, r.w - 16 / s), Math.max(0, r.h - 16 / s));
      g.setLineDash([]);
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      const bw = 186 / s, bh = 58 / s, rad = 14 / s;
      g.fillStyle = 'rgba(18,15,12,0.82)';
      g.beginPath(); g.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, rad); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.28)';
      g.lineWidth = 1.2 / s;
      g.stroke();
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `700 ${16 / s}px system-ui, sans-serif`;
      g.fillText(st.rollCount ? `?  ${lo} - ${effHi}` : `?  ${st.grid.count}`, cx, cy - 8 / s);
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.font = `500 ${11 / s}px system-ui, sans-serif`;
      g.fillText(t('mystery roll on create'), cx, cy + 12 / s);
      g.restore();
    } else {
      const geo = generatePuzzle({ cols: st.grid.cols, rows: st.grid.rows, width: r.w, height: r.h, seed: 'preview', chaos: st.chaos, cutV: 2, style: st.square ? 'square' : 'classic' });
      g.save();
      g.translate(r.x, r.y);
      const lw = 1 / (s * dpr);
      g.lineWidth = lw * 2.2 * dpr; g.strokeStyle = 'rgba(0,0,0,0.5)';
      const paths = geo.pieces.map(piecePath);
      for (const p of paths) g.stroke(p);
      g.lineWidth = lw * 1 * dpr; g.strokeStyle = 'rgba(255,255,255,0.85)';
      for (const p of paths) g.stroke(p);
      g.restore();
    }
    g.lineWidth = 2 / s; g.strokeStyle = '#ffffff';
    g.strokeRect(r.x, r.y, r.w, r.h);
  }

  // Drag crop frame & wheel zoom
  cv.addEventListener('pointerdown', (e) => {
    if (!st.src) return;
    e.stopPropagation();
    cv.setPointerCapture(e.pointerId);
    const sx = e.clientX, sy = e.clientY, c0 = { ...st.crop };
    const move = (ev) => {
      st.crop.cx = c0.cx + (ev.clientX - sx) / view.s / st.src.width;
      st.crop.cy = c0.cy + (ev.clientY - sy) / view.s / st.src.height;
      clampCrop(); draw();
    };
    const up = () => { cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); };
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
  });
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    st.crop.zoom = Math.max(1, Math.min(4, st.crop.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)));
    zoomIn.value = st.crop.zoom;
    clampCrop(); draw();
  }, { passive: false });

  const cleanupVideo = () => {
    if (st.video) {
      try { st.video.pause(); st.video.removeAttribute('src'); st.video.load(); } catch {}
      st.video = null;
    }
    if (st.videoUrl) {
      try { URL.revokeObjectURL(st.videoUrl); } catch {}
      st.videoUrl = null;
    }
    st.isVideo = false;
    videoBar.classList.add('hidden');
  };

  const captureVideoFrame = () => {
    const vid = st.video;
    if (!vid || !vid.videoWidth || !vid.videoHeight) return;
    const fc = document.createElement('canvas');
    fc.width = vid.videoWidth; fc.height = vid.videoHeight;
    fc.getContext('2d').drawImage(vid, 0, 0, fc.width, fc.height);
    st.src = fc;
    st.analysis = null;
    st.analysisKey = '';
    const ps = Math.min(1, 1600 / Math.max(fc.width, fc.height));
    const pc = document.createElement('canvas');
    pc.width = Math.round(fc.width * ps); pc.height = Math.round(fc.height * ps);
    pc.getContext('2d').drawImage(fc, 0, 0, pc.width, pc.height);
    st.prev = pc;
    const sec = Math.floor(vid.currentTime || 0);
    vidTimeLbl.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    drawNow();
  };

  const loadFile = async (file, { keepName = false, fromGallery = false } = {}) => {
    try {
      cleanupVideo();
      const isVid = (file.type || '').startsWith('video/') || /\.(mp4|m4v|webm|mov|ogv)$/i.test(file.name || '');
      st.sourceFile = fromGallery ? null : file;
      if (!fromGallery) st.galleryItem = null;
      if (isVid) {
        const url = URL.createObjectURL(file);
        const vid = document.createElement('video');
        vid.muted = true;
        vid.loop = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        vid.src = url;
        await new Promise((res, rej) => {
          const ok = () => { clean(); res(); };
          const err = () => { clean(); rej(new Error('Unsupported video format')); };
          const clean = () => { vid.removeEventListener('loadeddata', ok); vid.removeEventListener('error', err); };
          vid.addEventListener('loadeddata', ok, { once: true });
          vid.addEventListener('error', err, { once: true });
        });
        st.video = vid;
        st.videoUrl = url;
        st.isVideo = true;
        st.videoAnimated = true;
        vidAnimChk.checked = true;
        const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 1;
        vidScrub.max = String(dur);
        vidScrub.step = String(Math.max(0.05, Math.min(0.25, dur / 120)));
        vidScrub.value = '0';
        vid.addEventListener('seeked', captureVideoFrame);
        videoBar.classList.remove('hidden');
        st.crop = { cx: 0.5, cy: 0.5, zoom: 1 }; zoomIn.value = 1;
        if (!keepName && !nameIn.value) nameIn.value = (file.name || 'Puzzle').replace(/\.[^.]+$/, '').slice(0, 80) || 'Puzzle';
        drop.classList.add('hidden');
        poolMysteryBox.classList.add('hidden');
        cv.classList.remove('hidden');
        cropHint.classList.remove('hidden');
        zoomRow.classList.remove('hidden');
        createBtn.disabled = false;
        planBtn.disabled = false;
        captureVideoFrame();
        return;
      }
      const bmp = await createImageBitmap(file);
      st.src = bmp;
      st.analysis = null;
      st.analysisKey = '';
      const ps = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const pc = document.createElement('canvas');
      pc.width = Math.round(bmp.width * ps); pc.height = Math.round(bmp.height * ps);
      pc.getContext('2d').drawImage(bmp, 0, 0, pc.width, pc.height);
      st.prev = pc;
      st.crop = { cx: 0.5, cy: 0.5, zoom: 1 }; zoomIn.value = 1;
      if (!keepName && !nameIn.value) nameIn.value = (file.name || 'Puzzle').replace(/\.[^.]+$/, '').slice(0, 80) || 'Puzzle';
      drop.classList.add('hidden');
      poolMysteryBox.classList.add('hidden');
      cv.classList.remove('hidden');
      cropHint.classList.remove('hidden');
      zoomRow.classList.remove('hidden');
      createBtn.disabled = false;
      planBtn.disabled = false;
      drawNow();
    } catch (e) {
      toast('Could not open media: ' + e.message, 'error');
    }
  };
  wrap.addEventListener('click', (e) => { if (!st.src || e.target === drop || drop.contains(e.target)) fileInput.click(); });
  fileInput.addEventListener('change', () => { const list = [...fileInput.files]; fileInput.value = ''; takeFiles(list); });
  wrap.addEventListener('dragover', (e) => { e.preventDefault(); wrap.classList.add('over'); });
  wrap.addEventListener('dragleave', () => wrap.classList.remove('over'));
  wrap.addEventListener('drop', (e) => {
    e.preventDefault(); e.stopPropagation(); wrap.classList.remove('over');
    takeFiles(e.dataTransfer.files);
  });
  pics.root.addEventListener('dragover', (e) => e.preventDefault());
  pics.root.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); takeFiles(e.dataTransfer.files); });
  const onPaste = (e) => {
    const list = [...(e.clipboardData?.files || [])].filter(isMedia);
    if (list.length) { e.preventDefault(); takeFiles(list); }
  };
  document.addEventListener('paste', onPaste);

  function roomOptions() {
    const options = { ...DEFAULT_OPTIONS };
    Object.assign(options, {
      rotation: st.rotation, flip: st.flip, sticky: st.sticky, rot: st.rot, anon: st.anon, boxMode: st.box, order: st.order / 100,
      noStacking: st.noStacking, noLock: st.noLock, noMultiSelect: st.noMultiSelect, noRectSelect: st.noRectSelect,
      fairLight: st.fairLight, lockRules: !!st.lockRules, record: st.record,
      mystery: st.countMode === 'random',
      fromPool: !st.multi && !!(st.galleryPool && st.galleryPool.length > 1),
    });
    for (const [k] of CHEATS) options[k] = !!st[k];
    return options;
  }
  const roomMeta = (asPlanned) => ({
    status: asPlanned ? 'planned' : 'auto',
    folderId: st.folderId || null,
    rating: ratingPicker.getValue(),
    tags: tagEditor.commit(),
  });
  async function thumbOf(c) {
    const ts = Math.min(1, 420 / Math.max(c.width, c.height)), tc = document.createElement('canvas');
    tc.width = Math.round(c.width * ts); tc.height = Math.round(c.height * ts);
    tc.getContext('2d').drawImage(c, 0, 0, tc.width, tc.height);
    return (await new Promise((res) => tc.toBlob(res, 'image/jpeg', 0.85))).arrayBuffer();
  }

  /** A room of many pictures: one sheet image, the pictures themselves stay in the gallery. */
  async function createMany(asPlanned) {
    const list = [...pics.items];
    const { canvas, plan } = await composeSheet(list, manyTarget(), (i, n) => { createBtn.textContent = `Picture ${i} of ${n}…`; });
    createBtn.textContent = 'Cutting…';
    const thumb = await thumbOf(canvas);
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.92));
    canvas.width = canvas.height = 0; // frees a lot of memory at once
    if (!blob) throw new Error('Not enough memory for so many pictures');
    const meta = roomMeta(asPlanned);
    const sources = [];
    for (const x of list) { // pictures from files go to the gallery first: the room keeps a link to every picture and its tags
      let galleryId = x.item?.id || null;
      if (!galleryId && platform.caps.gallery) {
        try { galleryId = (await platform.galleryImportBuffers([{ name: x.name || 'Picture.jpg', data: await x.file.arrayBuffer(), rating: meta.rating }], { packId: null }))?.itemIds?.[0] || null; } catch (e) { console.error(e); }
      }
      sources.push({ galleryId });
    }
    const id = await platform.createRoom({
      name: nameIn.value.trim() || `${t('Pictures')}: ${list.length}`,
      image: await blob.arrayBuffer(), thumb, mime: 'image/jpeg',
      width: plan.width, height: plan.height, cols: plan.count, rows: 1, parts: plan.parts, sources, layout: st.layout,
      chaos: st.chaos, style: st.square ? 'square' : 'classic', options: roomOptions(), meta,
    });
    for (const { galleryId } of sources) {
      if (!galleryId) continue;
      try { await platform.galleryMarkUsed(galleryId, id); opts.onGalleryUsed?.(galleryId, id); } catch (e) { console.error(e); } // the room itself is ready
    }
    return { id, count: plan.count };
  }

  const doCreate = async (asPlanned) => {
    const isSecretPool = !st.multi && st.galleryPool && st.galleryPool.length > 1 && st.countMode === 'random' && st.randSecret;
    if (st.multi ? pics.items.length < 2 : !st.src && !isSecretPool) return;
    createBtn.disabled = true;
    planBtn.disabled = true;
    createBtn.textContent = 'Cutting…';
    const rolledSecret = st.countMode === 'random' && st.randSecret;
    const snapBefore = rolledSecret ? {
      target: st.target, chaos: st.chaos, square: st.square, order: st.order, box: st.box,
      rotation: st.rotation, flip: st.flip, randSecret: st.randSecret,
      cheats: Object.fromEntries(CHEATS.map(([k]) => [k, st[k]])),
    } : null;
    try {
      if (isSecretPool) {
        const pick = st.galleryPool[Math.floor(Math.random() * st.galleryPool.length)];
        const ok = await loadGalleryItem(pick, { silentName: true });
        if (!ok || !st.src) throw new Error('Failed to load random gallery image');
      }
      if (rolledSecret) {
        updateGrid();
        ensureAnalysis();
        const rolled = rollSmartPuzzle(rollConfig(), st.analysis);
        applyRolledState(rolled, false);
        st.randSecret = false;
      }
      updateGrid();
      if (st.multi) {
        const { id, count } = await createMany(asPlanned);
        recordEvent({ type: 'roomCreate' });
        finish(id, rolledSecret ? buildRollSummary(count) : '', asPlanned);
        return;
      }
      const r = cropRect();
      const out = outputSize();
      const c = document.createElement('canvas'); c.width = out.w; c.height = out.h;
      const g = c.getContext('2d');
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, out.w, out.h);
      g.imageSmoothingQuality = 'high';
      g.drawImage(st.src, r.x, r.y, r.w, r.h, 0, 0, out.w, out.h);
      const thumbBuf = await thumbOf(c);
      let backBuf = null;
      let backTransform = null;
      if (st.backFile) {
        const bb = await createImageBitmap(st.backFile);
        const bc = document.createElement('canvas'); bc.width = out.w; bc.height = out.h;
        const bg = bc.getContext('2d');
        bg.fillStyle = '#1a1612';
        bg.fillRect(0, 0, out.w, out.h);
        bg.imageSmoothingQuality = 'high';
        bg.save();
        bg.translate(out.w / 2, out.h / 2);
        bg.rotate((st.backRot * Math.PI) / 2);
        const rotOdd = st.backRot % 2 === 1;
        const tw = rotOdd ? out.h : out.w;
        const th = rotOdd ? out.w : out.h;
        let dw = tw, dh = th;
        if (st.backFit === 'crop') {
          const sc = Math.max(tw / bb.width, th / bb.height);
          dw = bb.width * sc; dh = bb.height * sc;
        } else if (st.backFit === 'pad') {
          const sc = Math.min(tw / bb.width, th / bb.height);
          dw = bb.width * sc; dh = bb.height * sc;
        }
        bg.drawImage(bb, -dw / 2, -dh / 2, dw, dh);
        bg.restore();
        backBuf = await (await new Promise((res) => bc.toBlob(res, 'image/jpeg', 0.92))).arrayBuffer();
        backTransform = { fit: 'stretch', rot: 0 };
      }
      const options = roomOptions();
      const meta = roomMeta(asPlanned);

      // Gallery as the single master media store: import first (dedup via SHA-256), then reference by galleryId without duplicating image bytes in the room folder!
      let galleryId = st.galleryItem?.id || null;
      let mediaMime = st.galleryItem?.mime || st.sourceFile?.type || 'image/jpeg';
      if (platform.caps.gallery && !galleryId && st.sourceFile) {
        try {
          const rawBuf = await st.sourceFile.arrayBuffer();
          const rawName = st.sourceFile.name || ((nameIn.value.trim() || 'Puzzle') + (st.isVideo ? '.mp4' : '.jpg'));
          const imp = await platform.galleryImportBuffers([{
            name: rawName,
            data: rawBuf,
            thumb: st.isVideo ? thumbBuf : null,
            tags: meta.tags,
            rating: meta.rating,
          }], { packId: null });
          galleryId = imp?.itemIds?.[0] || imp?.addedIds?.[0] || null;
          if (galleryId && st.isVideo && st.video) {
            await platform.gallerySaveThumb(galleryId, thumbBuf, {
              width: st.video.videoWidth, height: st.video.videoHeight, duration: st.video.duration,
            });
          }
        } catch {}
      }

      const useGalleryRef = !!(galleryId && (!st.isVideo || st.videoAnimated));
      let imagePayload = null;
      if (!useGalleryRef) {
        const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.93));
        imagePayload = await blob.arrayBuffer();
        mediaMime = 'image/jpeg';
      }
      const isCropped = Math.abs(r.x) > 0.5 || Math.abs(r.y) > 0.5 || Math.abs(r.w - st.src.width) > 0.5 || Math.abs(r.h - st.src.height) > 0.5;
      const id = await platform.createRoom({
        name: nameIn.value.trim() || 'Puzzle',
        galleryId: useGalleryRef ? galleryId : null,
        image: imagePayload,
        thumb: thumbBuf,
        mime: mediaMime,
        isVideo: !!(st.isVideo && st.videoAnimated && useGalleryRef),
        crop: useGalleryRef && isCropped ? { x: r.x, y: r.y, w: r.w, h: r.h } : null,
        width: out.w, height: out.h,
        cols: st.grid.cols, rows: st.grid.rows, layout: st.layout, chaos: st.chaos, style: st.square ? 'square' : 'classic',
        options, backImage: backBuf, backTransform, meta,
      });
      recordEvent({ type: 'roomCreate' });
      if (galleryId && platform.caps.gallery) {
        try {
          await platform.galleryMarkUsed(galleryId, id);
          opts.onGalleryUsed?.(galleryId, id);
        } catch {}
      }
      finish(id, rolledSecret ? buildRollSummary(st.grid.count) : '', asPlanned);
    } catch (e) {
      if (snapBefore) {
        Object.assign(st, snapBefore);
        for (const [k, v] of Object.entries(snapBefore.cheats)) st[k] = v;
      }
      console.error(e);
      toast('Error: ' + e.message, 'error');
      createBtn.disabled = false;
      planBtn.disabled = false;
      createBtn.textContent = 'Create room';
    }
  };
  function finish(id, summary, asPlanned) {
    m.close();
    if (asPlanned && opts.onPlanned) {
      toast(summary ? `${t('Added to planned')}: ${summary}` : 'Added to planned', 'info', 3400);
      opts.onPlanned(id);
    } else {
      if (summary) toast(`${t('Mystery roll')}: ${summary}`, 'info', 4500);
      onCreated(id);
    }
  }
  createBtn.addEventListener('click', () => doCreate(false));
  planBtn.addEventListener('click', () => doCreate(true));

  const autoBadge = () => el('span', { class: 'auto-badge hidden' }, 'Auto on create');
  const cutBadge = autoBadge();
  const layoutBadge = autoBadge();
  const modeBadge = autoBadge();
  const rulesBadge = autoBadge();

  const cutBody = el('div', {}, chaos.root, chaosDesc, square);
  const layoutBody = el('div', {}, order.root, box, boxHint);
  renderLayout();
  const modeBody = el('div', {}, rotation, flip, backBox, backInput);
  const rulesBody = el('div', {}, rulePresetBar, rulePresetDesc, lockRulesEl, restr);

  function syncAutoBadges() {
    const mystery = st.countMode === 'random' && st.randSecret;
    const setAuto = (badge, body, on) => {
      badge.classList.toggle('hidden', !on);
      body.classList.toggle('auto-dim', on);
    };
    setAuto(cutBadge, cutBody, mystery && st.rollCut);
    setAuto(layoutBadge, layoutBody, mystery && st.rollLayout);
    setAuto(modeBadge, modeBody, mystery && (st.rollRotation || st.rollFlip));
    setAuto(rulesBadge, rulesBody, mystery && st.rollRules);
    randRangeRow.classList.toggle('dim', !st.rollCount);
    renderAnalysis();
  }
  syncAutoBadges();

  const block = (title, ...c) => el('div', { class: 'cr-block' }, el('div', { class: 'cr-title' }, title), ...c);
  const blockWithHead = (title, badge, ...c) => el('div', { class: 'cr-block' },
    el('div', { class: 'cr-head' }, el('div', { class: 'cr-title' }, title), badge),
    ...c);

  const m = modal({
    title: 'New room', width: 1080, cls: 'create',
    onClose: () => { closed = true; pics.clear(); document.removeEventListener('paste', onPaste); cleanupVideo(); },
    body: el('div', { class: 'create-grid' },
      el('div', { class: 'create-left' }, poolBar, pics.root, wrap, sources, videoBar, cropHint, zoomRow, analysisBox),
      el('div', { class: 'create-right' },
        block('Name', nameIn),
        el('div', { class: 'cr-block' },
          el('div', { class: 'cr-head' }, el('div', { class: 'cr-title' }, 'Number of pieces'), countModeSeg),
          exactPane, randomPane, countInfo),
        blockWithHead('Helpers & rules', rulesBadge, rulesBody),
        blockWithHead('Cut: from regular to chaotic', cutBadge, cutBody),
        blockWithHead('Layout on the table', layoutBadge, layoutSeg, layoutHint, layoutBody),
        blockWithHead('Game mode', modeBadge, modeBody),
        block('Challenges', sticky, rot, platform.caps.hostLan ? anon : ''),
        block('Library & tags',
          el('div', { class: 'cr-lib-row' }, el('span', { class: 'field-label' }, 'Folder'), folderSel),
          el('div', { class: 'cr-lib-row ad-only' }, el('span', { class: 'field-label' }, 'Content rating'), ratingPicker.root),
          el('div', { class: 'cr-lib-row' }, el('span', { class: 'field-label' }, 'Tags'), tagEditor.root)),
        createActions)),
  });
  setCountMode(st.countMode);
  if (opts.together && galleryPool?.length > 1) {
    setMulti(true);
    pics.addItems(galleryPool);
  } else if (galleryPool && galleryPool.length > 1) {
    poolBar.classList.remove('hidden');
    poolBar.append(
      el('span', { class: 'pool-bar-lbl' }, el('span', { html: iconSvg('shuffle', 15) }), el('span', {}, `${t('Random picture pool')}: ${galleryPool.length}`)),
      el('button', { type: 'button', class: 'btn small', onclick: () => rollNow() }, 'Pick & preview one'),
      galleryPool.length <= MAX_PICTURES ? el('button', { type: 'button', class: 'btn small', onclick: () => { setMulti(true); pics.addItems(galleryPool); } }, 'All in one puzzle') : '',
    );
    setCountMode('random');
    showPoolMysteryState();
  } else if (galleryPool && galleryPool.length === 1) {
    loadGalleryItem(galleryPool[0]);
  } else if (initialFile) {
    loadFile(initialFile);
  }
}
