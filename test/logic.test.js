// Snapping, layout, profile, library and gallery logic: node test/logic.test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoomState, Room, parseJoinUrl, migrateState, sanitizeRoomBooru, lateBooruInfo, adoptFoundTags, linkPictures, countedBoorus } from '../src/shared/room-logic.js';
const OLD_CUT_SUM = 124300.56177488825; // checksum of the 0.8 cut (chaos 4)
import { planSheet, sanitizeParts, roomGeometry, progressOf } from '../src/shared/sheet.js';
import { generatePuzzle, rotPoint, rotateGroupAround, chooseGrid } from '../src/shared/geometry.js';
import { tunnelAsset, extractTunnelUrl } from '../src/main/tunnel.js';
import {
  RARITIES, ACH_CATEGORIES, ACHIEVEMENTS, ACH_MAP,
  AVATAR_PRESETS, FRAMES, BANNERS, TITLES, FRAME_MAP, BANNER_MAP, TITLE_MAP, ALL_AD_TAG_GROUPS, ART_TAG_GROUPS, ART_COMBOS,
  CARD_MAX_AVATAR_BYTES,
  achXp, xpToNextLevel, levelFromXp, isUnlocked, dateKey, prevDateKey, calcStreak,
  createProfile, migrateProfile, applyProfileEvent, reconcileWithRooms,
  buildProfileCard, sanitizeCard, upsertFriendFromCard,
  encodeFriendCode, decodeFriendCode, visibleAchievements, itemHidden,
} from '../src/shared/profile-logic.js';
import { ProfileStorage } from '../src/main/profile-storage.js';
import { Storage } from '../src/main/storage.js';
import {
  getProfileExportInfo, exportProfileArchive,
  inspectProfileArchive, importProfileArchive,
} from '../src/main/profile-archive.js';
import {
  ROOM_STATUSES, CONTENT_RATINGS, SORT_FIELDS, GROUP_MODES, SIZE_BUCKETS,
  sanitizeTag, sanitizeTags, sanitizeRoomMeta, sanitizeFolders,
  effectiveRoomStatus, isBlindRoom, pickRandomRoomPool, contentVisibility, parseSearchQuery,
  filterAndSortRooms, groupRooms, collectLibraryCounts, collectTagCounts,
  countActiveFilters, folderSubtreeIds, folderDisplayPath, reorderTreeNode, moveTreeNodeStep,
} from '../src/shared/library-logic.js';
import { DICT } from '../src/renderer/js/i18n-dict.js';
import { buildCurveData, pointInPiece } from '../src/renderer/js/curves.js';
import { SpatialHashGrid } from '../src/renderer/js/spatial-grid.js';
import { potpack, munkres, planSpread, planPack, planRepel } from '../src/renderer/js/sorting.js';
import { computeFaceTransform } from '../src/renderer/js/webgl.js';
import { CHEATS, RULE_PRESETS, matchRulePreset } from '../src/renderer/js/rules.js';
import { analyzeImageData, rollSmartPuzzle } from '../src/shared/image-analysis.js';
import { activeHoliday, gregorianEaster, holidaySchedule, holidayWindow, HOLIDAYS } from '../src/shared/holidays.js';
import { achHidden, isAfterDarkCode, shownItems } from '../src/shared/content-policy.js';
import { MORE_AD_ACHIEVEMENTS, MORE_AD_TAG_GROUPS, MORE_AD_COMBOS, AD_FUR_THEMES, AD_SETS, AD_THEMES } from '../src/shared/after-dark.js';
import { PLAY_FEATURES, PLAY_STYLES, playOfStyle, playStyleOf, shownResult } from '../src/shared/play-style.js';
import { BIG_NEXT, TILES_PER_LEVEL, bigTotal, tileOrder, addTiles, startBig, growBig } from '../src/shared/big-picture.js';
import { EXTRAS } from '../src/shared/extras.js';
import { rotLevel, aliasOf, modeCounts } from '../src/shared/room-modes.js';
import { galleryRollPool, drawItems } from '../src/shared/gallery-roll.js';
import { ROLL_PRESETS, ROLL_SKIPS, ROLL_QUALITY, ROLL_SHAPES, sanitizeRollData } from '../src/shared/board-roll.js';
import { TEXTURES } from '../src/renderer/js/backgrounds.js';
import { VOICES, FANFARES } from '../src/renderer/js/sound.js';
import { FINISH_FX } from '../src/renderer/js/finish-fx.js';
import { levelRewards, nextRewards, MAX_GOALS } from '../src/shared/profile-logic.js';
import { setLang, t } from '../src/renderer/js/i18n.js';
import { EVENT_TIERS, eventAchId, eventSeason } from '../src/shared/event-tiers.js';
import { NIGHT_QUESTS, nightQuest, questText, DAILY_QUESTS, WEEKLY_QUESTS, dailyQuests, weeklyQuest, questState, questWeek } from '../src/shared/quests.js';
import {
  parseImageMeta, parseSidecarText, sanitizeGalleryItem, sniffMime,
  filterAndSortGallery, collectGalleryCounts, detectMime, isVideoMime, isItemUntagged, needsTagLookup, setBooruInfo,
  sanitizeGalleryPacks, packSubtreeIds, packDisplayPath, INBOX_PACK_ID,
} from '../src/shared/gallery-logic.js';
import { GalleryStorage } from '../src/main/gallery-storage.js';
import { ThumbLoader } from '../src/renderer/js/thumb-loader.js';
import { APP_VERSION } from '../src/shared/version.js';
import { RoomHost, BACKPRESSURE_THRESHOLD } from '../src/main/host.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓', name); } catch (e) { console.error('  ✗', name); throw e; }
}

async function testAsync(name, fn) {
  try { await fn(); passed++; console.log('  ✓', name); } catch (e) { console.error('  ✗', name); throw e; }
}

function mkRoom(o = {}) {
  const s = createRoomState({
    id: 'r', name: 't', image: { file: 'x', width: 1000, height: 800, mime: 'image/jpeg' },
    cols: 10, rows: 8, chaos: 2, style: 'classic', seed: 'abc', ...o, options: { boxMode: true, rotation: !!o.rotation, ...(o.options || {}) },
  });
  return new Room(s);
}
const gOf = (R, pid) => R.s.groups[R.pieceGroup.get(pid)];
function putPiece(R, pid, cx, cy, table = 'main') {
  // place the piece so that its centre is at (cx,cy)
  const g = gOf(R, pid);
  const c = R.geo.pieces[pid].center;
  const [wx, wy] = rotPoint(g.rot, c.x, c.y);
  return { gid: g.id, table, x: cx - wx, y: cy - wy, rot: g.rot };
}

console.log('Geometry');
test('every chaos level generates and shared edges match', () => {
  for (let chaos = 0; chaos <= 4; chaos++) {
    const geo = generatePuzzle({ cols: 12, rows: 9, width: 1200, height: 900, seed: 's' + chaos, chaos, style: 'classic' });
    assert.equal(geo.pieces.length, 108);
    for (const p of geo.pieces) {
      assert.ok(p.outline.every(Number.isFinite));
      assert.equal((p.outline.length / 2 - 1) % 3, 0);
      // the right edge of a piece == the left edge of its neighbour (mirrored)
      if (p.c < 11) assert.equal(p.tabs[1], -geo.pieces[p.id + 1].tabs[3]);
      if (p.r < 8) assert.equal(p.tabs[2], -geo.pieces[p.id + 12].tabs[0]);
    }
  }
});
test('the same seed gives the same cut', () => {
  const a = generatePuzzle({ cols: 5, rows: 5, width: 500, height: 500, seed: 'x', chaos: 3 });
  const b = generatePuzzle({ cols: 5, rows: 5, width: 500, height: 500, seed: 'x', chaos: 3 });
  assert.deepEqual(a.pieces[7].outline, b.pieces[7].outline);
});
test('rotation around a point: 4 turns come back to the start', () => {
  let g = { x: 10, y: 20, rot: 0 };
  for (let i = 0; i < 4; i++) g = rotateGroupAround(g, 1, 100, 50);
  assert.ok(Math.abs(g.x - 10) < 1e-9 && Math.abs(g.y - 20) < 1e-9 && g.rot === 0);
});

console.log('Snapping');
test('neighbours snap together anywhere on the table', () => {
  const R = mkRoom();
  R.place('c', 'A', [putPiece(R, 0, 600, 500)]);
  const it = putPiece(R, 1, 600 + 100 + 6, 500 + 4); // right neighbour, slightly off
  const res = R.place('c', 'A', [it], { snap: true });
  assert.equal(res.snaps, 1);
  assert.equal(R.pieceGroup.get(0), R.pieceGroup.get(1));
});
test('pieces that are not neighbours do not snap', () => {
  const R = mkRoom();
  R.place('c', 'A', [putPiece(R, 0, 0, 0)]);
  const res = R.place('c', 'A', [putPiece(R, 5, 100, 0)], { snap: true });
  assert.equal(res.snaps, 0);
});
test('a piece put into a similar spot far from its neighbour does not snap', () => {
  const R = mkRoom();
  R.place('c', 'A', [putPiece(R, 0, 0, 0)]);
  const res = R.place('c', 'A', [putPiece(R, 1, 400, 300)], { snap: true });
  assert.equal(res.snaps, 0);
});
test('one or two overlapping pieces are not a pile yet: it snaps', () => {
  const R = mkRoom();
  R.place('c', 'A', [putPiece(R, 0, 0, 0)]);
  R.place('c', 'A', [putPiece(R, 40, 10, 5)]); // one unrelated piece on top of piece 0
  const res = R.place('c', 'A', [putPiece(R, 1, 100, 0)], { snap: true });
  assert.equal(res.snaps, 1, 'one piece on top does not prevent snapping');
});
test('a pile of 5 pieces on the neighbour: does not snap', () => {
  const R = mkRoom();
  R.place('c', 'A', [putPiece(R, 0, 0, 0)]);
  for (const [pid, dx] of [[40, 8], [41, 14], [42, 4], [43, 12]]) R.place('c', 'A', [putPiece(R, pid, dx, 6)]); // 4 on top + itself = 5
  const res = R.place('c', 'A', [putPiece(R, 1, 100, 0)], { snap: true });
  assert.equal(res.snaps, 0, 'no snapping inside a pile');
});
test('a piece put on a pile of 5 does not snap, on a single piece it does', () => {
  const R = mkRoom();
  R.place('c', 'A', [putPiece(R, 0, 0, 0)]);
  for (const pid of [40, 41, 42, 43]) R.place('c', 'A', [putPiece(R, pid, 105, 0)]); // where piece 1 is going to be put
  assert.equal(R.place('c', 'A', [putPiece(R, 1, 100, 0)], { snap: true }).snaps, 0);
  const R2 = mkRoom();
  R2.place('c', 'A', [putPiece(R2, 0, 0, 0)]);
  R2.place('c', 'A', [putPiece(R2, 40, 105, 0)]);
  assert.equal(R2.place('c', 'A', [putPiece(R2, 1, 100, 0)], { snap: true }).snaps, 1);
});
test('a piece slightly touching the neighbour with its edge does not prevent snapping', () => {
  const R = mkRoom();
  R.place('c', 'A', [putPiece(R, 0, 0, 0)]);
  R.place('c', 'A', [putPiece(R, 40, 175, 0)]); // covers about 20% of the place for piece 1
  const res = R.place('c', 'A', [putPiece(R, 1, 100, 0)], { snap: true });
  assert.equal(res.snaps, 1);
});
test('pieces lying nearby (not on top) do not prevent snapping', () => {
  const R = mkRoom();
  R.place('c', 'A', [putPiece(R, 0, 0, 0)]);
  R.place('c', 'A', [putPiece(R, 40, 100, 170)]); // near, but does not cover
  const res = R.place('c', 'A', [putPiece(R, 1, 100, 0)], { snap: true });
  assert.equal(res.snaps, 1);
});
test('filling a hole joins several groups at once', () => {
  const R = mkRoom();
  // 0 1 2
  // 10 11 12 - put 0,2,10,12 and 1 and 10.. then 11 in the centre
  for (const [pid, x, y] of [[0, 0, 0], [1, 100, 0], [2, 200, 0], [10, 0, 100], [12, 200, 100]]) {
    R.place('c', 'A', [putPiece(R, pid, x, y)], { snap: true });
  }
  const onMain = Object.values(R.s.groups).filter((g) => g.table === 'main');
  assert.equal(onMain.length, 1);
  const res = R.place('c', 'A', [putPiece(R, 11, 103, 98)], { snap: true });
  assert.equal(res.snaps, 1, 'the piece filled the hole between three neighbours');
});
test('different rotation does not snap, equal rotation does', () => {
  const R = mkRoom({ rotation: true });
  const g0 = gOf(R, 0), g1 = gOf(R, 1);
  g0.rot = 1; g1.rot = 2;
  R.place('c', 'A', [putPiece(R, 0, 0, 0)]);
  // at 90 degrees the right neighbour is below
  let res = R.place('c', 'A', [putPiece(R, 1, 0, 100)], { snap: true });
  assert.equal(res.snaps, 0);
  g1.rot = 1;
  res = R.place('c', 'A', [putPiece(R, 1, 0, 100)], { snap: true });
  assert.equal(res.snaps, 1);
});
test('a face-down piece does not snap', () => {
  const R = mkRoom();
  gOf(R, 1).flipped = true;
  R.place('c', 'A', [putPiece(R, 0, 0, 0)]);
  const res = R.place('c', 'A', [putPiece(R, 1, 100, 0)], { snap: true });
  assert.equal(res.snaps, 0);
});
test('pieces on different tables do not snap', () => {
  const R = mkRoom();
  const t = R.tableCreate({ name: 'x' });
  R.place('c', 'A', [putPiece(R, 0, 0, 0)]);
  const res = R.place('c', 'A', [putPiece(R, 1, 100, 0, t.id)], { snap: true });
  assert.equal(res.snaps, 0);
});
test('a locked group cannot be picked up, but pieces can snap to it', () => {
  const R = mkRoom();
  R.place('c', 'A', [putPiece(R, 0, 0, 0)]);
  R.setLocked('c', [gOf(R, 0).id], true);
  assert.deepEqual(R.grab('c', [gOf(R, 0).id]).ok, []);
  const res = R.place('c', 'A', [putPiece(R, 1, 100, 0)], { snap: true });
  assert.equal(res.snaps, 1);
  assert.equal(gOf(R, 1).locked, true);
});
test('a piece held by another player is blocked', () => {
  const R = mkRoom();
  const gid = gOf(R, 0).id;
  assert.deepEqual(R.grab('c1', [gid]).ok, [gid]);
  assert.deepEqual(R.grab('c2', [gid]).ok, []);
  R.release('c1');
  assert.deepEqual(R.grab('c2', [gid]).ok, [gid]);
});
test('pouring out and full assembly', () => {
  const R = mkRoom({ cols: 4, rows: 3, options: { noStacking: false } });
  R.pour(1000, 'main', 0, 0);
  assert.ok(Object.values(R.s.groups).every((g) => g.table === 'main'));
  // assemble in order on a free spot
  let done = false;
  for (let pid = 0; pid < 12; pid++) {
    const r = Math.floor(pid / 4), c = pid % 4;
    const res = R.place('c', 'A', [putPiece(R, pid, -400 + c * 250 + 125, -300 + r * 266.67 + 133.3)], { snap: true });
    done = done || res.completed;
  }
  assert.equal(Object.keys(R.s.groups).length, 1);
  assert.ok(done);
  assert.equal(R.progress(), 1);
});

