// How much of the game around the puzzles a profile wants to see. Pure logic, no imports.
// Everything is still counted while hidden, so switching a part on later loses nothing.

export const PLAY_FEATURES = [
  { id: 'levels', icon: 'crown',       name: 'Levels and XP',        desc: 'The level badge, the XP bar and rewards for new levels' },
  { id: 'ach',    icon: 'trophy',      name: 'Achievements',         desc: 'The list of achievements, the showcase and goals' },
  { id: 'quests', icon: 'checkSquare', name: 'Quests',               desc: 'Daily and weekly quests' },
  { id: 'events', icon: 'calendar',    name: 'Seasonal events',      desc: 'The event banner, the calendar of events and their goals' },
  { id: 'look',   icon: 'palette',     name: 'Profile decorations',  desc: 'Frames, banners and titles' },
  { id: 'pops',   icon: 'sparkle',     name: 'Reward pop-ups',       desc: 'Pop-ups with sound about achievements, levels and quests. Without them everything is still counted' },
];
const IDS = PLAY_FEATURES.map((f) => f.id);

export const PLAY_STYLES = [
  { id: 'simple', icon: 'shape',   name: 'Just puzzles',  desc: 'Puzzles, gallery and plain statistics. No levels, achievements, quests or events', on: [] },
  { id: 'calm',   icon: 'heart',   name: 'Calm',          desc: 'Levels, achievements and decorations wait in the profile. No pop-ups, quests or events', on: ['levels', 'ach', 'look'] },
  { id: 'full',   icon: 'sparkle', name: 'Everything on', desc: 'Levels, achievements, quests, seasonal events and rewards', on: IDS },
];

/** Profiles made before play styles have everything on. */
export function sanitizePlay(raw) {
  return Object.fromEntries(IDS.map((id) => [id, raw?.[id] !== false]));
}
export const playOfStyle = (id) => {
  const on = (PLAY_STYLES.find((s) => s.id === id) || PLAY_STYLES.at(-1)).on;
  return Object.fromEntries(IDS.map((f) => [f, on.includes(f)]));
};
/** Id of the matching style, or 'custom'. */
export const playStyleOf = (play) => PLAY_STYLES.find((s) => IDS.every((f) => (play?.[f] !== false) === s.on.includes(f)))?.id || 'custom';
export const playHas = (profile, id) => profile?.play?.[id] !== false;

/** What a result of applyProfileEvent looks like to this profile: hidden parts are left out. */
export function shownResult(res, profile) {
  if (!res) return res;
  const has = (id) => playHas(profile, id);
  return {
    ...res,
    xpGained: has('levels') ? res.xpGained : 0,
    leveledUp: has('levels') && res.leveledUp,
    unlocked: has('ach') ? (res.unlocked || []).filter((a) => has('events') || a.cat !== 'seasonal') : [],
    quests: has('quests') ? res.quests || [] : [],
    holiday: has('events') ? res.holiday : null,
  };
}
