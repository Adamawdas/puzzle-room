// Level curve plus the newer part of the achievement and cosmetics catalogues (pure data, no DOM/Node).
// profile-logic.js merges everything with the original lists, so import the catalogues from there.

import { HOLIDAYS } from './holidays.js';
import { EVENT_TIERS, EVENT_IDS, eventAchId, eventTierDesc, eventCosmetics } from './event-tiers.js';
import { MORE_AD_ACHIEVEMENTS, AD_FRAMES, AD_TITLES, AD_BANNERS, AD_AVATARS } from './after-dark.js';

// ---------- XP and levels ----------
export const MAX_LEVEL = 999;

/** The first 25 levels get longer quickly, after that every level costs only a little more than the last one. */
export function xpToNextLevel(level) {
  const l = Math.max(1, Math.floor(level));
  if (l <= 25) return Math.round(100 + (l - 1) * 45 + Math.pow(l - 1, 1.5) * 18);
  return Math.round(3296 + (l - 25) * 1.75);
}

export function levelFromXp(totalXp) {
  let xp = Math.max(0, Math.floor(totalXp || 0));
  let level = 1;
  while (level < MAX_LEVEL) {
    const need = xpToNextLevel(level);
    if (xp < need) return { level, current: xp, needed: need, progress: need ? xp / need : 0, totalXp: Math.max(0, Math.floor(totalXp || 0)) };
    xp -= need;
    level++;
  }
  return { level: MAX_LEVEL, current: xp, needed: xpToNextLevel(MAX_LEVEL), progress: 1, totalXp: Math.max(0, Math.floor(totalXp || 0)) };
}

// ---------- Achievements ----------
export const MUSEUM_SOURCES = ['cma', 'met', 'nasa', 'wikimedia'];

const sum = (o) => Object.values(o || {}).reduce((a, v) => a + (Number(v) || 0), 0);
const boards = (p) => (Array.isArray(p.stats.booruBoardsCompleted) ? p.stats.booruBoardsCompleted : []);
export const joinedEvents = (p) => EVENT_IDS.filter((id) => p.achievements?.[eventAchId(id, 1)]).length;
export const finishedEvents = (p) => EVENT_IDS.filter((id) => [1, 2, 3].every((n) => p.achievements?.[eventAchId(id, n)])).length;

// Where a number that is not a plain counter in profile.stats comes from
const VALUES = {
  '@hours': (p) => Math.floor((p.stats.activeMs || 0) / 3600000),
  '@level': (p) => levelFromXp(p.xp).level,
  '@board': (p) => (boards(p).includes('nasa') ? 1 : 0),
  '@museums': (p) => MUSEUM_SOURCES.filter((s) => boards(p).includes(s)).length,
  '@events': joinedEvents,
  '@gold': finishedEvents,
  '@return': (p) => {
    const years = {};
    for (const s of p.stats.eventSeasons || []) { const id = s.split(':')[0]; years[id] = (years[id] || 0) + 1; }
    return Math.max(0, ...Object.values(years));
  },
  '@big': (p) => p.big?.album?.length || 0,
  '@evsnaps': (p) => sum(p.stats.eventSnaps),
  '@ach': (p) => Object.keys(p.achievements || {}).length,
  // These two are true only at the moment of the snap
  '@newyear': (p, ev) => (ev?.type === 'snap' && ev.month === 1 && ev.date === 1 && ev.hourNow === 0 ? 1 : 0),
  '@leap': (p, ev) => (ev?.type === 'snap' && ev.month === 2 && ev.date === 29 ? 1 : 0),
};

// key: counter in profile.stats, "#name" for the length of a list there, or an entry of VALUES
function A(after, id, cat, rarity, icon, name, desc, key, target) {
  const value = VALUES[key] || (key[0] === '#' ? (p) => (p.stats[key.slice(1)] || []).length : (p) => p.stats[key] || 0);
  const a = { after, id, cat, rarity, icon, name, desc, check: (p, ev) => value(p, ev) >= target };
  if (cat === 'secret') a.secret = true;
  if (target > 1) Object.assign(a, { target, progress: (p) => [Math.min(target, value(p)), target] });
  return a;
}