console.log('Table and layout');
test('pieces do not leave the table', () => {
  const R = mkRoom();
  R.place('c', 'A', [putPiece(R, 0, 99999, -99999)]);
  const c = R.groupCenterWorld(gOf(R, 0));
  assert.ok(c.x <= R.s.board.x1 && c.y >= R.s.board.y0);
});
test('initial layout: all pieces on the table, outside the assembly area, no overlaps at 100%', () => {
  const s = createRoomState({ id: 'r', name: 't', image: { file: 'x', width: 1000, height: 800 }, cols: 25, rows: 20, chaos: 1, style: 'classic', seed: 'L', options: { order: 1 } });
  const R = new Room(s);
  const A = s.assembly, B = s.board;
  const cs = Object.values(s.groups).map((g) => R.groupCenterWorld(g));
  assert.equal(cs.length, 500);
  for (const c of cs) {
    assert.ok(c.x > B.x0 && c.x < B.x1 && c.y > B.y0 && c.y < B.y1, 'on the table');
    assert.ok(!(c.x > A.x0 && c.x < A.x1 && c.y > A.y0 && c.y < A.y1), 'outside the assembly area');
  }
  const minD = Math.min(...cs.slice(0, 200).flatMap((a, i) => cs.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
  assert.ok(minD > 40 * 1.05, 'no overlaps: ' + minD.toFixed(1));
});
test('2500 pieces fit too', () => {
  const s = createRoomState({ id: 'r', name: 't', image: { file: 'x', width: 3600, height: 3600 }, cols: 50, rows: 50, chaos: 1, style: 'classic', seed: 'L2', options: { order: 1 } });
  assert.ok(Object.values(s.groups).every((g) => g.table === 'main'));
});
test('with stacking allowed pieces snap inside a pile', () => {
  const R = mkRoom({ options: { noStacking: false } });
  R.place('c', 'A', [putPiece(R, 0, 0, 0)]);
  R.place('c', 'A', [putPiece(R, 40, 10, 5)]);
  assert.equal(R.place('c', 'A', [putPiece(R, 1, 100, 0)], { snap: true }).snaps, 1);
});

console.log('Exact piece count');
test('exactly N for ordinary numbers', () => {
  for (const [n, w, h] of [[100, 1600, 1000], [250, 1920, 1080], [1000, 800, 600], [72, 1000, 1000], [300, 1920, 1080], [2500, 400, 300], [500, 300, 2000]]) {
    const g = chooseGrid(n, w, h);
    assert.equal(g.cols * g.rows, g.count);
    assert.ok(g.exact, `${n} -> ${g.cols}x${g.rows}`);
    const pa = g.aspect / (g.cols / g.rows);
    assert.ok(pa >= 0.79 && pa <= 1.26);
  }
});
test('a prime number gives the nearest count with a hint', () => {
  const g = chooseGrid(997, 1600, 1000);
  assert.ok(!g.exact && Math.abs(g.count - 997) <= 60 && g.loss <= 0.15);
});

console.log('Join addresses');
test('IP and default port', () => {
  assert.equal(parseJoinUrl('26.12.34.56:47800'), 'ws://26.12.34.56:47800');
  assert.equal(parseJoinUrl('26.12.34.56', 47800), 'ws://26.12.34.56:47800');
  assert.equal(parseJoinUrl('192.168.1.5', 48000), 'ws://192.168.1.5:48000');
  assert.equal(parseJoinUrl('[::1]:47800'), 'ws://[::1]:47800');
  assert.equal(parseJoinUrl('[::1]', 47800), 'ws://[::1]:47800');
});
test('https:// and wss:// links (tunnels)', () => {
  assert.equal(parseJoinUrl('https://foo-bar.trycloudflare.com'), 'wss://foo-bar.trycloudflare.com');
  assert.equal(parseJoinUrl('https://foo-bar.trycloudflare.com/'), 'wss://foo-bar.trycloudflare.com');
  assert.equal(parseJoinUrl('wss://foo-bar.trycloudflare.com'), 'wss://foo-bar.trycloudflare.com');
  assert.equal(parseJoinUrl('wss://example.com:8443/room?k=1'), 'wss://example.com:8443/room?k=1');
  assert.equal(parseJoinUrl('http://example.com/ws'), 'ws://example.com/ws');
  assert.equal(parseJoinUrl('ws://26.12.34.56:47800'), 'ws://26.12.34.56:47800');
});
test('invalid addresses are rejected', () => {
  assert.equal(parseJoinUrl(''), null);
  assert.equal(parseJoinUrl('   '), null);
  assert.equal(parseJoinUrl('https://'), null);
  assert.equal(parseJoinUrl('foo bar'), null);
  assert.equal(parseJoinUrl('26.12.34.56:99999'), null);
});

console.log('Cloudflare Tunnel');
test('tunnelAsset picks the binary for the platform and architecture', () => {
  assert.deepEqual(tunnelAsset('win32', 'x64'), { asset: 'cloudflared-windows-amd64.exe', binName: 'cloudflared.exe', isTarGz: false });
  assert.deepEqual(tunnelAsset('win32', 'ia32'), { asset: 'cloudflared-windows-386.exe', binName: 'cloudflared.exe', isTarGz: false });
  assert.deepEqual(tunnelAsset('linux', 'x64'), { asset: 'cloudflared-linux-amd64', binName: 'cloudflared', isTarGz: false });
  assert.deepEqual(tunnelAsset('linux', 'arm64'), { asset: 'cloudflared-linux-arm64', binName: 'cloudflared', isTarGz: false });
  assert.deepEqual(tunnelAsset('darwin', 'arm64'), { asset: 'cloudflared-darwin-arm64.tgz', binName: 'cloudflared', isTarGz: true });
  assert.deepEqual(tunnelAsset('darwin', 'x64'), { asset: 'cloudflared-darwin-amd64.tgz', binName: 'cloudflared', isTarGz: true });
  assert.equal(tunnelAsset('freebsd', 'x64'), null);
});
test('extractTunnelUrl finds trycloudflare.com in cloudflared output', () => {
  const log = '2026-12-19T14:00:00Z INF |  https://Alpha-Beta-Gamma-42.trycloudflare.com  |';
  assert.equal(extractTunnelUrl(log), 'https://alpha-beta-gamma-42.trycloudflare.com');
  assert.equal(extractTunnelUrl('no url here'), null);
});

console.log('Profiles, achievements and friends');
test('profile catalogues are consistent and every unlock reference is valid', () => {
  const uniqueIds = (arr) => assert.equal(new Set(arr.map((x) => x.id)).size, arr.length);
  uniqueIds(ACHIEVEMENTS);
  uniqueIds(AVATAR_PRESETS);
  uniqueIds(FRAMES);
  uniqueIds(BANNERS);
  uniqueIds(TITLES);
  for (const a of ACHIEVEMENTS) {
    assert.ok(RARITIES[a.rarity], `unknown rarity ${a.rarity} in ${a.id}`);
    assert.ok(ACH_CATEGORIES.some((c) => c.id === a.cat), `unknown category ${a.cat} in ${a.id}`);
  }
  for (const item of [...FRAMES, ...BANNERS, ...TITLES, ...AVATAR_PRESETS]) {
    if (item.unlock?.type === 'ach') assert.ok(ACH_MAP[item.unlock.value], `broken achievement reference ${item.unlock.value}`);
    if (item.unlock?.type === 'level') assert.ok(item.unlock.value >= 1 && item.unlock.value <= 999);
  }
});

test('XP and levels: monotonic growth and limits', () => {
  const l1 = levelFromXp(0);
  assert.equal(l1.level, 1);
  assert.equal(l1.current, 0);
  assert.equal(l1.needed, xpToNextLevel(1));
  const l2 = levelFromXp(xpToNextLevel(1));
  assert.equal(l2.level, 2);
  assert.equal(l2.current, 0);
  assert.ok(xpToNextLevel(10) > xpToNextLevel(2));
  assert.ok(xpToNextLevel(999) > xpToNextLevel(100));
  const lmax = levelFromXp(1e9);
  assert.equal(lmax.level, 999);
  assert.equal(lmax.progress, 1);
});

test('snap and tick events and secret achievements', () => {
  const p = createProfile({ id: 'p_test1', name: 'Test' });
  const r1 = applyProfileEvent(p, { type: 'snap', n: 1, burst: 20, hour: 2, coop: true });
  const ids = r1.unlocked.map((a) => a.id);
  assert.ok(ids.includes('first_snap'));
  assert.ok(ids.includes('snap_burst_10'));
  assert.ok(ids.includes('snap_burst_20'));
  assert.ok(ids.includes('night_owl'));
  assert.ok(r1.xpGained > 0);
  assert.equal(p.stats.coopSnaps, 1);

  const r2 = applyProfileEvent(p, { type: 'snap', n: 1, hour: 6 });
  assert.ok(r2.unlocked.some((a) => a.id === 'early_bird'));

  // 36 ticks of 5 minutes = 3 hours in one day
  let unlockedTick = [];
  for (let i = 0; i < 36; i++) {
    unlockedTick.push(...applyProfileEvent(p, { type: 'tick', ms: 300000 }).unlocked.map((a) => a.id));
  }
  assert.ok(unlockedTick.includes('hours_1'));
  assert.ok(unlockedTick.includes('marathon_day'));
});

test('puzzle completion: achievements and no double credit for a room', () => {
  const p = createProfile({ id: 'p_test2' });
  const ev = {
    type: 'complete',
    roomId: 'room-1',
    pieces: 1000,
    rotation: true,
    flip: true,
    style: 'square',
    chaos: 4,
    fairPlay: true,
    coop: true,
    activeMs: 180000,
  };
  const r1 = applyProfileEvent(p, ev);
  const ids = new Set(r1.unlocked.map((a) => a.id));
  for (const expectId of [
    'puzzles_1', 'size_300', 'size_500', 'size_1000',
    'rot_puzzle', 'flip_puzzle', 'fair_play', 'square_puzzle', 'chaos_max',
    'fast_puzzle', 'coop_complete',
  ]) {
    assert.ok(ids.has(expectId), `expected achievement ${expectId}`);
  }
  assert.equal(p.stats.puzzlesCompleted, 1);
  assert.ok(isUnlocked(TITLE_MAP.thousand, p));

  // A repeated complete for the same room must not count twice
  const xpBefore = p.xp;
  const r2 = applyProfileEvent(p, ev);
  assert.equal(p.stats.puzzlesCompleted, 1);
  assert.equal(r2.xpGained, 0);
  assert.equal(p.xp, xpBefore);
});

test('meta achievements, boxes, tables, videos and rooms', () => {
  const p = createProfile({ id: 'p_test3' });
  applyProfileEvent(p, { type: 'tableCreate', n: 10 });
  applyProfileEvent(p, { type: 'roomCreate', n: 10 });
  applyProfileEvent(p, { type: 'videoExport' });
  applyProfileEvent(p, { type: 'coopPlayers', count: 4 });
  applyProfileEvent(p, { type: 'boxEmptied', pieces: 150 });
  assert.ok(!p.achievements.box_empty);
  applyProfileEvent(p, { type: 'boxEmptied', pieces: 300 });
  assert.ok(p.achievements.tables_10);
  assert.ok(p.achievements.rooms_10);
  assert.ok(p.achievements.video_export);
  assert.ok(p.achievements.coop_join);
  assert.ok(p.achievements.full_house);
  assert.ok(p.achievements.box_empty);
});

test('day streak and activity calendar', () => {
  const today = '2026-12-19';
  const d1 = prevDateKey(today);
  const d2 = prevDateKey(d1);
  const d5 = '2026-12-01';
  const daily = {
    [today]: { snaps: 5, activeMs: 0, puzzles: 0 },
    [d1]: { snaps: 0, activeMs: 90000, puzzles: 0 },
    [d2]: { snaps: 1, activeMs: 0, puzzles: 0 },
    [d5]: { snaps: 3, activeMs: 0, puzzles: 0 },
  };
  assert.deepEqual(calcStreak(daily, today), { current: 3, best: 3 });
  delete daily[today];
  assert.deepEqual(calcStreak(daily, today), { current: 2, best: 2 });
  delete daily[d1];
  assert.deepEqual(calcStreak(daily, today), { current: 0, best: 1 });
});

test('reconcileWithRooms carries room statistics over idempotently', () => {
  const p = createProfile({ id: 'p_rec' });
  const rooms = [
    { id: 'r1', pieces: 120, snaps: 80, activeMs: 600000, completedAt: Date.now(), rotation: true, style: 'classic', chaos: 2 },
    { id: 'r2', pieces: 60, snaps: 25, activeMs: 120000, completedAt: null },
  ];
  const a = reconcileWithRooms(p, rooms);
  assert.ok(a.changed);
  assert.equal(p.stats.snaps, 105);
  assert.equal(p.stats.puzzlesCompleted, 1);
  assert.equal(p.stats.roomsCreated, 2);
  assert.ok(p.achievements.snaps_100);
  const b = reconcileWithRooms(p, rooms);
  assert.equal(b.changed, false);
  assert.equal(p.stats.snaps, 105);
});

test('profile card, sanitizing and PR1: friend codes', () => {

  // Non-Latin names on purpose: friend codes must survive UTF-8
  const p1 = createProfile({ id: 'p_alice', name: 'Алиса', color: '#4da6ff', avatarPreset: 'fox' });
  p1.bio = 'I love 1000-piece puzzles';
  applyProfileEvent(p1, { type: 'snap', n: 1 });
  p1.showcase = ['first_snap', 'fake_id'];
  const validAv = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  const card = buildProfileCard(p1, validAv);
  assert.equal(card.avatarKind, 'custom');
  assert.deepEqual(card.showcase, ['first_snap']);

  // Sanitizing: a bad avatar and an unknown frame are dropped
  const bad = sanitizeCard({
    uid: 'p_bob',
    name: '  Bob  ',
    color: 'not-a-color',
    level: 9999,
    frame: 'hacked',
    banner: 'hacked',
    title: 'hacked',
    avatarKind: 'custom',
    avatarData: 'data:image/svg+xml;base64,PHN2Zz4=',
    showcase: ['first_snap', 'nope'],
  });
  assert.equal(bad.name, 'Bob');
  assert.equal(bad.level, 999);
  assert.equal(bad.frame, 'none');
  assert.equal(bad.avatarKind, 'preset');
  assert.equal(bad.avatarData, null);
  assert.deepEqual(bad.showcase, ['first_snap']);

  // An oversized avatar in a card is dropped
  const huge = sanitizeCard({ uid: 'p_big', avatarKind: 'custom', avatarData: 'data:image/png;base64,' + 'A'.repeat(CARD_MAX_AVATAR_BYTES + 10) });
  assert.equal(huge.avatarData, null);

  // Card code round trip + adding and updating a friend
  const code = encodeFriendCode(p1, '26.1.2.3:47800');
  assert.ok(code.startsWith('PR1:'));
  const decoded = decodeFriendCode(code);
  assert.equal(decoded.card.uid, 'p_alice');
  assert.equal(decoded.card.name, 'Алиса');
  assert.equal(decoded.address, '26.1.2.3:47800');
  assert.equal(decodeFriendCode('PR1:broken'), null);
  assert.equal(decodeFriendCode('hello'), null);

  const p2 = createProfile({ id: 'p_bob', name: 'Bob' });
  assert.equal(upsertFriendFromCard(p2, buildProfileCard(p2)), null); // you cannot add yourself
  const added = upsertFriendFromCard(p2, decoded.card, { address: decoded.address });
  assert.equal(added.added, true);
  assert.equal(p2.friends.length, 1);
  assert.equal(p2.friends[0].lastAddress, '26.1.2.3:47800');

  p1.name = 'Алиса-2';
  const upd = upsertFriendFromCard(p2, buildProfileCard(p1));
  assert.equal(upd.added, false);
  assert.equal(p2.friends[0].name, 'Алиса-2');
  assert.equal(p2.friends[0].lastAddress, '26.1.2.3:47800');
});

test('ProfileStorage: room isolation, rooms/ migration and avatars', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'puzzle-room-prof-'));
  try {
    // An old rooms/ folder with an old room must migrate into the first profile
    const legacyDir = path.join(tmp, 'rooms', 'old-room');
    fs.mkdirSync(legacyDir, { recursive: true });
    fs.writeFileSync(path.join(legacyDir, 'state.json'), '{"id":"old-room"}');

    const store = new ProfileStorage(tmp);
    const list1 = store.getState();
    assert.equal(list1.profiles.length, 1);
    const firstId = list1.activeId;
    assert.ok(fs.existsSync(path.join(store.activeRoomsDir(), 'old-room', 'state.json')));
    assert.ok(!fs.existsSync(path.join(tmp, 'rooms')));

    // The only profile cannot be deleted
    assert.throws(() => store.delete(firstId));

    // A second profile (active right away) has its own isolated rooms folder
    const st2 = store.create({ name: 'Second', color: '#52c480', avatarPreset: 'cat' });
    const p2Id = st2.activeId;
    assert.notEqual(p2Id, firstId);
    assert.notEqual(store.activeRoomsDir(), store.roomsDir(firstId));
    assert.ok(!fs.existsSync(path.join(store.activeRoomsDir(), 'old-room')));

    // Switching back and forth
    store.switchTo(firstId);
    assert.equal(store.getState().activeId, firstId);
    store.switchTo(p2Id);
    assert.equal(store.getState().activeId, p2Id);

    // Saving and deleting an avatar
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const withAv = store.saveAvatar(p2Id, png);
    assert.equal(withAv.avatar.kind, 'custom');
    assert.ok(withAv.avatarData.startsWith('data:image/png;base64,'));
    const noAv = store.saveAvatar(p2Id, null);
    assert.equal(noAv.avatar.kind, 'preset');

    // Deleting the second profile makes the first active and removes the second folder
    const dir2 = store.roomsDir(p2Id);
    store.delete(p2Id);
    assert.equal(store.getState().activeId, firstId);
    assert.ok(!fs.existsSync(dir2));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('profile export and import (.prprofile): full, partial, merge and validation', () => {
  const tmp1 = fs.mkdtempSync(path.join(os.tmpdir(), 'puzzle-room-exp-'));
  const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), 'puzzle-room-imp-'));
  try {
    const srcStore = new ProfileStorage(tmp1);
    const srcId = srcStore.getState().activeId;
    const p = srcStore.activeProfile();
    p.name = 'Master';
    p.bio = 'Собираю 1000 кусочков';
    p.color = '#4da6ff';
    p.frame = 'gold';
    p.banner = 'aurora_sky';
    p.title = 'collector';
    applyProfileEvent(p, { type: 'snap', n: 15 });
    p.showcase = ['first_snap'];

    // A friend with an avatar and an address
    const friendCard = sanitizeCard({
      uid: 'p_friend_1', name: 'Friend', color: '#52c480', level: 5,
      avatarKind: 'custom',
      avatarData: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=',
    });
    upsertFriendFromCard(p, friendCard, { address: '26.1.2.3:47800', note: 'On Fridays' });
    srcStore.saveProfile(p);

    // Custom PNG avatar
    const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const pngBuf = Buffer.from(pngBase64, 'base64');
    srcStore.saveAvatar(srcId, 'data:image/png;base64,' + pngBase64);

    // Two rooms with pictures, a back side, a thumbnail and a timelapse
    // (the bio and tags are non-Latin on purpose: the archive must keep UTF-8 intact)
    const jpgBuf = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]), Buffer.from('FAKEJPEGDATA123456')]);
    const backBuf = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]), Buffer.from('BACKSIDEDATA789')]);
    // Library folders and room metadata
    const curP = srcStore.activeProfile();
    curP.folders = [
      { id: 'f_nature', name: 'Nature', color: '#52c480', icon: 'image' },
      { id: 'f_space', name: 'Space', color: '#4da6ff', icon: 'sparkle' },
    ];
    srcStore.saveProfile(curP);
    const srcRooms = new Storage(srcStore.activeRoomsDir(), { direct: true });
    const r1 = srcRooms.create({
      name: 'Alps', mime: 'image/png', image: pngBuf, thumb: jpgBuf, backImage: backBuf,
      width: 800, height: 600, cols: 4, rows: 3, chaos: 1, style: 'classic',
      meta: { folderId: 'f_nature', status: 'onhold', tags: ['горы', 'зима'], rating: 'nsfw', pinned: true, note: 'Nice view' },
    });
    const r2 = srcRooms.create({
      name: 'Space', mime: 'image/jpeg', image: jpgBuf, thumb: jpgBuf,
      width: 640, height: 480, cols: 3, rows: 3, chaos: 2, style: 'square',
      meta: { folderId: 'f_space', status: 'planned', tags: ['звёзды'] },
    });
    fs.writeFileSync(srcRooms.timelinePath(r1), '{"t":1,"a":"snap"}\n{"t":2,"a":"snap"}\n');

    // Summary before the export
    const info = getProfileExportInfo(srcStore, srcId);
    assert.equal(info.profile.name, 'Master');
    assert.equal(info.profile.hasCustomAvatar, true);
    assert.equal(info.profile.friendsCount, 1);
    assert.equal(info.rooms.length, 2);
    const infoR1 = info.rooms.find((x) => x.id === r1);
    assert.equal(infoR1.hasTimeline, true);
    assert.ok(infoR1.thumb?.startsWith('data:image/jpeg;base64,'));

    // 1. Full export
    const fullArchive = path.join(tmp1, 'full.prprofile');
    const expRes = exportProfileArchive(srcStore, srcId, fullArchive, {
      appearance: true, progress: true, friends: true, rooms: true, timelines: true,
    });
    assert.equal(expRes.roomsCount, 2);
    assert.ok(expRes.size > 0);

    // Archive inspection
    const summary = inspectProfileArchive(fullArchive);
    assert.equal(summary.profile.name, 'Master');
    assert.equal(summary.profile.friendsCount, 1);
    assert.ok(summary.profile.avatarData?.startsWith('data:image/png;base64,'));
    assert.equal(summary.includes.appearance, true);
    assert.equal(summary.includes.progress, true);
    assert.equal(summary.includes.friends, true);
    assert.equal(summary.includes.rooms, true);
    assert.equal(summary.includes.timelines, true);
    assert.equal(summary.rooms.length, 2);
    assert.ok(summary.rooms[0].thumb?.startsWith('data:image/jpeg;base64,'));

    // 2. Import into a new storage as a new profile
    const dstStore = new ProfileStorage(tmp2);
    const impNew = importProfileArchive(dstStore, fullArchive, {
      mode: 'new', name: 'Master (moved)',
      appearance: true, progress: true, friends: true, rooms: true, timelines: true,
    });
    assert.equal(impNew.imported.mode, 'new');
    assert.equal(impNew.imported.roomsCount, 2);
    const importedProf = dstStore.activeProfile();
    assert.equal(importedProf.name, 'Master (moved)');
    assert.equal(importedProf.bio, 'Собираю 1000 кусочков');
    assert.equal(importedProf.frame, 'gold');
    assert.equal(importedProf.banner, 'aurora_sky');
    assert.equal(importedProf.avatar.kind, 'custom');
    assert.equal(dstStore.avatarDataUrl(importedProf), 'data:image/png;base64,' + pngBase64);
    assert.equal(importedProf.stats.snaps, 15);
    assert.ok(importedProf.achievements.first_snap);
    assert.equal(importedProf.friends.length, 1);
    assert.equal(importedProf.friends[0].lastAddress, '26.1.2.3:47800');
    assert.ok(importedProf.friends[0].avatarData?.startsWith('data:image/webp;base64,'));
    assert.equal(importedProf.folders.length, 2);
    assert.equal(importedProf.folders[0].id, 'f_nature');

    // Pictures, back side, metadata and timelapse of imported rooms match byte for byte
    const dstRooms = new Storage(dstStore.activeRoomsDir(), { direct: true });
    const dstList = dstRooms.list();
    assert.equal(dstList.length, 2);
    const dstR1State = dstRooms.loadState(r1);
    assert.equal(dstR1State.id, r1);
    assert.equal(dstR1State.meta.folderId, 'f_nature');
    assert.equal(dstR1State.meta.status, 'onhold');
    assert.equal(dstR1State.meta.rating, 'nsfw');
    assert.equal(dstR1State.meta.pinned, true);
    assert.deepEqual(dstR1State.meta.tags, ['горы', 'зима']);
    assert.equal(dstR1State.meta.note, 'Nice view');
    const dstR1Img = dstRooms.loadImage(dstR1State);
    assert.ok(dstR1Img.data.equals(pngBuf));
    assert.ok(dstR1Img.back.equals(backBuf));
    assert.equal(fs.readFileSync(dstRooms.timelinePath(r1), 'utf8'), '{"t":1,"a":"snap"}\n{"t":2,"a":"snap"}\n');

    // 3. Partial export: one room without timelapses, friends or progress
    const partialArchive = path.join(tmp1, 'partial.prprofile');
    const partExp = exportProfileArchive(srcStore, srcId, partialArchive, {
      appearance: true, progress: false, friends: false, rooms: true, roomIds: [r1], timelines: false,
    });
    assert.equal(partExp.roomsCount, 1);
    const partSum = inspectProfileArchive(partialArchive);
    assert.equal(partSum.includes.appearance, true);
    assert.equal(partSum.includes.progress, false);
    assert.equal(partSum.includes.friends, false);
    assert.equal(partSum.includes.rooms, true);
    assert.equal(partSum.includes.timelines, false);
    assert.equal(partSum.rooms.length, 1);
    assert.equal(partSum.rooms[0].id, r1);

    // 4. Merge into an existing profile: rooms with the same ID are not overwritten, XP and friends are not duplicated
    const mergeRes = importProfileArchive(dstStore, fullArchive, {
      mode: 'merge', targetProfileId: importedProf.id,
      appearance: false, progress: true, friends: true, rooms: true, roomIds: [r1], timelines: false,
    });
    assert.equal(mergeRes.imported.roomsCount, 1);
    assert.equal(dstRooms.list().length, 3); // r1, r2 and a copy of r1 with a new ID
    const afterMerge = dstStore.activeProfile();
    assert.equal(afterMerge.stats.snaps, 15); // idempotent
    assert.equal(afterMerge.friends.length, 1); // no duplicates
    assert.equal(afterMerge.folders.length, 2); // folders without duplicates

    // 5. A damaged file is rejected
    const badFile = path.join(tmp1, 'broken.prprofile');
    fs.writeFileSync(badFile, 'NOT_AN_ARCHIVE');
    assert.throws(() => inspectProfileArchive(badFile));
  } finally {
    fs.rmSync(tmp1, { recursive: true, force: true });
    fs.rmSync(tmp2, { recursive: true, force: true });
  }
});

