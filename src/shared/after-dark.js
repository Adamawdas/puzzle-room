// The larger part of the "After Dark" category: extra tag themes, theme series, pairings, sets, trials and cosmetics.
// Pure data: profile-logic.js, progression.js and quests.js read it. The second pack of themes is in after-dark-themes.js.
// Everything is counted only from real tags of the picture boards, on puzzles of 300+ pieces.

import { PACK_COMBOS, PACK_SETS, PACK_THEMES } from './after-dark-themes.js';

const pack = (value) => Object.fromEntries(Object.entries(PACK_THEMES).map(([id, t]) => [id, value(t)]));
const PACK_FLAG = (flag) => Object.keys(PACK_THEMES).filter((id) => PACK_THEMES[id][2].includes(flag));

export const MORE_AD_TAG_GROUPS = {
  elves: ['elf', 'dark_elf', 'high_elf', 'pointy_ears', 'long_pointy_ears'],
  orcs: ['orc', 'female_orc', 'goblin', 'goblin_female', 'troll', 'ogre', 'minotaur'],
  werewolf: ['werewolf', 'werecreature', 'werebeast', 'wolfman', 'were'],
  bara_beard: ['bara', 'beard', 'facial_hair', 'chest_hair', 'body_hair', 'hairy'],
  strong_women: ['muscular_female', 'amazon', 'amazon_position', 'tall_female', 'biceps', 'toned_female'],
  masks: ['mask', 'gas_mask', 'gimp_mask', 'gimp_suit', 'hood', 'mouth_mask', 'fox_mask'],
  rope_art: ['shibari', 'rope', 'rope_bondage', 'suspension', 'rope_harness', 'frogtie', 'hogtied'],
  gags: ['ball_gag', 'ballgag', 'gag', 'gagged', 'bit_gag', 'tape_gag', 'ring_gag'],
  blindfolds: ['blindfold', 'blindfolded', 'sensory_deprivation', 'cloth_blindfold'],
  heels_boots: ['high_heels', 'stiletto_heels', 'boots', 'thigh_boots', 'knee_boots', 'platform_heels', 'high_heel_boots'],
  gloves: ['gloves', 'elbow_gloves', 'long_gloves', 'latex_gloves', 'black_gloves', 'fingerless_gloves', 'opera_gloves'],
  corsets: ['corset', 'bustier', 'underbust', 'basque', 'garter_straps', 'corset_piercing'],
  jewelry: ['jewelry', 'body_chain', 'navel_piercing', 'nipple_piercing', 'necklace', 'thighlet', 'anklet', 'body_jewelry'],
  body_ink: ['tattoo', 'tattoos', 'full-body_tattoo', 'womb_tattoo', 'back_tattoo', 'arm_tattoo', 'pubic_tattoo', 'irezumi'],
  bride: ['bride', 'wedding_dress', 'bridal_veil', 'wedding', 'wedding_ring', 'wedding_lingerie', 'groom'],
  dancers: ['dancer', 'belly_dancer', 'stripper', 'pole_dancing', 'stripper_pole', 'harem_outfit', 'dancing', 'strip_club'],
  bar_night: ['bar', 'bar_(place)', 'alcohol', 'wine', 'wine_glass', 'cocktail', 'champagne', 'drunk', 'nightclub', 'casino'],
  cowboy_pirate: ['cowboy_hat', 'western', 'pirate', 'pirate_hat', 'cowboy_outfit', 'eyepatch'],
  superheroes: ['superhero', 'superhero_costume', 'superheroine', 'supervillain', 'marvel', 'dc_comics', 'cape'],
  magic: ['magic', 'witch', 'witch_hat', 'spell', 'magic_circle', 'potion', 'sorceress', 'wizard'],
  garage: ['car', 'motorcycle', 'motor_vehicle', 'car_interior', 'vehicle_interior', 'biker', 'racing_suit', 'race_queen'],
  massage: ['massage', 'massage_table', 'breast_massage', 'foot_massage', 'massage_oil', 'masseur', 'spa'],
  cuddles: ['cuddling', 'hug', 'spooning', 'embrace', 'lap_pillow', 'sitting_on_lap', 'sleeping_together', 'snuggling'],
  food_play: ['food_on_body', 'whipped_cream', 'chocolate', 'food_play', 'food_on_breasts', 'honey', 'strawberry', 'ice_cream', 'popsicle'],
  body_writing: ['body_writing', 'writing_on_body', 'tally', 'text_on_body', 'bodypaint', 'body_paint'],
  sheer: ['see-through', 'see-through_clothes', 'sheer_clothes', 'transparent_clothes', 'translucent_clothing', 'sheer_legwear', 'wet_shirt'],
  denim_leather: ['jeans', 'denim', 'denim_shorts', 'short_shorts', 'leather', 'leather_jacket', 'leather_clothing', 'cutoffs'],
  standing: ['standing_sex', 'suspended_congress', 'against_wall', 'standing_split', 'carrying_partner', 'full_nelson', 'reverse_suspended_congress'],
  scissoring: ['tribadism', 'scissoring', 'mutual_masturbation', 'sixty-nine', '69', '69_position', 'mutual_fellatio'],
  affair: ['cheating', 'netorare', 'cuckold', 'cuckolding', 'netori', 'cheating_(relationship)', 'infidelity', 'hotwife'],
  climax: ['orgasm', 'multiple_orgasms', 'squirting', 'female_ejaculation', 'female_orgasm', 'trembling', 'leg_lock', 'orgasm_face'],
  lipstick: ['lipstick', 'red_lipstick', 'lipstick_mark', 'black_lipstick', 'lips', 'kiss_mark', 'red_lips', 'makeup'],
  candles_roses: ['candle', 'candlelight', 'rose', 'rose_petals', 'red_rose', 'fireplace', 'canopy_bed', 'valentine'],
  neon_city: ['neon_lights', 'neon', 'city_lights', 'night', 'cityscape', 'backlighting', 'rgb_lighting'],
  ...pack((t) => t[3]),
};
// Furry themes need a furry tag too: a fox in the background of a picture about people is not a furry picture
export const AD_FUR_THEMES = Object.keys(PACK_THEMES).filter((id) => id.startsWith('fur_'));
const FUR_TAGS = ['anthro', 'furry', 'kemono', 'anthro_on_anthro', 'human_on_anthro', 'furry_female', 'furry_male'];
/** Does a post with these tags (a Set) belong to the theme? */
export const themeMatches = (group, aliases, tags) => aliases.some((t) => tags.has(t)) && (!group.startsWith('fur_') || FUR_TAGS.some((t) => tags.has(t)));
const N = Object.keys(MORE_AD_TAG_GROUPS);