// First argument: id of the achievement after which the new one is shown
const MORE_ACHIEVEMENTS = [
  A('no_multi_100', 'sticky_1', 'mastery', 'uncommon', 'pin', 'Sticky fingers', 'Complete a 300+ piece puzzle with Sticky on from the start', 'stickyPuzzles', 1),
  A('sticky_1', 'sticky_10', 'mastery', 'epic', 'pin', 'Glued to the table', 'Complete 10 puzzles (300+ pieces each) with Sticky on from the start', 'stickyPuzzles', 10),
  A('sticky_10', 'sticky_50', 'mastery', 'legendary', 'crown', 'Two at a time', 'Complete 50 puzzles (300+ pieces each) with Sticky on from the start', 'stickyPuzzles', 50),
  A('sticky_50', 'decay_1', 'mastery', 'uncommon', 'clock', 'Best before', 'Complete a 300+ piece puzzle with Rot on from the start', 'rotModePuzzles', 1),
  A('decay_1', 'decay_10', 'mastery', 'epic', 'clock', 'Fresh every time', 'Complete 10 puzzles (300+ pieces each) with Rot on from the start', 'rotModePuzzles', 10),
  A('decay_10', 'decay_1000', 'mastery', 'legendary', 'crown', 'Against the mould', 'Complete a 1,000+ piece puzzle with Rot on from the start', 'rotModeMaxPieces', 1000),
  A('decay_1000', 'sticky_rot', 'mastery', 'epic', 'sparkle', 'Make haste slowly', 'Complete a 300+ piece puzzle with Sticky and Rot on from the start', 'stickyRotPuzzles', 1),
  A('sticky_rot', 'gauntlet', 'mastery', 'legendary', 'crown', 'Come what may', 'Complete a 300+ piece puzzle in locked Fair play with Sticky, Rot, rotation, and flipping', 'gauntletPuzzles', 1),
  A('gauntlet', 'sheet_1', 'mastery', 'uncommon', 'layers', 'Two for one', 'Complete a 300+ piece puzzle of several pictures', '#sheetRoomIds', 1),
  A('sheet_1', 'sheet_10', 'mastery', 'rare', 'layers', 'Mixed boxes', 'Complete 10 puzzles of several pictures (300+ pieces each)', '#sheetRoomIds', 10),
  A('sheet_10', 'sheet_50', 'mastery', 'epic', 'layers', 'Great sorter', 'Complete 50 puzzles of several pictures (300+ pieces each)', '#sheetRoomIds', 50),
  A('sheet_50', 'sheet_pics_10', 'mastery', 'rare', 'image', 'Exhibition', 'Complete a 300+ piece puzzle of 10 or more pictures', 'sheetMaxPictures', 10),
  A('sheet_pics_10', 'sheet_pics_20', 'mastery', 'epic', 'image', 'A whole gallery wall', 'Complete a 300+ piece puzzle of 20 or more pictures', 'sheetMaxPictures', 20),
  A('coop_100', 'anon_1', 'social', 'uncommon', 'eyeOff', 'Masquerade', 'Complete a 300+ piece multiplayer puzzle with hidden names', 'anonPuzzles', 1),
  A('anon_1', 'anon_10', 'social', 'epic', 'eyeOff', 'Nobody knows you', 'Complete 10 multiplayer puzzles (300+ pieces each) with hidden names', 'anonPuzzles', 10),
  A('level_999', 'big_1', 'general', 'rare', 'image', 'The whole picture', 'Open a Big picture completely', '@big', 1),
  A('big_1', 'big_5', 'general', 'epic', 'image', 'Private collection', 'Open 5 Big pictures completely', '@big', 5),
  A('big_5', 'big_25', 'general', 'legendary', 'crown', 'Museum of your own', 'Open 25 Big pictures completely', '@big', 25),
  A('streak_7', 'streak_14', 'general', 'uncommon', 'sparkle', 'Two good weeks', 'Play puzzles 14 days in a row', 'bestStreakDays', 14),
  A('streak_30', 'streak_60', 'general', 'rare', 'sparkle', 'Second nature', 'Play puzzles 60 days in a row', 'bestStreakDays', 60),
  A('streak_100', 'streak_180', 'general', 'epic', 'sparkle', 'Half a year of habit', 'Play puzzles 180 days in a row', 'bestStreakDays', 180),
  A('streak_365', 'streak_500', 'general', 'legendary', 'crown', 'Five hundred evenings', 'Play puzzles 500 days in a row', 'bestStreakDays', 500),
  A('streak_730', 'streak_1000', 'general', 'mythic', 'crown', 'Unbroken thousand', 'Play puzzles 1,000 days in a row', 'bestStreakDays', 1000),
  A('streak_1000', 'days_10', 'general', 'common', 'calendar', 'Getting comfortable', 'Play puzzles on 10 different days', 'activeDays', 10),
  A('days_10', 'days_50', 'general', 'uncommon', 'calendar', 'Regular guest', 'Play puzzles on 50 different days', 'activeDays', 50),
  A('days_50', 'days_150', 'general', 'rare', 'calendar', 'Your own chair', 'Play puzzles on 150 different days', 'activeDays', 150),
  A('days_150', 'days_365', 'general', 'epic', 'calendar', 'A full year of days', 'Play puzzles on 365 different days', 'activeDays', 365),
  A('days_365', 'days_1000', 'general', 'legendary', 'crown', 'Thousand and one evenings', 'Play puzzles on 1,000 different days', 'activeDays', 1000),
  A('days_1000', 'quests_1', 'general', 'common', 'checkCircle', 'First errand', 'Finish your first daily quest', 'questsDone', 1),
  A('quests_1', 'quests_25', 'general', 'uncommon', 'checkCircle', 'Errand runner', 'Finish 25 daily quests', 'questsDone', 25),
  A('quests_25', 'quests_100', 'general', 'rare', 'checkCircle', 'Reliable hands', 'Finish 100 daily quests', 'questsDone', 100),
  A('quests_100', 'quests_400', 'general', 'epic', 'checkCircle', 'Always on task', 'Finish 400 daily quests', 'questsDone', 400),
  A('quests_400', 'quests_1000', 'general', 'legendary', 'crown', 'A thousand small steps', 'Finish 1,000 daily quests', 'questsDone', 1000),
  A('quests_1000', 'quests_2500', 'general', 'mythic', 'crown', 'Master of routine', 'Finish 2,500 daily quests', 'questsDone', 2500),
  A('quests_2500', 'qsets_1', 'general', 'uncommon', 'checkSquare', 'Clean sheet', 'Finish all three daily quests in one day', 'questSets', 1),
  A('qsets_1', 'qsets_10', 'general', 'rare', 'checkSquare', 'Nothing left to do', 'Finish all three daily quests on 10 days', 'questSets', 10),
  A('qsets_10', 'qsets_75', 'general', 'epic', 'checkSquare', 'Perfect planner', 'Finish all three daily quests on 75 days', 'questSets', 75),
  A('qsets_75', 'qsets_300', 'general', 'legendary', 'crown', 'Flawless calendar', 'Finish all three daily quests on 300 days', 'questSets', 300),
  A('qsets_300', 'weekly_1', 'general', 'uncommon', 'star', 'Week well spent', 'Finish a weekly quest', 'weeklyQuests', 1),
  A('weekly_1', 'weekly_10', 'general', 'rare', 'star', 'Ten good weeks', 'Finish 10 weekly quests', 'weeklyQuests', 10),
  A('weekly_10', 'weekly_52', 'general', 'legendary', 'crown', 'Year of weeklies', 'Finish 52 weekly quests', 'weeklyQuests', 52),
  A('hours_50', 'hours_100', 'general', 'rare', 'clock', 'Hundred quiet hours', 'Spend 100 hours assembling puzzles', '@hours', 100),
  A('hours_1000', 'hours_2500', 'general', 'mythic', 'crown', 'Outside of time', 'Spend 2,500 hours assembling puzzles', '@hours', 2500),
  A('points_25m', 'points_100m', 'general', 'mythic', 'crown', 'Beyond the scoreboard', 'Earn 100,000,000 puzzle points', 'totalPoints', 100000000),
  A('snaps_1000000', 'snaps_2m', 'general', 'mythic', 'crown', 'Two million clicks', 'Make 2,000,000 snaps', 'snaps', 2000000),
  A('streak_730', 'level_25', 'general', 'uncommon', 'star', 'Properly warmed up', 'Reach profile level 25', '@level', 25),
  A('level_99', 'level_150', 'general', 'epic', 'star', 'Seasoned hand', 'Reach profile level 150', '@level', 150),
  A('level_500', 'level_750', 'general', 'legendary', 'crown', 'Nearly astral', 'Reach profile level 750', '@level', 750),
  A('size_500', 'size_750', 'size', 'uncommon', 'image', 'Between two worlds', 'Complete a puzzle with 750+ pieces', 'maxPuzzlePieces', 750),
  A('size_1000', 'size_1500', 'size', 'rare', 'image', 'One and a half', 'Complete a puzzle with 1,500+ pieces', 'maxPuzzlePieces', 1500),
  A('size_3000', 'size_4000', 'size', 'legendary', 'crown', 'Skyline', 'Complete a puzzle with 4,000+ pieces', 'maxPuzzlePieces', 4000),
  A('size_4000', 'size_4500', 'size', 'legendary', 'crown', 'Edge of the possible', 'Complete a puzzle with 4,500+ pieces', 'maxPuzzlePieces', 4500),
  A('size_4500', 'size_500_25', 'size', 'rare', 'image', 'Steady scale', 'Complete 25 puzzles with 500+ pieces each', 'puzzles500', 25),
  A('size_500_25', 'size_500_100', 'size', 'epic', 'image', 'Hundred big ones', 'Complete 100 puzzles with 500+ pieces each', 'puzzles500', 100),
  A('size_1000_50', 'size_1000_100', 'size', 'legendary', 'crown', 'Hundred thousands', 'Complete 100 puzzles with 1,000+ pieces each', 'puzzles1000', 100),
  A('size_1000_100', 'size_1000_250', 'size', 'mythic', 'crown', 'Gallery of titans', 'Complete 250 puzzles with 1,000+ pieces each', 'puzzles1000', 250),
  A('hardcore_trinity', 'hardcore_5', 'mastery', 'epic', 'shield', 'Five trials', 'Complete 5 puzzles (300+ pieces each) in locked Fair play with rotation, flipping, and Box mode', 'hardcoreTrinityPuzzles', 5),
  A('hardcore_5', 'hardcore_25', 'mastery', 'legendary', 'crown', 'Trial veteran', 'Complete 25 puzzles (300+ pieces each) in locked Fair play with rotation, flipping, and Box mode', 'hardcoreTrinityPuzzles', 25),
  A('hardcore_25', 'hardcore_1000', 'mastery', 'mythic', 'crown', 'The last trial', 'Complete a 1,000+ piece puzzle in locked Fair play with rotation, flipping, and Box mode', 'hardcoreMaxPieces', 1000),
  A('fair_play_100', 'fair_play_250', 'mastery', 'legendary', 'shield', 'Honour code', 'Complete 250 puzzles (300+ pieces each) in Fair play mode', 'fairPlayPuzzles', 250),
  A('fair_play_1000', 'fair_play_2000', 'mastery', 'legendary', 'shield', 'Colossus by hand', 'Complete a 2,000+ piece puzzle in Fair play mode', 'fairPlayMaxPieces', 2000),
  A('square_puzzle', 'square_10', 'mastery', 'rare', 'frame', 'Right angles', 'Complete 10 puzzles (300+ pieces each) with square cut', 'squarePuzzles', 10),
  A('square_10', 'square_50', 'mastery', 'epic', 'frame', 'Cubist', 'Complete 50 puzzles (300+ pieces each) with square cut', 'squarePuzzles', 50),
  A('double_sided', 'double_10', 'mastery', 'epic', 'flip', 'Both sides of the story', 'Complete 10 double-sided puzzles (300+ pieces each)', 'doubleSidedPuzzles', 10),
  A('strict_snap', 'strict_10', 'mastery', 'epic', 'focus', 'Steady scalpel', 'Complete 10 puzzles (300+ pieces each) with strict snapping (14% or less)', 'strictSnapPuzzles', 10),
  A('no_lock_100', 'no_lock_10', 'mastery', 'epic', 'unlock', 'Free-floating', 'Complete 10 puzzles (300+ pieces each) with piece locking disabled', 'noLockPuzzles', 10),
  A('rot_puzzle_50', 'rot_200', 'mastery', 'epic', 'rotcw', 'Perpetual motion', 'Complete 200 puzzles (300+ pieces each) with piece rotation enabled', 'rotationPuzzles', 200),
  A('zen_complete', 'zen_10', 'mastery', 'rare', 'sparkle', 'Quiet mind', 'Complete 10 puzzles (300+ pieces each) while in Zen mode', 'zenPuzzles', 10),
  A('box_complete', 'box_10', 'mastery', 'uncommon', 'box', 'Unboxing habit', 'Complete 10 puzzles (300+ pieces each) started in Box mode', 'boxPuzzles', 10),
  A('booru_video', 'museum_1', 'mastery', 'uncommon', 'image', 'Open access', 'Complete a 300+ piece puzzle from an open museum or space collection', 'museumPuzzles', 1),
  A('museum_1', 'museum_nasa', 'mastery', 'rare', 'star', 'Postcard from orbit', 'Complete a 300+ piece puzzle with a picture from NASA', '@board', 1),
  A('museum_nasa', 'museum_25', 'mastery', 'epic', 'image', 'Season ticket', 'Complete 25 puzzles (300+ pieces each) from open museum or space collections', 'museumPuzzles', 25),
  A('museum_25', 'museum_4', 'mastery', 'epic', 'map', 'Grand museum tour', 'Complete 300+ piece puzzles from all 4 open collections (Cleveland, Met, NASA, Wikimedia)', '@museums', 4),
  A('tables_100', 'tables_500', 'mastery', 'epic', 'table', 'Cartographer of chaos', 'Create 500 sorting mini-tables', 'tablesCreated', 500),
  A('video_export_10', 'video_export_50', 'mastery', 'epic', 'film', 'Film archive', 'Export 50 puzzle assembly videos', 'videosExported', 50),
  A('rooms_100', 'rooms_500', 'mastery', 'epic', 'home', 'Endless workshop', 'Create 500 puzzle rooms', 'roomsCreated', 500),
  A('snap_burst_50', 'combo_100', 'speed', 'uncommon', 'sparkle', 'On a roll', 'Make 100 snaps with the ×2 streak bonus', 'comboSnaps', 100),
  A('combo_100', 'combo_2500', 'speed', 'rare', 'sparkle', 'Unbroken rhythm', 'Make 2,500 snaps with the ×2 streak bonus', 'comboSnaps', 2500),
  A('combo_2500', 'combo_25000', 'speed', 'epic', 'sparkle', 'Pure momentum', 'Make 25,000 snaps with the ×2 streak bonus', 'comboSnaps', 25000),
  A('sprint_200', 'sprint_100_25', 'speed', 'uncommon', 'clock', 'Morning run', 'Complete 25 puzzles with 100+ pieces in under 8 minutes each', 'sprint100Puzzles', 25),
  A('fast_100', 'fast_100_10', 'speed', 'epic', 'clock', 'Ten quick ones', 'Complete 10 puzzles (300+ pieces each) in under 25 minutes each', 'fast100Puzzles', 10),
  A('fast_500', 'fast_500_10', 'speed', 'legendary', 'clock', 'Serial supersonic', 'Complete 10 puzzles with 500+ pieces in under 45 minutes each', 'fast500Puzzles', 10),
  A('coop_5', 'coop_10', 'social', 'rare', 'users', 'Regular crew', 'Complete 10 puzzles (300+ pieces each) in multiplayer', 'coopPuzzles', 10),
  A('coop_100', 'coop_250', 'social', 'legendary', 'users', 'Old guard', 'Complete 250 puzzles (300+ pieces each) in multiplayer', 'coopPuzzles', 250),
  A('coop_250', 'coop_snaps_500', 'social', 'uncommon', 'users', 'Side by side', 'Make 500 snaps in multiplayer rooms', 'coopSnaps', 500),
  A('coop_snaps_25k', 'coop_snaps_100k', 'social', 'legendary', 'heart', 'Shared heartbeat', 'Make 100,000 snaps in multiplayer rooms', 'coopSnaps', 100000),
  A('device_android_10', 'device_android_50', 'devices', 'epic', 'focus', 'Big art, small screen', 'Complete 50 puzzles (300+ pieces each) on a phone or tablet', 'androidPuzzles', 50),
  A('device_arm_10', 'device_arm_50', 'devices', 'epic', 'focus', 'Silicon heart', 'Complete 50 puzzles (300+ pieces each) on an ARM device', 'armPuzzles', 50),
  A('holiday_collector', 'events_8', 'seasonal', 'rare', 'calendar', 'Never miss a party', 'Take part in 8 different events', '@events', 8),
  A('events_8', 'events_16', 'seasonal', 'epic', 'calendar', 'Always in season', 'Take part in 16 different events', '@events', 16),
  A('events_16', 'events_all', 'seasonal', 'legendary', 'crown', 'Round the calendar', 'Take part in all 27 events', '@events', 27),
  A('events_all', 'events_gold_1', 'seasonal', 'rare', 'star', 'Full programme', 'Complete all three tiers of any event', '@gold', 1),
  A('events_gold_1', 'events_gold_5', 'seasonal', 'epic', 'star', 'Guest of honour', 'Complete all three tiers of 5 events', '@gold', 5),
  A('events_gold_5', 'events_gold_15', 'seasonal', 'legendary', 'crown', 'Host of the season', 'Complete all three tiers of 15 events', '@gold', 15),
  A('events_gold_15', 'events_gold_all', 'seasonal', 'mythic', 'crown', 'Spirit of the year', 'Complete all three tiers of all 27 events', '@gold', 27),
  A('events_gold_all', 'event_return', 'seasonal', 'rare', 'heart', 'See you next year', 'Take part in the same event in 2 different years', '@return', 2),
  A('event_return', 'event_snaps_5000', 'seasonal', 'epic', 'sparkle', 'Festive marathon', 'Make 5,000 snaps during events', '@evsnaps', 5000),
  A('weekend_25', 'weekend_100', 'secret', 'epic', 'calendar', 'Weekends well spent', 'Complete 100 puzzles (300+ pieces each) on Saturday or Sunday', 'weekendPuzzles', 100),
  A('weekend_100', 'months_12', 'secret', 'epic', 'calendar', 'Twelve months', 'Complete a 300+ piece puzzle in every month of the year', '#monthsCompleted', 12),
  A('months_12', 'hours_24', 'secret', 'epic', 'clock', 'Around the clock', 'Snap pieces during every hour of the day', '#hoursPlayed', 24),
  A('hours_24', 'new_year_snap', 'secret', 'rare', 'sparkle', 'First snap of the year', 'Snap pieces in the first hour of January 1', '@newyear', 1),
  A('new_year_snap', 'leap_day', 'secret', 'epic', 'calendar', 'The day that barely exists', 'Snap pieces on February 29', '@leap', 1),
  A('leap_day', 'lunch_break', 'secret', 'uncommon', 'clock', 'Lunch break', 'Complete a 300+ piece puzzle between 12:00 and 13:59', 'lunchPuzzles', 1),
  A('midnight_complete', 'midnight_10', 'secret', 'epic', 'sparkle', 'Friend of the night', 'Complete 10 puzzles (300+ pieces each) between 00:00 and 03:59', 'midnightCompletePuzzles', 10),
  A('dawn_complete', 'dawn_10', 'secret', 'epic', 'sparkle', 'First light crew', 'Complete 10 puzzles (300+ pieces each) between 05:00 and 07:59', 'dawnCompletePuzzles', 10),
  A('ach_450', 'ach_500', 'secret', 'legendary', 'crown', 'Keeper of everything', 'Unlock 500 achievements', '@ach', 500),
  A('ach_500', 'ach_550', 'secret', 'mythic', 'crown', 'Beyond perfection', 'Unlock 550 achievements', '@ach', 550),
];