test('library-logic: sanitizing metadata, tags (Gelbooru) and folders, effective status', () => {
  assert.equal(sanitizeTag('  ##Night   Sky\n'), 'night_sky');
  assert.equal(sanitizeTag('__blue___eyes__'), 'blue_eyes');
  assert.deepEqual(sanitizeTags('1girl blue_eyes  night_sky, 1girl'), ['1girl', 'blue_eyes', 'night_sky']);
  // Non-Latin on purpose: tags are deduplicated case-insensitively in any alphabet
  assert.deepEqual(sanitizeTags(['#Природа', 'природа', '  ', 'космос', 'КОСМОС']), ['природа', 'космос']);
  assert.equal(sanitizeTags(Array.from({ length: 40 }, (_, i) => `tag${i}`)).length, 30);

  const meta = sanitizeRoomMeta({
    status: 'invalid', rating: 'bad', folderId: 'bad id with spaces!',
    tags: ['#One', 'two words', 'one'], pinned: true, note: '  hello  ',
  });
  assert.equal(meta.status, 'auto');
  assert.equal(meta.rating, 'sfw');
  assert.equal(meta.folderId, null);
  assert.deepEqual(meta.tags, ['one', 'two_words']);
  assert.equal(meta.pinned, true);
  assert.equal(meta.note, 'hello');
  assert.equal('favorite' in meta, false);

  const folders = sanitizeFolders([
    { id: 'f1', name: 'Nature', color: '#52c480', icon: 'image' },
    { id: 'f1', name: 'Duplicate', color: '#000000', icon: 'star' },
    { id: 'f2', name: '   ', color: '#111111' },
    { id: 'f3', name: 'Art', color: 'not-hex', icon: 'unknown' },
  ]);
  assert.equal(folders.length, 2);
  assert.equal(folders[0].name, 'Nature');
  assert.equal(folders[1].color, '#e9a84c');
  assert.equal(folders[1].icon, 'folder');

  assert.equal(effectiveRoomStatus({ meta: { status: 'auto' }, progress: 0, snaps: 0, activeMs: 0 }), 'planned');
  assert.equal(effectiveRoomStatus({ meta: { status: 'auto' }, progress: 0.2 }), 'playing');
  assert.equal(effectiveRoomStatus({ meta: { status: 'auto' }, completedAt: 12345 }), 'completed');
  assert.equal(effectiveRoomStatus({ meta: { status: 'onhold' }, completedAt: 12345 }), 'onhold');
  assert.equal(effectiveRoomStatus({ meta: { status: 'dropped' }, progress: 0.5 }), 'dropped');
});

test('library-logic: NSFW/NSFL, safeMode, hidden counters and tags', () => {
  const folders = [{ id: 'f_art', name: 'Art', color: '#e9a84c', icon: 'star' }];
  const rooms = [
    { id: 'r1', name: 'Mountains', pieces: 200, progress: 0.4, lastPlayedAt: 100, meta: { rating: 'sfw', folderId: 'f_art', tags: ['mountains', 'art'] } },
    { id: 'r2', name: 'Erotica', pieces: 500, progress: 0, lastPlayedAt: 200, meta: { rating: 'nsfw', folderId: 'f_art', tags: ['art', 'secret18'] } },
    { id: 'r3', name: 'Gore', pieces: 1200, progress: 1, completedAt: 300, lastPlayedAt: 300, meta: { rating: 'nsfl', tags: ['horror'] } },
  ];

  assert.equal(contentVisibility(rooms[0], { safeMode: true }), 'show');
  assert.equal(contentVisibility(rooms[1], { nsfwMode: 'blur' }), 'blur');
  assert.equal(contentVisibility(rooms[1], { nsfwMode: 'hide' }), 'hide');
  assert.equal(contentVisibility(rooms[1], { nsfwMode: 'show', safeMode: true }), 'hide');
  assert.equal(contentVisibility(rooms[2], { nsflMode: 'show', safeMode: false }), 'show');

  // With NSFW/NSFL hidden or in safeMode, counters and the tag cloud do not reveal hidden rooms
  const safeCounts = collectLibraryCounts(rooms, { safeMode: true }, folders);
  assert.equal(safeCounts.status.all, 1);
  assert.equal(safeCounts.folder.f_art, 1);
  assert.equal(safeCounts.hiddenSensitive, 2);
  assert.equal(safeCounts.totalNsfw, 1);
  assert.equal(safeCounts.totalNsfl, 1);

  const safeTags = collectTagCounts(rooms, { safeMode: true }).map((x) => x.tag);
  assert.deepEqual(safeTags, ['art', 'mountains']);

  // Separate modes: NSFW is blurred (listed with _vis = 'blur'), NSFL is hidden
  const mixed = filterAndSortRooms(rooms, { nsfwMode: 'blur', nsflMode: 'hide', safeMode: false }, folders);
  assert.equal(mixed.length, 2);
  assert.equal(mixed.find((r) => r.id === 'r2')._vis, 'blur');
  assert.equal(mixed.find((r) => r.id === 'r1')._vis, 'show');
});

test('library-logic: Gelbooru-style search (tag, -exclude, ~or, *), filters, sorting and grouping', () => {
  const q = parseSearchQuery('  night_sky -winter ~cat* ~dog alps  ');
  assert.deepEqual(q, { incTerms: ['night_sky', 'alps'], orTerms: ['cat*', 'dog'], excTerms: ['winter'] });

  const folders = [
    { id: 'f1', name: 'Landscapes', color: '#52c480', icon: 'image' },
    { id: 'f2', name: 'Anime', color: '#b47cff', icon: 'sparkle' },
  ];
  const rooms = [
    { id: 'a', name: 'Alps', pieces: 80, progress: 0.5, lastPlayedAt: 100, createdAt: 10, activeMs: 5000, rotation: true, meta: { folderId: 'f1', tags: ['nature', 'high_mountains'], pinned: false, note: 'Switzerland' } },
    { id: 'b', name: 'Beach', pieces: 300, progress: 1, completedAt: 500, lastPlayedAt: 300, createdAt: 30, activeMs: 9000, flip: true, meta: { folderId: 'f1', tags: ['nature', 'winter'], pinned: true } },
    { id: 'c', name: 'Sakura', pieces: 1200, progress: 0, lastPlayedAt: 200, createdAt: 20, activeMs: 0, boxMode: true, meta: { folderId: 'f2', tags: ['anime', 'cat_ears'], status: 'planned' } },
  ];

  // Search by note + tag + -exclusion
  const resSearch = filterAndSortRooms(rooms, { search: 'switzerland nature -winter' }, folders);
  assert.deepEqual(resSearch.map((r) => r.id), ['a']);

  // Wildcard * and OR (~tag1 ~tag2)
  const resWild = filterAndSortRooms(rooms, { search: 'cat*' }, folders);
  assert.deepEqual(resWild.map((r) => r.id), ['c']);
  const resOrSearch = filterAndSortRooms(rooms, { search: '~winter ~cat*' }, folders);
  assert.deepEqual(resOrSearch.map((r) => r.id), ['b', 'c']);
  const resWildExc = filterAndSortRooms(rooms, { search: '-high_* -cat*' }, folders);
  assert.deepEqual(resWildExc.map((r) => r.id), ['b']);

  // Tags: AND vs OR
  const resAnd = filterAndSortRooms(rooms, { includeTags: ['nature', 'high_mountains'], tagMode: 'and' }, folders);
  assert.deepEqual(resAnd.map((r) => r.id), ['a']);
  const resOr = filterAndSortRooms(rooms, { includeTags: ['high_mountains', 'anime'], tagMode: 'or' }, folders);
  assert.deepEqual(resOr.map((r) => r.id), ['c', 'a']);

  // Sorting by name (asc): the pinned 'b' still comes before 'a' and 'c'
  const sortedName = filterAndSortRooms(rooms, { sortBy: 'name', sortDir: 'asc' }, folders);
  assert.deepEqual(sortedName.map((r) => r.id), ['b', 'a', 'c']);

  // Filter by size and modes + countActiveFilters
  const viewFilt = { sizeBucket: 'l', onlyBox: true };
  assert.equal(countActiveFilters(viewFilt), 2);
  const resSize = filterAndSortRooms(rooms, viewFilt, folders);
  assert.deepEqual(resSize.map((r) => r.id), ['c']);

  // Grouping by folder and by size
  const byFolder = groupRooms(sortedName, 'folder', folders);
  assert.deepEqual(byFolder.map((g) => g.key), ['f1', 'f2']);
  const bySize = groupRooms(sortedName, 'size', folders);
  assert.deepEqual(bySize.map((g) => g.key), ['l', 's', 'xs']);
});

test('Storage: metadata, batchUpdateMeta, clearFolder, and metadata kept on reset', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'puzzle-room-lib-'));
  try {
    const st = new Storage(tmp, { direct: true });
    const img = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const id1 = st.create({
      name: 'Puzzle 1', mime: 'image/jpeg', image: img, thumb: img,
      width: 400, height: 300, cols: 2, rows: 2, chaos: 0, style: 'classic',
      meta: { folderId: 'f_a', tags: ['forest'], rating: 'nsfw', status: 'planned', pinned: true, note: 'Later' },
    });
    const id2 = st.create({
      name: 'Puzzle 2', mime: 'image/jpeg', image: img, thumb: img,
      width: 400, height: 300, cols: 2, rows: 2, chaos: 0, style: 'classic',
      meta: { folderId: 'f_a', tags: ['sea'] },
    });

    // updateMeta with addTags / removeTags
    const upd = st.updateMeta(id1, { addTags: ['mountains', 'FOREST'], removeTags: ['forest'], pinned: true });
    assert.deepEqual(upd.tags, ['mountains']);
    assert.equal(upd.pinned, true);
    assert.equal(upd.rating, 'nsfw');

    // batchUpdateMeta
    const n = st.batchUpdateMeta([id1, id2], { addTags: ['collection'], status: 'onhold' });
    assert.equal(n, 2);
    assert.ok(st.loadState(id2).meta.tags.includes('collection'));
    assert.equal(st.loadState(id2).meta.status, 'onhold');

    // reset keeps metadata (folder, tags, rating, note)
    st.reset(id1);
    const afterReset = st.loadState(id1);
    assert.equal(afterReset.meta.folderId, 'f_a');
    assert.equal(afterReset.meta.rating, 'nsfw');
    assert.equal(afterReset.meta.pinned, true);
    assert.equal(afterReset.meta.note, 'Later');
    assert.deepEqual(afterReset.meta.tags, ['mountains', 'collection']);

    // clearFolder resets folderId in every room of the folder
    const cleared = st.clearFolder('f_a');
    assert.equal(cleared, 2);
    assert.equal(st.loadState(id1).meta.folderId, null);
    assert.equal(st.loadState(id2).meta.folderId, null);

    // Blind / noPreview rooms expose flags in Storage.list() and stay blurred until solved
    const idBlind = st.create({
      name: 'Blind puzzle', mime: 'image/jpeg', image: img, thumb: img,
      width: 400, height: 300, cols: 2, rows: 2, chaos: 0, style: 'classic',
      options: { noPreview: true, lockRules: true, mystery: true },
    });
    const listed = st.list();
    const blindItem = listed.find((r) => r.id === idBlind);
    assert.equal(blindItem.noPreview, true);
    assert.equal(blindItem.lockRules, true);
    assert.equal(blindItem.mystery, true);
    assert.equal(isBlindRoom(blindItem), true);
    assert.equal(isBlindRoom({ ...blindItem, progress: 1 }), false);
    assert.equal(isBlindRoom({ ...blindItem, completedAt: Date.now() }), false);
    assert.equal(isBlindRoom({ ...blindItem, noPreview: false }), false);
    const normalItem = listed.find((r) => r.id === id1);
    assert.equal(normalItem.noPreview, false);
    assert.equal(isBlindRoom(normalItem), false);

    // pickRandomRoomPool: prefers in-progress on 'all', respects status tabs and multi-select
    const poolSample = [
      { id: 'p1', progress: 0.3, snaps: 4, completedAt: null, meta: { status: 'auto' } },
      { id: 'p2', progress: 0.6, snaps: 9, completedAt: null, meta: { status: 'auto' } },
      { id: 'pl1', progress: 0, snaps: 0, completedAt: null, meta: { status: 'planned' } },
      { id: 'd1', progress: 1, snaps: 20, completedAt: Date.now(), meta: { status: 'auto' } },
    ];
    assert.deepEqual(pickRandomRoomPool(poolSample, { status: 'all' }).map((r) => r.id), ['p1', 'p2']);
    assert.deepEqual(pickRandomRoomPool(poolSample.slice(2), { status: 'all' }).map((r) => r.id), ['pl1']);
    assert.deepEqual(pickRandomRoomPool(poolSample, { status: 'planned' }).map((r) => r.id), ['p1', 'p2', 'pl1', 'd1']);
    assert.deepEqual(pickRandomRoomPool(poolSample, { status: 'all' }, new Set(['pl1', 'd1'])).map((r) => r.id), ['pl1', 'd1']);
    assert.deepEqual(pickRandomRoomPool([], { status: 'playing' }), []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('i18n dictionary: all entries [en, uk, ru], all achievements, cosmetics, and library labels translated', () => {
  const seen = new Set();
  for (const row of DICT) {
    assert.equal(row.length, 3, `invalid dictionary row: ${JSON.stringify(row)}`);
    assert.ok(row.every((s) => typeof s === 'string' && s.length > 0), `empty translation: ${JSON.stringify(row)}`);
    seen.add(row[0]);
  }
  const mustHave = [
    ...Object.values(RARITIES).map((x) => x.name),
    ...ACH_CATEGORIES.map((x) => x.name),
    ...ACHIEVEMENTS.filter((x) => !MORE_AD_ACHIEVEMENTS.some((m) => m.id === x.id)).flatMap((x) => [x.name, x.desc]),
    ...Object.values(AD_THEMES),
    ...NIGHT_QUESTS.map((x) => x.text),
    ...AVATAR_PRESETS.map((x) => x.name),
    ...FRAMES.map((x) => x.name),
    ...BANNERS.map((x) => x.name),
    ...TITLES.map((x) => x.name),
    ...HOLIDAYS.flatMap((x) => [x.name, x.subtitle]),
    ...[...DAILY_QUESTS.flat(), ...WEEKLY_QUESTS].map((x) => x.text),
    ...ROOM_STATUSES.flatMap((x) => [x.name, x.short]),
    ...CONTENT_RATINGS.flatMap((x) => [x.name, x.desc]),
    ...SORT_FIELDS.map((x) => x.name),
    ...GROUP_MODES.map((x) => x.name),
    ...SIZE_BUCKETS.map((x) => x.name),
    ...EXTRAS.map((x) => x.name),
    ...[...PLAY_FEATURES, ...PLAY_STYLES].flatMap((x) => [x.name, x.desc]),
    ...[...ROLL_PRESETS, ...ROLL_SKIPS].map((x) => x.name),
    ...[...BIG_NEXT, ...ROLL_QUALITY, ...ROLL_SHAPES].map(([, name]) => name),
  ];
  for (const s of mustHave) {
    assert.ok(seen.has(s), `missing translation in DICT: "${s}"`);
  }
  // these texts are put together from a pattern and theme names
  for (const lang of ['uk', 'ru']) {
    setLang(lang);
    for (const s of [...MORE_AD_ACHIEVEMENTS.flatMap((x) => [x.name, x.desc]), ...NIGHT_QUESTS.map(questText)]) {
      assert.ok(!/[a-z]{3,}/.test(t(s).replace('Booru', '').replace('After Dark', '')), `${lang}: "${s}" -> "${t(s)}"`);
    }
  }
  setLang('en');
});

test('play style: old profiles keep everything, hidden parts are counted but not reported', () => {
  const old = createProfile({ id: 'p1' });
  delete old.play; delete old.goals; delete old.big;
  const p = migrateProfile(old);
  assert.equal(playStyleOf(p.play), 'full');
  assert.equal(p.big.on, false, 'the Big picture is off by default');
  assert.deepEqual(p.goals, []);
  for (const x of PLAY_STYLES) assert.equal(playStyleOf(playOfStyle(x.id)), x.id);
  assert.equal(playStyleOf({ ...playOfStyle('simple'), ach: true }), 'custom');

  const quiet = createProfile({ id: 'p2', play: playOfStyle('simple') });
  const res = applyProfileEvent(quiet, { type: 'complete', roomId: 'r1', pieces: 500, activeMs: 3e6 });
  assert.ok(quiet.xp > 0 && Object.keys(quiet.achievements).length > 0, 'still counted');
  const seen = shownResult(res, quiet);
  assert.equal(seen.xpGained, 0);
  assert.equal(seen.leveledUp, false);
  assert.deepEqual([seen.unlocked, seen.quests, seen.holiday], [[], [], null]);
  assert.equal(migrateProfile(JSON.parse(JSON.stringify(quiet))).play.levels, false, 'survives saving');
});

test('rewards: levels list extras, nothing free is locked, goals are cleaned', () => {
  const free = createProfile({ id: 'p1' });
  assert.deepEqual(levelRewards(7, 8).filter((r) => r.type === 'table').map((r) => r.item.id), ['bamboo']);
  const next = nextRewards(free, 2);
  assert.equal(next.length, 2);
  assert.ok(next[0].level > 1 && next[0].xpLeft > 0 && next[1].xpLeft > next[0].xpLeft);
  const probe = { ...createProfile({ id: 'p3' }), xp: next[1].xpLeft };
  assert.equal(levelFromXp(probe.xp).level, next[1].level, 'the XP left leads exactly to that level');
  assert.ok(EXTRAS.every((x) => !isUnlocked(x, free)));
  // every reward is really made by the renderer, under the same name
  const made = { table: (id) => TEXTURES[id], sound: (id) => VOICES[id]?.[0], fanfare: (id) => FANFARES[id]?.[0], finish: (id) => FINISH_FX[id]?.[0] };
  for (const x of EXTRAS) assert.equal(made[x.kind](x.id), x.name, `${x.kind} ${x.id}`);
  const p = migrateProfile({ ...free, goals: ['nope', ...ACHIEVEMENTS.slice(0, 5).map((a) => a.id)] });
  assert.equal(p.goals.length, MAX_GOALS);
});

test('Big picture: pieces open tiles, the surplus waits, a finished picture goes to the album', () => {
  const p = createProfile({ id: 'p1', big: true });
  const done = (roomId, pieces, extra = {}) => applyProfileEvent(p, { type: 'complete', roomId, pieces, activeMs: 1e6, ...extra });
  const first = done('r1', 500);
  const levels = first.newLevel - first.oldLevel;
  assert.equal(first.big.tiles, 10 + levels * TILES_PER_LEVEL);
  assert.equal(p.big.bank, first.big.tiles, 'without a picture tiles wait');
  const n = p.big.bank;
  startBig(p.big, { id: 'g1', name: 'Sea', width: 1600, height: 900 }, { rnd: () => 0.5 });
  assert.equal(p.big.cur.open, n);
  assert.equal(p.big.bank, 0);
  const total = bigTotal(p.big.cur);
  assert.ok(total >= 80 && total <= 125, 'about a hundred tiles');
  assert.deepEqual([...tileOrder(p.big.cur)].sort((a, b) => a - b), Array.from({ length: total }, (_, i) => i));
  assert.deepEqual(tileOrder(p.big.cur), tileOrder(migrateProfile(JSON.parse(JSON.stringify(p))).big.cur));
  assert.equal(done('r1', 500).big, null, 'the same puzzle does not count twice');
  startBig(p.big, { id: 'g2', name: 'Hill', width: 900, height: 1600 });
  assert.equal(p.big.cur.open, n, 'tiles move to another picture');
  const last = addTiles(p.big, total + 7);
  assert.equal(last.done, true);
  assert.equal(p.big.album.length, 1);
  assert.equal(p.big.bank, last.banked);
  // small puzzles are saved up
  const small = createProfile({ id: 'p2', big: true });
  growBig(small.big, { pieces: 30 });
  assert.equal(growBig(small.big, { pieces: 20 }).tiles, 1);
  assert.equal(applyProfileEvent(createProfile({ id: 'p4' }), { type: 'complete', roomId: 'r', pieces: 900 }).big, null, 'off by default');
});

// ---------- cut: tabs of neighbouring pieces never overlap at any chaos level ----------
function rasterOverlap(g, W, H) {
  const cnt = new Uint8Array(W * H);
  for (const pc of g.pieces) {
    const o = pc.outline, P = [[o[0], o[1]]];
    for (let i = 2; i + 5 < o.length + 0; i += 6) {
      const p0 = P[P.length - 1];
      for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t;
        P.push([u*u*u*p0[0] + 3*u*u*t*o[i] + 3*u*t*t*o[i+2] + t*t*t*o[i+4], u*u*u*p0[1] + 3*u*u*t*o[i+1] + 3*u*t*t*o[i+3] + t*t*t*o[i+5]]); }
    }
    for (let y = Math.max(0, Math.floor(pc.bbox.y0)); y <= Math.min(H - 1, Math.ceil(pc.bbox.y1)); y++) {
      const yy = y + 0.5, xs = [];
      for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[1] <= yy) !== (b[1] <= yy)) xs.push(a[0] + (yy - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(W - 1, Math.floor(xs[k + 1] - 0.5)); x++) cnt[y * W + x]++;
    }
  }
  let over = 0; for (const v of cnt) if (v > 1) over++;
  return over;
}
test('cut: fractional chaos up to 6, tabs do not overlap', () => {
  for (const chaos of [0, 2.5, 4, 5.3, 6]) for (const seed of ['a', 'b', 'c']) {
    const g = generatePuzzle({ cols: 10, rows: 8, width: 600, height: 480, seed, chaos, cutV: 2 });
    assert.equal(rasterOverlap(g, 600, 480), 0, `chaos ${chaos}, cut ${seed}: pieces overlap`);
  }
});
test('cut: old rooms (without cutV) are cut as before', () => {
  const g = generatePuzzle({ cols: 4, rows: 3, width: 400, height: 300, seed: 'old', chaos: 4 });
  const sum = g.pieces.reduce((a, p) => a + p.outline.reduce((x, v) => x + v, 0), 0);
  assert.ok(Math.abs(sum - OLD_CUT_SUM) < 1e-6, 'the cut of an old room changed: ' + sum);
});

console.log('Curves, SpatialHashGrid, Sorting, FaceTransform & Host Networking');