// Short theme names for lists, series and quests: every theme of the original list and of the one above
export const AD_THEMES = {
  anthro: 'Furry', kemonomimi: 'Animal ears', canine_feline: 'Wolves and cats', bunny_deer: 'Bunnies and deer', dragon_scalie: 'Dragons',
  lingerie: 'Lingerie', swimwear: 'Swimwear', costume: 'Costumes', fantasy: 'Fantasy races', succubus_angel: 'Demons and angels', kink: 'BDSM',
  yuri: 'Yuri', yaoi: 'Yaoi', couple: 'Couples', solo: 'Solo', group: 'Group scenes', femboy: 'Femboys', futa: 'Futanari', milf: 'Mature',
  tomboy: 'Athletic bodies', goth: 'Goth', glasses: 'Glasses', office: 'Office', bath: 'Bath and shower', bedroom: 'Bedroom', feet: 'Feet',
  size_diff: 'Size difference', outdoor: 'Outdoors', armpits: 'Armpits', thighs: 'Thighs', midriff: 'Midriff', back_nape: 'Bare back', butt: 'Rear view theme',
  chest: 'Chest', petite_flat: 'Slender figures', curvy_bbw: 'Curvy figures', sweat_oil: 'Sweat and oil', tanlines: 'Tan lines', freckles: 'Freckles', ahegao_tongue: 'Ahegao',
  eyes_hetero: 'Unusual eyes', hair_twintails: 'Hairstyles', pregnant_belly: 'Pregnancy', oral: 'Oral', paizuri: 'Paizuri', footplay: 'Footplay', handplay: 'Handplay',
  anal: 'Anal', toys: 'Toys', petplay: 'Petplay', femdom: 'Femdom', maledom: 'Maledom', afterglow: 'Afterglow', voyeur_mirror: 'Mirrors and selfies',
  kimono_asian: 'Kimono and qipao', bodysuit: 'Bodysuits', nurse_police: 'Service uniforms', nun_priest: 'Nuns and knights', gym_sport: 'Sportswear', sweater_casual: 'Home clothes',
  stockings_focus: 'Stockings', ribbon_naked: 'Ribbons and aprons', kitsune_neko: 'Kitsune', slime_tentacle: 'Slime and tentacles', vampire_undead: 'Vampires', robot_scifi: 'Robots',
  avian_bug: 'Harpies and moths', aqua_mermaid: 'Mermaids', predator_wild: 'Wild beasts', rodent_small: 'Small animals', vore: 'Vore', inflation_tf: 'Transformation', hypno_mind: 'Hypnosis',
  facial_cum: 'Facial', pov_receiving: 'First person', double_pen: 'Double penetration', doggystyle: 'Doggystyle', cowgirl_ride: 'Cowgirl', mating_press: 'Mating press',
  gloryhole_stuck: 'Gloryhole', oviposition_eggs: 'Oviposition', hyper_size: 'Hyper', chastity_denial: 'Chastity', lactation_milk: 'Lactation', watersports: 'Watersports',
  spanking_impact: 'Spanking', lingerie_strip: 'Undressing', romantic_kiss: 'Kisses', taur_centaur: 'Centaurs', cyber_latex: 'Latex',
  elves: 'Elves', orcs: 'Orcs and goblins', werewolf: 'Werewolves', bara_beard: 'Bara', strong_women: 'Strong women', masks: 'Masks', rope_art: 'Shibari', gags: 'Gags', blindfolds: 'Blindfolds',
  heels_boots: 'Heels and boots', gloves: 'Gloves', corsets: 'Corsets', jewelry: 'Body jewelry', body_ink: 'Tattoos', bride: 'Brides', dancers: 'Dancers', bar_night: 'Bar and wine',
  cowboy_pirate: 'Cowboys and pirates', superheroes: 'Superheroes', magic: 'Witches', garage: 'Cars and bikes', massage: 'Massage', cuddles: 'Cuddles', food_play: 'Food play',
  body_writing: 'Body writing', sheer: 'Sheer fabric', denim_leather: 'Denim and leather', standing: 'Standing positions', scissoring: 'Mutual pleasure', affair: 'Affairs', climax: 'Climax',
  lipstick: 'Lipstick', candles_roses: 'Candles and roses', neon_city: 'Night city lights',
  ...pack((t) => t[0]),
};

// Both themes on the same picture
export const MORE_AD_COMBOS = {
  vampire_goth: ['vampire_undead', 'goth', 'Eternal night'],
  robot_latex: ['robot_scifi', 'cyber_latex', 'Chrome and gloss'],
  dragon_kink: ['dragon_scalie', 'kink', 'Dragon tamer'],
  dragon_size: ['dragon_scalie', 'size_diff', 'Mountain of scales'],
  kitsune_kimono: ['kitsune_neko', 'kimono_asian', 'Shrine at dusk'],
  elf_rope: ['elves', 'rope_art', 'Captured by the forest'],
  elf_orc: ['elves', 'orcs', 'Border incident'],
  witch_tentacle: ['magic', 'slime_tentacle', 'Failed ritual'],
  witch_stockings: ['magic', 'stockings_focus', 'Striped legs'],
  succubus_kiss: ['succubus_angel', 'romantic_kiss', 'Kiss of the abyss'],
  succubus_bedroom: ['succubus_angel', 'bedroom', 'Guest from a dream'],
  mermaid_kiss: ['aqua_mermaid', 'romantic_kiss', 'Below the waves'],
  werewolf_outdoor: ['werewolf', 'outdoor', 'Full moon walk'],
  bara_sweat: ['bara_beard', 'sweat_oil', 'Forge heat'],
  bara_kiss: ['bara_beard', 'romantic_kiss', 'Prickly kiss'],
  strong_femdom: ['strong_women', 'femdom', 'Iron lady'],
  heels_femdom: ['heels_boots', 'femdom', 'Sharp argument'],
  gloves_hand: ['gloves', 'handplay', 'Velvet touch'],
  corset_stockings: ['corsets', 'stockings_focus', 'Tightly laced'],
  gag_rope: ['gags', 'rope_art', 'Not a word'],
  blindfold_toys: ['blindfolds', 'toys', 'Guess by touch'],
  mask_latex: ['masks', 'cyber_latex', 'Faceless'],
  petplay_ears: ['petplay', 'kemonomimi', 'Collar with a bell'],
  bride_lingerie: ['bride', 'lingerie', 'Wedding night'],
  bride_affair: ['bride', 'affair', 'Runaway bride'],
  office_heels: ['office', 'heels_boots', 'Footsteps in the hallway'],
  milf_glasses: ['milf', 'glasses', 'Strict look'],
  bar_lipstick: ['bar_night', 'lipstick', 'Trace on the glass'],
  car_outdoor: ['garage', 'outdoor', 'Stop by the road'],
  massage_oil: ['massage', 'sweat_oil', 'Warm hands'],
  tattoo_goth: ['body_ink', 'goth', 'Ink and lace'],
  jewelry_dancer: ['jewelry', 'dancers', 'Ringing gold'],
  sheer_bath: ['sheer', 'bath', 'Through the steam'],
  cuddle_afterglow: ['cuddles', 'afterglow', 'Stay until morning'],
  candle_kiss: ['candles_roses', 'romantic_kiss', 'By candlelight'],
  yuri_kiss: ['yuri', 'romantic_kiss', 'Two lilies'],
  yaoi_office: ['yaoi', 'office', 'Tie as a leash'],
  femboy_stockings: ['femboy', 'stockings_focus', 'Boy in stockings'],
  futa_femdom: ['futa', 'femdom', 'Full authority'],
  hero_defeat: ['superheroes', 'kink', 'Hero in captivity'],
  mirror_lingerie: ['voyeur_mirror', 'lingerie', 'Trying it on'],
  neon_latex: ['neon_city', 'cyber_latex', 'Neon reflections'],
  ...PACK_COMBOS,
};

