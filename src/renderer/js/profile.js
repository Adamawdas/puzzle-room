// Клиентский менеджер профилей, достижений, косметики, друзей и тостов наград

import { afterDarkOpen } from '../../shared/content-policy.js';
import { sanitizeQuests } from '../../shared/quests.js';
import { sanitizeRollData } from '../../shared/board-roll.js';
import { PLAY_FEATURES, playHas, shownResult } from '../../shared/play-style.js';
import { extraOf } from '../../shared/extras.js';
import {
  RARITIES, ACH_MAP, achXp, CARD_MAX_AVATAR_BYTES,
  levelFromXp, levelRewards, isUnlocked, applyProfileEvent, reconcileWithRooms, buildProfileCard,
  upsertFriendFromCard, encodeFriendCode, decodeFriendCode,
} from '../../shared/profile-logic.js';
import { getSettings, setSettings, onSettings, DEFAULTS } from './settings.js';
import { t } from './i18n.js';
import { el } from './ui.js';
import { iconSvg } from './icons.js';
import { sfx } from './sound.js';
import { platform } from './platform.js';

let state = null;
const listeners = new Set();
const cardAvatarCache = new Map(); // profileId -> компактный dataURL <= CARD_MAX_AVATAR_BYTES
let saveTimer = null;
let savingPromise = null;

// ---------- Settings explorer achievements (only real user edits inside the Settings window) ----------
let settingsUiOpen = false;
export function setSettingsUiOpen(v) { settingsUiOpen = !!v; }
const SETTINGS_IGNORE = new Set(['rollCfg', 'rollPresets', 'libraryView', 'dismissedHolidays', 'booruCreds', 'lastPort', 'lastJoinAddress', 'nickname', 'color', 'keymap', 'zoneKeymap']);
const DEFAULT_MOVE_KEYS = { panUp: ['KeyW', 'ArrowUp'], panDown: ['KeyS', 'ArrowDown'], panLeft: ['KeyA'], panRight: ['KeyD'] };
onSettings((_s, patch) => {
  if (!settingsUiOpen || !patch || typeof patch !== 'object' || !getProfile()) return;
  const all = Object.keys(patch);
  // bulk patches (Reset all, theme presets) never count as exploring individual settings
  const keys = all.length <= 3 ? all.filter((k) => Object.hasOwn(DEFAULTS, k) && !SETTINGS_IGNORE.has(k)) : [];
  const theme = typeof patch.theme === 'string' ? patch.theme : null;
  let rebindMove = false;
  if (patch.keymap && typeof patch.keymap === 'object') {
    rebindMove = Object.entries(DEFAULT_MOVE_KEYS).some(([id, def]) =>
      Array.isArray(patch.keymap[id]) && patch.keymap[id].some((k) => typeof k === 'string' && /^Key[A-Z]$/.test(k) && !def.includes(k)));
  }
  if (!keys.length && !theme && !rebindMove) return;
  recordEvent({ type: 'settings', keys, theme, rebindMove });
});

/** Is the hidden part of the game open in the active profile? */
export const adultOpen = () => afterDarkOpen(getProfile());
/** Is this part of the game (see play-style.js) shown in the active profile? */
export const playOn = (id) => playHas(getProfile(), id);
/** Has the active profile reached the level of this table, sound or effect? What is not a reward is always open. */
export const extraOpen = (kind, id) => { const x = extraOf(kind, id), p = getProfile(); return !x || !p || isUnlocked(x, p); };

function emit(reason = 'update') {
  const p = getProfile();
  document.documentElement.classList.toggle('adult', adultOpen()); // elements with the ad-only class are visible only with it
  for (const f of PLAY_FEATURES) document.documentElement.classList.toggle('no-' + f.id, !playOn(f.id)); // elements with the f-<id> class
  for (const fn of [...listeners]) {
    try { fn(p, reason, state); } catch (e) { console.error(e); }
  }
}