test('curves: buildCurveData + pointInPiece matches polygon interior across chaos levels 0..6', () => {
  for (const chaos of [0, 2, 4, 6]) {
    const geo = generatePuzzle({ cols: 5, rows: 4, width: 500, height: 400, seed: 'curve-' + chaos, chaos, cutV: 2 });
    const cd = buildCurveData(geo);
    assert.equal(cd.pieceCount, 20);
    assert.ok(cd.curveCount > 20 * 4 && cd.curveCount <= 20 * 24);
    for (const p of geo.pieces) {
      // Piece core center must be inside
      assert.equal(pointInPiece(cd, p.id, p.center.x, p.center.y), true, `center outside for chaos=${chaos} pid=${p.id}`);
      // Far outside point must be false
      assert.equal(pointInPiece(cd, p.id, p.bbox.x0 - 10, p.bbox.y0 - 10), false);
      // Conservative safe interior box must be strictly inside the piece at all 4 corners + center
      const ix0 = cd.innerBoxes[p.id * 4], ix1 = cd.innerBoxes[p.id * 4 + 1];
      const iy0 = cd.innerBoxes[p.id * 4 + 2], iy1 = cd.innerBoxes[p.id * 4 + 3];
      if (ix1 > ix0 && iy1 > iy0) {
        const eps = 1e-3;
        for (const [qx, qy] of [
          [ix0 + eps, iy0 + eps], [ix1 - eps, iy0 + eps],
          [ix0 + eps, iy1 - eps], [ix1 - eps, iy1 - eps],
          [(ix0 + ix1) * 0.5, (iy0 + iy1) * 0.5],
        ]) {
          assert.equal(pointInPiece(cd, p.id, qx, qy), true, `innerBox point outside for chaos=${chaos} pid=${p.id}`);
        }
      }
    }
    // Every interior image pixel (away from border seams) must hit exactly 1 piece
    let exactHits = 0, totalSamples = 0;
    for (let y = 17; y < 390; y += 23) {
      for (let x = 19; x < 490; x += 29) {
        let hits = 0;
        for (let pid = 0; pid < geo.pieces.length; pid++) {
          if (pointInPiece(cd, pid, x, y)) hits++;
        }
        totalSamples++;
        if (hits === 1) exactHits++;
      }
    }
    assert.ok(exactHits / totalSamples > 0.98, `chaos=${chaos}: ${exactHits}/${totalSamples} exact single-piece hits`);
  }
});

test('SpatialHashGrid: O(1) point and rect queries with negative coordinates and Z ordering', () => {
  const grid = new SpatialHashGrid(100);
  const groups = [
    { id: 'g1', z: 1, box: { x0: -250, y0: -180, x1: -120, y1: -80 } },
    { id: 'g2', z: 2, box: { x0: -160, y0: -130, x1: -40, y1: -30 } },
    { id: 'g3', z: 3, box: { x0: 400, y0: 400, x1: 520, y1: 520 } },
  ];
  grid.rebuild(groups, (g) => g.box, 1);
  const pt = grid.queryPoint(-150, -100);
  assert.ok(pt && pt.length === 2);
  assert.equal(pt[0].id, 'g1');
  assert.equal(pt[1].id, 'g2');
  assert.equal(grid.queryPoint(200, 200), null);
  const rect = grid.queryRect(-300, -200, 0, 0);
  assert.equal(rect.size, 2);
  assert.ok(rect.has(groups[0]) && rect.has(groups[1]) && !rect.has(groups[2]));
});

test('sorting: potpack packs mixed rectangles without overlap', () => {
  const boxes = [
    { w: 3, h: 2 }, { w: 2, h: 3 }, { w: 2, h: 2 },
    { w: 1, h: 1 }, { w: 1, h: 1 }, { w: 1, h: 1 }, { w: 1, h: 1 },
  ];
  const res = potpack(boxes, 5);
  assert.ok(res.w >= 3 && res.h >= 3 && res.fill > 0.5);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const ovX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const ovY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      assert.ok(ovX <= 0 || ovY <= 0, `potpack overlap between ${i} and ${j}`);
    }
  }
});

test('sorting: munkres solves exact minimum-weight assignment', () => {
  const cost = [
    [10, 2, 8, 9],
    [3, 9, 7, 1],
    [4, 8, 1, 6],
  ];
  const assign = munkres(cost);
  assert.deepEqual([...assign], [1, 3, 2]); // total cost = 2 + 1 + 1 = 4 (global optimum)
});

test('sorting: planSpread, planPack, and planRepel produce valid non-overlapping board positions', () => {
  const R = mkRoom({ cols: 6, rows: 5 });
  R.pour(30, 'main', 0, 0);
  const C = {
    geo: R.geo,
    board: R.s.board,
    state: R.s,
    groupWorldBox: (g) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const pid of g.pieces) {
        const b = R.geo.pieces[pid].bbox;
        if (b.x0 < x0) x0 = b.x0; if (b.y0 < y0) y0 = b.y0;
        if (b.x1 > x1) x1 = b.x1; if (b.y1 > y1) y1 = b.y1;
      }
      return { x0: g.x + x0, y0: g.y + y0, x1: g.x + x1, y1: g.y + y1 };
    },
    groupCenter: (g) => R.groupCenterWorld(g),
  };
  const gs = Object.values(R.s.groups).slice(0, 12);
  const spread = planSpread(C, gs);
  assert.equal(spread.length, 12);
  assert.ok(spread.every((it) => Number.isFinite(it.x) && Number.isFinite(it.y)));
  const packed = planPack(C, gs);
  assert.equal(packed.length, 12);
  const repelled = planRepel(C, gs, 'test-repel');
  assert.equal(repelled.length, 12);
});

test('webgl: computeFaceTransform handles mirror, fit modes, and 90-deg rotations', () => {
  const def = computeFaceTransform(1000, 800, 1000, 800, { fit: 'stretch', rot: 0, mirror: true });
  assert.equal(def.pad, 0);
  // (0, 0) -> (1, 0) when mirrored
  const [a, b, c, d, e, f] = def.xf;
  assert.ok(Math.abs(a * 0 + b * 0 + c - 1) < 1e-6);
  assert.ok(Math.abs(d * 0 + e * 0 + f - 0) < 1e-6);
  const padXf = computeFaceTransform(1000, 500, 500, 500, { fit: 'pad', rot: 1, mirror: true });
  assert.equal(padXf.pad, 1);
  // Center (0.5, 0.5) always maps to (0.5, 0.5)
  const cx = padXf.xf[0] * 0.5 + padXf.xf[1] * 0.5 + padXf.xf[2];
  const cy = padXf.xf[3] * 0.5 + padXf.xf[4] * 0.5 + padXf.xf[5];
  assert.ok(Math.abs(cx - 0.5) < 1e-6 && Math.abs(cy - 0.5) < 1e-6);
});

test('room-logic: vertical-axis mirror flip swaps 90/270 deg rotations and preserves 0/180', () => {
  const R = mkRoom({ rotation: true, options: { flip: true } });
  R.pour(4, 'main', 0, 0);
  const gs = Object.values(R.s.groups).filter((g) => g.table === 'main');
  gs[0].rot = 0; gs[0].flipped = false;
  gs[1].rot = 1; gs[1].flipped = false;
  gs[2].rot = 2; gs[2].flipped = false;
  gs[3].rot = 3; gs[3].flipped = false;
  R.flip('c1', gs.map((g) => g.id), { mirror: true });
  assert.equal(gs[0].rot, 0);
  assert.equal(gs[1].rot, 3);
  assert.equal(gs[2].rot, 2);
  assert.equal(gs[3].rot, 1);
  assert.ok(gs.every((g) => g.flipped));
});

test('room-logic: migrateState normalizes legacy Russian default table names to English', () => {
  const s = createRoomState({
    id: 'mig', name: 'M', image: { file: 'x.jpg', width: 400, height: 300, mime: 'image/jpeg' },
    cols: 2, rows: 2, chaos: 0, style: 'classic', seed: 'm',
  });
  // Names as saved by old Russian-language versions: migration must recognise them
  s.tables[0].name = 'Главный стол';
  s.tables.push(
    { id: 't1', parent: 'main', name: 'Мини-стол 1', color: '#4a7bd0', marker: 'none' },
    { id: 't2', parent: 'main', name: 'Мини стол 2', color: '#4a7bd0', marker: 'none' },
    { id: 't3', parent: 'main', name: 'Края и углы', color: '#e0a030', marker: 'edge' },
    { id: 't4', parent: 'main', name: 'Карман · Alice', color: '#a68836', marker: 'none', pocket: 'Alice' },
  );
  migrateState(s);
  assert.equal(s.tables[0].name, 'Main table');
  assert.equal(s.tables[1].name, 'Mini-table 1');
  assert.equal(s.tables[2].name, 'Mini-table 2');
  assert.equal(s.tables[3].name, 'Edges and corners');
  assert.equal(s.tables[4].name, 'Pocket · Alice');
});

test('RoomHost: 50Hz coalescing, backpressure queueing, targeted position_correction, and revertClient', () => {
  const state = createRoomState({
    id: 'net-test', name: 'Net', image: { file: 'x.jpg', width: 600, height: 400, mime: 'image/jpeg' },
    cols: 3, rows: 2, chaos: 1, style: 'classic', seed: 'net', options: { order: 1 },
  });
  const host = new RoomHost({ state, image: { mime: 'image/jpeg', data: Buffer.from([1, 2, 3]) } });
  try {
    const mkClient = (id, local, bufferedAmount = 0) => {
      const sent = [];
      const ws = { readyState: 1, bufferedAmount, send: (s) => sent.push(JSON.parse(s)), close: () => {}, ping: () => {}, terminate: () => {} };
      const c = { id, ws, local, name: id, color: '#ffffff', ready: true, bulk: 0, streams: [], pendingDrags: new Map(), pendingCursors: new Map() };
      host.clients.set(id, c);
      return { c, sent };
    };
    const a = mkClient('c1', true, 0);
    const b = mkClient('c2', false, 0);
    const slow = mkClient('c3', false, BACKPRESSURE_THRESHOLD + 1024);

    const g0 = Object.values(host.room.s.groups)[0];
    const origX = g0.x;

    // Coalescing: 5 drags overwrite to latest single broadcast on flush
    for (let i = 1; i <= 5; i++) {
      host.handle(a.c, { t: 'drag', table: 'main', poses: [[g0.id, i * 10, 20, 0]] });
    }
    assert.equal(b.sent.length, 0);
    host.flushCoalesced();
    assert.equal(b.sent.length, 1);
    assert.equal(b.sent[0].t, 'drag');
    assert.equal(b.sent[0].poses[0][1], 50);
    // Slow client queued instead of pushing to congested socket
    assert.equal(slow.sent.length, 0);
    assert.equal(slow.c.pendingDrags.size, 1);
    // Once buffer drains, drainBackpressure delivers latest pose
    slow.c.ws.bufferedAmount = 0;
    host.drainBackpressure();
    assert.equal(slow.sent.length, 1);
    assert.equal(slow.sent[0].poses[0][1], 50);

    // Targeted position_correction when client tries to move a group held by another player
    host.room.grab('c1', [g0.id]);
    b.sent.length = 0;
    host.handle(b.c, { t: 'place', items: [{ gid: g0.id, x: origX + 999, y: g0.y }] });
    const corr = b.sent.find((m) => m.t === 'position_correction');
    assert.ok(corr && corr.groups.length === 1 && corr.groups[0].id === g0.id);
    host.room.release('c1');

    // Guest moves piece, then host reverts recent guest moves
    host.handle(b.c, { t: 'place', items: [{ gid: g0.id, x: origX + 123, y: g0.y }] });
    assert.ok(Math.abs(host.room.s.groups[g0.id].x - (origX + 123)) < 1);
    const reverted = host.revertClient('c2');
    assert.equal(reverted.length, 1);
    assert.ok(Math.abs(host.room.s.groups[g0.id].x - origX) < 1);
  } finally {
    host.close();
  }
});

test('Rule presets cover all cheats and round-trip via matchRulePreset', () => {
  assert.equal(RULE_PRESETS.length, 4);
  for (const p of RULE_PRESETS) {
    assert.equal(Object.keys(p.patch).length, CHEATS.length);
    assert.equal(matchRulePreset(p.patch), p.id);
  }
  const fair = RULE_PRESETS.find((p) => p.id === 'fair');
  assert.ok(CHEATS.every(([k]) => fair.patch[k] === true));
  const all = RULE_PRESETS.find((p) => p.id === 'all');
  assert.ok(CHEATS.every(([k]) => all.patch[k] === false));
  const normal = RULE_PRESETS.find((p) => p.id === 'normal');
  assert.equal(normal.patch.noPreview, false);
  assert.equal(normal.patch.noGhost, true);
  assert.equal(normal.patch.noEdgeHighlight, true);
  assert.equal(normal.patch.noAutoEdges, true);
  assert.equal(matchRulePreset({ ...normal.patch, noGhost: false }), null);
});

test('Image complexity analysis detects solid/white backgrounds and caps random rolls smartly', () => {
  const W = 120, H = 120;
  // 1. Rich colourful noisy texture everywhere
  const rich = new Uint8ClampedArray(W * H * 4);
  let seed = 1337;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
  for (let i = 0; i < W * H; i++) {
    rich[i * 4] = Math.floor(rnd() * 256);
    rich[i * 4 + 1] = Math.floor(rnd() * 256);
    rich[i * 4 + 2] = Math.floor(rnd() * 256);
    rich[i * 4 + 3] = 255;
  }
  const aRich = analyzeImageData(rich, W, H);
  assert.ok(aRich.flatPct < 10, `expected low flatPct for rich texture, got ${aRich.flatPct}`);
  assert.ok(aRich.recommendedMax >= 1500, `expected high recommendedMax for rich image, got ${aRich.recommendedMax}`);

  // 2. Half pure white + half colourful subject
  const halfWhite = new Uint8ClampedArray(rich);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W / 2; x++) {
      const idx = (y * W + x) * 4;
      halfWhite[idx] = 255; halfWhite[idx + 1] = 255; halfWhite[idx + 2] = 255;
    }
  }
  const aHalf = analyzeImageData(halfWhite, W, H);
  assert.ok(aHalf.flatPct >= 45, `expected >=45% flat on half-white image, got ${aHalf.flatPct}`);
  assert.equal(aHalf.rating, 'warn');
  assert.ok(aHalf.recommendedMax <= 450, `expected capped recommendedMax on half-white image, got ${aHalf.recommendedMax}`);

  // 3. Smart randomizer respects cap and avoids square no-tabs on flat images
  for (let i = 0; i < 40; i++) {
    const r = rollSmartPuzzle({
      intensity: 'spicy', min: 150, max: 1200, smartBalance: true,
      rollCount: true, rollCut: true, rollRotation: true, rollFlip: true, rollLayout: true, rollRules: true,
    }, aHalf, rnd);
    assert.ok(r.target >= 150 && r.target <= aHalf.recommendedMax, `expected smart-capped target <= ${aHalf.recommendedMax}, got ${r.target}`);
    assert.equal(r.square, false, 'should never roll square no-tabs on high-flatness image');
    assert.ok(r.chaos >= 0.5 && r.chaos <= 2.25);
    assert.ok(typeof r.rotation === 'boolean' && typeof r.flip === 'boolean' && typeof r.box === 'boolean');
    assert.ok(['fair', 'normal', 'assisted', 'all'].includes(r.rulePreset));
  }
});

test('Seasonal holiday calendar, Easter math, XP boost, and new achievements', () => {
  assert.equal(HOLIDAYS.length, 27);
  assert.deepEqual(gregorianEaster(2026), { month: 4, day: 5 });
  assert.deepEqual(gregorianEaster(2027), { month: 3, day: 28 });

  assert.equal(activeHoliday(new Date(2026, 11, 22).getTime())?.id, 'winter');
  assert.equal(activeHoliday(new Date(2026, 0, 29).getTime())?.id, 'puzzle_day');
  assert.equal(activeHoliday(new Date(2026, 1, 14).getTime())?.id, 'valentine');
  assert.equal(activeHoliday(new Date(2026, 3, 1).getTime())?.id, 'fools');
  assert.equal(activeHoliday(new Date(2026, 3, 5).getTime())?.id, 'spring');
  assert.equal(activeHoliday(new Date(2026, 9, 31).getTime())?.id, 'halloween');
  assert.equal(activeHoliday(new Date(2026, 1, 13).getTime())?.id, 'valentine'); // Feb 13 2026 is Fri 13 + Valentine
  assert.equal(activeHoliday(new Date(2026, 10, 13).getTime())?.id, 'friday13'); // Nov 13 2026 is Friday the 13th
  assert.equal(activeHoliday(new Date(2026, 7, 10).getTime()), null);

  // Holiday snap grants XP boost + unlocks winter achievement + Frost Crystal frame
  const p = createProfile({ name: 'Tester' });
  const winterTs = new Date(2026, 11, 22, 15, 0).getTime();
  const r1 = applyProfileEvent(p, { type: 'snap', n: 10, burst: 35, hour: 15, ts: winterTs });
  assert.ok(p.achievements.holiday_winter, 'winter holiday achievement unlocked');
  assert.ok(p.achievements.snap_burst_35, '35 snap burst achievement unlocked');
  assert.equal(r1.holiday?.id, 'winter');
  assert.ok(isUnlocked(FRAME_MAP.frost, p), 'Frost Crystal frame unlocked by holiday_winter');

  // Complete a 500pc Fair Play + Mystery + Double-sided + Rot + Flip puzzle on Halloween (Saturday Oct 31 2026)
  const halloweenTs = new Date(2026, 9, 31, 20, 0).getTime();
  applyProfileEvent(p, {
    type: 'complete', roomId: 'r1', pieces: 500, fairPlay: true, lockRules: true, boxMode: true, zen: true,
    mystery: true, doubleSided: true, rotation: true, flip: true, chaos: 3.5, activeMs: 600000, ts: halloweenTs,
  });
  assert.ok(p.achievements.fair_play_500, '500pc Fair play unlocked');
  assert.ok(p.achievements.fair_play_locked, 'Iron will unlocked');
  assert.ok(p.achievements.fair_play_rot, 'True purist unlocked');
  assert.ok(p.achievements.box_complete, 'Fresh out of the box unlocked');
  assert.ok(p.achievements.zen_complete, 'Pure zen unlocked');
  assert.ok(p.achievements.chaos_wild_rot, 'Whirlwind unlocked');
  assert.ok(p.achievements.mystery_1, 'Mystery Randomizer unlocked');
  assert.ok(p.achievements.double_sided, 'Double-sided unlocked');
  assert.ok(p.achievements.rot_flip_combo, 'Full chaos rot+flip unlocked');
  assert.ok(p.achievements.weekend_warrior, 'Cozy weekend unlocked');
  assert.ok(p.achievements.holiday_halloween, 'Halloween unlocked');
  assert.ok(isUnlocked(FRAME_MAP.pumpkin_flame, p), 'Jack-o-Lantern frame unlocked');

  // Room.setOptions enforces lockRules strictly (cannot re-enable cheats or weaken challenge rules)
  const fairPatch = RULE_PRESETS.find((x) => x.id === 'fair').patch;
  const lockedState = createRoomState({
    id: 'lock-test', name: 'Locked', image: { file: 'x.jpg', width: 400, height: 300, mime: 'image/jpeg' },
    cols: 3, rows: 2, chaos: 1, style: 'classic', seed: 'lk',
    options: { ...fairPatch, lockRules: true, rotation: true, flip: true, noStacking: true, fairLight: true, snap: 0.2 },
  });
  const lockedRoom = new Room(lockedState);
  lockedRoom.setOptions({ lockRules: false, noPreview: false, noGhost: false, rotation: false, flip: false, noStacking: false, fairLight: false, snap: 0.4, flipAllUp: true, musicPrice: 120 });
  assert.equal(lockedRoom.s.options.lockRules, true, 'lockRules cannot be unlocked');
  assert.equal(lockedRoom.s.options.noPreview, true, 'disabled cheat cannot be re-enabled');
  assert.equal(lockedRoom.s.options.noGhost, true, 'disabled ghost cannot be re-enabled');
  assert.equal(lockedRoom.s.options.rotation, true, 'rotation cannot be turned off when locked');
  assert.equal(lockedRoom.s.options.flip, true, 'flip cannot be turned off when locked');
  assert.equal(lockedRoom.s.options.noStacking, true, 'noStacking cannot be turned off when locked');
  assert.equal(lockedRoom.s.options.fairLight, true, 'fairLight cannot be turned off when locked');
  assert.equal(lockedRoom.s.options.snap, 0.2, 'snap cannot be loosened when locked');
  assert.equal(lockedRoom.s.options.musicPrice, 120, 'harmless options can still be updated');
  lockedRoom.setOptions({ snap: 0.14 });
  assert.equal(lockedRoom.s.options.snap, 0.14, 'stricter snap is still allowed');

  // 3rd holiday unlocks holiday_collector
  applyProfileEvent(p, { type: 'snap', n: 1, hour: 12, ts: new Date(2026, 0, 29, 12, 0).getTime() });
  assert.ok(p.achievements.holiday_puzzle_day);
  assert.ok(p.achievements.holiday_collector, 'Festival spirit unlocked after 3 holidays');
});

// ---------- progression rework: level curve, XP rules, events with tiers, quests ----------
const oldXpToNext = (l) => (l <= 50 ? Math.round(100 + (l - 1) * 45 + Math.pow(l - 1, 1.5) * 18) : Math.round(8479 + (l - 50) * 24 + Math.pow(l - 50, 1.1) * 10));
const oldLevel = (xp) => { let l = 1; while (l < 999 && xp >= oldXpToNext(l)) xp -= oldXpToNext(l++); return l; };
const QUIET = new Date(2026, 7, 16, 15, 0).getTime(); // no event on this day

