// Чистая логика профилей, достижений, уровней, косметики, визиток и друзей
// Без зависимостей от DOM / Electron / Node - используется и в main, и в renderer, и в тестах.

import { sanitizeFolders } from './library-logic.js';
import { activeHoliday, holidaysForDate } from './holidays.js';
import { EVENT_IDS, eventAchId, eventSeason } from './event-tiers.js';
import { advanceQuests, sanitizeQuests } from './quests.js';
import { MORE_AD_TAG_GROUPS, MORE_AD_COMBOS, AD_STATS, countAfterDark, themeMatches } from './after-dark.js';
import { achHidden, afterDarkOpen } from './content-policy.js';
import { sanitizePlay, playHas } from './play-style.js';
import { sanitizeBig, growBig } from './big-picture.js';
import { EXTRAS, extraOf } from './extras.js';
import { sanitizeRollData } from './board-roll.js';
import {
  MAX_LEVEL, levelFromXp, xpToNextLevel, withMoreAchievements, joinedEvents, MUSEUM_SOURCES,
  MORE_AVATARS, MORE_FRAMES, MORE_BANNERS, MORE_TITLES,
} from './progression.js';

export { MAX_LEVEL, xpToNextLevel, levelFromXp } from './progression.js';

export const CARD_MAX_AVATAR_BYTES = 24 * 1024;
export const MAX_SHOWCASE = 3;

export const RARITIES = {
  common:    { id: 'common',    name: 'Common',     xp: 100,  color: '#9aa4b2' },
  uncommon:  { id: 'uncommon',  name: 'Uncommon',   xp: 250,  color: '#52c480' },
  rare:      { id: 'rare',      name: 'Rare',       xp: 600,  color: '#4da6ff' },
  epic:      { id: 'epic',      name: 'Epic',       xp: 1500, color: '#b47cff' },
  legendary: { id: 'legendary', name: 'Legendary',  xp: 4000, color: '#f5b841' },
  mythic:    { id: 'mythic',    name: 'Mythic',     xp: 10000, color: '#ff5d8f' },
};

/** Computes the cumulative XP difficulty multiplier for active puzzle modifiers/debuffs. */
export function difficultyMultiplier(ev = {}) {
  let bonus = 0;
  if (ev.rotation) bonus += 0.25;
  if (ev.flip) bonus += 0.20;
  if (ev.fairPlay) bonus += 0.55;
  if (ev.fairPlay && ev.lockRules) bonus += 0.25;
  if (ev.boxMode) bonus += 0.15;
  if (ev.zen) bonus += 0.15;
  const chaos = Number(ev.chaos) || 0;
  if (chaos >= 5.5) bonus += 0.30;
  else if (chaos >= 4) bonus += 0.20;
  else if (chaos >= 3) bonus += 0.10;
  if (ev.style === 'square') bonus += 0.15;
  if (ev.doubleSided) bonus += 0.15;
  if (ev.isVideo) bonus += 0.20;
  if (Number.isFinite(ev.snap) && ev.snap <= 0.145) bonus += 0.15;
  if (ev.noLock) bonus += 0.10;
  if (ev.sticky) bonus += 0.15;
  if (ev.rot) bonus += 0.15;
  if (ev.noMultiSelect) bonus += 0.10;
  if (ev.keyboardOnly) bonus += 0.30;
  if (ev.mystery || ev.fromPool) bonus += 0.10;
  return Math.round((1 + bonus) * 100) / 100;
}

export const ACH_CATEGORIES = [
  { id: 'all',        name: 'All' },
  { id: 'general',    name: 'Progress' },
  { id: 'size',       name: 'Scale' },
  { id: 'mastery',    name: 'Mastery' },
  { id: 'speed',      name: 'Pace' },
  { id: 'social',     name: 'Social' },
  { id: 'seasonal',   name: 'Events' },
  { id: 'devices',    name: 'Devices' },
  { id: 'art',        name: 'Art & Scenery' },
  { id: 'after_dark', name: 'After Dark' },
  { id: 'secret',     name: 'Secret' },
];

