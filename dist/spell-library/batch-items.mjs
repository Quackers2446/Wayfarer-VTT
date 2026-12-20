// Homebrew item powers (source HB). They are granted by the item, never prepared from a spell list:
// see vernalbloom.mjs (Suraya's longbow) for how a character gets them, and SPELL_ENGINE.md → "Item powers".
import {spell, dmg, damage, condition, status, healing} from './builders.mjs';

const hb = {source: 'HB'};

export const batch = [
  // Vernal Bloom · Bounding Step — bonus action, leap up to 20 ft to a space you can see; no opportunity attacks
  // (a teleport block never provokes). `leap` makes the token glide there instead of blinking.
  spell('Bounding Step', 0, {...hb, timing: 'bonus', range: 20, shape: 'point', effects: [
    {kind: 'teleport', trigger: 'cast', area: 'footprint', teleport: {who: 'self', sight: true, leap: true}},
  ]}),
// Vernal Bloom · Arrow of Renewal — a 15 ft meadow for 3 rounds: difficult terrain for enemies only,
// allies inside gain +2 AC while they stand in it. Allies inside regain 3d8 HP and lose the poisoned
// condition on the cast (healing block) and at the start of the caster's turn (vernalbloom-combat.mjs).
// Creatures outside the meadow attack those inside at disadvantage; anyone inside attacks normally
// (one-way concealment). The veil is green and slightly dense, but never blocks vision.
  spell('Arrow of Renewal', 0, {...hb, range: 150, shape: 'circle', radius: 15, persistent: true, duration: 18,
    difficult: true, difficultFor: 'enemies', blocksVision: false, zoneName: 'Arrow of Renewal', tint: '#3f9e4d73',
    notes: 'Allies in the area regain 3d8 hit points and end the poisoned condition on the cast and at the start of the caster’s turn. Creatures outside the area get disadvantage on attacks against those inside, unless they are also in the area (in which case both fight normally).',
    effects: [
      healing(dmg('3d8', 'radiant'), {affects: 'allies', cure: ['Poisoned']}),
      status({name: 'Arrow of Renewal', acBonus: 2, zone: true}, {affects: 'allies'}),
    ]}),
  // Wand of Fear (see wand-of-fear.mjs): save DC 15.
  spell('Cone of Fear', 0, {...hb, range: 0, shape: 'cone', length: 60, duration: 60,
    notes: 'Frightened creatures must flee and cannot take reactions; run that movement at the table.',
    effects: [condition('Frightened', {save: 'wis', repeatSave: 'end'})]}),
  spell('Command Grovel', 0, {...hb, range: 60, sight: true, hearing: true, effects: [
    condition('Prone', {save: 'wis', excludeTypes: ['undead']}),
    status({name: 'Grovel', incapacitated: true, until: 'targetEnd'}, {save: 'wis', excludeTypes: ['undead']}),
  ]}),
  spell('Command Flee', 0, {...hb, range: 60, sight: true, hearing: true, effects: [
    {kind: 'effect', trigger: 'cast', area: 'footprint', save: 'wis', onSave: 'none', push: {mode: 'away', distance: 30}, excludeTypes: ['undead']},
  ]}),
  // The two riders below are resolved by vernalbloom-combat.mjs when a Vernal Bloom arrow hits; they are listed here
  // (disabled, so no one can cast them) so their animations appear in the Spell FX gallery next to the item's other powers.
  spell("Spring’s Momentum", 0, {...hb, enabled: false, range: 600, notes: 'Item rider, not a spell. After moving 10+ ft this turn, the first Vernal Bloom hit deals +1d6 radiant.',
    effects: [damage(dmg('1d6', 'radiant'))]}),
  spell('Verdant Shot', 0, {...hb, enabled: false, range: 600, notes: 'Item rider, not a spell. On a Vernal Bloom hit, spend a charge: STR save or Restrained until the end of its next turn; on a save, speed −10 ft.',
    effects: [condition('Restrained', {save: 'str', onSave: 'none', conditionDuration: 12})]}),
];