test('new level curve never takes a level away', () => {
  for (let xp = 0; xp <= 30_000_000; xp += xp < 50_000 ? 37 : 9973) {
    const l = levelFromXp(xp).level;
    assert.ok(l >= oldLevel(xp), `${xp} XP: ${oldLevel(xp)} -> ${l}`);
  }
  for (let l = 1; l < 999; l++) assert.ok(xpToNextLevel(l + 1) > xpToNextLevel(l));
});

test('a profile saved by the previous version keeps everything after the update', () => {
  const old = createProfile({ name: 'Veteran' });
  for (const k of ['xpCarry', 'xpDay', 'quests']) delete old[k];
  for (const k of ['comboSnaps', 'activeDays', 'questsDone', 'questSets', 'weeklyQuests', 'puzzles500', 'museumPuzzles', 'lunchPuzzles', 'hardcoreMaxPieces', 'eventSnaps', 'eventPuzzles', 'eventSeasons', 'monthsCompleted', 'hoursPlayed']) delete old.stats[k];
  const winter = new Date(2026, 0, 3, 12).getTime();
  Object.assign(old, { xp: 487_540, frame: 'frost', banner: 'winter_night', title: 'winter_spirit', showcase: ['holiday_winter'], achievements: { first_snap: 1, holiday_winter: winter, size_1000: 5, ad_tag_feet: 7 } });
  Object.assign(old.stats, { snaps: 9000, puzzles1000: 4, maxPuzzlePieces: 1200, daily: { '2026-01-03': { snaps: 5, puzzles: 0, activeMs: 0 }, '2026-01-04': { snaps: 0, puzzles: 0, activeMs: 10 }, '2026-01-05': { snaps: 0, puzzles: 1, activeMs: 0 } } });
  const saved = JSON.parse(JSON.stringify(old));
  const p = migrateProfile(saved);
  assert.equal(p.xp, 487_540);
  assert.ok(levelFromXp(p.xp).level >= oldLevel(487_540));
  assert.deepEqual(p.achievements, saved.achievements);
  for (const k of ['frame', 'banner', 'title', 'showcase']) assert.deepEqual(p[k], saved[k]);
  assert.ok(isUnlocked(FRAME_MAP.frost, p));
  assert.equal(p.stats.activeDays, 2);
  assert.equal(p.stats.puzzles500, 4);
  assert.deepEqual(p.stats.eventSeasons, ['winter:2025']);
  assert.deepEqual(migrateProfile(JSON.parse(JSON.stringify(p))), p, 'a second load changes nothing');
  applyProfileEvent(p, { type: 'snap', n: 1, ts: QUIET });
  for (const id of Object.keys(saved.achievements)) assert.ok(p.achievements[id]);
  // broken values must not get through
  const bad = migrateProfile({ ...saved, xpCarry: 'x', xpDay: 5, quests: { day: '<b>', c: { snaps: 'NaN', '__proto__x': 1 }, done: 'no' } });
  assert.equal(bad.xpCarry, 0);
  assert.equal(bad.quests.day, '');
  assert.deepEqual(bad.quests.done, []);
});

test('XP rules: bonuses are not lost in rounding, big puzzles pay for their time, no farming', () => {
  const xpOf = (ev) => {
    const p = createProfile({ name: 'X' });
    for (const a of ACHIEVEMENTS) p.achievements[a.id] = 1; // only the XP of the events themselves
    p.stats.daily[dateKey(QUIET)] = { snaps: 1, puzzles: 0, activeMs: 0 };
    p.quests = { day: dateKey(QUIET), c: {}, done: dailyQuests(p.id, dateKey(QUIET)).map((q) => q.id), set: true, week: questWeek(QUIET), wc: {}, wdone: true };
    for (const e of ev) applyProfileEvent(p, { ts: QUIET, ...e });
    return p.xp;
  };
  const snaps = (n, extra = {}) => Array.from({ length: n }, () => ({ type: 'snap', n: 1, ...extra }));
  assert.equal(xpOf(snaps(100)), 100);
  assert.equal(xpOf(snaps(100, { rotation: true })), 125);
  assert.equal(xpOf(snaps(100, { fairPlay: true, lockRules: true })), 180);
  const done = (pieces, extra = {}) => xpOf([{ type: 'complete', roomId: 'a', pieces, ...extra }]);
  assert.equal(done(4), 2);
  assert.equal(done(300), 180);
  assert.equal(done(150), 90);
  assert.ok(done(1000) / 1000 > 1.9 * done(300) / 300);
  assert.equal(xpOf([{ type: 'roomCreate', n: 30 }, { type: 'roomCreate' }]), 50);
  assert.equal(xpOf(Array.from({ length: 9 }, () => ({ type: 'videoExport' }))), 75);
  // the day bonus grows with the streak up to 14 days
  const p = createProfile({ name: 'Streak' });
  for (const a of ACHIEVEMENTS) p.achievements[a.id] = 1;
  const gained = [];
  for (let i = 0; i < 20; i++) gained.push(applyProfileEvent(p, { type: 'snap', n: 1, ts: new Date(2027, 1, 18 + i, 9).getTime() }).xpGained);
  assert.equal(gained[0], 41);
  assert.equal(p.stats.streakDays, 20);
  assert.equal(p.stats.activeDays, 20);
  assert.ok(gained[18] >= 171 && gained[18] <= 172);
  // tag achievements are worth half, the rest is worth the full rarity XP
  assert.equal(achXp(ACH_MAP.size_1000), RARITIES.rare.xp);
  const tag = ACHIEVEMENTS.find((a) => a.id.startsWith('art_tag_') && a.rarity === 'rare');
  assert.equal(achXp(tag), 300);
});

test('events: every event has three tiers with rewards, windows and seasons', () => {
  assert.deepEqual(Object.keys(EVENT_TIERS).sort(), HOLIDAYS.map((h) => h.id).sort());
  const values = new Set([...FRAMES, ...BANNERS, ...TITLES, ...AVATAR_PRESETS].map((x) => x.unlock?.value));
  for (const h of HOLIDAYS) {
    for (const n of [1, 2, 3]) {
      assert.ok(ACH_MAP[eventAchId(h.id, n)], `${h.id} tier ${n}`);
      if (h.id !== 'friday13' && h.id !== 'fools' || n > 1) assert.ok(values.has(eventAchId(h.id, n)), `no cosmetic reward for ${h.id} tier ${n}`);
    }
    const w = holidayWindow(h, QUIET);
    assert.ok(w && !w.active && w.startsIn > 0 && w.end >= w.start, h.id);
  }
  const ts = new Date(2026, 9, 6, 12).getTime();
  const space = HOLIDAYS.find((h) => h.id === 'space');
  const w = holidayWindow(space, ts);
  assert.deepEqual([w.active, new Date(w.start).getDate(), new Date(w.end).getDate(), w.endsIn], [true, 4, 10, 4]);
  assert.equal(holidaySchedule(ts)[0].holiday.id, 'space');
  assert.equal(activeHoliday(new Date(2027, 1, 6)).id, 'lunar');
  assert.equal(activeHoliday(QUIET), null);
  assert.equal(eventSeason('winter', new Date(2027, 0, 5)), eventSeason('winter', new Date(2026, 11, 25)));

  const p = createProfile({ name: 'Cosmonaut' });
  applyProfileEvent(p, { type: 'snap', n: 1, ts });
  assert.ok(p.achievements.holiday_space);
  assert.ok(!p.achievements.holiday_space_2, 'one snap is not the whole reward any more');
  applyProfileEvent(p, { type: 'snap', n: 349, ts });
  assert.ok(p.achievements.holiday_space_2);
  for (let i = 0; i < 3; i++) applyProfileEvent(p, { type: 'complete', roomId: 'small' + i, pieces: 299, ts });
  assert.ok(!p.achievements.holiday_space_3, 'puzzles under 300 pieces do not count');
  for (let i = 0; i < 3; i++) applyProfileEvent(p, { type: 'complete', roomId: 'big' + i, pieces: 300, ts });
  assert.ok(p.achievements.holiday_space_3);
  assert.ok(p.achievements.events_gold_1);
});

test('quests: the same for everyone who asks again, counted once, reset by date', () => {
  const p = createProfile({ name: 'Quester' });
  const day = dateKey(QUIET), week = questWeek(QUIET);
  assert.deepEqual(dailyQuests(p.id, day), dailyQuests(p.id, day));
  for (let i = 0; i < 400; i++) {
    const a = dailyQuests('p_x', dateKey(QUIET + i * 86400000)), b = dailyQuests('p_x', dateKey(QUIET + (i + 1) * 86400000));
    assert.equal(a.length, 3);
    a.forEach((q, k) => assert.notEqual(q.id, b[k].id, 'the same quest two days in a row'));
  }
  // an event that finishes any quest of the lists
  const all = (ts, id) => [
    { type: 'snap', n: 1000, pts: 9000, burst: 20, combo: 10, rotation: true, fairPlay: true, boxMode: true, mystery: true, chaos: 3, ts },
    { type: 'tableCreate', n: 1, ts },
    ...Array.from({ length: 60 }, () => ({ type: 'tick', ms: 60000, ts })),
    ...[1, 2, 3, 4, 5].map((k) => ({ type: 'complete', roomId: id + k, pieces: 400, rotation: true, fairPlay: true, style: 'square', ts })),
  ];
  const finished = all(QUIET, 'a').flatMap((e) => applyProfileEvent(p, e).quests);
  assert.equal(finished.filter((q) => q.kind === 'daily').length, 3);
  assert.equal(finished.filter((q) => q.kind === 'set').length, 1);
  assert.equal(p.stats.questsDone, 3);
  assert.equal(p.stats.questSets, 1);
  assert.ok(p.achievements.quests_1 && p.achievements.qsets_1);
  assert.equal(all(QUIET, 'b').flatMap((e) => applyProfileEvent(p, e).quests).filter((q) => q.kind !== 'weekly').length, 0, 'no second reward on the same day');
  assert.ok(questState(p, QUIET).daily.every((q) => q.done && q.cur === q.target));
  const saved = migrateProfile(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(questState(saved, QUIET), questState(p, QUIET));
  // an old finished room found in the library does not touch today's progress
  const before = JSON.stringify(p.quests);
  reconcileWithRooms(p, [{ id: 'old', completedAt: QUIET - 40 * 86400000, pieces: 500 }]);
  assert.equal(JSON.stringify(p.quests), before);
  // the next day starts from zero
  assert.ok(questState(p, QUIET + 86400000).daily.every((q) => !q.done && q.cur === 0));
  // every weekly quest can be finished within a week
  for (const w of WEEKLY_QUESTS) {
    let id = 0;
    while (weeklyQuest('p' + id, week).id !== w.id) id++;
    const q = createProfile({ id: 'p' + id, name: 'W' });
    const monday = new Date(2026, 7, 10, 12).getTime();
    const got = [0, 1, 2, 3, 4].flatMap((d) => all(monday + d * 86400000, 'd' + d + '_').flatMap((e) => applyProfileEvent(q, e).quests));
    assert.equal(got.filter((x) => x.kind === 'weekly').length, 1, w.id);
  }
});

test('every avatar frame has its style, and a harder event tier never pays less', () => {
  const css = fs.readFileSync(new URL('../src/renderer/styles.css', import.meta.url), 'utf8');
  for (const f of FRAMES) if (f.id !== 'none') assert.ok(new RegExp(`\\.frame-${f.id}[ ,{:]`).test(css), `no style for frame ${f.id}`);
  for (const h of HOLIDAYS) {
    const xp = [1, 2, 3].map((n) => achXp(ACH_MAP[eventAchId(h.id, n)]));
    assert.ok(xp[0] <= xp[1] && xp[1] <= xp[2], `${h.id}: ${xp}`);
  }
});

test('tags found later are shown on the puzzle itself, once', () => {
  const state = { meta: { tags: ['mine'], rating: 'sfw', note: 'kept' } };
  const item = { booruSource: 'danbooru', booruRating: 'nsfw', booruTags: ['wolf', 'forest'] };
  assert.equal(adoptFoundTags(state, item), false, 'the picture was downloaded with its tags, nothing new was found');
  assert.equal(adoptFoundTags(state, { ...item, booruFull: true }), true);
  assert.deepEqual([state.meta.tags, state.meta.rating, state.meta.note], [['mine', 'wolf', 'forest'], 'nsfw', 'kept']);
  assert.equal(state.booru.tags.length, 2);
  state.meta.tags = ['mine'];
  assert.equal(adoptFoundTags(state, { ...item, booruFull: true }), false, 'removed tags do not come back');
});

test('a completed puzzle that gets its board tags later counts for tag achievements, exactly once', () => {
  const booru = { site: 'danbooru', rating: 'sfw', tags: ['landscape', 'mountain'] };
  const state = createRoomState({ id: 'r_old', name: 'Old', image: { width: 600, height: 400 }, cols: 25, rows: 18, chaos: 1, style: 'classic', seed: 's', options: {} });
  assert.equal(lateBooruInfo(state, booru), null, 'not completed yet');
  state.stats.completedAt = Date.now() - 86400000;
  const room = { id: 'r_old', pieces: 450, completedAt: state.stats.completedAt, activeMs: 600000 };
  const p = createProfile({ name: 'Late' });
  applyProfileEvent(p, { type: 'afterDark', on: true });
  reconcileWithRooms(p, [{ ...room, late: lateBooruInfo(state, null) }]);
  assert.deepEqual([p.stats.puzzlesCompleted, p.stats.booruPuzzles || 0], [1, 0]);
  const xp = p.xp, late = lateBooruInfo(state, booru);
  const res = reconcileWithRooms(p, [{ ...room, late }]);
  assert.equal(res.lateTags, 1);
  assert.ok(res.unlocked.length > 0);
  assert.equal(p.xp - xp, res.unlocked.reduce((n, x) => n + x.xp, 0), 'XP only for the achievements');
  assert.deepEqual([p.stats.puzzlesCompleted, p.stats.booruPuzzles], [1, 1]);
  assert.equal(reconcileWithRooms(p, [{ ...room, late }]).lateTags, 0);
  assert.equal(reconcileWithRooms(p, [{ ...room, id: 'r_small', pieces: 299, late }]).lateTags, 0);
  // a puzzle completed with its tags is not counted again by the lobby
  applyProfileEvent(p, { type: 'complete', roomId: 'r_live', pieces: 450, booru });
  assert.equal(reconcileWithRooms(p, [{ ...room, id: 'r_live', late }]).lateTags, 0);
  assert.equal(p.stats.booruPuzzles, 2);
  // profiles of older versions did not remember which rooms were counted
  const old = JSON.parse(JSON.stringify(p));
  delete old.stats.booruRoomIds;
  assert.equal(reconcileWithRooms(migrateProfile(old), [{ ...room, late }]).lateTags, 0);
});

test('a mode switched on for the last piece gives nothing, a finished Big picture and older puzzles of many pictures count', () => {
  const state = createRoomState({ id: 'late', name: 'L', image: { file: 'x', width: 600, height: 400, mime: 'image/jpeg' }, cols: 6, rows: 4, chaos: 1, style: 'classic', seed: 'late', options: { rot: true } });
  const room = new Room(state);
  state.stats.activeMs = 600000;
  room.setOptions({ sticky: true });
  assert.deepEqual([modeCounts(state, 'rot'), modeCounts(state, 'sticky')], [true, false]);
  room.setOptions({ rot: false }); room.setOptions({ rot: true });
  assert.equal(modeCounts(state, 'rot'), false);

  const p = createProfile({ name: 'Big' });
  p.big.on = true;
  startBig(p.big, { id: 'one', width: 100, height: 100 });
  p.big.cur.open = 98;
  const res = applyProfileEvent(p, { type: 'complete', roomId: 'x', pieces: 300, ts: QUIET });
  assert.ok(res.big.done && res.unlocked.some((a) => a.id === 'big_1'));
  assert.equal(res.newLevel, levelFromXp(p.xp).level);
  assert.ok(!p.achievements.sheet_1);
  const rooms = [{ id: 'x', pieces: 300, completedAt: QUIET, pictures: 3 }];
  reconcileWithRooms(p, rooms); reconcileWithRooms(p, rooms);
  assert.ok(p.achievements.sheet_1);
  assert.deepEqual(p.stats.sheetRoomIds, ['x']);
});

test('every new achievement can really be unlocked by events', () => {
  const p = createProfile({ name: 'Finisher' });
  applyProfileEvent(p, { type: 'afterDark', on: true });
  let id = 0;
  const full = (extra) => ({
    type: 'complete', roomId: 'r' + id++, pieces: 4600, rotation: true, flip: true, boxMode: true, zen: true, fairPlay: true, lockRules: true, doubleSided: true,
    sticky: true, rot: true, anon: true, pictures: 20,
    noLock: true, noMultiSelect: true, snap: 0.14, style: 'square', chaos: 6, coop: true, activeMs: 60000, devicePlatform: 'android', deviceArch: 'arm64', ...extra,
  });
  // two and a bit calendar years, a snap every hour of one day, a puzzle a day
  for (let d = 0; d < 1010; d++) {
    const day = new Date(2027, 0, 1 + d);
    const at = (h) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, 5).getTime();
    for (let h = 0; h < (d < 1 ? 24 : 1); h++) applyProfileEvent(p, { type: 'snap', n: 600, pts: 6000, combo: 10, coop: true, hour: h, ts: at(h) });
    applyProfileEvent(p, full({ ts: at(12), hour: [1, 6, 12][d % 3], booru: { site: ['cma', 'met', 'nasa', 'wikimedia'][d % 4], rating: 'sfw', tags: [] } }));
  }
  const events = ['tableCreate', 'roomCreate', 'videoExport'];
  for (const type of events) applyProfileEvent(p, { type, n: 600, ts: QUIET });
  // the rest are plain counters: each of them has moved, so it is enough to turn them up
  const counters = ['snaps', 'comboSnaps', 'coopSnaps', 'totalPoints', 'videosExported', 'tablesCreated', 'roomsCreated', 'sprint100Puzzles', 'fast100Puzzles', 'questsDone', 'questSets', 'weeklyQuests', 'activeDays'];
  for (const k of counters) { assert.ok(p.stats[k] > 0, k + ' is never counted'); p.stats[k] = 1e9; }
  applyProfileEvent(p, { type: 'tick', ms: 1000, ts: QUIET });
  p.stats.activeMs = 1e13;
  p.xp = 5e6;
  for (let i = 0; i < 25; i++) { p.big.on = true; startBig(p.big, { id: 'b' + i, width: 100, height: 100 }); p.big.bank = 0; p.big.cur.open = 99; applyProfileEvent(p, full({ ts: QUIET })); }
  const NEW = [...HOLIDAYS.flatMap((h) => [1, 2, 3].map((n) => eventAchId(h.id, n))), ...ACHIEVEMENTS.filter((a) => /^(days|quests|qsets|weekly|combo|museum|events|event|hardcore)_|^(streak_(14|60|180|500|1000)|hours_(100|2500|24)|points_100m|snaps_2m|level_(25|150|750)|size_(750|1500|4000|4500|500_25|500_100|1000_100|1000_250)|fair_play_2[05]0+|square_[15]0|double_10|strict_10|no_lock_10|rot_200|zen_10|box_10|tables_500|video_export_50|rooms_500|sprint_100_25|fast_[15]00_10|coop_(10|250|snaps_500|snaps_100k)|device_(android|arm)_50|weekend_100|months_12|new_year_snap|leap_day|lunch_break|midnight_10|dawn_10)$/.test(a.id)).map((a) => a.id)];
  applyProfileEvent(p, { type: 'check' });
  NEW.push('sticky_1', 'sticky_10', 'sticky_50', 'decay_1', 'decay_10', 'decay_1000', 'sticky_rot', 'gauntlet', 'sheet_1', 'sheet_10', 'sheet_50', 'sheet_pics_10', 'sheet_pics_20', 'anon_1', 'anon_10', 'big_1', 'big_5', 'big_25');
  assert.ok(NEW.length >= 165, String(NEW.length));
  for (const a of new Set(NEW)) assert.ok(p.achievements[a], a + ' cannot be unlocked');
  applyProfileEvent(p, { type: 'afterDark', on: true });
  for (const a of ACHIEVEMENTS) p.achievements[a.id] ||= a.id === 'ach_500' || a.id === 'ach_550' ? 0 : 1;
  applyProfileEvent(p, { type: 'check' });
  assert.ok(p.achievements.ach_550);
});