// Collect one puzzle on every theme of the set
export const AD_SETS = {
  bestiary: ['Bestiary', 'epic', ['anthro', 'canine_feline', 'bunny_deer', 'dragon_scalie', 'avian_bug', 'aqua_mermaid', 'predator_wild', 'rodent_small', 'taur_centaur', 'werewolf']],
  myths: ['Forbidden myths', 'epic', ['fantasy', 'elves', 'orcs', 'succubus_angel', 'vampire_undead', 'kitsune_neko', 'magic', 'slime_tentacle', 'nun_priest']],
  wardrobe: ['Wardrobe of temptation', 'epic', ['lingerie', 'corsets', 'stockings_focus', 'gloves', 'heels_boots', 'bodysuit', 'kimono_asian', 'sheer', 'denim_leather', 'jewelry']],
  roles: ['Role play', 'epic', ['costume', 'office', 'nurse_police', 'nun_priest', 'bride', 'dancers', 'cowboy_pirate', 'superheroes']],
  dungeon: ['Full dungeon', 'epic', ['kink', 'rope_art', 'gags', 'blindfolds', 'masks', 'spanking_impact', 'petplay', 'chastity_denial', 'femdom', 'maledom', 'cyber_latex']],
  tenderness: ['Tenderness', 'epic', ['couple', 'romantic_kiss', 'cuddles', 'massage', 'candles_roses', 'afterglow', 'bedroom', 'bath']],
  positions: ['Kama Sutra', 'epic', ['doggystyle', 'cowgirl_ride', 'mating_press', 'standing', 'scissoring', 'oral', 'paizuri', 'handplay', 'footplay']],
  body: ['Atlas of the body', 'epic', ['thighs', 'midriff', 'back_nape', 'butt', 'chest', 'armpits', 'feet', 'freckles', 'tanlines', 'body_ink', 'lipstick']],
  night_out: ['Night out', 'epic', ['bar_night', 'neon_city', 'garage', 'dancers', 'outdoor', 'voyeur_mirror']],
  exotic: ['Cabinet of curiosities', 'legendary', ['vore', 'inflation_tf', 'hypno_mind', 'oviposition_eggs', 'hyper_size', 'watersports', 'lactation_milk', 'gloryhole_stuck', 'body_writing', 'food_play']],
  ...PACK_SETS,
};

// ---------- Series ----------
// Puzzles on one theme: 5, 15 and, for the favourite themes, 40. The number is skipped where the original list already has it.
const HAVE = { anthro: [5, 15], yuri: [5, 15], yaoi: [5, 15], kink: [5], feet: [5], armpits: [5], femboy: [5], futa: [5], lingerie: [5], costume: [5] };
const NO_SERIES = ['petite_flat'];
export const AD_LEGEND_THEMES = [
  'anthro', 'yuri', 'yaoi', 'kink', 'feet', 'femboy', 'futa', 'lingerie', 'costume', 'dragon_scalie', 'canine_feline', 'kemonomimi', 'fantasy', 'succubus_angel', 'milf', 'tomboy',
  'goth', 'stockings_focus', 'femdom', 'maledom', 'petplay', 'toys', 'oral', 'slime_tentacle', 'robot_scifi', 'cyber_latex', 'hypno_mind', 'vampire_undead', 'romantic_kiss', 'curvy_bbw',
  'elves', 'orcs', 'werewolf', 'bara_beard', 'strong_women', 'rope_art', 'heels_boots', 'body_ink', 'armpits', 'footplay',
  ...PACK_FLAG('L'),
];
const STEPS = [[5, 'uncommon', 'heart', 'Theme fan: '], [15, 'rare', 'star', 'Theme expert: '], [40, 'epic', 'crown', 'Theme legend: ']];

const RARE_NEW = ['orcs', 'werewolf', 'rope_art', 'gags', 'blindfolds', 'body_writing', 'food_play', 'affair', ...PACK_FLAG('R')];
const TAG_NAMES = {
  elves: 'Pointed whispers', orcs: 'Green passion', werewolf: 'Under the full moon', bara_beard: 'Bearded charm', strong_women: 'Stronger than you', masks: 'Behind the mask', rope_art: 'Art of the knot',
  gags: 'Quiet, please', blindfolds: 'Lights out', heels_boots: 'Click of heels', gloves: 'Long gloves', corsets: 'Breathless', jewelry: 'Gold on skin', body_ink: 'Living canvas of ink', bride: 'Something borrowed',
  dancers: 'Private dance', bar_night: 'Last call', cowboy_pirate: 'Outlaws', superheroes: 'Secret identity', magic: 'Love potion', garage: 'Back seat', massage: 'Happy ending', cuddles: 'Little spoon',
  food_play: 'Dessert first', body_writing: 'Read me', sheer: 'Barely there', denim_leather: 'Rough seams', standing: 'No time to lie down', scissoring: 'Fair exchange', affair: 'Dangerous secret',
  climax: 'Fireworks', lipstick: 'Red mark', candles_roses: 'Rose petals', neon_city: 'City that never sleeps',
  ...pack((t) => t[1]),
};

