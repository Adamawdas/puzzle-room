// Daily and weekly quests (pure logic, no DOM/Node).
// The list is derived from the date and the profile id, so nothing has to be downloaded or stored in advance.
// profile.quests keeps only counters: { day, c, done, set, week, wc, wdone } and { night, ndone } for the optional night quest.

import { hashSeed } from './rng.js';
import { AD_LEGEND_THEMES, AD_THEMES, MORE_AD_TAG_GROUPS, themeMatches } from './after-dark.js';
import { afterDarkOpen } from './content-policy.js';

export const DAILY_SET_XP = 75;

// key: counter that has to reach the target. Text with {} is filled in by questText.
const Q = (id, key, target, xp, text, icon) => ({ id, key, target, xp, text, icon });

export const DAILY_QUESTS = [
  // 1. Something that happens in any session
  [
    Q('snaps_50', 'snaps', 50, 40, 'Make {} snaps', 'shape'),
    Q('snaps_80', 'snaps', 80, 40, 'Make {} snaps', 'shape'),
    Q('snaps_120', 'snaps', 120, 50, 'Make {} snaps', 'shape'),
    Q('min_15', 'min', 15, 40, 'Puzzle for {} minutes', 'clock'),
    Q('min_25', 'min', 25, 50, 'Puzzle for {} minutes', 'clock'),
    Q('points_700', 'points', 700, 40, 'Earn {} puzzle points', 'star'),
  ],
  // 2. A small nudge to play differently
  [
    Q('burst_8', 'burst', 8, 60, 'Make {} snaps within 60 seconds', 'sparkle'),
    Q('combo_10', 'combo', 10, 60, 'Make {} snaps with the ×2 streak bonus', 'sparkle'),
    Q('rot_30', 'rot', 30, 60, 'Make {} snaps in a room with rotation', 'rotcw'),
    Q('fair_30', 'fair', 30, 60, 'Make {} snaps in Fair play', 'shield'),
    Q('box_30', 'box', 30, 60, 'Make {} snaps in a Box mode room', 'box'),
    Q('mystery_30', 'mystery', 30, 60, 'Make {} snaps in a Mystery or random pool room', 'shuffle'),
    Q('chaos_30', 'chaos', 30, 60, 'Make {} snaps with cut chaos 2 or higher', 'layers'),
    Q('table_1', 'tables', 1, 40, 'Create a sorting mini-table', 'table'),
  ],
  // 3. Finish something. 100 pieces are enough, so it also fits a short evening.
  [
    Q('done_100', 'p100', 1, 100, 'Complete a puzzle with 100+ pieces', 'trophy'),
    Q('done_100x2', 'p100', 2, 130, 'Complete {} puzzles with 100+ pieces', 'trophy'),
    Q('done_200', 'p200', 1, 120, 'Complete a puzzle with 200+ pieces', 'trophy'),
    Q('done_300', 'p300', 1, 150, 'Complete a puzzle with 300+ pieces', 'trophy'),
    Q('done_rot', 'pRot', 1, 120, 'Complete a 100+ piece puzzle with rotation', 'rotcw'),
    Q('done_fair', 'pFair', 1, 130, 'Complete a 100+ piece puzzle in Fair play', 'shield'),
    Q('done_square', 'pSquare', 1, 120, 'Complete a 100+ piece puzzle with square cut', 'frame'),
  ],
];

export const WEEKLY_QUESTS = [
  Q('w_snaps', 'snaps', 700, 400, 'Make {} snaps', 'shape'),
  Q('w_pieces', 'pieces', 900, 400, 'Complete puzzles with {} pieces in total', 'grid'),
  Q('w_done_100', 'p100', 5, 400, 'Complete {} puzzles with 100+ pieces', 'trophy'),
  Q('w_done_300', 'p300', 2, 400, 'Complete {} puzzles with 300+ pieces', 'trophy'),
  Q('w_days', 'days', 5, 400, 'Play on {} different days', 'calendar'),
  Q('w_hours', 'min', 240, 400, 'Puzzle for {} minutes', 'clock'),
  Q('w_sets', 'sets', 3, 450, 'Finish all daily quests on {} days', 'checkCircle'),
];