function eventAchievements(list) {
  const out = [];
  let after = 'holiday_friday13';
  for (const h of HOLIDAYS) {
    const { goals, tiers } = EVENT_TIERS[h.id];
    let prev = tiers[0] ? after : eventAchId(h.id, 1);
    tiers.forEach((name, i) => {
      if (!name) return; // the original events already have their first achievement, a rare one, so their next tiers must not pay less
      const tier = i + 1, goal = goals[i - 1] || 1, id = eventAchId(h.id, tier), key = tier === 3 ? 'eventPuzzles' : 'eventSnaps';
      const value = (p) => p.stats[key]?.[h.id] || 0;
      const a = {
        after: prev, id, cat: 'seasonal', rarity: (tiers[0] ? ['common', 'uncommon', 'rare'] : ['', list.find((x) => x.id === eventAchId(h.id, 1)).rarity, 'epic'])[i], icon: h.icon,
        name, desc: eventTierDesc[tier](h.name, goal), check: (p) => value(p) >= goal,
      };
      if (h.id === 'fools' || h.id === 'friday13') a.secret = true;
      if (goal > 1) Object.assign(a, { target: goal, progress: (p) => [Math.min(goal, value(p)), goal] });
      out.push(a);
      prev = id;
    });
    if (tiers[0]) after = prev;
  }
  return out;
}