function build() {
  const out = [];
  let after = 'ad_nsfw_tag_all';
  const add = (id, rarity, icon, name, desc, target, value, secret) => {
    const a = { after, id, cat: 'after_dark', rarity, icon, name, desc, check: (p) => value(p) >= target };
    if (secret) a.secret = true;
    if (target > 1) Object.assign(a, { target, progress: (p) => [Math.min(target, value(p)), target] });
    out.push(a);
    after = id;
  };
  const stat = (key) => (p) => Number(p.stats[key]) || 0;
  const has = (p, key, id) => Array.isArray(p.stats[key]) && p.stats[key].includes(id);
  const got = (ids) => (p) => ids.filter((id) => p.achievements?.[id]).length;

  for (const g of N) add('ad_tag_' + g, RARE_NEW.includes(g) ? 'rare' : 'uncommon', 'tag', TAG_NAMES[g], `Complete a 300+ piece Booru-verified NSFW puzzle on the theme: ${AD_THEMES[g]}`, 1, (p) => (has(p, 'adTagGroupsCompleted', g) ? 1 : 0));
  add('ad_more_themes_17', 'rare', 'trophy', 'Second helping', 'Unlock 17 achievements for the new After Dark themes', 17, got(N.map((g) => 'ad_tag_' + g)));
  add('ad_more_themes_60', 'epic', 'trophy', 'Bottomless appetite', 'Unlock 60 achievements for the new After Dark themes', 60, got(N.map((g) => 'ad_tag_' + g)));
  add('ad_more_themes_120', 'legendary', 'crown', 'Walking encyclopedia', 'Unlock 120 achievements for the new After Dark themes', 120, got(N.map((g) => 'ad_tag_' + g)));
  add('ad_more_themes_all', 'legendary', 'crown', 'Nothing left untried', `Unlock all ${N.length} achievements for the new After Dark themes`, N.length, got(N.map((g) => 'ad_tag_' + g)));

  const combos = Object.entries(MORE_AD_COMBOS);
  for (const [id, [a, b, name]] of combos) add('ad_combo_' + id, 'rare', 'sparkle', name, `Complete a 300+ piece Booru-verified NSFW puzzle with both themes: ${AD_THEMES[a]} + ${AD_THEMES[b]}`, 1, (p) => (has(p, 'adCombosCompleted', id) ? 1 : 0));
  const comboIds = combos.map(([id]) => 'ad_combo_' + id);
  add('ad_pairs_20', 'epic', 'trophy', 'Master of chemistry', 'Unlock 20 achievements for the new After Dark pairings', 20, got(comboIds));
  add('ad_pairs_60', 'legendary', 'trophy', 'Matchmaker', 'Unlock 60 achievements for the new After Dark pairings', 60, got(comboIds));
  add('ad_pairs_all', 'legendary', 'crown', 'Perfect chemistry', `Unlock all ${comboIds.length} achievements for the new After Dark pairings`, comboIds.length, got(comboIds));

  for (const [id, [name, rarity, themes]] of Object.entries(AD_SETS)) {
    add('ad_set_' + id, rarity, 'layers', name, `Complete Booru-verified NSFW puzzles on every theme of the set: ${themes.map((g) => AD_THEMES[g]).join(', ')}`, themes.length, (p) => themes.filter((g) => has(p, 'adTagGroupsCompleted', g)).length);
  }

  // Furry themes: how many different ones
  const species = (p) => AD_FUR_THEMES.filter((g) => has(p, 'adTagGroupsCompleted', g)).length;
  add('ad_species_5', 'uncommon', 'sparkle', 'Animal attraction', 'Complete Booru-verified NSFW puzzles on 5 different furry themes', 5, species);
  add('ad_species_15', 'epic', 'sparkle', 'Zoologist of passion', 'Complete Booru-verified NSFW puzzles on 15 different furry themes', 15, species);
  add('ad_species_all', 'legendary', 'crown', 'Heart of the whole pack', `Complete Booru-verified NSFW puzzles on all ${AD_FUR_THEMES.length} furry themes`, AD_FUR_THEMES.length, species);

  // Trials
  add('ad_streak_3', 'uncommon', 'calendar', 'Three hot nights', 'Complete a Booru-verified NSFW puzzle (300+ pieces) 3 days in a row', 3, stat('adStreakBest'));
  add('ad_streak_7', 'epic', 'calendar', 'Week without sleep', 'Complete a Booru-verified NSFW puzzle (300+ pieces) 7 days in a row', 7, stat('adStreakBest'));
  add('ad_streak_30', 'legendary', 'calendar', 'Month of sin', 'Complete a Booru-verified NSFW puzzle (300+ pieces) 30 days in a row', 30, stat('adStreakBest'));
  add('ad_streak_100', 'mythic', 'calendar', 'Hundred nights', 'Complete a Booru-verified NSFW puzzle (300+ pieces) 100 days in a row', 100, stat('adStreakBest'));
  add('ad_day_3', 'rare', 'clock', 'One more round', 'Complete 3 Booru-verified NSFW puzzles (300+ pieces each) in one day', 3, stat('adDayBest'));
  add('ad_day_5', 'epic', 'clock', 'Insatiable', 'Complete 5 Booru-verified NSFW puzzles (300+ pieces each) in one day', 5, stat('adDayBest'));
  add('ad_themes_5', 'uncommon', 'layers', 'Rich plot', 'Complete a 300+ piece Booru-verified NSFW puzzle that matches 5 themes at once', 5, stat('adMaxThemes'));
  add('ad_themes_12', 'rare', 'layers', 'Everything at once', 'Complete a 300+ piece Booru-verified NSFW puzzle that matches 12 themes at once', 12, stat('adMaxThemes'));
  add('ad_themes_20', 'epic', 'layers', 'Overloaded senses', 'Complete a 300+ piece Booru-verified NSFW puzzle that matches 20 themes at once', 20, stat('adMaxThemes'));
  add('ad_themes_35', 'legendary', 'layers', 'Everything, everywhere', 'Complete a 300+ piece Booru-verified NSFW puzzle that matches 35 themes at once', 35, stat('adMaxThemes'));
  add('ad_size_2000', 'epic', 'grid', 'Until dawn', 'Complete a 2,000+ piece Booru-verified NSFW puzzle', 2000, stat('adNsfwMaxPieces'));
  add('ad_size_3000', 'legendary', 'grid', 'Monument to desire', 'Complete a 3,000+ piece Booru-verified NSFW puzzle', 3000, stat('adNsfwMaxPieces'));
  add('ad_pieces_10k', 'uncommon', 'grid', 'Ten thousand touches', 'Complete Booru-verified NSFW puzzles with 10,000 pieces in total', 10000, stat('adPieces'));
  add('ad_pieces_50k', 'rare', 'grid', 'Fifty thousand touches', 'Complete Booru-verified NSFW puzzles with 50,000 pieces in total', 50000, stat('adPieces'));
  add('ad_pieces_250k', 'legendary', 'grid', 'Quarter of a million touches', 'Complete Booru-verified NSFW puzzles with 250,000 pieces in total', 250000, stat('adPieces'));
  add('ad_pieces_500k', 'mythic', 'grid', 'Half a million touches', 'Complete Booru-verified NSFW puzzles with 500,000 pieces in total', 500000, stat('adPieces'));
  add('ad_hours_10', 'uncommon', 'clock', 'Ten hours of pleasure', 'Spend 10 hours on completed Booru-verified NSFW puzzles', 10, (p) => Math.floor(stat('adMs')(p) / 3600000));
  add('ad_hours_100', 'epic', 'clock', 'Hundred hours of pleasure', 'Spend 100 hours on completed Booru-verified NSFW puzzles', 100, (p) => Math.floor(stat('adMs')(p) / 3600000));
  add('ad_night_10', 'rare', 'clock', 'Creature of the night', 'Complete 10 Booru-verified NSFW puzzles (300+ pieces each) after midnight (00:00-04:59)', 10, stat('adNsfwNightPuzzles'));
  add('ad_night_50', 'legendary', 'clock', 'The night belongs to you', 'Complete 50 Booru-verified NSFW puzzles (300+ pieces each) after midnight (00:00-04:59)', 50, stat('adNsfwNightPuzzles'));
  add('ad_coop_10', 'epic', 'users', 'Trusted circle', 'Complete 10 Booru-verified NSFW puzzles (300+ pieces each) in multiplayer', 10, stat('adNsfwCoopPuzzles'));
  add('ad_flip_10', 'rare', 'flip', 'Turned over', 'Complete 10 Booru-verified NSFW puzzles (300+ pieces each) with piece flipping', 10, stat('adNsfwFlipPuzzles'));
  add('ad_mystery_10', 'rare', 'shuffle', 'Blind date', 'Complete 10 Booru-verified NSFW puzzles (300+ pieces each) from Mystery Randomizer or a random pool', 10, stat('adNsfwMysteryPuzzles'));
  add('ad_locked_10', 'epic', 'lock', 'Strict discipline', 'Complete 10 Booru-verified NSFW puzzles (300+ pieces each) in locked Fair play with rotation', 10, stat('adNsfwLockedRotPuzzles'));
  add('ad_locked_1000', 'legendary', 'lock', 'Absolute obedience', 'Complete a 1,000+ piece Booru-verified NSFW puzzle in locked Fair play with rotation', 1, stat('adLocked1000'));
  add('ad_nightq_1', 'common', 'checkCircle', 'Night errand', 'Finish your first night quest', 1, stat('nightQuests'));
  add('ad_nightq_25', 'rare', 'checkCircle', 'Night shift', 'Finish 25 night quests', 25, stat('nightQuests'));
  add('ad_nightq_100', 'epic', 'checkCircle', 'Regular of the night', 'Finish 100 night quests', 100, stat('nightQuests'));

  for (const g of Object.keys(AD_THEMES)) {
    if (NO_SERIES.includes(g)) continue;
    for (const [n, rarity, icon, prefix] of STEPS) {
      if (HAVE[g]?.includes(n) || (n === 40 && !AD_LEGEND_THEMES.includes(g))) continue;
      add(`ad_fan_${g}_${n}`, rarity, icon, prefix + AD_THEMES[g], `Complete ${n} Booru-verified NSFW puzzles (300+ pieces each) on the theme: ${AD_THEMES[g]}`, n, (p) => p.stats.adTagCounts?.[g] || 0);
    }
  }
  // The whole category. The last one counts everything except itself.
  const count = (p) => Object.keys(p.achievements || {}).filter((id) => id.startsWith('ad_') && id !== 'ad_all').length;
  add('ad_ach_100', 'epic', 'crown', 'Baron of midnight', 'Unlock 100 achievements of the After Dark category', 100, count);
  add('ad_ach_250', 'legendary', 'crown', 'Prince of midnight', 'Unlock 250 achievements of the After Dark category', 250, count);
  add('ad_ach_500', 'legendary', 'crown', 'King of midnight', 'Unlock 500 achievements of the After Dark category', 500, count);
  add('ad_ach_1000', 'mythic', 'crown', 'Emperor of midnight', 'Unlock 1,000 achievements of the After Dark category', 1000, count);
  add('ad_all', 'mythic', 'crown', 'Ruler of midnight', 'Unlock every achievement of the After Dark category', out.length + 168, count);
  return out;
}
export const MORE_AD_ACHIEVEMENTS = build();