// One more quest a day for After Dark. Needs an open After Dark, and off until the player turns it on (profile.quests.night).
const NIGHT_THEMES = AD_LEGEND_THEMES.filter((g) => MORE_AD_TAG_GROUPS[g]);
export const NIGHT_QUESTS = [
  Q('n_done', 'n100', 1, 100, 'Complete a 100+ piece Booru-verified NSFW puzzle', 'heart'),
  Q('n_done2', 'n100', 2, 130, 'Complete {} Booru-verified NSFW puzzles with 100+ pieces', 'heart'),
  Q('n_300', 'n300', 1, 150, 'Complete a Booru-verified NSFW puzzle with 300+ pieces', 'trophy'),
  Q('n_rot', 'nRot', 1, 120, 'Complete a 100+ piece Booru-verified NSFW puzzle with rotation', 'rotcw'),
  Q('n_fair', 'nFair', 1, 130, 'Complete a 100+ piece Booru-verified NSFW puzzle in Fair play', 'shield'),
  Q('n_late', 'nLate', 1, 130, 'Complete a 100+ piece Booru-verified NSFW puzzle after 22:00 or before 05:00', 'clock'),
  ...NIGHT_THEMES.map((g, i) => ({ ...Q('n_t_' + g, 'nt' + i, 1, 150, 'Complete a 100+ piece Booru-verified NSFW puzzle on the theme: {}', 'tag'), arg: AD_THEMES[g] })),
];

export const questText = (q) => q.text.replace('{}', String(q.arg ?? q.target));

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const questDay = (ts = Date.now()) => keyOf(new Date(ts));
/** Date of the Monday that starts the week. */
export function questWeek(ts = Date.now()) {
  const d = new Date(ts);
  return keyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));
}
/** Local midnight when the daily list changes, and the Monday when the weekly one does. */
export function questResets(ts = Date.now()) {
  const d = new Date(ts);
  return {
    day: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(),
    week: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 - ((d.getDay() + 6) % 7)).getTime(),
  };
}

