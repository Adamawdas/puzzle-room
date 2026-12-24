// Rewards for levels that change the game itself: table surfaces, sounds and finish effects.
// Only additions: everything that was free before these rewards stays free and is not listed here.
// The renderer draws and plays them: backgrounds.js, sound.js, finish-fx.js use the same ids.

const X = (kind, id, name, level) => ({ kind, id, name, unlock: { type: 'level', value: level } });

export const EXTRAS = [
  X('finish', 'petals', 'Falling petals', 6),
  X('table', 'bamboo', 'Bamboo mat', 8),
  X('sound', 'typewriter', 'Typewriter', 11),
  X('fanfare', 'waltz', 'Little waltz', 13),
  X('table', 'quilt', 'Quilt', 17),
  X('finish', 'snow', 'Quiet snowfall', 19),
  X('sound', 'snow', 'Fresh snow', 21),
  X('table', 'parquet', 'Herringbone parquet', 24),
  X('finish', 'fireworks', 'Fireworks', 26),
  X('sound', 'brick', 'Plastic bricks', 27),
  X('fanfare', 'sunrise', 'Sunrise', 32),
  X('table', 'sand', 'Zen sand', 33),
  X('finish', 'bubbles', 'Soap bubbles', 36),
  X('sound', 'harp', 'Harp', 38),
  X('table', 'honeycomb', 'Honeycomb', 45),
  X('finish', 'lanterns', 'Sky lanterns', 52),
  X('sound', 'bowl', 'Singing bowl', 56),
  X('table', 'scales', 'Seigaiha waves', 62),
  X('finish', 'meteors', 'Shooting stars', 65),
  X('fanfare', 'choir', 'Distant choir', 68),
  X('table', 'brickwork', 'Old bricks', 72),
  X('finish', 'pieces', 'Rain of pieces', 80),
  X('sound', 'crystal', 'Crystal', 85),
  X('finish', 'aurora', 'Northern lights', 90),
  X('table', 'constellation', 'Star map', 100),
  X('fanfare', 'finale', 'Grand finale', 110),
  X('finish', 'gold', 'Golden rain', 120),
  X('finish', 'galaxy', 'Galaxy', 200),
];
const MAP = new Map(EXTRAS.map((x) => [`${x.kind}:${x.id}`, x]));
export const extraOf = (kind, id) => MAP.get(`${kind}:${id}`) || null;
