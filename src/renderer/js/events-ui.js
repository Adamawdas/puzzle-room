// Quests and the calendar of events: a tab of the profile window, also used by the overview and the lobby banner

import { ACH_MAP, AVATAR_PRESETS, FRAMES, BANNERS, TITLES, RARITIES, achXp } from '../../shared/profile-logic.js';
import { HOLIDAYS, holidaySchedule } from '../../shared/holidays.js';
import { EVENT_TIERS, eventAchId } from '../../shared/event-tiers.js';
import { joinedEvents, finishedEvents } from '../../shared/progression.js';
import { questState, questText, questResets, DAILY_SET_XP } from '../../shared/quests.js';
import { el, bannerStyle } from './ui.js';
import { iconSvg } from './icons.js';
import { renderAvatar } from './profile-ui.js';
import { t, getLang } from './i18n.js';
import { getSettings } from './settings.js';
import { afterDarkOpen } from '../../shared/content-policy.js';
import { getProfile, setNightQuest, playOn } from './profile.js';

const pbar = (part) => el('div', { class: 'pbar' }, el('div', { class: 'pbar-fill', style: { width: Math.min(100, Math.round(part * 100)) + '%' } }));

export const endsInText = (days) => (days === 0 ? 'Last day' : days === 1 ? 'Ends tomorrow' : `Ends in ${days} d`);
const startsInText = (days) => (days === 1 ? 'Tomorrow' : `In ${days} d`);
const timeLeft = (ms) => { const h = Math.max(1, Math.round(ms / 3600000)); return h < 48 ? `New in ${h} h` : `New in ${Math.round(h / 24)} d`; };

/** The three goals of an event with the player's progress. */
export function eventGoals(p, holiday) {
  const { goals } = EVENT_TIERS[holiday.id];
  return [1, 2, 3].map((tier) => {
    const id = eventAchId(holiday.id, tier), a = ACH_MAP[id];
    const done = !!p?.achievements?.[id];
    const goal = tier === 1 ? 1 : goals[tier - 2];
    const have = tier === 3 ? p?.stats?.eventPuzzles?.[holiday.id] : p?.stats?.eventSnaps?.[holiday.id];
    const text = tier === 1 ? 'Snap any two pieces'
      : tier === 2 ? `Make ${goal} snaps`
        : goal === 1 ? 'Complete a puzzle with 300+ pieces' : `Complete ${goal} puzzles with 300+ pieces`;
    return { tier, id, a, done, goal, cur: done ? goal : Math.min(goal, have || 0), text };
  });
}

// Every cosmetic item that the achievement opens
function rewardsOf(achId) {
  const of = (list, kind) => list.filter((x) => x.unlock?.type === 'ach' && x.unlock.value === achId).map((item) => ({ kind, item }));
  return [...of(BANNERS, 'banner'), ...of(FRAMES, 'frame'), ...of(AVATAR_PRESETS, 'avatar'), ...of(TITLES, 'title')];
}

const REWARD_KIND = { banner: 'Banner', frame: 'Frame', avatar: 'Avatar', title: 'Title', table: 'Table surface', sound: 'Sound', fanfare: 'Completion melody', finish: 'Finish effect' };
const REWARD_ICON = { title: 'crown', table: 'table', sound: 'sound', fanfare: 'music', finish: 'sparkle' };
export function rewardChip({ kind, item }, p) {
  const pic = kind === 'banner' ? el('span', { class: 'rw-banner', style: bannerStyle(item) })
    : kind === 'frame' ? renderAvatar({ ...p, frame: item.id }, { size: 26 })
      : kind === 'avatar' ? el('span', { class: 'p-avatar preset rw-avatar', style: { background: item.bg }, html: item.svg })
        : el('span', { class: 'rw-title', html: iconSvg(REWARD_ICON[kind], 13) });
  return el('span', { class: 'rw-chip', 'data-tip': `${t(REWARD_KIND[kind])}: ${t(item.name)}` }, pic, el('span', { class: 'rw-name' }, item.name));
}

// ---------- Quests ----------
function questRow(q) {
  return el('div', { class: 'quest-row' + (q.done ? ' done' : '') },
    el('span', { class: 'quest-ic', html: iconSvg(q.done ? 'check' : q.icon, 17) }),
    el('div', { class: 'quest-mid' },
      el('div', { class: 'quest-top' },
        el('span', { class: 'quest-text' }, questText(q)),
        el('span', { class: 'quest-num', 'data-notr': '' }, `${q.cur} / ${q.target}`)),
      pbar(q.cur / q.target)),
    el('span', { class: 'quest-xp', 'data-notr': '' }, `+${q.xp} XP`));
}

// The After Dark quest is optional; while After Dark is closed or the safe mode is on nothing about it is shown
function nightBlock(st, withSwitch) {
  if (!afterDarkOpen(getProfile()) || getSettings().libraryView?.safeMode || (!st.night && !withSwitch)) return [];
  const sw = withSwitch ? el('label', { class: 'switch' },
    el('input', {
      type: 'checkbox', checked: !!st.night, 'aria-label': 'Night quest',
      onchange: async (e) => {
        const box = e.target.closest('.quest-box');
        await setNightQuest(e.target.checked);
        box.replaceWith(renderQuests(getProfile(), { withSwitch }));
      },
    }), el('span', { class: 'slider-knob' })) : null;
  return [
    el('div', { class: 'quest-head week' }, el('span', { class: 'quest-title' }, el('span', { html: iconSvg('heart', 15) }), el('span', {}, 'Night quest')), sw),
    st.night ? questRow(st.night) : el('div', { class: 'sp-muted ev-note' }, 'One more optional quest a day for After Dark puzzles'),
  ];
}