// ---------- Counters ----------
export const AD_STATS = { adPieces: 0, adMs: 0, adMaxThemes: 0, adLocked1000: 0, adDayKey: 0, adDayN: 0, adDayBest: 0, adStreak: 0, adStreakBest: 0, nightQuests: 0 };

const dayKey = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
/** Called once for every completed After Dark puzzle of 300+ pieces. themes: how many themes the picture matches. */
export function countAfterDark(stats, ev, { pieces, activeMs, themes, now }) {
  stats.adPieces = (stats.adPieces || 0) + pieces;
  stats.adMs = (stats.adMs || 0) + Math.max(0, activeMs || 0);
  stats.adMaxThemes = Math.max(stats.adMaxThemes || 0, themes);
  if (pieces >= 1000 && ev.fairPlay && ev.lockRules && ev.rotation) stats.adLocked1000 = (stats.adLocked1000 || 0) + 1;
  const d = new Date(now), today = dayKey(d);
  if (today < (stats.adDayKey || 0)) return; // an old puzzle found later
  if (today !== stats.adDayKey) {
    const yesterday = dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));
    stats.adStreak = stats.adDayKey === yesterday ? (stats.adStreak || 0) + 1 : 1;
    stats.adDayKey = today;
    stats.adDayN = 0;
  }
  stats.adDayN = (stats.adDayN || 0) + 1;
  stats.adDayBest = Math.max(stats.adDayBest || 0, stats.adDayN);
  stats.adStreakBest = Math.max(stats.adStreakBest || 0, stats.adStreak);
}

// ---------- Cosmetics ----------
const ach = (value) => ({ type: 'ach', value });
const layers = (bgColor, ...sizes) => ({ bgColor, bgSize: [...sizes, '100% 100%'].join(', '), bgRepeat: [...sizes.map(() => 'repeat'), 'no-repeat'].join(', ') });
const grad = (stops) => `linear-gradient(135deg,${stops})`;
const W = 'fill="#fff" fill-opacity=".94"';

// Every frame needs a .frame-<id> rule in styles.css
export const AD_FRAMES = [
  { id: 'ad_velvet_rope', name: 'Velvet Rope', unlock: ach('ad_set_dungeon') },
  { id: 'ad_black_lace', name: 'Black Lace', unlock: ach('ad_set_wardrobe') },
  { id: 'ad_wild_fur', name: 'Wild Fur', unlock: ach('ad_set_bestiary') },
  { id: 'ad_hellfire', name: 'Hellfire', unlock: ach('ad_set_myths') },
  { id: 'ad_rose_ring', name: 'Ring of Roses', unlock: ach('ad_set_tenderness') },
  { id: 'ad_liquid_latex', name: 'Liquid Latex', unlock: ach('ad_pairs_20') },
  { id: 'ad_neon_sign', name: 'Neon Sign', unlock: ach('ad_set_night_out') },
  { id: 'ad_wolf_pack', name: 'Wolf Pack', unlock: ach('ad_set_whole_pack') },
  { id: 'ad_dragon_scales', name: 'Dragon Scales', unlock: ach('ad_set_scales') },
  { id: 'ad_visor', name: 'Protogen Visor', unlock: ach('ad_set_fandom') },
  { id: 'ad_ectoplasm', name: 'Ectoplasm', unlock: ach('ad_set_monster_ball') },
  { id: 'ad_steel_cuff', name: 'Steel Cuff', unlock: ach('ad_set_torture_garden') },
  { id: 'ad_hot_wax', name: 'Hot Wax', unlock: ach('ad_set_no_limits') },
  { id: 'ad_silk_ribbon', name: 'Silk Ribbon', unlock: ach('ad_set_dressing_room') },
  { id: 'ad_holy_sweat', name: 'Drops of Sweat', unlock: ach('ad_set_armpit_temple') },
  { id: 'ad_anklet', name: 'Golden Anklet', unlock: ach('ad_set_foot_kingdom') },
  { id: 'ad_midnight_crown', name: 'Midnight Crown', unlock: ach('ad_all') },
];

export const AD_TITLES = [
  ['ad_night_owl', 'Creature of the Night', 'ad_night_10'], ['ad_beast_tamer', 'Beast Tamer', 'ad_set_bestiary'], ['ad_myth_hunter', 'Myth Hunter', 'ad_set_myths'], ['ad_fashionista', 'Boudoir Stylist', 'ad_set_wardrobe'],
  ['ad_actor', 'Master of Roles', 'ad_set_roles'], ['ad_warden', 'Dungeon Warden', 'ad_set_dungeon'], ['ad_romantic', 'Tender Soul', 'ad_set_tenderness'], ['ad_acrobat', 'Bedroom Acrobat', 'ad_set_positions'],
  ['ad_anatomist', 'Connoisseur of Curves', 'ad_set_body'], ['ad_party', 'Life of the Night', 'ad_set_night_out'], ['ad_curator', 'Keeper of Curiosities', 'ad_set_exotic'], ['ad_alchemist', 'Love Alchemist', 'ad_pairs_all'],
  ['ad_insatiable', 'Insatiable One', 'ad_day_5'], ['ad_disciplined', 'Perfectly Obedient', 'ad_locked_1000'], ['ad_ruler', 'Ruler of Midnight', 'ad_all'],
  ['ad_pack_leader', 'Leader of the Pack', 'ad_set_whole_pack'], ['ad_scaled_one', 'Scaled One', 'ad_set_scales'], ['ad_fluffy_one', 'Pure Fluff', 'ad_set_small_wild'], ['ad_fandom_soul', 'Soul of the Fandom', 'ad_set_fandom'],
  ['ad_foxy', 'Sly Fox', 'ad_fan_fur_fox_15'], ['ad_big_wolf', 'Big Bad Wolf', 'ad_fan_fur_wolf_15'], ['ad_alley_cat', 'Alley Cat', 'ad_fan_fur_cat_15'], ['ad_shark_bait', 'Shark Bait', 'ad_fan_fur_shark_15'],
  ['ad_kobold_friend', 'Friend of Kobolds', 'ad_fan_fur_kobold_15'], ['ad_monster_lover', 'Monster Lover', 'ad_set_monster_ball'], ['ad_strange', 'Strange but Loved', 'ad_set_strange_love'], ['ad_costumier', 'Backstage Costumier', 'ad_set_dressing_room'],
  ['ad_gardener', 'Gardener of Delights', 'ad_set_torture_garden'], ['ad_limitless', 'Without Limits', 'ad_set_no_limits'], ['ad_bad_habit', 'Someone\'s Bad Habit', 'ad_set_wild_habits'], ['ad_olympian', 'Bedroom Olympian', 'ad_set_gymnastics'],
  ['ad_homebody', 'Restless Homebody', 'ad_set_home_tour'], ['ad_traveller', 'Shameless Traveller', 'ad_set_world_tour'], ['ad_matchmaker', 'Matchmaker of Midnight', 'ad_pairs_60'], ['ad_emperor', 'Emperor of Midnight', 'ad_ach_1000'],
  ['ad_pit_priest', 'High Priest of Armpits', 'ad_set_armpit_temple'], ['ad_foot_king', 'Ruler of the Foot Kingdom', 'ad_set_foot_kingdom'], ['ad_sniffer', 'Keen Nose', 'ad_fan_musk_15'], ['ad_sommelier', 'Sock Sommelier', 'ad_fan_socks_fetish_15'],
  ['ad_doormat', 'Happy Doormat', 'ad_tag_trampling'], ['ad_worshipper', 'Devoted Worshipper', 'ad_set_worship'], ['ad_five_senses', 'Drunk on Touch', 'ad_set_five_senses'], ['ad_panty_thief', 'Panty Thief', 'ad_tag_panty_theft'],
].map(([id, name, a]) => ({ id, name, unlock: ach(a) }));

