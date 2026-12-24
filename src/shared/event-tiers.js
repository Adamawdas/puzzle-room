// Three reward tiers for every event of the calendar (holidays.js): join, make snaps, finish puzzles.
// Snaps and puzzles are counted for all years together, so an unfinished tier can be completed next time.
// Pure data (no DOM/Node). Achievements and cosmetics are built from it in profile-logic.js.

import { HOLIDAYS } from './holidays.js';

// goals: [snaps for tier 2, finished 300+ puzzles for tier 3]
// tiers: achievement names. The first tier of the original 8 events is an older achievement, hence null.
// rewards: one cosmetic item for each tier; null means the older achievement already has its own rewards.
const banner = (id, name, css, extra = {}) => ({ kind: 'banner', id, name, css, ...extra });
const title = (id, name) => ({ kind: 'title', id, name });
const frame = (id, name) => ({ kind: 'frame', id, name });
const avatar = (id, name, bg, svg) => ({ kind: 'avatar', id, name, bg: `linear-gradient(135deg,${bg})`, svg });
const tile = (bgColor, ...sizes) => ({
  bgColor,
  bgSize: [...sizes, '100% 100%'].join(', '),
  bgRepeat: [...sizes.map(() => 'repeat'), 'no-repeat'].join(', '),
});
const W = 'fill="#fff" fill-opacity=".94"';