// ---------- Встроенные SVG-аватары (18 эмблем) ----------
const svgWrap = (inner) => `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

export const AVATAR_PRESETS = [
  {
    id: 'puzzle', name: 'Puzzle', bg: 'linear-gradient(135deg,#e09f3e,#9e5b1c)',
    svg: svgWrap('<path d="M18 22h9a5 5 0 1 1 10 0h9v9a5 5 0 1 1 0 10v9H37a5 5 0 1 0-10 0h-9v-9a5 5 0 1 1 0-10z" fill="#fff" fill-opacity=".92"/>'),
  },
  {
    id: 'crown', name: 'Crown', bg: 'linear-gradient(135deg,#f6c453,#b57416)',
    svg: svgWrap('<path d="M12 44l4-20 10 9 6-14 6 14 10-9 4 20z" fill="#fff" fill-opacity=".95"/><rect x="14" y="47" width="36" height="5" rx="2.5" fill="#fff" fill-opacity=".85"/>'),
  },
  {
    id: 'cat', name: 'Cat', bg: 'linear-gradient(135deg,#f08a5d,#b83b5e)',
    svg: svgWrap('<path d="M16 46V20l10 8h12l10-8v26c0 6-6 9-16 9s-16-3-16-9z" fill="#fff" fill-opacity=".92"/><circle cx="26" cy="36" r="2.8" fill="#5a1e2e"/><circle cx="38" cy="36" r="2.8" fill="#5a1e2e"/><path d="M29 42l3 2.5 3-2.5" stroke="#5a1e2e" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
  },
  {
    id: 'owl', name: 'Owl', bg: 'linear-gradient(135deg,#6c63ff,#3b338a)',
    svg: svgWrap('<path d="M18 20c0-4 6-6 14-6s14 2 14 6v18c0 9-6 14-14 14s-14-5-14-14z" fill="#fff" fill-opacity=".9"/><circle cx="25" cy="30" r="6" fill="#3b338a"/><circle cx="39" cy="30" r="6" fill="#3b338a"/><circle cx="25" cy="30" r="2.6" fill="#ffd972"/><circle cx="39" cy="30" r="2.6" fill="#ffd972"/><path d="M29 37l3 4 3-4z" fill="#f3a953"/>'),
  },
  {
    id: 'fox', name: 'Fox', bg: 'linear-gradient(135deg,#ff7a3d,#b83a14)',
    svg: svgWrap('<path d="M14 16l12 10h12l12-10 2 22-20 14L12 38z" fill="#fff" fill-opacity=".93"/><path d="M24 38l8 12 8-12z" fill="#ffd2b8"/><circle cx="24" cy="34" r="2.4" fill="#5c1f0a"/><circle cx="40" cy="34" r="2.4" fill="#5c1f0a"/><circle cx="32" cy="43" r="2.6" fill="#5c1f0a"/>'),
  },
  {
    id: 'wolf', name: 'Wolf', bg: 'linear-gradient(135deg,#64748b,#1e293b)',
    svg: svgWrap('<path d="M16 14l10 11h12l10-11 2 22-18 16-18-16z" fill="#fff" fill-opacity=".92"/><path d="M22 33l6 3-6 2zm20 0l-6 3 6 2z" fill="#1e293b"/><path d="M28 43h8l-4 5z" fill="#1e293b"/>'),
  },
  {
    id: 'star', name: 'Star', bg: 'linear-gradient(135deg,#4f8cff,#243b94)',
    svg: svgWrap('<path d="M32 10l6.4 13.4L53 25.5 42.3 35.8 45 50.4 32 43.3 19 50.4l2.7-14.6L11 25.5l14.6-2.1z" fill="#fff" fill-opacity=".95"/>'),
  },
  {
    id: 'moon', name: 'Moon', bg: 'linear-gradient(135deg,#312e81,#0f172a)',
    svg: svgWrap('<path d="M38 14a18 18 0 1 0 12 31.4A15 15 0 0 1 38 14z" fill="#fde68a"/><circle cx="45" cy="20" r="2" fill="#fff"/><circle cx="49" cy="29" r="1.4" fill="#fff"/>'),
  },
  {
    id: 'sun', name: 'Sun', bg: 'linear-gradient(135deg,#fbbf24,#d97706)',
    svg: svgWrap('<circle cx="32" cy="32" r="12" fill="#fff" fill-opacity=".95"/><g stroke="#fff" stroke-width="3.2" stroke-linecap="round"><path d="M32 10v5M32 49v5M10 32h5M49 32h5M16.4 16.4l3.6 3.6M44 44l3.6 3.6M47.6 16.4L44 20M20 44l-3.6 3.6"/></g>'),
  },
  {
    id: 'compass', name: 'Compass', bg: 'linear-gradient(135deg,#14b8a6,#0f766e)',
    svg: svgWrap('<circle cx="32" cy="32" r="20" stroke="#fff" stroke-width="3.2" fill="#fff" fill-opacity=".12"/><path d="M41 23l-6 12-12 6 6-12z" fill="#fff"/><circle cx="32" cy="32" r="2.5" fill="#0f766e"/>'),
  },
  {
    id: 'crystal', name: 'Crystal', bg: 'linear-gradient(135deg,#a855f7,#4c1d95)',
    svg: svgWrap('<path d="M32 10l16 14-16 30-16-30z" fill="#fff" fill-opacity=".92"/><path d="M32 10l6 14-6 30-6-30z" fill="#e9d5ff" fill-opacity=".6"/>'),
  },
  {
    id: 'leaf', name: 'Leaf', bg: 'linear-gradient(135deg,#34d399,#047857)',
    svg: svgWrap('<path d="M16 46C16 24 32 14 48 14c0 18-10 32-32 32z" fill="#fff" fill-opacity=".92"/><path d="M15 48c8-8 16-16 26-24" stroke="#047857" stroke-width="3" stroke-linecap="round"/>'),
  },
  {
    id: 'flame', name: 'Flame', bg: 'linear-gradient(135deg,#f97316,#b91c1c)',
    svg: svgWrap('<path d="M34 11c3 8-4 12-4 18 0 3 2 5 5 5 5 0 7-6 6-11 6 5 9 11 9 18 0 9-8 15-18 15S14 50 14 40c0-11 9-18 20-29z" fill="#fff" fill-opacity=".94"/>'),
  },
  {
    id: 'anchor', name: 'Anchor', bg: 'linear-gradient(135deg,#38bdf8,#1d4ed8)',
    svg: svgWrap('<circle cx="32" cy="17" r="4.5" stroke="#fff" stroke-width="3.2"/><path d="M32 22v28M22 28h20M16 38c0 8 7 13 16 13s16-5 16-13" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>'),
  },
  {
    id: 'coffee', name: 'Coffee', bg: 'linear-gradient(135deg,#a16207,#451a03)',
    svg: svgWrap('<path d="M16 26h26v14a10 10 0 0 1-10 10H26a10 10 0 0 1-10-10z" fill="#fff" fill-opacity=".94"/><path d="M42 29h4a5 5 0 0 1 0 10h-4" stroke="#fff" stroke-width="3.4"/><path d="M23 19c0-3 3-3 3-6M32 19c0-3 3-3 3-6" stroke="#fde68a" stroke-width="2.6" stroke-linecap="round"/>'),
  },
  {
    id: 'rocket', name: 'Rocket', bg: 'linear-gradient(135deg,#ec4899,#6d28d9)',
    svg: svgWrap('<path d="M45 19c-9 0-17 5-21 13l8 8c8-4 13-12 13-21z" fill="#fff" fill-opacity=".95"/><path d="M24 32l-8 2 6 6zm8 8l-2 8 6-6z" fill="#fbcfe8"/><circle cx="35" cy="29" r="3" fill="#6d28d9"/>'),
  },
  {
    id: 'dragon', name: 'Dragon', bg: 'linear-gradient(135deg,#10b981,#1e3a8a)',
    svg: svgWrap('<path d="M16 44c0-14 8-26 22-28l-4 8 12-4-6 10 8 2-10 8c-4 8-14 10-22 4z" fill="#fff" fill-opacity=".92"/><circle cx="34" cy="28" r="2.4" fill="#1e3a8a"/>'),
  },
  {
    id: 'palette', name: 'Palette', bg: 'linear-gradient(135deg,#f43f5e,#f59e0b)',
    svg: svgWrap('<path d="M32 14a18 18 0 1 0 0 36c3 0 4.5-1.8 4.5-4 0-1.8-1.4-2.8-1.4-4.6 0-2 1.6-3.4 3.6-3.4H43a7 7 0 0 0 7-7c0-9.4-8-17-18-17z" fill="#fff" fill-opacity=".94"/><circle cx="22" cy="28" r="2.6" fill="#f43f5e"/><circle cx="28" cy="21" r="2.6" fill="#f59e0b"/><circle cx="38" cy="22" r="2.6" fill="#10b981"/><circle cx="42" cy="29" r="2.6" fill="#3b82f6"/>'),
  },
  {
    id: 'snowflake', name: 'Snowflake', bg: 'linear-gradient(135deg,#38bdf8,#1e3a8a)',
    svg: svgWrap('<g stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M32 10v44M13 21l38 22M51 21L13 43"/><path d="M27 15l5 5 5-5M27 49l5-5 5 5M16 28l6-2-1-6M48 36l-6 2 1 6M48 28l-6-2 1-6M16 36l6 2-1 6"/></g>'),
  },
  {
    id: 'pumpkin', name: 'Pumpkin', bg: 'linear-gradient(135deg,#f97316,#4c1d95)',
    svg: svgWrap('<path d="M32 14c1-4 4-6 6-6" stroke="#84cc16" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="32" cy="36" rx="19" ry="15" fill="#fb923c"/><path d="M22 33l4-4 4 4zm12 0l4-4 4 4zM22 42c3 4 17 4 20 0-3 2-7 1-10 3-3-2-7-1-10-3z" fill="#2e1065"/>'),
  },
  {
    id: 'dice', name: 'Lucky Die', bg: 'linear-gradient(135deg,#8b5cf6,#ec4899)',
    svg: svgWrap('<rect x="14" y="14" width="36" height="36" rx="8" fill="#fff" fill-opacity=".94"/><circle cx="24" cy="24" r="3.2" fill="#6d28d9"/><circle cx="40" cy="24" r="3.2" fill="#6d28d9"/><circle cx="32" cy="32" r="3.2" fill="#ec4899"/><circle cx="24" cy="40" r="3.2" fill="#6d28d9"/><circle cx="40" cy="40" r="3.2" fill="#6d28d9"/>'),
  },
  {
    id: 'heart_gem', name: 'Heart Gem', bg: 'linear-gradient(135deg,#fb7185,#be123c)',
    svg: svgWrap('<path d="M32 50S14 38 14 25a10 10 0 0 1 18-6 10 10 0 0 1 18 6c0 13-18 25-18 25z" fill="#fff" fill-opacity=".94"/><path d="M23 23a4 4 0 0 1 5-3" stroke="#fb7185" stroke-width="2.5" stroke-linecap="round"/>'),
  },
  ...MORE_AVATARS.map((a) => ({ ...a, svg: svgWrap(a.svg) })),
];

export const AVATAR_MAP = Object.assign(Object.create(null), Object.fromEntries(AVATAR_PRESETS.map((a) => [a.id, a]))); // без прототипа: «__proto__» и «constructor» из чужих визиток не пройдут проверку

// ---------- Рамки аватара (12 штук) ----------
export const FRAMES = [
  { id: 'none',      name: 'No frame',       unlock: { type: 'level', value: 1 } },
  { id: 'bronze',    name: 'Bronze',       unlock: { type: 'level', value: 2 } },
  { id: 'silver',    name: 'Silver',      unlock: { type: 'level', value: 5 } },
  { id: 'gold',      name: 'Gold',         unlock: { type: 'level', value: 10 } },
  { id: 'emerald',   name: 'Emerald',      unlock: { type: 'level', value: 15 } },
  { id: 'sapphire',  name: 'Sapphire',      unlock: { type: 'level', value: 20 } },
  { id: 'ruby',      name: 'Ruby',       unlock: { type: 'level', value: 28 } },
  { id: 'amethyst',  name: 'Amethyst',     unlock: { type: 'ach',   value: 'night_owl' } },
  { id: 'aurora',    name: 'Northern Lights', unlock: { type: 'ach',   value: 'size_1000' } },
  { id: 'obsidian',  name: 'Obsidian',    unlock: { type: 'ach',   value: 'fair_play' } },
  { id: 'rainbow',       name: 'Rainbow',         unlock: { type: 'ach',   value: 'ach_25' } },
  { id: 'celestial',     name: 'Celestial',       unlock: { type: 'level', value: 40 } },
  { id: 'frost',         name: 'Frost Crystal',   unlock: { type: 'ach',   value: 'holiday_winter' } },
  { id: 'pumpkin_flame', name: 'Jack-o\'-Lantern', unlock: { type: 'ach',   value: 'holiday_halloween' } },
  { id: 'golden_piece',  name: 'Golden Piece',    unlock: { type: 'ach',   value: 'holiday_puzzle_day' } },
  { id: 'prismatic',      name: 'Prismatic Fate',   unlock: { type: 'ach',   value: 'mystery_5' } },
  { id: 'crimson_crown',  name: 'Crimson Crown',    unlock: { type: 'ach',   value: 'fair_play_5' } },
  { id: 'cinema_gold',    name: 'Silver Screen',    unlock: { type: 'ach',   value: 'video_puzzle_5' } },
  { id: 'chaos_prism',    name: 'Chaos Rift',       unlock: { type: 'ach',   value: 'chaos_absurd' } },
  { id: 'grand_trial',    name: 'Sovereign',        unlock: { type: 'ach',   value: 'hardcore_trinity' } },
  { id: 'crimson_velvet', name: 'Crimson Velvet',   unlock: { type: 'ach',   value: 'ad_nsfw_10' } },
  { id: 'neon_rose',      name: 'Neon Rose',        unlock: { type: 'ach',   value: 'ad_nsfw_tag_master' } },
  { id: 'gothic_lace',    name: 'Gothic Lace',      unlock: { type: 'ach',   value: 'ad_nsfw_tag_15' } },
  { id: 'pure_blank',     name: 'Blank Slate',      unlock: { type: 'ach',   value: 'blank_canvas' } },
  { id: 'millionaire',    name: 'Midas Touch',      unlock: { type: 'ach',   value: 'points_1m' } },
  { id: 'gilded_canvas',  name: 'Gilded Canvas',    unlock: { type: 'ach',   value: 'art_masters_3' } },
  { id: 'solar_flare',    name: 'Solar Flare',      unlock: { type: 'level', value: 60 } },
  { id: 'imperial_halo',  name: 'Imperial Halo',    unlock: { type: 'level', value: 99 } },
  { id: 'astral_crown',   name: 'Astral Crown',     unlock: { type: 'level', value: 250 } },
  { id: 'void_prism',     name: 'Void Prism',       unlock: { type: 'level', value: 500 } },
  { id: 'eternity_999',   name: 'Eternity 999',     unlock: { type: 'level', value: 999 } },
  ...MORE_FRAMES,
];

export const FRAME_MAP = Object.assign(Object.create(null), Object.fromEntries(FRAMES.map((f) => [f.id, f]))); // без прототипа: «__proto__» и «constructor» из чужих визиток не пройдут проверку

// ---------- Баннеры профиля (12 штук) ----------
export const BANNERS = [
  { id: 'warm_wood',   name: 'Warm wood',    css: 'linear-gradient(135deg,#3b2b20 0%,#63442e 55%,#2b1e16 100%)', unlock: { type: 'level', value: 1 } },
  { id: 'sunset',      name: 'Sunset',            css: 'linear-gradient(135deg,#5a2841 0%,#b85443 52%,#e9a84c 100%)', unlock: { type: 'level', value: 1 } },
  { id: 'forest',      name: 'Pine forest',      css: 'linear-gradient(135deg,#15291e 0%,#26543a 55%,#14231b 100%)', unlock: { type: 'level', value: 3 } },
  { id: 'ocean',       name: 'Deep ocean',   css: 'linear-gradient(135deg,#10253b 0%,#1f567d 55%,#163554 100%)', unlock: { type: 'level', value: 6 } },
  { id: 'lavender',    name: 'Lavender dusk', css: 'linear-gradient(135deg,#2a2145 0%,#634b9c 55%,#3b2657 100%)', unlock: { type: 'level', value: 9 } },
  { id: 'amber_gold',  name: 'Amber gold',  css: 'linear-gradient(135deg,#42290a 0%,#a86d1c 50%,#e0a83e 100%)', unlock: { type: 'level', value: 14 } },
  { id: 'sakura',      name: 'Sakura',           css: 'linear-gradient(135deg,#452236 0%,#9e4d75 55%,#e098b6 100%)', unlock: { type: 'ach',   value: 'puzzles_5' } },
  { id: 'midnight',    name: 'Midnight sky',  css: 'linear-gradient(135deg,#0d1226 0%,#1f2a57 55%,#0b0f1f 100%)', unlock: { type: 'ach',   value: 'night_owl' } },
  { id: 'aurora_sky',  name: 'Aurora sky',  css: 'linear-gradient(135deg,#0f2a33 0%,#1b7a6b 45%,#5e43a6 100%)', unlock: { type: 'ach',   value: 'size_500' } },
  { id: 'volcano',     name: 'Volcanic rock',   css: 'linear-gradient(135deg,#26110e 0%,#8c2817 55%,#d9661e 100%)', unlock: { type: 'ach',   value: 'snap_burst_20' } },
  { id: 'royal',       name: 'Royal velvet', css: 'linear-gradient(135deg,#2b1336 0%,#6d245e 52%,#b5802b 100%)', unlock: { type: 'ach', value: 'coop_complete' } },
  { id: 'cosmos',        name: 'Cosmos',            css: 'linear-gradient(135deg,#0a0c1c 0%,#261857 42%,#0e4f6e 100%)', unlock: { type: 'level', value: 30 } },
  { id: 'winter_night',  name: 'Winter Wonderland', css: 'linear-gradient(135deg,#0c1e35 0%,#1d4b7a 52%,#7dd3fc 100%)', unlock: { type: 'ach', value: 'holiday_winter' } },
  { id: 'rose_velvet',   name: 'Rose Velvet',       css: 'linear-gradient(135deg,#3b0d24 0%,#9d174d 52%,#fb7185 100%)', unlock: { type: 'ach', value: 'holiday_valentine' } },
  { id: 'spring_meadow', name: 'Spring Meadow',     css: 'linear-gradient(135deg,#143523 0%,#15803d 52%,#f472b6 100%)', unlock: { type: 'ach', value: 'holiday_spring' } },
  { id: 'golden_summer', name: 'Golden Summer',     css: 'linear-gradient(135deg,#451a03 0%,#d97706 52%,#38bdf8 100%)', unlock: { type: 'ach', value: 'holiday_summer' } },
  { id: 'haunted_moon',   name: 'Haunted Moon',      css: 'linear-gradient(135deg,#170a24 0%,#581c87 48%,#ea580c 100%)', unlock: { type: 'ach', value: 'holiday_halloween' } },
  { id: 'cinema_noir',    name: 'Cinema Noir',       css: 'linear-gradient(135deg,#141418 0%,#3f374c 50%,#d9a84e 100%)', unlock: { type: 'ach', value: 'video_puzzle' } },
  { id: 'chaos_nebula',   name: 'Chaos Nebula',      css: 'linear-gradient(135deg,#190b2e 0%,#7e22ce 45%,#0ea5e9 100%)', unlock: { type: 'ach', value: 'all_cuts' } },
  { id: 'velvet_boudoir',    name: 'Velvet Boudoir',    css: 'linear-gradient(135deg,#2a0817 0%,#7a1336 52%,#d6456b 100%)', unlock: { type: 'ach', value: 'ad_first_nsfw' } },
  { id: 'neon_afterdark',    name: 'Neon Afterdark',    css: 'linear-gradient(135deg,#1a0624 0%,#86198f 48%,#f43f5e 100%)', unlock: { type: 'ach', value: 'ad_nsfw_500_fair' } },
  { id: 'devoted_glow',      name: 'Devoted Glow',      css: 'linear-gradient(135deg,#1c1610 0%,#7c4d1f 48%,#f5b841 100%)', unlock: { type: 'ach', value: 'theme_hours_50' } },
  { id: 'midnight_satin',    name: 'Midnight Satin',    css: 'linear-gradient(135deg,#12051c 0%,#5b1249 48%,#db2777 100%)', unlock: { type: 'ach', value: 'ad_nsfw_locked_rot' } },
  { id: 'grand_encyclopedia', name: 'Velvet Crown',     css: 'linear-gradient(135deg,#240618 0%,#9f1239 48%,#fbbf24 100%)', unlock: { type: 'ach', value: 'ad_nsfw_tag_all' } },
  { id: 'starry_canvas',      name: 'Starry Canvas',    css: 'linear-gradient(135deg,#0c1445 0%,#1d4ed8 50%,#facc15 100%)', unlock: { type: 'ach', value: 'art_tag_15' } },
  { id: 'louvre_gold',        name: 'Gallery Gold',     css: 'linear-gradient(135deg,#291d0c 0%,#92400e 50%,#fbbf24 100%)', unlock: { type: 'ach', value: 'art_masters_all' } },
  // Patterned & textured banners (layered CSS patterns, no external images)
  {
    id: 'blueprint', name: 'Blueprint Grid',
    bgColor: '#0e2442', bgSize: '28px 28px, 28px 28px, 100% 100%', bgRepeat: 'repeat, repeat, no-repeat',
    css: 'linear-gradient(rgba(96,165,250,.22) 1px, transparent 1px), linear-gradient(90deg, rgba(96,165,250,.22) 1px, transparent 1px), linear-gradient(135deg, #0b1c36 0%, #153660 60%, #0d2240 100%)',
    unlock: { type: 'level', value: 5 },
  },
  {
    id: 'chess_velvet', name: 'Royal Checkers',
    bgColor: '#1a1423', bgSize: '32px 32px, 32px 32px, 100% 100%', bgRepeat: 'repeat, repeat, no-repeat',
    css: 'conic-gradient(rgba(245,184,65,.13) 90deg, transparent 90deg 180deg, rgba(245,184,65,.13) 180deg 270deg, transparent 270deg), radial-gradient(circle at 80% 20%, rgba(180,124,255,.22), transparent 60%), linear-gradient(135deg, #1b1326 0%, #2e1d3f 55%, #16101f 100%)',
    unlock: { type: 'level', value: 12 },
  },
  {
    id: 'art_deco', name: 'Art Deco Gold',
    bgColor: '#0f172a', bgSize: '26px 26px, 26px 26px, 100% 100%', bgRepeat: 'repeat, repeat, no-repeat',
    css: 'repeating-linear-gradient(45deg, rgba(251,191,36,.16) 0 2px, transparent 2px 13px), repeating-linear-gradient(-45deg, rgba(251,191,36,.16) 0 2px, transparent 2px 13px), linear-gradient(135deg, #0b132b 0%, #1c2541 55%, #0f172a 100%)',
    unlock: { type: 'level', value: 22 },
  },
  {
    id: 'polka_constellation', name: 'Starlight Dots',
    bgColor: '#0b1026', bgSize: '36px 36px, 52px 52px, 100% 100%', bgRepeat: 'repeat, repeat, no-repeat',
    css: 'radial-gradient(circle at 12px 12px, rgba(255,255,255,.45) 1.4px, transparent 1.8px), radial-gradient(circle at 34px 28px, rgba(147,197,253,.38) 1.8px, transparent 2.3px), linear-gradient(135deg, #090d22 0%, #1e1b4b 52%, #0c4a6e 100%)',
    unlock: { type: 'level', value: 35 },
  },
  {
    id: 'honeycomb', name: 'Golden Honeycomb',
    bgColor: '#221506', bgSize: '28px 48px, 28px 48px, 28px 48px, 100% 100%', bgRepeat: 'repeat, repeat, repeat, no-repeat',
    css: 'linear-gradient(30deg, rgba(245,158,11,.18) 12%, transparent 12.5%, transparent 87%, rgba(245,158,11,.18) 87.5%, rgba(245,158,11,.18)), linear-gradient(150deg, rgba(245,158,11,.18) 12%, transparent 12.5%, transparent 87%, rgba(245,158,11,.18) 87.5%, rgba(245,158,11,.18)), linear-gradient(60deg, rgba(251,191,36,.12) 25%, transparent 25.5%, transparent 75%, rgba(251,191,36,.12) 75%, rgba(251,191,36,.12)), linear-gradient(135deg, #1f1305 0%, #5c340b 55%, #271504 100%)',
    unlock: { type: 'level', value: 50 },
  },
  {
    id: 'sakura_lattice', name: 'Kumiko Lattice',
    bgColor: '#2c0f1d', bgSize: '24px 24px, 24px 24px, 100% 100%', bgRepeat: 'repeat, repeat, no-repeat',
    css: 'repeating-linear-gradient(60deg, rgba(251,113,133,.2) 0 1.5px, transparent 1.5px 12px), repeating-linear-gradient(-60deg, rgba(251,113,133,.2) 0 1.5px, transparent 1.5px 12px), linear-gradient(135deg, #2b0d1b 0%, #6d1d42 52%, #3a1026 100%)',
    unlock: { type: 'level', value: 75 },
  },
  {
    id: 'imperial_brocade', name: 'Imperial Brocade',
    bgColor: '#1e1033', bgSize: '30px 30px, 30px 30px, 100% 100%', bgRepeat: 'repeat, repeat, no-repeat',
    css: 'radial-gradient(circle at 0 0, rgba(251,191,36,.24) 22%, transparent 23%), radial-gradient(circle at 15px 15px, rgba(192,132,252,.22) 22%, transparent 23%), linear-gradient(135deg, #1a0b2e 0%, #4c1d95 50%, #78350f 100%)',
    unlock: { type: 'level', value: 99 },
  },
  {
    id: 'stained_cathedral', name: 'Stained Cathedral',
    bgColor: '#141126', bgSize: '36px 36px, 36px 36px, 100% 100%', bgRepeat: 'repeat, repeat, no-repeat',
    css: 'conic-gradient(from 45deg, rgba(56,189,248,.26) 0 90deg, rgba(244,63,94,.24) 90deg 180deg, rgba(250,204,21,.24) 180deg 270deg, rgba(168,85,247,.26) 270deg 360deg), repeating-linear-gradient(45deg, rgba(10,10,16,.55) 0 2px, transparent 2px 18px), linear-gradient(135deg, #0f172a 0%, #312e81 55%, #1e1b4b 100%)',
    unlock: { type: 'ach', value: 'art_tag_art_stained_glass' },
  },
  {
    id: 'cyber_circuit', name: 'Cyber Grid',
    bgColor: '#09071a', bgSize: '26px 26px, 26px 26px, 100% 100%', bgRepeat: 'repeat, repeat, no-repeat',
    css: 'linear-gradient(rgba(34,211,238,.22) 1px, transparent 1px), linear-gradient(90deg, rgba(236,72,153,.22) 1px, transparent 1px), linear-gradient(135deg, #090617 0%, #2e1065 52%, #0e7490 100%)',
    unlock: { type: 'ach', value: 'art_tag_sc_cyberpunk_city' },
  },
  {
    id: 'velvet_stripes', name: 'Boudoir Stripes',
    bgColor: '#240714', bgSize: '20px 20px, 100% 100%', bgRepeat: 'repeat, no-repeat',
    css: 'repeating-linear-gradient(90deg, rgba(244,63,94,.16) 0 6px, rgba(0,0,0,.18) 6px 10px, transparent 10px 20px), linear-gradient(135deg, #2a0716 0%, #6b0f2c 55%, #1f0511 100%)',
    unlock: { type: 'ach', value: 'ad_nsfw_50' },
  },
  {
    id: 'tartan_cozy', name: 'Cozy Tartan',
    bgColor: '#261410', bgSize: '36px 36px, 36px 36px, 100% 100%', bgRepeat: 'repeat, repeat, no-repeat',
    css: 'repeating-linear-gradient(0deg, rgba(220,38,38,.18) 0 8px, transparent 8px 18px, rgba(245,158,11,.14) 18px 20px, transparent 20px 36px), repeating-linear-gradient(90deg, rgba(22,163,74,.18) 0 8px, transparent 8px 18px, rgba(245,158,11,.14) 18px 20px, transparent 20px 36px), linear-gradient(135deg, #24130f 0%, #3d2219 55%, #1d120e 100%)',
    unlock: { type: 'ach', value: 'theme_hours_100' },
  },
  {
    id: 'prism_tiles', name: 'Prismatic Tiles',
    bgColor: '#111827', bgSize: '34px 34px, 100% 100%', bgRepeat: 'repeat, no-repeat',
    css: 'repeating-conic-gradient(from 0deg at 50% 50%, rgba(56,189,248,.16) 0deg 60deg, rgba(168,85,247,.16) 60deg 120deg, rgba(251,191,36,.16) 120deg 180deg), linear-gradient(135deg, #0f172a 0%, #3b0764 55%, #0c4a6e 100%)',
    unlock: { type: 'level', value: 150 },
  },
  {
    id: 'astral_weave', name: 'Astral Tapestry',
    bgColor: '#070b1a', bgSize: '28px 28px, 28px 28px, 100% 100%', bgRepeat: 'repeat, repeat, no-repeat',
    css: 'repeating-linear-gradient(30deg, rgba(56,189,248,.2) 0 1px, transparent 1px 14px), repeating-linear-gradient(150deg, rgba(167,139,250,.2) 0 1px, transparent 1px 14px), linear-gradient(135deg, #060918 0%, #1e1b4b 48%, #0e7490 100%)',
    unlock: { type: 'level', value: 250 },
  },
  {
    id: 'obsidian_gold', name: 'Obsidian Gold',
    bgColor: '#0c0b0e', bgSize: '32px 32px, 32px 32px, 100% 100%', bgRepeat: 'repeat, repeat, no-repeat',
    css: 'linear-gradient(45deg, rgba(251,191,36,.24) 1px, transparent 1px), linear-gradient(-45deg, rgba(251,191,36,.24) 1px, transparent 1px), linear-gradient(135deg, #09090b 0%, #27272a 48%, #713f12 100%)',
    unlock: { type: 'level', value: 500 },
  },
  {
    id: 'eternity_999', name: 'Eternity 999',
    bgColor: '#120824', bgSize: '32px 32px, 32px 32px, 100% 100%', bgRepeat: 'repeat, repeat, no-repeat',
    css: 'repeating-linear-gradient(60deg, rgba(253,224,71,.24) 0 1.5px, transparent 1.5px 16px), repeating-linear-gradient(-60deg, rgba(56,189,248,.24) 0 1.5px, transparent 1.5px 16px), linear-gradient(135deg, #140729 0%, #6d28d9 32%, #db2777 65%, #f59e0b 100%)',
    unlock: { type: 'level', value: 999 },
  },
  ...MORE_BANNERS,
];

export const BANNER_MAP = Object.assign(Object.create(null), Object.fromEntries(BANNERS.map((b) => [b.id, b]))); // без прототипа: «__proto__» и «constructor» из чужих визиток не пройдут проверку

// ---------- Титулы (20 штук) ----------
export const TITLES = [
  { id: 'newcomer',     name: 'Newcomer',              unlock: { type: 'level', value: 1 } },
  { id: 'enthusiast',   name: 'Puzzle fan',      unlock: { type: 'level', value: 2 } },
  { id: 'collector',    name: 'Assembler',           unlock: { type: 'level', value: 4 } },
  { id: 'edge_master',  name: 'Edge master',        unlock: { type: 'level', value: 7 } },
  { id: 'architect',    name: 'Mosaic architect',   unlock: { type: 'level', value: 12 } },
  { id: 'veteran',      name: 'Table veteran',        unlock: { type: 'level', value: 18 } },
  { id: 'artisan',      name: 'Piece virtuoso',   unlock: { type: 'level', value: 25 } },
  { id: 'grandmaster',  name: 'Grandmaster',          unlock: { type: 'level', value: 35 } },
  { id: 'organizer',    name: 'Organizer',          unlock: { type: 'ach',   value: 'tables_10' } },
  { id: 'fast_hand',    name: 'Quick hand',         unlock: { type: 'ach',   value: 'snap_burst_20' } },
  { id: 'sprinter',     name: 'Sprinter',             unlock: { type: 'ach',   value: 'fast_puzzle' } },
  { id: 'night_owl',    name: 'Night owl',       unlock: { type: 'ach',   value: 'night_owl' } },
  { id: 'early_bird',   name: 'Early bird',            unlock: { type: 'ach',   value: 'early_bird' } },
  { id: 'honest',       name: 'Fair player',        unlock: { type: 'ach',   value: 'fair_play' } },
  { id: 'rotator',      name: 'Rotation master',  unlock: { type: 'ach',   value: 'rot_puzzle' } },
  { id: 'two_faced',    name: 'Double-sided master',   unlock: { type: 'ach',   value: 'flip_puzzle' } },
  { id: 'titan',        name: 'Thousand-piece conqueror', unlock: { type: 'ach',   value: 'size_1000' } },
  { id: 'soul',         name: 'Life of the party',        unlock: { type: 'ach',   value: 'coop_5' } },
  { id: 'director',        name: 'Chronicler',       unlock: { type: 'ach',   value: 'video_export' } },
  { id: 'legend',          name: 'Puzzle legend',    unlock: { type: 'ach',   value: 'ach_35' } },
  { id: 'winter_spirit',   name: 'Winter Spirit',    unlock: { type: 'ach',   value: 'holiday_winter' } },
  { id: 'puzzle_day_hero', name: 'Puzzle Day Hero',  unlock: { type: 'ach',   value: 'holiday_puzzle_day' } },
  { id: 'heart_keeper',    name: 'Heart Keeper',     unlock: { type: 'ach',   value: 'holiday_valentine' } },
  { id: 'night_weaver',    name: 'Night Weaver',     unlock: { type: 'ach',   value: 'holiday_halloween' } },
  { id: 'trickster',       name: 'Trickster',        unlock: { type: 'ach',   value: 'holiday_fools' } },
  { id: 'lucky_13',        name: 'Lucky 13',         unlock: { type: 'ach',   value: 'holiday_friday13' } },
  { id: 'fate_roller',     name: 'Fate Roller',      unlock: { type: 'ach',   value: 'mystery_5' } },
  { id: 'pure_master',            name: 'Purist',           unlock: { type: 'ach',   value: 'fair_play_5' } },
  { id: 'iron_will',              name: 'Iron Will',        unlock: { type: 'ach',   value: 'fair_play_locked' } },
  { id: 'cinema_buff',            name: 'Cinema Buff',      unlock: { type: 'ach',   value: 'video_puzzle_5' } },
  { id: 'surgeon',                name: 'Surgeon',          unlock: { type: 'ach',   value: 'strict_snap' } },
  { id: 'chaos_lord',             name: 'Lord of Chaos',    unlock: { type: 'ach',   value: 'chaos_absurd' } },
  { id: 'sovereign',              name: 'Sovereign',        unlock: { type: 'ach',   value: 'hardcore_trinity' } },
  { id: 'speedrunner',            name: 'Speedrunner',      unlock: { type: 'ach',   value: 'fast_300' } },
  { id: 'velvet_curator',         name: 'Velvet Curator',    unlock: { type: 'ach',   value: 'ad_nsfw_25' } },
  { id: 'unwavering',             name: 'Unwavering',        unlock: { type: 'ach',   value: 'ad_nsfw_500_fair' } },
  { id: 'iron_restraint',         name: 'Iron Restraint',    unlock: { type: 'ach',   value: 'ad_nsfw_locked_rot' } },
  { id: 'quickie_master',         name: 'Speed Demon',       unlock: { type: 'ach',   value: 'ad_nsfw_fast' } },
  { id: 'broad_horizons',         name: 'Open-Minded',       unlock: { type: 'ach',   value: 'ad_nsfw_tag_15' } },
  { id: 'after_dark_connoisseur', name: 'Connoisseur',       unlock: { type: 'ach',   value: 'ad_nsfw_tag_master' } },
  { id: 'encyclopedist',          name: 'Grand Connoisseur', unlock: { type: 'ach',   value: 'ad_nsfw_tag_all' } },
  { id: 'millionaire',            name: 'Millionaire',       unlock: { type: 'ach',   value: 'points_1m' } },
  { id: 'frame_architect',        name: 'Border Architect',  unlock: { type: 'ach',   value: 'frame_first' } },
  { id: 'no_mouse',               name: 'Keyboard Wizard',   unlock: { type: 'ach',   value: 'keyboard_only_fair' } },
  { id: 'blank_master',           name: 'Zen Painter',       unlock: { type: 'ach',   value: 'blank_canvas' } },
  { id: 'art_curator',            name: 'Art Curator',       unlock: { type: 'ach',   value: 'art_puzzles_10' } },
  { id: 'landscape_wanderer',     name: 'World Wanderer',    unlock: { type: 'ach',   value: 'art_tag_30' } },
  { id: 'grand_muse',             name: 'Master of Fine Art', unlock: { type: 'ach',  value: 'art_masters_all' } },
  { id: 'master_artisan',         name: 'Master Artisan',    unlock: { type: 'level', value: 50 } },
  { id: 'virtuoso',               name: 'Virtuoso',          unlock: { type: 'level', value: 75 } },
  { id: 'apex_puzzler',           name: 'Apex Puzzler',      unlock: { type: 'level', value: 99 } },
  { id: 'elder_architect',        name: 'Elder Architect',   unlock: { type: 'level', value: 150 } },
  { id: 'eternal_artisan',        name: 'Eternal Artisan',   unlock: { type: 'level', value: 250 } },
  { id: 'mythic_sovereign',       name: 'Mythic Sovereign',  unlock: { type: 'level', value: 500 } },
  { id: 'astral_weaver',          name: 'Astral Weaver',     unlock: { type: 'level', value: 750 } },
  { id: 'immortal_999',           name: 'Immortal 999',      unlock: { type: 'level', value: 999 } },
  ...MORE_TITLES,
];

export const TITLE_MAP = Object.assign(Object.create(null), Object.fromEntries(TITLES.map((t) => [t.id, t]))); // без прототипа: «__proto__» и «constructor» из чужих визиток не пройдут проверку

// ---------- Achievements ----------
export const MIN_ACH_PIECES = 300; // anti-cheese minimum piece count enforced across all puzzle completion achievements
const statProg = (key, target) => (p) => [Math.min(target, p.stats[key] || 0), target];
const arrProg = (key, target) => (p) => [Math.min(target, Array.isArray(p.stats[key]) ? p.stats[key].length : 0), target];
const hoursProg = (hours) => (p) => [Math.min(hours, Math.floor((p.stats.activeMs || 0) / 3600000)), hours];
const achCountProg = (target) => (p) => [Math.min(target, Object.keys(p.achievements || {}).length), target];
const holidayCount = joinedEvents;
const hasHoliday = (ev, id) => (ev?.type === 'snap' || (ev?.type === 'complete' && (ev.pieces | 0) >= MIN_ACH_PIECES)) && Array.isArray(ev.holidays) && ev.holidays.includes(id);

// Verified Booru tag alias groups for After Dark achievements (checked ONLY against Booru API tags, never manual user tags)
export const AD_TAG_GROUPS = {
  anthro:         ['anthro', 'furry', 'kemono', 'scalie', 'avian', 'anthro_on_anthro'],
  kemonomimi:     ['animal_ears', 'cat_ears', 'fox_ears', 'wolf_ears', 'bunny_ears', 'rabbit_ears', 'dog_ears', 'cat_girl', 'fox_girl', 'wolf_girl', 'kemonomimi', 'tail', 'fox_tail', 'cat_tail', 'wolf_tail'],
  canine_feline:  ['canine', 'feline', 'wolf', 'fox', 'cat', 'dog', 'husky', 'tiger', 'lion', 'panther', 'felid', 'canid', 'paws', 'pawpads'],
  bunny_deer:     ['lagomorph', 'rabbit', 'bunny', 'hare', 'deer', 'equine', 'horse', 'pony', 'bovine', 'cow', 'cow_girl', 'sheep', 'goat'],
  dragon_scalie:  ['dragon', 'scalie', 'reptile', 'kobold', 'lizard', 'shark', 'shark_girl', 'shark_boy', 'aquatic', 'tentacles', 'alien'],
  lingerie:       ['lingerie', 'underwear', 'panties', 'bra', 'stockings', 'thighhighs', 'garter_belt', 'fishnets', 'bodystocking', 'corset', 'lace', 'pantyhose'],
  swimwear:       ['swimsuit', 'swimwear', 'bikini', 'micro_bikini', 'one-piece_swimsuit', 'school_swimsuit', 'sling_swimsuit', 'string_bikini'],
  costume:        ['maid', 'maid_headdress', 'bunny_girl', 'playboy_bunny', 'nurse', 'cosplay', 'school_uniform', 'cheerleader', 'shrine_maiden', 'miko', 'nun', 'office_lady'],
  fantasy:        ['elf', 'dark_elf', 'monster_girl', 'slime_girl', 'lamia', 'mermaid', 'centaur', 'orc', 'goblin', 'oni', 'kitsune', 'vampire', 'fairy', 'witch'],
  succubus_angel: ['succubus', 'incubus', 'demon', 'demon_girl', 'angel', 'fallen_angel', 'wings', 'horns', 'demon_tail', 'halo', 'devil'],
  kink:           ['bondage', 'bdsm', 'shibari', 'rope', 'handcuffs', 'chains', 'blindfold', 'gag', 'collar', 'leash', 'latex', 'leather', 'dominatrix', 'restrained', 'tied_up'],
  yuri:           ['yuri', 'girls_love', 'female/female', 'lesbian', '2girls', 'multiple_girls'],
  yaoi:           ['yaoi', 'boys_love', 'male/male', 'gay', '2boys', 'multiple_boys', 'bara'],
  couple:         ['male/female', 'hetero', 'couple', 'romantic', 'kiss', 'kissing', 'cuddling', '1boy1girl'],
  solo:           ['solo', '1girl', '1boy', 'solo_focus'],
  group:          ['group', 'threesome', 'orgy', 'group_sex', 'gangbang', 'foursome', 'multiple_others'],
  femboy:         ['femboy', 'otokonoko', 'crossdressing', 'trap', 'androgynous', 'girly', 'male_in_lingerie', 'male_wearing_panties'],
  futa:           ['futanari', 'intersex', 'gynomorph', 'herm', 'andromorph', 'maleherm', 'dickgirl', 'futa_on_female', 'futa_on_male', 'futa_with_female', 'futa_with_male'],
  milf:           ['milf', 'mature_female', 'older_woman', 'dilf', 'mature_male', 'ara_ara'],
  tomboy:         ['tomboy', 'muscular_female', 'abs', 'toned', 'athletic', 'muscular'],
  goth:           ['goth', 'gothic', 'gothic_lolita', 'punk', 'alt_fashion', 'choker', 'piercing', 'tattoo', 'tattoos', 'dark_makeup'],
  glasses:        ['glasses', 'eyewear', 'bespectacled', 'sunglasses', 'goggles', 'secretary', 'teacher', 'librarian'],
  office:         ['office', 'office_lady', 'suit', 'business_suit', 'pencil_skirt', 'necktie', 'white_shirt', 'dress_shirt', 'classroom', 'uniform'],
  bath:           ['onsen', 'hot_spring', 'bath', 'bathtub', 'shower', 'sauna', 'towel', 'wet', 'wet_clothes', 'steam', 'pool', 'beach'],
  bedroom:        ['bed', 'bedroom', 'on_bed', 'bed_sheet', 'pillow', 'pajamas', 'nightgown', 'morning', 'after_sex'],
  feet:           ['feet', 'barefoot', 'soles', 'toes', 'foot_focus', 'footjob', 'pedicure', 'socks', 'knee_socks', 'paw_fetish'],
  size_diff:      ['size_difference', 'height_difference', 'giantess', 'macro', 'micro', 'curvy', 'thick', 'chubby', 'petite', 'shortstack', 'tall_female'],
  outdoor:        ['outdoors', 'public', 'exhibitionism', 'forest', 'night_sky', 'balcony', 'window', 'car', 'alley', 'rooftop', 'changing_room', 'locker_room'],
  // Body parts & fetish details
  armpits:        ['armpits', 'armpit_hair', 'armpit_crease', 'armpit_lick', 'armpit_focus', 'arms_up', 'arms_behind_head'],
  thighs:         ['thighs', 'thick_thighs', 'thigh_gap', 'thigh_sex', 'intercrural', 'thigh_squeeze', 'zettai_ryouiki', 'skindentation'],
  midriff:        ['midriff', 'navel', 'belly', 'stomach', 'crop_top', 'bare_midriff', 'belly_button', 'waist'],
  back_nape:      ['bare_back', 'back', 'back_focus', 'nape', 'shoulder_blades', 'open-back_dress', 'backless_outfit', 'looking_back'],
  butt:           ['ass', 'butt', 'big_ass', 'ass_focus', 'from_behind', 'wedgie', 'thong', 'g-string', 'spanking'],
  chest:          ['cleavage', 'breasts', 'large_breasts', 'huge_breasts', 'sideboob', 'underboob', 'boob_window', 'pecs', 'bara_tits'],
  petite_flat:    ['small_breasts', 'flat_chest', 'petite', 'slender', 'slim', 'lean'],
  curvy_bbw:      ['bbw', 'chubby', 'plump', 'voluptuous', 'hourglass_figure', 'wide_hips', 'thick', 'curvy', 'soft_belly'],
  sweat_oil:      ['sweat', 'sweating', 'oiled', 'shiny_skin', 'glossy_skin', 'glistening', 'lotion', 'sunscreen', 'wet_skin'],
  tanlines:       ['tanlines', 'tan', 'dark-skinned_female', 'dark-skinned_male', 'dark_skin', 'sunburn', 'gyaru'],
  freckles:       ['freckles', 'mole', 'beauty_mark', 'mole_under_eye', 'mole_on_breast', 'body_freckles'],
  ahegao_tongue:  ['ahegao', 'tongue', 'tongue_out', 'saliva', 'drooling', 'blush', 'heavy_blush', 'heart-shaped_pupils', 'licking'],
  eyes_hetero:    ['heterochromia', 'glowing_eyes', 'slit_pupils', 'bedroom_eyes', 'half-closed_eyes', 'seductive_smile', 'wink'],
  hair_twintails: ['twintails', 'twin_braids', 'ponytail', 'side_ponytail', 'drill_hair', 'very_long_hair', 'hair_over_one_eye'],
  pregnant_belly: ['pregnant', 'pregnancy', 'impregnation', 'belly_bulge', 'stomach_bulge', 'lactation', 'breast_milk'],
  // Acts, toys & dynamics
  oral:           ['oral', 'fellatio', 'cunnilingus', 'blowjob', 'licking', 'deepthroat', '69', 'facesitting', 'irrumatio'],
  paizuri:        ['paizuri', 'titfuck', 'boobjob', 'mammary_intercourse', 'naizuri', 'between_breasts'],
  footplay:       ['footjob', 'foot_worship', 'foot_licking', 'trampling', 'toejob', 'sockjob', 'legjob'],
  handplay:       ['handjob', 'fingering', 'mutual_masturbation', 'frottage', 'grinding', 'thigh_sex'],
  anal:           ['anal', 'anal_sex', 'anal_insertion', 'butt_plug', 'anal_beads', 'pegging', 'prostate_milking'],
  toys:           ['sex_toy', 'vibrator', 'dildo', 'magic_wand', 'anal_beads', 'butt_plug', 'nipple_clamps', 'love_egg', 'sybian', 'masturbation'],
  petplay:        ['petplay', 'collar', 'leash', 'dog_collar', 'choker', 'all_fours', 'begging', 'good_girl', 'good_boy', 'puppy_play'],
  femdom:         ['femdom', 'dominant_female', 'dominatrix', 'female_domination', 'stepping_on', 'sitting_on_face', 'amazon_position', 'cowgirl_position', 'reverse_cowgirl'],
  maledom:        ['maledom', 'dominant_male', 'mating_press', 'pinned', 'wrist_grab', 'wall_pin', 'kabedon', 'carrying'],
  afterglow:      ['after_sex', 'afterglow', 'messy', 'sweaty', 'exhausted', 'cum', 'creampie', 'cum_on_body', 'cum_in_pussy', 'cum_on_face', 'facial', 'bukkake'],
  voyeur_mirror:  ['mirror', 'reflection', 'selfie', 'taking_picture', 'camera', 'pov', 'first_person_view', 'peeping', 'voyeur'],
  // Outfits & uniforms
  kimono_asian:   ['kimono', 'yukata', 'china_dress', 'qipao', 'cheongsam', 'hanfu', 'obi', 'japanese_clothes', 'chinese_clothes'],
  bodysuit:       ['bodysuit', 'leotard', 'catsuit', 'plugsuit', 'latex_bodysuit', 'bunny_leotard', 'highleg_leotard', 'reverse_bunnysuit'],
  nurse_police:   ['nurse', 'doctor', 'police', 'policewoman', 'military', 'military_uniform', 'flight_attendant', 'waitress', 'bartender'],
  nun_priest:     ['nun', 'habit', 'shrine_maiden', 'miko', 'priestess', 'saint', 'valkyrie', 'knight', 'armor', 'bikini_armor'],
  gym_sport:      ['gym_uniform', 'buruma', 'bloomers', 'sports_bra', 'yoga_pants', 'spats', 'bike_shorts', 'track_suit', 'tennis', 'volleyball', 'sportswear'],
  sweater_casual: ['virgin_killer_sweater', 'open_sweater', 'oversized_shirt', 'boyfriend_shirt', 'hoodie', 'turtleneck', 'keyhole_sweater', 'no_panties', 'no_bra'],
  stockings_focus: ['pantyhose', 'tights', 'fishnet_stockings', 'torn_pantyhose', 'ripped_stockings', 'garter_straps', 'thighhighs', 'legwear'],
  ribbon_naked:   ['naked_ribbon', 'naked_apron', 'naked_shirt', 'naked_coat', 'naked_scarf', 'naked_sweater', 'present', 'gift_wrapped'],
  // More species, fantasy & sci-fi
  kitsune_neko:   ['kitsune', 'nine-tailed_fox', 'multiple_tails', 'nekomata', 'bakeneko', 'wolf_girl', 'fox_girl', 'cat_girl', 'inu'],
  slime_tentacle: ['slime', 'slime_girl', 'goo_girl', 'tentacles', 'tentacle_sex', 'plant_girl', 'alraune', 'living_clothes'],
  vampire_undead: ['vampire', 'fangs', 'bite_mark', 'ghost', 'ghost_girl', 'jiangshi', 'zombie', 'mummy', 'dullahan', 'witch'],
  robot_scifi:    ['android', 'cyborg', 'robot', 'robot_girl', 'mecha_musume', 'synth', 'protogen', 'sci-fi', 'cyberpunk', 'hologram'],
  avian_bug:      ['avian', 'bird', 'harpy', 'owl', 'crow', 'moth', 'moth_girl', 'bee', 'bee_girl', 'insect', 'arachne', 'spider_girl', 'butterfly'],
  aqua_mermaid:   ['mermaid', 'shark_girl', 'shark', 'orca', 'dolphin', 'octopus', 'squid', 'fish', 'underwater', 'sea', 'naga'],
  predator_wild:  ['hyena', 'bear', 'panda', 'raccoon', 'red_panda', 'otter', 'ferret', 'skunk', 'badger', 'lynx', 'cheetah', 'snow_leopard', 'leopard', 'cougar'],
  rodent_small:   ['mouse', 'rat', 'hamster', 'squirrel', 'bat', 'bat_girl', 'kangaroo', 'koala', 'opossum', 'chinchilla', 'hedgehog'],
  // Extreme, poses, POV, fantasy kinks & spicy genres
  vore:           ['vore', 'oral_vore', 'soft_vore', 'unbirth', 'cock_vore', 'anal_vore', 'swallowed_whole', 'inside_stomach', 'endo', 'endosoma'],
  inflation_tf:   ['inflation', 'cum_inflation', 'belly_inflation', 'breast_expansion', 'expansion', 'transformation', 'tf', 'gender_bender', 'genderswap', 'bimbofication', 'corruption'],
  hypno_mind:     ['hypnosis', 'mind_control', 'brainwashing', 'mind_break', 'hypnotized', 'spiral_eyes', 'empty_eyes', 'blank_eyes', 'aphrodisiac', 'love_potion'],
  facial_cum:     ['cum_on_face', 'facial', 'cum_in_mouth', 'cum_on_tongue', 'cum_drip', 'cum_on_breasts', 'bukkake', 'cum_bath', 'cum_everywhere', 'cumshot', 'ejaculation', 'excessive_cum'],
  pov_receiving:  ['pov', 'first_person_view', 'first-person_view', 'pov_hands', 'pov_crotch', 'pov_feet', 'pov_doorway', 'pov_penetration', 'receiving_pov', 'giving_pov'],
  double_pen:     ['double_penetration', 'dp', 'triple_penetration', 'spitroast', 'spitroasting', 'all_the_way_through', 'simultaneous_penetration', 'gangbang', 'mmf_threesome', 'ffm_threesome'],
  doggystyle:     ['doggystyle', 'from_behind', 'from_behind_position', 'all_fours', 'bent_over', 'arched_back', 'top-down_bottom-up', 'prone_bone', 'jack-o\'_challenge'],
  cowgirl_ride:   ['cowgirl_position', 'reverse_cowgirl', 'reverse_cowgirl_position', 'girl_on_top', 'straddling', 'riding', 'paizuri_on_top', 'amazon_position'],
  mating_press:   ['mating_press', 'missionary', 'missionary_position', 'legs_up', 'folded', 'pressed_against_wall', 'suspended_congress', 'standing_sex', 'carrying_sex'],
  gloryhole_stuck: ['glory_hole', 'gloryhole', 'stuck', 'stuck_in_wall', 'through_wall', 'wall_sex', 'under_table', 'under_desk', 'stealth_sex', 'blind_sex'],
  oviposition_eggs: ['oviposition', 'eggs', 'egg_laying', 'alien_eggs', 'tentacle_eggs', 'parasite', 'breeding', 'impregnation', 'knotting', 'knot'],
  hyper_size:     ['hyper', 'hyper_breasts', 'hyper_ass', 'hyper_penis', 'hyper_balls', 'hyper_thighs', 'gigantic_breasts', 'huge_penis', 'massive_penis'],
  chastity_denial: ['chastity_cage', 'chastity_belt', 'chastity_device', 'orgasm_denial', 'edging', 'teasing', 'ruined_orgasm', 'locked_cock', 'keyholder'],
  lactation_milk: ['lactation', 'milking', 'milking_machine', 'breast_milk', 'milk', 'self-suck', 'nursing', 'hucow', 'cow_bell', 'udder'],
  watersports:    ['watersports', 'peeing', 'urinating', 'pissing', 'wetting', 'omorashi', 'desperation', 'golden_shower', 'puddle'],
  spanking_impact: ['spanking', 'red_butt', 'handprint', 'whip', 'crop', 'riding_crop', 'paddle', 'wax_play', 'hot_wax', 'hickey', 'kiss_mark'],
  lingerie_strip: ['undressing', 'clothes_lift', 'shirt_lift', 'skirt_lift', 'panties_aside', 'panties_around_one_leg', 'torn_clothes', 'clothing_aside', 'wardrobe_malfunction', 'flashing'],
  romantic_kiss:  ['french_kiss', 'deep_kiss', 'tongue_kiss', 'saliva_trail', 'holding_hands', 'interlocked_fingers', 'forehead_kiss', 'neck_bite', 'ear_bite', 'loving_gaze', 'wholesome'],
  taur_centaur:   ['taur', 'centaur', 'chakat', 'naga', 'lamia', 'drider', 'arachne', 'multi-limbed', 'four_arms', 'multiple_breasts', 'multiboob'],
  cyber_latex:    ['latex', 'rubber', 'pvc', 'shiny_clothes', 'glossy_clothes', 'vacuum_bed', 'drone', 'cybernetics', 'neon', 'glowing_markings', 'womb_tattoo'],
};

// Verified Booru multi-tag combos (ALL required groups must match on the same 100+ piece NSFW puzzle)
export const AD_COMBOS = {
  futa_oral:          ['futa', 'oral'],
  pov_facial:         ['pov_receiving', 'facial_cum'],
  pov_oral:           ['pov_receiving', 'oral'],
  pov_feet:           ['pov_receiving', 'feet'],
  futa_yuri:          ['futa', 'yuri'],
  femboy_lingerie:    ['femboy', 'lingerie'],
  femboy_yaoi:        ['femboy', 'yaoi'],
  furry_bondage:      ['anthro', 'kink'],
  furry_yuri:         ['anthro', 'yuri'],
  furry_yaoi:         ['anthro', 'yaoi'],
  furry_feet:         ['anthro', 'feet'],
  furry_futa:         ['anthro', 'futa'],
  armpits_sweat:      ['armpits', 'sweat_oil'],
  armpits_lingerie:   ['armpits', 'lingerie'],
  maid_stockings:     ['costume', 'stockings_focus'],
  goth_kink:          ['goth', 'kink'],
  succubus_femdom:    ['succubus_angel', 'femdom'],
  monster_tentacle:   ['slime_tentacle', 'kink'],
  hypno_ahegao:       ['hypno_mind', 'ahegao_tongue'],
  onsen_yuri:         ['bath', 'yuri'],
  petplay_doggystyle: ['petplay', 'doggystyle'],
  paizuri_facial:     ['paizuri', 'facial_cum'],
  footplay_femdom:    ['footplay', 'femdom'],
  office_glasses:     ['office', 'glasses'],
  mating_afterglow:   ['mating_press', 'afterglow'],
};
export const ALL_AD_TAG_GROUPS = { ...AD_TAG_GROUPS, ...MORE_AD_TAG_GROUPS };
const ALL_AD_COMBOS = { ...AD_COMBOS, ...Object.fromEntries(Object.entries(MORE_AD_COMBOS).map(([id, c]) => [id, c.slice(0, 2)])) };
const AD_TAG_ACH_IDS = Object.keys(AD_TAG_GROUPS).map((g) => 'ad_tag_' + g);
const AD_COMBO_ACH_IDS = Object.keys(AD_COMBOS).map((c) => 'ad_combo_' + c);
const adTagCount = (p) => AD_TAG_ACH_IDS.filter((id) => !!p.achievements?.[id]).length;
const adComboCount = (p) => AD_COMBO_ACH_IDS.filter((id) => !!p.achievements?.[id]).length;
const hasAdTag = (p, group) => Array.isArray(p.stats.adTagGroupsCompleted) && p.stats.adTagGroupsCompleted.includes(group);
const hasAdCombo = (p, combo) => Array.isArray(p.stats.adCombosCompleted) && p.stats.adCombosCompleted.includes(combo);
const adTagGroupProg = (group, target) => (p) => [Math.min(target, p.stats.adTagCounts?.[group] || 0), target];

// Verified Booru tag groups for Art & Scenery (famous painters, classic styles, landscapes, architecture, wildlife, genres)
// Checked ONLY against real Booru API tags on 300+ piece puzzles (any rating, SFW/NSFW).
export const ART_TAG_GROUPS = {
  // 16 Famous painters, fine-art movements, illustrators & traditional mediums
  art_davinci:         ['leonardo_da_vinci', 'da_vinci', 'mona_lisa', 'the_last_supper', 'vitruvian_man', 'renaissance'],
  art_vangogh:         ['vincent_van_gogh', 'van_gogh', 'van_gogh_(style)', 'starry_night', 'the_starry_night', 'sunflowers_(van_gogh)', 'post-impressionism'],
  art_monet:           ['claude_monet', 'monet', 'impressionism', 'water_lilies', 'pierre-auguste_renoir', 'renoir', 'edgar_degas'],
  art_hokusai:         ['katsushika_hokusai', 'hokusai', 'utagawa_hiroshige', 'hiroshige', 'ukiyo-e', 'the_great_wave_off_kanagawa', 'great_wave', 'woodblock_print', 'nihonga'],
  art_mucha:           ['alphonse_mucha', 'mucha', 'art_nouveau', 'art_nouveau_(style)', 'gustav_klimt', 'klimt', 'the_kiss_(klimt)'],
  art_dali:            ['salvador_dali', 'dali', 'rene_magritte', 'magritte', 'surrealism', 'surreal', 'the_persistence_of_memory', 'escher', 'm._c._escher'],
  art_vermeer:         ['johannes_vermeer', 'vermeer', 'girl_with_a_pearl_earring', 'rembrandt', 'rembrandt_van_rijn', 'baroque', 'chiaroscuro'],
  art_botticelli:      ['sandro_botticelli', 'botticelli', 'the_birth_of_venus', 'michelangelo', 'creation_of_adam', 'raphael', 'caravaggio', 'classicism'],
  art_munch:           ['edvard_munch', 'munch', 'the_scream', 'egon_schiele', 'schiele', 'expressionism', 'francisco_goya', 'goya'],
  art_picasso:         ['pablo_picasso', 'picasso', 'cubism', 'wassily_kandinsky', 'kandinsky', 'piet_mondrian', 'mondrian', 'abstract', 'abstract_art', 'pop_art', 'andy_warhol'],
  art_beksinski:       ['zdzislaw_beksinski', 'beksinski', 'h._r._giger', 'giger', 'hieronymus_bosch', 'bosch', 'dark_fantasy', 'eldritch', 'cosmic_horror'],
  art_romantic:        ['ivan_aivazovsky', 'aivazovsky', 'caspar_david_friedrich', 'j._m._w._turner', 'turner', 'romanticism', 'seascape', 'shipwreck', 'stormy_sea'],
  art_ghibli:          ['shinkai_makoto', 'makoto_shinkai', 'studio_ghibli', 'miyazaki_hayao', 'hayao_miyazaki', 'kazuo_oga', 'ghibli_(style)', 'shinkai_makoto_(style)'],
  art_digital_masters: ['wlop', 'guweiz', 'ilya_kuvshinov', 'kuvshinov_ilya', 'rossdraws', 'sakimichan', 'artgerm', 'ruan_jia', 'craig_mullins', 'greg_rutkowski', 'simon_stalenhag'],
  art_traditional:     ['traditional_media', 'oil_painting_(medium)', 'watercolor_(medium)', 'gouache_(medium)', 'acrylic_paint_(medium)', 'pastel_(medium)', 'ink_(medium)', 'charcoal_(medium)', 'fresco', 'fine_art', 'painting'],
  art_stained_glass:   ['stained_glass', 'mosaic', 'tapestry', 'illuminated_manuscript', 'calligraphy', 'gold_leaf'],
  // 16 Nature & landscapes
  sc_landscape:        ['scenery', 'landscape', 'no_humans', 'vista', 'panoramic'],
  sc_mountains:        ['mountain', 'mountains', 'mountainous_horizon', 'cliff', 'canyon', 'valley', 'volcano', 'alps', 'mount_fuji'],
  sc_forest:           ['forest', 'woods', 'jungle', 'trees', 'pine_tree', 'bamboo_forest', 'moss', 'sunbeam', 'dappled_sunlight'],
  sc_ocean:            ['ocean', 'sea', 'waves', 'beach', 'shore', 'coast', 'island', 'lighthouse', 'coral_reef', 'underwater'],
  sc_river_lake:       ['river', 'lake', 'pond', 'waterfall', 'stream', 'marsh', 'water_reflection', 'boat', 'ship'],
  sc_flowers:          ['flower', 'flowers', 'flower_field', 'rose', 'sunflower', 'lotus', 'lavender', 'cherry_blossoms', 'sakura', 'wisteria', 'garden', 'greenhouse'],
  sc_desert:           ['desert', 'sand_dunes', 'oasis', 'cactus', 'savanna', 'badlands', 'pyramid'],
  sc_snow_ice:         ['snow', 'snowing', 'winter', 'ice', 'glacier', 'frozen', 'icicle', 'blizzard', 'snowy_mountain', 'aurora', 'northern_lights'],
  sc_autumn:           ['autumn', 'autumn_leaves', 'maple_leaf', 'falling_leaves', 'red_leaves'],
  sc_spring_meadow:    ['spring_(season)', 'meadow', 'grass', 'grassland', 'field', 'hill', 'rolling_hills', 'clover', 'dandelion'],
  sc_sky_clouds:       ['sky', 'cloudy_sky', 'cumulonimbus', 'clouds', 'blue_sky', 'rainbow', 'sun', 'sunlight', 'god_rays'],
  sc_sunset_dawn:      ['sunset', 'sunrise', 'twilight', 'dusk', 'dawn', 'golden_hour', 'orange_sky', 'purple_sky'],
  sc_night_stars:      ['night', 'night_sky', 'starry_sky', 'milky_way', 'full_moon', 'crescent_moon', 'meteor', 'shooting_star', 'fireflies'],
  sc_rain_storm:       ['rain', 'raining', 'thunderstorm', 'lightning', 'storm', 'fog', 'mist', 'puddle', 'umbrella', 'overcast'],
  sc_cave_crystal:     ['cave', 'cavern', 'crystal', 'crystals', 'gemstone', 'stalactite', 'glowing_mushroom', 'underground', 'bioluminescence'],
  sc_space_cosmos:     ['space', 'outer_space', 'nebula', 'galaxy', 'planet', 'earth_(planet)', 'saturn', 'black_hole', 'astronaut', 'spaceship', 'sci-fi_landscape'],
  // 14 Architecture, cities, worlds & genres
  sc_cityscape:        ['city', 'cityscape', 'skyline', 'skyscraper', 'street', 'alley', 'downtown', 'bridge', 'overpass', 'rooftop'],
  sc_cyberpunk_city:   ['cyberpunk', 'neon', 'neon_lights', 'futuristic', 'megastructure', 'hologram', 'sci-fi', 'dystopia'],
  sc_castle_ruins:     ['castle', 'fortress', 'cathedral', 'church', 'gothic_architecture', 'ruins', 'ancient_ruins', 'temple', 'arch', 'stone_bridge'],
  sc_japanese_arch:    ['shrine', 'torii', 'pagoda', 'japanese_architecture', 'traditional_house', 'paper_lantern', 'engawa', 'kyoto'],
  sc_european_town:    ['european_architecture', 'village', 'town', 'canal', 'venice', 'cobblestone', 'windmill', 'clock_tower', 'balcony', 'cafe'],
  sc_library_study:    ['library', 'bookshelf', 'books', 'cozy', 'fireplace', 'window', 'tea_party', 'shop', 'bakery', 'atelier'],
  sc_trains_vehicles:  ['train', 'train_station', 'railroad', 'tram', 'sailing_ship', 'pirate_ship', 'airship', 'zeppelin', 'hot_air_balloon', 'airplane', 'car', 'motorcycle', 'bicycle'],
  sc_steampunk:        ['steampunk', 'gears', 'clockwork', 'clock', 'pocket_watch', 'machinery', 'industrial', 'factory', 'pipes'],
  sc_fantasy_world:    ['floating_island', 'floating_castle', 'magic', 'magic_circle', 'portal', 'world_tree', 'phoenix', 'pegasus', 'unicorn'],
  sc_postapoc:         ['post-apocalyptic', 'overgrown', 'abandoned', 'decay', 'rusted', 'apocalypse', 'destroyed_city', 'empty_city'],
  sc_festival_fireworks: ['fireworks', 'festival', 'matsuri', 'lantern', 'sky_lantern', 'bonfire', 'campfire', 'christmas_tree', 'illuminations'],
  sc_mecha_robots:     ['mecha', 'robot', 'giant_robot', 'gundam', 'starship', 'mech', 'cockpit', 'hangar'],
  sc_still_life_food:  ['still_life', 'food', 'food_focus', 'fruit', 'cake', 'dessert', 'coffee', 'tea', 'wine', 'bread', 'ramen', 'sushi', 'picnic'],
  sc_music_art:        ['music', 'piano', 'violin', 'guitar', 'cello', 'harp', 'sheet_music', 'easel', 'paintbrush', 'palette', 'stage', 'concert'],
  // 14 Wildlife, subjects & graphic art styles
  sc_cats:             ['cat', 'kitten', 'black_cat', 'calico_cat', 'tiger', 'lion', 'panther', 'leopard', 'lynx', 'snow_leopard'],
  sc_dogs_wolves:      ['dog', 'puppy', 'shiba_inu', 'wolf', 'fox', 'kitsune', 'husky', 'corgi'],
  sc_birds:            ['bird', 'owl', 'crow', 'raven', 'eagle', 'hawk', 'swan', 'crane_(animal)', 'flamingo', 'parrot', 'peacock', 'kingfisher', 'hummingbird', 'seagull'],
  sc_marine_life:      ['whale', 'humpback_whale', 'dolphin', 'shark', 'jellyfish', 'koi', 'goldfish', 'fish', 'octopus', 'sea_turtle', 'manta_ray'],
  sc_deer_horses:      ['deer', 'stag', 'horse', 'rabbit', 'squirrel', 'bear', 'panda', 'red_panda', 'otter', 'hedgehog', 'raccoon'],
  sc_butterflies:      ['butterfly', 'blue_butterfly', 'moth', 'dragonfly', 'firefly', 'bee', 'ladybug', 'cicada'],
  sc_dragons_myth:     ['dragon', 'eastern_dragon', 'western_dragon', 'wyvern', 'griffin', 'phoenix', 'cerberus', 'leviathan', 'kirin'],
  sc_portrait:         ['portrait', 'upper_body', 'close-up', 'profile', 'bust', 'looking_at_viewer', 'smile'],
  sc_monochrome:       ['monochrome', 'greyscale', 'lineart', 'sketch', 'ink', 'sumi-e', 'silhouette', 'black_and_white', 'sepia', 'engraving', 'etching'],
  sc_pixel_retro:      ['pixel_art', 'retro_artstyle', '1980s_(style)', '1990s_(style)', 'vaporwave', 'synthwave', 'low_poly', 'isometric', 'voxel'],
  sc_chibi_cute:       ['chibi', 'kawaii', 'plush_toy', 'stuffed_toy', 'pastel_colors', 'storybook', 'picture_book'],
  sc_horror_gothic:    ['horror', 'gothic', 'dark', 'spooky', 'graveyard', 'skull', 'ghost', 'haunted', 'eclipse', 'blood_moon'],
  sc_warrior_knight:   ['knight', 'samurai', 'armor', 'sword', 'katana', 'shield', 'battlefield', 'medieval', 'viking', 'valkyrie', 'archer'],
  sc_maps_books:       ['map', 'world_map', 'compass', 'globe', 'astrolabe', 'zodiac', 'tarot', 'alchemy', 'potion', 'hourglass', 'key'],
};

export const ART_MASTER_GROUPS = Object.keys(ART_TAG_GROUPS).filter((k) => k.startsWith('art_'));

export const ART_COMBOS = {
  sunset_ocean:          ['sc_sunset_dawn', 'sc_ocean'],
  night_mountains:       ['sc_night_stars', 'sc_mountains'],
  rain_cyberpunk:        ['sc_rain_storm', 'sc_cyberpunk_city'],
  sakura_shrine:         ['sc_flowers', 'sc_japanese_arch'],
  snow_castle:           ['sc_snow_ice', 'sc_castle_ruins'],
  autumn_forest:         ['sc_autumn', 'sc_forest'],
  traditional_landscape: ['art_traditional', 'sc_landscape'],
  monochrome_city:       ['sc_monochrome', 'sc_cityscape'],
  cat_cozy:              ['sc_cats', 'sc_library_study'],
  whale_sky:             ['sc_marine_life', 'sc_sky_clouds'],
  fireworks_night:       ['sc_festival_fireworks', 'sc_night_stars'],
  fantasy_ruins:         ['sc_fantasy_world', 'sc_castle_ruins'],
  train_sunset:          ['sc_trains_vehicles', 'sc_sunset_dawn'],
  dragon_mountain:       ['sc_dragons_myth', 'sc_mountains'],
  ukiyoe_ocean:          ['art_hokusai', 'sc_ocean'],
};

const ART_TAG_ACH_IDS = Object.keys(ART_TAG_GROUPS).map((g) => 'art_tag_' + g);
const ART_MASTER_ACH_IDS = ART_MASTER_GROUPS.map((g) => 'art_tag_' + g);
const ART_COMBO_ACH_IDS = Object.keys(ART_COMBOS).map((c) => 'art_combo_' + c);
const artTagCount = (p) => ART_TAG_ACH_IDS.filter((id) => !!p.achievements?.[id]).length;
const artMasterCount = (p) => ART_MASTER_ACH_IDS.filter((id) => !!p.achievements?.[id]).length;
const artComboCount = (p) => ART_COMBO_ACH_IDS.filter((id) => !!p.achievements?.[id]).length;
const hasArtTag = (p, group) => Array.isArray(p.stats.artTagGroupsCompleted) && p.stats.artTagGroupsCompleted.includes(group);
const hasArtCombo = (p, combo) => Array.isArray(p.stats.artCombosCompleted) && p.stats.artCombosCompleted.includes(combo);
const hasDevice = (p, id) => Array.isArray(p.stats.devicesCompleted) && p.stats.devicesCompleted.includes(id);
const DEVICE_PLATFORMS = ['windows', 'mac', 'linux', 'android'];
const platformCount = (p) => DEVICE_PLATFORMS.filter((id) => hasDevice(p, id)).length;
const maxThemeHours = (p) => Math.floor(Math.max(0, ...Object.values(p.stats.themeMs || {}).map((v) => Number(v) || 0)) / 3600000);
const themeHoursProg = (hours) => (p) => [Math.min(hours, maxThemeHours(p)), hours];

export const ACHIEVEMENTS = withMoreAchievements([
  // --- Прогресс (general) ---
  { id: 'first_snap',    cat: 'general', rarity: 'common',    icon: 'shape',    name: 'First click',        desc: 'Snap your first two puzzle pieces together', target: 1, progress: statProg('snaps', 1), check: (p) => p.stats.snaps >= 1 },
  { id: 'snaps_100',     cat: 'general', rarity: 'common',    icon: 'shape',    name: 'Hundred snaps',         desc: 'Make 100 snaps', target: 100, progress: statProg('snaps', 100), check: (p) => p.stats.snaps >= 100 },
  { id: 'snaps_500',     cat: 'general', rarity: 'uncommon',  icon: 'shape',    name: 'Steady stride',        desc: 'Make 500 snaps', target: 500, progress: statProg('snaps', 500), check: (p) => p.stats.snaps >= 500 },
  { id: 'snaps_2500',    cat: 'general', rarity: 'rare',      icon: 'sparkle',  name: 'Snap master',        desc: 'Make 2,500 snaps', target: 2500, progress: statProg('snaps', 2500), check: (p) => p.stats.snaps >= 2500 },
  { id: 'snaps_10000',   cat: 'general', rarity: 'rare',      icon: 'sparkle',  name: 'Ten thousand clicks', desc: 'Make 10,000 snaps', target: 10000, progress: statProg('snaps', 10000), check: (p) => p.stats.snaps >= 10000 },
  { id: 'snaps_25000',   cat: 'general', rarity: 'rare',      icon: 'trophy',   name: 'Tireless hands',      desc: 'Make 25,000 snaps', target: 25000, progress: statProg('snaps', 25000), check: (p) => p.stats.snaps >= 25000 },
  { id: 'snaps_50000',   cat: 'general', rarity: 'epic',      icon: 'crown',    name: 'Half a hundred thousand', desc: 'Make 50,000 snaps', target: 50000, progress: statProg('snaps', 50000), check: (p) => p.stats.snaps >= 50000 },
  { id: 'snaps_100000',  cat: 'general', rarity: 'epic',      icon: 'crown',    name: 'One hundred thousand clicks', desc: 'Make 100,000 snaps', target: 100000, progress: statProg('snaps', 100000), check: (p) => p.stats.snaps >= 100000 },
  { id: 'snaps_250000',  cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Quarter million clicks', desc: 'Make 250,000 snaps', target: 250000, progress: statProg('snaps', 250000), check: (p) => p.stats.snaps >= 250000 },
  { id: 'snaps_500000',  cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Half a million clicks', desc: 'Make 500,000 snaps', target: 500000, progress: statProg('snaps', 500000), check: (p) => p.stats.snaps >= 500000 },
  { id: 'snaps_1000000', cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Million snaps', desc: 'Make 1,000,000 snaps', target: 1000000, progress: statProg('snaps', 1000000), check: (p) => p.stats.snaps >= 1000000 },

  { id: 'first_any',     cat: 'general', rarity: 'common',    icon: 'trophy',   name: 'First step',          desc: 'Complete your very first puzzle of any size', target: 1, progress: statProg('puzzlesCompleted', 1), check: (p) => (p.stats.puzzlesCompleted || 0) >= 1 },
  { id: 'puzzles_1',     cat: 'general', rarity: 'common',    icon: 'trophy',   name: 'First picture',       desc: 'Complete your first 300+ piece puzzle', target: 1, progress: statProg('realPuzzlesCompleted', 1), check: (p) => (p.stats.realPuzzlesCompleted || 0) >= 1 },
  { id: 'puzzles_5',     cat: 'general', rarity: 'uncommon',  icon: 'trophy',   name: 'Home gallery',        desc: 'Complete 5 puzzles (300+ pieces each)', target: 5, progress: statProg('realPuzzlesCompleted', 5), check: (p) => (p.stats.realPuzzlesCompleted || 0) >= 5 },
  { id: 'puzzles_15',    cat: 'general', rarity: 'uncommon',  icon: 'trophy',   name: 'Picture collector',   desc: 'Complete 15 puzzles (300+ pieces each)', target: 15, progress: statProg('realPuzzlesCompleted', 15), check: (p) => (p.stats.realPuzzlesCompleted || 0) >= 15 },
  { id: 'puzzles_50',    cat: 'general', rarity: 'rare',      icon: 'trophy',   name: 'Mosaic museum',       desc: 'Complete 50 puzzles (300+ pieces each)', target: 50, progress: statProg('realPuzzlesCompleted', 50), check: (p) => (p.stats.realPuzzlesCompleted || 0) >= 50 },
  { id: 'puzzles_100',   cat: 'general', rarity: 'epic',      icon: 'crown',    name: 'Grand archive',       desc: 'Complete 100 puzzles (300+ pieces each)', target: 100, progress: statProg('realPuzzlesCompleted', 100), check: (p) => (p.stats.realPuzzlesCompleted || 0) >= 100 },
  { id: 'puzzles_250',   cat: 'general', rarity: 'epic',      icon: 'crown',    name: 'Eternal gallery',     desc: 'Complete 250 puzzles (300+ pieces each)', target: 250, progress: statProg('realPuzzlesCompleted', 250), check: (p) => (p.stats.realPuzzlesCompleted || 0) >= 250 },
  { id: 'puzzles_500',   cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Infinite archive',    desc: 'Complete 500 puzzles (300+ pieces each)', target: 500, progress: statProg('realPuzzlesCompleted', 500), check: (p) => (p.stats.realPuzzlesCompleted || 0) >= 500 },
  { id: 'puzzles_1000',  cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Thousand canvases',   desc: 'Complete 1,000 puzzles (300+ pieces each)', target: 1000, progress: statProg('realPuzzlesCompleted', 1000), check: (p) => (p.stats.realPuzzlesCompleted || 0) >= 1000 },
  { id: 'puzzles_2500',  cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Immortal museum',     desc: 'Complete 2,500 puzzles (300+ pieces each)', target: 2500, progress: statProg('realPuzzlesCompleted', 2500), check: (p) => (p.stats.realPuzzlesCompleted || 0) >= 2500 },

  { id: 'pieces_10k',    cat: 'general', rarity: 'uncommon',  icon: 'grid',     name: 'Ten thousand placed', desc: 'Complete 10,000 total pieces across finished puzzles', target: 10000, progress: statProg('piecesCompleted', 10000), check: (p) => (p.stats.piecesCompleted || 0) >= 10000 },
  { id: 'pieces_50k',    cat: 'general', rarity: 'rare',      icon: 'grid',     name: 'Master builder',      desc: 'Complete 50,000 total pieces across finished puzzles', target: 50000, progress: statProg('piecesCompleted', 50000), check: (p) => (p.stats.piecesCompleted || 0) >= 50000 },
  { id: 'pieces_100k',   cat: 'general', rarity: 'epic',      icon: 'crown',    name: 'Hundred-thousand club', desc: 'Complete 100,000 total pieces across finished puzzles', target: 100000, progress: statProg('piecesCompleted', 100000), check: (p) => (p.stats.piecesCompleted || 0) >= 100000 },
  { id: 'pieces_250k',   cat: 'general', rarity: 'epic',      icon: 'crown',    name: 'Quarter million',     desc: 'Complete 250,000 total pieces across finished puzzles', target: 250000, progress: statProg('piecesCompleted', 250000), check: (p) => (p.stats.piecesCompleted || 0) >= 250000 },
  { id: 'pieces_500k',   cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Half a million',      desc: 'Complete 500,000 total pieces across finished puzzles', target: 500000, progress: statProg('piecesCompleted', 500000), check: (p) => (p.stats.piecesCompleted || 0) >= 500000 },
  { id: 'pieces_1m',     cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'One million pieces',  desc: 'Complete 1,000,000 total pieces across finished puzzles', target: 1000000, progress: statProg('piecesCompleted', 1000000), check: (p) => (p.stats.piecesCompleted || 0) >= 1000000 },
  { id: 'pieces_2500k',  cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Titan of mosaic',     desc: 'Complete 2,500,000 total pieces across finished puzzles', target: 2500000, progress: statProg('piecesCompleted', 2500000), check: (p) => (p.stats.piecesCompleted || 0) >= 2500000 },

  { id: 'points_1k',     cat: 'general', rarity: 'common',    icon: 'star',     name: 'First grand',         desc: 'Earn 1,000 puzzle points', target: 1000, progress: statProg('totalPoints', 1000), check: (p) => (p.stats.totalPoints || 0) >= 1000 },
  { id: 'points_10k',    cat: 'general', rarity: 'uncommon',  icon: 'star',     name: 'High roller',         desc: 'Earn 10,000 puzzle points', target: 10000, progress: statProg('totalPoints', 10000), check: (p) => (p.stats.totalPoints || 0) >= 10000 },
  { id: 'points_50k',    cat: 'general', rarity: 'rare',      icon: 'trophy',   name: 'Point magnet',        desc: 'Earn 50,000 puzzle points', target: 50000, progress: statProg('totalPoints', 50000), check: (p) => (p.stats.totalPoints || 0) >= 50000 },
  { id: 'points_250k',   cat: 'general', rarity: 'rare',      icon: 'crown',    name: 'Score tycoon',        desc: 'Earn 250,000 puzzle points', target: 250000, progress: statProg('totalPoints', 250000), check: (p) => (p.stats.totalPoints || 0) >= 250000 },
  { id: 'points_1m',     cat: 'general', rarity: 'epic',      icon: 'crown',    name: 'Millionaire',         desc: 'Earn 1,000,000 puzzle points', target: 1000000, progress: statProg('totalPoints', 1000000), check: (p) => (p.stats.totalPoints || 0) >= 1000000 },
  { id: 'points_5m',     cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Multi-millionaire',   desc: 'Earn 5,000,000 puzzle points', target: 5000000, progress: statProg('totalPoints', 5000000), check: (p) => (p.stats.totalPoints || 0) >= 5000000 },
  { id: 'points_25m',    cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Puzzle billionaire',  desc: 'Earn 25,000,000 puzzle points', target: 25000000, progress: statProg('totalPoints', 25000000), check: (p) => (p.stats.totalPoints || 0) >= 25000000 },

  { id: 'hours_1',       cat: 'general', rarity: 'common',    icon: 'clock',    name: 'An hour at the table',        desc: 'Spend 1 hour assembling puzzles', target: 1, progress: hoursProg(1), check: (p) => p.stats.activeMs >= 3600000 },
  { id: 'hours_10',      cat: 'general', rarity: 'uncommon',  icon: 'clock',    name: 'Ten hours of zen',   desc: 'Spend 10 hours assembling puzzles', target: 10, progress: hoursProg(10), check: (p) => p.stats.activeMs >= 36000000 },
  { id: 'hours_50',      cat: 'general', rarity: 'rare',      icon: 'clock',    name: 'Timekeeper',    desc: 'Spend 50 hours assembling puzzles', target: 50, progress: hoursProg(50), check: (p) => p.stats.activeMs >= 180000000 },
  { id: 'hours_200',     cat: 'general', rarity: 'epic',      icon: 'crown',    name: 'Timeless artisan', desc: 'Spend 200 hours assembling puzzles', target: 200, progress: hoursProg(200), check: (p) => p.stats.activeMs >= 720000000 },
  { id: 'hours_500',     cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Master of time',   desc: 'Spend 500 hours assembling puzzles', target: 500, progress: hoursProg(500), check: (p) => p.stats.activeMs >= 1800000000 },
  { id: 'hours_1000',    cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Thousand-hour sage', desc: 'Spend 1,000 hours assembling puzzles', target: 1000, progress: hoursProg(1000), check: (p) => p.stats.activeMs >= 3600000000 },

  { id: 'theme_hours_10',  cat: 'general', rarity: 'uncommon',  icon: 'palette', name: 'Comfort zone',    desc: 'Spend 10 hours puzzling in a single theme', target: 10, progress: themeHoursProg(10), check: (p) => maxThemeHours(p) >= 10 },
  { id: 'theme_hours_50',  cat: 'general', rarity: 'rare',      icon: 'palette', name: 'Signature style', desc: 'Spend 50 hours puzzling in a single theme', target: 50, progress: themeHoursProg(50), check: (p) => maxThemeHours(p) >= 50 },
  { id: 'theme_hours_100', cat: 'general', rarity: 'epic',      icon: 'crown',   name: 'True devotion',   desc: 'Spend 100 hours puzzling in a single theme', target: 100, progress: themeHoursProg(100), check: (p) => maxThemeHours(p) >= 100 },
  { id: 'theme_hours_250', cat: 'general', rarity: 'legendary', icon: 'crown',   name: 'Home sweet home', desc: 'Spend 250 hours puzzling in a single theme', target: 250, progress: themeHoursProg(250), check: (p) => maxThemeHours(p) >= 250 },
  { id: 'theme_hours_500', cat: 'general', rarity: 'legendary', icon: 'crown',   name: 'Living in the theme', desc: 'Spend 500 hours puzzling in a single theme', target: 500, progress: themeHoursProg(500), check: (p) => maxThemeHours(p) >= 500 },

  { id: 'streak_3',      cat: 'general', rarity: 'common',    icon: 'sparkle',  name: 'Nice habit',    desc: 'Play puzzles 3 days in a row', target: 3, progress: statProg('bestStreakDays', 3), check: (p) => p.stats.bestStreakDays >= 3 },
  { id: 'streak_7',      cat: 'general', rarity: 'uncommon',  icon: 'sparkle',  name: 'Mosaic week',       desc: 'Play puzzles 7 days in a row', target: 7, progress: statProg('bestStreakDays', 7), check: (p) => p.stats.bestStreakDays >= 7 },
  { id: 'streak_30',     cat: 'general', rarity: 'rare',      icon: 'trophy',   name: 'Unbroken month',   desc: 'Play puzzles 30 days in a row', target: 30, progress: statProg('bestStreakDays', 30), check: (p) => p.stats.bestStreakDays >= 30 },
  { id: 'streak_100',    cat: 'general', rarity: 'epic',      icon: 'crown',    name: 'Century streak',   desc: 'Play puzzles 100 days in a row', target: 100, progress: statProg('bestStreakDays', 100), check: (p) => p.stats.bestStreakDays >= 100 },
  { id: 'streak_365',    cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Year of puzzles',  desc: 'Play puzzles 365 days in a row', target: 365, progress: statProg('bestStreakDays', 365), check: (p) => p.stats.bestStreakDays >= 365 },
  { id: 'streak_730',    cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Two unbroken years', desc: 'Play puzzles 730 days in a row', target: 730, progress: statProg('bestStreakDays', 730), check: (p) => p.stats.bestStreakDays >= 730 },

  { id: 'level_50',      cat: 'general', rarity: 'rare',      icon: 'star',     name: 'Halfway to a century', desc: 'Reach profile level 50', target: 50, progress: (p) => [Math.min(50, levelFromXp(p.xp).level), 50], check: (p) => levelFromXp(p.xp).level >= 50 },
  { id: 'level_99',      cat: 'general', rarity: 'epic',      icon: 'crown',    name: 'Level 99 legend',      desc: 'Reach profile level 99', target: 99, progress: (p) => [Math.min(99, levelFromXp(p.xp).level), 99], check: (p) => levelFromXp(p.xp).level >= 99 },
  { id: 'level_250',     cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Quarter millennium',   desc: 'Reach profile level 250', target: 250, progress: (p) => [Math.min(250, levelFromXp(p.xp).level), 250], check: (p) => levelFromXp(p.xp).level >= 250 },
  { id: 'level_500',     cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Ascendant 500',        desc: 'Reach profile level 500', target: 500, progress: (p) => [Math.min(500, levelFromXp(p.xp).level), 500], check: (p) => levelFromXp(p.xp).level >= 500 },
  { id: 'level_999',     cat: 'general', rarity: 'legendary', icon: 'crown',    name: 'Max level 999',        desc: 'Reach profile level 999', target: 999, progress: (p) => [Math.min(999, levelFromXp(p.xp).level), 999], check: (p) => levelFromXp(p.xp).level >= 999 },

  // --- Масштаб (size) ---
  { id: 'warmup_100',    cat: 'size',    rarity: 'common',    icon: 'grid',     name: 'First hundred',   desc: 'Complete a puzzle with 100+ pieces', target: 100, progress: statProg('maxPuzzlePieces', 100), check: (p) => p.stats.maxPuzzlePieces >= 100 },
  { id: 'warmup_200',    cat: 'size',    rarity: 'common',    icon: 'grid',     name: 'Warming up',      desc: 'Complete a puzzle with 200+ pieces', target: 200, progress: statProg('maxPuzzlePieces', 200), check: (p) => p.stats.maxPuzzlePieces >= 200 },
  { id: 'size_300',      cat: 'size',    rarity: 'common',    icon: 'grid',     name: 'Big canvas',      desc: 'Complete a puzzle with 300+ pieces', target: 300, progress: statProg('maxPuzzlePieces', 300), check: (p) => p.stats.maxPuzzlePieces >= 300 },
  { id: 'size_500',      cat: 'size',    rarity: 'uncommon',  icon: 'grid',     name: 'Half a thousand', desc: 'Complete a puzzle with 500+ pieces', target: 500, progress: statProg('maxPuzzlePieces', 500), check: (p) => p.stats.maxPuzzlePieces >= 500 },
  { id: 'size_1000',     cat: 'size',    rarity: 'rare',      icon: 'grid',     name: 'Thousand-piece conqueror', desc: 'Complete a puzzle with 1,000+ pieces', target: 1000, progress: statProg('maxPuzzlePieces', 1000), check: (p) => p.stats.maxPuzzlePieces >= 1000 },
  { id: 'size_2000',     cat: 'size',    rarity: 'epic',      icon: 'trophy',   name: 'Giant scale',   desc: 'Complete a puzzle with 2,000+ pieces', target: 2000, progress: statProg('maxPuzzlePieces', 2000), check: (p) => p.stats.maxPuzzlePieces >= 2000 },
  { id: 'size_3000',     cat: 'size',    rarity: 'legendary', icon: 'crown',    name: 'Monumental canvas', desc: 'Complete a puzzle with 3,000+ pieces', target: 3000, progress: statProg('maxPuzzlePieces', 3000), check: (p) => p.stats.maxPuzzlePieces >= 3000 },
  { id: 'size_1000_10',  cat: 'size',    rarity: 'epic',      icon: 'grid',     name: 'Tenfold titan', desc: 'Complete 10 puzzles with 1,000+ pieces each', target: 10, progress: statProg('puzzles1000', 10), check: (p) => (p.stats.puzzles1000 || 0) >= 10 },
  { id: 'size_1000_50',  cat: 'size',    rarity: 'legendary', icon: 'crown',    name: 'Lord of thousands', desc: 'Complete 50 puzzles with 1,000+ pieces each', target: 50, progress: statProg('puzzles1000', 50), check: (p) => (p.stats.puzzles1000 || 0) >= 50 },
  { id: 'size_2000_10',  cat: 'size',    rarity: 'legendary', icon: 'crown',    name: 'Colossus builder', desc: 'Complete 10 puzzles with 2,000+ pieces each', target: 10, progress: statProg('puzzles2000', 10), check: (p) => (p.stats.puzzles2000 || 0) >= 10 },

  // --- Мастерство (mastery) ---
  { id: 'rot_puzzle',       cat: 'mastery', rarity: 'uncommon',  icon: 'rotcw',    name: 'Full spin',            desc: 'Complete a 300+ piece puzzle with piece rotation enabled', target: 1, progress: statProg('rotationPuzzles', 1), check: (p) => p.stats.rotationPuzzles >= 1 },
  { id: 'rot_puzzle_50',    cat: 'mastery', rarity: 'rare',      icon: 'rotcw',    name: 'Spin doctor',          desc: 'Complete 50 puzzles (300+ pieces each) with piece rotation enabled', target: 50, progress: statProg('rotationPuzzles', 50), check: (p) => (p.stats.rotationPuzzles || 0) >= 50 },
  { id: 'flip_puzzle',      cat: 'mastery', rarity: 'uncommon',  icon: 'flip',     name: 'Flip side',            desc: 'Complete a 300+ piece puzzle with piece flipping enabled', target: 1, progress: statProg('flipPuzzles', 1), check: (p) => p.stats.flipPuzzles >= 1 },
  { id: 'flip_puzzle_25',   cat: 'mastery', rarity: 'epic',      icon: 'flip',     name: 'Mirror master',        desc: 'Complete 25 puzzles (300+ pieces each) with piece flipping enabled', target: 25, progress: statProg('flipPuzzles', 25), check: (p) => (p.stats.flipPuzzles || 0) >= 25 },
  { id: 'fair_play',        cat: 'mastery', rarity: 'rare',      icon: 'trophy',   name: 'Fair play',            desc: 'Complete a 300+ piece puzzle with all helpers disabled', target: 1, progress: statProg('fairPlayPuzzles', 1), check: (p) => p.stats.fairPlayPuzzles >= 1 },
  { id: 'fair_play_5',      cat: 'mastery', rarity: 'rare',      icon: 'shield',   name: 'Purest craft',         desc: 'Complete 5 puzzles (300+ pieces each) in Fair play mode', target: 5, progress: statProg('fairPlayPuzzles', 5), check: (p) => p.stats.fairPlayPuzzles >= 5 },
  { id: 'fair_play_25',     cat: 'mastery', rarity: 'epic',      icon: 'shield',   name: 'True craftsman',       desc: 'Complete 25 puzzles (300+ pieces each) in Fair play mode', target: 25, progress: statProg('fairPlayPuzzles', 25), check: (p) => (p.stats.fairPlayPuzzles || 0) >= 25 },
  { id: 'fair_play_100',    cat: 'mastery', rarity: 'legendary', icon: 'crown',    name: 'Saint of Fair play',   desc: 'Complete 100 puzzles (300+ pieces each) in Fair play mode', target: 100, progress: statProg('fairPlayPuzzles', 100), check: (p) => (p.stats.fairPlayPuzzles || 0) >= 100 },
  { id: 'fair_play_500',    cat: 'mastery', rarity: 'epic',      icon: 'crown',    name: 'Unassisted master',    desc: 'Complete a 500+ piece puzzle in Fair play mode', target: 500, progress: statProg('fairPlayMaxPieces', 500), check: (p) => (p.stats.fairPlayMaxPieces || 0) >= 500 },
  { id: 'fair_play_1000',   cat: 'mastery', rarity: 'legendary', icon: 'crown',    name: 'Pure monolith',        desc: 'Complete a 1,000+ piece puzzle in locked Fair play mode', target: 1000, progress: statProg('lockedFairPlayMaxPieces', 1000), check: (p) => (p.stats.lockedFairPlayMaxPieces || 0) >= 1000 },
  { id: 'fair_play_locked', cat: 'mastery', rarity: 'rare',      icon: 'lock',     name: 'Iron will',            desc: 'Complete a 300+ piece puzzle in locked Fair play mode', target: 1, progress: statProg('lockedFairPlayPuzzles', 1), check: (p) => (p.stats.lockedFairPlayPuzzles || 0) >= 1 },
  { id: 'fair_play_rot',    cat: 'mastery', rarity: 'epic',      icon: 'shield',   name: 'True purist',          desc: 'Complete a 300+ piece puzzle in locked Fair play with rotation enabled', target: 1, progress: statProg('lockedFairPlayRotPuzzles', 1), check: (p) => (p.stats.lockedFairPlayRotPuzzles || 0) >= 1 },
  { id: 'fair_play_rot_25', cat: 'mastery', rarity: 'legendary', icon: 'crown',    name: 'Unbreakable vow',      desc: 'Complete 25 puzzles (300+ pieces each) in locked Fair play with rotation enabled', target: 25, progress: statProg('lockedFairPlayRotPuzzles', 25), check: (p) => (p.stats.lockedFairPlayRotPuzzles || 0) >= 25 },
  { id: 'hardcore_trinity', cat: 'mastery', rarity: 'epic',      icon: 'crown',    name: 'Grand trial',          desc: 'Complete a 300+ piece puzzle in locked Fair play with rotation, flipping, and Box mode', target: 1, progress: statProg('hardcoreTrinityPuzzles', 1), check: (p) => (p.stats.hardcoreTrinityPuzzles || 0) >= 1 },
  { id: 'box_complete',     cat: 'mastery', rarity: 'uncommon',  icon: 'box',      name: 'Fresh out of the box', desc: 'Complete a 300+ piece puzzle started in Box mode', target: 1, progress: statProg('boxPuzzles', 1), check: (p) => (p.stats.boxPuzzles || 0) >= 1 },
  { id: 'box_complete_50',  cat: 'mastery', rarity: 'rare',      icon: 'box',      name: 'Warehouse keeper',     desc: 'Complete 50 puzzles (300+ pieces each) started in Box mode', target: 50, progress: statProg('boxPuzzles', 50), check: (p) => (p.stats.boxPuzzles || 0) >= 50 },
  { id: 'zen_complete',     cat: 'mastery', rarity: 'rare',      icon: 'eyeOff',   name: 'Pure zen',             desc: 'Complete a 300+ piece puzzle while in Zen mode', target: 1, progress: statProg('zenPuzzles', 1), check: (p) => (p.stats.zenPuzzles || 0) >= 1 },
  { id: 'zen_complete_50',  cat: 'mastery', rarity: 'epic',      icon: 'eyeOff',   name: 'Enlightened mind',     desc: 'Complete 50 puzzles (300+ pieces each) while in Zen mode', target: 50, progress: statProg('zenPuzzles', 50), check: (p) => (p.stats.zenPuzzles || 0) >= 50 },
  { id: 'video_puzzle',     cat: 'mastery', rarity: 'uncommon',  icon: 'film',     name: 'Living canvas',        desc: 'Complete a 300+ piece animated video puzzle', target: 1, progress: statProg('videoPuzzles', 1), check: (p) => (p.stats.videoPuzzles || 0) >= 1 },
  { id: 'video_puzzle_5',   cat: 'mastery', rarity: 'rare',      icon: 'film',     name: 'Cinema connoisseur',   desc: 'Complete 5 animated video puzzles (300+ pieces each)', target: 5, progress: statProg('videoPuzzles', 5), check: (p) => (p.stats.videoPuzzles || 0) >= 5 },
  { id: 'video_puzzle_25',  cat: 'mastery', rarity: 'epic',      icon: 'film',     name: 'Film festival',        desc: 'Complete 25 animated video puzzles (300+ pieces each)', target: 25, progress: statProg('videoPuzzles', 25), check: (p) => (p.stats.videoPuzzles || 0) >= 25 },
  { id: 'video_puzzle_100', cat: 'mastery', rarity: 'legendary', icon: 'crown',    name: 'Master projectionist', desc: 'Complete 100 animated video puzzles (300+ pieces each)', target: 100, progress: statProg('videoPuzzles', 100), check: (p) => (p.stats.videoPuzzles || 0) >= 100 },
  { id: 'video_fair_play',  cat: 'mastery', rarity: 'epic',      icon: 'film',     name: 'Motion master',        desc: 'Complete a 300+ piece video puzzle in Fair play mode', target: 1, progress: statProg('videoFairPlayPuzzles', 1), check: (p) => (p.stats.videoFairPlayPuzzles || 0) >= 1 },
  { id: 'gallery_pool_1',   cat: 'mastery', rarity: 'uncommon',  icon: 'shuffle',  name: 'Blind draw',           desc: 'Complete a 300+ piece puzzle from a random gallery pool', target: 1, progress: statProg('poolPuzzles', 1), check: (p) => (p.stats.poolPuzzles || 0) >= 1 },
  { id: 'gallery_pool_5',   cat: 'mastery', rarity: 'rare',      icon: 'shuffle',  name: 'Wheel of fortune',     desc: 'Complete 5 puzzles (300+ pieces each) from a random gallery pool', target: 5, progress: statProg('poolPuzzles', 5), check: (p) => (p.stats.poolPuzzles || 0) >= 5 },
  { id: 'gallery_pool_50',  cat: 'mastery', rarity: 'epic',      icon: 'shuffle',  name: 'High stakes roulette', desc: 'Complete 50 puzzles (300+ pieces each) from a random gallery pool', target: 50, progress: statProg('poolPuzzles', 50), check: (p) => (p.stats.poolPuzzles || 0) >= 50 },
  { id: 'strict_snap',      cat: 'mastery', rarity: 'rare',      icon: 'focus',    name: 'Surgeon\'s precision', desc: 'Complete a 300+ piece puzzle with strict snapping (14% or less)', target: 1, progress: statProg('strictSnapPuzzles', 1), check: (p) => (p.stats.strictSnapPuzzles || 0) >= 1 },
  { id: 'no_lock_100',      cat: 'mastery', rarity: 'rare',      icon: 'unlock',   name: 'No safety net',        desc: 'Complete a 300+ piece puzzle with piece locking disabled', target: 1, progress: statProg('noLockPuzzles', 1), check: (p) => (p.stats.noLockPuzzles || 0) >= 1 },
  { id: 'no_multi_100',     cat: 'mastery', rarity: 'rare',      icon: 'mouse',    name: 'One by one',           desc: 'Complete a 300+ piece puzzle with multi-select disabled', target: 1, progress: statProg('noMultiPuzzles', 1), check: (p) => (p.stats.noMultiPuzzles || 0) >= 1 },
  { id: 'chaos_wild_rot',   cat: 'mastery', rarity: 'epic',      icon: 'sparkle',  name: 'Whirlwind',            desc: 'Complete a 300+ piece puzzle with high cut chaos (3+) and rotation', target: 1, progress: statProg('chaosRotPuzzles', 1), check: (p) => (p.stats.chaosRotPuzzles || 0) >= 1 },
  { id: 'chaos_absurd',     cat: 'mastery', rarity: 'epic',      icon: 'sparkle',  name: 'Pure madness',         desc: 'Complete a 300+ piece puzzle with Absurd cut chaos (5.5+)', target: 1, progress: statProg('chaosAbsurdPuzzles', 1), check: (p) => (p.stats.chaosAbsurdPuzzles || 0) >= 1 },
  { id: 'all_cuts',         cat: 'mastery', rarity: 'rare',      icon: 'grid',     name: 'Cut connoisseur',      desc: 'Complete 300+ piece puzzles across 5 different cut styles', target: 5, progress: arrProg('cutStylesCompleted', 5), check: (p) => (p.stats.cutStylesCompleted?.length || 0) >= 5 },
  { id: 'all_cuts_all',     cat: 'mastery', rarity: 'epic',      icon: 'grid',     name: 'Master of all cuts',   desc: 'Complete 300+ piece puzzles across all 8 cut styles', target: 8, progress: arrProg('cutStylesCompleted', 8), check: (p) => (p.stats.cutStylesCompleted?.length || 0) >= 8 },
  { id: 'mystery_1',        cat: 'mastery', rarity: 'uncommon',  icon: 'shuffle',  name: 'Roll the dice',        desc: 'Complete a 300+ piece Mystery Randomizer puzzle', target: 1, progress: statProg('mysteryPuzzles', 1), check: (p) => (p.stats.mysteryPuzzles || 0) >= 1 },
  { id: 'mystery_5',        cat: 'mastery', rarity: 'rare',      icon: 'shuffle',  name: 'Agent of chance',      desc: 'Complete 5 Mystery Randomizer puzzles (300+ pieces each)', target: 5, progress: statProg('mysteryPuzzles', 5), check: (p) => (p.stats.mysteryPuzzles || 0) >= 5 },
  { id: 'mystery_50',       cat: 'mastery', rarity: 'epic',      icon: 'shuffle',  name: 'Child of chaos',       desc: 'Complete 50 Mystery Randomizer puzzles (300+ pieces each)', target: 50, progress: statProg('mysteryPuzzles', 50), check: (p) => (p.stats.mysteryPuzzles || 0) >= 50 },
  { id: 'rot_flip_combo',   cat: 'mastery', rarity: 'epic',      icon: 'layers',   name: 'Full chaos',           desc: 'Complete a 300+ piece puzzle with both rotation and face-down enabled', target: 1, progress: statProg('rotFlipPuzzles', 1), check: (p) => (p.stats.rotFlipPuzzles || 0) >= 1 },
  { id: 'double_sided',     cat: 'mastery', rarity: 'rare',      icon: 'image',    name: 'Two worlds',           desc: 'Complete a 300+ piece double-sided puzzle with a picture on the back', target: 1, progress: statProg('doubleSidedPuzzles', 1), check: (p) => (p.stats.doubleSidedPuzzles || 0) >= 1 },
  { id: 'square_puzzle',    cat: 'mastery', rarity: 'uncommon',  icon: 'frame',    name: 'Strict geometry',      desc: 'Complete a 300+ piece puzzle with square cut', target: 1, progress: statProg('squarePuzzles', 1), check: (p) => p.stats.squarePuzzles >= 1 },
  { id: 'chaos_max',        cat: 'mastery', rarity: 'rare',      icon: 'sparkle',  name: 'Chaos tamer',          desc: 'Complete a 300+ piece puzzle with Insane+ cut chaos (4+)', target: 1, progress: statProg('chaosMaxPuzzles', 1), check: (p) => p.stats.chaosMaxPuzzles >= 1 },
  { id: 'keyboard_only',    cat: 'mastery', rarity: 'rare',      icon: 'keyboard', name: 'Look, no mouse',       desc: 'Complete a 300+ piece puzzle without a single mouse click, scroll, or touch', target: 1, progress: statProg('keyboardOnlyPuzzles', 1), check: (p) => (p.stats.keyboardOnlyPuzzles || 0) >= 1 },
  { id: 'keyboard_only_5',  cat: 'mastery', rarity: 'epic',      icon: 'keyboard', name: 'Mouse is optional',    desc: 'Complete 5 puzzles (300+ pieces each) without a single mouse click, scroll, or touch', target: 5, progress: statProg('keyboardOnlyPuzzles', 5), check: (p) => (p.stats.keyboardOnlyPuzzles || 0) >= 5 },
  { id: 'keyboard_only_25', cat: 'mastery', rarity: 'legendary', icon: 'crown',    name: 'Keyboard ascetic',     desc: 'Complete 25 puzzles (300+ pieces each) without a single mouse click, scroll, or touch', target: 25, progress: statProg('keyboardOnlyPuzzles', 25), check: (p) => (p.stats.keyboardOnlyPuzzles || 0) >= 25 },
  { id: 'keyboard_only_fair', cat: 'mastery', rarity: 'epic',    icon: 'keyboard', name: 'Keyboard virtuoso',    desc: 'Complete a 500+ piece puzzle in Fair play without a single mouse click, scroll, or touch', target: 1, progress: statProg('keyboardOnlyFairPuzzles', 1), check: (p) => (p.stats.keyboardOnlyFairPuzzles || 0) >= 1 },
  { id: 'mono_fair',        cat: 'mastery', rarity: 'epic',      icon: 'color',    name: 'Sea of sameness',      desc: 'Complete a 300+ piece puzzle with 55%+ flat colour areas in Fair play', target: 1, progress: statProg('monoFairPuzzles', 1), check: (p) => (p.stats.monoFairPuzzles || 0) >= 1 },
  { id: 'blank_canvas',     cat: 'mastery', rarity: 'epic',      icon: 'color',    name: 'Blank canvas',         desc: 'Complete a 500+ piece puzzle with 70%+ flat colour areas in locked Fair play', target: 1, progress: statProg('blankCanvasPuzzles', 1), check: (p) => (p.stats.blankCanvasPuzzles || 0) >= 1 },
  { id: 'blank_canvas_1000', cat: 'mastery', rarity: 'legendary', icon: 'crown',   name: 'Absolute void',        desc: 'Complete a 1,000+ piece puzzle with 60%+ flat colour areas in locked Fair play', target: 1, progress: statProg('blankCanvas1000Puzzles', 1), check: (p) => (p.stats.blankCanvas1000Puzzles || 0) >= 1 },
  { id: 'frame_first',      cat: 'mastery', rarity: 'rare',      icon: 'frame',    name: 'Border architect',     desc: 'Assemble the entire outer frame of a 300+ piece puzzle before snapping any inner piece', target: 1, progress: statProg('frameFirstPuzzles', 1), check: (p) => (p.stats.frameFirstPuzzles || 0) >= 1 },
  { id: 'frame_first_5',    cat: 'mastery', rarity: 'epic',      icon: 'frame',    name: 'Master framer',        desc: 'Assemble the outer frame first on 5 puzzles (300+ pieces each)', target: 5, progress: statProg('frameFirstPuzzles', 5), check: (p) => (p.stats.frameFirstPuzzles || 0) >= 5 },
  { id: 'frame_first_25',   cat: 'mastery', rarity: 'legendary', icon: 'crown',    name: 'Grand architect',      desc: 'Assemble the outer frame first on 25 puzzles (300+ pieces each)', target: 25, progress: statProg('frameFirstPuzzles', 25), check: (p) => (p.stats.frameFirstPuzzles || 0) >= 25 },
  { id: 'center_first',     cat: 'mastery', rarity: 'epic',      icon: 'layers',   name: 'Inside out',           desc: 'Assemble the entire inner core of a 300+ piece puzzle before snapping any edge piece', target: 1, progress: statProg('centerFirstPuzzles', 1), check: (p) => (p.stats.centerFirstPuzzles || 0) >= 1 },
  { id: 'center_first_5',   cat: 'mastery', rarity: 'epic',      icon: 'layers',   name: 'Core specialist',      desc: 'Assemble the inner core first on 5 puzzles (300+ pieces each)', target: 5, progress: statProg('centerFirstPuzzles', 5), check: (p) => (p.stats.centerFirstPuzzles || 0) >= 5 },
  { id: 'center_first_25',  cat: 'mastery', rarity: 'legendary', icon: 'crown',    name: 'Heart of the mosaic',  desc: 'Assemble the inner core first on 25 puzzles (300+ pieces each)', target: 25, progress: statProg('centerFirstPuzzles', 25), check: (p) => (p.stats.centerFirstPuzzles || 0) >= 25 },
  { id: 'booru_collector_1', cat: 'mastery', rarity: 'common',   icon: 'download', name: 'Booru explorer',       desc: 'Complete a 300+ piece puzzle from a Booru-verified picture', target: 1, progress: statProg('booruPuzzles', 1), check: (p) => (p.stats.booruPuzzles || 0) >= 1 },
  { id: 'booru_puzzles_100', cat: 'mastery', rarity: 'rare',     icon: 'download', name: 'Booru regular',        desc: 'Complete 100 Booru-verified puzzles (300+ pieces each)', target: 100, progress: statProg('booruPuzzles', 100), check: (p) => (p.stats.booruPuzzles || 0) >= 100 },
  { id: 'booru_puzzles_500', cat: 'mastery', rarity: 'legendary', icon: 'crown',   name: 'Booru archivist',      desc: 'Complete 500 Booru-verified puzzles (300+ pieces each)', target: 500, progress: statProg('booruPuzzles', 500), check: (p) => (p.stats.booruPuzzles || 0) >= 500 },
  { id: 'booru_boards_3',   cat: 'mastery', rarity: 'rare',      icon: 'link',     name: 'Board hopper',         desc: 'Complete 300+ piece puzzles verified on 3 different Booru boards', target: 3, progress: arrProg('booruBoardsCompleted', 3), check: (p) => (p.stats.booruBoardsCompleted?.length || 0) >= 3 },
  { id: 'booru_boards_6',   cat: 'mastery', rarity: 'epic',      icon: 'link',     name: 'Board globetrotter',   desc: 'Complete 300+ piece puzzles verified on 6 different Booru boards', target: 6, progress: arrProg('booruBoardsCompleted', 6), check: (p) => (p.stats.booruBoardsCompleted?.length || 0) >= 6 },
  { id: 'booru_video',      cat: 'mastery', rarity: 'rare',      icon: 'film',     name: 'Booru cinema',         desc: 'Complete a 300+ piece animated video puzzle verified on Booru', target: 1, progress: statProg('booruVideoPuzzles', 1), check: (p) => (p.stats.booruVideoPuzzles || 0) >= 1 },
  { id: 'tables_10',        cat: 'mastery', rarity: 'uncommon',  icon: 'table',    name: 'Perfect order',        desc: 'Create 10 sorting mini-tables', target: 10, progress: statProg('tablesCreated', 10), check: (p) => p.stats.tablesCreated >= 10 },
  { id: 'tables_100',       cat: 'mastery', rarity: 'rare',      icon: 'table',    name: 'Master organizer',     desc: 'Create 100 sorting mini-tables', target: 100, progress: statProg('tablesCreated', 100), check: (p) => (p.stats.tablesCreated || 0) >= 100 },
  { id: 'video_export',     cat: 'mastery', rarity: 'uncommon',  icon: 'film',     name: 'Own director',         desc: 'Export a puzzle assembly video', target: 1, progress: statProg('videosExported', 1), check: (p) => p.stats.videosExported >= 1 },
  { id: 'video_export_10',  cat: 'mastery', rarity: 'rare',      icon: 'film',     name: 'Studio producer',      desc: 'Export 10 puzzle assembly videos', target: 10, progress: statProg('videosExported', 10), check: (p) => (p.stats.videosExported || 0) >= 10 },
  { id: 'rooms_10',         cat: 'mastery', rarity: 'uncommon',  icon: 'plus',     name: 'Personal workshop',    desc: 'Create 10 puzzle rooms', target: 10, progress: statProg('roomsCreated', 10), check: (p) => p.stats.roomsCreated >= 10 },
  { id: 'rooms_100',        cat: 'mastery', rarity: 'rare',      icon: 'plus',     name: 'Grand studio',         desc: 'Create 100 puzzle rooms', target: 100, progress: statProg('roomsCreated', 100), check: (p) => (p.stats.roomsCreated || 0) >= 100 },

  // --- Темп (speed) ---
  { id: 'snap_burst_10',   cat: 'speed',   rarity: 'common',    icon: 'sparkle',  name: 'In the flow',          desc: 'Make 10 snaps within 60 seconds', target: 10, progress: statProg('bestSnapBurst', 10), check: (p) => p.stats.bestSnapBurst >= 10 },
  { id: 'snap_burst_20',   cat: 'speed',   rarity: 'uncommon',  icon: 'sparkle',  name: 'Quick hand',           desc: 'Make 20 snaps within 60 seconds', target: 20, progress: statProg('bestSnapBurst', 20), check: (p) => p.stats.bestSnapBurst >= 20 },
  { id: 'snap_burst_35',   cat: 'speed',   rarity: 'rare',      icon: 'sparkle',  name: 'Unstoppable',          desc: 'Make 35 snaps within 60 seconds', target: 35, progress: statProg('bestSnapBurst', 35), check: (p) => p.stats.bestSnapBurst >= 35 },
  { id: 'snap_burst_50',   cat: 'speed',   rarity: 'epic',      icon: 'sparkle',  name: 'Blur of hands',        desc: 'Make 50 snaps within 60 seconds', target: 50, progress: statProg('bestSnapBurst', 50), check: (p) => p.stats.bestSnapBurst >= 50 },
  { id: 'snaps_day_500',   cat: 'speed',   rarity: 'rare',      icon: 'sparkle',  name: 'Busy table',           desc: 'Make 500 snaps in a single day', target: 500, progress: (p) => [Math.min(500, Math.max(0, ...Object.values(p.stats.daily || {}).map((d) => d.snaps || 0))), 500], check: (p) => Object.values(p.stats.daily || {}).some((d) => (d.snaps || 0) >= 500) },
  { id: 'snaps_day_1500',  cat: 'speed',   rarity: 'epic',      icon: 'sparkle',  name: 'Frenzy day',           desc: 'Make 1,500 snaps in a single day', target: 1500, progress: (p) => [Math.min(1500, Math.max(0, ...Object.values(p.stats.daily || {}).map((d) => d.snaps || 0))), 1500], check: (p) => Object.values(p.stats.daily || {}).some((d) => (d.snaps || 0) >= 1500) },
  { id: 'snaps_day_5000',  cat: 'speed',   rarity: 'legendary', icon: 'crown',    name: 'Click storm',          desc: 'Make 5,000 snaps in a single day', target: 5000, progress: (p) => [Math.min(5000, Math.max(0, ...Object.values(p.stats.daily || {}).map((d) => d.snaps || 0))), 5000], check: (p) => Object.values(p.stats.daily || {}).some((d) => (d.snaps || 0) >= 5000) },
  { id: 'sprint_100',      cat: 'speed',   rarity: 'common',    icon: 'clock',    name: 'Quick sprint',         desc: 'Complete a 100+ piece puzzle in under 8 minutes', target: 1, progress: statProg('sprint100Puzzles', 1), check: (p) => (p.stats.sprint100Puzzles || 0) >= 1 },
  { id: 'sprint_200',      cat: 'speed',   rarity: 'uncommon',  icon: 'clock',    name: 'Brisk pace',           desc: 'Complete a 200+ piece puzzle in under 15 minutes', target: 1, progress: statProg('sprint200Puzzles', 1), check: (p) => (p.stats.sprint200Puzzles || 0) >= 1 },
  { id: 'fast_puzzle',     cat: 'speed',   rarity: 'uncommon',  icon: 'clock',    name: 'Lightning assembly',   desc: 'Complete a 300+ piece puzzle in under 45 minutes', target: 1, progress: statProg('fastPuzzles', 1), check: (p) => p.stats.fastPuzzles >= 1 },
  { id: 'fast_100',        cat: 'speed',   rarity: 'rare',      icon: 'clock',    name: 'Speedrunner',          desc: 'Complete a 300+ piece puzzle in under 25 minutes', target: 1, progress: statProg('fast100Puzzles', 1), check: (p) => (p.stats.fast100Puzzles || 0) >= 1 },
  { id: 'fast_300',        cat: 'speed',   rarity: 'epic',      icon: 'clock',    name: 'Blazing fingers',      desc: 'Complete a 300+ piece puzzle in under 15 minutes', target: 1, progress: statProg('fast300Puzzles', 1), check: (p) => (p.stats.fast300Puzzles || 0) >= 1 },
  { id: 'fast_500',        cat: 'speed',   rarity: 'epic',      icon: 'clock',    name: 'Supersonic',           desc: 'Complete a 500+ piece puzzle in under 45 minutes', target: 1, progress: statProg('fast500Puzzles', 1), check: (p) => (p.stats.fast500Puzzles || 0) >= 1 },
  { id: 'fast_1000',       cat: 'speed',   rarity: 'legendary', icon: 'crown',    name: 'Light speed titan',    desc: 'Complete a 1,000+ piece puzzle in under 2 hours', target: 1, progress: statProg('fast1000Puzzles', 1), check: (p) => (p.stats.fast1000Puzzles || 0) >= 1 },
  { id: 'slow_burn',       cat: 'speed',   rarity: 'uncommon',  icon: 'clock',    name: 'Meditative craft',     desc: 'Spend over 3 hours completing a single 300+ piece puzzle', target: 1, progress: statProg('slowBurnPuzzles', 1), check: (p) => (p.stats.slowBurnPuzzles || 0) >= 1 },
  { id: 'marathon_puzzle', cat: 'speed',   rarity: 'epic',      icon: 'clock',    name: 'Magnum opus',          desc: 'Spend over 10 hours completing a single 1,000+ piece puzzle', target: 1, progress: statProg('marathonPuzzles', 1), check: (p) => (p.stats.marathonPuzzles || 0) >= 1 },

  // --- Компания (social) ---
  { id: 'coop_join',      cat: 'social',  rarity: 'common',    icon: 'users',    name: 'Better together',     desc: 'Play in the same room with another player', target: 2, progress: statProg('maxCoopPlayers', 2), check: (p) => p.stats.maxCoopPlayers >= 2 },
  { id: 'coop_complete',  cat: 'social',  rarity: 'uncommon',  icon: 'users',    name: 'Team victory',        desc: 'Complete a 300+ piece puzzle together with friends', target: 1, progress: statProg('coopPuzzles', 1), check: (p) => p.stats.coopPuzzles >= 1 },
  { id: 'coop_5',         cat: 'social',  rarity: 'rare',      icon: 'users',    name: 'Life of the party',   desc: 'Complete 5 puzzles (300+ pieces each) in multiplayer', target: 5, progress: statProg('coopPuzzles', 5), check: (p) => p.stats.coopPuzzles >= 5 },
  { id: 'coop_25',        cat: 'social',  rarity: 'epic',      icon: 'users',    name: 'Dream team',          desc: 'Complete 25 puzzles (300+ pieces each) in multiplayer', target: 25, progress: statProg('coopPuzzles', 25), check: (p) => (p.stats.coopPuzzles || 0) >= 25 },
  { id: 'coop_100',       cat: 'social',  rarity: 'legendary', icon: 'crown',    name: 'Guild of puzzlers',   desc: 'Complete 100 puzzles (300+ pieces each) in multiplayer', target: 100, progress: statProg('coopPuzzles', 100), check: (p) => (p.stats.coopPuzzles || 0) >= 100 },
  { id: 'coop_snaps_5k',  cat: 'social',  rarity: 'rare',      icon: 'users',    name: 'Helping hands',       desc: 'Make 5,000 snaps in multiplayer rooms', target: 5000, progress: statProg('coopSnaps', 5000), check: (p) => (p.stats.coopSnaps || 0) >= 5000 },
  { id: 'coop_snaps_25k', cat: 'social',  rarity: 'epic',      icon: 'users',    name: 'Co-op legend',        desc: 'Make 25,000 snaps in multiplayer rooms', target: 25000, progress: statProg('coopSnaps', 25000), check: (p) => (p.stats.coopSnaps || 0) >= 25000 },
  { id: 'full_house',     cat: 'social',  rarity: 'epic',      icon: 'users',    name: 'Full house',          desc: 'Have 4 or more players in a room at once', target: 4, progress: statProg('maxCoopPlayers', 4), check: (p) => p.stats.maxCoopPlayers >= 4 },
  { id: 'friend_1',       cat: 'social',  rarity: 'common',    icon: 'users',    name: 'First friend',        desc: 'Add your first friend', target: 1, progress: statProg('friendCount', 1), check: (p) => (p.friends?.length || 0) >= 1 || p.stats.friendCount >= 1 },
  { id: 'friend_5',       cat: 'social',  rarity: 'rare',      icon: 'users',    name: 'Circle of friends',   desc: 'Have 5 friends in your friends list', target: 5, progress: statProg('friendCount', 5), check: (p) => (p.friends?.length || 0) >= 5 || p.stats.friendCount >= 5 },
  { id: 'friend_15',      cat: 'social',  rarity: 'epic',      icon: 'users',    name: 'Social butterfly',    desc: 'Have 15 friends in your friends list', target: 15, progress: statProg('friendCount', 15), check: (p) => (p.friends?.length || 0) >= 15 || p.stats.friendCount >= 15 },

  // --- Праздники и сезоны (seasonal) ---
  { id: 'holiday_winter',     cat: 'seasonal', rarity: 'rare',      icon: 'sparkle',  name: 'Winter magic',     desc: 'Play during Winter Holidays (Dec 20 - Jan 10)', check: (_p, ev) => hasHoliday(ev, 'winter') },
  { id: 'holiday_puzzle_day', cat: 'seasonal', rarity: 'epic',      icon: 'shape',    name: 'World Puzzle Day', desc: 'Play on International Puzzle Day (Jan 28 - 30)', check: (_p, ev) => hasHoliday(ev, 'puzzle_day') },
  { id: 'holiday_valentine',  cat: 'seasonal', rarity: 'rare',      icon: 'heart',    name: 'Heart to heart',   desc: 'Play during Valentine\'s Days (Feb 11 - 16)', check: (_p, ev) => hasHoliday(ev, 'valentine') },
  { id: 'holiday_spring',     cat: 'seasonal', rarity: 'rare',      icon: 'sparkle',  name: 'Spring blossom',   desc: 'Play during Spring Bloom or Easter', check: (_p, ev) => hasHoliday(ev, 'spring') },
  { id: 'holiday_fools',      cat: 'seasonal', rarity: 'epic',      icon: 'shuffle',  secret: true, name: 'Plot twist', desc: 'Snap pieces on April Fools\' Day (Apr 1)', check: (_p, ev) => hasHoliday(ev, 'fools') },
  { id: 'holiday_summer',     cat: 'seasonal', rarity: 'rare',      icon: 'star',     name: 'Endless sun',      desc: 'Play during the Summer Solstice (Jun 19 - 24)', check: (_p, ev) => hasHoliday(ev, 'summer') },
  { id: 'holiday_halloween',  cat: 'seasonal', rarity: 'rare',      icon: 'sparkle',  name: 'Midnight harvest', desc: 'Play during Halloween (Oct 24 - Nov 2)', check: (_p, ev) => hasHoliday(ev, 'halloween') },
  { id: 'holiday_friday13',   cat: 'seasonal', rarity: 'epic',      icon: 'star',     secret: true, name: 'Lucky thirteen', desc: 'Snap pieces on Friday the 13th', check: (_p, ev) => hasHoliday(ev, 'friday13') },
  { id: 'holiday_collector',  cat: 'seasonal', rarity: 'legendary', icon: 'crown',    name: 'Festival spirit',  desc: 'Unlock 3 seasonal holiday achievements', target: 3, progress: (p) => [Math.min(3, holidayCount(p)), 3], check: (p) => holidayCount(p) >= 3 },

  // --- Devices (one tiny string per finished 300+ puzzle, no background tracking) ---
  { id: 'device_windows',    cat: 'devices', rarity: 'common',    icon: 'window',   name: 'Window shopper',     desc: 'Complete a 300+ piece puzzle on Windows', check: (p) => hasDevice(p, 'windows') },
  { id: 'device_mac',        cat: 'devices', rarity: 'common',    icon: 'window',   name: 'Fruit of labour',    desc: 'Complete a 300+ piece puzzle on macOS', check: (p) => hasDevice(p, 'mac') },
  { id: 'device_linux',      cat: 'devices', rarity: 'common',    icon: 'code',     name: 'Penguin power',      desc: 'Complete a 300+ piece puzzle on Linux', check: (p) => hasDevice(p, 'linux') },
  { id: 'device_android',    cat: 'devices', rarity: 'uncommon',  icon: 'pocket',   name: 'Pocket puzzler',     desc: 'Complete a 300+ piece puzzle on a phone or tablet', check: (p) => hasDevice(p, 'android') },
  { id: 'device_android_10', cat: 'devices', rarity: 'rare',      icon: 'pocket',   name: 'Mobile veteran',     desc: 'Complete 10 puzzles (300+ pieces each) on a phone or tablet', target: 10, progress: statProg('androidPuzzles', 10), check: (p) => (p.stats.androidPuzzles || 0) >= 10 },
  { id: 'device_arm',        cat: 'devices', rarity: 'uncommon',  icon: 'sparkle',  name: 'Arm wrestler',       desc: 'Complete a 300+ piece puzzle on an ARM device', check: (p) => hasDevice(p, 'arm') },
  { id: 'device_arm_10',     cat: 'devices', rarity: 'rare',      icon: 'sparkle',  name: 'Silicon native',     desc: 'Complete 10 puzzles (300+ pieces each) on an ARM device', target: 10, progress: statProg('armPuzzles', 10), check: (p) => (p.stats.armPuzzles || 0) >= 10 },
  { id: 'device_2',          cat: 'devices', rarity: 'rare',      icon: 'link',     name: 'Cross-platform',     desc: 'Complete 300+ piece puzzles on 2 different operating systems', target: 2, progress: (p) => [Math.min(2, platformCount(p)), 2], check: (p) => platformCount(p) >= 2 },
  { id: 'device_3',          cat: 'devices', rarity: 'epic',      icon: 'crown',    name: 'Everywhere at once', desc: 'Complete 300+ piece puzzles on 3 different operating systems', target: 3, progress: (p) => [Math.min(3, platformCount(p)), 3], check: (p) => platformCount(p) >= 3 },
  { id: 'device_4',          cat: 'devices', rarity: 'legendary', icon: 'crown',    name: 'Omnipresent',        desc: 'Complete 300+ piece puzzles on all 4 operating systems (Windows, macOS, Linux, Android)', target: 4, progress: (p) => [Math.min(4, platformCount(p)), 4], check: (p) => platformCount(p) >= 4 },

  // --- Art & Scenery (Booru-verified famous painters, fine art, landscapes, architecture & worlds, 300+ pieces) ---
  { id: 'art_puzzles_1',   cat: 'art', rarity: 'common',    icon: 'palette', name: 'First gallery piece',  desc: 'Complete a 300+ piece Booru-verified Art or Scenery puzzle', target: 1, progress: statProg('artPuzzles', 1), check: (p) => (p.stats.artPuzzles || 0) >= 1 },
  { id: 'art_puzzles_10',  cat: 'art', rarity: 'uncommon',  icon: 'palette', name: 'Art patron',           desc: 'Complete 10 Booru-verified Art or Scenery puzzles (300+ pieces each)', target: 10, progress: statProg('artPuzzles', 10), check: (p) => (p.stats.artPuzzles || 0) >= 10 },
  { id: 'art_puzzles_50',  cat: 'art', rarity: 'rare',      icon: 'trophy',  name: 'Museum exhibition',    desc: 'Complete 50 Booru-verified Art or Scenery puzzles (300+ pieces each)', target: 50, progress: statProg('artPuzzles', 50), check: (p) => (p.stats.artPuzzles || 0) >= 50 },
  { id: 'art_puzzles_150', cat: 'art', rarity: 'epic',      icon: 'crown',   name: 'National gallery',     desc: 'Complete 150 Booru-verified Art or Scenery puzzles (300+ pieces each)', target: 150, progress: statProg('artPuzzles', 150), check: (p) => (p.stats.artPuzzles || 0) >= 150 },
  { id: 'art_puzzles_500', cat: 'art', rarity: 'legendary', icon: 'crown',   name: 'World museum',         desc: 'Complete 500 Booru-verified Art or Scenery puzzles (300+ pieces each)', target: 500, progress: statProg('artPuzzles', 500), check: (p) => (p.stats.artPuzzles || 0) >= 500 },
  { id: 'art_1000',        cat: 'art', rarity: 'epic',      icon: 'grid',    name: 'Grand canvas',         desc: 'Complete a 1,000+ piece Booru-verified Art or Scenery puzzle', target: 1000, progress: statProg('artMaxPieces', 1000), check: (p) => (p.stats.artMaxPieces || 0) >= 1000 },
  { id: 'art_1000_10',     cat: 'art', rarity: 'legendary', icon: 'crown',   name: 'Masterwork gallery',   desc: 'Complete 10 Booru-verified Art or Scenery puzzles with 1,000+ pieces each', target: 10, progress: statProg('art1000Puzzles', 10), check: (p) => (p.stats.art1000Puzzles || 0) >= 10 },
  { id: 'art_fair_25',     cat: 'art', rarity: 'legendary', icon: 'shield',  name: 'Pure restoration',     desc: 'Complete 25 Booru-verified Art or Scenery puzzles (300+ pieces each) in Fair play mode', target: 25, progress: statProg('artFairPuzzles', 25), check: (p) => (p.stats.artFairPuzzles || 0) >= 25 },

  // 16 Famous painters, fine-art movements, illustrators & traditional mediums (300+ pieces, Booru-verified)
  { id: 'art_tag_art_davinci',         cat: 'art', rarity: 'rare',     icon: 'palette', name: 'Renaissance genius',  desc: 'Complete a 300+ piece Booru-verified puzzle tagged Leonardo da Vinci, Mona Lisa, or Renaissance', check: (p) => hasArtTag(p, 'art_davinci') },
  { id: 'art_tag_art_vangogh',         cat: 'art', rarity: 'rare',     icon: 'star',    name: 'Starry brushstrokes', desc: 'Complete a 300+ piece Booru-verified puzzle tagged Vincent van Gogh or Starry Night', check: (p) => hasArtTag(p, 'art_vangogh') },
  { id: 'art_tag_art_monet',           cat: 'art', rarity: 'rare',     icon: 'color',   name: 'Water lilies',        desc: 'Complete a 300+ piece Booru-verified puzzle tagged Claude Monet, Renoir, or Impressionism', check: (p) => hasArtTag(p, 'art_monet') },
  { id: 'art_tag_art_hokusai',         cat: 'art', rarity: 'rare',     icon: 'palette', name: 'Ukiyo-e master',      desc: 'Complete a 300+ piece Booru-verified puzzle tagged Hokusai, Hiroshige, or ukiyo-e', check: (p) => hasArtTag(p, 'art_hokusai') },
  { id: 'art_tag_art_mucha',           cat: 'art', rarity: 'rare',     icon: 'sparkle', name: 'Gilded Nouveau',      desc: 'Complete a 300+ piece Booru-verified puzzle tagged Alphonse Mucha, Klimt, or Art Nouveau', check: (p) => hasArtTag(p, 'art_mucha') },
  { id: 'art_tag_art_dali',            cat: 'art', rarity: 'rare',     icon: 'clock',   name: 'Melting time',        desc: 'Complete a 300+ piece Booru-verified puzzle tagged Salvador Dali, Magritte, Escher, or surrealism', check: (p) => hasArtTag(p, 'art_dali') },
  { id: 'art_tag_art_vermeer',         cat: 'art', rarity: 'rare',     icon: 'eye',     name: 'Dutch Golden Age',    desc: 'Complete a 300+ piece Booru-verified puzzle tagged Vermeer, Rembrandt, Baroque, or chiaroscuro', check: (p) => hasArtTag(p, 'art_vermeer') },
  { id: 'art_tag_art_botticelli',      cat: 'art', rarity: 'rare',     icon: 'crown',   name: 'Classical master',    desc: 'Complete a 300+ piece Booru-verified puzzle tagged Botticelli, Michelangelo, Raphael, or Caravaggio', check: (p) => hasArtTag(p, 'art_botticelli') },
  { id: 'art_tag_art_munch',           cat: 'art', rarity: 'rare',     icon: 'sparkle', name: 'Silent scream',       desc: 'Complete a 300+ piece Booru-verified puzzle tagged Edvard Munch, Goya, Schiele, or Expressionism', check: (p) => hasArtTag(p, 'art_munch') },
  { id: 'art_tag_art_picasso',         cat: 'art', rarity: 'rare',     icon: 'grid',    name: 'Modernist vision',    desc: 'Complete a 300+ piece Booru-verified puzzle tagged Picasso, Kandinsky, Mondrian, cubism, or abstract art', check: (p) => hasArtTag(p, 'art_picasso') },
  { id: 'art_tag_art_beksinski',       cat: 'art', rarity: 'rare',     icon: 'sparkle', name: 'Nightmare gallery',   desc: 'Complete a 300+ piece Booru-verified puzzle tagged Beksinski, Giger, Bosch, or dark fantasy', check: (p) => hasArtTag(p, 'art_beksinski') },
  { id: 'art_tag_art_romantic',        cat: 'art', rarity: 'rare',     icon: 'color',   name: 'Storm and sublime',   desc: 'Complete a 300+ piece Booru-verified puzzle tagged Aivazovsky, Friedrich, Turner, or seascape', check: (p) => hasArtTag(p, 'art_romantic') },
  { id: 'art_tag_art_ghibli',          cat: 'art', rarity: 'uncommon', icon: 'film',    name: 'Animated skies',      desc: 'Complete a 300+ piece Booru-verified puzzle tagged Studio Ghibli, Miyazaki, or Makoto Shinkai', check: (p) => hasArtTag(p, 'art_ghibli') },
  { id: 'art_tag_art_digital_masters', cat: 'art', rarity: 'uncommon', icon: 'palette', name: 'Digital virtuoso',    desc: 'Complete a 300+ piece Booru-verified puzzle by a renowned digital illustrator (WLOP, Guweiz, Kuvshinov, Stalenhag, etc.)', check: (p) => hasArtTag(p, 'art_digital_masters') },
  { id: 'art_tag_art_traditional',     cat: 'art', rarity: 'common',   icon: 'palette', name: 'Brush and canvas',    desc: 'Complete a 300+ piece Booru-verified puzzle tagged oil painting, watercolor, gouache, or traditional media', check: (p) => hasArtTag(p, 'art_traditional') },
  { id: 'art_tag_art_stained_glass',   cat: 'art', rarity: 'rare',     icon: 'color',   name: 'Cathedral light',     desc: 'Complete a 300+ piece Booru-verified puzzle tagged stained glass, mosaic, tapestry, or gold leaf', check: (p) => hasArtTag(p, 'art_stained_glass') },

  // 16 Nature & landscapes (300+ pieces, Booru-verified)
  { id: 'art_tag_sc_landscape',        cat: 'art', rarity: 'common',   icon: 'map',     name: 'Open horizon',        desc: 'Complete a 300+ piece Booru-verified puzzle tagged scenery, landscape, or no humans', check: (p) => hasArtTag(p, 'sc_landscape') },
  { id: 'art_tag_sc_mountains',        cat: 'art', rarity: 'common',   icon: 'map',     name: 'Peak expedition',     desc: 'Complete a 300+ piece Booru-verified puzzle tagged mountains, cliffs, canyon, or Mount Fuji', check: (p) => hasArtTag(p, 'sc_mountains') },
  { id: 'art_tag_sc_forest',           cat: 'art', rarity: 'common',   icon: 'map',     name: 'Into the woods',      desc: 'Complete a 300+ piece Booru-verified puzzle tagged forest, jungle, bamboo forest, or sunbeams', check: (p) => hasArtTag(p, 'sc_forest') },
  { id: 'art_tag_sc_ocean',            cat: 'art', rarity: 'common',   icon: 'color',   name: 'Endless tide',        desc: 'Complete a 300+ piece Booru-verified puzzle tagged ocean, waves, beach, lighthouse, or island', check: (p) => hasArtTag(p, 'sc_ocean') },
  { id: 'art_tag_sc_river_lake',       cat: 'art', rarity: 'common',   icon: 'color',   name: 'Still waters',        desc: 'Complete a 300+ piece Booru-verified puzzle tagged river, lake, waterfall, or water reflection', check: (p) => hasArtTag(p, 'sc_river_lake') },
  { id: 'art_tag_sc_flowers',          cat: 'art', rarity: 'common',   icon: 'sparkle', name: 'Botanical garden',    desc: 'Complete a 300+ piece Booru-verified puzzle tagged flower field, sakura, lotus, wisteria, or roses', check: (p) => hasArtTag(p, 'sc_flowers') },
  { id: 'art_tag_sc_desert',           cat: 'art', rarity: 'uncommon', icon: 'star',    name: 'Shifting sands',      desc: 'Complete a 300+ piece Booru-verified puzzle tagged desert, sand dunes, oasis, or pyramid', check: (p) => hasArtTag(p, 'sc_desert') },
  { id: 'art_tag_sc_snow_ice',         cat: 'art', rarity: 'common',   icon: 'sparkle', name: 'Frozen expanse',      desc: 'Complete a 300+ piece Booru-verified puzzle tagged snow, winter, glacier, or aurora', check: (p) => hasArtTag(p, 'sc_snow_ice') },
  { id: 'art_tag_sc_autumn',           cat: 'art', rarity: 'common',   icon: 'color',   name: 'Golden fall',         desc: 'Complete a 300+ piece Booru-verified puzzle tagged autumn, maple leaves, or falling leaves', check: (p) => hasArtTag(p, 'sc_autumn') },
  { id: 'art_tag_sc_spring_meadow',    cat: 'art', rarity: 'common',   icon: 'map',     name: 'Green hills',         desc: 'Complete a 300+ piece Booru-verified puzzle tagged meadow, grassland, rolling hills, or spring', check: (p) => hasArtTag(p, 'sc_spring_meadow') },
  { id: 'art_tag_sc_sky_clouds',       cat: 'art', rarity: 'common',   icon: 'star',    name: 'Cloud watcher',       desc: 'Complete a 300+ piece Booru-verified puzzle tagged cumulonimbus, cloudy sky, rainbow, or god rays', check: (p) => hasArtTag(p, 'sc_sky_clouds') },
  { id: 'art_tag_sc_sunset_dawn',      cat: 'art', rarity: 'common',   icon: 'star',    name: 'Golden hour',         desc: 'Complete a 300+ piece Booru-verified puzzle tagged sunset, sunrise, twilight, or golden hour', check: (p) => hasArtTag(p, 'sc_sunset_dawn') },
  { id: 'art_tag_sc_night_stars',      cat: 'art', rarity: 'common',   icon: 'star',    name: 'Stargazer',           desc: 'Complete a 300+ piece Booru-verified puzzle tagged starry sky, Milky Way, moon, or fireflies', check: (p) => hasArtTag(p, 'sc_night_stars') },
  { id: 'art_tag_sc_rain_storm',       cat: 'art', rarity: 'common',   icon: 'color',   name: 'Petrichor',           desc: 'Complete a 300+ piece Booru-verified puzzle tagged rain, thunderstorm, lightning, fog, or mist', check: (p) => hasArtTag(p, 'sc_rain_storm') },
  { id: 'art_tag_sc_cave_crystal',     cat: 'art', rarity: 'uncommon', icon: 'sparkle', name: 'Crystal cavern',      desc: 'Complete a 300+ piece Booru-verified puzzle tagged cave, crystals, glowing mushrooms, or underground', check: (p) => hasArtTag(p, 'sc_cave_crystal') },
  { id: 'art_tag_sc_space_cosmos',     cat: 'art', rarity: 'uncommon', icon: 'star',    name: 'Cosmic voyage',       desc: 'Complete a 300+ piece Booru-verified puzzle tagged outer space, nebula, galaxy, or planets', check: (p) => hasArtTag(p, 'sc_space_cosmos') },

  // 14 Architecture, cities, worlds & genres (300+ pieces, Booru-verified)
  { id: 'art_tag_sc_cityscape',        cat: 'art', rarity: 'common',   icon: 'window',  name: 'Urban skyline',       desc: 'Complete a 300+ piece Booru-verified puzzle tagged cityscape, skyline, street, or bridge', check: (p) => hasArtTag(p, 'sc_cityscape') },
  { id: 'art_tag_sc_cyberpunk_city',   cat: 'art', rarity: 'uncommon', icon: 'code',    name: 'Neon future',         desc: 'Complete a 300+ piece Booru-verified puzzle tagged cyberpunk, neon lights, futuristic, or megastructure', check: (p) => hasArtTag(p, 'sc_cyberpunk_city') },
  { id: 'art_tag_sc_castle_ruins',     cat: 'art', rarity: 'uncommon', icon: 'crown',   name: 'Stones of history',   desc: 'Complete a 300+ piece Booru-verified puzzle tagged castle, cathedral, gothic architecture, or ruins', check: (p) => hasArtTag(p, 'sc_castle_ruins') },
  { id: 'art_tag_sc_japanese_arch',    cat: 'art', rarity: 'uncommon', icon: 'map',     name: 'Red torii',           desc: 'Complete a 300+ piece Booru-verified puzzle tagged shrine, torii, pagoda, or traditional Japan', check: (p) => hasArtTag(p, 'sc_japanese_arch') },
  { id: 'art_tag_sc_european_town',    cat: 'art', rarity: 'uncommon', icon: 'window',  name: 'Old quarter',         desc: 'Complete a 300+ piece Booru-verified puzzle tagged European architecture, village, canal, or windmill', check: (p) => hasArtTag(p, 'sc_european_town') },
  { id: 'art_tag_sc_library_study',    cat: 'art', rarity: 'common',   icon: 'window',  name: 'Quiet sanctuary',     desc: 'Complete a 300+ piece Booru-verified puzzle tagged library, bookshelf, fireplace, cafe, or atelier', check: (p) => hasArtTag(p, 'sc_library_study') },
  { id: 'art_tag_sc_trains_vehicles',  cat: 'art', rarity: 'uncommon', icon: 'map',     name: 'All aboard',          desc: 'Complete a 300+ piece Booru-verified puzzle tagged train, sailing ship, airship, or hot air balloon', check: (p) => hasArtTag(p, 'sc_trains_vehicles') },
  { id: 'art_tag_sc_steampunk',        cat: 'art', rarity: 'rare',     icon: 'sliders', name: 'Brass and steam',     desc: 'Complete a 300+ piece Booru-verified puzzle tagged steampunk, gears, clockwork, or industrial', check: (p) => hasArtTag(p, 'sc_steampunk') },
  { id: 'art_tag_sc_fantasy_world',    cat: 'art', rarity: 'uncommon', icon: 'sparkle', name: 'Floating realms',     desc: 'Complete a 300+ piece Booru-verified puzzle tagged floating island, magic circle, portal, or world tree', check: (p) => hasArtTag(p, 'sc_fantasy_world') },
  { id: 'art_tag_sc_postapoc',         cat: 'art', rarity: 'uncommon', icon: 'map',     name: 'Reclaimed by nature', desc: 'Complete a 300+ piece Booru-verified puzzle tagged post-apocalyptic, overgrown, or abandoned ruins', check: (p) => hasArtTag(p, 'sc_postapoc') },
  { id: 'art_tag_sc_festival_fireworks', cat: 'art', rarity: 'uncommon', icon: 'sparkle', name: 'Night of lights',   desc: 'Complete a 300+ piece Booru-verified puzzle tagged fireworks, festival, sky lanterns, or campfire', check: (p) => hasArtTag(p, 'sc_festival_fireworks') },
  { id: 'art_tag_sc_mecha_robots',     cat: 'art', rarity: 'uncommon', icon: 'code',    name: 'Steel colossus',      desc: 'Complete a 300+ piece Booru-verified puzzle tagged mecha, giant robot, hangar, or starship', check: (p) => hasArtTag(p, 'sc_mecha_robots') },
  { id: 'art_tag_sc_still_life_food',  cat: 'art', rarity: 'common',   icon: 'star',    name: 'Feast for the eyes',  desc: 'Complete a 300+ piece Booru-verified puzzle tagged still life, food, dessert, coffee, or tea', check: (p) => hasArtTag(p, 'sc_still_life_food') },
  { id: 'art_tag_sc_music_art',        cat: 'art', rarity: 'uncommon', icon: 'palette', name: 'Symphony of color',   desc: 'Complete a 300+ piece Booru-verified puzzle tagged piano, violin, guitar, easel, or concert', check: (p) => hasArtTag(p, 'sc_music_art') },

  // 14 Wildlife, subjects & graphic art styles (300+ pieces, Booru-verified)
  { id: 'art_tag_sc_cats',             cat: 'art', rarity: 'common',   icon: 'heart',   name: 'Feline grace',        desc: 'Complete a 300+ piece Booru-verified puzzle tagged cat, kitten, tiger, lion, or snow leopard', check: (p) => hasArtTag(p, 'sc_cats') },
  { id: 'art_tag_sc_dogs_wolves',      cat: 'art', rarity: 'common',   icon: 'heart',   name: 'Loyal companions',    desc: 'Complete a 300+ piece Booru-verified puzzle tagged dog, shiba inu, wolf, or fox', check: (p) => hasArtTag(p, 'sc_dogs_wolves') },
  { id: 'art_tag_sc_birds',            cat: 'art', rarity: 'common',   icon: 'sparkle', name: 'Feathered flight',    desc: 'Complete a 300+ piece Booru-verified puzzle tagged bird, owl, raven, eagle, swan, or crane', check: (p) => hasArtTag(p, 'sc_birds') },
  { id: 'art_tag_sc_marine_life',      cat: 'art', rarity: 'uncommon', icon: 'color',   name: 'Ocean wonders',       desc: 'Complete a 300+ piece Booru-verified puzzle tagged whale, koi, jellyfish, dolphin, or sea turtle', check: (p) => hasArtTag(p, 'sc_marine_life') },
  { id: 'art_tag_sc_deer_horses',      cat: 'art', rarity: 'common',   icon: 'map',     name: 'Woodland spirits',    desc: 'Complete a 300+ piece Booru-verified puzzle tagged deer, horse, rabbit, panda, or otter', check: (p) => hasArtTag(p, 'sc_deer_horses') },
  { id: 'art_tag_sc_butterflies',      cat: 'art', rarity: 'common',   icon: 'sparkle', name: 'Delicate wings',      desc: 'Complete a 300+ piece Booru-verified puzzle tagged butterfly, moth, dragonfly, or firefly', check: (p) => hasArtTag(p, 'sc_butterflies') },
  { id: 'art_tag_sc_dragons_myth',     cat: 'art', rarity: 'uncommon', icon: 'crown',   name: 'Mythic bestiary',     desc: 'Complete a 300+ piece Booru-verified puzzle tagged dragon, phoenix, griffin, or leviathan', check: (p) => hasArtTag(p, 'sc_dragons_myth') },
  { id: 'art_tag_sc_portrait',         cat: 'art', rarity: 'common',   icon: 'user',    name: 'Portrait study',      desc: 'Complete a 300+ piece Booru-verified puzzle tagged portrait, close-up, or profile', check: (p) => hasArtTag(p, 'sc_portrait') },
  { id: 'art_tag_sc_monochrome',       cat: 'art', rarity: 'uncommon', icon: 'color',   name: 'Ink and shadow',      desc: 'Complete a 300+ piece Booru-verified puzzle tagged monochrome, greyscale, lineart, sumi-e, or engraving', check: (p) => hasArtTag(p, 'sc_monochrome') },
  { id: 'art_tag_sc_pixel_retro',      cat: 'art', rarity: 'uncommon', icon: 'grid',    name: 'Pixels and nostalgia', desc: 'Complete a 300+ piece Booru-verified puzzle tagged pixel art, retro artstyle, vaporwave, or isometric', check: (p) => hasArtTag(p, 'sc_pixel_retro') },
  { id: 'art_tag_sc_chibi_cute',       cat: 'art', rarity: 'common',   icon: 'heart',   name: 'Storybook charm',     desc: 'Complete a 300+ piece Booru-verified puzzle tagged chibi, kawaii, pastel colors, or storybook', check: (p) => hasArtTag(p, 'sc_chibi_cute') },
  { id: 'art_tag_sc_horror_gothic',    cat: 'art', rarity: 'uncommon', icon: 'sparkle', name: 'Gothic shadows',      desc: 'Complete a 300+ piece Booru-verified puzzle tagged horror, gothic, graveyard, blood moon, or eclipse', check: (p) => hasArtTag(p, 'sc_horror_gothic') },
  { id: 'art_tag_sc_warrior_knight',   cat: 'art', rarity: 'uncommon', icon: 'shield',  name: 'Blade and armor',     desc: 'Complete a 300+ piece Booru-verified puzzle tagged knight, samurai, armor, sword, or medieval', check: (p) => hasArtTag(p, 'sc_warrior_knight') },
  { id: 'art_tag_sc_maps_books',       cat: 'art', rarity: 'rare',     icon: 'map',     name: 'Cartographer\'s desk', desc: 'Complete a 300+ piece Booru-verified puzzle tagged world map, compass, tarot, alchemy, or astrolabe', check: (p) => hasArtTag(p, 'sc_maps_books') },

  // 15 Art & Scenery Multi-Tag Combos (both groups on the same 300+ piece Booru-verified puzzle)
  { id: 'art_combo_sunset_ocean',          cat: 'art', rarity: 'rare', icon: 'star',    name: 'Golden horizon',      desc: 'Complete a 300+ piece Booru-verified puzzle with both sunset/dawn and ocean tags', check: (p) => hasArtCombo(p, 'sunset_ocean') },
  { id: 'art_combo_night_mountains',       cat: 'art', rarity: 'rare', icon: 'star',    name: 'Alpine cosmos',       desc: 'Complete a 300+ piece Booru-verified puzzle with both starry night and mountains tags', check: (p) => hasArtCombo(p, 'night_mountains') },
  { id: 'art_combo_rain_cyberpunk',        cat: 'art', rarity: 'rare', icon: 'code',    name: 'Neon rain',           desc: 'Complete a 300+ piece Booru-verified puzzle with both rain/storm and cyberpunk tags', check: (p) => hasArtCombo(p, 'rain_cyberpunk') },
  { id: 'art_combo_sakura_shrine',         cat: 'art', rarity: 'rare', icon: 'sparkle', name: 'Blossom sanctuary',   desc: 'Complete a 300+ piece Booru-verified puzzle with both flowers/sakura and Japanese shrine tags', check: (p) => hasArtCombo(p, 'sakura_shrine') },
  { id: 'art_combo_snow_castle',           cat: 'art', rarity: 'rare', icon: 'crown',   name: 'Winter citadel',      desc: 'Complete a 300+ piece Booru-verified puzzle with both snow/ice and castle/ruins tags', check: (p) => hasArtCombo(p, 'snow_castle') },
  { id: 'art_combo_autumn_forest',         cat: 'art', rarity: 'rare', icon: 'color',   name: 'Amber canopy',        desc: 'Complete a 300+ piece Booru-verified puzzle with both autumn and forest tags', check: (p) => hasArtCombo(p, 'autumn_forest') },
  { id: 'art_combo_traditional_landscape', cat: 'art', rarity: 'rare', icon: 'palette', name: 'Gallery masterpiece', desc: 'Complete a 300+ piece Booru-verified puzzle with both traditional painting and landscape tags', check: (p) => hasArtCombo(p, 'traditional_landscape') },
  { id: 'art_combo_monochrome_city',       cat: 'art', rarity: 'rare', icon: 'window',  name: 'Noir metropolis',     desc: 'Complete a 300+ piece Booru-verified puzzle with both monochrome/ink and cityscape tags', check: (p) => hasArtCombo(p, 'monochrome_city') },
  { id: 'art_combo_cat_cozy',              cat: 'art', rarity: 'rare', icon: 'heart',   name: 'Fireside purr',       desc: 'Complete a 300+ piece Booru-verified puzzle with both cat and cozy library/room tags', check: (p) => hasArtCombo(p, 'cat_cozy') },
  { id: 'art_combo_whale_sky',             cat: 'art', rarity: 'epic', icon: 'color',   name: 'Sky whale',           desc: 'Complete a 300+ piece Booru-verified puzzle with both marine life and sky/clouds tags', check: (p) => hasArtCombo(p, 'whale_sky') },
  { id: 'art_combo_fireworks_night',       cat: 'art', rarity: 'rare', icon: 'sparkle', name: 'Summer sparkles',     desc: 'Complete a 300+ piece Booru-verified puzzle with both fireworks/festival and night sky tags', check: (p) => hasArtCombo(p, 'fireworks_night') },
  { id: 'art_combo_fantasy_ruins',         cat: 'art', rarity: 'rare', icon: 'sparkle', name: 'Forgotten kingdom',   desc: 'Complete a 300+ piece Booru-verified puzzle with both fantasy world and castle/ruins tags', check: (p) => hasArtCombo(p, 'fantasy_ruins') },
  { id: 'art_combo_train_sunset',          cat: 'art', rarity: 'rare', icon: 'map',     name: 'Last train home',     desc: 'Complete a 300+ piece Booru-verified puzzle with both train/vehicle and sunset tags', check: (p) => hasArtCombo(p, 'train_sunset') },
  { id: 'art_combo_dragon_mountain',       cat: 'art', rarity: 'rare', icon: 'crown',   name: 'Dragon\'s peak',      desc: 'Complete a 300+ piece Booru-verified puzzle with both dragon and mountains tags', check: (p) => hasArtCombo(p, 'dragon_mountain') },
  { id: 'art_combo_ukiyoe_ocean',          cat: 'art', rarity: 'epic', icon: 'palette', name: 'The great wave',      desc: 'Complete a 300+ piece Booru-verified puzzle with both Hokusai/ukiyo-e and ocean tags', check: (p) => hasArtCombo(p, 'ukiyoe_ocean') },

  // Art & Scenery Collector Milestones
  { id: 'art_masters_3',   cat: 'art', rarity: 'rare',      icon: 'palette', name: 'Art student',         desc: 'Unlock 3 different famous painter or art style achievements', target: 3, progress: (p) => [Math.min(3, artMasterCount(p)), 3], check: (p) => artMasterCount(p) >= 3 },
  { id: 'art_masters_8',   cat: 'art', rarity: 'epic',      icon: 'trophy',  name: 'Art historian',       desc: 'Unlock 8 different famous painter or art style achievements', target: 8, progress: (p) => [Math.min(8, artMasterCount(p)), 8], check: (p) => artMasterCount(p) >= 8 },
  { id: 'art_masters_all', cat: 'art', rarity: 'legendary', icon: 'crown',   name: 'Grand Louvre',        desc: 'Unlock all 16 famous painter and art style achievements', target: 16, progress: (p) => [Math.min(16, artMasterCount(p)), 16], check: (p) => artMasterCount(p) >= 16 },
  { id: 'art_combo_5',     cat: 'art', rarity: 'rare',      icon: 'trophy',  name: 'Scenic composer',     desc: 'Unlock 5 different Art & Scenery combo achievements', target: 5, progress: (p) => [Math.min(5, artComboCount(p)), 5], check: (p) => artComboCount(p) >= 5 },
  { id: 'art_combo_all',   cat: 'art', rarity: 'legendary', icon: 'crown',   name: 'Master of vistas',    desc: 'Unlock all 15 Art & Scenery combo achievements', target: 15, progress: (p) => [Math.min(15, artComboCount(p)), 15], check: (p) => artComboCount(p) >= 15 },
  { id: 'art_tag_5',       cat: 'art', rarity: 'uncommon',  icon: 'palette', name: 'Gallery visitor',     desc: 'Unlock 5 different Art & Scenery tag achievements', target: 5, progress: (p) => [Math.min(5, artTagCount(p)), 5], check: (p) => artTagCount(p) >= 5 },
  { id: 'art_tag_15',      cat: 'art', rarity: 'rare',      icon: 'trophy',  name: 'World traveler',      desc: 'Unlock 15 different Art & Scenery tag achievements', target: 15, progress: (p) => [Math.min(15, artTagCount(p)), 15], check: (p) => artTagCount(p) >= 15 },
  { id: 'art_tag_30',      cat: 'art', rarity: 'epic',      icon: 'trophy',  name: 'Atlas of beauty',     desc: 'Unlock 30 different Art & Scenery tag achievements', target: 30, progress: (p) => [Math.min(30, artTagCount(p)), 30], check: (p) => artTagCount(p) >= 30 },
  { id: 'art_tag_45',      cat: 'art', rarity: 'epic',      icon: 'crown',   name: 'Curator of worlds',   desc: 'Unlock 45 different Art & Scenery tag achievements', target: 45, progress: (p) => [Math.min(45, artTagCount(p)), 45], check: (p) => artTagCount(p) >= 45 },
  { id: 'art_tag_all',     cat: 'art', rarity: 'legendary', icon: 'crown',   name: 'Museum of everything', desc: 'Unlock all 60 Art & Scenery tag achievements', target: 60, progress: (p) => [Math.min(60, artTagCount(p)), 60], check: (p) => artTagCount(p) >= 60 },

  // --- After Dark (Booru-verified NSFW & tag challenges, 300+ pieces minimum) ---
  { id: 'ad_first_nsfw',        cat: 'after_dark', rarity: 'common',    icon: 'heart',    name: 'After dark',            desc: 'Complete a 300+ piece Booru-verified NSFW puzzle', target: 1, progress: statProg('adNsfwPuzzles', 1), check: (p) => (p.stats.adNsfwPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_10',           cat: 'after_dark', rarity: 'uncommon',  icon: 'heart',    name: 'Velvet collection',     desc: 'Complete 10 Booru-verified NSFW puzzles (300+ pieces each)', target: 10, progress: statProg('adNsfwPuzzles', 10), check: (p) => (p.stats.adNsfwPuzzles || 0) >= 10 },
  { id: 'ad_nsfw_25',           cat: 'after_dark', rarity: 'rare',      icon: 'crown',    name: 'Curator of desire',     desc: 'Complete 25 Booru-verified NSFW puzzles (300+ pieces each)', target: 25, progress: statProg('adNsfwPuzzles', 25), check: (p) => (p.stats.adNsfwPuzzles || 0) >= 25 },
  { id: 'ad_nsfw_50',           cat: 'after_dark', rarity: 'rare',      icon: 'crown',    name: 'Velvet vault',          desc: 'Complete 50 Booru-verified NSFW puzzles (300+ pieces each)', target: 50, progress: statProg('adNsfwPuzzles', 50), check: (p) => (p.stats.adNsfwPuzzles || 0) >= 50 },
  { id: 'ad_nsfw_100',          cat: 'after_dark', rarity: 'epic',      icon: 'crown',    name: 'Hall of temptation',    desc: 'Complete 100 Booru-verified NSFW puzzles (300+ pieces each)', target: 100, progress: statProg('adNsfwPuzzles', 100), check: (p) => (p.stats.adNsfwPuzzles || 0) >= 100 },
  { id: 'ad_nsfw_250',          cat: 'after_dark', rarity: 'legendary', icon: 'crown',    name: 'Velvet empire',         desc: 'Complete 250 Booru-verified NSFW puzzles (300+ pieces each)', target: 250, progress: statProg('adNsfwPuzzles', 250), check: (p) => (p.stats.adNsfwPuzzles || 0) >= 250 },
  { id: 'ad_nsfw_500',          cat: 'after_dark', rarity: 'legendary', icon: 'crown',    name: 'Sovereign of desire',   desc: 'Complete 500 Booru-verified NSFW puzzles (300+ pieces each)', target: 500, progress: statProg('adNsfwPuzzles', 500), check: (p) => (p.stats.adNsfwPuzzles || 0) >= 500 },
  { id: 'ad_nsfw_1000_count',   cat: 'after_dark', rarity: 'legendary', icon: 'crown',    name: 'Thousand sins',         desc: 'Complete 1,000 Booru-verified NSFW puzzles (300+ pieces each)', target: 1000, progress: statProg('adNsfwPuzzles', 1000), check: (p) => (p.stats.adNsfwPuzzles || 0) >= 1000 },
  { id: 'ad_nsfw_300',          cat: 'after_dark', rarity: 'rare',      icon: 'grid',     name: 'Long night',            desc: 'Complete a 500+ piece Booru-verified NSFW puzzle', target: 500, progress: statProg('adNsfwMaxPieces', 500), check: (p) => (p.stats.adNsfwMaxPieces || 0) >= 500 },
  { id: 'ad_nsfw_1000',         cat: 'after_dark', rarity: 'epic',      icon: 'crown',    name: 'Obsession',             desc: 'Complete a 1,000+ piece Booru-verified NSFW puzzle', target: 1000, progress: statProg('adNsfwMaxPieces', 1000), check: (p) => (p.stats.adNsfwMaxPieces || 0) >= 1000 },
  { id: 'ad_nsfw_1000_10',      cat: 'after_dark', rarity: 'legendary', icon: 'crown',    name: 'Endless obsession',     desc: 'Complete 10 Booru-verified NSFW puzzles with 1,000+ pieces each', target: 10, progress: statProg('adNsfw1000Puzzles', 10), check: (p) => (p.stats.adNsfw1000Puzzles || 0) >= 10 },
  { id: 'ad_nsfw_500_fair',     cat: 'after_dark', rarity: 'epic',      icon: 'shield',   name: 'Unwavering focus',      desc: 'Complete a 500+ piece Booru-verified NSFW puzzle in Fair play mode', target: 1, progress: statProg('adNsfwFair500Puzzles', 1), check: (p) => (p.stats.adNsfwFair500Puzzles || 0) >= 1 },
  { id: 'ad_nsfw_fair_25',      cat: 'after_dark', rarity: 'legendary', icon: 'shield',   name: 'Pure temptation',       desc: 'Complete 25 Booru-verified NSFW puzzles (300+ pieces each) in Fair play mode', target: 25, progress: statProg('adNsfwFair150Puzzles', 25), check: (p) => (p.stats.adNsfwFair150Puzzles || 0) >= 25 },
  { id: 'ad_nsfw_locked_rot',   cat: 'after_dark', rarity: 'epic',      icon: 'lock',     name: 'Iron restraint',        desc: 'Complete a 300+ piece Booru-verified NSFW puzzle in locked Fair play with rotation', target: 1, progress: statProg('adNsfwLockedRotPuzzles', 1), check: (p) => (p.stats.adNsfwLockedRotPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_video',        cat: 'after_dark', rarity: 'rare',      icon: 'film',     name: 'Private screening',     desc: 'Complete a 300+ piece Booru-verified NSFW video puzzle', target: 1, progress: statProg('adNsfwVideoPuzzles', 1), check: (p) => (p.stats.adNsfwVideoPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_video_5',      cat: 'after_dark', rarity: 'epic',      icon: 'film',     name: 'VIP theater',           desc: 'Complete 5 Booru-verified NSFW video puzzles (300+ pieces each)', target: 5, progress: statProg('adNsfwVideoPuzzles', 5), check: (p) => (p.stats.adNsfwVideoPuzzles || 0) >= 5 },
  { id: 'ad_nsfw_video_25',     cat: 'after_dark', rarity: 'legendary', icon: 'film',     name: 'Midnight cinema',       desc: 'Complete 25 Booru-verified NSFW video puzzles (300+ pieces each)', target: 25, progress: statProg('adNsfwVideoPuzzles', 25), check: (p) => (p.stats.adNsfwVideoPuzzles || 0) >= 25 },
  { id: 'ad_nsfw_boards_3',     cat: 'after_dark', rarity: 'rare',      icon: 'link',     name: 'Connoisseur of boards', desc: 'Complete 300+ piece Booru-verified NSFW puzzles from 3 different Booru boards', target: 3, progress: arrProg('adNsfwBoardsCompleted', 3), check: (p) => (p.stats.adNsfwBoardsCompleted?.length || 0) >= 3 },
  { id: 'ad_nsfw_box',          cat: 'after_dark', rarity: 'uncommon',  icon: 'box',      name: 'Pandora\'s box',        desc: 'Complete a 300+ piece Booru-verified NSFW puzzle started in Box mode', target: 1, progress: statProg('adNsfwBoxPuzzles', 1), check: (p) => (p.stats.adNsfwBoxPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_flip',         cat: 'after_dark', rarity: 'rare',      icon: 'flip',     name: 'Hidden underneath',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with piece flipping enabled', target: 1, progress: statProg('adNsfwFlipPuzzles', 1), check: (p) => (p.stats.adNsfwFlipPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_double',       cat: 'after_dark', rarity: 'rare',      icon: 'image',    name: 'Double pleasure',       desc: 'Complete a 300+ piece double-sided Booru-verified NSFW puzzle', target: 1, progress: statProg('adNsfwDoublePuzzles', 1), check: (p) => (p.stats.adNsfwDoublePuzzles || 0) >= 1 },
  { id: 'ad_nsfw_chaos',        cat: 'after_dark', rarity: 'epic',      icon: 'sparkle',  name: 'Wild passion',          desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with Insane+ cut chaos (4+)', target: 1, progress: statProg('adNsfwChaosPuzzles', 1), check: (p) => (p.stats.adNsfwChaosPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_mystery',      cat: 'after_dark', rarity: 'uncommon',  icon: 'shuffle',  name: 'Spicy roulette',        desc: 'Complete a 300+ piece Booru-verified NSFW puzzle from Mystery Randomizer or a random pool', target: 1, progress: statProg('adNsfwMysteryPuzzles', 1), check: (p) => (p.stats.adNsfwMysteryPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_keyboard',     cat: 'after_dark', rarity: 'epic',      icon: 'keyboard', name: 'Hands on the keys',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle without a single mouse click, scroll, or touch', target: 1, progress: statProg('adNsfwKeyboardPuzzles', 1), check: (p) => (p.stats.adNsfwKeyboardPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_frame_first',  cat: 'after_dark', rarity: 'rare',      icon: 'frame',    name: 'Saving the best for last', desc: 'Assemble the entire outer frame of a 300+ piece Booru-verified NSFW puzzle before snapping any inner piece', target: 1, progress: statProg('adNsfwFrameFirstPuzzles', 1), check: (p) => (p.stats.adNsfwFrameFirstPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_center_first', cat: 'after_dark', rarity: 'epic',      icon: 'layers',   name: 'Straight to the point', desc: 'Assemble the entire inner core of a 300+ piece Booru-verified NSFW puzzle before snapping any edge piece', target: 1, progress: statProg('adNsfwCenterFirstPuzzles', 1), check: (p) => (p.stats.adNsfwCenterFirstPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_fast',         cat: 'after_dark', rarity: 'rare',      icon: 'clock',    name: 'Quickie',               desc: 'Complete a 300+ piece Booru-verified NSFW puzzle in under 25 minutes', target: 1, progress: statProg('adNsfwFastPuzzles', 1), check: (p) => (p.stats.adNsfwFastPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_slow',         cat: 'after_dark', rarity: 'uncommon',  icon: 'clock',    secret: true, name: 'Savoring every piece', desc: 'Spend over 2 hours completing a single 300+ piece Booru-verified NSFW puzzle', target: 1, progress: statProg('adNsfwSlowPuzzles', 1), check: (p) => (p.stats.adNsfwSlowPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_coop',         cat: 'after_dark', rarity: 'rare',      icon: 'users',    secret: true, name: 'Shared secret',        desc: 'Complete a 300+ piece Booru-verified NSFW puzzle in multiplayer', target: 1, progress: statProg('adNsfwCoopPuzzles', 1), check: (p) => (p.stats.adNsfwCoopPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_night',        cat: 'after_dark', rarity: 'rare',      icon: 'clock',    secret: true, name: 'Late night temptation', desc: 'Complete a 300+ piece Booru-verified NSFW puzzle after midnight (00:00-04:59)', check: (p) => (p.stats.adNsfwNightPuzzles || 0) >= 1 },
  { id: 'ad_nsfw_zen_rot',      cat: 'after_dark', rarity: 'epic',      icon: 'eyeOff',   secret: true, name: 'Eyes on the prize',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with rotation in Zen mode', check: (p) => (p.stats.adNsfwZenRotPuzzles || 0) >= 1 },

  // 90 Verified Booru Tag Challenges (all require 300+ pieces & real Booru tags)
  { id: 'ad_tag_anthro',         cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Wild side',         desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged furry or anthro', check: (p) => hasAdTag(p, 'anthro') },
  { id: 'ad_tag_kemonomimi',     cat: 'after_dark', rarity: 'common',   icon: 'sparkle', name: 'Ears and tails',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with animal ears or tail', check: (p) => hasAdTag(p, 'kemonomimi') },
  { id: 'ad_tag_canine_feline',  cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Paws and claws',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged wolf, fox, cat, or big cat', check: (p) => hasAdTag(p, 'canine_feline') },
  { id: 'ad_tag_bunny_deer',     cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Fluffy and wild',   desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged bunny, deer, equine, or cow', check: (p) => hasAdTag(p, 'bunny_deer') },
  { id: 'ad_tag_dragon_scalie',  cat: 'after_dark', rarity: 'rare',     icon: 'sparkle', name: 'Scales and claws',  desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged dragon, scalie, shark, or tentacles', check: (p) => hasAdTag(p, 'dragon_scalie') },
  { id: 'ad_tag_lingerie',       cat: 'after_dark', rarity: 'common',   icon: 'heart',   name: 'Lace and silk',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged lingerie or stockings', check: (p) => hasAdTag(p, 'lingerie') },
  { id: 'ad_tag_swimwear',       cat: 'after_dark', rarity: 'common',   icon: 'star',    name: 'Beach episode',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged swimwear or bikini', check: (p) => hasAdTag(p, 'swimwear') },
  { id: 'ad_tag_costume',        cat: 'after_dark', rarity: 'uncommon', icon: 'palette', name: 'Dress-up party',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged maid, bunny girl, or cosplay', check: (p) => hasAdTag(p, 'costume') },
  { id: 'ad_tag_fantasy',        cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Forbidden realms',  desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged elf, vampire, or monster girl', check: (p) => hasAdTag(p, 'fantasy') },
  { id: 'ad_tag_succubus_angel', cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Heaven and hell',   desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged succubus, demon, or angel', check: (p) => hasAdTag(p, 'succubus_angel') },
  { id: 'ad_tag_kink',           cat: 'after_dark', rarity: 'rare',     icon: 'lock',    name: 'Tied up',           desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged bondage, latex, or BDSM', check: (p) => hasAdTag(p, 'kink') },
  { id: 'ad_tag_yuri',           cat: 'after_dark', rarity: 'uncommon', icon: 'heart',   name: 'Girls\' night',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged yuri', check: (p) => hasAdTag(p, 'yuri') },
  { id: 'ad_tag_yaoi',           cat: 'after_dark', rarity: 'uncommon', icon: 'heart',   name: 'Boys\' night',      desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged yaoi', check: (p) => hasAdTag(p, 'yaoi') },
  { id: 'ad_tag_couple',         cat: 'after_dark', rarity: 'common',   icon: 'users',   name: 'Intimate duet',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged as a couple', check: (p) => hasAdTag(p, 'couple') },
  { id: 'ad_tag_solo',           cat: 'after_dark', rarity: 'common',   icon: 'user',    name: 'Solo spotlight',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged solo', check: (p) => hasAdTag(p, 'solo') },
  { id: 'ad_tag_group',          cat: 'after_dark', rarity: 'rare',     icon: 'users',   name: 'Crowded room',      desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged group or threesome', check: (p) => hasAdTag(p, 'group') },
  { id: 'ad_tag_femboy',         cat: 'after_dark', rarity: 'uncommon', icon: 'heart',   name: 'Sweet trap',        desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged femboy or crossdressing', check: (p) => hasAdTag(p, 'femboy') },
  { id: 'ad_tag_futa',           cat: 'after_dark', rarity: 'rare',     icon: 'sparkle', name: 'Best of both worlds', desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged futanari or intersex', check: (p) => hasAdTag(p, 'futa') },
  { id: 'ad_tag_milf',           cat: 'after_dark', rarity: 'uncommon', icon: 'crown',   name: 'Mature charm',      desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged mature, MILF, or DILF', check: (p) => hasAdTag(p, 'milf') },
  { id: 'ad_tag_tomboy',         cat: 'after_dark', rarity: 'uncommon', icon: 'shield',  name: 'Athletic spirit',   desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged tomboy, muscular, or abs', check: (p) => hasAdTag(p, 'tomboy') },
  { id: 'ad_tag_goth',           cat: 'after_dark', rarity: 'uncommon', icon: 'star',    name: 'Dark romance',      desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged goth, punk, piercing, or tattoos', check: (p) => hasAdTag(p, 'goth') },
  { id: 'ad_tag_glasses',        cat: 'after_dark', rarity: 'common',   icon: 'eye',     name: 'Smart and spicy',   desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged glasses, teacher, or secretary', check: (p) => hasAdTag(p, 'glasses') },
  { id: 'ad_tag_office',         cat: 'after_dark', rarity: 'uncommon', icon: 'window',  name: 'After hours',       desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged office, suit, or uniform', check: (p) => hasAdTag(p, 'office') },
  { id: 'ad_tag_bath',           cat: 'after_dark', rarity: 'common',   icon: 'color',   name: 'Steamy soak',       desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged bath, onsen, shower, or wet', check: (p) => hasAdTag(p, 'bath') },
  { id: 'ad_tag_bedroom',        cat: 'after_dark', rarity: 'common',   icon: 'heart',   name: 'Between the sheets', desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged bedroom, bed, or pajamas', check: (p) => hasAdTag(p, 'bedroom') },
  { id: 'ad_tag_feet',           cat: 'after_dark', rarity: 'uncommon', icon: 'star',    name: 'Head to toe',       desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged barefoot, soles, socks, or feet', check: (p) => hasAdTag(p, 'feet') },
  { id: 'ad_tag_size_diff',      cat: 'after_dark', rarity: 'uncommon', icon: 'expand',  name: 'Big difference',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged size difference, curvy, petite, or macro', check: (p) => hasAdTag(p, 'size_diff') },
  { id: 'ad_tag_outdoor',        cat: 'after_dark', rarity: 'uncommon', icon: 'map',     name: 'Caught in the open', desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged outdoors, public, or exhibitionism', check: (p) => hasAdTag(p, 'outdoor') },
  { id: 'ad_tag_armpits',        cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Raised arms',       desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged armpits or arms behind head', check: (p) => hasAdTag(p, 'armpits') },
  { id: 'ad_tag_thighs',         cat: 'after_dark', rarity: 'common',   icon: 'heart',   name: 'Thigh high heaven', desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged thick thighs or zettai ryouiki', check: (p) => hasAdTag(p, 'thighs') },
  { id: 'ad_tag_midriff',        cat: 'after_dark', rarity: 'common',   icon: 'star',    name: 'Bare midriff',      desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged midriff, navel, or crop top', check: (p) => hasAdTag(p, 'midriff') },
  { id: 'ad_tag_back_nape',      cat: 'after_dark', rarity: 'common',   icon: 'eye',     name: 'Over the shoulder', desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged bare back, nape, or looking back', check: (p) => hasAdTag(p, 'back_nape') },
  { id: 'ad_tag_butt',           cat: 'after_dark', rarity: 'common',   icon: 'heart',   name: 'Rear view',         desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged ass focus, from behind, or thong', check: (p) => hasAdTag(p, 'butt') },
  { id: 'ad_tag_chest',          cat: 'after_dark', rarity: 'common',   icon: 'heart',   name: 'Front and center',  desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged cleavage, sideboob, underboob, or pecs', check: (p) => hasAdTag(p, 'chest') },
  { id: 'ad_tag_petite_flat',    cat: 'after_dark', rarity: 'common',   icon: 'star',    name: 'Delicate grace',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged petite, slender, or flat chest', check: (p) => hasAdTag(p, 'petite_flat') },
  { id: 'ad_tag_curvy_bbw',      cat: 'after_dark', rarity: 'uncommon', icon: 'heart',   name: 'Soft curves',       desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged curvy, chubby, wide hips, or BBW', check: (p) => hasAdTag(p, 'curvy_bbw') },
  { id: 'ad_tag_sweat_oil',      cat: 'after_dark', rarity: 'common',   icon: 'color',   name: 'Glistening skin',   desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged sweat, oiled, or glossy skin', check: (p) => hasAdTag(p, 'sweat_oil') },
  { id: 'ad_tag_tanlines',       cat: 'after_dark', rarity: 'uncommon', icon: 'star',    name: 'Sun-kissed',        desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged tanlines, dark skin, or gyaru', check: (p) => hasAdTag(p, 'tanlines') },
  { id: 'ad_tag_freckles',       cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Constellations',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged freckles or beauty mark', check: (p) => hasAdTag(p, 'freckles') },
  { id: 'ad_tag_ahegao_tongue',  cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Lost in bliss',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged ahegao, tongue out, or heavy blush', check: (p) => hasAdTag(p, 'ahegao_tongue') },
  { id: 'ad_tag_eyes_hetero',    cat: 'after_dark', rarity: 'common',   icon: 'eye',     name: 'Hypnotic gaze',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged heterochromia, slit pupils, or bedroom eyes', check: (p) => hasAdTag(p, 'eyes_hetero') },
  { id: 'ad_tag_hair_twintails', cat: 'after_dark', rarity: 'common',   icon: 'sparkle', name: 'Tangled locks',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged twintails, ponytail, or very long hair', check: (p) => hasAdTag(p, 'hair_twintails') },
  { id: 'ad_tag_pregnant_belly', cat: 'after_dark', rarity: 'uncommon', icon: 'heart',   name: 'Full glow',         desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged pregnant, belly bulge, or lactation', check: (p) => hasAdTag(p, 'pregnant_belly') },
  { id: 'ad_tag_oral',           cat: 'after_dark', rarity: 'uncommon', icon: 'heart',   name: 'Lip service',       desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged oral, fellatio, or cunnilingus', check: (p) => hasAdTag(p, 'oral') },
  { id: 'ad_tag_paizuri',        cat: 'after_dark', rarity: 'uncommon', icon: 'heart',   name: 'Soft cushion',      desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged paizuri or titfuck', check: (p) => hasAdTag(p, 'paizuri') },
  { id: 'ad_tag_footplay',       cat: 'after_dark', rarity: 'uncommon', icon: 'star',    name: 'At your feet',      desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged footjob, foot worship, or trampling', check: (p) => hasAdTag(p, 'footplay') },
  { id: 'ad_tag_handplay',       cat: 'after_dark', rarity: 'common',   icon: 'heart',   name: 'Sleight of hand',   desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged handjob, fingering, or frottage', check: (p) => hasAdTag(p, 'handplay') },
  { id: 'ad_tag_anal',           cat: 'after_dark', rarity: 'uncommon', icon: 'lock',    name: 'Back door',         desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged anal, butt plug, or pegging', check: (p) => hasAdTag(p, 'anal') },
  { id: 'ad_tag_toys',           cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Playtime',          desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged sex toy, vibrator, or masturbation', check: (p) => hasAdTag(p, 'toys') },
  { id: 'ad_tag_petplay',        cat: 'after_dark', rarity: 'uncommon', icon: 'lock',    name: 'On a leash',        desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged petplay, collar, leash, or all fours', check: (p) => hasAdTag(p, 'petplay') },
  { id: 'ad_tag_femdom',         cat: 'after_dark', rarity: 'uncommon', icon: 'crown',   name: 'Who\'s the boss',   desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged femdom, dominatrix, or cowgirl', check: (p) => hasAdTag(p, 'femdom') },
  { id: 'ad_tag_maledom',        cat: 'after_dark', rarity: 'uncommon', icon: 'shield',  name: 'Pinned down',       desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged maledom, mating press, or wall pin', check: (p) => hasAdTag(p, 'maledom') },
  { id: 'ad_tag_afterglow',      cat: 'after_dark', rarity: 'common',   icon: 'sparkle', name: 'Grand finale',      desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged afterglow, messy, or creampie', check: (p) => hasAdTag(p, 'afterglow') },
  { id: 'ad_tag_voyeur_mirror',  cat: 'after_dark', rarity: 'common',   icon: 'eye',     name: 'Mirror, mirror',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged mirror, selfie, or POV', check: (p) => hasAdTag(p, 'voyeur_mirror') },
  { id: 'ad_tag_kimono_asian',   cat: 'after_dark', rarity: 'uncommon', icon: 'palette', name: 'Silk of the East',  desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged kimono, yukata, or qipao', check: (p) => hasAdTag(p, 'kimono_asian') },
  { id: 'ad_tag_bodysuit',       cat: 'after_dark', rarity: 'uncommon', icon: 'layers',  name: 'Second skin',       desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged bodysuit, leotard, or catsuit', check: (p) => hasAdTag(p, 'bodysuit') },
  { id: 'ad_tag_nurse_police',   cat: 'after_dark', rarity: 'uncommon', icon: 'shield',  name: 'In the line of duty', desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged nurse, police, military, or waitress', check: (p) => hasAdTag(p, 'nurse_police') },
  { id: 'ad_tag_nun_priest',     cat: 'after_dark', rarity: 'uncommon', icon: 'star',    name: 'Sacred sin',        desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged nun, shrine maiden, or bikini armor', check: (p) => hasAdTag(p, 'nun_priest') },
  { id: 'ad_tag_gym_sport',      cat: 'after_dark', rarity: 'common',   icon: 'sparkle', name: 'Cardio session',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged gym uniform, yoga pants, or sportswear', check: (p) => hasAdTag(p, 'gym_sport') },
  { id: 'ad_tag_sweater_casual', cat: 'after_dark', rarity: 'common',   icon: 'heart',   name: 'Cozy tease',        desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged virgin killer sweater, oversized shirt, or hoodie', check: (p) => hasAdTag(p, 'sweater_casual') },
  { id: 'ad_tag_stockings_focus', cat: 'after_dark', rarity: 'common',  icon: 'heart',   name: 'Nylon fever',       desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged pantyhose, fishnets, or torn stockings', check: (p) => hasAdTag(p, 'stockings_focus') },
  { id: 'ad_tag_ribbon_naked',   cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Unwrap me',         desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged naked ribbon, naked apron, or naked shirt', check: (p) => hasAdTag(p, 'ribbon_naked') },
  { id: 'ad_tag_kitsune_neko',   cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Nine tails',        desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged kitsune, nekomata, or fox girl', check: (p) => hasAdTag(p, 'kitsune_neko') },
  { id: 'ad_tag_slime_tentacle', cat: 'after_dark', rarity: 'rare',     icon: 'color',   name: 'Sticky situation',  desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged slime girl, goo girl, or tentacles', check: (p) => hasAdTag(p, 'slime_tentacle') },
  { id: 'ad_tag_vampire_undead', cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Bite of the night', desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged vampire, ghost girl, or witch', check: (p) => hasAdTag(p, 'vampire_undead') },
  { id: 'ad_tag_robot_scifi',    cat: 'after_dark', rarity: 'uncommon', icon: 'code',    name: 'Electric dreams',   desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged android, protogen, synth, or cyberpunk', check: (p) => hasAdTag(p, 'robot_scifi') },
  { id: 'ad_tag_avian_bug',      cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Wings and stings',  desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged harpy, avian, moth girl, or arachne', check: (p) => hasAdTag(p, 'avian_bug') },
  { id: 'ad_tag_aqua_mermaid',   cat: 'after_dark', rarity: 'uncommon', icon: 'color',   name: 'Deep sea dive',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged mermaid, shark girl, or underwater', check: (p) => hasAdTag(p, 'aqua_mermaid') },
  { id: 'ad_tag_predator_wild',  cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Wild kingdom',      desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged hyena, bear, otter, raccoon, or leopard', check: (p) => hasAdTag(p, 'predator_wild') },
  { id: 'ad_tag_rodent_small',   cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Little critter',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged mouse, squirrel, bat, or hedgehog', check: (p) => hasAdTag(p, 'rodent_small') },
  { id: 'ad_tag_vore',           cat: 'after_dark', rarity: 'rare',     icon: 'sparkle', name: 'Swallowed whole',   desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged vore, endo, or unbirth', check: (p) => hasAdTag(p, 'vore') },
  { id: 'ad_tag_inflation_tf',   cat: 'after_dark', rarity: 'rare',     icon: 'expand',  name: 'Shapeshifter',      desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged inflation, expansion, or transformation', check: (p) => hasAdTag(p, 'inflation_tf') },
  { id: 'ad_tag_hypno_mind',     cat: 'after_dark', rarity: 'rare',     icon: 'eye',     name: 'Under a spell',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged hypnosis, mind control, or spiral eyes', check: (p) => hasAdTag(p, 'hypno_mind') },
  { id: 'ad_tag_facial_cum',     cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Glazed masterpiece', desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged cum on face, facial, or bukkake', check: (p) => hasAdTag(p, 'facial_cum') },
  { id: 'ad_tag_pov_receiving',  cat: 'after_dark', rarity: 'uncommon', icon: 'eye',     name: 'Point of view',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged POV or receiving POV', check: (p) => hasAdTag(p, 'pov_receiving') },
  { id: 'ad_tag_double_pen',     cat: 'after_dark', rarity: 'rare',     icon: 'users',   name: 'Double booked',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged double penetration, spitroast, or gangbang', check: (p) => hasAdTag(p, 'double_pen') },
  { id: 'ad_tag_doggystyle',     cat: 'after_dark', rarity: 'common',   icon: 'heart',   name: 'Classic angle',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged doggystyle, all fours, or prone bone', check: (p) => hasAdTag(p, 'doggystyle') },
  { id: 'ad_tag_cowgirl_ride',   cat: 'after_dark', rarity: 'common',   icon: 'crown',   name: 'In the saddle',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged cowgirl, reverse cowgirl, or straddling', check: (p) => hasAdTag(p, 'cowgirl_ride') },
  { id: 'ad_tag_mating_press',   cat: 'after_dark', rarity: 'uncommon', icon: 'heart',   name: 'Full press',        desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged mating press, missionary, or legs up', check: (p) => hasAdTag(p, 'mating_press') },
  { id: 'ad_tag_gloryhole_stuck', cat: 'after_dark', rarity: 'rare',    icon: 'lock',    name: 'Through the wall',  desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged gloryhole, stuck in wall, or stealth sex', check: (p) => hasAdTag(p, 'gloryhole_stuck') },
  { id: 'ad_tag_oviposition_eggs', cat: 'after_dark', rarity: 'rare',   icon: 'sparkle', name: 'Exotic nest',       desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged oviposition, eggs, or knotting', check: (p) => hasAdTag(p, 'oviposition_eggs') },
  { id: 'ad_tag_hyper_size',     cat: 'after_dark', rarity: 'rare',     icon: 'expand',  name: 'Larger than life',  desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged hyper proportions', check: (p) => hasAdTag(p, 'hyper_size') },
  { id: 'ad_tag_chastity_denial', cat: 'after_dark', rarity: 'rare',    icon: 'lock',    name: 'Locked and teased', desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged chastity, edging, or orgasm denial', check: (p) => hasAdTag(p, 'chastity_denial') },
  { id: 'ad_tag_lactation_milk', cat: 'after_dark', rarity: 'rare',     icon: 'color',   name: 'Fresh cream',       desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged lactation, milking, or hucow', check: (p) => hasAdTag(p, 'lactation_milk') },
  { id: 'ad_tag_watersports',    cat: 'after_dark', rarity: 'rare',     icon: 'color',   name: 'Golden splash',     desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged watersports or omorashi', check: (p) => hasAdTag(p, 'watersports') },
  { id: 'ad_tag_spanking_impact', cat: 'after_dark', rarity: 'uncommon', icon: 'sparkle', name: 'Leaving a mark',   desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged spanking, whip, hot wax, or hickey', check: (p) => hasAdTag(p, 'spanking_impact') },
  { id: 'ad_tag_lingerie_strip', cat: 'after_dark', rarity: 'common',   icon: 'heart',   name: 'Halfway off',       desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged undressing, skirt lift, or panties aside', check: (p) => hasAdTag(p, 'lingerie_strip') },
  { id: 'ad_tag_romantic_kiss',  cat: 'after_dark', rarity: 'common',   icon: 'heart',   name: 'Deep affection',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged french kiss, holding hands, or wholesome', check: (p) => hasAdTag(p, 'romantic_kiss') },
  { id: 'ad_tag_taur_centaur',   cat: 'after_dark', rarity: 'rare',     icon: 'sparkle', name: 'Extra limbs',       desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged taur, centaur, naga, or multi-limbed', check: (p) => hasAdTag(p, 'taur_centaur') },
  { id: 'ad_tag_cyber_latex',    cat: 'after_dark', rarity: 'rare',     icon: 'code',    name: 'Gloss and neon',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle tagged latex, vacuum bed, neon, or womb tattoo', check: (p) => hasAdTag(p, 'cyber_latex') },

  // 25 Verified Booru Multi-Tag Combos (ALL tags must match on the same 300+ piece NSFW puzzle)
  { id: 'ad_combo_futa_oral',          cat: 'after_dark', rarity: 'rare', icon: 'sparkle', name: 'Mouthful of both worlds', desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both futanari/intersex and oral tags', check: (p) => hasAdCombo(p, 'futa_oral') },
  { id: 'ad_combo_pov_facial',         cat: 'after_dark', rarity: 'rare', icon: 'eye',     name: 'Front row finish',        desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both POV and facial/cum on face tags', check: (p) => hasAdCombo(p, 'pov_facial') },
  { id: 'ad_combo_pov_oral',           cat: 'after_dark', rarity: 'rare', icon: 'eye',     name: 'Looking down',            desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both POV and oral tags', check: (p) => hasAdCombo(p, 'pov_oral') },
  { id: 'ad_combo_pov_feet',           cat: 'after_dark', rarity: 'rare', icon: 'eye',     name: 'Step right up',           desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both POV and feet tags', check: (p) => hasAdCombo(p, 'pov_feet') },
  { id: 'ad_combo_futa_yuri',          cat: 'after_dark', rarity: 'rare', icon: 'heart',   name: 'Special kind of yuri',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both futanari/intersex and yuri tags', check: (p) => hasAdCombo(p, 'futa_yuri') },
  { id: 'ad_combo_femboy_lingerie',    cat: 'after_dark', rarity: 'rare', icon: 'heart',   name: 'Silk surprise',           desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both femboy and lingerie tags', check: (p) => hasAdCombo(p, 'femboy_lingerie') },
  { id: 'ad_combo_femboy_yaoi',        cat: 'after_dark', rarity: 'rare', icon: 'heart',   name: 'Pretty boys',             desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both femboy and yaoi tags', check: (p) => hasAdCombo(p, 'femboy_yaoi') },
  { id: 'ad_combo_furry_bondage',      cat: 'after_dark', rarity: 'rare', icon: 'lock',    name: 'Tamed beast',             desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both furry/anthro and bondage/BDSM tags', check: (p) => hasAdCombo(p, 'furry_bondage') },
  { id: 'ad_combo_furry_yuri',         cat: 'after_dark', rarity: 'rare', icon: 'heart',   name: 'Wild romance',            desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both furry/anthro and yuri tags', check: (p) => hasAdCombo(p, 'furry_yuri') },
  { id: 'ad_combo_furry_yaoi',         cat: 'after_dark', rarity: 'rare', icon: 'heart',   name: 'Wolf pack',               desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both furry/anthro and yaoi tags', check: (p) => hasAdCombo(p, 'furry_yaoi') },
  { id: 'ad_combo_furry_feet',         cat: 'after_dark', rarity: 'rare', icon: 'star',    name: 'Paw worship',             desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both furry/anthro and feet/paws tags', check: (p) => hasAdCombo(p, 'furry_feet') },
  { id: 'ad_combo_furry_futa',         cat: 'after_dark', rarity: 'rare', icon: 'sparkle', name: 'Mythic chimera',          desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both furry/anthro and futanari/intersex tags', check: (p) => hasAdCombo(p, 'furry_futa') },
  { id: 'ad_combo_armpits_sweat',      cat: 'after_dark', rarity: 'rare', icon: 'color',   name: 'Hot workout',             desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both armpits and sweat/oiled skin tags', check: (p) => hasAdCombo(p, 'armpits_sweat') },
  { id: 'ad_combo_armpits_lingerie',   cat: 'after_dark', rarity: 'rare', icon: 'heart',   name: 'Lace and stretch',        desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both armpits and lingerie tags', check: (p) => hasAdCombo(p, 'armpits_lingerie') },
  { id: 'ad_combo_maid_stockings',     cat: 'after_dark', rarity: 'rare', icon: 'palette', name: 'Service with style',      desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both costume/maid and stockings tags', check: (p) => hasAdCombo(p, 'maid_stockings') },
  { id: 'ad_combo_goth_kink',          cat: 'after_dark', rarity: 'rare', icon: 'lock',    name: 'Velvet dungeon',          desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both goth and bondage/BDSM tags', check: (p) => hasAdCombo(p, 'goth_kink') },
  { id: 'ad_combo_succubus_femdom',    cat: 'after_dark', rarity: 'rare', icon: 'crown',   name: 'Soul drained',            desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both succubus/demon and femdom tags', check: (p) => hasAdCombo(p, 'succubus_femdom') },
  { id: 'ad_combo_monster_tentacle',   cat: 'after_dark', rarity: 'rare', icon: 'lock',    name: 'Tangled trap',            desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both slime/tentacles and bondage/BDSM tags', check: (p) => hasAdCombo(p, 'monster_tentacle') },
  { id: 'ad_combo_hypno_ahegao',       cat: 'after_dark', rarity: 'rare', icon: 'eye',     name: 'Mind melted',             desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both hypnosis and ahegao/tongue tags', check: (p) => hasAdCombo(p, 'hypno_ahegao') },
  { id: 'ad_combo_onsen_yuri',         cat: 'after_dark', rarity: 'rare', icon: 'color',   name: 'Hot springs paradise',    desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both bath/onsen and yuri tags', check: (p) => hasAdCombo(p, 'onsen_yuri') },
  { id: 'ad_combo_petplay_doggystyle', cat: 'after_dark', rarity: 'rare', icon: 'lock',    name: 'Good pet',                desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both petplay and doggystyle tags', check: (p) => hasAdCombo(p, 'petplay_doggystyle') },
  { id: 'ad_combo_paizuri_facial',     cat: 'after_dark', rarity: 'rare', icon: 'sparkle', name: 'Soft landing',            desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both paizuri and facial/cum on face tags', check: (p) => hasAdCombo(p, 'paizuri_facial') },
  { id: 'ad_combo_footplay_femdom',    cat: 'after_dark', rarity: 'rare', icon: 'crown',   name: 'Under the heel',          desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both footplay and femdom tags', check: (p) => hasAdCombo(p, 'footplay_femdom') },
  { id: 'ad_combo_office_glasses',     cat: 'after_dark', rarity: 'rare', icon: 'window',  name: 'Overtime shift',          desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both office and glasses tags', check: (p) => hasAdCombo(p, 'office_glasses') },
  { id: 'ad_combo_mating_afterglow',   cat: 'after_dark', rarity: 'rare', icon: 'heart',   name: 'Total surrender',         desc: 'Complete a 300+ piece Booru-verified NSFW puzzle with both mating press and afterglow/creampie tags', check: (p) => hasAdCombo(p, 'mating_afterglow') },
  { id: 'ad_combo_5',                  cat: 'after_dark', rarity: 'rare', icon: 'trophy',  name: 'Mixologist',              desc: 'Unlock 5 different After Dark tag combo achievements', target: 5, progress: (p) => [Math.min(5, adComboCount(p)), 5], check: (p) => adComboCount(p) >= 5 },
  { id: 'ad_combo_15',                 cat: 'after_dark', rarity: 'epic', icon: 'trophy',  name: 'Master of pairings',      desc: 'Unlock 15 different After Dark tag combo achievements', target: 15, progress: (p) => [Math.min(15, adComboCount(p)), 15], check: (p) => adComboCount(p) >= 15 },
  { id: 'ad_combo_all',                cat: 'after_dark', rarity: 'legendary', icon: 'crown', name: 'Combo grandmaster',    desc: 'Unlock all 25 After Dark tag combo achievements', target: 25, progress: (p) => [Math.min(25, adComboCount(p)), 25], check: (p) => adComboCount(p) >= 25 },

  // Niche dedication & After Dark tag collector milestones
  { id: 'ad_anthro_10',       cat: 'after_dark', rarity: 'rare',      icon: 'sparkle', name: 'Certified furry',       desc: 'Complete 10 Booru-verified NSFW furry or anthro puzzles (300+ pieces each)', target: 10, progress: adTagGroupProg('anthro', 10), check: (p) => (p.stats.adTagCounts?.anthro || 0) >= 10 },
  { id: 'ad_anthro_25',       cat: 'after_dark', rarity: 'epic',      icon: 'crown',   name: 'Alpha of the pack',     desc: 'Complete 25 Booru-verified NSFW furry or anthro puzzles (300+ pieces each)', target: 25, progress: adTagGroupProg('anthro', 25), check: (p) => (p.stats.adTagCounts?.anthro || 0) >= 25 },
  { id: 'ad_yuri_5',          cat: 'after_dark', rarity: 'rare',      icon: 'heart',   name: 'Lily garden',           desc: 'Complete 5 Booru-verified NSFW yuri puzzles (300+ pieces each)', target: 5, progress: adTagGroupProg('yuri', 5), check: (p) => (p.stats.adTagCounts?.yuri || 0) >= 5 },
  { id: 'ad_yuri_15',         cat: 'after_dark', rarity: 'epic',      icon: 'crown',   name: 'Empress of lilies',     desc: 'Complete 15 Booru-verified NSFW yuri puzzles (300+ pieces each)', target: 15, progress: adTagGroupProg('yuri', 15), check: (p) => (p.stats.adTagCounts?.yuri || 0) >= 15 },
  { id: 'ad_yaoi_5',          cat: 'after_dark', rarity: 'rare',      icon: 'heart',   name: 'Brotherhood',           desc: 'Complete 5 Booru-verified NSFW yaoi puzzles (300+ pieces each)', target: 5, progress: adTagGroupProg('yaoi', 5), check: (p) => (p.stats.adTagCounts?.yaoi || 0) >= 5 },
  { id: 'ad_yaoi_15',         cat: 'after_dark', rarity: 'epic',      icon: 'crown',   name: 'King of hearts',        desc: 'Complete 15 Booru-verified NSFW yaoi puzzles (300+ pieces each)', target: 15, progress: adTagGroupProg('yaoi', 15), check: (p) => (p.stats.adTagCounts?.yaoi || 0) >= 15 },
  { id: 'ad_kink_5',          cat: 'after_dark', rarity: 'rare',      icon: 'lock',    name: 'Dungeon regular',       desc: 'Complete 5 Booru-verified NSFW bondage, latex, or BDSM puzzles (300+ pieces each)', target: 5, progress: adTagGroupProg('kink', 5), check: (p) => (p.stats.adTagCounts?.kink || 0) >= 5 },
  { id: 'ad_feet_5',          cat: 'after_dark', rarity: 'rare',      icon: 'star',    name: 'Foot devotee',          desc: 'Complete 5 Booru-verified NSFW feet or barefoot puzzles (300+ pieces each)', target: 5, progress: adTagGroupProg('feet', 5), check: (p) => (p.stats.adTagCounts?.feet || 0) >= 5 },
  { id: 'ad_armpits_5',       cat: 'after_dark', rarity: 'rare',      icon: 'sparkle', name: 'Arms raised high',      desc: 'Complete 5 Booru-verified NSFW armpits puzzles (300+ pieces each)', target: 5, progress: adTagGroupProg('armpits', 5), check: (p) => (p.stats.adTagCounts?.armpits || 0) >= 5 },
  { id: 'ad_femboy_5',        cat: 'after_dark', rarity: 'rare',      icon: 'heart',   name: 'Femboy fan club',       desc: 'Complete 5 Booru-verified NSFW femboy puzzles (300+ pieces each)', target: 5, progress: adTagGroupProg('femboy', 5), check: (p) => (p.stats.adTagCounts?.femboy || 0) >= 5 },
  { id: 'ad_futa_5',          cat: 'after_dark', rarity: 'rare',      icon: 'sparkle', name: 'Double trouble',        desc: 'Complete 5 Booru-verified NSFW futanari or intersex puzzles (300+ pieces each)', target: 5, progress: adTagGroupProg('futa', 5), check: (p) => (p.stats.adTagCounts?.futa || 0) >= 5 },
  { id: 'ad_lingerie_5',      cat: 'after_dark', rarity: 'rare',      icon: 'heart',   name: 'Boutique VIP',          desc: 'Complete 5 Booru-verified NSFW lingerie or stockings puzzles (300+ pieces each)', target: 5, progress: adTagGroupProg('lingerie', 5), check: (p) => (p.stats.adTagCounts?.lingerie || 0) >= 5 },
  { id: 'ad_costume_5',       cat: 'after_dark', rarity: 'rare',      icon: 'palette', name: 'Cosplay convention',    desc: 'Complete 5 Booru-verified NSFW cosplay, maid, or bunny puzzles (300+ pieces each)', target: 5, progress: adTagGroupProg('costume', 5), check: (p) => (p.stats.adTagCounts?.costume || 0) >= 5 },
  { id: 'ad_nsfw_tag_master', cat: 'after_dark', rarity: 'rare',      icon: 'trophy',  name: 'Connoisseur of tastes', desc: 'Unlock 5 different After Dark tag achievements', target: 5, progress: (p) => [Math.min(5, adTagCount(p)), 5], check: (p) => adTagCount(p) >= 5 },
  { id: 'ad_nsfw_tag_15',     cat: 'after_dark', rarity: 'rare',      icon: 'trophy',  name: 'Broad horizons',        desc: 'Unlock 15 different After Dark tag achievements', target: 15, progress: (p) => [Math.min(15, adTagCount(p)), 15], check: (p) => adTagCount(p) >= 15 },
  { id: 'ad_nsfw_tag_30',     cat: 'after_dark', rarity: 'epic',      icon: 'trophy',  name: 'Tastemaker',            desc: 'Unlock 30 different After Dark tag achievements', target: 30, progress: (p) => [Math.min(30, adTagCount(p)), 30], check: (p) => adTagCount(p) >= 30 },
  { id: 'ad_nsfw_tag_50',     cat: 'after_dark', rarity: 'epic',      icon: 'crown',   name: 'Grand archivist of desire', desc: 'Unlock 50 different After Dark tag achievements', target: 50, progress: (p) => [Math.min(50, adTagCount(p)), 50], check: (p) => adTagCount(p) >= 50 },
  { id: 'ad_nsfw_tag_70',     cat: 'after_dark', rarity: 'epic',      icon: 'crown',   name: 'Master of seventy tastes', desc: 'Unlock 70 different After Dark tag achievements', target: 70, progress: (p) => [Math.min(70, adTagCount(p)), 70], check: (p) => adTagCount(p) >= 70 },
  { id: 'ad_nsfw_tag_all',    cat: 'after_dark', rarity: 'legendary', icon: 'crown',   name: 'Complete encyclopedia', desc: 'Unlock all 90 After Dark tag achievements', target: 90, progress: (p) => [Math.min(90, adTagCount(p)), 90], check: (p) => adTagCount(p) >= 90 },

  // --- Секретные (secret) ---
  { id: 'night_owl',         cat: 'secret',  rarity: 'uncommon',  icon: 'clock',    secret: true, name: 'Midnight puzzler',       desc: 'Snap pieces late at night (00:00-04:59)', check: (p, ev) => ev?.type === 'snap' && ev.hour >= 0 && ev.hour < 5 },
  { id: 'early_bird',        cat: 'secret',  rarity: 'uncommon',  icon: 'clock',    secret: true, name: 'Early riser',    desc: 'Snap pieces early in the morning (05:00-07:59)', check: (p, ev) => ev?.type === 'snap' && ev.hour >= 5 && ev.hour < 8 },
  { id: 'midnight_complete', cat: 'secret',  rarity: 'rare',      icon: 'clock',    secret: true, name: 'Witching hour',  desc: 'Complete a 300+ piece puzzle between 00:00 and 03:59', check: (p) => (p.stats.midnightCompletePuzzles || 0) >= 1 },
  { id: 'dawn_complete',     cat: 'secret',  rarity: 'rare',      icon: 'clock',    secret: true, name: 'Sunrise finish', desc: 'Complete a 300+ piece puzzle between 05:00 and 07:59', check: (p) => (p.stats.dawnCompletePuzzles || 0) >= 1 },
  { id: 'square_fair_rot',   cat: 'secret',  rarity: 'epic',      icon: 'frame',    secret: true, name: 'Monolith',       desc: 'Complete a 300+ piece square-cut puzzle with rotation in Fair play', check: (p) => (p.stats.squareFairRotPuzzles || 0) >= 1 },
  { id: 'weekend_warrior',   cat: 'secret',  rarity: 'uncommon',  icon: 'calendar', secret: true, name: 'Cozy weekend',   desc: 'Complete a 300+ piece puzzle on a Saturday or Sunday', check: (p) => (p.stats.weekendPuzzles || 0) >= 1 },
  { id: 'weekend_25',        cat: 'secret',  rarity: 'rare',      icon: 'calendar', secret: true, name: 'Weekend ritual', desc: 'Complete 25 puzzles (300+ pieces each) on Saturdays or Sundays', target: 25, progress: statProg('weekendPuzzles', 25), check: (p) => (p.stats.weekendPuzzles || 0) >= 25 },
  { id: 'box_empty',         cat: 'secret',  rarity: 'uncommon',  icon: 'box',      secret: true, name: 'Down to the last piece', desc: 'Pour out every piece of a 300+ piece puzzle from the box', check: (p) => p.stats.boxEmptied >= 1 },
  { id: 'marathon_day',      cat: 'secret',  rarity: 'rare',      icon: 'clock',    secret: true, name: 'Marathoner',        desc: 'Spend 3 hours puzzling in a single day', check: (p) => Object.values(p.stats.daily || {}).some((d) => (d.activeMs || 0) >= 3 * 3600000) },
  { id: 'marathon_day_8h',   cat: 'secret',  rarity: 'legendary', icon: 'crown',    secret: true, name: 'Full shift at the table', desc: 'Spend 8 hours puzzling in a single day', check: (p) => Object.values(p.stats.daily || {}).some((d) => (d.activeMs || 0) >= 8 * 3600000) },
  { id: 'puzzles_day_5',     cat: 'secret',  rarity: 'rare',      icon: 'trophy',   secret: true, name: 'Productive day',    desc: 'Complete 5 puzzles (300+ pieces each) in a single day', target: 5, progress: (p) => [Math.min(5, Math.max(0, ...Object.values(p.stats.daily || {}).map((d) => d.puzzles || 0))), 5], check: (p) => Object.values(p.stats.daily || {}).some((d) => (d.puzzles || 0) >= 5) },
  { id: 'puzzles_day_10',    cat: 'secret',  rarity: 'epic',      icon: 'trophy',   secret: true, name: 'Binge puzzler',     desc: 'Complete 10 puzzles (300+ pieces each) in a single day', target: 10, progress: (p) => [Math.min(10, Math.max(0, ...Object.values(p.stats.daily || {}).map((d) => d.puzzles || 0))), 10], check: (p) => Object.values(p.stats.daily || {}).some((d) => (d.puzzles || 0) >= 10) },
  { id: 'tinkerer_10',       cat: 'secret',  rarity: 'common',    icon: 'sliders',  secret: true, name: 'Tinkerer',          desc: 'Change 10 different settings', target: 10, progress: arrProg('settingsTouched', 10), check: (p) => (p.stats.settingsTouched?.length || 0) >= 10 },
  { id: 'tinkerer_25',       cat: 'secret',  rarity: 'uncommon',  icon: 'sliders',  secret: true, name: 'Fine-tuner',        desc: 'Change 25 different settings', target: 25, progress: arrProg('settingsTouched', 25), check: (p) => (p.stats.settingsTouched?.length || 0) >= 25 },
  { id: 'tinkerer_40',       cat: 'secret',  rarity: 'rare',      icon: 'sliders',  secret: true, name: 'Control freak',     desc: 'Change 40 different settings', target: 40, progress: arrProg('settingsTouched', 40), check: (p) => (p.stats.settingsTouched?.length || 0) >= 40 },
  { id: 'theme_5',           cat: 'secret',  rarity: 'uncommon',  icon: 'palette',  secret: true, name: 'Interior designer', desc: 'Try 5 different themes', target: 5, progress: arrProg('themesTried', 5), check: (p) => (p.stats.themesTried?.length || 0) >= 5 },
  { id: 'theme_all',         cat: 'secret',  rarity: 'rare',      icon: 'palette',  secret: true, name: 'Chameleon',         desc: 'Try all 9 themes', target: 9, progress: arrProg('themesTried', 9), check: (p) => (p.stats.themesTried?.length || 0) >= 9 },
  { id: 'rebind_move',       cat: 'secret',  rarity: 'uncommon',  icon: 'keyboard', secret: true, name: 'Rebel layout',      desc: 'Move the table with your own keys instead of W/A/S/D', check: (p) => (p.stats.rebindMove || 0) >= 1 },
  { id: 'snail_pace',        cat: 'secret',  rarity: 'uncommon',  icon: 'clock',    secret: true, name: 'No rush at all',    desc: 'Take over 4 hours to complete a 300-499 piece puzzle', check: (p) => (p.stats.snailPuzzles || 0) >= 1 },
  { id: 'comeback_kid',      cat: 'secret',  rarity: 'uncommon',  icon: 'calendar', secret: true, name: 'Better late than never', desc: 'Complete a 300+ piece puzzle more than 7 days after creating it', check: (p) => (p.stats.comebackPuzzles || 0) >= 1 },
  { id: 'archaeologist',     cat: 'secret',  rarity: 'rare',      icon: 'calendar', secret: true, name: 'Archaeologist',     desc: 'Complete a 300+ piece puzzle more than 30 days after creating it', check: (p) => (p.stats.archaeologistPuzzles || 0) >= 1 },
  { id: 'fossil_hunter',     cat: 'secret',  rarity: 'epic',      icon: 'calendar', secret: true, name: 'Living fossil',     desc: 'Complete a 300+ piece puzzle more than 90 days after creating it', check: (p) => (p.stats.fossilPuzzles || 0) >= 1 },
  { id: 'flip_frenzy',       cat: 'secret',  rarity: 'uncommon',  icon: 'flip',     secret: true, name: 'Pancake flipper',   desc: 'Flip pieces 100 times in total', target: 100, progress: statProg('flips', 100), check: (p) => (p.stats.flips || 0) >= 100 },
  { id: 'flip_500',          cat: 'secret',  rarity: 'rare',      icon: 'flip',     secret: true, name: 'Acrobat',           desc: 'Flip pieces 500 times in total', target: 500, progress: statProg('flips', 500), check: (p) => (p.stats.flips || 0) >= 500 },
  { id: 'undo_oops',         cat: 'secret',  rarity: 'common',    icon: 'undo',     secret: true, name: 'Second thoughts',   desc: 'Undo moves 25 times in total', target: 25, progress: statProg('undos', 25), check: (p) => (p.stats.undos || 0) >= 25 },
  { id: 'undo_100',          cat: 'secret',  rarity: 'uncommon',  icon: 'undo',     secret: true, name: 'Time traveler',     desc: 'Undo moves 100 times in total', target: 100, progress: statProg('undos', 100), check: (p) => (p.stats.undos || 0) >= 100 },
  { id: 'overkill_tables',   cat: 'secret',  rarity: 'uncommon',  icon: 'table',    secret: true, name: 'Too many tables',   desc: 'Have 10 or more mini-tables in a single room at once', check: (p) => (p.stats.maxTablesInRoom || 0) >= 10 },
  { id: 'ach_25',            cat: 'secret',  rarity: 'uncommon',  icon: 'trophy',   secret: true, name: 'Trophy hunter', desc: 'Unlock 25 achievements', target: 25, progress: achCountProg(25), check: (p) => Object.keys(p.achievements || {}).length >= 25 },
  { id: 'ach_35',            cat: 'secret',  rarity: 'rare',      icon: 'trophy',   secret: true, name: 'Absolute master', desc: 'Unlock 35 achievements', target: 35, progress: achCountProg(35), check: (p) => Object.keys(p.achievements || {}).length >= 35 },
  { id: 'ach_50',            cat: 'secret',  rarity: 'rare',      icon: 'crown',    secret: true, name: 'Living legend', desc: 'Unlock 50 achievements', target: 50, progress: achCountProg(50), check: (p) => Object.keys(p.achievements || {}).length >= 50 },
  { id: 'ach_75',            cat: 'secret',  rarity: 'epic',      icon: 'crown',    secret: true, name: 'Hall of fame', desc: 'Unlock 75 achievements', target: 75, progress: achCountProg(75), check: (p) => Object.keys(p.achievements || {}).length >= 75 },
  { id: 'ach_100',           cat: 'secret',  rarity: 'epic',      icon: 'crown',    secret: true, name: 'Completionist', desc: 'Unlock 100 achievements', target: 100, progress: achCountProg(100), check: (p) => Object.keys(p.achievements || {}).length >= 100 },
  { id: 'ach_150',           cat: 'secret',  rarity: 'epic',      icon: 'crown',    secret: true, name: 'Grand collector', desc: 'Unlock 150 achievements', target: 150, progress: achCountProg(150), check: (p) => Object.keys(p.achievements || {}).length >= 150 },
  { id: 'ach_200',           cat: 'secret',  rarity: 'legendary', icon: 'crown',    secret: true, name: 'Mythical collector', desc: 'Unlock 200 achievements', target: 200, progress: achCountProg(200), check: (p) => Object.keys(p.achievements || {}).length >= 200 },
  { id: 'ach_250',           cat: 'secret',  rarity: 'legendary', icon: 'crown',    secret: true, name: 'Ascended', desc: 'Unlock 250 achievements', target: 250, progress: achCountProg(250), check: (p) => Object.keys(p.achievements || {}).length >= 250 },
  { id: 'ach_300',           cat: 'secret',  rarity: 'legendary', icon: 'crown',    secret: true, name: 'Transcendent', desc: 'Unlock 300 achievements', target: 300, progress: achCountProg(300), check: (p) => Object.keys(p.achievements || {}).length >= 300 },
  { id: 'ach_350',           cat: 'secret',  rarity: 'legendary', icon: 'crown',    secret: true, name: 'Living pantheon', desc: 'Unlock 350 achievements', target: 350, progress: achCountProg(350), check: (p) => Object.keys(p.achievements || {}).length >= 350 },
  { id: 'ach_400',           cat: 'secret',  rarity: 'legendary', icon: 'crown',    secret: true, name: 'Eternal curator', desc: 'Unlock 400 achievements', target: 400, progress: achCountProg(400), check: (p) => Object.keys(p.achievements || {}).length >= 400 },
  { id: 'ach_450',           cat: 'secret',  rarity: 'legendary', icon: 'crown',    secret: true, name: 'God of mosaics', desc: 'Unlock 450 achievements', target: 450, progress: achCountProg(450), check: (p) => Object.keys(p.achievements || {}).length >= 450 },
]);

export const ACH_MAP = Object.assign(Object.create(null), Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]))); // без прототипа: «__proto__» и «constructor» из чужих визиток не пройдут проверку

// Hundreds of tag and tag-combo achievements come almost for free, so each of them is worth half
const HALF_XP = /^(ad|art)_(tag|combo|fan)_/;
export const achXp = (a) => Math.round((RARITIES[a?.rarity]?.xp || 25) * (HALF_XP.test(a?.id) ? 0.5 : 1));

export function isUnlocked(item, profile) {
  if (!item?.unlock) return true;
  if (item.unlock.type === 'level') return levelFromXp(profile.xp).level >= item.unlock.value;
  if (item.unlock.type === 'ach') return !!profile.achievements?.[item.unlock.value];
  return false;
}

/** Achievements this profile may know about. */
export const visibleAchievements = (profile) => (afterDarkOpen(profile) ? ACHIEVEMENTS : ACHIEVEMENTS.filter((a) => !achHidden(a, profile)));
const visibleCount = (profile) => Object.keys(profile.achievements || {}).filter((id) => !achHidden(ACH_MAP[id], profile)).length;

/** A cosmetic item that belongs to an achievement hidden from this profile. */
export const itemHidden = (item, profile) => item?.unlock?.type === 'ach' && achHidden(ACH_MAP[item.unlock.value], profile);

/** How a profile or a player card looks to the viewer: hidden items are replaced by the basic ones, the data is not changed. */
export function visibleLook(src, viewer) {
  if (!src || afterDarkOpen(viewer)) return src;
  const out = { ...src };
  if (itemHidden(FRAME_MAP[src.frame], viewer)) out.frame = 'none';
  if (itemHidden(BANNER_MAP[src.banner], viewer)) out.banner = 'warm_wood';
  if (itemHidden(TITLE_MAP[src.title], viewer)) out.title = 'newcomer';
  if (itemHidden(AVATAR_MAP[src.avatarPreset], viewer)) out.avatarPreset = 'puzzle';
  if (src.avatar?.kind === 'preset' && itemHidden(AVATAR_MAP[src.avatar.id], viewer)) out.avatar = { kind: 'preset', id: 'puzzle' };
  if (Array.isArray(src.showcase)) out.showcase = src.showcase.filter((id) => !achHidden(ACH_MAP[id], viewer));
  return out;
}

/** Everything the levels in (from, to] give, the highest level first. Items: { type, item, level }. */
export function levelRewards(from, to) {
  const of = (type, list) => list.filter((x) => x.unlock?.type === 'level' && x.unlock.value > from && x.unlock.value <= to)
    .map((item) => ({ type, item, level: item.unlock.value }));
  return [
    ...EXTRAS.flatMap((x) => of(x.kind, [x])), ...of('frame', FRAMES), ...of('banner', BANNERS), ...of('avatar', AVATAR_PRESETS), ...of('title', TITLES),
  ].sort((a, b) => b.level - a.level);
}
/** The closest levels that give something: [{ level, xpLeft, rewards }]. */
export function nextRewards(profile, count = 2) {
  const now = levelFromXp(profile.xp);
  const out = [];
  let xpLeft = now.needed - now.current;
  for (let level = now.level + 1; level <= MAX_LEVEL && out.length < count; level++) {
    const rewards = levelRewards(level - 1, level).filter((r) => playHas(profile, 'look') || extraOf(r.type, r.item.id));
    if (rewards.length) out.push({ level, xpLeft, rewards });
    xpLeft += xpToNextLevel(level);
  }
  return out;
}

export const MAX_GOALS = 3;
/** Achievements the player has pinned as goals, without those already earned or hidden. */
export const activeGoals = (profile) => (profile.goals || []).map((id) => ACH_MAP[id]).filter((a) => a && !profile.achievements?.[a.id] && !achHidden(a, profile));

export function unlockHint(item) {
  if (!item?.unlock) return '';
  if (item.unlock.type === 'level') return `Level ${item.unlock.value}`;
  if (item.unlock.type === 'ach') return `Achievement "${ACH_MAP[item.unlock.value]?.name || item.unlock.value}"`;
  return '';
}

// ---------- Даты и серии ----------
export function dateKey(ts = Date.now()) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function prevDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d - 1);
  return dateKey(dt.getTime());
}

const isActiveDay = (d) => (d?.snaps || 0) > 0 || (d?.activeMs || 0) >= 60000 || (d?.puzzles || 0) > 0;

export function calcStreak(daily, today = dateKey()) {
  if (!daily) return { current: 0, best: 0 };
  const active = new Set(Object.entries(daily).filter(([, v]) => isActiveDay(v)).map(([k]) => k));
  let current = 0;
  let cursor = active.has(today) ? today : prevDateKey(today);
  while (active.has(cursor)) {
    current++;
    cursor = prevDateKey(cursor);
  }
  const sorted = [...active].sort();
  let best = 0, run = 0, prev = null;
  for (const k of sorted) {
    if (prev && prevDateKey(k) === prev) run++;
    else run = 1;
    if (run > best) best = run;
    prev = k;
  }
  return { current, best };
}

// The longest streak achievement needs 1000 days
function pruneDaily(daily) {
  const keys = Object.keys(daily);
  if (keys.length <= 1200) return;
  keys.sort();
  for (const k of keys.slice(0, keys.length - 1200)) delete daily[k];
}

// ---------- Модель профиля ----------
export function emptyStats() {
  return {
    snaps: 0,
    comboSnaps: 0,
    activeDays: 0,
    questsDone: 0,
    questSets: 0,
    ...AD_STATS,
    weeklyQuests: 0,
    puzzles500: 0,
    museumPuzzles: 0,
    lunchPuzzles: 0,
    hardcoreMaxPieces: 0,
    puzzlesCompleted: 0,
    realPuzzlesCompleted: 0,
    puzzles1000: 0,
    puzzles2000: 0,
    piecesCompleted: 0,
    maxPuzzlePieces: 0,
    totalPoints: 0,
    activeMs: 0,
    roomsCreated: 0,
    tablesCreated: 0,
    maxTablesInRoom: 0,
    videosExported: 0,
    flips: 0,
    undos: 0,
    coopPuzzles: 0,
    coopSnaps: 0,
    maxCoopPlayers: 1,
    fairPlayPuzzles: 0,
    fairPlayMaxPieces: 0,
    lockedFairPlayPuzzles: 0,
    lockedFairPlayMaxPieces: 0,
    lockedFairPlayRotPuzzles: 0,
    hardcoreTrinityPuzzles: 0,
    boxPuzzles: 0,
    zenPuzzles: 0,
    videoPuzzles: 0,
    videoFairPlayPuzzles: 0,
    poolPuzzles: 0,
    strictSnapPuzzles: 0,
    noLockPuzzles: 0,
    noMultiPuzzles: 0,
    stickyPuzzles: 0,
    rotModePuzzles: 0,
    rotModeMaxPieces: 0,
    stickyRotPuzzles: 0,
    gauntletPuzzles: 0,
    anonPuzzles: 0,
    sheetMaxPictures: 0,
    chaosRotPuzzles: 0,
    chaosAbsurdPuzzles: 0,
    mysteryPuzzles: 0,
    rotFlipPuzzles: 0,
    doubleSidedPuzzles: 0,
    weekendPuzzles: 0,
    rotationPuzzles: 0,
    flipPuzzles: 0,
    squarePuzzles: 0,
    chaosMaxPuzzles: 0,
    keyboardOnlyPuzzles: 0,
    keyboardOnlyFairPuzzles: 0,
    monoFairPuzzles: 0,
    blankCanvasPuzzles: 0,
    blankCanvas1000Puzzles: 0,
    frameFirstPuzzles: 0,
    centerFirstPuzzles: 0,
    androidPuzzles: 0,
    armPuzzles: 0,
    booruPuzzles: 0,
    booruVideoPuzzles: 0,
    sprint100Puzzles: 0,
    sprint200Puzzles: 0,
    fastPuzzles: 0,
    fast100Puzzles: 0,
    fast300Puzzles: 0,
    fast500Puzzles: 0,
    fast1000Puzzles: 0,
    slowBurnPuzzles: 0,
    marathonPuzzles: 0,
    snailPuzzles: 0,
    tinyPuzzles: 0,
    comebackPuzzles: 0,
    archaeologistPuzzles: 0,
    midnightCompletePuzzles: 0,
    dawnCompletePuzzles: 0,
    squareFairRotPuzzles: 0,
    adNsfwPuzzles: 0,
    adNsfwMaxPieces: 0,
    adNsfw1000Puzzles: 0,
    adNsfwFair150Puzzles: 0,
    adNsfwFair500Puzzles: 0,
    adNsfwLockedRotPuzzles: 0,
    adNsfwVideoPuzzles: 0,
    adNsfwBoxPuzzles: 0,
    adNsfwFlipPuzzles: 0,
    adNsfwDoublePuzzles: 0,
    adNsfwChaosPuzzles: 0,
    adNsfwMysteryPuzzles: 0,
    adNsfwKeyboardPuzzles: 0,
    adNsfwFrameFirstPuzzles: 0,
    adNsfwCenterFirstPuzzles: 0,
    adNsfwFastPuzzles: 0,
    adNsfwSlowPuzzles: 0,
    adNsfwCoopPuzzles: 0,
    adNsfwNightPuzzles: 0,
    adNsfwZenRotPuzzles: 0,
    artPuzzles: 0,
    artMaxPieces: 0,
    art1000Puzzles: 0,
    artFairPuzzles: 0,
    fossilPuzzles: 0,
    rebindMove: 0,
    boxEmptied: 0,
    bestSnapBurst: 0,
    streakDays: 0,
    bestStreakDays: 0,
    friendCount: 0,
    cutStylesCompleted: [],
    booruBoardsCompleted: [],
    adNsfwBoardsCompleted: [],
    adTagGroupsCompleted: [],
    adCombosCompleted: [],
    adTagCounts: {},
    artTagGroupsCompleted: [],
    artCombosCompleted: [],
    artTagCounts: {},
    devicesCompleted: [],
    settingsTouched: [],
    themesTried: [],
    themeMs: {},
    eventSnaps: {},
    eventPuzzles: {},
    eventSeasons: [],
    monthsCompleted: [],
    hoursPlayed: [],
    daily: {},
    completedRoomIds: [],
    sheetRoomIds: [], // completed puzzles of many pictures
    booruRoomIds: [], // completed rooms whose board tags are already counted
    migratedRoomSnaps: {},
    migratedRoomMs: {},
  };
}

const STAT_ARRAY_KEYS = [
  'completedRoomIds', 'sheetRoomIds', 'booruRoomIds', 'cutStylesCompleted', 'booruBoardsCompleted', 'adNsfwBoardsCompleted',
  'adTagGroupsCompleted', 'adCombosCompleted', 'artTagGroupsCompleted', 'artCombosCompleted',
  'devicesCompleted', 'settingsTouched', 'themesTried',
  'eventSeasons', 'monthsCompleted', 'hoursPlayed',
];
const STAT_MAP_KEYS = ['migratedRoomSnaps', 'migratedRoomMs', 'themeMs', 'adTagCounts', 'artTagCounts', 'eventSnaps', 'eventPuzzles'];

function pushUniqueStat(stats, key, val, maxLen = 200) {
  if (!val) return false;
  if (!Array.isArray(stats[key])) stats[key] = [];
  if (stats[key].includes(val) || stats[key].length >= maxLen) return false;
  stats[key].push(val);
  return true;
}

export function mergeProfileStats(cur, imp) {
  const base = emptyStats();
  const a = cur && typeof cur === 'object' ? cur : {};
  const b = imp && typeof imp === 'object' ? imp : {};
  const out = { ...base, ...a };

  for (const [k, def] of Object.entries(base)) {
    if (typeof def === 'number') {
      out[k] = Math.max(Number(a[k]) || 0, Number(b[k]) || 0);
    }
  }
  for (const k of STAT_ARRAY_KEYS) {
    out[k] = [...new Set([
      ...(Array.isArray(a[k]) ? a[k] : []),
      ...(Array.isArray(b[k]) ? b[k] : []),
    ])];
  }
  for (const mapKey of STAT_MAP_KEYS) {
    const m = {};
    for (const [k, val] of Object.entries(a[mapKey] || {})) m[k] = Number(val) || 0;
    for (const [k, val] of Object.entries(b[mapKey] || {})) m[k] = Math.max(Number(m[k]) || 0, Number(val) || 0);
    out[mapKey] = m;
  }

  const daily = {};
  for (const [day, d] of Object.entries(a.daily || {})) {
    daily[day] = {
      snaps: Number(d?.snaps) || 0,
      puzzles: Number(d?.puzzles) || 0,
      activeMs: Number(d?.activeMs) || 0,
    };
  }
  for (const [day, d] of Object.entries(b.daily || {})) {
    const curD = daily[day] || { snaps: 0, puzzles: 0, activeMs: 0 };
    daily[day] = {
      snaps: Math.max(curD.snaps, Number(d?.snaps) || 0),
      puzzles: Math.max(curD.puzzles, Number(d?.puzzles) || 0),
      activeMs: Math.max(curD.activeMs, Number(d?.activeMs) || 0),
    };
  }
  out.daily = daily;
  // an archive of an older version has no such counter
  out.puzzles500 = Math.max(out.puzzles500, out.puzzles1000, out.maxPuzzlePieces >= 500 ? 1 : 0);
  out.activeDays = Math.max(out.activeDays, Object.values(daily).filter(isActiveDay).length);
  return out;
}

export function createProfile({ id, name = 'Player', color = '#e9a84c', avatarPreset = 'puzzle', play = null, big = false, now = Date.now() } = {}) {
  return {
    v: 1,
    id: id || ('p_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 7)),
    name: String(name || 'Player').trim().slice(0, 24) || 'Player',
    color: /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#e9a84c',
    bio: '',
    avatar: { kind: 'preset', id: AVATAR_MAP[avatarPreset] ? avatarPreset : 'puzzle' },
    frame: 'none',
    banner: 'warm_wood',
    title: 'newcomer',
    showcase: [],
    createdAt: now,
    lastActiveAt: now,
    xp: 0,
    xpCarry: 0, // fraction of a point left over from the last snap
    xpDay: { day: '', rooms: 0, videos: 0 }, // what has already been rewarded today
    quests: sanitizeQuests(),
    play: sanitizePlay(play), // which parts of the game around the puzzles are shown, see play-style.js
    goals: [],                // ids of pinned achievements
    big: sanitizeBig({ on: big === true }), // the optional Big picture, see big-picture.js
    roll: sanitizeRollData(null), // wishes and own sets for random pictures, see board-roll.js
    afterDark: false, // the hidden 18+ category, see content-policy.js
    achievements: {},
    stats: emptyStats(),
    friends: [],
    folders: [],
  };
}

export function migrateProfile(raw) {
  const base = createProfile({ id: raw?.id, name: raw?.name, color: raw?.color, now: raw?.createdAt || Date.now() });
  if (!raw || typeof raw !== 'object') return base;
  const p = {
    ...base,
    ...raw,
    v: 1,
    name: String(raw.name || base.name).trim().slice(0, 24) || 'Player',
    color: /^#[0-9a-f]{6}$/i.test(raw.color || '') ? raw.color : base.color,
    bio: String(raw.bio || '').slice(0, 120),
    avatar: raw.avatar?.kind === 'custom' && typeof raw.avatar.file === 'string'
      ? { kind: 'custom', file: raw.avatar.file }
      : { kind: 'preset', id: AVATAR_MAP[raw.avatar?.id] ? raw.avatar.id : 'puzzle' },
    frame: FRAME_MAP[raw.frame] ? raw.frame : 'none',
    banner: BANNER_MAP[raw.banner] ? raw.banner : 'warm_wood',
    title: TITLE_MAP[raw.title] ? raw.title : 'newcomer',
    showcase: Array.isArray(raw.showcase) ? raw.showcase.filter((id) => ACH_MAP[id]).slice(0, MAX_SHOWCASE) : [],
    xp: Math.max(0, Number(raw.xp) || 0),
    xpCarry: Math.max(0, Math.min(1, Number(raw.xpCarry) || 0)),
    xpDay: { day: String(raw.xpDay?.day || '').slice(0, 10), rooms: Math.max(0, raw.xpDay?.rooms | 0), videos: Math.max(0, raw.xpDay?.videos | 0) },
    quests: sanitizeQuests(raw.quests),
    play: sanitizePlay(raw.play),
    goals: Array.isArray(raw.goals) ? [...new Set(raw.goals)].filter((id) => ACH_MAP[id]).slice(0, MAX_GOALS) : [],
    big: sanitizeBig(raw.big),
    roll: raw.roll ? sanitizeRollData(raw.roll) : null, // null: a profile from before, it starts with the wishes of this device
    afterDark: raw.afterDark === true,
    achievements: raw.achievements && typeof raw.achievements === 'object' ? { ...raw.achievements } : {},
    stats: { ...emptyStats(), ...(raw.stats || {}) },
    friends: Array.isArray(raw.friends) ? raw.friends.map(sanitizeFriend).filter(Boolean) : [],
    folders: sanitizeFolders(raw.folders),
  };
  if (!p.stats.daily || typeof p.stats.daily !== 'object') p.stats.daily = {};
  for (const k of STAT_ARRAY_KEYS) if (!Array.isArray(p.stats[k])) p.stats[k] = [];
  for (const k of STAT_MAP_KEYS) if (!p.stats[k] || typeof p.stats[k] !== 'object') p.stats[k] = {};
  p.stats.friendCount = Math.max(p.stats.friendCount || 0, p.friends.length);
  // Profiles made before these counters existed: restore what the saved data still tells
  // It is not known which rooms were counted before: take all of them, so that nothing counts twice
  if (raw.stats && raw.stats.booruRoomIds == null) p.stats.booruRoomIds = p.stats.booruPuzzles > 0 ? [...p.stats.completedRoomIds] : [];
  if (raw.stats && raw.stats.activeDays == null) p.stats.activeDays = Object.values(p.stats.daily).filter(isActiveDay).length;
  if (raw.stats && raw.stats.puzzles500 == null) p.stats.puzzles500 = Math.max(p.stats.puzzles1000 || 0, p.stats.maxPuzzlePieces >= 500 ? 1 : 0);
  if (raw.stats && raw.stats.eventSeasons == null) {
    p.stats.eventSeasons = EVENT_IDS.filter((id) => p.achievements[eventAchId(id, 1)] > 0).map((id) => eventSeason(id, p.achievements[eventAchId(id, 1)]));
  }
  return p;
}

// ---------- Трекер событий и проверка достижений ----------
/** Adds to the day's totals and returns the XP bonus for the first activity of the day. */
function touchDaily(p, ts, add = {}, retro = false) {
  const k = dateKey(ts);
  const d = p.stats.daily[k] || (p.stats.daily[k] = { snaps: 0, activeMs: 0, puzzles: 0 });
  const wasActive = isActiveDay(d);
  if (add.snaps) d.snaps += add.snaps;
  if (add.activeMs) d.activeMs += add.activeMs;
  if (add.puzzles) d.puzzles += add.puzzles;
  if (wasActive) return 0; // the streak can only change when a day becomes active
  pruneDaily(p.stats.daily);
  const st = calcStreak(p.stats.daily, retro ? dateKey() : k);
  p.stats.streakDays = st.current;
  p.stats.bestStreakDays = Math.max(p.stats.bestStreakDays || 0, st.best);
  if (!isActiveDay(d)) return 0;
  p.stats.activeDays = (p.stats.activeDays || 0) + 1;
  return 30 + (retro ? 0 : 10 * Math.min(14, st.current));
}

/** How many of n repeated actions still give XP today. Creating rooms and exporting videos must not become a farm. */
function rewardedToday(p, now, key, n, cap) {
  const day = dateKey(now);
  if (p.xpDay?.day !== day) p.xpDay = { day, rooms: 0, videos: 0 };
  const left = Math.max(0, Math.min(n, cap - p.xpDay[key]));
  p.xpDay[key] += left;
  return left;
}

export function checkAchievements(p, ev = null, now = Date.now()) {
  const unlocked = [];
  // Up to 3 passes so chained meta-achievements (tag master -> ach_50/75/100) resolve immediately
  for (let pass = 0; pass < 3; pass++) {
    let found = false;
    for (const a of ACHIEVEMENTS) {
      if (p.achievements[a.id] || achHidden(a, p)) continue;
      if (a.check(p, ev)) {
        p.achievements[a.id] = now;
        const xp = achXp(a);
        p.xp += xp;
        unlocked.push({ ...a, xp });
        found = true;
      }
    }
    if (!found) break;
  }
  return unlocked;
}

function normalizeDevicePlatform(raw) {
  const s = String(raw || '').toLowerCase();
  if (s === 'win32' || s === 'windows') return 'windows';
  if (s === 'darwin' || s === 'mac' || s === 'macos') return 'mac';
  if (s === 'linux') return 'linux';
  if (s === 'android' || s === 'ios' || s === 'mobile') return 'android';
  return null;
}

function isArmArch(raw) {
  return /^(arm|aarch)/i.test(String(raw || ''));
}

/** Counts the board tags of a completed 300+ piece puzzle, once for every room. */
function countBooru(profile, ev, { pieces, activeMs, hour, now }) {
  // Booru-verified Art & Scenery + After Dark achievements (ONLY real Booru API data, 300+ pieces!)
  // A puzzle of many pictures counts once, with the themes of all its pictures; pairings need both themes on one picture
  const list = (ev.booruParts?.length ? ev.booruParts : [ev.booru]).filter((b) => b && typeof b === 'object' && typeof b.site === 'string' && b.site.trim());
  if (list.length) {
    const siteOf = (b) => b.site.trim().toLowerCase().slice(0, 24);
    const tagsOf = (b) => new Set((Array.isArray(b.tags) ? b.tags : []).map((x) => String(x || '').toLowerCase()));
    const sites = new Set(list.map(siteOf));
    if (ev.roomId) pushUniqueStat(profile.stats, 'booruRoomIds', String(ev.roomId), Infinity);
    profile.stats.booruPuzzles = (profile.stats.booruPuzzles || 0) + 1;
    for (const site of sites) pushUniqueStat(profile.stats, 'booruBoardsCompleted', site, 20);
    if (MUSEUM_SOURCES.some((x) => sites.has(x))) profile.stats.museumPuzzles = (profile.stats.museumPuzzles || 0) + 1;
    if (ev.isVideo) profile.stats.booruVideoPuzzles = (profile.stats.booruVideoPuzzles || 0) + 1;

    // Art & Scenery (famous painters, fine art, landscapes, architecture, worlds - any rating)
    const matchedArt = new Set();
    profile.stats.artTagCounts ||= {};
    for (const b of list) {
      const tagSet = tagsOf(b);
      const own = new Set(Object.entries(ART_TAG_GROUPS).filter(([, aliases]) => aliases.some((t) => tagSet.has(t))).map(([group]) => group));
      for (const group of own) matchedArt.add(group);
      for (const [combo, req] of Object.entries(ART_COMBOS)) if (req.every((g) => own.has(g))) pushUniqueStat(profile.stats, 'artCombosCompleted', combo, 40);
    }
    for (const group of matchedArt) {
      pushUniqueStat(profile.stats, 'artTagGroupsCompleted', group, 100);
      profile.stats.artTagCounts[group] = (profile.stats.artTagCounts[group] || 0) + 1;
    }
    if (matchedArt.size > 0 || list.some((b) => b.rating === 'sfw')) {
      profile.stats.artPuzzles = (profile.stats.artPuzzles || 0) + 1;
      if (pieces > (profile.stats.artMaxPieces || 0)) profile.stats.artMaxPieces = pieces;
      if (pieces >= 1000) profile.stats.art1000Puzzles = (profile.stats.art1000Puzzles || 0) + 1;
      if (ev.fairPlay) profile.stats.artFairPuzzles = (profile.stats.artFairPuzzles || 0) + 1;
    }

    // After Dark (NSFW/NSFL Booru-verified only)
    const adult = list.filter((b) => b.rating === 'nsfw' || b.rating === 'nsfl');
    if (adult.length) {
      profile.stats.adNsfwPuzzles = (profile.stats.adNsfwPuzzles || 0) + 1;
      for (const b of adult) pushUniqueStat(profile.stats, 'adNsfwBoardsCompleted', siteOf(b), 20);
      if (pieces > (profile.stats.adNsfwMaxPieces || 0)) profile.stats.adNsfwMaxPieces = pieces;
      if (pieces >= 1000) profile.stats.adNsfw1000Puzzles = (profile.stats.adNsfw1000Puzzles || 0) + 1;
      if (ev.fairPlay) profile.stats.adNsfwFair150Puzzles = (profile.stats.adNsfwFair150Puzzles || 0) + 1;
      if (ev.fairPlay && pieces >= 500) profile.stats.adNsfwFair500Puzzles = (profile.stats.adNsfwFair500Puzzles || 0) + 1;
      if (ev.fairPlay && ev.lockRules && ev.rotation) profile.stats.adNsfwLockedRotPuzzles = (profile.stats.adNsfwLockedRotPuzzles || 0) + 1;
      if (ev.isVideo) profile.stats.adNsfwVideoPuzzles = (profile.stats.adNsfwVideoPuzzles || 0) + 1;
      if (ev.boxMode) profile.stats.adNsfwBoxPuzzles = (profile.stats.adNsfwBoxPuzzles || 0) + 1;
      if (ev.flip) profile.stats.adNsfwFlipPuzzles = (profile.stats.adNsfwFlipPuzzles || 0) + 1;
      if (ev.doubleSided) profile.stats.adNsfwDoublePuzzles = (profile.stats.adNsfwDoublePuzzles || 0) + 1;
      if ((ev.chaos | 0) >= 4) profile.stats.adNsfwChaosPuzzles = (profile.stats.adNsfwChaosPuzzles || 0) + 1;
      if (ev.mystery || ev.fromPool) profile.stats.adNsfwMysteryPuzzles = (profile.stats.adNsfwMysteryPuzzles || 0) + 1;
      if (ev.keyboardOnly) profile.stats.adNsfwKeyboardPuzzles = (profile.stats.adNsfwKeyboardPuzzles || 0) + 1;
      if (ev.frameFirst) profile.stats.adNsfwFrameFirstPuzzles = (profile.stats.adNsfwFrameFirstPuzzles || 0) + 1;
      if (ev.centerFirst) profile.stats.adNsfwCenterFirstPuzzles = (profile.stats.adNsfwCenterFirstPuzzles || 0) + 1;
      if (activeMs > 0 && activeMs <= 25 * 60000) profile.stats.adNsfwFastPuzzles = (profile.stats.adNsfwFastPuzzles || 0) + 1;
      if (activeMs >= 2 * 3600000) profile.stats.adNsfwSlowPuzzles = (profile.stats.adNsfwSlowPuzzles || 0) + 1;
      if (ev.coop) profile.stats.adNsfwCoopPuzzles = (profile.stats.adNsfwCoopPuzzles || 0) + 1;
      if (hour >= 0 && hour < 5) profile.stats.adNsfwNightPuzzles = (profile.stats.adNsfwNightPuzzles || 0) + 1;
      if (ev.zen && ev.rotation) profile.stats.adNsfwZenRotPuzzles = (profile.stats.adNsfwZenRotPuzzles || 0) + 1;
      const matchedGroups = new Set();
      profile.stats.adTagCounts ||= {};
      let mostThemes = 0; // on one picture
      for (const b of adult) {
        const tagSet = tagsOf(b);
        const own = new Set(Object.entries(ALL_AD_TAG_GROUPS).filter(([group, aliases]) => themeMatches(group, aliases, tagSet)).map(([group]) => group));
        for (const group of own) matchedGroups.add(group);
        mostThemes = Math.max(mostThemes, own.size);
        for (const [combo, req] of Object.entries(ALL_AD_COMBOS)) if (req.every((g) => own.has(g))) pushUniqueStat(profile.stats, 'adCombosCompleted', combo, 200);
      }
      for (const group of matchedGroups) {
        pushUniqueStat(profile.stats, 'adTagGroupsCompleted', group, 300);
        profile.stats.adTagCounts[group] = (profile.stats.adTagCounts[group] || 0) + 1;
      }
      countAfterDark(profile.stats, ev, { pieces, activeMs, themes: mostThemes, now });
    }
  }
}

/** A completed 300+ piece puzzle of many pictures. The list of rooms lets older puzzles count later, but only once. */
function countSheet(profile, roomId, pictures) {
  if (!roomId || !((pictures | 0) >= 2) || profile.stats.sheetRoomIds.includes(roomId)) return false;
  profile.stats.sheetRoomIds.push(roomId);
  profile.stats.sheetMaxPictures = Math.max(profile.stats.sheetMaxPictures || 0, pictures | 0);
  return true;
}

export function applyProfileEvent(profile, ev) {
  const now = ev?.ts || Date.now();
  const oldLevel = levelFromXp(profile.xp).level;
  const xpBefore = profile.xp;
  const holiday = activeHoliday(now);
  const holidayIds = holidaysForDate(now).map((h) => h.id);
  const holidayMult = holiday ? (1 + holiday.xpBonus) : 1;
  const when = new Date(now);
  const evWithMeta = ev ? { ...ev, holidays: holidayIds, month: when.getMonth() + 1, date: when.getDate(), hourNow: when.getHours() } : null;
  let changed = false;
  let counted = true; // false for a puzzle that has been completed before
  let diffMult = 1;

  switch (ev?.type) {
    case 'snap': {
      const n = Math.max(1, ev.n | 0);
      const pts = Math.max(0, Math.min(100000, ev.pts | 0));
      diffMult = difficultyMultiplier(ev);
      profile.stats.snaps += n;
      if (pts > 0) profile.stats.totalPoints = (profile.stats.totalPoints || 0) + pts;
      if (ev.coop) profile.stats.coopSnaps += n;
      if (ev.burst > profile.stats.bestSnapBurst) profile.stats.bestSnapBurst = ev.burst;
      if ((ev.combo | 0) >= 10) profile.stats.comboSnaps = (profile.stats.comboSnaps || 0) + n;
      pushUniqueStat(profile.stats, 'hoursPlayed', String(when.getHours()), 24);
      for (const id of holidayIds) {
        profile.stats.eventSnaps ||= {};
        profile.stats.eventSnaps[id] = (profile.stats.eventSnaps[id] || 0) + n;
        pushUniqueStat(profile.stats, 'eventSeasons', eventSeason(id, now), 2000);
      }
      // The fraction is kept for the next snap, so small bonuses are not lost in rounding
      const gain = n * diffMult * holidayMult + (profile.xpCarry || 0);
      const whole = Math.floor(gain + 1e-6);
      profile.xpCarry = Math.max(0, gain - whole);
      profile.xp += whole;
      profile.xp += touchDaily(profile, now, { snaps: n });
      profile.lastActiveAt = now;
      changed = true;
      break;
    }
    case 'tick': {
      const ms = Math.max(0, Math.min(300000, ev.ms | 0));
      if (ms > 0) {
        profile.stats.activeMs += ms;
        if (typeof ev.theme === 'string' && ev.theme) {
          const tk = ev.theme.slice(0, 32);
          profile.stats.themeMs ||= {};
          profile.stats.themeMs[tk] = (profile.stats.themeMs[tk] || 0) + ms;
        }
        profile.xp += touchDaily(profile, now, { activeMs: ms });
        profile.lastActiveAt = now;
        changed = true;
      }
      break;
    }
    case 'complete': {
      const rid = ev.roomId ? String(ev.roomId) : null;
      counted = !rid || !profile.stats.completedRoomIds.includes(rid);
      if (counted) {
        if (rid) profile.stats.completedRoomIds.push(rid);
        const pieces = Math.max(1, ev.pieces | 0);
        const isReal = pieces >= MIN_ACH_PIECES;
        const activeMs = Math.max(0, Number(ev.activeMs) || 0);
        const hour = Number.isInteger(ev.hour) ? ev.hour : new Date(now).getHours();

        profile.stats.puzzlesCompleted += 1;
        if (isReal) profile.stats.realPuzzlesCompleted = (profile.stats.realPuzzlesCompleted || 0) + 1;
        if (pieces >= 500) profile.stats.puzzles500 = (profile.stats.puzzles500 || 0) + 1;
        if (pieces >= 1000) profile.stats.puzzles1000 = (profile.stats.puzzles1000 || 0) + 1;
        if (pieces >= 2000) profile.stats.puzzles2000 = (profile.stats.puzzles2000 || 0) + 1;
        profile.stats.piecesCompleted += pieces;
        if (pieces > profile.stats.maxPuzzlePieces) profile.stats.maxPuzzlePieces = pieces;
        // Low-tier warm-up speed sprints (100+ / 200+)
        if (pieces >= 100 && activeMs > 0 && activeMs <= 8 * 60000) profile.stats.sprint100Puzzles = (profile.stats.sprint100Puzzles || 0) + 1;
        if (pieces >= 200 && activeMs > 0 && activeMs <= 15 * 60000) profile.stats.sprint200Puzzles = (profile.stats.sprint200Puzzles || 0) + 1;

        // Mode & challenge stats (anti-cheese: strict 300+ pieces minimum everywhere)
        if (isReal) {
          for (const id of holidayIds) {
            profile.stats.eventPuzzles ||= {};
            profile.stats.eventPuzzles[id] = (profile.stats.eventPuzzles[id] || 0) + 1;
          }
          pushUniqueStat(profile.stats, 'monthsCompleted', String(when.getMonth() + 1), 12);
          if (hour >= 12 && hour < 14) profile.stats.lunchPuzzles = (profile.stats.lunchPuzzles || 0) + 1;
          if (ev.rotation) profile.stats.rotationPuzzles += 1;
          if (ev.flip) profile.stats.flipPuzzles += 1;
          if (ev.rotation && ev.flip) profile.stats.rotFlipPuzzles = (profile.stats.rotFlipPuzzles || 0) + 1;
          if (ev.doubleSided) profile.stats.doubleSidedPuzzles = (profile.stats.doubleSidedPuzzles || 0) + 1;
          if (ev.sticky) profile.stats.stickyPuzzles = (profile.stats.stickyPuzzles || 0) + 1;
          if (ev.rot) {
            profile.stats.rotModePuzzles = (profile.stats.rotModePuzzles || 0) + 1;
            profile.stats.rotModeMaxPieces = Math.max(profile.stats.rotModeMaxPieces || 0, pieces);
          }
          if (ev.sticky && ev.rot) {
            profile.stats.stickyRotPuzzles = (profile.stats.stickyRotPuzzles || 0) + 1;
            if (ev.rotation && ev.flip && ev.fairPlay && ev.lockRules) profile.stats.gauntletPuzzles = (profile.stats.gauntletPuzzles || 0) + 1;
          }
          if (ev.anon && ev.coop) profile.stats.anonPuzzles = (profile.stats.anonPuzzles || 0) + 1;
          countSheet(profile, rid, ev.pictures);
          if (ev.mystery) profile.stats.mysteryPuzzles = (profile.stats.mysteryPuzzles || 0) + 1;
          if (ev.fromPool) profile.stats.poolPuzzles = (profile.stats.poolPuzzles || 0) + 1;
          if (ev.isVideo) profile.stats.videoPuzzles = (profile.stats.videoPuzzles || 0) + 1;
          if (ev.isVideo && ev.fairPlay) profile.stats.videoFairPlayPuzzles = (profile.stats.videoFairPlayPuzzles || 0) + 1;
          if (ev.style === 'square') profile.stats.squarePuzzles += 1;
          if ((ev.chaos | 0) >= 4) profile.stats.chaosMaxPuzzles += 1;
          if ((ev.chaos || 0) >= 3 && ev.rotation) profile.stats.chaosRotPuzzles = (profile.stats.chaosRotPuzzles || 0) + 1;
          if ((ev.chaos || 0) >= 5.5) profile.stats.chaosAbsurdPuzzles = (profile.stats.chaosAbsurdPuzzles || 0) + 1;
          const cutKey = ev.style === 'square' ? 'square' : `chaos_${Math.max(0, Math.min(6, Math.round(+ev.chaos || 0)))}`;
          pushUniqueStat(profile.stats, 'cutStylesCompleted', cutKey, 20);
          if (ev.fairPlay) profile.stats.fairPlayPuzzles += 1;
          if (ev.fairPlay && pieces > (profile.stats.fairPlayMaxPieces || 0)) profile.stats.fairPlayMaxPieces = pieces;
          if (ev.fairPlay && ev.lockRules) profile.stats.lockedFairPlayPuzzles = (profile.stats.lockedFairPlayPuzzles || 0) + 1;
          if (ev.fairPlay && ev.lockRules && pieces > (profile.stats.lockedFairPlayMaxPieces || 0)) profile.stats.lockedFairPlayMaxPieces = pieces;
          if (ev.fairPlay && ev.lockRules && ev.rotation) profile.stats.lockedFairPlayRotPuzzles = (profile.stats.lockedFairPlayRotPuzzles || 0) + 1;
          if (ev.fairPlay && ev.lockRules && ev.rotation && ev.flip && ev.boxMode) {
            profile.stats.hardcoreTrinityPuzzles = (profile.stats.hardcoreTrinityPuzzles || 0) + 1;
            if (pieces > (profile.stats.hardcoreMaxPieces || 0)) profile.stats.hardcoreMaxPieces = pieces;
          }
          if (ev.style === 'square' && ev.fairPlay && ev.rotation) {
            profile.stats.squareFairRotPuzzles = (profile.stats.squareFairRotPuzzles || 0) + 1;
          }
          if (ev.boxMode) profile.stats.boxPuzzles = (profile.stats.boxPuzzles || 0) + 1;
          if (ev.zen) profile.stats.zenPuzzles = (profile.stats.zenPuzzles || 0) + 1;
          if (Number.isFinite(ev.snap) && ev.snap <= 0.145) profile.stats.strictSnapPuzzles = (profile.stats.strictSnapPuzzles || 0) + 1;
          if (ev.noLock) profile.stats.noLockPuzzles = (profile.stats.noLockPuzzles || 0) + 1;
          if (ev.noMultiSelect) profile.stats.noMultiPuzzles = (profile.stats.noMultiPuzzles || 0) + 1;

          // Keyboard-only (strictly verified via authoritative room usedPointer flag)
          if (ev.keyboardOnly) {
            profile.stats.keyboardOnlyPuzzles = (profile.stats.keyboardOnlyPuzzles || 0) + 1;
            if (ev.fairPlay && pieces >= 500) {
              profile.stats.keyboardOnlyFairPuzzles = (profile.stats.keyboardOnlyFairPuzzles || 0) + 1;
            }
          }

          // Solid / flat-colour challenge (analyzed once on completion from real puzzle image)
          const flatPct = Number(ev.flatPct);
          if (Number.isFinite(flatPct) && ev.fairPlay) {
            if (flatPct >= 55) profile.stats.monoFairPuzzles = (profile.stats.monoFairPuzzles || 0) + 1;
            if (pieces >= 500 && flatPct >= 70 && ev.lockRules) profile.stats.blankCanvasPuzzles = (profile.stats.blankCanvasPuzzles || 0) + 1;
            if (pieces >= 1000 && flatPct >= 60 && ev.lockRules) profile.stats.blankCanvas1000Puzzles = (profile.stats.blankCanvas1000Puzzles || 0) + 1;
          }

          // Frame-first / Inside-out (authoritatively tracked in Room.place)
          if (ev.frameFirst) profile.stats.frameFirstPuzzles = (profile.stats.frameFirstPuzzles || 0) + 1;
          if (ev.centerFirst) profile.stats.centerFirstPuzzles = (profile.stats.centerFirstPuzzles || 0) + 1;

          // Devices & architectures (zero background cost, recorded once on 300+ completion)
          const plat = normalizeDevicePlatform(ev.devicePlatform);
          if (plat) {
            pushUniqueStat(profile.stats, 'devicesCompleted', plat, 16);
            if (plat === 'android') profile.stats.androidPuzzles = (profile.stats.androidPuzzles || 0) + 1;
          }
          if (isArmArch(ev.deviceArch)) {
            pushUniqueStat(profile.stats, 'devicesCompleted', 'arm', 16);
            profile.stats.armPuzzles = (profile.stats.armPuzzles || 0) + 1;
          }

          countBooru(profile, ev, { pieces, activeMs, hour, now });

          // Social, speed, time & fun completions (strict 300+ pieces minimum)
          if (ev.coop) profile.stats.coopPuzzles += 1;
          if (activeMs > 0 && activeMs <= 45 * 60000) profile.stats.fastPuzzles += 1;
          if (activeMs > 0 && activeMs <= 25 * 60000) profile.stats.fast100Puzzles = (profile.stats.fast100Puzzles || 0) + 1;
          if (activeMs > 0 && activeMs <= 15 * 60000) profile.stats.fast300Puzzles = (profile.stats.fast300Puzzles || 0) + 1;
          if (pieces >= 500 && activeMs > 0 && activeMs <= 45 * 60000) profile.stats.fast500Puzzles = (profile.stats.fast500Puzzles || 0) + 1;
          if (pieces >= 1000 && activeMs > 0 && activeMs <= 2 * 3600000) profile.stats.fast1000Puzzles = (profile.stats.fast1000Puzzles || 0) + 1;
          if (activeMs >= 3 * 3600000) profile.stats.slowBurnPuzzles = (profile.stats.slowBurnPuzzles || 0) + 1;
          if (pieces >= 1000 && activeMs >= 10 * 3600000) profile.stats.marathonPuzzles = (profile.stats.marathonPuzzles || 0) + 1;
          if (pieces < 500 && activeMs >= 4 * 3600000) profile.stats.snailPuzzles = (profile.stats.snailPuzzles || 0) + 1;
          if (Number(ev.createdAt) > 0) {
            const ageMs = now - Number(ev.createdAt);
            if (ageMs >= 7 * 86400000) profile.stats.comebackPuzzles = (profile.stats.comebackPuzzles || 0) + 1;
            if (ageMs >= 30 * 86400000) profile.stats.archaeologistPuzzles = (profile.stats.archaeologistPuzzles || 0) + 1;
            if (ageMs >= 90 * 86400000) profile.stats.fossilPuzzles = (profile.stats.fossilPuzzles || 0) + 1;
          }
          if (hour >= 0 && hour < 4) profile.stats.midnightCompletePuzzles = (profile.stats.midnightCompletePuzzles || 0) + 1;
          if (hour >= 5 && hour < 8) profile.stats.dawnCompletePuzzles = (profile.stats.dawnCompletePuzzles || 0) + 1;
          const dow = new Date(now).getDay();
          if (dow === 0 || dow === 6) profile.stats.weekendPuzzles = (profile.stats.weekendPuzzles || 0) + 1;
        }

        diffMult = difficultyMultiplier(ev);
        // Big puzzles take more time per piece, so over 300 pieces the reward grows faster than the piece count
        const sizeBonus = Math.max(1, Math.pow(pieces / 300, 0.6));
        profile.xp += Math.round(pieces * 0.6 * sizeBonus * diffMult * holidayMult);
        profile.xp += touchDaily(profile, now, isReal ? { puzzles: 1 } : {}, !!ev.retro);
        profile.lastActiveAt = now;
        changed = true;
      }
      break;
    }
    case 'flip': {
      const n = Math.max(1, Math.min(500, ev.n | 0));
      profile.stats.flips = (profile.stats.flips || 0) + n;
      profile.lastActiveAt = now;
      changed = true;
      break;
    }
    case 'undo': {
      profile.stats.undos = (profile.stats.undos || 0) + 1;
      profile.lastActiveAt = now;
      changed = true;
      break;
    }
    case 'settings': {
      if (Array.isArray(ev.keys)) {
        for (const k of ev.keys) {
          if (typeof k === 'string' && pushUniqueStat(profile.stats, 'settingsTouched', k.slice(0, 40), 100)) changed = true;
        }
      }
      if (typeof ev.theme === 'string' && ev.theme) {
        if (pushUniqueStat(profile.stats, 'themesTried', ev.theme.slice(0, 32), 40)) changed = true;
      }
      if (ev.rebindMove && !(profile.stats.rebindMove > 0)) {
        profile.stats.rebindMove = 1;
        changed = true;
      }
      break;
    }
    case 'roomCreate': {
      const n = Math.max(1, ev.n | 0);
      profile.stats.roomsCreated += n;
      profile.xp += 10 * rewardedToday(profile, now, 'rooms', n, 5);
      profile.lastActiveAt = now;
      changed = true;
      break;
    }
    case 'tableCreate': {
      const n = Math.max(1, ev.n | 0);
      profile.stats.tablesCreated += n;
      if ((ev.totalTables | 0) > (profile.stats.maxTablesInRoom || 0)) {
        profile.stats.maxTablesInRoom = ev.totalTables | 0;
      }
      profile.lastActiveAt = now;
      changed = true;
      break;
    }
    case 'videoExport':
      profile.stats.videosExported += 1;
      profile.xp += 25 * rewardedToday(profile, now, 'videos', 1, 3);
      profile.lastActiveAt = now;
      changed = true;
      break;
    case 'boxEmptied':
      if ((ev.pieces | 0) >= MIN_ACH_PIECES) {
        profile.stats.boxEmptied += 1;
        changed = true;
      }
      break;
    case 'coopPlayers': {
      const n = Math.max(1, ev.count | 0);
      if (n > profile.stats.maxCoopPlayers) {
        profile.stats.maxCoopPlayers = n;
        changed = true;
      }
      break;
    }
    case 'friendAdded': {
      profile.stats.friendCount = Math.max(profile.stats.friendCount || 0, profile.friends.length);
      changed = true;
      break;
    }
    case 'afterDark':
      profile.afterDark = !!ev.on;
      changed = true;
      break;
    case 'check':
      changed = true;
      break;
  }

  const quests = ev && counted && !ev.retro ? advanceQuests(profile, ev, now) : [];
  for (const q of quests) {
    const key = q.kind === 'daily' ? 'questsDone' : q.kind === 'set' ? 'questSets' : q.kind === 'night' ? 'nightQuests' : 'weeklyQuests';
    profile.stats[key] = (profile.stats[key] || 0) + 1;
    profile.xp += q.xp;
    changed = true;
  }

  const unlocked = checkAchievements(profile, evWithMeta, now);
  if (unlocked.length) changed = true;
  let newLevel = levelFromXp(profile.xp).level;
  const big = ev && !ev.retro ? growBig(profile.big, { pieces: ev.type === 'complete' && counted ? ev.pieces | 0 : 0, levels: newLevel - oldLevel }, now) : null;
  if (big) changed = true;
  // A finished Big picture has its own achievements, and their XP may give one more level
  if (big?.done) {
    unlocked.push(...checkAchievements(profile, evWithMeta, now));
    const after = levelFromXp(profile.xp).level;
    growBig(profile.big, { levels: after - newLevel }, now);
    newLevel = after;
  }
  return {
    changed,
    xpGained: profile.xp - xpBefore,
    leveledUp: newLevel > oldLevel,
    oldLevel,
    newLevel,
    unlocked,
    quests,
    big,
    diffMult,
    holiday: holiday ? { id: holiday.id, name: holiday.name, xpBonus: holiday.xpBonus } : null,
  };
}

// Ретроактивный учёт уже существующих комнат при первом запуске/миграции
export function reconcileWithRooms(profile, rooms = []) {
  const now = Date.now();
  let changed = false;
  let totalRoomSnaps = 0;
  let totalRoomMs = 0;
  for (const r of rooms) {
    if (!r?.id) continue;
    totalRoomSnaps += Math.max(0, r.snaps | 0);
    totalRoomMs += Math.max(0, r.activeMs | 0);
    if (r.completedAt && !profile.stats.completedRoomIds.includes(r.id)) {
      applyProfileEvent(profile, {
        type: 'complete',
        roomId: r.id,
        pieces: r.pieces || 0,
        rotation: !!r.rotation,
        flip: !!r.flip,
        style: r.style,
        chaos: r.chaos,
        activeMs: r.activeMs || 0,
        ts: r.completedAt || now,
        retro: true, // an old room: it must not touch today's quests
      });
      changed = true;
    }
  }
  for (const r of rooms) {
    if (r?.id && r.completedAt && (r.pieces | 0) >= MIN_ACH_PIECES && countSheet(profile, String(r.id), r.pictures)) changed = true;
  }
  // Completed puzzles whose picture got its board tags later: only the tag achievements, without XP for the puzzle itself
  let lateTags = 0;
  for (const r of [...rooms].sort((a, b) => (a?.completedAt || 0) - (b?.completedAt || 0))) {
    if (!r?.id || !r.completedAt || !r.late || (r.pieces | 0) < MIN_ACH_PIECES || profile.stats.booruRoomIds.includes(r.id)) continue;
    countBooru(profile, { ...r.late, roomId: r.id, rotation: !!r.rotation, flip: !!r.flip, chaos: r.chaos }, {
      pieces: r.pieces | 0, activeMs: r.activeMs || 0, hour: new Date(r.completedAt).getHours(), now: r.completedAt,
    });
    lateTags++;
    changed = true;
  }
  if (totalRoomSnaps > profile.stats.snaps) {
    const diff = totalRoomSnaps - profile.stats.snaps;
    profile.stats.snaps = totalRoomSnaps;
    profile.xp += diff;
    changed = true;
  }
  if (totalRoomMs > profile.stats.activeMs) {
    profile.stats.activeMs = totalRoomMs;
    changed = true;
  }
  if (rooms.length > profile.stats.roomsCreated) {
    profile.stats.roomsCreated = rooms.length;
    changed = true;
  }
  const unlocked = checkAchievements(profile, { type: 'check' }, now);
  if (unlocked.length) changed = true;
  return { changed, unlocked, lateTags };
}

// ---------- Визитка для мультиплеера и её валидация ----------
export function buildProfileCard(source, avatarData = null) {
  const profile = visibleLook(source, source);
  const lv = levelFromXp(profile.xp);
  const card = {
    uid: profile.id,
    name: profile.name,
    color: profile.color,
    bio: profile.bio || '',
    level: lv.level,
    title: profile.title,
    frame: profile.frame,
    banner: profile.banner,
    avatarKind: avatarData ? 'custom' : 'preset',
    avatarPreset: profile.avatar?.kind === 'preset' ? profile.avatar.id : 'puzzle',
    showcase: (profile.showcase || []).filter((id) => profile.achievements?.[id]).slice(0, MAX_SHOWCASE),
    stats: {
      puzzles: profile.stats.puzzlesCompleted || 0,
      snaps: profile.stats.snaps || 0,
      activeMs: profile.stats.activeMs || 0,
      achievements: visibleCount(profile),
    },
  };
  if (avatarData && typeof avatarData === 'string' && avatarData.length <= CARD_MAX_AVATAR_BYTES) {
    card.avatarData = avatarData;
  }
  return card;
}

const DATA_IMG_RE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/;

export function sanitizeCard(raw, fallback = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const uid = typeof raw.uid === 'string' && /^[a-z0-9_-]{3,40}$/i.test(raw.uid) ? raw.uid : null;
  const name = String(raw.name || fallback.name || 'Player').trim().slice(0, 24) || 'Player';
  const color = /^#[0-9a-f]{6}$/i.test(raw.color || '') ? raw.color : (fallback.color || '#e0a030');
  const bio = String(raw.bio || '').trim().slice(0, 120);
  const level = Math.max(1, Math.min(MAX_LEVEL, (raw.level | 0) || 1));
  const title = TITLE_MAP[raw.title] ? raw.title : 'newcomer';
  const frame = FRAME_MAP[raw.frame] ? raw.frame : 'none';
  const banner = BANNER_MAP[raw.banner] ? raw.banner : 'warm_wood';
  const avatarPreset = AVATAR_MAP[raw.avatarPreset] ? raw.avatarPreset : 'puzzle';
  let avatarData = null;
  if (raw.avatarKind === 'custom' && typeof raw.avatarData === 'string' && raw.avatarData.length <= CARD_MAX_AVATAR_BYTES && DATA_IMG_RE.test(raw.avatarData)) {
    avatarData = raw.avatarData;
  }
  const showcase = Array.isArray(raw.showcase) ? raw.showcase.filter((id) => typeof id === 'string' && ACH_MAP[id]).slice(0, MAX_SHOWCASE) : [];
  const st = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  return {
    uid,
    name,
    color,
    bio,
    level,
    title,
    frame,
    banner,
    avatarKind: avatarData ? 'custom' : 'preset',
    avatarPreset,
    avatarData,
    showcase,
    stats: {
      puzzles: Math.max(0, Math.min(1e6, st.puzzles | 0)),
      snaps: Math.max(0, Math.min(1e8, st.snaps | 0)),
      activeMs: Math.max(0, Math.min(1e12, Number(st.activeMs) || 0)),
      achievements: Math.max(0, Math.min(ACHIEVEMENTS.length, st.achievements | 0)),
    },
  };
}

// ---------- Друзья и децентрализованный код визитки ----------
export function sanitizeFriend(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const uid = typeof raw.uid === 'string' && /^[a-z0-9_-]{3,40}$/i.test(raw.uid) ? raw.uid : null;
  if (!uid) return null;
  return {
    uid,
    name: String(raw.name || 'Friend').trim().slice(0, 24) || 'Friend',
    color: /^#[0-9a-f]{6}$/i.test(raw.color || '') ? raw.color : '#e9a84c',
    bio: String(raw.bio || '').slice(0, 120),
    level: Math.max(1, Math.min(MAX_LEVEL, (raw.level | 0) || 1)),
    title: TITLE_MAP[raw.title] ? raw.title : 'newcomer',
    frame: FRAME_MAP[raw.frame] ? raw.frame : 'none',
    banner: BANNER_MAP[raw.banner] ? raw.banner : 'warm_wood',
    avatarPreset: AVATAR_MAP[raw.avatarPreset] ? raw.avatarPreset : 'puzzle',
    avatarData: typeof raw.avatarData === 'string' && raw.avatarData.length <= CARD_MAX_AVATAR_BYTES && DATA_IMG_RE.test(raw.avatarData) ? raw.avatarData : null,
    showcase: Array.isArray(raw.showcase) ? raw.showcase.filter((id) => ACH_MAP[id]).slice(0, MAX_SHOWCASE) : [],
    stats: {
      puzzles: Math.max(0, raw.stats?.puzzles | 0),
      snaps: Math.max(0, raw.stats?.snaps | 0),
      activeMs: Math.max(0, Number(raw.stats?.activeMs) || 0),
      achievements: Math.max(0, raw.stats?.achievements | 0),
    },
    addedAt: Number(raw.addedAt) || Date.now(),
    lastSeenAt: Number(raw.lastSeenAt) || Date.now(),
    lastAddress: typeof raw.lastAddress === 'string' ? raw.lastAddress.trim().slice(0, 120) : '',
    note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 120) : '',
    coopSessions: Math.max(0, raw.coopSessions | 0),
    coopPuzzles: Math.max(0, raw.coopPuzzles | 0),
    coopMs: Math.max(0, Number(raw.coopMs) || 0),
  };
}

export function upsertFriendFromCard(profile, card, extra = {}) {
  const c = sanitizeCard(card);
  if (!c?.uid || c.uid === profile.id) return null;
  const now = Date.now();
  const idx = profile.friends.findIndex((f) => f.uid === c.uid);
  if (idx >= 0) {
    const prev = profile.friends[idx];
    const next = sanitizeFriend({
      ...prev,
      name: c.name,
      color: c.color,
      bio: c.bio,
      level: c.level,
      title: c.title,
      frame: c.frame,
      banner: c.banner,
      avatarPreset: c.avatarPreset,
      avatarData: c.avatarData || prev.avatarData,
      showcase: c.showcase,
      stats: c.stats,
      lastSeenAt: now,
      lastAddress: extra.address || prev.lastAddress,
    });
    profile.friends[idx] = next;
    return { friend: next, added: false };
  }
  const friend = sanitizeFriend({
    ...c,
    addedAt: now,
    lastSeenAt: now,
    lastAddress: extra.address || '',
    note: extra.note || '',
    coopSessions: extra.coopSessions || 0,
    coopPuzzles: extra.coopPuzzles || 0,
    coopMs: extra.coopMs || 0,
  });
  profile.friends.push(friend);
  profile.stats.friendCount = Math.max(profile.stats.friendCount || 0, profile.friends.length);
  return { friend, added: true };
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s) {
  let b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  let bytes;
  if (typeof atob === 'function') {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } else {
    bytes = new Uint8Array(Buffer.from(b64, 'base64'));
  }
  return new TextDecoder().decode(bytes);
}

export function encodeFriendCode(source, address = '') {
  const profile = visibleLook(source, source);
  const lv = levelFromXp(profile.xp);
  const payload = {
    u: profile.id,
    n: profile.name,
    c: profile.color,
    l: lv.level,
    t: profile.title,
    f: profile.frame,
    b: profile.banner,
    a: profile.avatar?.kind === 'preset' ? profile.avatar.id : 'puzzle',
    o: profile.bio || '',
    s: (profile.showcase || []).slice(0, MAX_SHOWCASE),
    p: profile.stats.puzzlesCompleted || 0,
    k: profile.stats.snaps || 0,
    m: profile.stats.activeMs || 0,
    h: visibleCount(profile),
  };
  if (address && typeof address === 'string' && address.trim()) payload.r = address.trim().slice(0, 120);
  return 'PR1:' + toBase64Url(JSON.stringify(payload));
}

export function decodeFriendCode(code) {
  if (typeof code !== 'string') return null;
  const trimmed = code.trim();
  if (!trimmed.startsWith('PR1:')) return null;
  try {
    const obj = JSON.parse(fromBase64Url(trimmed.slice(4)));
    if (!obj || typeof obj !== 'object') return null;
    const card = sanitizeCard({
      uid: obj.u,
      name: obj.n,
      color: obj.c,
      level: obj.l,
      title: obj.t,
      frame: obj.f,
      banner: obj.b,
      avatarKind: 'preset',
      avatarPreset: obj.a,
      bio: obj.o,
      showcase: obj.s,
      stats: { puzzles: obj.p, snaps: obj.k, activeMs: obj.m, achievements: obj.h },
    });
    if (!card?.uid) return null;
    return { card, address: typeof obj.r === 'string' ? obj.r.trim().slice(0, 120) : '' };
  } catch {
    return null;
  }
}