/** Puts the newer achievements next to their relatives in the original list. */
export function withMoreAchievements(list) {
  const next = new Map();
  for (const { after, ...a } of [...MORE_ACHIEVEMENTS, ...eventAchievements(list), ...MORE_AD_ACHIEVEMENTS]) next.set(after, [...(next.get(after) || []), a]);
  const out = [];
  const put = (a) => { out.push(a); for (const b of next.get(a.id) || []) put(b); };
  list.forEach(put);
  return out;
}

// ---------- Cosmetics ----------
const lv = (value) => ({ type: 'level', value });
const ach = (value) => ({ type: 'ach', value });
const layers = (bgColor, ...sizes) => ({
  bgColor,
  bgSize: [...sizes, '100% 100%'].join(', '),
  bgRepeat: [...sizes.map(() => 'repeat'), 'no-repeat'].join(', '),
});
const grad = (stops) => `linear-gradient(135deg,${stops})`;
const W = 'fill="#fff" fill-opacity=".94"';

// Every frame needs a .frame-<id> rule in styles.css
export const MORE_FRAMES = [
  { id: 'daily_ring', name: 'Daily Ring', unlock: ach('qsets_10') },
  { id: 'laurel', name: 'Laurel Wreath', unlock: ach('weekly_52') },
  { id: 'eternal_flame', name: 'Eternal Flame', unlock: ach('streak_180') },
  { id: 'moss', name: 'Moss', unlock: ach('decay_10') },
  { id: 'granite', name: 'Granite', unlock: ach('size_1500') },
  { id: 'gallery_pass', name: 'Gallery Pass', unlock: ach('museum_4') },
  { id: 'pulse', name: 'Pulse', unlock: ach('combo_2500') },
  { id: 'calendar_halo', name: 'Calendar Halo', unlock: ach('events_16') },
  { id: 'mythic_fire', name: 'Mythic Fire', unlock: ach('events_gold_all') },
  { id: 'nebula', name: 'Nebula', unlock: lv(150) },
  { id: 'supernova', name: 'Supernova', unlock: lv(350) },
  { id: 'crown_jewel', name: 'Crown Jewel', unlock: lv(750) },
  ...eventCosmetics('frame'),
  ...AD_FRAMES,
];