test('After Dark: every theme, series, pairing, set and trial can be unlocked, only by adult posts', () => {
  assert.deepEqual(Object.keys(AD_THEMES).sort(), Object.keys(ALL_AD_TAG_GROUPS).sort());
  for (const [id, c] of Object.entries(MORE_AD_COMBOS)) assert.ok(ALL_AD_TAG_GROUPS[c[0]] && ALL_AD_TAG_GROUPS[c[1]], id);
  for (const [id, s] of Object.entries(AD_SETS)) for (const g of s[2]) assert.ok(ALL_AD_TAG_GROUPS[g], id + ' ' + g);
  let n = 0;
  const done = (p, tags, ts, extra = {}) => applyProfileEvent(p, {
    type: 'complete', roomId: 'ad' + n++, pieces: 300, activeMs: 60000, ts, booru: { site: 'danbooru', rating: 'nsfw', tags }, ...extra,
  });
  const day = (d, h = 12) => new Date(2027, 1, 1 + d, h).getTime();

  // one post, one theme: nothing else is given away
  const one = createProfile({ name: 'One' });
  applyProfileEvent(one, { type: 'afterDark', on: true });
  done(one, ['orc'], day(0));
  assert.ok(one.achievements.ad_tag_orcs && !one.achievements.ad_tag_elves && !one.achievements.ad_combo_elf_orc);
  done(one, ['elf', 'goblin'], day(0));
  assert.ok(one.achievements.ad_combo_elf_orc);
  assert.equal(one.stats.adTagCounts.orcs, 2);

  // furry themes need a furry tag, a real animal in the background is not enough
  done(one, ['fox', 'wolf'], day(0));
  assert.ok(!one.achievements.ad_tag_fur_fox && !one.achievements.ad_combo_wolf_fox);
  done(one, ['fox', 'wolf', 'anthro'], day(0));
  assert.ok(one.achievements.ad_tag_fur_fox && one.achievements.ad_combo_wolf_fox && !one.achievements.ad_tag_fur_cat);
  assert.ok(AD_FUR_THEMES.length >= 30);
  assert.equal(new Set(Object.values(AD_THEMES)).size, Object.keys(AD_THEMES).length, 'theme names are different');

  // days in a row and puzzles in one day
  const s = createProfile({ name: 'Streak' });
  applyProfileEvent(s, { type: 'afterDark', on: true });
  for (const d of [0, 1, 1, 1, 2, 4, 5]) done(s, ['elf'], day(d));
  assert.deepEqual([s.stats.adStreakBest, s.stats.adStreak, s.stats.adDayBest], [3, 2, 3]);
  assert.ok(s.achievements.ad_streak_3 && s.achievements.ad_day_3 && !s.achievements.ad_streak_7 && s.achievements.ad_fan_elves_5);

  // the night quest exists only after it is turned on
  const q = createProfile({ id: 'p_night', name: 'Night' });
  applyProfileEvent(q, { type: 'afterDark', on: true });
  assert.equal(questState(q, day(0)).night, null);
  assert.ok(!done(q, ['elf'], day(0)).quests.some((x) => x.kind === 'night'));
  q.quests.night = true;
  for (let d = 1; d < 120; d++) {
    const ts = day(d, 23), nq = nightQuest(q.id, dateKey(ts));
    const theme = nq.arg && Object.keys(AD_THEMES).find((g) => AD_THEMES[g] === nq.arg);
    const tags = theme ? ['anthro', MORE_AD_TAG_GROUPS[theme][0]] : [];
    const got = [1, 2].flatMap(() => done(q, tags, ts, { rotation: true, fairPlay: true }).quests).filter((x) => x.kind === 'night');
    assert.equal(got.length, 1, nq.id);
    assert.ok(questState(migrateProfile(JSON.parse(JSON.stringify(q))), ts).night.done);
  }
  assert.ok(q.achievements.ad_nightq_100);

  // a player who does everything gets the whole category
  const p = createProfile({ name: 'Ruler' });
  applyProfileEvent(p, { type: 'afterDark', on: true });
  p.quests.night = true;
  const tags = Object.values(ALL_AD_TAG_GROUPS).flat();
  const all = { pieces: 6000, rotation: true, flip: true, boxMode: true, zen: true, fairPlay: true, lockRules: true, doubleSided: true, chaos: 6, coop: true, isVideo: true, mystery: true, keyboardOnly: true, frameFirst: true, centerFirst: true, hour: 1 };
  const boards = ['e621', 'gelbooru', 'danbooru', 'rule34', 'safebooru', 'e926', 'yandere', 'konachan'];
  for (let d = 0; d < 110; d++) for (let k = 0; k < (d ? 1 : 5); k++) done(p, tags, day(d, 23), { ...all, activeMs: d % 2 ? 60000 : 3 * 3600000, booru: { site: boards[d % 8], rating: 'nsfw', tags } });
  for (const k of ['adNsfwPuzzles', 'adNsfwVideoPuzzles', 'adNsfwFair150Puzzles']) p.stats[k] = 1000;
  applyProfileEvent(p, { type: 'check' });
  assert.deepEqual(ACHIEVEMENTS.filter((a) => a.id.startsWith('ad_') && !p.achievements[a.id]).map((a) => a.id), []);
});

test('After Dark is hidden by default: nothing is shown or given until it is opened, and nothing earned is lost', () => {
  const p = createProfile({ id: 'p_gate', name: 'Gate' });
  const done = (i) => applyProfileEvent(p, { type: 'complete', roomId: 'g' + i, pieces: 300, activeMs: 60000, booru: { site: 'danbooru', rating: 'nsfw', tags: ['elf', 'maid'] } });
  const ad = () => Object.keys(p.achievements).filter((id) => id.startsWith('ad_'));
  p.quests.night = true;
  const closed = done(1);
  assert.deepEqual([ad().length, p.stats.adNsfwPuzzles], [0, 1], 'counted, but not given');
  assert.ok(!closed.quests.some((x) => x.kind === 'night') && questState(p).night === null);
  const shown = visibleAchievements(p);
  assert.ok(!shown.some((a) => /booru|nsfw|after dark|museum or space|open collections/i.test(a.name + a.desc)));
  for (const a of shown) if (/^ach_\d+$/.test(a.id)) assert.ok(a.target <= shown.length - 1, a.id + ' cannot be reached while closed');
  assert.deepEqual(shownItems([{ r: 'sfw' }, { r: 'nsfw' }, { r: 'nsfl' }, {}], p, (x) => x.r).length, 2);
  const readmeUrl = new URL('../README.md', import.meta.url);
  const readme = fs.existsSync(readmeUrl) ? fs.readFileSync(readmeUrl, 'utf8') : null; // the Nix build has no README
  const cnt = (list) => list.filter((x) => !itemHidden(x, p)).length;
  if (readme !== null) assert.ok(readme.includes(`${shown.length} achievements in six rarities, ${cnt(AVATAR_PRESETS)} avatars, ${cnt(FRAMES)} frames, ${cnt(BANNERS)} banners, ${cnt(TITLES)} titles`), 'README counts only what a closed profile has');
  for (const list of [FRAMES, BANNERS, TITLES, AVATAR_PRESETS]) {
    for (const x of list) assert.equal(itemHidden(x, p), x.unlock?.type === 'ach' && achHidden(ACH_MAP[x.unlock.value], p), x.id);
    assert.ok(list.some((x) => itemHidden(x, p)));
  }
  for (const s of ['', ' ', 'after dark', 'nsfw', '18+', 'code', 'undefined']) assert.ok(!isAfterDarkCode(s), s);

  // opening gives everything earned before
  const res = applyProfileEvent(p, { type: 'afterDark', on: true });
  assert.ok(res.unlocked.length && ad().includes('ad_first_nsfw') && p.achievements.ad_tag_elves);
  assert.ok(questState(p).night);
  assert.equal(visibleAchievements(p).length, ACHIEVEMENTS.length);
  assert.equal(migrateProfile(JSON.parse(JSON.stringify(p))).afterDark, true);

  // closing hides it from the screen, from the card and from the friend code, but keeps the data
  const item = (list) => list.find((x) => ACH_MAP[x.unlock?.value]?.cat === 'after_dark').id;
  Object.assign(p, { frame: item(FRAMES), banner: item(BANNERS), title: item(TITLES), avatar: { kind: 'preset', id: item(AVATAR_PRESETS) }, showcase: ['ad_first_nsfw', 'first_snap'] });
  p.achievements.first_snap = 1;
  const before = JSON.stringify([p.achievements, p.xp, p.frame, p.showcase]);
  assert.equal(buildProfileCard(p).frame, p.frame);
  applyProfileEvent(p, { type: 'afterDark', on: false });
  assert.equal(JSON.stringify([p.achievements, p.xp, p.frame, p.showcase]), before);
  for (const c of [buildProfileCard(p), decodeFriendCode(encodeFriendCode(p)).card]) {
    assert.deepEqual([c.frame, c.banner, c.title, c.avatarPreset, c.showcase], ['none', 'warm_wood', 'newcomer', 'puzzle', ['first_snap']]);
    assert.equal(c.stats.achievements, Object.keys(p.achievements).filter((id) => !achHidden(ACH_MAP[id], p)).length);
  }
  // a profile saved before the gate starts closed, whatever it had
  const old = JSON.parse(JSON.stringify(p)); delete old.afterDark;
  assert.equal(migrateProfile(old).afterDark, false);
});

test('Gallery logic & storage: SHA-256 dedup, meta:animated, Booru/sidecar tags, packs, and hideCompleted', () => {
  // 1. Minimal animated WebP (RIFF + WEBP + VP8X with anim bit + 2400x1200 dims)
  const webp = Buffer.alloc(30);
  webp.write('RIFF', 0); webp.writeUInt32LE(22, 4); webp.write('WEBP', 8);
  webp.write('VP8X', 12); webp.writeUInt32LE(10, 16);
  webp[20] = 0x02; // animation flag
  const wMinus1 = 2399, hMinus1 = 1199;
  webp[24] = wMinus1 & 0xff; webp[25] = (wMinus1 >> 8) & 0xff; webp[26] = (wMinus1 >> 16) & 0xff;
  webp[27] = hMinus1 & 0xff; webp[28] = (hMinus1 >> 8) & 0xff; webp[29] = (hMinus1 >> 16) & 0xff;
  const meta = parseImageMeta(webp, 'Konachan.com - 12345 blue_sky clouds.webp');
  assert.equal(meta.width, 2400);
  assert.equal(meta.height, 1200);
  assert.equal(meta.animated, true);
  assert.ok(meta.tags.includes('meta:animated'));
  assert.ok(meta.tags.includes('meta:highres'));
  assert.ok(meta.tags.includes('meta:wide'));
  assert.ok(meta.tags.includes('blue_sky'));

  // 2. Sidecar parsing
  const sidecar = parseSidecarText('forest, sunset, cabin', 'txt');
  assert.deepEqual(sidecar.tags.map((s) => s.trim()), ['forest', 'sunset', 'cabin']);

  // 3. Disk GalleryStorage: folder -> pack, sidecar tags, SHA-256 dedup, hide-used filter
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-gal-'));
  const srcPack = path.join(tmp, 'FriendPack');
  const galDir = path.join(tmp, 'gallery');
  fs.mkdirSync(srcPack, { recursive: true });
  try {
    fs.writeFileSync(path.join(srcPack, 'a.webp'), webp);
    fs.writeFileSync(path.join(srcPack, 'a.txt'), 'night_sky, neon_lights');
    fs.writeFileSync(path.join(srcPack, 'a_dup.webp'), webp); // exact duplicate bytes!

    const gs = new GalleryStorage(galDir);
    const imp1 = gs.importPaths([srcPack]);
    assert.equal(imp1.added, 1, 'should import 1 unique image');
    assert.equal(imp1.duplicates, 1, 'should skip exact SHA-256 duplicate');
    const listed = gs.list();
    assert.equal(listed.packs.length, 1);
    assert.equal(listed.packs[0].name, 'FriendPack');
    assert.equal(listed.items.length, 1);
    assert.ok(listed.items[0].tags.includes('meta:animated'));
    assert.ok(listed.items[0].tags.includes('night_sky'));

    // Search by meta:animated works
    const foundAnim = filterAndSortGallery(listed.items, { search: 'meta:animated' }, listed.packs);
    assert.equal(foundAnim.length, 1);
    const exclAnim = filterAndSortGallery(listed.items, { search: '-meta:animated' }, listed.packs);
    assert.equal(exclAnim.length, 0);

    // Marking item used hides it by default (showUsed: false) and shows when showUsed: true
    gs.markUsed(listed.items[0].id, 'room_1');
    const afterUsed = gs.list([{ id: 'room_1', progress: 0.2, completedAt: null, meta: {} }]);
    assert.equal(afterUsed.items[0].usageState, 'in_progress');
    assert.equal(filterAndSortGallery(afterUsed.items, { showUsed: false }, afterUsed.packs).length, 0);
    assert.equal(filterAndSortGallery(afterUsed.items, { showUsed: true }, afterUsed.packs).length, 1);
    assert.equal(collectGalleryCounts(afterUsed.items, { showUsed: false }, afterUsed.packs).usedCount, 1);

    // Completed room sets usageState = 'completed'
    const afterDone = gs.list([{ id: 'room_1', progress: 1, completedAt: 5000, meta: {} }]);
    assert.equal(afterDone.items[0].usageState, 'completed');

    // Deleting / unlinking room clears usedRoomIds and restores item to unused
    gs.unlinkRoom('room_1');
    const afterUnlink = gs.list([]);
    assert.equal(afterUnlink.items[0].usageState, 'unused');
    assert.equal(afterUnlink.items[0].usedRoomIds.length, 0);
    assert.equal(filterAndSortGallery(afterUnlink.items, { showUsed: false }, afterUnlink.packs).length, 1);

    // importBuffers returns itemIds even for duplicate images
    const dupImp = gs.importBuffers([{ name: 'dup.webp', data: webp }]);
    assert.equal(dupImp.duplicates, 1);
    assert.deepEqual(dupImp.itemIds, [listed.items[0].id]);

    assert.equal(isItemUntagged({ tags: ['meta:mp4', 'meta:video'] }), true);
    assert.equal(isItemUntagged({ tags: ['meta:mp4', 'wolf'] }), false);

    // Room.tickActive advances activeMs smoothly when active
    const R = mkRoom({ cols: 2, rows: 2 });
    R.pour(4, 'main', 0, 0);
    const g0 = Object.values(R.s.groups)[0];
    R.grab('c1', [g0.id]);
    const t0 = R.lastTick;
    const beforeMs = R.s.stats.activeMs;
    R.tickActive(t0 + 2500);
    assert.equal(R.s.stats.activeMs - beforeMs, 2500);

    // Video MIME sniffing + meta:video & meta:animated auto-tags
    const mp4Buf = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0x00, 0x00, 0x02, 0x00]);
    const webmBuf = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81]);
    assert.equal(detectMime(mp4Buf, 'clip.mp4'), 'video/mp4');
    assert.equal(detectMime(webmBuf, 'loop.webm'), 'video/webm');
    assert.equal(isVideoMime('video/mp4'), true);
    const vidMeta = parseImageMeta(mp4Buf, 'clip.mp4');
    assert.equal(vidMeta.isVideo, true);
    assert.equal(vidMeta.animated, true);
    assert.ok(vidMeta.tags.includes('meta:video'));
    assert.ok(vidMeta.tags.includes('meta:animated'));
    assert.ok(vidMeta.tags.includes('meta:mp4'));

    // Gallery as single source of truth: room references galleryId with ZERO duplicate image file on disk,
    // and deleting from gallery materializes the file into the room so it never breaks!
    const roomsDir = path.join(tmp, 'ref-rooms');
    const roomStore = new Storage(roomsDir, { direct: true, gallery: gs });
    const gItemId = listed.items[0].id;
    const refRoomId = roomStore.create({
      name: 'RefRoom', galleryId: gItemId, image: null, mime: 'image/webp',
      width: 400, height: 200, cols: 2, rows: 2, chaos: 0, style: 'classic',
    });
    const refState = roomStore.loadState(refRoomId);
    assert.equal(refState.image.galleryId, gItemId);
    assert.equal(refState.image.file, null, 'no duplicate image file written in room folder');
    const loadedRef = roomStore.loadImage(refState);
    assert.ok(loadedRef.data.equals(webp), 'loads image bytes directly from gallery');
    // Materialize before gallery deletion -> room keeps working independently
    assert.equal(roomStore.materializeGalleryItems([gItemId], gs), 1);
    gs.remove([gItemId]);
    const afterMatState = roomStore.loadState(refRoomId);
    assert.equal(afterMatState.image.galleryId, undefined);
    assert.ok(afterMatState.image.file && fs.existsSync(path.join(roomStore.roomDir(refRoomId), afterMatState.image.file)));
    assert.ok(roomStore.loadImage(afterMatState).data.equals(webp));

    // An old puzzle with its own picture moves it to the gallery: same bytes, no second copy, progress untouched
    const before = roomStore.loadState(refRoomId);
    const oldFile = path.join(roomStore.roomDir(refRoomId), before.image.file);
    const movedId = roomStore.moveImageToGallery(refRoomId);
    const moved = roomStore.loadState(refRoomId);
    assert.equal(moved.image.galleryId, movedId);
    assert.equal(roomStore.list()[0].galleryId, movedId);
    assert.ok(!fs.existsSync(oldFile) && roomStore.loadImage(moved).data.equals(webp));
    assert.deepEqual([moved.groups, moved.puzzle], [before.groups, before.puzzle]);
    assert.ok(gs.readRawFile(movedId).item.usedRoomIds.includes(refRoomId));
    assert.equal(roomStore.moveImageToGallery(refRoomId), movedId, 'a second move changes nothing');
    // if the gallery cannot keep the picture, the puzzle keeps its own
    roomStore.materializeGalleryItems([movedId], gs);
    const broken = { importBuffers: () => ({ itemIds: ['g_x'] }), readRawFile: () => null };
    assert.throws(() => roomStore.moveImageToGallery(refRoomId, broken));
    assert.ok(roomStore.loadImage(roomStore.loadState(refRoomId)).data.equals(webp));
    gs.remove([movedId]);

    // hideCompleted in library-logic filters completed rooms out of 'all'
    const rooms = [
      { id: 'r1', name: 'Open', pieces: 100, progress: 0.3, meta: {} },
      { id: 'r2', name: 'Done', pieces: 100, progress: 1, completedAt: 1000, meta: {} },
    ];
    assert.equal(filterAndSortRooms(rooms, { status: 'all', hideCompleted: true }).length, 1);
    assert.equal(filterAndSortRooms(rooms, { status: 'completed', hideCompleted: true }).length, 1);

    // 4. Profile archive (.prprofile) exports and imports Gallery & Packs with SHA-256 dedup on merge
    const ud = path.join(tmp, 'userdata');
    const ps = new ProfileStorage(ud);
    const activeId = ps.data.activeId;
    const profGal = new GalleryStorage(ps.galleryDir(activeId));
    profGal.importPaths([srcPack]);
    const expInfo = getProfileExportInfo(ps, activeId);
    assert.equal(expInfo.gallery.count, 1);
    assert.equal(expInfo.gallery.packsCount, 1);

    const archFile = path.join(tmp, 'backup.prprofile');
    const expRes = exportProfileArchive(ps, activeId, archFile, { gallery: true });
    assert.equal(expRes.galleryCount, 1);
    assert.equal(expRes.includes.gallery, true);

    const insp = inspectProfileArchive(archFile);
    assert.equal(insp.includes.gallery, true);
    assert.equal(insp.gallery.count, 1);

    // Import as new profile -> gallery transferred completely
    const impNew = importProfileArchive(ps, archFile, { mode: 'new', name: 'Clone', gallery: true });
    assert.equal(impNew.imported.galleryCount, 1);
    const cloneGal = new GalleryStorage(ps.galleryDir(impNew.imported.profileId)).list();
    assert.equal(cloneGal.items.length, 1);
    assert.equal(cloneGal.packs.length, 1);
    assert.equal(cloneGal.packs[0].name, 'FriendPack');

    // Merge same archive into clone -> SHA-256 skips duplicate gallery item
    const impMerge = importProfileArchive(ps, archFile, { mode: 'merge', targetProfileId: impNew.imported.profileId, gallery: true });
    assert.equal(impMerge.imported.galleryCount, 0);
    assert.equal(new GalleryStorage(ps.galleryDir(impNew.imported.profileId)).list().items.length, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Gallery Inbox nested packs, rollup counts, clean labels & skip already-tagged in bulk auto-tag', () => {
  // 1. Hierarchical pack sanitization + cycle protection
  const packs = sanitizeGalleryPacks([
    { id: INBOX_PACK_ID, name: 'Inbox', color: '#4da6ff', icon: 'download', parentId: null, system: true },
    { id: 'pk_a1', name: 'seraziel', color: '#52c480', icon: 'folder', parentId: INBOX_PACK_ID },
    { id: 'pk_a2', name: 'artist_two', color: '#e9a84c', icon: 'folder', parentId: INBOX_PACK_ID },
    { id: 'pk_cyc1', name: 'Cyc1', parentId: 'pk_cyc2' },
    { id: 'pk_cyc2', name: 'Cyc2', parentId: 'pk_cyc1' },
  ]);
  assert.equal(packs.find((p) => p.id === 'pk_a1').parentId, INBOX_PACK_ID);
  assert.equal(packs.find((p) => p.id === 'pk_cyc1').parentId, null, 'cycle broken');
  assert.equal(packDisplayPath(packs, 'pk_a1'), 'Inbox / seraziel');
  assert.equal(packSubtreeIds(packs, INBOX_PACK_ID).size, 3);

  // Filtering by Inbox includes items from all child author packs, and counts roll up into Inbox
  const items = [
    { id: 'g1', name: 'a', packId: 'pk_a1', rating: 'sfw', tags: ['wolf'], addedAt: 1 },
    { id: 'g2', name: 'b', packId: 'pk_a2', rating: 'sfw', tags: ['fox'], addedAt: 2 },
    { id: 'g3', name: 'c', packId: null, rating: 'sfw', tags: ['meta:png'], addedAt: 3 },
  ];
  assert.equal(filterAndSortGallery(items, { packId: INBOX_PACK_ID }, packs).length, 2);
  assert.equal(filterAndSortGallery(items, { packId: 'pk_a1' }, packs).length, 1);
  const cnts = collectGalleryCounts(items, {}, packs);
  assert.equal(cnts.pack[INBOX_PACK_ID], 2);
  assert.equal(cnts.pack.pk_a1, 1);
  assert.equal(cnts.pack.pk_a2, 1);
  assert.equal(cnts.pack.none, 1);

  // 2. GalleryStorage Inbox creation + bulk auto-tag skipping already-tagged items + queue pause/resume/persistence
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'puzzle-room-inbox-'));
  try {
    const gs = new GalleryStorage(tmp);
    const authorPack = gs._ensurePackByName('seraziel', { parentId: INBOX_PACK_ID });
    assert.ok(gs.data.packs.some((p) => p.id === INBOX_PACK_ID && p.system));
    assert.equal(gs.data.packs.find((p) => p.id === authorPack).parentId, INBOX_PACK_ID);

    const buf1 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x11]);
    const buf2 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x22]);
    const imp = gs.importBuffers([
      { name: 'tagged.png', data: buf1, tags: ['seraziel', 'wolf'], packId: authorPack },
      { name: 'untagged.png', data: buf2, tags: [], packId: authorPack },
    ]);
    assert.equal(imp.added, 2);
    const [idTagged, idUntagged] = imp.addedIds;

    // Selecting ONLY already-tagged items -> 0 queued, skippedAlreadyTagged = 1
    const allTaggedCheck = gs.enqueueBooruTag([idTagged], { skipTagged: true });
    assert.equal(allTaggedCheck.toScan, 0);
    assert.equal(allTaggedCheck.skippedAlreadyTagged, 1);
    assert.equal(allTaggedCheck.job, null);

    // Selecting ALL items (1 tagged + 1 untagged) -> skips tagged item automatically
    gs.queue.running = true; // hold runner to inspect queued job synchronously
    const bulkRes = gs.enqueueBooruTag([idTagged, idUntagged]);
    assert.equal(bulkRes.toScan, 1);
    assert.equal(bulkRes.skippedAlreadyTagged, 1);
    assert.equal(bulkRes.job.status, 'queued');

    // Boards give long tag lists: all of them are kept for achievements, and lists cut by older versions are looked up again
    const many = Array.from({ length: 150 }, (_, i) => 'tag_' + i);
    const cut = sanitizeGalleryItem({ id: 'g_cut', file: 'g_cut.png', tags: ['wolf'], booruSource: 'e621', booruTags: many.slice(0, 60) });
    assert.equal(needsTagLookup(cut), true);
    assert.equal(sanitizeRoomBooru({ site: 'e621', rating: 'sfw', tags: many }).tags.length, 150);
    setBooruInfo(cut, 'e621', { tags: many, rating: 'sfw' });
    assert.equal(sanitizeGalleryItem(cut).booruTags.length, 150);
    assert.equal(needsTagLookup(cut), false);
    assert.equal(needsTagLookup({ ...cut, booruTags: many.slice(0, 60), booruFull: true }), false, 'a post with exactly 60 tags is not asked for again');

    // Pause, resume, persist & reload (queued/running jobs load as paused)
    assert.equal(gs.pauseBooruJob(bulkRes.job.id), true);
    assert.equal(gs.getBooruQueueState().jobs[0].status, 'paused');
    assert.equal(gs.resumeBooruJob(bulkRes.job.id), true);
    assert.equal(gs.getBooruQueueState().jobs[0].status, 'queued');

    const gs2 = new GalleryStorage(tmp);
    assert.equal(gs2.getBooruQueueState().jobs.length, 1);
    assert.equal(gs2.getBooruQueueState().jobs[0].status, 'paused');
    assert.equal(gs2.removeBooruJob(bulkRes.job.id), true);
    assert.equal(gs2.getBooruQueueState().jobs.length, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Nested Puzzles folders, rollup counts, tree drag-reorder & step move', () => {
  const rawFolders = [
    { id: 'f_root', name: 'Art', color: '#4da6ff', icon: 'folder', parentId: null },
    { id: 'f_sub1', name: 'Landscapes', color: '#52c480', icon: 'folder', parentId: 'f_root' },
    { id: 'f_sub2', name: 'Portraits', color: '#e9a84c', icon: 'folder', parentId: 'f_root' },
    { id: 'f_other', name: 'Animals', color: '#b47cff', icon: 'star', parentId: null },
    { id: 'f_cyc', name: 'Cyc', color: '#e9a84c', icon: 'folder', parentId: 'f_cyc' },
  ];
  const folders = sanitizeFolders(rawFolders);
  assert.equal(folders.find((f) => f.id === 'f_sub1').parentId, 'f_root');
  assert.equal(folders.find((f) => f.id === 'f_cyc').parentId, null, 'self-parent cleared');
  assert.equal(folderDisplayPath(folders, 'f_sub1'), 'Art / Landscapes');
  assert.equal(folderSubtreeIds(folders, 'f_root').size, 3);

  const rooms = [
    { id: 'r1', name: 'Mountain', pieces: 200, meta: { folderId: 'f_sub1', rating: 'sfw', tags: [] } },
    { id: 'r2', name: 'Face', pieces: 200, meta: { folderId: 'f_sub2', rating: 'sfw', tags: [] } },
    { id: 'r3', name: 'Cat', pieces: 200, meta: { folderId: 'f_other', rating: 'sfw', tags: [] } },
  ];
  assert.equal(filterAndSortRooms(rooms, { folderId: 'f_root' }, folders).length, 2);
  assert.equal(filterAndSortRooms(rooms, { folderId: 'f_sub1' }, folders).length, 1);
  const counts = collectLibraryCounts(rooms, {}, folders);
  assert.equal(counts.folder.f_root, 2);
  assert.equal(counts.folder.f_sub1, 1);
  assert.equal(counts.folder.f_other, 1);

  // Move sibling up / down
  const movedUp = moveTreeNodeStep(folders, 'f_sub2', -1);
  const subOrder = movedUp.filter((f) => f.parentId === 'f_root').map((f) => f.id);
  assert.deepEqual(subOrder, ['f_sub2', 'f_sub1']);

  // Drag reorder: nest f_other inside f_root, then promote back to root
  const nested = reorderTreeNode(folders, 'f_other', 'f_root', 'inside');
  assert.equal(nested.find((f) => f.id === 'f_other').parentId, 'f_root');
  // Prevent cycle: dragging f_root inside its own child f_sub1 is a no-op
  assert.equal(reorderTreeNode(nested, 'f_root', 'f_sub1', 'inside'), nested);
  // Promote f_sub1 to top level before f_root
  const promoted = reorderTreeNode(folders, 'f_sub1', 'f_root', 'before');
  assert.equal(promoted.find((f) => f.id === 'f_sub1').parentId, null);
  assert.equal(promoted[0].id, 'f_sub1');
});

