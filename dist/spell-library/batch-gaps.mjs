// Spells unlocked by new engine primitives (sleep pool, flee, temp HP retaliation, vision zones,
// tethers, counterspell, mirror images, weapon cantrips, Aid max-HP, Dragon's Breath, Misty Step).
import {spell, dmg, damage, condition, status, tempHp, sleep, summon, teleportSelf} from './builders.mjs';

// A choice made while casting is settled by code in greater-spells.mjs, named by `special`.
const chosen = special => ({kind: 'special', trigger: 'cast', area: 'footprint', special});

export const batch = [
  spell('Booming Blade', 0, {source: 'TCE', range: 5, weaponAttack: true, effects: [
    damage(dmg('0', 'thunder', {upcast: '1d8', scaleWithCaster: true})),
    status({moveDamage:dmg('1d8','thunder',{upcast:'1d8',scaleWithCaster:true}), until:'casterStart', duration:6}),
  ]}),
  spell('Green-Flame Blade', 0, {source: 'TCE', range: 5, weaponAttack: true, effects: [
    damage(dmg('0', 'fire', {upcast: '1d8', scaleWithCaster: true})),
    damage(dmg('0','fire',{upcast:'1d8',scaleWithCaster:true,addAbility:true}),{splash:{radius:5,single:true}}),
  ]}),

  spell('Sleep', 1, {range: 90, shape: 'circle', radius: 20, duration: 60,
    effects: [sleep('5d8', {sleepPoolUpcast: '2d8', conditionDuration: 60, excludeTypes: ['undead']})]}),
  spell('False Life', 1, {range: 0, shape: 'self', duration: 3600,
    effects: [tempHp('1d4+4', {tempHpUpcast: '5'})]}),
  spell('Armor of Agathys', 1, {range: 0, shape: 'self', duration: 3600,
    effects: [tempHp('5', {tempHpUpcast: '5', retaliation: true})]}),
  spell('Witch Bolt', 1, {range: 30, attack: 'ranged', concentration: true, duration: 60, effects: [
    damage(dmg('1d12', 'lightning', {upcast: '1d12'}), {tether: {range: 30, formula: '1d12', type: 'lightning'}}),
  ]}),
  ...[['PHB','2014'],['XPHB','2024']].map(([source,edition]) =>
    spell('Fog Cloud', 1, {source, edition, range: 120, shape: 'circle', radius: 20, scale: {radius: 20}, concentration: true, duration: 3600,
      persistent: true, blocksVision: true, zoneName: 'Fog', effects: []})),
  spell('Sanctuary', 1, {timing: 'bonus', range: 30, duration: 60, targets: {base: 1, side: 'ally'},
    effects: [status({name: 'Sanctuary', attackedBy: 'dis'})]}),

  spell('Misty Step', 2, {timing: 'bonus', range: 30, shape: 'point', effects: [teleportSelf()]}),
  spell('Aid', 2, {range: 30, duration: 28800, targets: {base: 3, side: 'ally'},
    effects: [status({name: 'Aid', maxHpBonus: 5, maxHpBonusPerSlot: 5})]}),
  spell('Darkness', 2, {range: 60, shape: 'circle', radius: 15, concentration: true, duration: 600,
    persistent: true, blocksVision: true, zoneName: 'Darkness', effects: []}),
  spell('Mirror Image', 2, {range: 0, shape: 'self', duration: 60,
    effects: [status({name: 'Mirror Image', images: 3})]}),
  spell("Dragon's Breath", 2, {source: 'XGE', timing: 'bonus', range: 5, concentration: true, duration: 60,
    targets: {base: 1, side: 'ally', self: true},
    effects: [status({name: "Dragon's Breath", exhale: {faces: 6, save: 'dex', length: 15}})]}),

  spell('Counterspell', 3, {timing: 'reaction', reactionTrigger: 'spellCast', range: 60, shape: 'self',
    effects: [status({name: 'Counterspell'})]}),

  // Utility spells from the party's sheets.
  spell('Mage Hand', 0, {range: 0, shape: 'self', duration: 60, effects: [status({name: 'Mage Hand'})],
    notes: 'Doors, levers, chests and loose loot can be worked from 30 feet.'}),
  spell('Minor Illusion', 0, {range: 30, sight: true, shape: 'cube', side: 5, duration: 60,
    persistent: true, blocksVision: true, zoneName: 'Illusion', effects: [], notes: 'An image to hide behind.'}),
  spell('Mold Earth', 0, {source: 'XGE', range: 30, sight: true, shape: 'cube', side: 5, duration: 3600,
    persistent: true, difficult: true, zoneName: 'Churned earth', effects: []}),
  spell('Animal Friendship', 1, {range: 30, sight: true, duration: 86400, targets: {base: 1, perSlot: 1, side: 'other', types: ['beast']},
    effects: [condition('Charmed', {save: 'wis', conditionDuration: 86400, endsOnDamage: true})]}),
  spell('Comprehend Languages', 1, {range: 0, shape: 'self', duration: 3600, effects: [status({name: 'Comprehend Languages'})],
    notes: 'Foes with a tongue of their own can be understood, and can surrender or plead.'}),
  spell('Disguise Self', 1, {range: 0, shape: 'self', duration: 3600, effects: [chosen('disguise')]}),
  spell('Tenser’s Floating Disk', 1, {range: 30, sight: true, shape: 'point', duration: 3600,
    effects: [summon({name: 'Floating Disk', hp: 1, ac: 10, speed: 30, attacks: []})]}),
  spell('Unseen Servant', 1, {range: 60, sight: true, shape: 'point', duration: 3600,
    effects: [summon({name: 'Unseen Servant', hp: 1, ac: 10, speed: 15, attacks: []})]}),
  spell('Enlarge/Reduce', 2, {range: 30, sight: true, concentration: true, duration: 60, targets: {base: 1}, effects: [chosen('resize')]}),
  spell('Major Image', 3, {range: 120, sight: true, shape: 'cube', side: 20, concentration: true, duration: 600,
    persistent: true, blocksVision: true, zoneName: 'Illusion', effects: []}),
  // Pebbly's own: cast at will, on themself only.
  spell('Illusory Armor', 0, {source: 'HB', range: 0, shape: 'self', duration: 3600, effects: [status({name: 'Illusory Armor'})],
    notes: 'An attacker saves against it with Intelligence; fooled, it attacks at -2 until it lands a hit.'}),
];