export const MORE_TITLES = [
  { id: 'errand_master', name: 'Errand Master', unlock: ach('quests_100') },
  { id: 'planner', name: 'Perfect Planner', unlock: ach('qsets_10') },
  { id: 'weekly_hero', name: 'Weekly Hero', unlock: ach('weekly_10') },
  { id: 'everyday_puzzler', name: 'Everyday Puzzler', unlock: ach('days_150') },
  { id: 'unbreakable', name: 'Unbreakable', unlock: ach('streak_180') },
  { id: 'in_rhythm', name: 'In the Rhythm', unlock: ach('combo_2500') },
  { id: 'museum_guide', name: 'Museum Guide', unlock: ach('museum_4') },
  { id: 'soul_of_season', name: 'Soul of the Season', unlock: ach('events_16') },
  { id: 'spirit_of_year', name: 'Spirit of the Year', unlock: ach('events_gold_all') },
  { id: 'trial_victor', name: 'Trial Victor', unlock: ach('hardcore_5') },
  { id: 'last_standing', name: 'Last One Standing', unlock: ach('hardcore_1000') },
  { id: 'skyscraper', name: 'Skyscraper', unlock: ach('size_4000') },
  { id: 'chronomancer', name: 'Chronomancer', unlock: ach('hours_24') },
  { id: 'comrade', name: 'Trusty Teammate', unlock: ach('coop_10') },
  { id: 'glue_hands', name: 'Glue Hands', unlock: ach('sticky_10') },
  { id: 'unspoiled', name: 'Unspoiled', unlock: ach('decay_1000') },
  { id: 'indestructible', name: 'Indestructible', unlock: ach('gauntlet') },
  { id: 'curator_many', name: 'Hanging Committee', unlock: ach('sheet_pics_20') },
  { id: 'masked_guest', name: 'Masked Guest', unlock: ach('anon_1') },
  { id: 'keen_eye', name: 'Keen Eye', unlock: lv(125) },
  { id: 'table_sage', name: 'Table Sage', unlock: lv(200) },
  { id: 'star_cartographer', name: 'Star Cartographer', unlock: lv(350) },
  ...eventCosmetics('title'),
  ...AD_TITLES,
];