// Serial number of a "YYYY-MM-DD" day; walking through a shuffled list by it never repeats two days in a row
const serial = (key) => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
function pickFor(pool, seed, n) {
  const round = Math.floor(n / pool.length);
  const order = (r) => pool.map((q) => [hashSeed(`${seed}:${r}:${q.id}`), q]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const cur = order(round);
  if (cur[0] === order(round - 1)[pool.length - 1]) [cur[0], cur[1]] = [cur[1], cur[0]];
  return cur[n % pool.length];
}

export function dailyQuests(profileId, day = questDay()) {
  return DAILY_QUESTS.map((pool, i) => pickFor(pool, `${profileId}:d${i}`, serial(day)));
}

export function weeklyQuest(profileId, week = questWeek()) {
  return pickFor(WEEKLY_QUESTS, `${profileId}:w`, Math.floor(serial(week) / 7));
}

export const nightQuest = (profileId, day = questDay()) => pickFor(NIGHT_QUESTS, `${profileId}:n`, serial(day));

const counters = (raw) => {
  const out = {};
  for (const [k, v] of Object.entries(raw && typeof raw === 'object' ? raw : {}).slice(0, 100)) {
    const n = Number(v);
    if (/^[a-zA-Z0-9]{1,12}$/.test(k) && Number.isFinite(n) && n > 0) out[k] = Math.min(1e7, n);
  }
  return out;
};

export function sanitizeQuests(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const date = (s) => (/^\d{4}-\d\d-\d\d$/.test(s || '') ? s : '');
  return {
    day: date(r.day), c: counters(r.c), done: Array.isArray(r.done) ? r.done.filter((x) => typeof x === 'string').slice(0, 3) : [], set: !!r.set,
    week: date(r.week), wc: counters(r.wc), wdone: !!r.wdone,
    night: !!r.night, ndone: !!r.ndone,
  };
}

/** What the quest screen shows, for the given moment. Does not change the profile. */
export function questState(profile, ts = Date.now()) {
  const q = sanitizeQuests(profile?.quests);
  const day = questDay(ts), week = questWeek(ts);
  const c = q.day === day ? q.c : {}, done = q.day === day ? q.done : [];
  const wc = q.week === week ? q.wc : {};
  const daily = dailyQuests(profile?.id, day).map((x) => ({ ...x, cur: Math.min(x.target, Math.floor(c[x.key] || 0)), done: done.includes(x.id) }));
  const w = weeklyQuest(profile?.id, week);
  const wdone = q.week === week && q.wdone;
  const n = q.night && afterDarkOpen(profile) ? nightQuest(profile?.id, day) : null;
  const ndone = q.day === day && q.ndone;
  return {
    daily,
    set: q.day === day && q.set,
    night: n && { ...n, cur: ndone ? n.target : Math.min(n.target, c[n.key] || 0), done: ndone },
    weekly: { ...w, cur: wdone ? w.target : Math.min(w.target, Math.floor(wc[w.key] || 0)), done: wdone },
  };
}

// What one profile event adds to the counters
function gains(ev, ts) {
  if (ev.type === 'snap') {
    const n = Math.max(1, ev.n | 0), out = { snaps: n, points: Math.max(0, Math.min(100000, ev.pts | 0)) };
    if (ev.rotation) out.rot = n;
    if (ev.fairPlay) out.fair = n;
    if (ev.boxMode) out.box = n;
    if (ev.mystery || ev.fromPool) out.mystery = n;
    if ((Number(ev.chaos) || 0) >= 2) out.chaos = n;
    if ((ev.combo | 0) >= 10) out.combo = n;
    return out;
  }
  if (ev.type === 'tick') return { min: Math.max(0, Math.min(300000, ev.ms | 0)) / 60000 };
  if (ev.type === 'tableCreate') return { tables: Math.max(1, ev.n | 0) };
  if (ev.type === 'complete') {
    const n = Math.max(1, ev.pieces | 0), out = { pieces: n };
    if (n >= 100) {
      out.p100 = 1;
      if (ev.rotation) out.pRot = 1;
      if (ev.fairPlay) out.pFair = 1;
      if (ev.style === 'square') out.pSquare = 1;
    }
    if (n >= 200) out.p200 = 1;
    if (n >= 300) out.p300 = 1;
    const adult = (ev.booruParts?.length ? ev.booruParts : [ev.booru]).filter((b) => ['nsfw', 'nsfl'].includes(b?.rating));
    if (n >= 100 && adult.length) {
      out.n100 = 1;
      if (n >= 300) out.n300 = 1;
      if (ev.rotation) out.nRot = 1;
      if (ev.fairPlay) out.nFair = 1;
      const h = new Date(ts).getHours();
      if (h >= 22 || h < 5) out.nLate = 1;
      for (const b of adult) {
        const tags = new Set((Array.isArray(b.tags) ? b.tags : []).map((x) => String(x || '').toLowerCase()));
        NIGHT_THEMES.forEach((g, i) => { if (themeMatches(g, MORE_AD_TAG_GROUPS[g], tags)) out['nt' + i] = 1; });
      }
    }
    return out;
  }
  return null;
}

/** Counts an event and returns the quests it has just finished: [{ id, kind, text, xp }]. */
export function advanceQuests(profile, ev, ts = Date.now()) {
  const add = gains(ev, ts);
  if (!add) return [];
  const day = questDay(ts), week = questWeek(ts);
  const q = profile.quests = profile.quests?.c && profile.quests?.wc ? profile.quests : sanitizeQuests(profile.quests);
  // An older date is either a late event or a corrected clock. A gap over two days means the saved date was wrong.
  if (q.day && day < q.day) {
    if (serial(q.day) - serial(day) <= 2) return [];
    q.day = ''; q.week = '';
  }
  if (q.week !== week) Object.assign(q, { week, wc: {}, wdone: false });
  if (q.day !== day) {
    Object.assign(q, { day, c: {}, done: [], set: false, ndone: false });
    q.wc.days = (q.wc.days || 0) + 1;
  }
  for (const [k, v] of Object.entries(add)) {
    q.c[k] = (q.c[k] || 0) + v;
    q.wc[k] = (q.wc[k] || 0) + v;
  }
  if (ev.type === 'snap' && ev.burst > (q.c.burst || 0)) q.c.burst = ev.burst;

  const finished = [];
  const list = dailyQuests(profile.id, day);
  for (const d of list) {
    if (q.done.includes(d.id) || (q.c[d.key] || 0) < d.target) continue;
    q.done.push(d.id);
    finished.push({ id: d.id, kind: 'daily', text: questText(d), icon: d.icon, xp: d.xp });
  }
  if (!q.set && list.every((d) => q.done.includes(d.id))) {
    q.set = true;
    q.wc.sets = (q.wc.sets || 0) + 1;
    finished.push({ id: 'set', kind: 'set', text: 'All daily quests done', icon: 'checkCircle', xp: DAILY_SET_XP });
  }
  const n = q.night && !q.ndone && afterDarkOpen(profile) ? nightQuest(profile.id, day) : null;
  if (n && (q.c[n.key] || 0) >= n.target) {
    q.ndone = true;
    finished.push({ id: n.id, kind: 'night', text: questText(n), icon: n.icon, xp: n.xp });
  }
  const w = weeklyQuest(profile.id, week);
  if (!q.wdone && (q.wc[w.key] || 0) >= w.target) {
    q.wdone = true;
    finished.push({ id: w.id, kind: 'weekly', text: questText(w), icon: w.icon, xp: w.xp });
  }
  return finished;
}