export function renderQuests(p, { now = Date.now(), withSwitch = false } = {}) {
  const st = questState(p, now), next = questResets(now);
  const left = st.daily.filter((q) => !q.done).length;
  return el('div', { class: 'quest-box' },
    el('div', { class: 'quest-head' },
      el('span', { class: 'quest-title' }, el('span', { html: iconSvg('checkSquare', 15) }), el('span', {}, 'Daily quests')),
      el('span', { class: 'sp-muted' }, timeLeft(next.day - now))),
    ...st.daily.map(questRow),
    el('div', { class: 'quest-bonus' + (st.set ? ' done' : '') },
      el('span', {}, st.set ? 'All daily quests done' : left === 1 ? 'One more quest for the bonus' : 'Bonus for all three quests'),
      el('span', { class: 'quest-xp', 'data-notr': '' }, `+${DAILY_SET_XP} XP`)),
    el('div', { class: 'quest-head week' },
      el('span', { class: 'quest-title' }, el('span', { html: iconSvg('star', 15) }), el('span', {}, 'Weekly quest')),
      el('span', { class: 'sp-muted' }, timeLeft(next.week - now))),
    questRow(st.weekly),
    ...nightBlock(st, withSwitch));
}

// ---------- Events ----------
function eventDates(x) {
  const f = (ts) => new Date(ts).toLocaleDateString(getLang(), { day: 'numeric', month: 'short' });
  return x.start === x.end ? f(x.start) : `${f(x.start)} - ${f(x.end)}`;
}

function tierRows(p, x) {
  return el('div', { class: 'ev-tiers' }, ...eventGoals(p, x.holiday).map((g) => {
    const hidden = g.a.secret && !g.done && !x.active;
    const rar = RARITIES[g.a.rarity];
    return el('div', { class: 'ev-tier' + (g.done ? ' done' : ''), style: { '--rar': rar.color } },
      el('span', { class: 'ev-num', html: g.done ? iconSvg('check', 14) : '' }, g.done ? null : el('span', { 'data-notr': '' }, String(g.tier))),
      el('div', { class: 'ev-tier-mid' },
        el('div', { class: 'ev-tier-top' },
          el('span', { class: 'ev-tier-name' }, hidden ? '???' : g.a.name),
          el('span', { class: 'quest-xp', 'data-notr': '' }, `+${achXp(g.a)} XP`)),
        el('div', { class: 'ev-tier-sub' },
          el('span', {}, hidden ? 'Secret achievement - discover it while playing' : g.text),
          !hidden && g.goal > 1 ? el('span', { class: 'quest-num', 'data-notr': '' }, `${g.cur} / ${g.goal}`) : null),
        !hidden && g.goal > 1 && !g.done ? pbar(g.cur / g.goal) : null,
        hidden ? null : el('div', { class: 'rw-list' }, ...rewardsOf(g.id).map((r) => rewardChip(r, p)))));
  }));
}

function eventCard(p, x, open) {
  const h = x.holiday, goals = eventGoals(p, h);
  const card = el('div', { class: 'ev-card' + (x.active ? ' active' : '') + (open ? ' open' : '') });
  const body = el('div', { class: 'ev-body' });
  const fill = () => body.replaceChildren(el('div', { class: 'ev-sub' }, h.subtitle), tierRows(p, x));
  if (open) fill();
  const head = el('button', {
    class: 'ev-head',
    'aria-expanded': String(open),
    style: { backgroundImage: h.bannerCss, '--hol-a': h.accent },
    onclick: () => {
      const on = card.classList.toggle('open');
      head.setAttribute('aria-expanded', String(on));
      if (on && !body.childElementCount) fill();
    },
  },
    el('span', { class: 'ev-ic', html: iconSvg(h.icon, 18) }),
    el('span', { class: 'ev-info' },
      el('span', { class: 'ev-name' }, h.name),
      el('span', { class: 'ev-when' },
        el('span', { 'data-notr': '' }, eventDates(x)),
        el('span', { class: 'ev-left' }, x.active ? endsInText(x.endsIn) : startsInText(x.startsIn)))),
    el('span', { class: 'ev-side' },
      el('span', { class: 'ev-bonus', 'data-notr': '' }, `+${Math.round(h.xpBonus * 100)}% XP`),
      el('span', { class: 'hol-tiers' }, ...goals.map((g) => el('span', { class: 'hol-tier' + (g.done ? ' done' : ''), html: iconSvg(g.done ? 'check' : 'star', 11) })))),
    el('span', { class: 'ev-chev', html: iconSvg('chevron', 16) }));
  card.append(head, body);
  return card;
}

export function renderEvents(p, pane, now = Date.now()) {
  const list = holidaySchedule(now);
  const active = list.filter((x) => x.active), later = list.filter((x) => !x.active);
  const total = HOLIDAYS.length;
  const section = (name, ...items) => el('div', { class: 'prof-section' }, el('div', { class: 'set-section-title' }, name), ...items);
  const quests = playOn('quests') ? renderQuests(p, { now, withSwitch: true }) : '';
  if (!playOn('events')) { pane.replaceChildren(quests); return; }
  pane.replaceChildren(
    quests,
    active.length ? section('Happening now', ...active.map((x) => eventCard(p, x, true))) : '',
    section('Coming up',
      el('div', { class: 'ev-total' },
        el('span', {}, `Took part in ${joinedEvents(p)} of ${total}`),
        el('span', {}, `Completed ${finishedEvents(p)} of ${total}`)),
      el('div', { class: 'ev-list' }, ...later.map((x) => eventCard(p, x, false))),
      el('div', { class: 'sp-muted ev-note' }, 'Progress is kept: what is not finished this time can be finished when the event comes back.')),
  );
}