export const MORE_BANNERS = [
  {
    id: 'drafting', name: 'Technical Drawing', unlock: ach('size_750'),
    ...layers('#123c6b', '60px 60px', '60px 60px', '12px 12px', '12px 12px'),
    css: `linear-gradient(rgba(219,234,254,.3) 1.2px, transparent 1.2px), linear-gradient(90deg, rgba(219,234,254,.3) 1.2px, transparent 1.2px), linear-gradient(rgba(219,234,254,.1) 1px, transparent 1px), linear-gradient(90deg, rgba(219,234,254,.1) 1px, transparent 1px), ${grad('#0f2f57 0%,#1d5a96 100%')}`,
  },
  {
    id: 'gallery_wall', name: 'Gallery Wall', unlock: ach('big_1'),
    ...layers('#3b2a20', '120px 64px', '120px 64px', '120px 64px'),
    css: `radial-gradient(ellipse 17px 22px at 26px 32px, #7dd3fc 0 40%, #0369a1 72%, #fbbf24 74% 97%, transparent 100%), radial-gradient(ellipse 22px 16px at 74px 30px, #fda4af 0 35%, #9f1239 72%, #fde68a 74% 97%, transparent 100%), radial-gradient(circle 10px at 108px 34px, #bbf7d0 0 30%, #166534 68%, #fbbf24 70% 95%, transparent 100%), ${grad('#4a2c2a 0%,#6b3f36 55%,#3f2a3f 100%')}`,
  },
  {
    id: 'ember_trail', name: 'Ember Trail', unlock: ach('streak_60'),
    ...layers('#1c0d0a', '74px 58px', '52px 80px'),
    css: `radial-gradient(circle at 18px 20px, rgba(251,146,60,.9) 0 2px, rgba(249,115,22,.25) 2.4px 5px, transparent 6px), radial-gradient(circle at 34px 52px, rgba(253,224,71,.8) 0 1.4px, transparent 2.4px), ${grad('#140807 0%,#5c1a0e 58%,#c2410c 100%')}`,
  },
  {
    id: 'check_board', name: 'Quest Board', unlock: ach('quests_100'),
    ...layers('#2d2117', '92px 48px', '92px 48px'),
    css: `linear-gradient(-45deg, transparent 0 22px, rgba(134,239,172,.55) 22px 25px, transparent 25px 100%), linear-gradient(180deg, transparent 46px, rgba(0,0,0,.3) 46px), ${grad('#1f2f27 0%,#2f5a45 55%,#6b5327 100%')}`,
  },
  {
    id: 'stained_glass', name: 'Stained Glass', unlock: ach('museum_25'),
    ...layers('#1e1b4b', '96px 72px', '96px 72px'),
    css: `conic-gradient(from 45deg at 50% 50%, rgba(220,38,38,.62) 88deg, #17131f 88deg 92deg, rgba(37,99,235,.62) 92deg 178deg, #17131f 178deg 182deg, rgba(5,150,105,.62) 182deg 268deg, #17131f 268deg 272deg, rgba(217,119,6,.7) 272deg 358deg, #17131f 358deg), radial-gradient(circle at 50% 50%, rgba(255,255,255,.35), transparent 70%), ${grad('#312e81 0%,#7c2d12 100%')}`,
  },
  {
    id: 'neon_grid', name: 'Neon Grid', unlock: lv(150),
    ...layers('#0b0620', '100% 100%', '34px 34px', '34px 34px'),
    css: `radial-gradient(ellipse at 50% 120%, rgba(244,114,182,.75), transparent 60%), linear-gradient(rgba(34,211,238,.42) 1.4px, transparent 1.4px), linear-gradient(90deg, rgba(34,211,238,.42) 1.4px, transparent 1.4px), ${grad('#0b0620 0%,#2e1065 60%,#4a044e 100%')}`,
  },
  {
    id: 'topography', name: 'Topography', unlock: lv(200),
    css: `repeating-radial-gradient(circle at 22% 38%, transparent 0 13px, rgba(217,249,157,.24) 13px 14.4px), repeating-radial-gradient(circle at 86% 82%, transparent 0 15px, rgba(254,240,138,.2) 15px 16.4px), ${grad('#10231b 0%,#2f5d3a 52%,#6b6a2c 100%')}`,
  },
  {
    id: 'deep_field', name: 'Deep Field', unlock: lv(350),
    css: `radial-gradient(ellipse 60px 14px at 24% 40%, rgba(253,186,116,.8), transparent 70%), radial-gradient(ellipse 34px 26px at 66% 66%, rgba(147,197,253,.75), transparent 70%), radial-gradient(ellipse 90px 22px at 88% 22%, rgba(216,180,254,.7), transparent 70%), radial-gradient(circle at 46% 24%, #fff 0 1.4px, transparent 2px), radial-gradient(circle at 10% 76%, #fff 0 1.4px, transparent 2px), radial-gradient(circle at 56% 86%, #fde68a 0 1.4px, transparent 2px), radial-gradient(circle at 78% 48%, #fff 0 1.2px, transparent 1.8px), ${grad('#02030a 0%,#0b1030 55%,#1a0b2e 100%')}`,
  },
  {
    id: 'mythic_dawn', name: 'Mythic Dawn', unlock: ach('hardcore_1000'),
    css: `repeating-conic-gradient(from 0deg at 50% 118%, rgba(255,237,213,.2) 0 7deg, transparent 7deg 14deg), radial-gradient(circle at 50% 118%, #fef3c7 0 18%, rgba(251,146,60,.75) 30%, transparent 62%), ${grad('#2a0a3d 0%,#9d174d 50%,#dc2626 100%')}`,
  },
  ...eventCosmetics('banner'),
  ...AD_BANNERS,
];