test('Gallery thumbnails load on demand: list() carries none, thumbs() is limited to valid ids', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-thumbs-'));
  try {
    const dir = path.join(tmp, 'gallery');
    fs.mkdirSync(path.join(dir, 'thumbs'), { recursive: true });
    const item = (id, mime, file) => ({ id, file, mime, name: id, sha256: id, tags: [] });
    fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ packs: [], items: [
      item('g_pic', 'image/jpeg', 'g_pic.jpg'), item('g_vid', 'video/mp4', 'g_vid.mp4'), item('g_vid2', 'video/mp4', 'g_vid2.mp4'),
    ] }));
    fs.writeFileSync(path.join(dir, 'thumbs', 'g_pic.jpg'), 'abc');
    fs.writeFileSync(path.join(dir, 'thumbs', 'g_vid2.jpg'), 'def');
    const gs = new GalleryStorage(dir);
    const { items } = gs.list();
    assert.ok(items.every((x) => !('thumbUrl' in x)));
    assert.deepEqual(items.map((x) => x.needsThumb), [false, true, false]);
    assert.deepEqual(gs.thumbs(['g_pic', 'g_vid', '../x', 'g_none']), { g_pic: 'data:image/jpeg;base64,YWJj', g_vid: null });
    assert.deepEqual(gs.thumbs(null), {});
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

await testAsync('ThumbLoader batches, shares requests, survives errors and limits memory', async () => {
  const calls = [];
  const L = new ThumbLoader(async (ids) => { calls.push(ids); return Object.fromEntries(ids.map((id) => [id, id === 'none' ? null : id.padEnd(10, '.')])); }, { batchSize: 2, maxChars: 25 });
  const res = await Promise.all(['a', 'b', 'c', 'c', 'none'].map((id) => L.load(id)));
  assert.deepEqual(res.map((x) => x && x[0]), ['a', 'b', 'c', 'c', null]);
  assert.deepEqual(calls, [['none', 'c'], ['b', 'a']], 'newest first, no duplicates');
  assert.ok(L.chars <= 25 && L.cache.size === 2, 'old thumbnails are dropped');
  assert.equal(L.get('c'), null);
  L.retain(new Set(['a']));
  assert.deepEqual([...L.cache.keys()], ['a']);
  assert.equal(L.chars, 10);

  let fail = true;
  const warn = console.warn;
  console.warn = () => {};
  try {
    const F = new ThumbLoader(async (ids) => { if (fail) throw new Error('x'); return { [ids[0]]: 'ok' }; });
    assert.equal(await F.load('z'), null);
    fail = false;
    assert.equal(await F.load('z'), 'ok', 'a failed thumbnail can be asked for again');
  } finally { console.warn = warn; }
});

test('The version is the same everywhere it is written', () => {
  const root = new URL('../', import.meta.url);
  const read = (f) => fs.readFileSync(new URL(f, root), 'utf8');
  const v = JSON.parse(read('package.json')).version;
  assert.equal(APP_VERSION, v);
  // the Nix package build does not contain every file, so check the ones that exist
  const has = (f, text) => { if (fs.existsSync(new URL(f, root))) assert.ok(read(f).includes(text), `${f}: ${text}`); };
  has('package-lock.json', `"version": "${v}"`);
  has('android/app/src/main/AndroidManifest.xml', `android:versionName="${v}"`);
  has('android/app/src/main/java/fun/puzzleroom/app/MainActivity.java', `APP_VERSION = "${v}"`);
  has('README.md', `**${v}**`);
  has('README.en.md', `**${v}**`);
  has('CHANGELOG.md', `## ${v}`);
});

test('Gallery records from disk and from foreign archives are sanitized', () => {
  const good = sanitizeGalleryItem({ id: 'g_1abc', file: 'g_1abc.png', mime: 'image/png', name: 'A', tags: ['Blue Sky', 5], rating: 'nsfw', width: 10.4, height: 20, addedAt: 5, usedRoomIds: ['r-1', {}, '../x'] });
  assert.deepEqual([good.width, good.height, good.rating, good.usedRoomIds], [10, 20, 'nsfw', ['r-1']]);
  assert.equal(sanitizeGalleryItem({ id: 'g_1abc', file: '../../evil.png' }), null);
  assert.equal(sanitizeGalleryItem({ id: '../x', file: 'a.png' }), null);
  const odd = sanitizeGalleryItem({ id: 'g_2', file: 'g_2.png', mime: 'text/html', name: { a: 1 }, tags: 'x', rating: 'constructor', source: 5, md5: 'zz', extra: '<b>', thumb: '../t.jpg' });
  assert.deepEqual([odd.mime, odd.name, odd.rating, odd.source, odd.md5, odd.thumb, 'extra' in odd], ['image/jpeg', 'Image', 'sfw', '', '', null, false]);
  assert.equal(sniffMime(Buffer.from('<!doctype html><html>')), null);
});

