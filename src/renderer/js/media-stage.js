// Full-screen stage for looking at one picture or video closely: zoom, pan, rotate, flip, previous / next.
// Shared by the online preview browser and the gallery viewer. The caller fills `mediaBox` and `sidebar`.

import { el } from './ui.js';
import { iconSvg } from './icons.js';

const VIDEO_CONTROLS_PX = 72; // the lower part of a video belongs to its own controls

/**
 * @param onStep  (delta) => void, previous / next
 * @param onZoom  (zoom) => void, after the zoom changes
 * @param onKey   (event) => boolean, extra keys; true when handled
 * @param onClose called once when the stage closes in any way
 */
export function openMediaStage({ onStep, onZoom = null, onKey = null, onClose = null, cls = '' }) {
  let zoom = 1, panX = 0, panY = 0, rotDeg = 0, flipX = 1, closed = false;

  const root = el('div', { class: 'bb-lb' + (cls ? ' ' + cls : '') });
  const stage = el('div', { class: 'bb-lb-stage' });
  const mediaBox = el('div', { class: 'bb-lb-media' });
  const spinner = el('div', { class: 'bb-lb-loading hidden' }, el('span', { class: 'bb-spin lg' }));
  const sidebar = el('div', { class: 'bb-lb-side' });
  const readoutEl = el('div', { class: 'bb-lb-readout', 'data-notr': '' }, '100% · 0°');
  const rotSlider = el('input', {
    type: 'range', class: 'bb-lb-rot-slider', min: -180, max: 180, step: 1, value: 0, 'data-tip': 'Free rotation angle',
    oninput: () => { rotDeg = Number(rotSlider.value) || 0; apply(); },
  });

  function apply() {
    mediaBox.style.transform = `translate3d(${panX.toFixed(1)}px, ${panY.toFixed(1)}px, 0) scale(${zoom.toFixed(4)}) rotate(${rotDeg}deg) scaleX(${flipX})`;
    const norm = Math.round((((rotDeg % 360) + 540) % 360) - 180);
    rotSlider.value = String(norm);
    readoutEl.textContent = `${Math.round(zoom * 100)}% · ${norm}°`;
  }
  function reset() { zoom = 1; panX = 0; panY = 0; rotDeg = 0; flipX = 1; apply(); }
  function zoomBy(factor, clientX = null, clientY = null) {
    const next = Math.max(0.2, Math.min(10, zoom * factor));
    if (next === zoom) return;
    if (clientX != null) {
      const r = stage.getBoundingClientRect();
      const cx = clientX - (r.left + r.width / 2), cy = clientY - (r.top + r.height / 2), ratio = next / zoom;
      panX = cx - (cx - panX) * ratio;
      panY = cy - (cy - panY) * ratio;
    }
    zoom = next;
    apply();
    onZoom?.(zoom);
  }
  const rotate = (deg) => { rotDeg += deg; apply(); };
  const flip = () => { flipX *= -1; apply(); };

  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomBy(Math.pow(1.0018, -Math.max(-240, Math.min(240, e.deltaY))), e.clientX, e.clientY);
  }, { passive: false });
  stage.addEventListener('dblclick', (e) => {
    if (e.target.closest('button, input, video, .bb-lb-bar')) return;
    if (Math.abs(zoom - 1) < 0.08 && Math.abs(panX) < 4 && Math.abs(panY) < 4) zoomBy(2.5, e.clientX, e.clientY);
    else { zoom = 1; panX = 0; panY = 0; apply(); }
  });

  // One pointer pans, two pinch. A tap on a video plays or pauses it.
  const pointers = new Map();
  let pinchDist = 0, pinchMid = null, tapVideo = null, moved = 0;
  const pair = () => { const [a, b] = [...pointers.values()]; return { dist: Math.hypot(b.x - a.x, b.y - a.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; };
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input, .bb-lb-bar, .gal-blur-veil')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const vid = e.target.tagName === 'VIDEO' ? e.target : null;
    if (vid && e.offsetY > vid.clientHeight - VIDEO_CONTROLS_PX) return;
    stage.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    tapVideo = pointers.size === 1 ? vid : null;
    moved = 0;
    stage.classList.add('grabbing');
    if (pointers.size === 2) ({ dist: pinchDist, mid: pinchMid } = pair());
  });
  stage.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    prev.x = e.clientX; prev.y = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 1) {
      if (tapVideo && moved < 6) return;
      panX += dx; panY += dy;
      apply();
    } else if (pointers.size === 2) {
      const { dist, mid } = pair();
      if (pinchMid) { panX += mid.x - pinchMid.x; panY += mid.y - pinchMid.y; }
      if (pinchDist > 0) zoomBy(dist / pinchDist, mid.x, mid.y);
      pinchDist = dist; pinchMid = mid;
    }
  });
  const endPointer = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && tapVideo && moved < 6) { if (tapVideo.paused) tapVideo.play().catch(() => {}); else tapVideo.pause(); }
    tapVideo = null;
    if (pointers.size < 2) { pinchDist = 0; pinchMid = null; }
    if (!pointers.size) stage.classList.remove('grabbing');
  };
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);

  const prevBtn = el('button', { type: 'button', class: 'bb-lb-nav prev', 'data-tip': 'Previous (←)', html: iconSvg('chevronLeft', 24), onclick: () => onStep(-1) });
  const nextBtn = el('button', { type: 'button', class: 'bb-lb-nav next', 'data-tip': 'Next (→)', html: iconSvg('chevron', 24), onclick: () => onStep(1) });
  const tool = (tip, icon, onclick) => el('button', { type: 'button', class: 'icon-btn', 'data-tip': tip, html: iconSvg(icon, 16), onclick });
  stage.append(mediaBox, spinner, prevBtn, nextBtn, el('div', { class: 'bb-lb-bar' },
    tool('Zoom out (-)', 'minus', () => zoomBy(0.78)),
    tool('Zoom in (+)', 'plus', () => zoomBy(1.28)),
    el('span', { class: 'bb-lb-sep' }),
    tool('Rotate left 90° (Q)', 'rotccw', () => rotate(-90)),
    rotSlider,
    tool('Rotate right 90° (E)', 'rotcw', () => rotate(90)),
    tool('Flip horizontally (H)', 'flip', flip),
    tool('Reset view (R / 0)', 'reset', reset),
    readoutEl));

  const KEYS = {
    ArrowLeft: () => onStep(-1), ArrowRight: () => onStep(1),
    '+': () => zoomBy(1.28), '=': () => zoomBy(1.28), '-': () => zoomBy(0.78), _: () => zoomBy(0.78),
    q: () => rotate(-90), '[': () => rotate(-90), e: () => rotate(90), ']': () => rotate(90),
    h: flip, r: reset, 0: reset,
  };
  const keydown = (e) => {
    // a window opened on top of the stage gets its own keys
    if ([...document.querySelectorAll('.modal-back')].at(-1)?.compareDocumentPosition(root) & Node.DOCUMENT_POSITION_PRECEDING) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) && e.target !== rotSlider) return;
    if (onKey?.(e)) { e.preventDefault(); return; }
    const fn = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (fn) { e.preventDefault(); fn(); }
  };
  // Capture on window fires before the document listener of the windows in ui.js
  window.addEventListener('keydown', keydown, true);

  function close() {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', keydown, true);
    root.remove();
    onClose?.();
  }
  root._close = close; // the Back button of the phone
  root.append(stage, sidebar);
  document.body.append(root);
  return { root, stage, mediaBox, spinner, sidebar, prevBtn, nextBtn, reset, close, get zoom() { return zoom; } };
}