export function onProfile(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getProfilesState() {
  return state;
}

export function getProfile() {
  if (!state) return null;
  return state.profiles.find((p) => p.id === state.activeId) || state.profiles[0] || null;
}

export function getAvatarUrl(profileId = state?.activeId) {
  if (!profileId || !state?.profiles) return null;
  return state.profiles.find((p) => p.id === profileId)?.avatarData || null;
}

function replaceProfileInState(updated) {
  if (!state || !updated?.id) return;
  const idx = state.profiles.findIndex((p) => p.id === updated.id);
  if (idx >= 0) state.profiles[idx] = updated;
  else state.profiles.push(updated);
}

function syncSettingsFromProfile(p) {
  if (!p) return;
  const S = getSettings();
  const patch = {};
  if (p.name && S.nickname !== p.name) patch.nickname = p.name;
  if (p.color && S.color !== p.color) patch.color = p.color;
  if (Object.keys(patch).length) setSettings(patch);
}

// Сжатие пользовательского аватара в компактную миниатюру для сетевой визитки (<= 24 КБ)
async function prepareCardAvatar(profileId, dataUrl) {
  if (!dataUrl) { cardAvatarCache.delete(profileId); return null; }
  if (dataUrl.length <= CARD_MAX_AVATAR_BYTES) {
    cardAvatarCache.set(profileId, dataUrl);
    return dataUrl;
  }
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = dataUrl; });
    const sizes = [96, 80, 64];
    const qualities = [0.78, 0.62, 0.48];
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    for (const sz of sizes) {
      c.width = sz; c.height = sz;
      ctx.clearRect(0, 0, sz, sz);
      ctx.drawImage(img, 0, 0, sz, sz);
      for (const q of qualities) {
        const out = c.toDataURL('image/webp', q);
        if (out.startsWith('data:image/webp') && out.length <= CARD_MAX_AVATAR_BYTES) {
          cardAvatarCache.set(profileId, out);
          return out;
        }
        const jpg = c.toDataURL('image/jpeg', q);
        if (jpg.length <= CARD_MAX_AVATAR_BYTES) {
          cardAvatarCache.set(profileId, jpg);
          return jpg;
        }
      }
    }
  } catch (e) {
    console.warn('Failed to compress avatar for profile card:', e);
  }
  cardAvatarCache.delete(profileId);
  return null;
}

async function refreshAllCardAvatars() {
  if (!state?.profiles) return;
  await Promise.all(state.profiles.map((p) => prepareCardAvatar(p.id, p.avatarData || null)));
}

/** True once, right after the very first start of the game. */
let firstStart = false;
export function takeFirstStart() { const v = firstStart; firstStart = false; return v; }

export async function initProfiles() {
  state = await platform.getProfiles();
  const active = getProfile();
  if (active?._fresh) {
    const S = getSettings();
    if (S.nickname && S.nickname !== 'Player') active.name = S.nickname.slice(0, 24);
    if (S.color) active.color = S.color;
    delete active._fresh;
    firstStart = true;
    const { avatarData: _av, ...payload } = active;
    const saved = await platform.saveProfile(payload);
    replaceProfileInState(saved);
  }
  if (getSettings().showAchToasts === false && getProfile()) { // the switch has moved from the settings to the profile
    getProfile().play.pops = false;
    setSettings({ showAchToasts: undefined });
    await flushProfile();
  }
  syncSettingsFromProfile(getProfile());
  await refreshAllCardAvatars();
  window.addEventListener('beforeunload', () => { flushProfile(); });
  emit('init');
  return getProfile();
}

export function scheduleSave(delayMs = 700) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { flushProfile(); }, delayMs);
}

export async function flushProfile() {
  clearTimeout(saveTimer);
  saveTimer = null;
  const p = getProfile();
  if (!p) return null;
  const run = async () => {
    try {
      const cur = getProfile();
      if (!cur) return;
      const { avatarData: _av, ...payload } = cur;
      const saved = await platform.saveProfile(payload);
      if (saved && cur.id === saved.id) cur.avatarData = saved.avatarData ?? cur.avatarData;
    } catch (e) {
      console.error('Failed to save profile:', e);
    }
  };
  savingPromise = (savingPromise || Promise.resolve()).then(run);
  await savingPromise;
  return getProfile();
}