test('Extended achievements: strict 300+ minimum everywhere, Art & Scenery, verified Booru tags, keyboard, frame/centre, devices, points and themes', () => {
  // 1. Strict 300+ anti-cheese: 9pc & 250pc only unlock explicit low-tier warmups, NEVER 300+ modes/devices/Art/After Dark
  const p = createProfile({ id: 'p_exp', name: 'Explorer' });
  applyProfileEvent(p, { type: 'afterDark', on: true });
  for (const [roomId, pieces] of [['tiny-1', 9], ['small-250', 250]]) {
    applyProfileEvent(p, {
      type: 'complete', roomId, pieces, rotation: true, flip: true, boxMode: true, zen: true,
      isVideo: true, fromPool: true, mystery: true, doubleSided: true, style: 'square', chaos: 6,
      fairPlay: true, lockRules: true, coop: true,
      keyboardOnly: true, frameFirst: true, centerFirst: true, devicePlatform: 'linux', deviceArch: 'arm64',
      booru: { site: 'e621', rating: 'nsfw', tags: ['anthro', 'yuri', 'lingerie', 'leonardo_da_vinci', 'landscape'] },
      activeMs: 5 * 3600000, createdAt: Date.now() - 100 * 86400000, ts: Date.UTC(2026, 4, 10, 12, 0),
    });
  }
  assert.deepEqual(Object.keys(p.achievements).filter((id) => !/^(quests|qsets|weekly)_/.test(id)).sort(), ['first_any', 'warmup_100', 'warmup_200']);

  // 1b. Low-tier sprint warmups (100+ <8m, 200+ <15m) + difficulty multiplier + level curve up to 999
  const pWarm = createProfile({ id: 'p_warm', name: 'Sprinter' });
  const rWarm = applyProfileEvent(pWarm, {
    type: 'complete', roomId: 's200', pieces: 200, activeMs: 6 * 60000,
    rotation: true, flip: true, boxMode: true, zen: true, chaos: 4,
    ts: Date.UTC(2026, 4, 10, 12, 0),
  });
  assert.ok(rWarm.diffMult >= 1.9, 'debuffs stack difficulty XP multiplier');
  assert.ok(pWarm.achievements.sprint_100 && pWarm.achievements.sprint_200);
  assert.ok(!pWarm.achievements.fast_puzzle, '200pc must NOT unlock 300+ fast_puzzle');
  pWarm.xp = 30000000;
  applyProfileEvent(pWarm, { type: 'check' });
  assert.equal(levelFromXp(pWarm.xp).level, 999);
  assert.ok(pWarm.achievements.level_50 && pWarm.achievements.level_99 && pWarm.achievements.level_250 && pWarm.achievements.level_500 && pWarm.achievements.level_999);

  // 2. Manual/unverified puzzle (350 pieces) without booru object unlocks puzzles_1 & snail_pace, NEVER Booru/Art/After Dark
  applyProfileEvent(p, {
    type: 'complete', roomId: 'unverified-1', pieces: 350, booru: null, activeMs: 4.5 * 3600000,
  });
  assert.ok(p.achievements.puzzles_1);
  assert.ok(p.achievements.snail_pace, '4.5h on 350pc puzzle unlocks snail_pace');
  assert.ok(!p.achievements.booru_collector_1);
  assert.ok(!p.achievements.art_puzzles_1);
  assert.ok(!p.achievements.ad_first_nsfw);

  // 3. Verified Booru NSFW puzzle (320 pieces) unlocks After Dark tags + chained tag master + devices + modes
  applyProfileEvent(p, {
    type: 'complete', roomId: 'ad-1', pieces: 320,
    isVideo: true, fromPool: true, noLock: true, noMultiSelect: true, snap: 0.12,
    chaos: 5.8, rotation: true, zen: true, keyboardOnly: true, frameFirst: true,
    devicePlatform: 'linux', deviceArch: 'arm64',
    hour: 2, createdAt: Date.now() - 8 * 86400000, activeMs: 12 * 60000,
    booru: { site: 'e621', rating: 'nsfw', tags: ['anthro', 'cat_ears', 'lingerie', 'bikini', 'maid'] },
  });
  for (const okId of [
    'booru_collector_1', 'booru_video', 'video_puzzle', 'gallery_pool_1', 'strict_snap',
    'no_lock_100', 'no_multi_100', 'chaos_absurd', 'keyboard_only', 'frame_first',
    'device_linux', 'device_arm', 'fast_puzzle', 'fast_100', 'fast_300', 'midnight_complete', 'comeback_kid',
    'ad_first_nsfw', 'ad_nsfw_video', 'ad_nsfw_night', 'ad_nsfw_zen_rot', 'ad_nsfw_fast',
    'ad_tag_anthro', 'ad_tag_kemonomimi', 'ad_tag_lingerie', 'ad_tag_swimwear', 'ad_tag_costume',
    'ad_nsfw_tag_master',
  ]) {
    assert.ok(p.achievements[okId], `expected ${okId} to unlock`);
  }

  // 4. Complete remaining 85 After Dark tag groups + all 25 combos + 1000pc locked Fair Play blank canvas + Windows
  applyProfileEvent(p, {
    type: 'complete', roomId: 'ad-2', pieces: 1000, fairPlay: true, lockRules: true,
    rotation: true, flip: true, boxMode: true, doubleSided: true, chaos: 4.5, mystery: true,
    keyboardOnly: true, centerFirst: true, coop: true, activeMs: 20 * 60000, hour: 6,
    createdAt: Date.now() - 95 * 86400000,
    flatPct: 75, devicePlatform: 'win32',
    booru: {
      site: 'gelbooru', rating: 'nsfw',
      tags: [
        'anthro', 'lingerie', 'maid',
        'wolf', 'bunny', 'dragon', 'elf', 'succubus', 'bondage', 'yuri', 'yaoi', 'couple', 'solo', 'threesome',
        'femboy', 'futanari', 'milf', 'tomboy', 'goth', 'glasses', 'office', 'onsen', 'bedroom', 'barefoot',
        'giantess', 'outdoors', 'armpits', 'thick_thighs', 'midriff', 'bare_back', 'ass_focus', 'cleavage',
        'petite', 'bbw', 'sweat', 'tanlines', 'freckles', 'ahegao', 'heterochromia', 'twintails', 'pregnant',
        'fellatio', 'paizuri', 'footjob', 'handjob', 'anal', 'vibrator', 'petplay', 'femdom', 'maledom',
        'creampie', 'mirror', 'kimono', 'bodysuit', 'nurse', 'nun', 'gym_uniform', 'hoodie', 'pantyhose',
        'naked_ribbon', 'kitsune', 'slime_girl', 'vampire', 'android', 'harpy', 'mermaid', 'hyena', 'mouse',
        'vore', 'inflation', 'hypnosis', 'cum_on_face', 'receiving_pov', 'double_penetration', 'doggystyle',
        'cowgirl_position', 'mating_press', 'gloryhole', 'oviposition', 'hyper', 'chastity_cage', 'lactation',
        'watersports', 'spanking', 'undressing', 'french_kiss', 'taur', 'latex',
      ],
    },
  });
  assert.ok(p.achievements.ad_nsfw_tag_15, '15+ After Dark tag groups unlock Broad horizons');
  assert.ok(p.achievements.ad_nsfw_tag_30, '30+ After Dark tag groups unlock Tastemaker');
  assert.ok(p.achievements.ad_nsfw_tag_50, '50+ After Dark tag groups unlock Grand archivist of desire');
  assert.ok(p.achievements.ad_nsfw_tag_70, '70+ After Dark tag groups unlock Master of seventy tastes');
  assert.ok(p.achievements.ad_nsfw_tag_all, 'all 90 After Dark tag groups unlock Complete encyclopedia');
  assert.ok(p.achievements.ad_tag_armpits);
  assert.ok(p.achievements.ad_tag_footplay);
  assert.ok(p.achievements.ad_tag_vore);
  assert.ok(p.achievements.ad_tag_facial_cum);
  assert.ok(p.achievements.ad_tag_pov_receiving);
  assert.ok(p.achievements.ad_combo_futa_oral);
  assert.ok(p.achievements.ad_combo_pov_facial);
  assert.ok(p.achievements.ad_combo_armpits_sweat);
  assert.ok(p.achievements.ad_combo_5);
  assert.ok(p.achievements.ad_combo_15);
  assert.ok(p.achievements.ad_combo_all, 'all 25 After Dark combos unlock Combo grandmaster');
  assert.ok(p.achievements.fair_play_1000);
  assert.ok(p.achievements.fast_500);
  assert.ok(p.achievements.fast_1000);
  assert.ok(p.achievements.dawn_complete);
  assert.ok(p.achievements.fossil_hunter);
  assert.equal(p.stats.puzzles1000, 1);
  assert.equal(p.stats.adNsfw1000Puzzles, 1);
  assert.ok(p.achievements.ad_nsfw_300);
  assert.ok(p.achievements.ad_nsfw_500_fair);
  assert.ok(p.achievements.ad_nsfw_1000);
  assert.ok(p.achievements.ad_nsfw_locked_rot);
  assert.ok(p.achievements.ad_nsfw_box);
  assert.ok(p.achievements.ad_nsfw_flip);
  assert.ok(p.achievements.ad_nsfw_double);
  assert.ok(p.achievements.ad_nsfw_chaos);
  assert.ok(p.achievements.ad_nsfw_mystery);
  assert.ok(p.achievements.ad_nsfw_keyboard);
  assert.ok(p.achievements.ad_nsfw_frame_first);
  assert.ok(p.achievements.ad_nsfw_center_first);
  assert.ok(p.achievements.ad_nsfw_coop);
  assert.ok(p.achievements.mono_fair);
  assert.ok(p.achievements.blank_canvas);
  assert.ok(p.achievements.blank_canvas_1000);
  assert.ok(p.achievements.archaeologist);
  assert.ok(p.achievements.hardcore_trinity);
  assert.ok(p.achievements.keyboard_only_fair);
  assert.ok(p.achievements.center_first);
  assert.ok(p.achievements.device_windows);
  assert.ok(p.achievements.device_2);

  // 4b. Verify e621 renamed intersex/gynomorph + receiving_pov + cum_on_face tags trigger futa_oral & pov_facial (300+ pieces)
  const pE621 = createProfile({ id: 'p_e621', name: 'E621' });
  applyProfileEvent(pE621, { type: 'afterDark', on: true });
  applyProfileEvent(pE621, {
    type: 'complete', roomId: 'e621-1', pieces: 300,
    booru: { site: 'e621', rating: 'nsfw', tags: ['gynomorph', 'oral', 'receiving_pov', 'cum_on_face'] },
  });
  assert.ok(pE621.achievements.ad_tag_futa);
  assert.ok(pE621.achievements.ad_combo_futa_oral);
  assert.ok(pE621.achievements.ad_combo_pov_facial);
  assert.ok(pE621.achievements.ad_combo_pov_oral);

  // 4c. Verify Art & Scenery (famous painters, fine art styles, landscapes, architecture, combos, metas - 300+ SFW Booru)
  const pArt = createProfile({ id: 'p_art', name: 'Curator' });
  applyProfileEvent(pArt, { type: 'afterDark', on: true });
  applyProfileEvent(pArt, {
    type: 'complete', roomId: 'art-1', pieces: 3000, fairPlay: true,
    booru: {
      site: 'safebooru', rating: 'sfw',
      tags: [
        'leonardo_da_vinci', 'starry_night', 'claude_monet', 'ukiyo-e', 'alphonse_mucha', 'salvador_dali',
        'johannes_vermeer', 'sandro_botticelli', 'edvard_munch', 'pablo_picasso', 'zdzislaw_beksinski',
        'ivan_aivazovsky', 'studio_ghibli', 'wlop', 'oil_painting_(medium)', 'stained_glass',
        'landscape', 'mountains', 'forest', 'ocean', 'waterfall', 'sakura', 'desert', 'snow', 'autumn',
        'meadow', 'clouds', 'sunset', 'starry_sky', 'rain', 'cave', 'nebula',
        'cityscape', 'cyberpunk', 'castle', 'torii', 'venice', 'library', 'train', 'steampunk',
        'floating_island', 'overgrown', 'fireworks', 'mecha', 'still_life', 'piano',
        'cat', 'wolf', 'owl', 'whale', 'deer', 'butterfly', 'dragon', 'portrait', 'monochrome',
        'pixel_art', 'chibi', 'gothic', 'samurai', 'world_map',
      ],
    },
  });
  assert.ok(pArt.achievements.size_3000);
  assert.ok(pArt.achievements.art_puzzles_1);
  assert.ok(pArt.achievements.art_1000);
  assert.ok(pArt.achievements.art_tag_art_davinci);
  assert.ok(pArt.achievements.art_tag_art_vangogh);
  assert.ok(pArt.achievements.art_tag_art_hokusai);
  assert.ok(pArt.achievements.art_tag_sc_landscape);
  assert.ok(pArt.achievements.art_combo_ukiyoe_ocean);
  assert.ok(pArt.achievements.art_combo_rain_cyberpunk);
  assert.ok(pArt.achievements.art_masters_3);
  assert.ok(pArt.achievements.art_masters_8);
  assert.ok(pArt.achievements.art_masters_all, 'all 16 famous painter/style tags unlock Grand Louvre');
  assert.ok(pArt.achievements.art_combo_5);
  assert.ok(pArt.achievements.art_combo_all, 'all 15 Art & Scenery combos unlock Master of vistas');
  assert.ok(pArt.achievements.art_tag_5);
  assert.ok(pArt.achievements.art_tag_15);
  assert.ok(pArt.achievements.art_tag_30);
  assert.ok(pArt.achievements.art_tag_45);
  assert.ok(pArt.achievements.art_tag_all, 'all 60 Art & Scenery tags unlock Museum of everything');

  // 5. Points, theme hours, settings tinkering, flips, undos, overkill tables
  applyProfileEvent(p, { type: 'snap', n: 5, pts: 10000 });
  assert.ok(p.achievements.points_1k);
  assert.ok(p.achievements.points_10k);
  for (let i = 0; i < 120; i++) applyProfileEvent(p, { type: 'tick', ms: 300000, theme: 'cozy' });
  assert.ok(p.achievements.theme_hours_10);
  applyProfileEvent(p, { type: 'settings', keys: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'], theme: 'cozy', rebindMove: true });
  for (const th of ['cafe', 'forest', 'sea', 'lavender']) applyProfileEvent(p, { type: 'settings', theme: th });
  assert.ok(p.achievements.tinkerer_10);
  assert.ok(p.achievements.theme_5);
  assert.ok(p.achievements.rebind_move);
  applyProfileEvent(p, { type: 'flip', n: 100 });
  for (let i = 0; i < 25; i++) applyProfileEvent(p, { type: 'undo' });
  applyProfileEvent(p, { type: 'tableCreate', n: 1, totalTables: 10 });
  assert.ok(p.achievements.flip_frenzy);
  assert.ok(p.achievements.undo_oops);
  assert.ok(p.achievements.overkill_tables);

  // 6. Authoritative Room.place: ptr flag, frameFirst, and booru privacy in snapshot()
  const R = mkRoom({ cols: 6, rows: 6, options: { noStacking: false }, booru: { site: 'e621', rating: 'nsfw', tags: ['anthro'] } });
  assert.equal('booru' in R.snapshot(), false, 'snapshot hides private booru tags from guests');
  R.pour(100, 'main', 0, 0);
  // Move inner pieces out of the way deterministically so random pour never accidentally snaps one
  for (let pid = 0; pid < 36; pid++) {
    const r = Math.floor(pid / 6), c = pid % 6;
    if (r === 0 || r === 5 || c === 0 || c === 5) continue;
    R.place('c', 'A', [putPiece(R, pid, 700, 500)], { snap: false, ptr: false });
  }
  // Assemble ONLY the 20 outer border pieces using keyboard-only (ptr: false)
  for (let pid = 0; pid < 36; pid++) {
    const r = Math.floor(pid / 6), c = pid % 6;
    if (r !== 0 && r !== 5 && c !== 0 && c !== 5) continue;
    const x = -500 + c * (R.geo.pw) + R.geo.pw / 2;
    const y = -400 + r * (R.geo.ph) + R.geo.ph / 2;
    R.place('c', 'A', [putPiece(R, pid, x, y)], { snap: true, ptr: false });
  }
  assert.equal(R.s.stats.frameFirst, true, 'frameFirst detected authoritatively');
  assert.ok(!R.s.stats.usedPointer, 'keyboard-only kept usedPointer false');
  // One mouse click permanently marks usedPointer = true
  R.place('c', 'A', [putPiece(R, 7, 0, 0)], { snap: false, ptr: true });
  assert.equal(R.s.stats.usedPointer, true);
});

console.log('Many pictures in one puzzle');

const SHEET_SIZES = [{ w: 1600, h: 900 }, { w: 900, h: 1600 }, { w: 1000, h: 1000 }, { w: 3000, h: 1000 }, { w: 640, h: 480 }];
const sheetRoom = (extra = {}, sizes = SHEET_SIZES, target = 200) => {
  const plan = planSheet(sizes, target);
  return { plan, state: createRoomState({ id: 'm', name: 'm', image: { width: plan.width, height: plan.height }, cols: plan.count, rows: 1, parts: plan.parts, chaos: 1, style: 'classic', seed: 'M', ...extra }) };
};

test('sheet: pictures do not touch, keep their shape and get pieces of the same size', () => {
  for (const n of [2, 5, 20, 40]) {
    const sizes = Array.from({ length: n }, (_, i) => SHEET_SIZES[i % 5]);
    const p = planSheet(sizes, 500);
    assert.ok(p.width <= 8192 && p.height <= 8192 && p.width * p.height <= 41e6, `${n}: ${p.width}x${p.height}`);
    assert.ok(Math.abs(p.count - 500) < 130, `${n}: ${p.count} pieces`);
    p.parts.forEach((a, i) => {
      assert.ok(a.x > 0 && a.y > 0 && a.x + a.w < p.width && a.y + a.h < p.height);
      assert.ok(Math.abs(Math.log((a.w / a.h) / (sizes[i].w / sizes[i].h))) < 0.5, 'shape');
      assert.ok(Math.abs(Math.sqrt((a.w / a.cols) * (a.h / a.rows)) / p.piece - 1) < 0.03, 'piece size');
      for (const b of p.parts.slice(i + 1)) assert.ok(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y, 'overlap');
    });
  }
});

test('sheet: pieces belong to their picture and only have neighbours there', () => {
  const { state } = sheetRoom();
  const geo = new Room(state).geo;
  assert.equal(geo.count, state.puzzle.cols * state.puzzle.rows);
  for (const p of geo.pieces) {
    assert.equal(geo.pieces[p.id], p);
    const r = geo.parts[p.part];
    assert.ok(p.bbox.x0 >= r.x - 0.01 && p.bbox.y0 >= r.y - 0.01 && p.bbox.x1 <= r.x + r.w + 0.01 && p.bbox.y1 <= r.y + r.h + 0.01);
    for (const q of geo.neighbors(p.id)) { assert.equal(geo.pieces[q].part, p.part); assert.ok(geo.neighbors(q).includes(p.id)); }
  }
});

test('sheet: the room is complete only when every picture is whole', () => {
  const R = new Room(sheetRoom({}, SHEET_SIZES.slice(0, 3), 40).state);
  let done = 0, last = 0;
  R.clampToBoard = () => {};
  for (const g of Object.values(R.s.groups)) { g.x = R.geo.pieces[g.pieces[0]].part * 50000; g.y = 0; } // the pictures lie far from each other
  for (let k = 0; k < 40; k++) for (const g of Object.values(R.s.groups)) {
    if (!R.s.groups[g.id]) continue;
    const res = R.place('c', 'P', [{ gid: g.id, x: g.x, y: g.y }], { snap: true });
    if (res.completed) { done++; assert.equal(Object.keys(R.s.groups).length, 3); }
    assert.ok(R.progress() >= last); last = R.progress();
  }
  assert.equal(done, 1); assert.equal(last, 1);
  assert.ok(R.s.stats.completedAt);
});

test('sheet: start layouts put every piece on the board, heap in the middle, pictures apart', () => {
  for (const layout of ['ring', 'heap', 'parts']) for (const order of [1, 0]) for (const n of [2, 5, 20]) {
    const { state } = sheetRoom({ layout, options: { order } }, Array.from({ length: n }, (_, i) => SHEET_SIZES[i % 5]), 300);
    const R = new Room(state), B = state.board, size = Math.max(R.geo.pw, R.geo.ph);
    const at = Object.values(state.groups).map((g) => ({ ...R.groupCenterWorld(g), part: R.geo.pieces[g.pieces[0]].part }));
    for (const p of at) assert.ok(p.x > B.x0 && p.x < B.x1 && p.y > B.y0 && p.y < B.y1, `${layout} ${n}`);
    if (layout === 'heap') assert.ok(at.every((p) => Math.hypot(p.x, p.y) < Math.sqrt(at.length) * size), 'one heap');
    if (layout === 'parts' && order === 1) {
      const A = state.assembly;
      assert.ok(at.every((p) => p.x < A.x0 || p.x > A.x1 || p.y < A.y0 || p.y > A.y1), 'assembly area is free');
      const boxes = R.geo.parts.map((_, i) => at.filter((p) => p.part === i)).map((l) => [Math.min(...l.map((p) => p.x)), Math.max(...l.map((p) => p.x)), Math.min(...l.map((p) => p.y)), Math.max(...l.map((p) => p.y))]);
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok(a[1] < b[0] || b[1] < a[0] || a[3] < b[2] || b[3] < a[2], 'blocks are apart')));
    }
  }
});

test('sheet: bad picture lists are refused, ordinary rooms stay as they were', () => {
  assert.equal(sanitizeParts([{ x: 0, y: 0, w: 5, h: 5, cols: 2, rows: 2 }]), null);
  assert.equal(sanitizeParts([{ x: 0, y: 0, w: 5, h: 5, cols: 2, rows: 2 }, { x: 'a' }]), null);
  assert.equal(sanitizeParts([1, 2].map(() => ({ x: 0, y: 0, w: 5, h: 5, cols: 9999, rows: 9999 }))), null);
  const image = { width: 400, height: 300 }, puzzle = { cols: 4, rows: 3, chaos: 2, style: 'classic', seed: 'q', cutV: 2 };
  assert.deepEqual(roomGeometry(puzzle, image).pieces, generatePuzzle({ ...puzzle, ...image }).pieces);
  assert.equal(progressOf(12, 12), 0); assert.equal(progressOf(12, 1), 1); assert.equal(progressOf(12, 3, 3), 1);
});

test('sheet: storage keeps the pictures, also after a reset', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-sheet-'));
  const st = new Storage(dir), plan = planSheet(SHEET_SIZES, 100);
  const id = st.create({ name: 'Many', image: new Uint8Array([1]), mime: 'image/jpeg', width: plan.width, height: plan.height, cols: plan.count, rows: 1, parts: plan.parts, layout: 'parts', chaos: 1 });
  const before = st.loadState(id);
  st.reset(id);
  const after = st.loadState(id);
  assert.deepEqual(after.puzzle, before.puzzle);
  assert.equal(after.puzzle.layout, 'parts');
  const [r] = st.list();
  assert.equal(r.pictures, 5); assert.equal(r.pieces, plan.count); assert.equal(r.progress, 0);
});

test('random pictures: wishes live in the profile, older profiles start with those of the device', () => {
  assert.deepEqual(createProfile({ name: 'N' }).roll, sanitizeRollData(null));
  const { roll, ...old } = createProfile({ name: 'N' });
  assert.equal(migrateProfile(old).roll, null);
  const p = migrateProfile({ ...old, roll: { cfg: { sites: ['yandere', 'nope'], tags: 'tree' }, presets: [{ name: 'Mine', cfg: {} }, { name: '' }] } });
  assert.deepEqual(p.roll.cfg.sites, ['yandere']);
  assert.equal(p.roll.presets.length, 1);
  assert.deepEqual(migrateProfile(p).roll, p.roll);
});

console.log('Modes, tags of many pictures and random picks');
{
  const small = (options, extra = {}) => createRoomState({ id: 'm1', name: 'M', image: { width: 600, height: 400 }, cols: 6, rows: 4, chaos: 1, style: 'classic', seed: 'modes', options: { noStacking: false, ...options }, ...extra });
  /** Puts the two pieces one step apart from being joined and drops the first one. */
  const join = (R, who, a, b) => {
    const A = R.s.groups[R.pieceGroup.get(a)], B = R.s.groups[R.pieceGroup.get(b)];
    return R.place(who, who, [{ gid: A.id, table: B.table, x: B.x, y: B.y, rot: B.rot }], { snap: true, release: true });
  };

  test('sticky: two pieces in hand, a join frees the hand, a taken piece too', () => {
    const R = new Room(small({ sticky: true }));
    assert.deepEqual(R.grab('a', ['g0', 'g1', 'g7']).denied, ['g7']);
    R.release('a');
    assert.deepEqual(R.grab('a', ['g7']).ok, []);
    const at = { ...R.s.groups.g7 };
    R.place('a', 'a', [{ gid: 'g7', table: 'main', x: at.x + 50, y: at.y }]);
    assert.equal(R.s.groups.g7.x, at.x);
    assert.deepEqual(R.grab('b', ['g1']).ok, ['g1']); // another player takes it over
    assert.deepEqual(R.decks.get('a').pids, [0]);
    R.release('b');
    assert.equal(R.grab('a', ['g7']).ok.length, 1);
    R.release('a');
    assert.equal(join(R, 'a', 7, 8).snaps, 1);
    assert.equal(R.decks.get('a'), undefined);
    assert.equal(R.grab('a', ['g20', 'g21']).ok.length, 2);
    assert.equal(R.letGoLate('a'), false);
    assert.equal(R.letGoLate('a', Date.now() + 61_000), true);
    const off = new Room(small({}));
    assert.equal(off.grab('a', ['g0', 'g1', 'g2', 'g3']).denied.length, 0);
  });

  test('rot: grows with play time, a join makes the part fresh, a completed puzzle is clean', () => {
    const R = new Room(small({}));
    R.s.stats.activeMs = 400_000;
    R.setOptions({ rot: true });
    assert.equal(rotLevel(R.s, R.s.groups.g0), 0);
    R.s.stats.activeMs += 300_000;
    assert.equal(rotLevel(R.s, R.s.groups.g0), 0.5);
    assert.equal(join(R, 'a', 0, 1).snaps, 1);
    assert.equal(rotLevel(R.s, R.s.groups[R.pieceGroup.get(0)]), 0);
    assert.equal(rotLevel(R.s, R.s.groups.g9), 0.5);
    R.s.stats.completedAt = 1;
    assert.equal(rotLevel(R.s, R.s.groups.g9), 0);
  });

  test('sticky and rot cannot be switched off when the rules are locked, hidden names never change', () => {
    const R = new Room(small({ sticky: true, rot: true, anon: true, lockRules: true }));
    R.setOptions({ sticky: false, rot: false, anon: false });
    assert.ok(R.s.options.sticky && R.s.options.rot && R.s.options.anon);
    assert.deepEqual(aliasOf('r1', 'Nick'), aliasOf('r1', ' nick '));
    assert.notDeepEqual(aliasOf('r1', 'Nick'), aliasOf('r2', 'Nick'));
  });

  const parts = (cols, rows) => [0, 1].map((i) => ({ x: i * 1100, y: 0, w: 1000, h: 1000, cols, rows }));
  const many = (cols, rows, extra = {}) => createRoomState({ id: 'mp', name: 'P', image: { width: 2100, height: 1000 }, parts: parts(cols, rows), chaos: 1, style: 'classic', seed: 's', options: {}, ...extra });
  const item = (id, tags, more = {}) => ({ id, tags: ['meta:wide', ...tags], usedRoomIds: ['mp'], booruSource: 'danbooru', booruRating: 'sfw', booruTags: tags, rating: 'sfw', ...more });

  test('many pictures: older rooms get the tags of all pictures once, removed ones do not come back', () => {
    const items = [item('i1', ['forest', 'river']), item('i2', ['cat', 'city'])];
    const s = many(13, 13);
    assert.equal(s.sources, undefined);
    assert.equal(linkPictures(s, (id) => items.find((x) => x.id === id), () => items), true);
    assert.deepEqual(s.meta.tags, ['forest', 'cat', 'river', 'city']);
    s.meta.tags = ['cat'];
    assert.equal(linkPictures(s, (id) => items.find((x) => x.id === id), () => items), false);
    assert.deepEqual(s.meta.tags, ['cat']);
    assert.equal(new Room(s).snapshot().sources, undefined); // private, like other library data
    assert.equal(countedBoorus(s).length, 2);
    assert.equal(countedBoorus({ ...s, puzzle: { ...s.puzzle, cols: 180 } }).length, 0);
  });

  test('many pictures: a picture that is tagged later gives its tags to the puzzle', () => {
    const plain = { id: 'i1', tags: [], usedRoomIds: ['mp'], rating: 'sfw' };
    const s = many(13, 13, { sources: [{ galleryId: 'i1' }, { galleryId: 'gone' }] });
    const find = (id) => (id === 'i1' ? plain : null);
    assert.equal(linkPictures(s, find, () => [], { isNew: true }), false);
    Object.assign(plain, item('i1', ['owl']));
    assert.equal(linkPictures(s, find), true);
    assert.deepEqual(s.meta.tags, ['owl']);
  });

  test('many pictures: a puzzle counts once with the themes of all pictures, pairs need one picture', () => {
    const p = createProfile({ name: 'T' });
    const b = (tags) => ({ site: 'danbooru', rating: 'sfw', tags });
    const [combo, req] = Object.entries(ART_COMBOS)[0];
    const alias = (g) => ART_TAG_GROUPS[g][0];
    applyProfileEvent(p, { type: 'complete', roomId: 'x1', pieces: 400, booruParts: [b([alias(req[0])]), b(req.slice(1).map(alias))] });
    assert.equal(p.stats.booruPuzzles, 1);
    for (const g of req) assert.equal(p.stats.artTagCounts[g], 1);
    assert.ok(!(p.stats.artCombosCompleted || []).includes(combo));
    applyProfileEvent(p, { type: 'complete', roomId: 'x2', pieces: 400, booruParts: [b(req.map(alias)), b(['cat'])] });
    assert.ok(p.stats.artCombosCompleted.includes(combo));
  });

  test('random from the gallery: search, pack, kind, shape, unused first', () => {
    const g = (id, more = {}) => ({ id, name: id, tags: [], mime: 'image/jpeg', width: 1600, height: 900, rating: 'sfw', addedAt: 1, ...more });
    const items = [g('a', { tags: ['forest'] }), g('b', { tags: ['forest'], usedRoomIds: ['r'], packId: 'pk' }), g('v', { mime: 'video/mp4' }), g('t', { width: 900, height: 1600 }), g('n', { rating: 'nsfw' })];
    const ids = (cfg, o) => galleryRollPool(items, cfg, { packs: [{ id: 'pk', name: 'P' }], view: { nsfwMode: 'hide' }, ...o }).map((x) => x.id).sort().join('');
    assert.equal(ids({}), 'abtv');
    assert.equal(ids({ search: 'forest' }), 'ab');
    assert.equal(ids({ used: 'only' }), 'atv');
    assert.equal(ids({ packId: 'pk' }), 'b');
    assert.equal(ids({ packId: 'deleted' }), 'abtv');
    assert.equal(ids({ kind: 'video' }), 'v');
    assert.equal(ids({}, { stills: true }), 'abt');
    assert.equal(ids({ shape: 'tall' }), 't');
    const pool = galleryRollPool(items, { search: 'forest' }, {});
    for (let i = 0; i < 20; i++) assert.equal(drawItems(pool, 1, 'first')[0].id, 'a');
    assert.equal(drawItems(pool, 5).length, 2);
    assert.equal(sanitizeRollData({ gal: { search: 'cat', used: 'oops' } }).gal.used, 'first');
  });
}

console.log(`\nAll tests passed: ${passed}`);