export const EVENT_TIERS = {
  winter: {
    goals: [500, 5], tiers: [null, 'Snowed in', 'Keeper of the hearth'],
    rewards: [null, title('hearth_keeper', 'Hearth Keeper'), avatar('fir_tree', 'Fir Tree', '#0f766e,#14532d',
      `<path d="M32 9l11 14h-6l9 11h-7l10 12H15l10-12h-7l9-11h-6z" ${W}/><rect x="28.5" y="46" width="7" height="8" rx="1.5" fill="#fcd34d"/><circle cx="28" cy="28" r="2.2" fill="#ef4444"/><circle cx="37" cy="33" r="2.2" fill="#f59e0b"/><circle cx="29" cy="40" r="2.2" fill="#38bdf8"/>`)],
  },
  puzzle_day: {
    goals: [300, 2], tiers: [null, 'Festival of pieces', 'Patron of puzzles'],
    rewards: [null, title('piece_patron', 'Piece Patron'), banner('jigsaw_gold', 'Golden Jigsaw',
      'radial-gradient(circle at 50% 0, rgba(253,230,138,.34) 0 6px, transparent 6.6px), radial-gradient(circle at 0 50%, rgba(253,230,138,.34) 0 6px, transparent 6.6px), linear-gradient(rgba(253,230,138,.28) 1.5px, transparent 1.5px), linear-gradient(90deg, rgba(253,230,138,.28) 1.5px, transparent 1.5px), linear-gradient(135deg,#3c260a 0%,#a16207 52%,#5a3a0c 100%)',
      tile('#5a3a0c', '40px 40px', '40px 40px', '40px 40px', '40px 40px'))],
  },
  valentine: {
    goals: [300, 2], tiers: [null, 'Love letters', 'Two halves'],
    rewards: [null, title('hopeless_romantic', 'Hopeless Romantic'), frame('rose_garden', 'Rose Garden')],
  },
  fools: {
    goals: [100, 1], tiers: [null, 'Straight face', 'Last laugh'],
    rewards: [null, title('grand_jester', 'Grand Jester'), avatar('jester', 'Jester', '#7c3aed,#db2777',
      `<path d="M14 40c-2-10 1-19 8-24 0 7 4 11 10 13 6-2 10-6 10-13 7 5 10 14 8 24z" ${W}/><rect x="14" y="41" width="36" height="8" rx="4" fill="#fde047"/><circle cx="22" cy="14" r="3.6" fill="#fde047"/><circle cx="42" cy="14" r="3.6" fill="#34d399"/><path d="M32 29v11" stroke="#7c3aed" stroke-width="2.6"/>`)],
  },
  spring: {
    goals: [300, 3], tiers: [null, 'In full bloom', 'Gardener of spring'],
    rewards: [null, title('spring_gardener', 'Spring Gardener'), frame('blossom_wreath', 'Blossom Wreath')],
  },
  summer: {
    goals: [300, 2], tiers: [null, 'Midsummer night', 'Chasing the sun'],
    rewards: [null, title('sun_chaser', 'Sun Chaser'), frame('solstice', 'Solstice Ring')],
  },
  halloween: {
    goals: [400, 4], tiers: [null, 'Trick or treat', 'Lord of the harvest'],
    rewards: [null, title('harvest_lord', 'Harvest Lord'), avatar('ghost', 'Friendly Ghost', '#4c1d95,#ea580c',
      `<path d="M16 50V30a16 16 0 0 1 32 0v20l-5.3-4-5.3 4-5.4-4-5.3 4-5.4-4z" ${W}/><ellipse cx="26" cy="30" rx="2.8" ry="3.8" fill="#2e1065"/><ellipse cx="38" cy="30" rx="2.8" ry="3.8" fill="#2e1065"/><path d="M28 38c2 2.6 6 2.6 8 0" stroke="#2e1065" stroke-width="2.4" stroke-linecap="round"/>`)],
  },
  friday13: {
    goals: [100, 1], tiers: [null, 'Thirteen steps', 'Not a matter of luck'],
    rewards: [null, title('unshaken', 'Unshaken'), avatar('black_cat', 'Black Cat', '#a78bfa,#4c1d95',
      '<path d="M15 47V17l11 9h12l11-9v30c0 5-7 8-17 8s-17-3-17-8z" fill="#18122b"/><ellipse cx="25" cy="37" rx="3.6" ry="4.2" fill="#fde047"/><ellipse cx="39" cy="37" rx="3.6" ry="4.2" fill="#fde047"/><path d="M25 34.5v5M39 34.5v5" stroke="#18122b" stroke-width="1.8" stroke-linecap="round"/><path d="M30 44h4l-2 2.4z" fill="#f9a8d4"/>')],
  },
  lunar: {
    goals: [300, 3], tiers: ['Red envelope', 'Lantern parade', 'Dragon dance'],
    rewards: [banner('lantern_night', 'Lantern Night',
      'radial-gradient(ellipse 9px 11px at 22px 20px, rgba(252,211,77,.55) 0 60%, transparent 64%), radial-gradient(ellipse 6px 8px at 56px 44px, rgba(248,113,113,.6) 0 60%, transparent 64%), linear-gradient(135deg,#2a070b 0%,#991b1b 52%,#b45309 100%)',
      tile('#7f1d1d', '78px 66px', '78px 66px')), title('lantern_bearer', 'Lantern Bearer'), frame('jade_dragon', 'Jade Dragon')],
  },
  pi: {
    goals: [314, 1], tiers: ['Three point one four', 'Endless digits', 'Full circle'],
    rewards: [banner('golden_ratio', 'Golden Ratio',
      'repeating-radial-gradient(circle at 78% 60%, rgba(251,191,36,.3) 0 1.5px, transparent 1.5px 17px), linear-gradient(135deg,#0b2239 0%,#14507a 55%,#7a5a14 100%)'),
    title('number_cruncher', 'Number Cruncher'), avatar('pi', 'Pi', '#38bdf8,#1e3a8a',
      '<path d="M14 24c2-5 5-6 9-6h27M26 19c0 12-1 20-6 28M39 19c-1 11-2 19 0 24 1.4 3.4 5.4 3.4 8 0" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>')],
  },
  clover: {
    goals: [200, 1], tiers: ['Four-leaf find', 'Pot of gold', 'End of the rainbow'],
    rewards: [banner('clover_field', 'Clover Field',
      'radial-gradient(circle at 16px 12px, rgba(134,239,172,.32) 0 5px, transparent 5.6px), radial-gradient(circle at 11px 20px, rgba(134,239,172,.32) 0 5px, transparent 5.6px), radial-gradient(circle at 21px 20px, rgba(134,239,172,.32) 0 5px, transparent 5.6px), linear-gradient(135deg,#0c2d1a 0%,#15803d 58%,#4d7c0f 100%)',
      tile('#14532d', '46px 42px', '46px 42px', '46px 42px')), title('lucky_charm', 'Lucky Charm'), avatar('clover', 'Clover', '#4ade80,#166534',
      `<path d="M32 32c-4-5-15-3-14-11 1-6 11-7 14 0 3-7 13-6 14 0 1 8-10 6-14 11z" ${W}/><path d="M32 32c4 5 15 3 14 11-1 6-11 7-14 0-3 7-13 6-14 0-1-8 10-6 14-11z" fill="#fff" fill-opacity=".8"/><path d="M32 32c3 8 4 14 9 21" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>`)],
  },
  art: {
    goals: [250, 2], tiers: ['First brushstroke', 'Open studio', 'Vernissage'],
    rewards: [banner('paint_splash', 'Paint Splash',
      'radial-gradient(circle at 12% 30%, rgba(251,191,36,.75) 0 16px, transparent 17px), radial-gradient(circle at 30% 82%, rgba(56,189,248,.7) 0 24px, transparent 25px), radial-gradient(circle at 58% 18%, rgba(244,114,182,.75) 0 20px, transparent 21px), radial-gradient(circle at 80% 74%, rgba(52,211,153,.7) 0 28px, transparent 29px), linear-gradient(135deg,#231035 0%,#5b2170 55%,#1e3a6e 100%)'),
    title('muse', 'Muse'), frame('easel_gold', 'Baroque Frame')],
  },
  earth: {
    goals: [250, 2], tiers: ['Small planet', 'Green thumb', 'Guardian of the forest'],
    rewards: [banner('blue_marble', 'Blue Marble',
      'radial-gradient(circle at 82% 130%, #34d399 0 26%, #0ea5e9 27% 46%, rgba(125,211,252,.35) 47% 50%, transparent 51%), radial-gradient(circle at 20% 30%, rgba(255,255,255,.7) 0 1.4px, transparent 2px), radial-gradient(circle at 44% 62%, rgba(255,255,255,.6) 0 1.2px, transparent 1.8px), linear-gradient(135deg,#04121f 0%,#0b3b52 100%)'),
    title('forest_guardian', 'Forest Guardian'), avatar('globe', 'Globe', '#22d3ee,#1d4ed8',
      `<circle cx="32" cy="32" r="19" ${W}/><path d="M22 18c5 2 9 1 11 5s-5 5-6 9-6 3-9 0-4-8 4-14zM38 34c4-2 10-1 11 1-1 7-5 11-10 13-3-3-1-6-3-9s-1-4 2-5z" fill="#059669"/>`)],
  },
  museum: {
    goals: [350, 3], tiers: ['Free admission', 'Night at the museum', 'Keeper of the collection'],
    rewards: [banner('marble_hall', 'Marble Hall',
      'repeating-linear-gradient(90deg, rgba(255,248,230,.2) 0 10px, rgba(0,0,0,.12) 10px 14px, transparent 14px 46px), linear-gradient(180deg,#8a7558 0%,#4b3d2c 62%,#2a221a 62.5%,#5c4c38 100%)'),
    title('collection_keeper', 'Collection Keeper'), frame('museum_marble', 'Marble Frame')],
  },
  ocean: {
    goals: [200, 1], tiers: ['Toes in the water', 'Coral explorer', 'Captain of the deep'],
    rewards: [banner('coral_reef', 'Coral Reef',
      'radial-gradient(circle at 10% 116%, #fb7185 0 22%, transparent 23%), radial-gradient(circle at 26% 120%, #f97316 0 18%, transparent 19%), radial-gradient(circle at 92% 118%, #e879f9 0 20%, transparent 21%), radial-gradient(circle at 60% 30%, rgba(186,230,253,.4) 0 4px, transparent 5px), radial-gradient(circle at 66% 55%, rgba(186,230,253,.35) 0 6px, transparent 7px), linear-gradient(180deg,#0e7490 0%,#083344 100%)'),
    title('deep_diver', 'Deep Diver'), avatar('whale', 'Whale', '#22d3ee,#1e40af',
      `<path d="M10 34c0-9 8-14 18-14 11 0 17 7 19 14 3 0 5-3 5-8 3 1 5 4 4 9-1 9-9 15-22 15S10 45 10 34z" ${W}/><circle cx="20" cy="33" r="2.4" fill="#1e3a8a"/><path d="M13 41c6 3 14 3 19-1" stroke="#7dd3fc" stroke-width="2.4" stroke-linecap="round"/><path d="M27 16c0-4-3-5-5-5M27 16c0-4 3-5 5-5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`)],
  },
  play: {
    goals: [250, 2], tiers: ['Come out and play', 'Toy box', 'Never too old'],
    rewards: [banner('confetti_pop', 'Confetti Pop',
      'radial-gradient(ellipse 6px 3px at 14px 12px, rgba(253,224,71,.8) 0 92%, transparent), radial-gradient(ellipse 3px 6px at 46px 34px, rgba(165,243,252,.75) 0 92%, transparent), radial-gradient(circle 3.4px at 68px 10px, rgba(249,168,212,.85) 0 92%, transparent), radial-gradient(ellipse 5px 3px at 24px 44px, rgba(134,239,172,.7) 0 92%, transparent), linear-gradient(135deg,#6d28d9 0%,#be185d 52%,#c2410c 100%)',
      tile('#be185d', '84px 54px', '84px 54px', '84px 54px', '84px 54px')),
    title('forever_young', 'Forever Young'), avatar('balloon', 'Balloon', '#fb923c,#db2777',
      `<path d="M32 9c9 0 15 7 15 16 0 8-7 16-15 16s-15-8-15-16c0-9 6-16 15-16z" ${W}/><path d="M29 41h6l1.5 4h-9z" fill="#fde047"/><path d="M32 45c-4 4 4 6 0 11" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M24 24c0-4 2-7 6-8" stroke="#f9a8d4" stroke-width="3" stroke-linecap="round"/>`)],
  },
  star: {
    goals: [250, 2], tiers: ['Paper wish', 'River of stars', 'Wish come true'],
    rewards: [banner('bamboo_wishes', 'Bamboo Wishes',
      'linear-gradient(90deg, transparent 12px, rgba(74,222,128,.42) 12px 17px, transparent 17px), linear-gradient(180deg, transparent 30px, rgba(6,78,59,.7) 30px 32px, transparent 32px), radial-gradient(circle at 48px 14px, rgba(254,240,138,.8) 0 1.6px, transparent 2.2px), linear-gradient(135deg,#0d1233 0%,#312e81 55%,#065f46 100%)',
      tile('#1e1b4b', '66px 64px', '66px 64px', '66px 64px')), title('wish_maker', 'Wish Maker'), frame('milky_ring', 'Milky Way')],
  },
  strategy: {
    goals: [300, 2], tiers: ['Opening move', 'Middlegame', 'Checkmate'],
    rewards: [banner('checkmate', 'Checkmate Board',
      'conic-gradient(rgba(241,245,249,.2) 90deg, transparent 90deg 180deg, rgba(241,245,249,.2) 180deg 270deg, transparent 270deg), linear-gradient(135deg,#0f1115 0%,#334155 55%,#78590f 100%)',
      tile('#1e293b', '44px 44px')), title('strategist', 'Strategist'), avatar('knight', 'Chess Knight', '#94a3b8,#1e293b',
      `<path d="M20 50h26c0-12-1-20-5-26-3-5-8-8-14-9l1 5c-6 3-10 8-12 14l5 5 8-4c0 5-6 8-9 15z" ${W}/><circle cx="29" cy="26" r="2" fill="#1e293b"/><rect x="17" y="50" width="31" height="5" rx="2.5" fill="#fbbf24"/>`)],
  },
  cat: {
    goals: [250, 2], tiers: ['Here, kitty', 'Nine lives', 'Cat royalty'],
    rewards: [banner('paw_prints', 'Paw Prints',
      'radial-gradient(ellipse 8px 7px at 24px 30px, rgba(255,237,213,.42) 0 90%, transparent), radial-gradient(circle at 13px 21px, rgba(255,237,213,.42) 0 3.4px, transparent 4px), radial-gradient(circle at 21px 15px, rgba(255,237,213,.42) 0 3.4px, transparent 4px), radial-gradient(circle at 30px 16px, rgba(255,237,213,.42) 0 3.4px, transparent 4px), radial-gradient(circle at 36px 23px, rgba(255,237,213,.42) 0 3.4px, transparent 4px), linear-gradient(135deg,#4a2212 0%,#b45309 52%,#9d3f63 100%)',
      tile('#7c2d12', '62px 50px', '62px 50px', '62px 50px', '62px 50px', '62px 50px')), title('cat_whisperer', 'Cat Whisperer'), avatar('sleepy_cat', 'Sleepy Cat', '#fdba74,#be185d',
      `<path d="M15 48V21l10 7h14l10-7v27c0 4-7 7-17 7s-17-3-17-7z" ${W}/><path d="M21 38c2 2.4 5 2.4 7 0M36 38c2 2.4 5 2.4 7 0" stroke="#7c2d12" stroke-width="2.4" stroke-linecap="round"/><path d="M30 44h4l-2 2.4z" fill="#be185d"/><path d="M44 16h6l-6 7h6" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`)],
  },
  perseids: {
    goals: [250, 2], tiers: ['First meteor', 'Meteor rain', 'Catcher of stars'],
    rewards: [banner('meteor_shower', 'Meteor Shower',
      'linear-gradient(118deg, transparent 47%, rgba(224,242,254,.85) 49.5%, transparent 50.5%), linear-gradient(118deg, transparent 48%, rgba(254,240,138,.7) 49.7%, transparent 50.4%), radial-gradient(circle at 30px 18px, rgba(255,255,255,.7) 0 1.2px, transparent 1.8px), linear-gradient(135deg,#060a1c 0%,#1e2a6b 58%,#5b3f86 100%)',
      { bgColor: '#111a44', bgSize: '190px 70px, 130px 92px, 58px 46px, 100% 100%', bgRepeat: 'repeat, repeat, repeat, no-repeat' }),
    title('star_catcher', 'Star Catcher'), frame('comet', 'Comet Tail')],
  },
  photo: {
    goals: [250, 2], tiers: ['Say cheese', 'Golden shutter', 'Perfect exposure'],
    rewards: [banner('film_strip', 'Film Strip',
      'linear-gradient(90deg, transparent 5px, rgba(250,250,250,.75) 5px 15px, transparent 15px), linear-gradient(90deg, transparent 5px, rgba(250,250,250,.75) 5px 15px, transparent 15px), linear-gradient(135deg,#18181b 0%,#52525b 55%,#881337 100%)',
      { bgColor: '#27272a', bgSize: '20px 7px, 20px 7px, 100% 100%', bgRepeat: 'repeat-x, repeat-x, no-repeat', bgPos: '0 5px, 0 calc(100% - 5px), 0 0' }),
    title('shutterbug', 'Shutterbug'), avatar('camera', 'Photo Camera', '#71717a,#be123c',
      `<path d="M12 24a5 5 0 0 1 5-5h6l3-5h12l3 5h6a5 5 0 0 1 5 5v20a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5z" ${W}/><circle cx="32" cy="33" r="9.5" fill="#3f3f46"/><circle cx="32" cy="33" r="5.5" fill="#38bdf8"/><circle cx="46" cy="25" r="2" fill="#f43f5e"/>`)],
  },
  reading: {
    goals: [300, 2], tiers: ['Chapter one', 'Page turner', 'The last chapter'],
    rewards: [banner('old_library', 'Old Library',
      'linear-gradient(180deg, rgba(20,10,5,.38) 44px, #2a1710 44px 50px), repeating-linear-gradient(90deg, #7f1d1d 0 9px, #2a1710 9px 10px, #14532d 10px 22px, #2a1710 22px 23px, #92400e 23px 31px, #2a1710 31px 32px, #1e3a8a 32px 45px, #2a1710 45px 46px, #a16207 46px 55px, #2a1710 55px 57px)',
      { bgColor: '#3b2418', bgSize: '57px 50px, 57px 50px', bgRepeat: 'repeat, repeat' }),
    title('bookworm', 'Bookworm'), avatar('book', 'Open Book', '#c08457,#7c2d12',
      `<path d="M32 19c-5-4-12-5-20-4v30c8-1 15 0 20 4 5-4 12-5 20-4V15c-8-1-15 0-20 4z" ${W}/><path d="M32 19v30M18 23c4 0 7 .6 9 1.8M18 30c4 0 7 .6 9 1.8M46 23c-4 0-7 .6-9 1.8M46 30c-4 0-7 .6-9 1.8" stroke="#b45309" stroke-width="2.2" stroke-linecap="round"/>`)],
  },
  autumn: {
    goals: [350, 3], tiers: ['First yellow leaf', 'Leaf fall', 'Golden autumn'],
    rewards: [banner('maple_alley', 'Maple Alley',
      'radial-gradient(ellipse 9px 4px at 20px 14px, rgba(253,186,116,.6) 0 92%, transparent), radial-gradient(ellipse 4px 8px at 52px 38px, rgba(250,204,21,.5) 0 92%, transparent), radial-gradient(ellipse 7px 4px at 74px 12px, rgba(248,113,113,.55) 0 92%, transparent), linear-gradient(135deg,#3b140c 0%,#c2410c 55%,#a16207 100%)',
      tile('#7c2d12', '92px 54px', '92px 54px', '92px 54px')), title('leaf_collector', 'Leaf Collector'), frame('maple_wreath', 'Maple Wreath')],
  },
  coffee: {
    goals: [250, 2], tiers: ['First sip', 'Double espresso', 'Head barista'],
    rewards: [banner('latte_art', 'Latte Art',
      'repeating-radial-gradient(ellipse at 74% 50%, rgba(255,241,214,.3) 0 5px, rgba(146,84,40,.2) 5px 13px, transparent 13px 18px), linear-gradient(135deg,#2a170d 0%,#7a4a2a 58%,#a9744a 100%)'),
    title('barista', 'Barista'), avatar('donut', 'Donut', '#f9a8d4,#92400e',
      `<circle cx="32" cy="32" r="19" ${W}/><circle cx="32" cy="32" r="16" fill="#f472b6"/><circle cx="32" cy="32" r="6" fill="#92400e"/><path d="M22 26l3 2M38 20l-1 3.4M44 33l-3.4.4M36 43l1.6 3M22 38l3-1.4M29 20l1 3" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`)],
  },
  space: {
    goals: [350, 3], tiers: ['Liftoff', 'In orbit', 'One giant leap'],
    rewards: [banner('orbital_route', 'Orbital Route',
      'radial-gradient(circle at 80% 50%, #fbbf24 0 9px, transparent 10px), radial-gradient(circle at 80% 50%, transparent 0 25px, rgba(165,180,252,.6) 25.5px 26.5px, transparent 27px 45px, rgba(165,180,252,.45) 45.5px 46.5px, transparent 47px 70px, rgba(165,180,252,.3) 70.5px 71.5px, transparent 72px), radial-gradient(circle at 24% 34%, rgba(255,255,255,.8) 0 1.3px, transparent 2px), radial-gradient(circle at 42% 72%, rgba(255,255,255,.6) 0 1.2px, transparent 1.8px), linear-gradient(135deg,#07081a 0%,#3b1d82 58%,#155e75 100%)'),
    title('astronaut', 'Astronaut'), avatar('planet', 'Ringed Planet', '#8b5cf6,#0e7490',
      `<circle cx="32" cy="32" r="13" ${W}/><path d="M21 27c7 3 15 3 22 0M20 35c8 3 16 3 24 0" stroke="#c4b5fd" stroke-width="2.6"/><path d="M20 26C10 31 7 37 10 40c5 5 40-8 45-16 2-4-4-5-13-2" stroke="#fde68a" stroke-width="3.4" stroke-linecap="round"/>`)],
  },
  kindness: {
    goals: [300, 2], tiers: ['Warm words', 'Open heart', 'Everyday hero'],
    rewards: [banner('warm_embrace', 'Warm Embrace',
      'radial-gradient(circle at 26% 120%, rgba(253,186,116,.75) 0 34%, transparent 62%), radial-gradient(circle at 78% -20%, rgba(251,113,133,.75) 0 32%, transparent 64%), linear-gradient(135deg,#4c1230 0%,#9f2f4a 100%)'),
    title('kind_soul', 'Kind Soul'), frame('golden_heart', 'Golden Heart')],
  },
  advent: {
    goals: [300, 3], tiers: ['First candle', 'Gingerbread house', 'All the lights'],
    rewards: [banner('gingerbread', 'Gingerbread',
      'radial-gradient(circle at 10px 0, transparent 0 9px, rgba(255,255,255,.85) 9.5px 12px, transparent 12.5px), radial-gradient(circle at 18px 26px, rgba(239,68,68,.85) 0 3.4px, transparent 4px), radial-gradient(circle at 46px 38px, rgba(34,197,94,.8) 0 3.4px, transparent 4px), linear-gradient(135deg,#5a2c10 0%,#a3561f 55%,#7a3a12 100%)',
      { bgColor: '#7a3a12', bgSize: '20px 16px, 64px 52px, 64px 52px, 100% 100%', bgRepeat: 'repeat-x, repeat, repeat, no-repeat' }),
    title('candle_lighter', 'Candle Lighter'), avatar('gift', 'Gift', '#ef4444,#166534',
      `<rect x="15" y="30" width="34" height="22" rx="3" ${W}/><rect x="12" y="22" width="40" height="9" rx="3" fill="#fff"/><path d="M32 22v30" stroke="#f59e0b" stroke-width="5"/><path d="M32 21c-10 1-13-9-6-10 4 0 6 5 6 10zm0 0c10 1 13-9 6-10-4 0-6 5-6 10z" stroke="#f59e0b" stroke-width="3.2" stroke-linejoin="round"/>`)],
  },
};