export const AD_BANNERS = [
  { id: 'ad_fishnet', name: 'Fishnet', unlock: ach('ad_set_wardrobe'), ...layers('#2a0a1e', '18px 18px', '18px 18px'), css: `linear-gradient(45deg, transparent 47%, rgba(255,228,240,.34) 47% 53%, transparent 53%), linear-gradient(-45deg, transparent 47%, rgba(255,228,240,.34) 47% 53%, transparent 53%), ${grad('#17060f 0%,#5b0f35 55%,#be185d 100%')}` },
  { id: 'ad_shibari', name: 'Knots', unlock: ach('ad_set_dungeon'), ...layers('#2b0d0d', '64px 64px', '64px 64px', '64px 64px'), css: `radial-gradient(circle at 50% 50%, #e7c08a 0 4px, #7c4a1e 4.6px 6px, transparent 6.6px), linear-gradient(45deg, transparent 48%, rgba(231,192,138,.62) 48% 52%, transparent 52%), linear-gradient(-45deg, transparent 48%, rgba(231,192,138,.62) 48% 52%, transparent 52%), ${grad('#1b0707 0%,#5f1220 60%,#8c1d2c 100%')}` },
  { id: 'ad_red_curtain', name: 'Red Curtain', unlock: ach('ad_set_roles'), css: `linear-gradient(180deg, transparent 78%, rgba(0,0,0,.42)), repeating-linear-gradient(90deg, #4c0410 0 6px, #a40f26 16px, #d2203a 22px, #8a0b1f 30px, #4c0410 38px)` },
  { id: 'ad_rose_petals', name: 'Rose Petals', unlock: ach('ad_set_tenderness'), ...layers('#3b0a1c', '96px 60px', '96px 60px', '70px 84px'), css: `radial-gradient(ellipse 9px 6px at 22px 18px, rgba(251,113,133,.85) 0 92%, transparent), radial-gradient(ellipse 6px 9px at 70px 42px, rgba(244,63,94,.8) 0 92%, transparent), radial-gradient(ellipse 7px 5px at 40px 64px, rgba(254,205,211,.6) 0 92%, transparent), ${grad('#26060f 0%,#7f1235 60%,#be3a5a 100%')}` },
  { id: 'ad_hell_gate', name: 'Gates of Hell', unlock: ach('ad_set_myths'), css: `radial-gradient(ellipse at 50% 130%, rgba(254,215,102,.95) 0 14%, rgba(249,115,22,.75) 34%, transparent 66%), repeating-conic-gradient(from 0deg at 50% 130%, rgba(0,0,0,.26) 0 5deg, transparent 5deg 11deg), ${grad('#12030a 0%,#5f0a1c 60%,#9f1239 100%')}` },
  { id: 'ad_leopard', name: 'Leopard', unlock: ach('ad_set_bestiary'), ...layers('#c98a3c', '46px 40px', '58px 52px'), css: `radial-gradient(ellipse 7px 6px at 14px 12px, #a4602a 0 55%, #2b160b 60% 96%, transparent), radial-gradient(ellipse 6px 7px at 38px 34px, #a4602a 0 50%, #2b160b 56% 96%, transparent), ${grad('#d9a253 0%,#c07f35 60%,#8f5522 100%')}` },
  { id: 'ad_neon_hearts', name: 'Neon Hearts', unlock: ach('ad_set_night_out'), ...layers('#0d0620', '72px 72px', '72px 72px'), css: `radial-gradient(circle at 26px 30px, transparent 0 8px, #ff4fa3 8.6px 10px, transparent 11px), radial-gradient(circle at 58px 58px, transparent 0 5px, #4fe3ff 5.6px 7px, transparent 8px), ${grad('#0d0620 0%,#3b0a5c 60%,#7a1160 100%')}` },
  { id: 'ad_wet_gloss', name: 'Wet Gloss', unlock: ach('ad_pairs_20'), css: `linear-gradient(115deg, transparent 18%, rgba(255,255,255,.5) 22% 24%, transparent 32%, transparent 56%, rgba(255,255,255,.28) 61% 66%, transparent 74%), ${grad('#050507 0%,#26262f 45%,#0a0a0d 70%,#3a3a48 100%')}` },
  { id: 'ad_moonlit', name: 'Moonlit Bedroom', unlock: ach('ad_night_50'), css: `radial-gradient(circle at 82% 26%, #fdf4d3 0 13px, rgba(253,244,211,.28) 15px 28px, transparent 44px), repeating-linear-gradient(90deg, rgba(8,8,26,.5) 0 3px, transparent 3px 44px), ${grad('#0b0b25 0%,#2a2360 58%,#6b3f7d 100%')}` },
  { id: 'ad_paw_trail', name: 'Paw Trail', unlock: ach('ad_set_whole_pack'), ...layers('#3a2414', '60px 60px', '60px 60px', '60px 60px', '60px 60px'), css: `radial-gradient(ellipse 9px 7px at 30px 36px, #ffd9a8 0 94%, transparent), radial-gradient(circle at 18px 24px, #ffd9a8 0 4px, transparent 4.8px), radial-gradient(circle at 30px 19px, #ffd9a8 0 4px, transparent 4.8px), radial-gradient(circle at 42px 24px, #ffd9a8 0 4px, transparent 4.8px), ${grad('#2a1608 0%,#7a4318 60%,#c2742a 100%')}` },
  { id: 'ad_scale_mail', name: 'Scales', unlock: ach('ad_set_scales'), ...layers('#063b35', '28px 28px', '28px 28px'), css: `radial-gradient(circle at 14px 0, rgba(110,231,183,.5) 0 11px, rgba(6,40,36,.75) 12px 13.5px, transparent 14px), radial-gradient(circle at 0 14px, rgba(45,212,191,.42) 0 11px, rgba(6,40,36,.75) 12px 13.5px, transparent 14px), ${grad('#04231f 0%,#0f766e 60%,#34d399 100%')}` },
  { id: 'ad_visor_glow', name: 'Visor Glow', unlock: ach('ad_set_fandom'), ...layers('#04070f', '8px 8px', '100% 100%', '100% 100%'), css: `radial-gradient(circle at 4px 4px, rgba(4,7,15,.62) 0 1.2px, transparent 1.8px), radial-gradient(ellipse 16% 26% at 30% 46%, #4ff2ff 0 70%, transparent), radial-gradient(ellipse 16% 26% at 70% 46%, #4ff2ff 0 70%, transparent), ${grad('#04070f 0%,#101b34 60%,#20345f 100%')}` },
  { id: 'ad_ghost_light', name: 'Ghost Light', unlock: ach('ad_set_monster_ball'), css: `radial-gradient(circle at 20% 70%, rgba(134,239,172,.6), transparent 26%), radial-gradient(circle at 52% 28%, rgba(196,181,253,.6), transparent 24%), radial-gradient(circle at 84% 64%, rgba(103,232,249,.55), transparent 28%), ${grad('#0a0718 0%,#24124a 60%,#123c3c 100%')}` },
  { id: 'ad_chains', name: 'Chains', unlock: ach('ad_set_torture_garden'), ...layers('#15161c', '44px 26px', '44px 26px'), css: `radial-gradient(ellipse 13px 7px at 13px 13px, transparent 0 58%, #cbd5e1 62% 92%, transparent 96%), radial-gradient(ellipse 13px 4px at 35px 13px, transparent 0 40%, #94a3b8 48% 92%, transparent 96%), ${grad('#0d0e13 0%,#2c2f3b 60%,#5b1a26 100%')}` },
  { id: 'ad_satin', name: 'Satin Sheets', unlock: ach('ad_set_home_tour'), css: `repeating-linear-gradient(118deg, rgba(255,255,255,.2) 0 4px, transparent 22px 40px, rgba(60,0,24,.34) 58px 66px, transparent 84px 92px), ${grad('#6b0f2e 0%,#b91c4b 50%,#e85d86 100%')}` },
  { id: 'ad_tropic_night', name: 'Tropical Night', unlock: ach('ad_set_world_tour'), css: `radial-gradient(circle at 50% 74%, #ffe29a 0 20px, rgba(255,158,94,.5) 24px 44px, transparent 78px), repeating-linear-gradient(0deg, rgba(255,226,154,.22) 0 2px, transparent 2px 9px), linear-gradient(180deg, #1b1147 0%, #7a1f6b 48%, #ff6f61 74%, #123a5c 76%, #0a1f38 100%)` },
  { id: 'ad_footprints', name: 'Bare Footprints', unlock: ach('ad_set_foot_kingdom'), ...layers('#5b2a3c', '64px 56px', '64px 56px', '64px 56px', '64px 56px', '64px 56px'), css: `radial-gradient(ellipse 6px 9px at 22px 33px, #ffd6c9 0 94%, transparent), radial-gradient(circle at 16px 20px, #ffd6c9 0 2.600px, transparent 3.200px), radial-gradient(circle at 22px 18px, #ffd6c9 0 2.600px, transparent 3.200px), radial-gradient(circle at 28px 21px, #ffd6c9 0 2.200px, transparent 2.800px), radial-gradient(ellipse 4px 5px at 50px 12px, rgba(255,214,201,.4) 0 94%, transparent), ${grad('#3b1424 0%,#9d3a55 60%,#e58b76 100%')}` },
  { id: 'ad_steam', name: 'Hot Steam', unlock: ach('ad_set_armpit_temple'), ...layers('#5a3208', '90px 70px', '70px 50px', '100% 100%'), css: `radial-gradient(ellipse 4px 6px at 20px 24px, rgba(224,247,255,.85) 0 88%, transparent), radial-gradient(ellipse 3px 4px at 50px 34px, rgba(224,247,255,.7) 0 88%, transparent), radial-gradient(ellipse 60% 70% at 60% 110%, rgba(255,255,255,.42), transparent), ${grad('#4a1d0a 0%,#b45309 60%,#fbbf6b 100%')}` },
  { id: 'ad_midnight_throne', name: 'Midnight Throne', unlock: ach('ad_all'), ...layers('#120418', '40px 40px', '40px 40px'), css: `radial-gradient(circle at 20px 20px, #ffd76a 0 2px, transparent 3px), conic-gradient(from 45deg at 50% 50%, rgba(255,93,143,.2) 25%, rgba(0,0,0,.24) 0 50%, rgba(139,92,246,.2) 0 75%, rgba(0,0,0,.24) 0), ${grad('#120418 0%,#6d1145 50%,#c98a1c 100%')}` },
];

