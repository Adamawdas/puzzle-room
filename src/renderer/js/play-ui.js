// "How do you want to play?": choosing how much game there is around the puzzles, see src/shared/play-style.js

import { PLAY_FEATURES, PLAY_STYLES, playOfStyle, playStyleOf } from '../../shared/play-style.js';
import { el, modal } from './ui.js';
import { iconSvg } from './icons.js';
import { platform } from './platform.js';
import { getProfile, updateProfile } from './profile.js';

export const switchRow = (icon, name, desc, on, onChange) => {
  const i = el('input', { type: 'checkbox', checked: on, 'aria-label': name });
  i.addEventListener('change', () => onChange(i.checked));
  return el('label', { class: 'play-row' },
    el('span', { class: 'play-row-ic', html: iconSvg(icon, 17) }),
    el('span', { class: 'play-row-text' }, el('b', {}, name), el('span', { class: 'sp-muted' }, desc)),
    el('span', { class: 'switch' }, i, el('span', { class: 'slider-knob' })));
};

/** Cards with ready styles and separate switches under them. `onChange` gets the new set of features. */
export function playPicker(play, onChange, { open = false } = {}) {
  const root = el('div', { class: 'play-picker' });
  const render = () => {
    const cur = playStyleOf(play);
    const set = (next) => { play = next; render(); onChange(play); };
    root.replaceChildren(
      el('div', { class: 'play-cards' }, ...PLAY_STYLES.map((s) => el('button', {
        type: 'button', class: 'play-card' + (cur === s.id ? ' on' : ''), 'aria-pressed': String(cur === s.id), onclick: () => set(playOfStyle(s.id)),
      }, el('span', { class: 'play-card-ic', html: iconSvg(s.icon, 24) }), el('b', {}, s.name), el('span', { class: 'play-card-desc' }, s.desc)))),
      el('details', { class: 'play-own', open: open || cur === 'custom', ontoggle: (e) => { open = e.target.open; } },
        el('summary', {}, 'Set it up myself'),
        ...PLAY_FEATURES.map((f) => switchRow(f.icon, f.name, f.desc, play[f.id], (v) => set({ ...play, [f.id]: v })))));
  };
  render();
  return root;
}

export const bigSwitch = (on, onChange) => switchRow('image', 'Big picture', 'An extra goal: a picture from your gallery is hidden under a hundred tiles, and completed puzzles open them', on, onChange);

/** The tab of the profile window. */
export function renderPlay(p, pane, { client = null, onChange = null } = {}) {
  const save = async (patch) => { await updateProfile(patch, { client }); onChange?.(); };
  pane.replaceChildren(
    el('div', { class: 'prof-section' },
      el('div', { class: 'set-section-title' }, 'How do you want to play?'),
      playPicker(p.play, (play) => save({ play }), { open: true }),
      el('p', { class: 'sp-muted play-note' }, 'Nothing is lost: hidden things are still counted and come back when you switch them on.')),
    platform.caps.gallery ? el('div', { class: 'prof-section' },
      el('div', { class: 'set-section-title' }, 'Extra goal'),
      bigSwitch(p.big.on, (on) => save({ big: { ...p.big, on } }))) : '');
}

/** The first start of the game: a name and a play style. */
export function openWelcome() {
  let play = { ...getProfile().play };
  const nameIn = el('input', { class: 'input', placeholder: 'Player name', maxlength: 24, value: getProfile().name === 'Player' ? '' : getProfile().name });
  return new Promise((done) => {
    modal({
      title: 'Welcome to Puzzle Room!', width: 640, cls: 'welcome',
      body: el('div', { class: 'settings' },
        el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'What is your name?'), nameIn),
        el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'How do you want to play?'), playPicker(play, (v) => { play = v; })),
        el('p', { class: 'sp-muted play-note' }, 'You can change this at any time in the profile.')),
      buttons: [{ label: 'Start', kind: 'primary' }],
      onClose: async () => { await updateProfile({ play, name: nameIn.value.trim().slice(0, 24) || 'Player' }); done(); },
    });
  });
}
