// Combat cantrips (PHB + TCE) not already in migrated.mjs / exemplars.mjs.
import {spell, dmg, damage, status, pushAway} from './builders.mjs';

const cantrip = (die, type) => dmg(die, type, {upcast: die, scaleWithCaster: true});

export const batch = [
  spell('Guidance',0,{range:5,concentration:true,duration:60,
    effects:[status({rollModifiers:{check:'1d4'},ends:{onCheck:true}})]}),
  spell('Resistance',0,{range:5,concentration:true,duration:60,
    effects:[status({rollModifiers:{save:'1d4'},ends:{onSave:true}})]}),
  spell('Acid Splash', 0, {range: 60, targets: {base: 2, side: 'enemy'},
    effects: [damage(cantrip('1d6', 'acid'), {save: 'dex'})]}),
  spell('Acid Splash',0,{source:'XPHB',edition:'2024',range:60,shape:'circle',radius:5,
    effects:[damage(cantrip('1d6','acid'),{save:'dex'})]}),
  spell('Fire Bolt',0,{source:'XPHB',edition:'2024',range:120,attack:'ranged',
    effects:[damage(cantrip('1d10','fire'))]}),
  spell('Poison Spray',0,{source:'XPHB',edition:'2024',range:30,attack:'ranged',
    effects:[damage(cantrip('1d12','poison'))]}),
  spell('Ray of Frost',0,{source:'XPHB',edition:'2024',range:60,attack:'ranged',duration:6,
    effects:[damage(cantrip('1d8','cold')),status({speedBonus:-10,until:'casterStart'})]}),
  spell('Chill Touch', 0, {range: 120, attack: 'ranged', effects: [damage(cantrip('1d8', 'necrotic'))]}),
  spell('Mind Sliver', 0, {source: 'TCE', range: 60, sight: true, effects: [
    damage(cantrip('1d6', 'psychic'), {save: 'int'}),
    status({name: 'Mind Sliver', rollModifiers: {save: '-1d4'}, until: 'targetStart'}, {save: 'int'}),
  ]}),
  spell('Produce Flame', 0, {range: 30, attack: 'ranged', effects: [damage(cantrip('1d8', 'fire'))]}),
  spell('Shocking Grasp', 0, {range: 5, attack: 'melee', effects: [
    damage(cantrip('1d8', 'lightning')),
    status({name: 'Shocking Grasp', noReactions: true, until: 'targetStart'}),
  ]}),
  // 5 ft radius around the caster → 10 ft cube centered on the caster.
  spell('Sword Burst', 0, {source: 'TCE', range: 0, shape: 'cube', side: 10, origin: 'caster',
    effects: [damage(cantrip('1d6', 'force'), {save: 'dex', affects: 'enemies'})]}),
  spell('Thorn Whip', 0, {range: 30, attack: 'melee', effects: [
    damage(cantrip('1d6', 'piercing'), {push: {mode: 'toward', distance: 10}}),
  ]}),
  spell('Lightning Lure', 0, {source: 'TCE', range: 15, effects: [
    damage(cantrip('1d8', 'lightning'), {save: 'str', onSave: 'none', push: {mode: 'toward', distance: 10}}),
  ]}),
];