export async function switchProfile(id) {
  await flushProfile();
  state = await platform.switchProfile(id);
  syncSettingsFromProfile(getProfile());
  await refreshAllCardAvatars();
  emit('switch');
  return getProfile();
}

export async function createProfile(opts) {
  await flushProfile();
  state = await platform.createProfile(opts);
  syncSettingsFromProfile(getProfile());
  await refreshAllCardAvatars();
  emit('switch');
  return getProfile();
}

export async function deleteProfile(id) {
  await flushProfile();
  state = await platform.deleteProfile(id);
  syncSettingsFromProfile(getProfile());
  await refreshAllCardAvatars();
  emit('switch');
  return getProfile();
}

export async function getExportInfo(id) {
  await flushProfile();
  return platform.getProfileExportInfo(id);
}

export async function exportProfileToFile(id, opts) {
  await flushProfile();
  return platform.exportProfile(id, opts);
}

export async function pickImportProfile() {
  return platform.pickProfileImport();
}

export async function importProfileFromToken(token, opts) {
  await flushProfile();
  const res = await platform.importProfile(token, opts);
  state = res.state;
  syncSettingsFromProfile(getProfile());
  await refreshAllCardAvatars();
  emit('switch');
  return res;
}

export async function updateProfile(patch, { client = null, immediate = true } = {}) {
  const p = getProfile();
  if (!p) return null;
  const allowed = ['name', 'color', 'bio', 'title', 'frame', 'banner', 'avatar', 'showcase', 'folders', 'play', 'goals', 'big'];
  for (const k of allowed) {
    if (k in patch) p[k] = patch[k];
  }
  p.lastActiveAt = Date.now();
  syncSettingsFromProfile(p);
  if (immediate) await flushProfile(); else scheduleSave();
  if (client) {
    client.send({ t: 'profile', name: p.name, color: p.color, card: getProfileCard() });
  }
  emit('update');
  return p;
}

/** Wishes and own sets for random pictures. Until a profile saves its own, it has those kept in the settings of this device. */
export function rollData() {
  const p = getProfile(), S = getSettings();
  return sanitizeRollData(p?.roll || { cfg: S.rollCfg, presets: S.rollPresets });
}
export function saveRollData(patch) {
  const p = getProfile();
  if (!p) return;
  p.roll = { ...rollData(), ...patch };
  scheduleSave();
}

/** Turns the optional After Dark quest of the day on or off. */
export async function setNightQuest(on) {
  const p = getProfile();
  if (!p) return;
  p.quests = { ...sanitizeQuests(p.quests), night: !!on };
  await flushProfile();
  emit('update');
}

/** Opens or hides the After Dark category in this profile. Opening gives everything earned while it was hidden. */
export function setAfterDark(on, { client = null } = {}) {
  const res = recordEvent({ type: 'afterDark', on: !!on }, { client, immediate: true });
  if (client && !res.unlocked.length) client.send({ t: 'profile', name: getProfile().name, color: getProfile().color, card: getProfileCard() });
  return res;
}

export async function saveAvatar(dataUrl, { client = null } = {}) {
  const p = getProfile();
  if (!p) return null;
  await flushProfile();
  const saved = await platform.saveProfileAvatar(p.id, dataUrl);
  replaceProfileInState(saved);
  await prepareCardAvatar(p.id, saved?.avatarData || null);
  const updated = getProfile();
  if (client && updated) {
    client.send({ t: 'profile', name: updated.name, color: updated.color, card: getProfileCard() });
  }
  emit('update');
  return updated;
}

