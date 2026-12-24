// The version without Electron (the same as inside Android): the page opens as an ordinary site
// and keeps everything in the browser. Run: electron test/web.mjs [image] [output folder] [--phone]
import { app, BrowserWindow, session } from 'electron';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.filter((a) => !a.startsWith('--')).slice(2);
const imgPath = args[0], outDir = args[1] || 'e2e-web';
const src = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src');
fs.mkdirSync(outDir, { recursive: true });
fs.rmSync(path.join(outDir, 'data'), { recursive: true, force: true });
app.setPath('userData', path.join(outDir, 'data'));
let errors = 0;
const check = (ok, text) => { if (!ok) errors++; console.log(`[web] ${ok ? '✓' : '✗'} ${text}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

// no top-level await: Electron does not start until this file has finished running
// the game plays music and sounds, but nobody should hear the tests: no sound server (Linux), muted elsewhere
Object.assign(process.env, { PULSE_SERVER: 'unix:/nonexistent', ALSA_CONFIG_PATH: '/dev/null' });
app.commandLine.appendSwitch('mute-audio');
app.whenReady().then(async () => {
const srv = http.createServer((q, r) => {
  const f = path.join(src, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(src) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/renderer/index.html`;
const phone = process.argv.includes('--phone');
const win = new BrowserWindow({ width: phone ? 412 : 1280, height: phone ? 860 : 800, show: true, webPreferences: { sandbox: true, contextIsolation: true, session: session.fromPartition('web-test') } });
win.webContents.on('console-message', (e) => { if (e.level === 'error') { errors++; console.log('[web] console:', e.message, e.sourceId, e.lineNumber); } });
const js = (code) => win.webContents.executeJavaScript(code, true);
const shot = async (n) => fs.writeFileSync(path.join(outDir, n + '.png'), (await win.webContents.capturePage()).toPNG());
const until = async (code, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(code)) return true; await sleep(100); } throw new Error('timed out: ' + code); };

