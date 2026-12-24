// What to look forward to: pinned goals and the closest rewards for levels. Used by the profile and the window of a completed puzzle.

import { RARITIES, activeGoals, nextRewards, achXp } from '../../shared/profile-logic.js';
import { el } from './ui.js';
import { iconSvg } from './icons.js';
import { rewardChip } from './events-ui.js';
import { playOn, updateProfile } from './profile.js';

/** One achievement with its progress. `onUnpin` adds a button that takes it off the goals. */
export function achRow(p, a, { onUnpin = null } = {}) {
  const rar = RARITIES[a.rarity] || RARITIES.common;
  const [cur, target] = a.progress ? a.progress(p) : [0, 1];
  return el('div', { class: `prof-near-item rar-${rar.id}`, style: { '--rar': rar.color } },
    el('div', { class: 'ach-ic', html: iconSvg(a.icon || 'trophy', 18) }),
    el('div', { class: 'prof-near-mid' },
      el('div', { class: 'prof-near-top' },
        el('span', { class: 'ach-name' }, a.name),
        a.progress ? el('span', { class: 'sp-muted', 'data-notr': '' }, `${cur} / ${target}`) : el('span', { class: 'ach-xp f-levels', 'data-notr': '' }, `+${achXp(a)} XP`)),
      onUnpin ? el('div', { class: 'ach-desc' }, a.desc) : null,
      a.progress ? el('div', { class: 'pbar' }, el('div', { class: 'pbar-fill', style: { width: Math.min(100, Math.round((cur / (target || 1)) * 100)) + '%' } })) : null),
    onUnpin ? el('button', { class: 'mini', 'data-tip': 'Remove from goals', html: iconSvg('close', 14), onclick: onUnpin }) : null);
}

export function goalsBlock(p, { client = null, onChange = null } = {}) {
  const goals = playOn('ach') ? activeGoals(p) : [];
  if (!goals.length) return null;
  return el('div', { class: 'prof-section' },
    el('div', { class: 'set-section-title' }, 'My goals'),
    el('div', { class: 'prof-near-list' }, ...goals.map((a) => achRow(p, a, {
      onUnpin: onChange && (async () => { await updateProfile({ goals: p.goals.filter((id) => id !== a.id) }, { client }); onChange(); }),
    }))));
}

/** The next levels that give something, with the XP left to each of them. */
export function rewardsBlock(p, count = 2) {
  const list = playOn('levels') ? nextRewards(p, count) : [];
  if (!list.length) return null;
  return el('div', { class: 'prof-section next-rewards' },
    el('div', { class: 'set-section-title' }, 'Next rewards'),
    ...list.map(({ level, xpLeft, rewards }) => el('div', { class: 'next-reward' },
      el('div', { class: 'next-reward-head' }, el('b', {}, `Level ${level}`), el('span', { class: 'sp-muted' }, `${xpLeft} XP left`)),
      el('div', { class: 'rw-list' }, ...rewards.map((r) => rewardChip({ kind: r.type, item: r.item }, p))))));
}
