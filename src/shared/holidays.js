// Pure seasonal & holiday calendar engine (no DOM/Node dependencies).
// Detects active real-world holidays and computes Gregorian Easter automatically.

export function gregorianEaster(year) {
  // Anonymous Gregorian algorithm (Meeus/Jones/Butcher)
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = March, 4 = April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

// First day of the Lunar New Year. It follows the Chinese calendar, so the dates are a table, not a formula.
const LUNAR_NEW_YEAR = {
  2025: [1, 29], 2026: [2, 17], 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3], 2031: [1, 23], 2032: [2, 11],
  2033: [1, 31], 2034: [2, 19], 2035: [2, 8], 2036: [1, 28], 2037: [2, 15], 2038: [2, 4], 2039: [1, 24], 2040: [2, 12],
};

// Whole days from date b to date a, ignoring the time and daylight saving shifts
const dayDiff = (a, y, m, d) => Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(y, m - 1, d)) / 86400000);
// Window inside one calendar year: from month m1 day d1 to month m2 day d2, both included
const between = (m1, d1, m2, d2) => (d) => {
  const k = (d.getMonth() + 1) * 100 + d.getDate();
  return k >= m1 * 100 + d1 && k <= m2 * 100 + d2;
};

export const HOLIDAYS = [
  {
    id: 'winter',
    achId: 'holiday_winter',
    name: 'Winter Holidays',
    subtitle: 'Cozy lights, snow outside, and festive puzzling',
    rewardHint: 'Play a puzzle to unlock "Winter Magic", Frost Crystal frame & Winter Wonderland banner',
    xpBonus: 0.25,
    accent: '#60a5fa',
    accent2: '#fde68a',
    bannerCss: 'linear-gradient(125deg, #10243d 0%, #1d4268 48%, #2e3458 100%)',
    confetti: ['#60a5fa', '#bae6fd', '#ffffff', '#fde68a', '#f87171', '#34d399'],
    particles: 'snow',
    icon: 'sparkle',
    matches(d) {
      const m = d.getMonth() + 1, day = d.getDate();
      return (m === 12 && day >= 20) || (m === 1 && day <= 10);
    },
  },
  {
    id: 'puzzle_day',
    achId: 'holiday_puzzle_day',
    name: 'World Puzzle Day',
    subtitle: 'Celebrating jigsaw lovers everywhere (Jan 28 - 30)',
    rewardHint: 'Snap pieces to unlock "World Puzzle Day" & Golden Piece frame',
    xpBonus: 0.35,
    accent: '#f5b841',
    accent2: '#fde68a',
    bannerCss: 'linear-gradient(125deg, #3c260a 0%, #7d4f16 50%, #2d1e0c 100%)',
    confetti: ['#f5b841', '#fde68a', '#fb923c', '#60a5fa', '#34d399', '#ffffff'],
    particles: 'sparkles',
    icon: 'shape',
    matches(d) {
      const m = d.getMonth() + 1, day = d.getDate();
      return m === 1 && day >= 28 && day <= 30;
    },
  },
  {
    id: 'valentine',
    achId: 'holiday_valentine',
    name: 'Valentine\'s Days',
    subtitle: 'Warm hearts and cozy co-op tables',
    rewardHint: 'Snap pieces to unlock "Heart to Heart" & Rose Velvet banner',
    xpBonus: 0.20,
    accent: '#f472b6',
    accent2: '#fda4af',
    bannerCss: 'linear-gradient(125deg, #3b1328 0%, #7a234c 52%, #4a1936 100%)',
    confetti: ['#f472b6', '#fb7185', '#fda4af', '#fbcfe8', '#ffffff', '#fde68a'],
    particles: 'sparkles',
    icon: 'heart',
    matches(d) {
      const m = d.getMonth() + 1, day = d.getDate();
      return m === 2 && day >= 11 && day <= 16;
    },
  },
  {
    id: 'fools',
    achId: 'holiday_fools',
    name: 'April Fools\' Day',
    subtitle: 'Expect the unexpected - try Mystery Randomizer!',
    rewardHint: 'Snap pieces on April 1 to unlock "Plot Twist" & Trickster title',
    xpBonus: 0.25,
    accent: '#c084fc',
    accent2: '#34d399',
    bannerCss: 'linear-gradient(125deg, #2a1447 0%, #5b2587 48%, #1d4d4f 100%)',
    confetti: ['#c084fc', '#34d399', '#facc15', '#fb7185', '#38bdf8'],
    particles: 'sparkles',
    icon: 'sparkle',
    matches(d) {
      return d.getMonth() + 1 === 4 && d.getDate() === 1;
    },
  },
  {
    id: 'spring',
    achId: 'holiday_spring',
    name: 'Spring Bloom',
    subtitle: 'Fresh blossoms and sunlit puzzles',
    rewardHint: 'Snap pieces to unlock "Spring Blossom" & Spring Meadow banner',
    xpBonus: 0.20,
    accent: '#4ade80',
    accent2: '#f9a8d4',
    bannerCss: 'linear-gradient(125deg, #163322 0%, #2a6342 52%, #4a3552 100%)',
    confetti: ['#4ade80', '#86efac', '#f9a8d4', '#fde047', '#ffffff'],
    particles: 'petals',
    icon: 'sparkle',
    matches(d) {
      const m = d.getMonth() + 1, day = d.getDate();
      if (m === 3 && day >= 20 && day <= 23) return true;
      const e = gregorianEaster(d.getFullYear());
      const easterTs = new Date(d.getFullYear(), e.month - 1, e.day).getTime();
      const curTs = new Date(d.getFullYear(), d.getMonth(), day).getTime();
      const diffDays = Math.round((curTs - easterTs) / 86400000);
      return diffDays >= -3 && diffDays <= 4;
    },
  },
  {
    id: 'summer',
    achId: 'holiday_summer',
    name: 'Summer Solstice',
    subtitle: 'Longest days of the year, golden light on the table',
    rewardHint: 'Snap pieces to unlock "Endless Sun" & Golden Summer banner',
    xpBonus: 0.20,
    accent: '#fbbf24',
    accent2: '#fb923c',
    bannerCss: 'linear-gradient(125deg, #3d240b 0%, #995314 52%, #1e4d6b 100%)',
    confetti: ['#fbbf24', '#fb923c', '#38bdf8', '#fde68a', '#ffffff'],
    particles: 'sparkles',
    icon: 'sparkle',
    matches(d) {
      const m = d.getMonth() + 1, day = d.getDate();
      return m === 6 && day >= 19 && day <= 24;
    },
  },
  {
    id: 'halloween',
    achId: 'holiday_halloween',
    name: 'Spooky Season',
    subtitle: 'Candlelight, autumn shadows, and mysterious puzzles',
    rewardHint: 'Play during Halloween to unlock "Midnight Harvest", Jack-o\'-Lantern frame & Haunted Moon banner',
    xpBonus: 0.25,
    accent: '#fb923c',
    accent2: '#c084fc',
    bannerCss: 'linear-gradient(125deg, #1f1126 0%, #4b1d3f 48%, #7c2d12 100%)',
    confetti: ['#fb923c', '#c084fc', '#a3e635', '#f59e0b', '#e2e8f0'],
    particles: 'embers',
    icon: 'sparkle',
    matches(d) {
      const m = d.getMonth() + 1, day = d.getDate();
      return (m === 10 && day >= 24) || (m === 11 && day <= 2);
    },
  },
  {
    id: 'friday13',
    achId: 'holiday_friday13',
    name: 'Friday the 13th',
    subtitle: 'A rare lucky day for fearless puzzlers',
    rewardHint: 'Snap pieces today to unlock "Lucky Thirteen" & Lucky 13 title',
    xpBonus: 0.20,
    accent: '#a78bfa',
    accent2: '#f43f5e',
    bannerCss: 'linear-gradient(125deg, #121024 0%, #2d1b4e 52%, #3b1322 100%)',
    confetti: ['#a78bfa', '#f43f5e', '#e2e8f0', '#6366f1'],
    particles: 'sparkles',
    icon: 'sparkle',
    matches(d) {
      return d.getDay() === 5 && d.getDate() === 13;
    },
  },
  {
    id: 'lunar',
    achId: 'holiday_lunar',
    name: 'Lunar New Year',
    subtitle: 'Red lanterns, sweet tangerines and a fresh start',
    rewardHint: 'Snap pieces to unlock the "Lantern Night" banner, then go for two more rewards',
    xpBonus: 0.25,
    accent: '#ef4444',
    accent2: '#fcd34d',
    bannerCss: 'linear-gradient(125deg, #3f0d12 0%, #8f1d1d 50%, #6b3a0c 100%)',
    confetti: ['#ef4444', '#fcd34d', '#8f1d1d', '#ffffff'],
    particles: 'embers',
    icon: 'sparkle',
    matches: (d) => {
      const start = LUNAR_NEW_YEAR[d.getFullYear()];
      if (!start) return false;
      const diff = dayDiff(d, d.getFullYear(), start[0], start[1]);
      return diff >= -1 && diff <= 6;
    },
  },
  {
    id: 'pi',
    achId: 'holiday_pi',
    name: 'Pi Days',
    subtitle: 'Circles, numbers and a puzzle that never has to end',
    rewardHint: 'Snap pieces to unlock the "Golden Ratio" banner, then go for two more rewards',
    xpBonus: 0.15,
    accent: '#38bdf8',
    accent2: '#fbbf24',
    bannerCss: 'linear-gradient(125deg, #0b2239 0%, #14507a 52%, #57400f 100%)',
    confetti: ['#38bdf8', '#fbbf24', '#14507a', '#ffffff'],
    particles: 'sparkles',
    icon: 'grid',
    matches: between(3, 13, 3, 15),
  },
  {
    id: 'clover',
    achId: 'holiday_clover',
    name: 'Lucky Clover Days',
    subtitle: 'Green hills and a little bit of luck in every piece',
    rewardHint: 'Snap pieces to unlock the "Clover Field" banner, then go for two more rewards',
    xpBonus: 0.15,
    accent: '#4ade80',
    accent2: '#fde047',
    bannerCss: 'linear-gradient(125deg, #0c2d1a 0%, #15803d 55%, #4d5a10 100%)',
    confetti: ['#4ade80', '#fde047', '#15803d', '#ffffff'],
    particles: 'petals',
    icon: 'star',
    matches: between(3, 16, 3, 18),
  },
  {
    id: 'art',
    achId: 'holiday_art',
    name: 'World Art Days',
    subtitle: 'Every finished puzzle is a small exhibition',
    rewardHint: 'Snap pieces to unlock the "Paint Splash" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#f472b6',
    accent2: '#60a5fa',
    bannerCss: 'linear-gradient(125deg, #2b1239 0%, #7a2560 50%, #1d4a7a 100%)',
    confetti: ['#f472b6', '#60a5fa', '#7a2560', '#ffffff'],
    particles: 'petals',
    icon: 'palette',
    matches: between(4, 15, 4, 18),
  },
  {
    id: 'earth',
    achId: 'holiday_earth',
    name: 'Earth Days',
    subtitle: 'One small planet, thousands of pieces',
    rewardHint: 'Snap pieces to unlock the "Blue Marble" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#34d399',
    accent2: '#7dd3fc',
    bannerCss: 'linear-gradient(125deg, #06281f 0%, #0f6b52 50%, #12486f 100%)',
    confetti: ['#34d399', '#7dd3fc', '#0f6b52', '#ffffff'],
    particles: 'petals',
    icon: 'map',
    matches: between(4, 20, 4, 23),
  },
  {
    id: 'museum',
    achId: 'holiday_museum',
    name: 'Museum Week',
    subtitle: 'Quiet halls, tall ceilings and great pictures',
    rewardHint: 'Snap pieces to unlock the "Marble Hall" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#d6b98c',
    accent2: '#fef3c7',
    bannerCss: 'linear-gradient(125deg, #2a221a 0%, #6d5838 52%, #3a3230 100%)',
    confetti: ['#d6b98c', '#fef3c7', '#6d5838', '#ffffff'],
    particles: 'sparkles',
    icon: 'image',
    matches: between(5, 14, 5, 20),
  },
  {
    id: 'ocean',
    achId: 'holiday_ocean',
    name: 'Ocean Days',
    subtitle: 'Coral gardens and whales just under the table',
    rewardHint: 'Snap pieces to unlock the "Coral Reef" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#22d3ee',
    accent2: '#fda4af',
    bannerCss: 'linear-gradient(125deg, #04263b 0%, #0b6a86 52%, #7a3450 100%)',
    confetti: ['#22d3ee', '#fda4af', '#0b6a86', '#ffffff'],
    particles: 'sparkles',
    icon: 'color',
    matches: between(6, 6, 6, 8),
  },
  {
    id: 'play',
    achId: 'holiday_play',
    name: 'Days of Play',
    subtitle: 'No reason needed: just sit down and play',
    rewardHint: 'Snap pieces to unlock the "Confetti Pop" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#fb923c',
    accent2: '#a5f3fc',
    bannerCss: 'linear-gradient(125deg, #4a1d3f 0%, #b4433a 50%, #1f6f7a 100%)',
    confetti: ['#fb923c', '#a5f3fc', '#b4433a', '#ffffff'],
    particles: 'petals',
    icon: 'heart',
    matches: between(6, 9, 6, 12),
  },
  {
    id: 'star',
    achId: 'holiday_star',
    name: 'Star Festival',
    subtitle: 'Paper wishes on bamboo under the Milky Way',
    rewardHint: 'Snap pieces to unlock the "Bamboo Wishes" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#818cf8',
    accent2: '#86efac',
    bannerCss: 'linear-gradient(125deg, #0d1233 0%, #2f2f7d 52%, #14532d 100%)',
    confetti: ['#818cf8', '#86efac', '#2f2f7d', '#ffffff'],
    particles: 'sparkles',
    icon: 'star',
    matches: between(7, 5, 7, 8),
  },
  {
    id: 'strategy',
    achId: 'holiday_strategy',
    name: 'Strategy Week',
    subtitle: 'Think three moves ahead, then snap',
    rewardHint: 'Snap pieces to unlock the "Checkmate Board" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#cbd5e1',
    accent2: '#fbbf24',
    bannerCss: 'linear-gradient(125deg, #15171c 0%, #3b4252 52%, #5a4514 100%)',
    confetti: ['#cbd5e1', '#fbbf24', '#3b4252', '#ffffff'],
    particles: 'sparkles',
    icon: 'crown',
    matches: between(7, 18, 7, 22),
  },
  {
    id: 'cat',
    achId: 'holiday_cat',
    name: 'Cat Days',
    subtitle: 'Someone is about to lie down on your puzzle',
    rewardHint: 'Snap pieces to unlock the "Paw Prints" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#fdba74',
    accent2: '#f9a8d4',
    bannerCss: 'linear-gradient(125deg, #3a1d12 0%, #8a4a24 50%, #6b2a4a 100%)',
    confetti: ['#fdba74', '#f9a8d4', '#8a4a24', '#ffffff'],
    particles: 'petals',
    icon: 'heart',
    matches: between(8, 6, 8, 9),
  },
  {
    id: 'perseids',
    achId: 'holiday_perseids',
    name: 'Falling Stars',
    subtitle: 'The Perseids are here: keep a wish ready',
    rewardHint: 'Snap pieces to unlock the "Meteor Shower" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#93c5fd',
    accent2: '#fef08a',
    bannerCss: 'linear-gradient(125deg, #080c20 0%, #1d2b64 55%, #4a3a72 100%)',
    confetti: ['#93c5fd', '#fef08a', '#1d2b64', '#ffffff'],
    particles: 'snow',
    icon: 'star',
    matches: between(8, 11, 8, 14),
  },
  {
    id: 'photo',
    achId: 'holiday_photo',
    name: 'Photography Days',
    subtitle: 'Find the best light and take your time',
    rewardHint: 'Snap pieces to unlock the "Film Strip" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#a1a1aa',
    accent2: '#fb7185',
    bannerCss: 'linear-gradient(125deg, #18181b 0%, #3f3f46 52%, #6b2230 100%)',
    confetti: ['#a1a1aa', '#fb7185', '#3f3f46', '#ffffff'],
    particles: 'sparkles',
    icon: 'film',
    matches: between(8, 18, 8, 21),
  },
  {
    id: 'reading',
    achId: 'holiday_reading',
    name: 'Cozy Reading Days',
    subtitle: 'A blanket, a good book and a puzzle nearby',
    rewardHint: 'Snap pieces to unlock the "Old Library" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#c08457',
    accent2: '#fde68a',
    bannerCss: 'linear-gradient(125deg, #2a1710 0%, #6b3f22 52%, #1f3a34 100%)',
    confetti: ['#c08457', '#fde68a', '#6b3f22', '#ffffff'],
    particles: 'sparkles',
    icon: 'bookmark',
    matches: between(9, 5, 9, 9),
  },
  {
    id: 'autumn',
    achId: 'holiday_autumn',
    name: 'Autumn Equinox',
    subtitle: 'Golden leaves and the first cool evenings',
    rewardHint: 'Snap pieces to unlock the "Maple Alley" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#f97316',
    accent2: '#facc15',
    bannerCss: 'linear-gradient(125deg, #3b140c 0%, #a2410f 52%, #5c4a12 100%)',
    confetti: ['#f97316', '#facc15', '#a2410f', '#ffffff'],
    particles: 'petals',
    icon: 'sparkle',
    matches: between(9, 20, 9, 26),
  },
  {
    id: 'coffee',
    achId: 'holiday_coffee',
    name: 'Coffee Days',
    subtitle: 'One more cup, one more row',
    rewardHint: 'Snap pieces to unlock the "Latte Art" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#d4a373',
    accent2: '#fff1d6',
    bannerCss: 'linear-gradient(125deg, #24140c 0%, #6f4527 52%, #3b2a20 100%)',
    confetti: ['#d4a373', '#fff1d6', '#6f4527', '#ffffff'],
    particles: 'sparkles',
    icon: 'heart',
    matches: between(9, 29, 10, 2),
  },
  {
    id: 'space',
    achId: 'holiday_space',
    name: 'Space Week',
    subtitle: 'Countdown finished: pieces are in orbit',
    rewardHint: 'Snap pieces to unlock the "Orbital Route" banner, then go for two more rewards',
    xpBonus: 0.20,
    accent: '#8b5cf6',
    accent2: '#67e8f9',
    bannerCss: 'linear-gradient(125deg, #090a1f 0%, #3a1d78 50%, #0c5468 100%)',
    confetti: ['#8b5cf6', '#67e8f9', '#3a1d78', '#ffffff'],
    particles: 'snow',
    icon: 'star',
    matches: between(10, 4, 10, 10),
  },
  {
    id: 'kindness',
    achId: 'holiday_kindness',
    name: 'Kindness Week',
    subtitle: 'Warm words and a place at the table for everyone',
    rewardHint: 'Snap pieces to unlock the "Warm Embrace" banner, then go for two more rewards',
    xpBonus: 0.15,
    accent: '#fb7185',
    accent2: '#fdba74',
    bannerCss: 'linear-gradient(125deg, #3d1420 0%, #9f2f4a 50%, #8a4b1c 100%)',
    confetti: ['#fb7185', '#fdba74', '#9f2f4a', '#ffffff'],
    particles: 'petals',
    icon: 'heart',
    matches: between(11, 10, 11, 16),
  },
  {
    id: 'advent',
    achId: 'holiday_advent',
    name: 'Advent Lights',
    subtitle: 'Candles, gingerbread and the smell of pine',
    rewardHint: 'Snap pieces to unlock the "Gingerbread" banner, then go for two more rewards',
    xpBonus: 0.15,
    accent: '#f59e0b',
    accent2: '#fca5a5',
    bannerCss: 'linear-gradient(125deg, #1d2a1c 0%, #7a2a1c 52%, #8a5a14 100%)',
    confetti: ['#f59e0b', '#fca5a5', '#7a2a1c', '#ffffff'],
    particles: 'snow',
    icon: 'sparkle',
    matches: between(12, 4, 12, 10),
  },
];

