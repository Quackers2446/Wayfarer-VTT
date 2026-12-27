// Combat spells the earlier batches left to the table.  Where a rule is simpler than the book, `notes` says how.
import {spell, dmg, damage, condition, status, summon, onTriggers} from './builders.mjs';

const ally = (base = 1) => ({base, side: 'ally', self: true});
const cure = (names, extra = {}) => ({kind: 'effect', trigger: 'cast', area: 'footprint', cure: names, ...extra});
const chosen = special => ({kind: 'special', trigger: 'cast', area: 'footprint', special});
// A spell that goes on being worked: `mode` names its entry in spell-sustain.mjs.
const held = (name, level, mode, fields) => spell(name, level, {concentration: true, duration: 60, sustain: mode, ...fields});
const conjure = (name, level, creature, extra = {}) => spell(name, level, {shape: 'point', sight: true, effects: [summon(creature)], ...extra});

export const batch = [
  spell('Spare the Dying', 0, {range: 5, targets: ally(), effects: [{kind: 'special', trigger: 'cast', area: 'footprint', special: 'stabilize'}]}),
  spell('True Strike', 0, {range: 0, shape: 'self', concentration: true, duration: 12,
    notes: 'Advantage on your next attack.', effects: [status({name: 'True Strike', attack: 'adv', ends: {onAttack: true}})]}),

  spell('Branding Smite', 2, {timing: 'bonus', range: 0, shape: 'self', concentration: true, duration: 60,
    effects: [status({name: 'Branding Smite', riders: [{formula: '2d6', type: 'radiant', upcast: '1d6', consume: true}]})]}),
  spell('Calm Emotions', 2, {range: 60, shape: 'circle', radius: 20, concentration: true, duration: 60,
    notes: 'Ends charm and fear on allies in the circle.', effects: [cure(['Charmed', 'Frightened'], {affects: 'allies'})]}),
  spell('Crown of Madness', 2, {range: 120, sight: true, concentration: true, duration: 60, targets: {base: 1, side: 'enemy', types: ['humanoid']},
    effects: [condition('Charmed', {save: 'wis', repeatSave: 'end', dominated: true})]}),
  spell('Darkvision', 2, {range: 5, duration: 28800, targets: ally(), effects: [status({name: 'Darkvision'})]}),

  spell('Beacon of Hope', 3, {range: 30, concentration: true, duration: 60, targets: ally(12),
    notes: 'Advantage on Wisdom saves, and healing restores the most it can.', effects: [status({name: 'Beacon of Hope', save: {wis: 'adv'}})]}),
  spell('Conjure Barrage', 3, {range: 0, shape: 'cone', length: 60, effects: [damage(dmg('3d8', 'piercing'), {save: 'dex', onSave: 'half'})]}),

  spell('Freedom of Movement', 4, {range: 5, duration: 3600, targets: ally(),
    effects: [status({name: 'Freedom of Movement', conditionImmune: ['paralyzed', 'restrained', 'grappled']}, {cure: ['Paralyzed', 'Restrained']})]}),
  conjure('Giant Insect', 4, {name: 'Giant Spider', count: {base: 3}, hp: 26, ac: 14, speed: 30, size: 'L', creatureType: 'beast',
    attacks: [{name: 'Bite', bonus: 5, damage: '1d8+3', type: 'piercing'}]}, {range: 30, concentration: true, duration: 600}),
  spell('Guardian of Faith', 4, {range: 30, sight: true, shape: 'circle', radius: 10, duration: 28800, persistent: true, zoneName: 'Guardian of Faith',
    notes: 'The guardian fades once it has dealt 60 damage.',
    effects: onTriggers(damage(dmg('20', 'radiant'), {save: 'dex', onSave: 'half', affects: 'enemies'}), ['enter', 'start'])}),
  conjure('Mordenkainen’s Faithful Hound', 4, {name: 'Faithful Hound', hp: 1, ac: 10, speed: 0,
    attacks: [{name: 'Bite', bonus: 'spell', damage: '4d8', type: 'piercing', reach: 5}]}, {range: 30, duration: 28800}),
  spell('Otiluke’s Resilient Sphere', 4, {range: 30, sight: true, concentration: true, duration: 60, targets: {base: 1},
    notes: 'The sealed creature can neither act on the world nor be touched by it.',
    effects: [status({name: 'Resilient Sphere', banished: true}, {save: 'dex'})]}),

  conjure('Animate Objects', 5, {name: 'Animated Object', count: {base: 5, perSlot: 1}, hp: 40, ac: 13, speed: 30,
    attacks: [{name: 'Slam', bonus: 5, damage: '2d6+1', type: 'bludgeoning'}]}, {range: 120, concentration: true, duration: 60}),
  conjure('Bigby’s Hand', 5, {name: 'Arcane Hand', hp: 60, ac: 20, speed: 60, size: 'L',
    attacks: [{name: 'Clenched Fist', bonus: 'spell', damage: '4d8', upcast: '2d8', type: 'force'}]},
    {range: 120, concentration: true, duration: 60, notes: 'The hand only punches.'}),
  spell('Conjure Volley', 5, {range: 150, shape: 'circle', radius: 40, effects: [damage(dmg('8d8', 'piercing'), {save: 'dex', onSave: 'half'})]}),
  spell('Contagion', 5, {range: 5, attack: 'melee', duration: 3600, notes: 'A hit poisons for the fight.', effects: [condition('Poisoned')]}),
  spell('Mislead', 5, {range: 0, shape: 'self', concentration: true, duration: 3600, effects: [condition('Invisible')]}),
  spell('Wall of Stone', 5, {range: 120, shape: 'wall', length: 100, width: 5, concentration: true, duration: 600, persistent: true,
    blocksVision: true, blocksMovement: true, blocksRanged: true, effects: []}),

  spell('Ray of Enfeeblement', 2, {range: 60, attack: 'ranged', concentration: true, duration: 60,
    notes: 'Strength weapon attacks deal half damage. A Constitution save at the end of each turn ends it.',
    effects: [status({name: 'Enfeebled', repeatSave: 'con', endsSpell: true})]}),
  spell('Levitate', 2, {range: 60, sight: true, concentration: true, duration: 600, targets: {base: 1},
    notes: 'Lifts one creature 20 ft. It cannot walk until the spell ends.', effects: [chosen('levitate')]}),
  spell('Cordon of Arrows', 2, {range: 5, shape: 'circle', radius: 30, duration: 28800, persistent: true, zoneName: 'Cordon of Arrows',
    charges: 4, chargesPerSlot: 2, notes: 'Four arrows, two more for each higher slot. Allies are never chosen.',
    effects: onTriggers(damage(dmg('1d6', 'piercing'), {save: 'dex', affects: 'enemies'}), ['enter', 'end'])}),

  held('Aura of Vitality', 3, 'aura-of-vitality', {range: 0, shape: 'self',
    notes: 'A bonus action each turn heals 2d6 to one creature within 30 ft.', effects: [status({name: 'Aura of Vitality'})]}),

  held('Compulsion', 4, 'compulsion', {range: 30, hearing: true, targets: {base: 12, side: 'enemy'},
    notes: 'A bonus action marches everyone compelled your chosen way, at once. They never walk over an edge.',
    effects: [status({name: 'Compelled', repeatSave: 'wis'}, {save: 'wis'})]}),
  held('Grasping Vine', 4, 'grasping-vine', {timing: 'bonus', range: 30, sight: true, shape: 'point',
    notes: 'The vine lashes the nearest foe at once, then whoever you pick with a bonus action.',
    effects: [summon({name: 'Grasping Vine', hp: 1, ac: 10, speed: 0, attacks: []}), chosen('grasping-vine')]}),

  spell('Antilife Shell', 5, {concentration: true, range: 0, shape: 'aura', radius: 10, duration: 3600, persistent: true, barsLiving: true, zoneName: 'Antilife Shell',
    notes: 'The living cannot step in. Weapons and spells still reach across.', effects: []}),
  held('Dispel Evil and Good', 5, 'dispel-evil-and-good', {range: 0, shape: 'self',
    notes: 'Aberrations, celestials, elementals, fey, fiends and undead attack you at disadvantage.',
    effects: [status({name: 'Dispel Evil and Good'})]}),
  held('Telekinesis', 5, 'telekinesis', {range: 60, sight: true, duration: 600, targets: {base: 1},
    notes: 'Seize a creature with a spellcasting check against its Strength, then spend later actions moving it 30 ft.',
    effects: [chosen('telekinesis')]}),
  held('Eyebite', 6, 'eyebite', {range: 60, sight: true, targets: {base: 1},
    notes: 'Sleep, panic or sickness. A later action turns the gaze on someone new.', effects: [chosen('eyebite')]}),

  spell('Mass Suggestion', 6, {range: 60, sight: true, duration: 86400, targets: {base: 12, side: 'enemy'},
    effects: [condition('Charmed', {save: 'wis', conditionDuration: 86400})]}),
];