export const AD_AVATARS = [
  { id: 'ad_lips', name: 'Red Lips', bg: grad('#4c0519,#e11d48'), unlock: ach('ad_tag_lipstick'), svg: '<path d="M10 31c7-9 14-13 18-11l4 3 4-3c4-2 11 2 18 11-6 11-13 16-22 16S16 42 10 31z" fill="#ff5c7c"/><path d="M10 31c9-2 15 1 22 1s13-3 22-1c-8 5-14 7-22 7s-14-2-22-7z" fill="#4c0519"/><path d="M22 26c2-2 4-3 6-2" stroke="#fff" stroke-width="2.400" stroke-linecap="round" fill="none"/>' },
  { id: 'ad_venetian', name: 'Venetian Mask', bg: grad('#7c3aed,#1e0b3b'), unlock: ach('ad_tag_masks'), svg: `<path d="M8 25c8-6 17-5 24 0 7-5 16-6 24 0 0 12-6 19-14 19-5 0-8-4-10-8-2 4-5 8-10 8-8 0-14-7-14-19z" ${W}/><path d="M16 29c5-2 9 0 11 4-4 3-9 2-11-4zM48 29c-5-2-9 0-11 4 4 3 9 2 11-4z" fill="#3b0764"/><path d="M32 22l-4-9 4-4 4 4z" fill="#fbbf24"/>` },
  { id: 'ad_heel', name: 'Stiletto', bg: grad('#111827,#be123c'), unlock: ach('ad_tag_heels_boots'), svg: `<path d="M11 16c4 1 7 4 11 10 5 8 11 12 24 14 5 1 7 3 7 7H33c-7 0-11-7-15-14l-1 17h-4l-2-20z" ${W}/><path d="M33 47h20" stroke="#fb7185" stroke-width="2.600" stroke-linecap="round"/>` },
  { id: 'ad_cuffs', name: 'Handcuffs', bg: grad('#475569,#0f172a'), unlock: ach('ad_set_dungeon'), svg: '<circle cx="20" cy="38" r="10" fill="none" stroke="#fff" stroke-width="4.400"/><circle cx="44" cy="38" r="10" fill="none" stroke="#fff" stroke-width="4.400"/><path d="M23 27c3-7 15-7 18 0" fill="none" stroke="#fda4af" stroke-width="3.400" stroke-dasharray="4 3" stroke-linecap="round"/>' },
  { id: 'ad_devil_heart', name: 'Devilish Heart', bg: grad('#f43f5e,#3b0764'), unlock: ach('ad_set_myths'), svg: `<path d="M32 53C18 43 11 35 11 27c0-6 5-10 10-10s9 3 11 7c2-4 6-7 11-7s10 4 10 10c0 8-7 16-21 26z" ${W}/><path d="M17 19c-3-3-4-6-3-10 3 3 7 4 10 8zM47 19c3-3 4-6 3-10-3 3-7 4-10 8z" fill="#fbbf24"/>` },
  { id: 'ad_rose', name: 'Dark Rose', bg: grad('#9f1239,#1c0610'), unlock: ach('ad_set_tenderness'), svg: '<path d="M32 34v21" stroke="#4ade80" stroke-width="3.600" stroke-linecap="round"/><path d="M32 47c4-6 9-7 13-6-1 5-6 8-13 6z" fill="#4ade80"/><path d="M18 20c5 0 8-2 14-9 6 7 9 9 14 9 1 10-5 17-14 17S17 30 18 20z" fill="#fb7185"/><path d="M32 11c-5 8-5 14 0 18 5-4 5-10 0-18z" fill="#ffe4e6"/>' },
  { id: 'ad_candle', name: 'Candle', bg: grad('#f59e0b,#4a044e'), unlock: ach('ad_night_10'), svg: `<path d="M32 9c6 7 8 11 5 16-2 3-8 3-10 0-3-5-1-9 5-16z" fill="#fde047"/><path d="M24 30h16v24H24z" ${W}/><path d="M24 30h16v5c-2 0-2 5-4 5s-2-4-4-4-2 7-4 7-2-6-4-6z" fill="#fecdd3"/>` },
  { id: 'ad_paw', name: 'Soft Paw', bg: grad('#fb923c,#7c2d12'), unlock: ach('ad_tag_fur_paws'), svg: `<path d="M32 30c9 0 15 7 15 14 0 5-4 8-8 7-3-1-5-1-7-1s-4 0-7 1c-4 1-8-2-8-7 0-7 6-14 15-14z" ${W}/><ellipse cx="15" cy="27" rx="5" ry="7" ${W}/><ellipse cx="26" cy="18" rx="5" ry="7.500" ${W}/><ellipse cx="38" cy="18" rx="5" ry="7.500" ${W}/><ellipse cx="49" cy="27" rx="5" ry="7" ${W}/><path d="M32 36c5 0 8 4 8 7s-4 3-8 3-8 0-8-3 3-7 8-7z" fill="#fda4af"/>` },
  { id: 'ad_sly_fox', name: 'Sly Fox', bg: grad('#f97316,#431407'), unlock: ach('ad_fan_fur_fox_5'), svg: `<path d="M11 10l13 10h16l13-10-2 24-19 21-19-21z" fill="#fdba74"/><path d="M13 34l19 21 19-21-12 4-7 9-7-9z" ${W}/><path d="M20 30c4-3 7-2 9 1-3 2-6 2-9-1zM44 30c-4-3-7-2-9 1 3 2 6 2 9-1z" fill="#431407"/><circle cx="32" cy="50" r="3.200" fill="#431407"/>` },
  { id: 'ad_shark_fin', name: 'Shark Fin', bg: grad('#38bdf8,#0c2a4d'), unlock: ach('ad_fan_fur_shark_5'), svg: `<path d="M14 42c5-15 15-26 30-29-5 9-4 19 3 29z" ${W}/><path d="M7 44c5-4 9-4 13 0s8 4 12 0 8-4 12 0 8 4 13 0" fill="none" stroke="#bae6fd" stroke-width="3.600" stroke-linecap="round"/><path d="M14 53c4-3 7-3 10 0s7 3 10 0 7-3 10 0" fill="none" stroke="#7dd3fc" stroke-width="3" stroke-linecap="round"/>` },
  { id: 'ad_protogen', name: 'Protogen', bg: grad('#22d3ee,#1e1b4b'), unlock: ach('ad_tag_fur_protogen'), svg: `<path d="M13 9l10 11h18L51 9l3 24c0 13-10 21-22 21S10 46 10 33z" ${W}/><path d="M14 31c5-7 31-7 36 0 1 10-8 17-18 17s-19-7-18-17z" fill="#0b1026"/><path d="M20 34c2-4 6-4 8 0M36 34c2-4 6-4 8 0M25 42l3-2 4 2 4-2 3 2" fill="none" stroke="#4ff2ff" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>` },
  { id: 'ad_dragon_eye', name: 'Dragon Eye', bg: grad('#10b981,#052e2b'), unlock: ach('ad_set_scales'), svg: '<path d="M6 32c8-12 17-18 26-18s18 6 26 18c-8 12-17 18-26 18S14 44 6 32z" fill="#fde047"/><circle cx="32" cy="32" r="14" fill="#f59e0b"/><ellipse cx="32" cy="32" rx="4" ry="13.500" fill="#1c1003"/><circle cx="37" cy="26" r="2.600" fill="#fff"/>' },
  { id: 'ad_bunny_mask', name: 'Bunny Host', bg: grad('#ec4899,#1f1030'), unlock: ach('ad_tag_bunny_suits'), svg: `<path d="M24 31C15 25 13 10 19 7c6-2 10 11 10 22zM40 31c9-6 11-21 5-24-6-2-10 11-10 22z" ${W}/><path d="M22 27c-4-5-5-12-3-15 3 2 6 9 6 15zM42 27c4-5 5-12 3-15-3 2-6 9-6 15z" fill="#f9a8d4"/><path d="M32 44l-13-7v15zM32 44l13-7v15z" fill="#111827" stroke="#fff" stroke-width="2.400" stroke-linejoin="round"/><circle cx="32" cy="44.500" r="4" ${W}/>` },
  { id: 'ad_ghosty', name: 'Shameless Ghost', bg: grad('#a78bfa,#1e1b4b'), unlock: ach('ad_tag_ghosts'), svg: `<path d="M14 52V29c0-12 8-19 18-19s18 7 18 19v23l-6-5-6 5-6-5-6 5-6-5z" ${W}/><circle cx="25" cy="28" r="3.200" fill="#312e81"/><path d="M36 28c2-2 5-2 7 0" fill="none" stroke="#312e81" stroke-width="2.800" stroke-linecap="round"/><path d="M27 36h10c0 8-3 10-5 10s-5-2-5-10z" fill="#fb7185"/>` },
  { id: 'ad_ufo', name: 'Abduction', bg: grad('#4ade80,#0f172a'), unlock: ach('ad_tag_aliens'), svg: `<path d="M22 34h20l9 22H13z" fill="#fef08a" fill-opacity=".72"/><path d="M21 24c0-8 5-13 11-13s11 5 11 13z" fill="#a7f3d0"/><ellipse cx="32" cy="28" rx="24" ry="8" ${W}/><circle cx="18" cy="28" r="2.400" fill="#16a34a"/><circle cx="32" cy="30.500" r="2.400" fill="#16a34a"/><circle cx="46" cy="28" r="2.400" fill="#16a34a"/><path d="M32 53c-5-4-7-6-7-9a3.600 3.600 0 0 1 7-1 3.600 3.600 0 0 1 7 1c0 3-2 5-7 9z" fill="#f43f5e"/>` },
  { id: 'ad_footprint', name: 'Bare Foot', bg: grad('#fb7185,#4c0519'), unlock: ach('ad_tag_foot_worship'), svg: `<path d="M22 27c0-6 5-8 11-7 7 1 11 6 10 13-1 6-4 8-4 13 0 6-3 10-8 10s-7-4-7-9c0-7-2-13-2-20z" ${W}/><ellipse cx="23" cy="14" rx="4.600" ry="5.600" ${W}/><circle cx="32" cy="12.500" r="3.300" ${W}/><circle cx="39" cy="14.500" r="2.900" ${W}/><circle cx="44.500" cy="18.500" r="2.500" ${W}/><circle cx="48" cy="23.500" r="2.200" ${W}/><path d="M32 53c-4-3-5-5-5-7a2.600 2.600 0 0 1 5-1 2.600 2.600 0 0 1 5 1c0 2-1 4-5 7z" fill="#f43f5e"/>` },
  { id: 'ad_sweat_drop', name: 'Drop of Sweat', bg: grad('#fbbf24,#7c2d12'), unlock: ach('ad_tag_pit_worship'), svg: `<path d="M32 8c10 13 17 21 17 30a17 17 0 0 1-34 0c0-9 7-17 17-30z" ${W}/><path d="M32 50c-7-5-10-8-10-12a5.200 5.200 0 0 1 10-2 5.200 5.200 0 0 1 10 2c0 4-3 7-10 12z" fill="#f43f5e"/><path d="M52 10c3 4 5 6 5 9a5 5 0 0 1-10 0c0-3 2-5 5-9z" fill="#7dd3fc"/>` },
  { id: 'ad_midnight', name: 'Midnight King', bg: 'conic-gradient(from 210deg,#ff5d8f,#4c1d95,#0b0620,#c98a1c,#ff5d8f)', unlock: ach('ad_all'), svg: `<path d="M39 13a20 20 0 1 0 13 27A16 16 0 0 1 39 13z" ${W}/><path d="M36 30l3-9 5 5 5-7 2 12z" fill="#fbbf24"/>` },
];