export async function syncFromRooms(rooms) {
  const p = getProfile();
  if (!p || !Array.isArray(rooms)) return;
  const res = reconcileWithRooms(p, rooms);
  if (res.changed) {
    await flushProfile();
    if (res.lateTags) toastUnlocked(shownResult(res, p).unlocked);
    emit('sync');
  }
}

export function getProfileCard(profileId = state?.activeId) {
  const p = state?.profiles?.find((x) => x.id === profileId) || getProfile();
  if (!p) return null;
  const av = p.avatar?.kind === 'custom' ? (cardAvatarCache.get(p.id) || null) : null;
  return buildProfileCard(p, av);
}

/** After an update or a long offline game many can come at once: show the best ones, count the rest. */
function toastUnlocked(unlocked) {
  const order = Object.keys(RARITIES);
  const best = unlocked.length > 6 ? [...unlocked].sort((a, b) => order.indexOf(b.rarity) - order.indexOf(a.rarity)).slice(0, 5) : unlocked;
  for (const a of best) enqueueToast({ kind: 'ach', ach: a });
  const rest = unlocked.filter((a) => !best.includes(a));
  if (rest.length) enqueueToast({ kind: 'more', count: rest.length, xp: rest.reduce((s, a) => s + a.xp, 0) });
}

export function recordEvent(ev, { client = null, silent = false, immediate = false } = {}) {
  const p = getProfile();
  if (!p) return { changed: false, xpGained: 0, leveledUp: false, unlocked: [] };
  const res = shownResult(applyProfileEvent(p, ev), p);
  if (!res.changed) return res;

  const important = immediate || res.unlocked.length > 0 || res.leveledUp ||
    ev.type === 'complete' || ev.type === 'roomCreate' || ev.type === 'videoExport' || ev.type === 'friendAdded';
  if (important) flushProfile(); else scheduleSave(1200);

  if (!silent) {
    for (const q of res.quests || []) enqueueToast({ kind: 'quest', quest: q });
    toastUnlocked(res.unlocked);
    if (res.leveledUp) enqueueToast({ kind: 'level', level: res.newLevel, from: res.oldLevel });
    if (res.big?.done || (res.big && ev.type !== 'complete')) enqueueToast({ kind: 'big', big: res.big }); // the window of a completed puzzle shows the rest
  }

  if (client) {
    for (const a of res.unlocked) client.send({ t: 'achievement', id: a.id });
    if (res.unlocked.length || res.leveledUp) {
      client.send({ t: 'profile', name: p.name, color: p.color, card: getProfileCard() });
    }
  }

  emit('event');
  return res;
}

// ---------- Друзья ----------
export function isFriend(uid) {
  const p = getProfile();
  return !!(p && uid && p.friends.some((f) => f.uid === uid));
}

export function getFriend(uid) {
  const p = getProfile();
  return p?.friends.find((f) => f.uid === uid) || null;
}

export async function addOrUpdateFriend(card, extra = {}) {
  const p = getProfile();
  if (!p || !card?.uid || card.uid === p.id) return null;
  const res = upsertFriendFromCard(p, card, extra);
  if (!res) return null;
  if (res.added) {
    recordEvent({ type: 'friendAdded' }, { immediate: true });
  } else {
    await flushProfile();
    emit('friends');
  }
  return res;
}

export async function removeFriend(uid) {
  const p = getProfile();
  if (!p) return false;
  const before = p.friends.length;
  p.friends = p.friends.filter((f) => f.uid !== uid);
  if (p.friends.length === before) return false;
  await flushProfile();
  emit('friends');
  return true;
}

export async function updateFriendMeta(uid, patch) {
  const p = getProfile();
  const f = p?.friends.find((x) => x.uid === uid);
  if (!f) return null;
  if ('note' in patch) f.note = String(patch.note || '').trim().slice(0, 120);
  if ('lastAddress' in patch) f.lastAddress = String(patch.lastAddress || '').trim().slice(0, 120);
  await flushProfile();
  emit('friends');
  return f;
}

