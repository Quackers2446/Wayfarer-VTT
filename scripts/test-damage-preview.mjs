// The aim panel's damage range must agree with what the dice can actually do.
import assert from 'node:assert/strict';
import {makeActor,newBattle,startInitiative,rollStrike,castSpell,turnView} from '../dist/combat.mjs';
import {formulaRange,weaponDamagePreview,spellDamage,damagePills} from '../dist/damage-preview.mjs';
import {aimTactics} from '../dist/tactical-preview.mjs';
import {setup,map} from './spell-test-kit.mjs';

assert.deepEqual(formulaRange('2d6+3'),{min:5,max:15});
assert.deepEqual(formulaRange('1d8+1d4-1'),{min:1,max:11});
assert.equal(formulaRange('lots'),null);

const fighter=extra=>makeActor({id:'hero',name:'Hero',side:'party',x:5,y:5,hp:40,maxHp:40,initiative:20,
  attacks:[{name:'Longsword',bonus:8,damage:'1d8+3',type:'slashing',reach:5}],classRules:{edition:'2014',traits:['Dueling'],levels:{Fighter:5}},...extra});
const foe=extra=>makeActor({id:'foe',name:'Ogre',side:'hostile',x:6,y:5,hp:60,maxHp:60,ac:10,initiative:1,...extra});
function fight(hero,target) {
  const battle=newBattle();battle.actors=[hero,target];startInitiative(battle,()=>.5);return battle;
}
// Lowest and highest real rolls (a plain hit, not a critical) land exactly on the previewed range.
for (const [extra,low,high] of [[{},0,.999],[{resist:['slashing']},0,.999],[{vulnerable:['slashing']},0,.999]]) {
  const rolls=[];
  for (const damageRoll of [low,high]) {
    const hero=fighter(),target=foe(extra),battle=fight(hero,target);
    const preview=weaponDamagePreview(battle,hero,target,hero.attacks[0],{map});
    let first=true;
    rollStrike(battle,hero,target,hero.attacks[0],{map},()=>{if(first){first=false;return .6;}return damageRoll;});
    rolls.push([60-target.hp,preview]);
  }
  assert.equal(rolls[0][0],rolls[0][1].min,'lowest '+JSON.stringify(extra));
  assert.equal(rolls[1][0],rolls[1][1].max,'highest '+JSON.stringify(extra));
}
{
  const hero=fighter(),target=foe({immune:['slashing']}),battle=fight(hero,target);
  const range=weaponDamagePreview(battle,hero,target,hero.attacks[0],{map});
  assert.equal(range.max,0);
  assert.ok(damagePills(range,target).includes('Target is immune'));
}
{
  const hero=fighter(),target=foe({hp:3}),battle=fight(hero,target);
  const odds=aimTactics(battle,map,hero,target,{weapon:hero.attacks[0],visible:new Set(['foe'])});
  assert.deepEqual([odds.damage.min,odds.damage.max],[6,13]);
  assert.equal(odds.pills[0],'6–13 slashing');
  assert.ok(odds.pills.includes('Drops them on a hit'));
  target.hp=10;
  assert.ok(damagePills(odds.damage,target).includes('Could drop them'));
}
// Spells: upcasting, half on a save, one beam at a time, and Hex on an attack roll.
{
  const kit=setup('phb|fireball');
  const range=spellDamage(kit.caster,kit.targets[0],kit.rule,5);
  assert.deepEqual([range.min,range.max,range.halfOnSave],[10,60,true]);
}
{
  const kit=setup('phb|eldritch blast',{caster:{spellAbility:4,classRules:{edition:'2014',traits:['Agonizing Blast'],levels:{Warlock:5}},level:5}});
  const range=spellDamage(kit.caster,kit.targets[0],kit.rule,0);
  assert.deepEqual([range.min,range.max,range.each],[5,14,true]);
}
{
  const kit=setup('phb|magic missile');
  const odds=aimTactics(kit.battle,map,kit.caster,kit.targets[0],{spell:kit.spell,effect:{custom:true,definition:kit.rule},rank:1,visible:new Set(['target'])});
  assert.equal(odds.pills[0],'2–5 force each');
}

console.log('test-damage-preview: ok');