try {
  await win.loadURL(url);
  await until(`!!window.__pr && !!document.querySelector('.lobby')`);
  check(await js(`!window.api`), 'the page works without Electron');
  // the first start asks for a name and a play style
  await until(`!!document.querySelector('.welcome .play-card')`);
  await sleep(300); await shot('w0-welcome');
  await js(`(() => { const m = document.querySelector('.welcome'); m.querySelector('input.input').value = 'Tester'; m.querySelectorAll('.play-card')[0].click(); m.querySelector('.modal-foot .primary').click(); })()`);
  await sleep(500);
  check(await js(`__pr.getProfile().name === 'Tester' && [...document.querySelectorAll('.lobby-head .f-ach, .lobby-head .f-quests')].every((x) => !x.offsetParent)`), 'the simple style leaves only puzzles');
  await js(`(async () => { const { updateProfile } = await import('./js/profile.js'); const { playOfStyle } = await import('../shared/play-style.js'); await updateProfile({ play: playOfStyle('full') }); })()`);
  await shot('w1-lobby');

  // create a room through the creation dialog
  const b64 = fs.readFileSync(imgPath).toString('base64');
  await js(`__pr.setSettings({ defaultCreateMode: 'exact' })`); // the dialog defaults to a random piece count
  await js(`__pr.lobby.openCreate()`);
  await sleep(300);
  await js(`(async () => { const u = Uint8Array.from(atob('${b64}'), (c) => c.charCodeAt(0));
    const input = document.querySelector('.modal input[type=file]'); const dt = new DataTransfer();
    dt.items.add(new File([u], 'Mountains.jpg', { type: 'image/jpeg' })); input.files = dt.files; input.dispatchEvent(new Event('change')); })()`);
  await until(`!document.querySelector('.cut-preview').classList.contains('hidden')`);
  await js(`(() => { const i = document.querySelector('.count-input'); i.value = 48; i.dispatchEvent(new Event('input')); })()`);
  await sleep(300);
  await shot('w2-create');
  await js(`document.querySelector('.modal .btn.primary.big').click()`);
  await until(`!!(window.__pr.game && window.__pr.game.art && document.querySelector('.hud-pill'))`, 40000);
  await sleep(1200);
  await shot('w3-room');
  const n = await js(`Object.keys(__pr.client.state.groups).length`);
  check(n === 48, `the room is open, pieces: ${n}`);
  check(await js(`__pr.client.isHost && !!__pr.client.localSession`), 'the game runs without a server');

  // join two neighbouring pieces, then check rotation, tables and undo
  await js(`(() => { const C = __pr.client, a = C.groupOfPiece(0), b = C.groupOfPiece(1);
    C.send({ t: 'place', items: [{ gid: b.id, table: 'main', x: a.x + 3, y: a.y + 2, rot: a.rot }], snap: true, release: true }); })()`);
  await until(`__pr.client.pieceGroup.get(0) === __pr.client.pieceGroup.get(1)`);
  check(true, 'pieces snap together');
  check(await js(`Object.values(__pr.client.state.stats.points || {}).reduce((a, b) => a + b, 0) >= 0 && !document.querySelector('.toast.error')`), 'no errors on screen');
  const made = await js(`__pr.client.request({ t: 'tableCreate', table: { name: 'Sky' } }, 'tableCreated')`);
  check(!!made?.id && await js(`__pr.client.state.tables.length === 2`), 'a mini-table is created');
  await js(`__pr.client.send({ t: 'options', patch: { rotation: true, flip: true } })`);
  await until(`__pr.client.options.rotation && __pr.client.options.flip`);
  const g5 = await js(`__pr.client.groupOfPiece(5).id`);
  await js(`__pr.game.rotate(['${g5}'], 1)`);
  await js(`__pr.game.flip(['${g5}'])`);
  await sleep(700);
  check(await js(`(() => { const g = __pr.client.group('${g5}'); return g.rot === 1 && g.flipped; })()`), 'rotation and flipping work');
  await js(`__pr.game.undo()`);
  await sleep(500);
  check(await js(`!__pr.client.group('${g5}').flipped`), 'undo works');
  if (phone) {
    // two fingers with a slight tremble slowly move apart: the zoom must follow in small steps, not freeze and jump
    const z = await js(`(async () => {
      const v = __pr.game.mainView, c = v.canvas, zooms = [];
      const fire = (type, d) => { const t = (d ? [-d / 2, d / 2] : []).map((x, i) => new Touch({ identifier: i + 1, target: c, clientX: 200 + x, clientY: 430 }));
        c.dispatchEvent(new TouchEvent(type, { touches: t, targetTouches: t, changedTouches: t, bubbles: true, cancelable: true })); };
      fire('touchstart', 120);
      for (let i = 1; i <= 120; i++) { await new Promise(requestAnimationFrame); fire('touchmove', 120 + i * 0.75 + Math.sin(i * 2.4) * 0.5); zooms.push(v.cam.zoom); }
      fire('touchend', 0);
      const steps = zooms.slice(1).map((q, i) => Math.abs(q / zooms[i] - 1) * 100);
      return { grown: zooms.at(-1) / zooms[0], moving: steps.filter((q) => q > 0.05).length };
    })()`);
    check(z.grown > 1.2 && z.moving >= 60, `two-finger zoom is smooth: x${z.grown.toFixed(2)}, ${z.moving} of 119 frames move`);
  }
  await js(`__pr.game.exit(true)`);
  await until(`!!document.querySelector('.room-card')`);
  await sleep(300);
  await shot('w4-lobby-after');
  if (phone) {
    const ui = await js(`(() => { const bar = document.querySelector('.lib-layout:not(.hidden) .lib-toolbar'); const card = document.querySelector('.room-card');
      const mids = [...bar.children].filter((e) => e.offsetWidth).map((e) => { const r = e.getBoundingClientRect(); return Math.round((r.top + r.bottom) / 24); });
      return { rows: new Set(mids).size, picture: card.querySelector('.room-thumb').offsetHeight / card.offsetHeight }; })()`);
    check(ui.rows === 2 && ui.picture > 0.5, `phone lobby: toolbar rows ${ui.rows}, picture ${Math.round(ui.picture * 100)}% of the card`);
    // the box must fit on the screen both closed and open
    const boxId = await js(`(async () => { const { platform } = await import('./js/platform.js'); const u = Uint8Array.from(atob('${b64}'), (c) => c.charCodeAt(0));
      return platform.createRoom({ name: 'Box', image: u, width: 1500, height: 1000, cols: 8, rows: 6, chaos: 1, options: { boxMode: true } }); })()`);
    await js(`__pr.lobby.onOpen('${boxId}')`);
    await until(`!!document.querySelector('.box-overlay:not(.hidden) .box-lid')`, 40000);
    await sleep(500);
    const inside = `[...document.querySelectorAll('.box-lid, .box-tray, .box-hint')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })`;
    const closed = await js(inside);
    await js(`document.querySelector('.box-lid').click()`);
    await sleep(1300);
    check(closed && await js(inside), 'the box fits on the phone screen, closed and open');
    await shot('w4-box');
    await js(`__pr.game.exit(true)`);
    await until(`!!document.querySelector('.room-card')`);
    await js(`import('./js/platform.js').then(({ platform }) => platform.deleteRoom('${boxId}'))`);
  }

  // quests and events in the profile window: real progress, every event with three tiers, nothing sticks out
  await js(`import('./js/profile-ui.js').then((m) => { m.openProfileModal({ initialTab: 'events' }); })`);
  await until(`!!document.querySelector('.ev-list .ev-card')`);
  const ev = await js(`(() => { const pane = document.querySelector('.prof-pane'); document.querySelectorAll('.ev-card:not(.open) .ev-head').forEach((b) => b.click());
    const cards = [...document.querySelectorAll('.ev-card')];
    return { quests: document.querySelectorAll('.quest-row').length, cards: cards.length, tiers: cards.every((c) => c.querySelectorAll('.ev-tier').length === 3), wide: pane.scrollWidth - pane.clientWidth }; })()`);
  check(ev.quests === 4 && ev.cards === 27 && ev.tiers && ev.wide <= 0, `quests ${ev.quests}, events ${ev.cards} with three tiers each, sideways overflow ${ev.wide}`);
  await shot('w4-events');
  // After Dark: not a word of it by default, everything after it is opened
  const adSeen = `(async () => { const m = await import('./js/profile-ui.js'); const seen = [];
    for (const tab of ['overview', 'events', 'achievements', 'customize']) { document.querySelectorAll('.modal-back').forEach((x) => x.remove()); m.openProfileModal({ initialTab: tab }); await new Promise((r) => setTimeout(r, 150));
      const box = [...document.querySelectorAll('.prof-pane')].pop(); if (/after dark|nsfw|18\\+/i.test(box.textContent + [...box.querySelectorAll('[data-tip]')].map((e) => e.dataset.tip).join(' '))) seen.push(tab); }
    return seen.join(); })()`;
  const adClosed = await js(adSeen);
  await js(`import('./js/profile.js').then((m) => { m.setAfterDark(true); })`);
  const adOpened = await js(adSeen);
  await js(`import('./js/profile.js').then((m) => { m.setAfterDark(false); })`);
  // pressing a category must not change the size of any button
  const moved = await js(`(async () => { const m = await import('./js/profile-ui.js'); document.querySelectorAll('.modal-back').forEach((x) => x.remove()); m.openProfileModal({ initialTab: 'achievements' }); await new Promise((r) => setTimeout(r, 400));
    const size = () => [...document.querySelectorAll('.ach-cats .chip')].map((b) => [b.offsetWidth, b.offsetTop, b.offsetLeft].join(':')).join(); const was = size(); let bad = 0;
    for (let i = 0; i < document.querySelectorAll('.ach-cats .chip').length; i++) { document.querySelectorAll('.ach-cats .chip')[i].click(); if (size() !== was) bad++; } return bad; })()`);
  check(moved === 0, `category buttons keep their place when pressed (moved: ${moved})`);
  check(adClosed === '' && adOpened === 'events,achievements,customize', `After Dark hidden by default (seen: "${adClosed}"), opened: ${adOpened}`);
  await js(`document.querySelector('.modal-head .icon-btn').click()`);

  // everything is still there after a page reload
  await win.webContents.reload();
  await until(`!!window.__pr && !!document.querySelector('.room-card')`);
  await js(`document.querySelector('.room-card').click()`);
  await until(`!!(window.__pr.game && window.__pr.game.art)`, 40000);
  check(await js(`Object.keys(__pr.client.state.groups).length === 47 && __pr.client.state.tables.length === 2`), 'progress survives a restart');
  await js(`__pr.game.exit(true)`);
  await until(`!!document.querySelector('.room-card')`);

  // gallery: the picture of the room is already there, a repeat is not added
  await js(`[...document.querySelectorAll('.lobby-mode-seg button')].at(-1).click()`);
  await until(`!!document.querySelector('.gal-empty button, .gal-card')`);
  await js(`document.querySelector('.gal-empty button')?.click()`); // the gallery hides already puzzled pictures at first
  await until(`!!document.querySelector('.gal-card')`);
  await sleep(300);
  await shot('w5-gallery');
  // while closed the lobby and the gallery show no ratings, downloads or online browser, and hide rated pictures without touching them
  const plain = `(async () => { const { platform } = await import('./js/platform.js'); const seen = [];
    const words = /all visible|nsfw|nsfl|booru|safe mode|rating|browse|find tags/i;
    const look = (where) => { const t = document.body.innerText + [...document.querySelectorAll('[data-tip]')].filter((e) => e.offsetParent).map((e) => e.dataset.tip).join(' '); if (words.test(t)) seen.push(where + ':' + t.match(words)[0]); };
    const mode = async (i) => { document.querySelectorAll('.lobby-mode-seg button')[i].click(); await new Promise((r) => setTimeout(r, 500)); };
    const id = (await platform.galleryList()).items[0].id; await platform.galleryUpdateMeta(id, { rating: 'nsfw' });
    await mode(0); look('puzzles'); await mode(1); look('gallery'); const cards = document.querySelectorAll('.gal-card').length;
    const kept = (await platform.galleryList()).items.length; await platform.galleryUpdateMeta(id, { rating: 'sfw' }); await mode(1);
    return { seen: seen.join(), cards, kept }; })()`;
  const shut = await js(plain);
  await js(`import('./js/profile.js').then((m) => { m.setAfterDark(true); })`);
  await sleep(500);
  const wide = await js(plain);
  await js(`import('./js/profile.js').then((m) => { m.setAfterDark(false); })`);
  await sleep(500);
  check(shut.seen === '' && shut.cards === 0 && shut.kept === 1, `closed: nothing rated or online on screen (${JSON.stringify(shut)})`);
  check(/puzzles/.test(wide.seen) && /gallery/.test(wide.seen) && wide.cards === 1, `opened: everything is back (${JSON.stringify(wide)})`);
  const dup = await js(`(async () => { const { platform } = await import('./js/platform.js'); const u = Uint8Array.from(atob('${b64}'), (c) => c.charCodeAt(0)); return platform.galleryImportBuffers([{ name: 'again.jpg', data: u.buffer }]); })()`);
  check(dup.duplicates === 1 && dup.added === 0, 'a repeated picture is not added');
  // an old puzzle that keeps its own picture: the menu offers to move it to the gallery only then, and only when opened
  const item = `[...document.querySelectorAll('.ctx-item')].find((x) => /Move to the gallery/.test(x.textContent))`;
  const menu = (id) => js(`(async () => { [...document.querySelectorAll('.room-card')].find((x) => (x.title === 'Old one') === ${id === ids.id}).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 60, clientY: 200 })); await new Promise((r) => setTimeout(r, 150)); return !!${item}; })()`);
  const closeMenu = () => js(`document.querySelectorAll('.ctx-menu').forEach((x) => x.remove())`);
  await js(`document.querySelectorAll('.lobby-mode-seg button')[0].click()`);
  const ids = await js(`(async () => { const { platform } = await import('./js/platform.js'); const u = Uint8Array.from(atob('${b64}' ), (c) => c.charCodeAt(0)); const old = new Uint8Array(u.length + 1); old.set(u);
    const linked = (await platform.listRooms())[0].id; const id = await platform.createRoom({ name: 'Old one', image: old.buffer, mime: 'image/jpeg', width: 600, height: 400, cols: 4, rows: 3, chaos: 2, style: 'classic', options: {}, meta: {} });
    __pr.lobby._setView({ status: "all" }); await __pr.lobby.refresh(); return { id, linked }; })()`);
  await sleep(400);
  const shutMenu = await menu(ids.id); await closeMenu();
  await js(`import('./js/profile.js').then((m) => { m.setAfterDark(true); })`); await sleep(500);
  const linkedMenu = await menu(ids.linked); await closeMenu();
  const oldMenu = await menu(ids.id); await shot('w6-menu');
  await js(`${item}.click()`); await sleep(500); await shot('w6-move');
  await js(`[...document.querySelectorAll('.modal-back button')].find((x) => x.textContent === 'Move').click()`); await sleep(1200);
  const after = await menu(ids.id); await closeMenu();
  const st = await js(`(async () => { const { platform } = await import('./js/platform.js'); const r = (await platform.listRooms()).find((x) => x.id === '${ids.id}'); const g = (await platform.galleryList()).items.find((x) => x.id === r.galleryId); return { used: g?.usedRoomIds?.includes(r.id), name: g?.name }; })()`);
  check(!shutMenu && !linkedMenu && oldMenu && !after, `"Move to the gallery" is offered only when needed (${[shutMenu, linkedMenu, oldMenu, after]})`);
  // a link pasted into the picture properties is kept by Save
  await js(`(async () => { const g = __pr.lobby.galleryView; await g.refresh(); g.openItemMetaModal(g.items.find((x) => x.name === 'Old one')); })()`); await sleep(300);
  const kept = await js(`(async () => { const { platform } = await import('./js/platform.js'); const link = 'https://danbooru.donmai.us/posts/123'; const m = [...document.querySelectorAll('.modal-back')].at(-1);
    m.querySelector('input[placeholder^="https://safebooru"]').value = link; [...m.querySelectorAll('.modal-foot button')].at(-1).click(); await new Promise((r) => setTimeout(r, 500));
    return (await platform.galleryList()).items.find((x) => x.name === 'Old one').source === link; })()`);
  // the switch for achievement pop-ups
  const pops = await js(`(async () => { const m = await import('./js/profile.js'); const n = () => document.querySelectorAll('.ach-toast').length; const out = [];
    for (const on of [false, true]) { await m.updateProfile({ play: { ...__pr.getProfile().play, pops: on } }); const was = n(); m.enqueueToast({ kind: 'more', count: 3, xp: 5 }); await new Promise((r) => setTimeout(r, 200)); out.push(n() - was); } return out.join(); })()`);
  check(pops === '0,1', `achievement pop-ups can be switched off (${pops})`);
  check(kept, 'the link to the post is saved with the picture');
  check(st.used && st.name === 'Old one', 'the picture of an old puzzle moved to the gallery');
  // a gallery card opens the picture, the puzzle is made from there
  await js(`document.querySelectorAll('.lobby-mode-seg .seg-btn')[1].click()`); await sleep(500);
  await js(`[...document.querySelectorAll('.gal-card')].find((x) => !x.querySelector('.blurred')).click()`);
  await until(`document.querySelector('.gal-viewer img.bb-lb-img')?.naturalWidth > 400 && !document.querySelector('.gal-viewer img.sized')`);
  await sleep(200); await shot('w7-viewer');
  const keys = await js(`(async () => { const press = (key) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); const z = () => document.querySelector('.bb-lb-readout').textContent;
    press('+'); press('e'); const zoomed = z(); press('0'); const back = z(); press('Escape'); return [zoomed, back, !!document.querySelector('.bb-lb'), !!document.querySelector('.modal-back')].join('|'); })()`);
  check(keys === '128% · 90°|100% · 0°|false|false', `the gallery viewer zooms, turns and closes (${keys})`);
  // the Big picture
  const big = await js(`(async () => { const { platform } = await import('./js/platform.js'); const m = await import('./js/profile.js'); const { startBig, addTiles } = await import('../shared/big-picture.js');
    const p = m.getProfile(); p.big.on = true; const item = (await platform.galleryList()).items.find((x) => x.rating === 'sfw' && !x.isVideo);
    startBig(p.big, item); addTiles(p.big, 40); await m.updateProfile({ big: p.big }); const { openProfileModal } = await import('./js/profile-ui.js'); openProfileModal({ initialTab: 'big' }); return p.big.cur.open; })()`);
  await until(`!!document.querySelector('.big-canvas')`); await sleep(1500); await shot('w8-big');
  await until(`__pr.getProfile().big.cur.seen === ${big}`);
  check(big >= 40, 'the Big picture opens its tiles');
  await js(`(async () => { const { platform } = await import('./js/platform.js'); const c = Object.assign(document.createElement('canvas'), { width: 320, height: 200 }), g = c.getContext('2d');
    const rec = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' }), parts = []; rec.ondataavailable = (e) => parts.push(e.data); rec.start();
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#c33' : '#36c'; g.fillRect(0, 0, 320, 200); await new Promise((r) => setTimeout(r, 50)); }
    await new Promise((r) => { rec.onstop = r; rec.stop(); }); await platform.galleryImportBuffers([{ name: 'clip.webm', data: await new Blob(parts).arrayBuffer() }], {});
    const { openGalleryViewer } = await import('./js/gallery-viewer.js'); openGalleryViewer({ items: (await platform.galleryList()).items.filter((x) => x.isVideo) }); })()`);
  await until(`(() => { const v = document.querySelector('.gal-viewer video'); return v && !v.paused && v.videoWidth === 320 && v.currentTime > 0; })()`);
  const back = await js(`__prBack() && !document.querySelector('.gal-viewer') && !!document.querySelector('.profile-modal')`);
  check(back, 'a video plays in the viewer, the Back button closes only the viewer');
  for (const [i, tab] of ['Play style', 'Overview'].entries()) { await js(`[...document.querySelectorAll('.profile-modal .set-tab')].find((x) => x.textContent.includes('${tab}')).click()`); await sleep(300); await shot('w9-' + i); }
  const prof = await js(`(async () => { const m = await import('./js/profile.js'); const { playOfStyle, playStyleOf } = await import('../shared/play-style.js'); const first = m.getProfile().id;
    await m.createProfile({ name: 'Second', avatarPreset: 'puzzle', play: playOfStyle('calm') }); const made = [m.getProfile().name, playStyleOf(m.getProfile().play), document.documentElement.className.includes('no-quests')];
    const second = m.getProfile().id; await m.switchProfile(first); await m.deleteProfile(second); return [...made, m.getProfile().id === first, m.getProfilesState().profiles.length].join(); })()`);
  check(prof === 'Second,calm,true,true,1', `profiles are created, switched and deleted (${prof})`);
  await js(`document.querySelector('.profile-modal .modal-head .icon-btn').click(); document.querySelectorAll('.lobby-mode-seg .seg-btn')[0].click()`); await sleep(500);
  await js(`[...document.querySelectorAll('.room-card')].find((x) => x.title === 'Old one').click()`);
  await until(`!!(window.__pr.game && window.__pr.game.art)`, 40000);
  check(await js(`Object.keys(__pr.client.state.groups).length === 12`), 'the moved puzzle still opens');

  // several pictures in one puzzle: two files and a video, together from the first click
  await js(`__pr.game.exit()`); await until(`!__pr.game && !!document.querySelector('.room-card')`); await sleep(400);
  await js(`__pr.lobby.openCreate()`); await sleep(300);
  await js(`(async () => { const dt = new DataTransfer(), pic = (w, h, c) => new Promise((r) => { const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = cv.getContext('2d');
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, c); gr.addColorStop(1, '#fff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = 'hsl(' + i * 40 + ' 70% 50%)'; g.beginPath(); g.arc((i * 97) % w, (i * 61) % h, 14 + i % 30, 0, 7); g.fill(); } cv.toBlob(r); });
    const { platform } = await import('./js/platform.js'); const clip = (await platform.galleryList()).items.find((x) => x.isVideo), v = await platform.galleryReadFile(clip.id);
    dt.items.add(new File([await pic(800, 500, '#c33')], 'red.png', { type: 'image/png' })); dt.items.add(new File([await pic(500, 800, '#36c')], 'blue.png', { type: 'image/png' })); dt.items.add(new File([v.data], 'clip.webm', { type: 'video/webm' }));
    const i = document.querySelector('.modal.create input[type=file]'); i.files = dt.files; i.dispatchEvent(new Event('change')); })()`);
  await until(`document.querySelectorAll('.pics-cell').length === 3 && !document.querySelector('.create-actions .primary').disabled`);
  await js(`(() => { const M = document.querySelector('.modal.create'); [...M.querySelectorAll('.seg-btn')].find((x) => x.textContent === 'Custom').click(); const c = M.querySelector('.count-input'); c.value = 36; c.dispatchEvent(new Event('input'));
    [...M.querySelectorAll('.seg-btn')].find((x) => x.textContent === 'Every picture on its own').click(); })()`);
  await sleep(300); await shot('w10-many');
  await js(`document.querySelector('.create-actions .primary').click()`);
  await until(`!!(window.__pr.game && window.__pr.game.art)`, 40000); await sleep(900); await shot('w11-many-table');
  const many = await js(`JSON.stringify([__pr.client.pictures, __pr.client.geo.count, __pr.client.progress(), __pr.client.state.puzzle.layout])`);
  check(/^\[3,(3\d|4\d),0,"parts"\]$/.test(many), `three pictures became one puzzle (${many})`);
  await js(`void __pr.game.mixLoose()`); await until(`[...document.querySelectorAll('.modal .btn')].some((x) => x.textContent === 'Mix')`); await js(`[...document.querySelectorAll('.modal .btn')].find((x) => x.textContent === 'Mix').click()`); await sleep(1900); await shot('w12-heap');
  check(await js(`(() => { const C = __pr.client, A = C.assembly; return Object.values(C.state.groups).every((g) => { const c = C.groupCenter(g); return Math.abs(c.x) < (A.x1 - A.x0) && Math.abs(c.y) < (A.x1 - A.x0); }); })()`), 'the button mixes everything in the middle');
  const solve = (part) => js(`(async () => { const G = __pr.game, C = __pr.client; for (let k = 0; k < 30; k++) for (const id of Object.keys(C.state.groups)) { const g = C.state.groups[id]; if (!g || C.geo.pieces[g.pieces[0]].part !== ${part}) continue;
      if (g.pieces.length === C.geo.parts[${part}].cols * C.geo.parts[${part}].rows) return true; G.applyPlace([{ gid: id, x: C.assembly.x0, y: C.assembly.y0 }], { snap: true }); await new Promise((r) => setTimeout(r, 12)); } return false; })()`);
  await solve(0); await sleep(700);
  check(await js(`__pr.client.picturesDone() === 1 && !__pr.client.solved && document.querySelector('.hud-pics')?.textContent === '1/3'`), 'a finished picture is counted'); await shot('w13-one-done');
  await solve(1); await solve(2);
  await until(`!!document.querySelector('.modal.complete')`, 15000); await sleep(400); await shot('w14-many-done');
  check(await js(`__pr.client.solved && __pr.client.progress() === 1`), 'the last picture completes the puzzle');

  // a random picture from the gallery by wishes, and the challenge modes
  await js(`document.querySelector('.modal.complete .icon-btn')?.click(); __pr.game.exit()`); await until(`!__pr.game && !!document.querySelector('.room-card')`); await sleep(400);
  await js(`(async () => { const { platform } = await import('./js/platform.js'); const it = (await platform.galleryList()).items; const red = it.find((x) => x.name.startsWith('red')); await platform.galleryUpdateMeta(red.id, { tags: ['ruby', 'gem'] }); })()`);
  await js(`__pr.lobby.openCreate()`); await sleep(300);
  await js(`[...document.querySelectorAll('.create-sources .btn')].find((x) => x.textContent === 'Random from the gallery').click()`);
  await until(`!!document.querySelector('.roll-modal .roll-stage img[src]')`);
  await js(`(() => { const i = document.querySelector('.roll-modal .roll-form input'); i.value = 'ruby'; i.dispatchEvent(new Event('input')); })()`);
  await until(`document.querySelector('.roll-count').textContent === 'Suitable pictures: 1' && document.querySelector('.roll-info').textContent.includes('ruby')`); await sleep(300); await shot('w15-gallery-roll');
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await sleep(300);
  check(await js(`!document.querySelector('.roll-modal') && !!document.querySelector('.modal.create')`), 'Escape closes only the top window');
  await js(`[...document.querySelectorAll('.create-sources .btn')].find((x) => x.textContent === 'Random from the gallery').click()`);
  await until(`document.querySelector('.roll-info')?.textContent.includes('ruby')`); // the wishes were kept
  await js(`document.querySelector('.roll-modal .roll-acts .primary').click()`);
  await until(`!document.querySelector('.modal.create .create-actions .primary').disabled`);
  await js(`(() => { const M = document.querySelector('.modal.create'); [...M.querySelectorAll('.seg-btn')].find((x) => x.textContent === 'Custom').click(); const c = M.querySelector('.count-input'); c.value = 24; c.dispatchEvent(new Event('input'));
    for (const n of ['Sticky', 'Rot']) [...M.querySelectorAll('.check.big')].find((x) => x.querySelector('span').firstChild.textContent === n).querySelector('input').click(); M.querySelector('.create-actions .primary').click(); })()`);
  await until(`!!(window.__pr.game && window.__pr.game.art)`, 40000); await sleep(700);
  const modes = await js(`(async () => { const C = __pr.client, G = __pr.game, w = (ms) => new Promise((r) => setTimeout(r, ms)), ids = Object.keys(C.state.groups).slice(0, 3), x = C.group(ids[2]).x;
    for (const id of ids) { const g = C.group(id); G.applyPlace([{ gid: id, x: g.x + 30, y: g.y }]); await w(60); }
    return [C.deck.pids.length, C.group(ids[2]).x === x, document.querySelector('.hud-sticky').textContent, C.options.rot].join(); })()`);
  check(modes === '2,true,2/2,true', `Sticky lets only two pieces move (${modes})`);
  await js(`(() => { const C = __pr.client; let i = 0; for (const g of Object.values(C.state.groups)) g.fresh = (i++ / 24) * 600000; C.state.stats.activeMs = 600000; __pr.game.sceneChanged(); __pr.game.mainView.fitAll(); })()`); await sleep(500); await shot('w16-rot');
} catch (e) { errors++; console.log('[web] FATAL', e); }
console.log(errors ? `[web] FAILED: ${errors}` : '[web] ALL OK');
srv.close();
app.exit(errors ? 1 : 0);
});