export function syncCoopPlayers(players, { address = '', tickMs = 0, completed = false, sessionSeen = null } = {}) {
  const p = getProfile();
  if (!p || !Array.isArray(players)) return;
  let dirty = false;
  for (const pl of players) {
    const uid = pl?.card?.uid;
    if (!uid || uid === p.id) continue;
    const f = p.friends.find((x) => x.uid === uid);
    if (!f) continue;
    upsertFriendFromCard(p, pl.card, { address: address || undefined });
    const cur = p.friends.find((x) => x.uid === uid);
    if (cur) {
      if (sessionSeen && !sessionSeen.has(uid)) {
        sessionSeen.add(uid);
        cur.coopSessions = (cur.coopSessions || 0) + 1;
      }
      if (tickMs > 0) cur.coopMs = (cur.coopMs || 0) + tickMs;
      if (completed) cur.coopPuzzles = (cur.coopPuzzles || 0) + 1;
    }
    dirty = true;
  }
  if (dirty) {
    if (completed) flushProfile(); else scheduleSave(1500);
    emit('friends');
  }
}

export function getMyFriendCode(address = '') {
  const p = getProfile();
  if (!p) return '';
  return encodeFriendCode(p, address);
}

export async function importFriendCode(code) {
  const p = getProfile();
  if (!p) return { ok: false, error: 'Profile not loaded' };
  const decoded = decodeFriendCode(code);
  if (!decoded) return { ok: false, error: 'Invalid card code' };
  if (decoded.card.uid === p.id) return { ok: false, error: 'That\'s your own card' };
  const res = await addOrUpdateFriend(decoded.card, { address: decoded.address });
  if (!res) return { ok: false, error: 'Couldn\'t add friend' };
  return { ok: true, friend: res.friend, added: res.added };
}

// ---------- Очередь тостов достижений и Level Up ----------
let toastContainer = null;
const toastQueue = [];
let toastTimer = null;

function ensureToastBox() {
  if (!toastContainer || !toastContainer.isConnected) {
    toastContainer = el('div', { class: 'ach-toasts' });
    document.body.append(toastContainer);
  }
  return toastContainer;
}

// Everything opened by the levels passed at once, the most valuable first
function unlockedRewardsForLevel(level, from = level - 1) {
  return levelRewards(from, level).filter((r) => playOn('look') || extraOf(r.type, r.item.id)).map((r) => r.item);
}

export function enqueueToast(item) {
  if (!playOn('pops')) return; // the profile still shows everything that was unlocked
  toastQueue.push(item);
  if (!toastTimer) pumpToasts();
}

function pumpToasts() {
  if (!toastQueue.length) { toastTimer = null; return; }
  const item = toastQueue.shift();
  showOneToast(item);
  toastTimer = setTimeout(pumpToasts, 480);
}