// Avatars with an unlock condition. The original 22 stay free for everyone.
export const MORE_AVATARS = [
  {
    id: 'medal', name: 'Medal', bg: grad('#22c55e,#14532d'), unlock: ach('quests_25'),
    svg: `<path d="M21 10h9l4 14-6 5zM43 10h-9l-4 14 6 5z" fill="#fde68a"/><circle cx="32" cy="38" r="14" ${W}/><path d="M32 30l2.5 5.2 5.6.7-4.1 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.7z" fill="#15803d"/>`,
  },
  {
    id: 'hourglass', name: 'Hourglass', bg: grad('#eab308,#713f12'), unlock: ach('hours_100'),
    svg: `<rect x="17" y="10" width="30" height="5" rx="2.5" fill="#fff"/><rect x="17" y="49" width="30" height="5" rx="2.5" fill="#fff"/><path d="M21 15h22c0 9-7 12-7 17s7 8 7 17H21c0-9 7-12 7-17s-7-8-7-17z" ${W}/><path d="M25 21h14c-2 4-5 6-7 9-2-3-5-5-7-9zM24 47c1-4 5-6 8-7 3 1 7 3 8 7z" fill="#d97706"/>`,
  },
  {
    id: 'phoenix', name: 'Phoenix', bg: grad('#fb923c,#9f1239'), unlock: ach('streak_60'),
    svg: `<path d="M32 13c4 3 5 7 3 11 7 0 13-4 16-11 3 13-3 22-12 25l4 13-11-7-11 7 4-13c-9-3-15-12-12-25 3 7 9 11 16 11-2-4-1-8 3-11z" ${W}/><circle cx="32" cy="22" r="1.9" fill="#9f1239"/><path d="M32 29v11M27 30l2 8M37 30l-2 8" stroke="#f97316" stroke-width="2" stroke-linecap="round"/>`,
  },
  {
    id: 'cube', name: 'Cube', bg: grad('#6366f1,#1e1b4b'), unlock: ach('size_500_25'),
    svg: '<path d="M32 10l19 10-19 11-19-11z" fill="#fff"/><path d="M13 21l18 11v22L13 43z" fill="#c7d2fe"/><path d="M51 21L33 32v22l18-11z" fill="#818cf8"/><path d="M22.5 15l19 10.800M41.5 15l-19 10.800M22 26.500v22M42 26.500v22M13 32l18 11 20-11" stroke="#312e81" stroke-width="1.8"/>',
  },
  {
    id: 'telescope', name: 'Telescope', bg: grad('#3b82f6,#0f172a'), unlock: ach('museum_nasa'),
    svg: `<path d="M12 33l27-15 6 11-27 14z" ${W}/><path d="M40 15l6-3 8 15-6 3z" fill="#fde68a"/><path d="M30 37l-7 17M32 37l9 17M31 36v14" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><circle cx="19" cy="17" r="1.8" fill="#fff"/><circle cx="28" cy="12" r="1.3" fill="#fff"/>`,
  },
  {
    id: 'cup', name: 'Champion Cup', bg: grad('#f59e0b,#7c2d12'), unlock: lv(30),
    svg: `<path d="M20 12h24v13c0 8-5 13-12 13s-12-5-12-13z" ${W}/><path d="M20 16h-8c0 8 3 13 10 14M44 16h8c0 8-3 13-10 14" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/><path d="M29 38h6v7h-6z" fill="#fff"/><rect x="21" y="45" width="22" height="7" rx="2.5" fill="#fde68a"/><path d="M32 17l1.8 3.8 4.2.5-3.1 2.9.8 4.1-3.7-2-3.7 2 .8-4.1-3.1-2.9 4.2-.5z" fill="#d97706"/>`,
  },
  {
    id: 'diamond', name: 'Diamond', bg: grad('#67e8f9,#1e40af'), unlock: lv(100),
    svg: '<path d="M20 15h24l10 13-22 25L10 28z" fill="#fff"/><path d="M10 28h44L32 53z" fill="#a5f3fc"/><path d="M24 28l8-13 8 13-8 25z" fill="#ecfeff"/><path d="M10 28h44M20 15l4 13 8 25 8-25 4-13M24 28l8-13 8 13" stroke="#0e7490" stroke-width="1.6" stroke-linejoin="round"/>',
  },
  {
    id: 'infinity', name: 'Infinity', bg: 'conic-gradient(from 210deg,#f472b6,#8b5cf6,#22d3ee,#fbbf24,#f472b6)', unlock: lv(300),
    svg: '<path d="M32 32c-4-6-8-9-12.5-9a9 9 0 0 0 0 18c4.5 0 8.5-3 12.5-9 4-6 8-9 12.5-9a9 9 0 0 1 0 18c-4.5 0-8.5-3-12.5-9z" stroke="#fff" stroke-width="5.6" stroke-linejoin="round"/>',
  },
  ...eventCosmetics('avatar'),
  ...AD_AVATARS,
];