export const HOLIDAY_MAP = Object.assign(Object.create(null), Object.fromEntries(HOLIDAYS.map((h) => [h.id, h])));

// The calendar is asked on every snap, so the answer for the last seen day is kept
let cachedDay = '';
let cachedList = [];
export function holidaysForDate(ts = Date.now()) {
  const d = ts instanceof Date ? ts : new Date(ts);
  const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (key !== cachedDay) {
    cachedList = HOLIDAYS.filter((h) => h.matches(d));
    cachedDay = key;
  }
  return cachedList.slice();
}

export function activeHoliday(ts = Date.now()) {
  const list = holidaysForDate(ts);
  if (!list.length) return null;
  // Prefer higher XP bonus (e.g., April Fools / Puzzle Day / Winter over overlapping events)
  return list.sort((a, b) => b.xpBonus - a.xpBonus)[0];
}

const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

/** Running or next run of an event: first and last day, and how many days are left until the start or the end. */
export function holidayWindow(holiday, ts = Date.now()) {
  const today = addDays(new Date(ts), 0);
  let start = null;
  // Friday the 13th can be up to 14 months away, all other events come back within a year
  for (let i = 0; i <= 430 && !start; i++) {
    const d = addDays(today, i);
    if (holiday.matches(d)) start = d;
  }
  if (!start) return null;
  const active = start.getTime() === today.getTime();
  if (active) while (holiday.matches(addDays(start, -1))) start = addDays(start, -1);
  let end = active ? today : start;
  while (holiday.matches(addDays(end, 1))) end = addDays(end, 1);
  const days = (a, b) => Math.round((a - b) / 86400000);
  return { active, start: start.getTime(), end: end.getTime(), startsIn: active ? 0 : days(start, today), endsIn: days(end, today) };
}

/** All events in the order they come: running ones first, then by start date. */
export function holidaySchedule(ts = Date.now()) {
  return HOLIDAYS
    .map((holiday) => ({ holiday, ...holidayWindow(holiday, ts) }))
    .filter((x) => x.start)
    .sort((a, b) => (b.active - a.active) || (a.active ? a.endsIn - b.endsIn : a.start - b.start));
}