function showOneToast(item) {
  const box = ensureToastBox();
  let node;
  if (item.kind === 'ach') {
    const a = item.ach;
    const rar = RARITIES[a.rarity] || RARITIES.common;
    const rare = a.rarity === 'rare' || a.rarity === 'epic' || a.rarity === 'legendary' || a.rarity === 'mythic';
    if (rare) sfx.achRare(); else sfx.ach();
    node = el('div', { class: `ach-toast rar-${rar.id}`, style: { '--rar': rar.color } },
      el('div', { class: 'ach-toast-icon', html: iconSvg(a.icon || 'trophy', 22) }),
      el('div', { class: 'ach-toast-body' },
        el('div', { class: 'ach-toast-kicker' },
          el('span', {}, a.secret ? 'Secret achievement' : 'Achievement unlocked'),
          el('span', { class: 'ach-toast-xp' }, `+${a.xp || achXp(a)} XP`)),
        el('div', { class: 'ach-toast-title' }, a.name),
        el('div', { class: 'ach-toast-desc' }, a.desc)),
    );
  } else if (item.kind === 'quest') {
    const q = item.quest;
    sfx.ach();
    node = el('div', { class: 'ach-toast quest-toast' },
      el('div', { class: 'ach-toast-icon', html: iconSvg(q.icon || 'checkCircle', 22) }),
      el('div', { class: 'ach-toast-body' },
        el('div', { class: 'ach-toast-kicker' },
          el('span', {}, q.kind === 'weekly' ? 'Weekly quest done' : q.kind === 'night' ? 'Night quest done' : 'Daily quest done'),
          el('span', { class: 'ach-toast-xp', 'data-notr': '' }, `+${q.xp} XP`)),
        el('div', { class: 'ach-toast-title' }, q.text)),
    );
  } else if (item.kind === 'more') {
    node = el('div', { class: 'ach-toast' },
      el('div', { class: 'ach-toast-icon', html: iconSvg('trophy', 22) }),
      el('div', { class: 'ach-toast-body' },
        el('div', { class: 'ach-toast-kicker' },
          el('span', {}, 'Achievement unlocked'),
          el('span', { class: 'ach-toast-xp', 'data-notr': '' }, `+${item.xp} XP`)),
        el('div', { class: 'ach-toast-title' }, `And ${item.count} more achievements`)),
    );
  } else if (item.kind === 'big') {
    const b = item.big;
    if (b.done) sfx.achRare(); else sfx.ach();
    node = el('div', { class: 'ach-toast big-toast' },
      el('div', { class: 'ach-toast-icon', html: iconSvg('image', 22) }),
      el('div', { class: 'ach-toast-body' },
        el('div', { class: 'ach-toast-kicker' }, el('span', {}, 'Big picture'), b.total ? el('span', { class: 'ach-toast-xp', 'data-notr': '' }, `${b.open} / ${b.total}`) : null),
        el('div', { class: 'ach-toast-title' }, b.done ? 'The picture is complete!' : `${t('New tiles')}: ${b.tiles}`)),
    );
  } else if (item.kind === 'level') {
    sfx.levelUp();
    const all = unlockedRewardsForLevel(item.level, item.from);
    const rewards = all.slice(0, 4);
    node = el('div', { class: 'ach-toast level-up' },
      el('div', { class: 'ach-toast-icon', html: iconSvg('crown', 22) }),
      el('div', { class: 'ach-toast-body' },
        el('div', { class: 'ach-toast-kicker' }, el('span', {}, 'Level up!')),
        el('div', { class: 'ach-toast-title' }, `Level ${item.level}`),
        rewards.length
          ? el('div', { class: 'ach-toast-desc' },
              el('span', {}, 'Unlocked: '),
              ...rewards.flatMap((r, i) => [i ? ', ' : null, el('span', {}, r.name)]),
              all.length > rewards.length ? el('span', { 'data-notr': '' }, ` +${all.length - rewards.length}`) : null)
          : el('div', { class: 'ach-toast-desc' }, 'Keep assembling puzzles!')),
    );
  } else if (item.kind === 'remoteAch') {
    const a = ACH_MAP[item.achId];
    if (!a) return;
    const rar = RARITIES[a.rarity] || RARITIES.common;
    node = el('div', { class: `ach-toast remote rar-${rar.id}`, style: { '--rar': rar.color } },
      el('div', { class: 'ach-toast-icon', html: iconSvg(a.icon || 'trophy', 20) }),
      el('div', { class: 'ach-toast-body' },
        el('div', { class: 'ach-toast-kicker' },
          el('span', { 'data-notr': '', style: { color: item.color || 'var(--accent2)' } }, item.from),
          el('span', {}, 'unlocked an achievement')),
        el('div', { class: 'ach-toast-title' }, a.name)),
    );
  }
  if (!node) return;
  const dismiss = () => {
    node.classList.add('out');
    setTimeout(() => node.remove(), 350);
  };
  node.addEventListener('click', dismiss);
  box.append(node);
  while (box.children.length > 4) box.firstChild.remove();
  const dur = (item.kind === 'remoteAch' ? 3800 : 5000) * (getSettings().toastTime || 1);
  setTimeout(dismiss, dur);
}