export const EVENT_IDS = HOLIDAYS.map((h) => h.id);

/** Achievement id for a tier: 1 = joined, 2 = snaps, 3 = finished puzzles. */
export const eventAchId = (id, tier) => 'holiday_' + id + (tier > 1 ? '_' + tier : '');

export const eventTierDesc = {
  1: (name) => `Snap pieces during "${name}"`,
  2: (name, n) => `Make ${n} snaps during "${name}"`,
  3: (name, n) => (n === 1 ? `Complete a 300+ piece puzzle during "${name}"` : `Complete ${n} puzzles (300+ pieces each) during "${name}"`),
};

/** Season key like "winter:2026". New Year's days in January belong to the winter that began in December. */
export function eventSeason(id, ts) {
  const d = new Date(ts);
  return `${id}:${d.getFullYear() - (id === 'winter' && d.getMonth() === 0 ? 1 : 0)}`;
}

/** Cosmetic items of one kind, ready to be appended to the profile catalogues. */
export function eventCosmetics(kind) {
  const out = [];
  for (const [id, ev] of Object.entries(EVENT_TIERS)) {
    ev.rewards.forEach((r, i) => {
      if (r?.kind !== kind) return;
      const { kind: _kind, ...item } = r;
      out.push({ ...item, unlock: { type: 'ach', value: eventAchId(id, i + 1) } });
    });
  }
  return out;
}
