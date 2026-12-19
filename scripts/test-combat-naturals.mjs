import assert from 'node:assert/strict';
import {canReact,condition,endInitiative,endTurn,rollStrike,savingThrow,speedOf,weaponAttackProfile} from '../dist/combat.mjs';
import {d20Odds} from '../dist/tactical-preview.mjs';
import {fixed,map,natural,nextRound,sequence,setup} from './spell-test-kit.mjs';

for (const [face,spellDC,dex,saved,damage] of [[20,25,0,true,0],[19,15,0,true,24],[1,10,20,false,8]]) {
  const {battle,caster,targets:[target],cast}=setup('phb|fireball',{
    caster:{spellDC},targets:[{saves:{dex}}],random:fixed(natural(face)),
  });
  cast(null,{square:{x:8,y:10}});
  const [save]=battle.actionEvents.at(-1).saves;
  assert.equal(save.kept,face);
  assert.equal(save.total,face+dex,'the save still shows the real total');
  assert.equal(save.saved,saved);
  assert.equal(target.maxHp-target.hp,damage,'Fireball applies the damage for the final kept save');
  assert.equal(speedOf(target),saved ? 30 : 25);
  assert.equal(condition(caster,'Arcane Backlash'),undefined,'the defender rolled, not the caster');
}

{
  const {battle,targets:[critical,ordinary],cast}=setup('phb|ice storm',{
    targets:[{tempHp:5,concentration:{name:'Bless',expires:60}},{}],
    random:sequence([...Array(6).fill(.45),natural(20),natural(16)]),
  });
  cast(null,{square:{x:8,y:10}});
  assert.equal(critical.hp,critical.maxHp,'a natural 20 negates both damage types');
  assert.equal(critical.tempHp,5);
  assert.equal(critical.concentration.name,'Bless');
  assert.equal(ordinary.hp,ordinary.maxHp-10,'an ordinary successful save takes half of the same shared roll');
  assert.ok(battle.log.some(line=>line.includes('natural 20 negates damage')));
}

{
  const kit=setup('phb|fire bolt');
  const {battle,caster}=kit;
  const save=savingThrow(caster,'dex',{battle,dc:30,advantage:true,random:sequence([natural(1),natural(20)])});
  assert.equal(save.saved,true);
  assert.equal(condition(caster,'Off Balance'),undefined,'the discarded 1 has no effect');
  savingThrow(caster,'dex',{battle,dc:1,disadvantage:true,random:sequence([natural(20),natural(1)])});
  assert.equal(speedOf(caster),25);
  nextRound(kit);
  assert.equal(speedOf(caster),25,'Off Balance affects the next turn even if movement was already spent');
  endTurn(battle,kit.random);
  assert.equal(speedOf(caster),30);
}

const melee={name:'Longsword',bonus:7,damage:'1d8',type:'slashing',reach:5};
const ranged={name:'Longbow',bonus:7,damage:'1d8',type:'piercing',normalRange:80,longRange:320};

{
  const {battle,caster,targets:[target]}=setup('phb|fire bolt',{targets:[{x:3}]});
  assert.equal(rollStrike(battle,caster,target,melee,{map},fixed(natural(1))).hit,false);
  assert.ok(condition(caster,'Overextended'));
  assert.equal(weaponAttackProfile(battle,target,caster,melee,{map}).mode.advantage,true);
  endTurn(battle,()=>.5);
  rollStrike(battle,target,caster,melee,{map},fixed(natural(10)));
  assert.equal(condition(caster,'Overextended'),undefined,'the attack against the fumbler consumes the opening');
}

{
  const {battle,caster,targets:[target]}=setup('phb|fire bolt',{caster:{swings:2},targets:[{ac:15}]});
  rollStrike(battle,caster,target,ranged,{map},fixed(natural(1)));
  assert.ok(condition(caster,'Lost Aim'));
  const second=rollStrike(battle,caster,target,ranged,{map},sequence([natural(20),natural(1)]));
  assert.equal(second.roll.kept,1);
  assert.equal(second.hit,false);
  assert.equal(condition(caster,'Lost Aim'),undefined,'another miss in the same round cannot reapply Lost Aim');
}

{
  const kit=setup('phb|fire bolt');
  const {battle,caster,targets:[target]}=kit;
  rollStrike(battle,caster,target,ranged,{map},fixed(natural(1)));
  nextRound(kit);
  assert.equal(weaponAttackProfile(battle,caster,target,ranged,{map}).mode.disadvantage,true,
    'Lost Aim carries over when the fumble used the last attack of the turn');
  endTurn(battle,kit.random);
  assert.equal(condition(caster,'Lost Aim'),undefined);
}

{
  const kit=setup('phb|scorching ray',{random:fixed(natural(1))});
  const {battle,caster,targets:[target]}=kit;
  kit.cast(target,{targets:[target,target]});
  assert.equal(canReact(caster),false);
  assert.equal(caster.slots[2].current,3);
  assert.equal(battle.log.filter(line=>line.includes('rolls a natural 1 · Arcane Backlash')).length,1);
  nextRound(kit);
  assert.equal(canReact(caster),true,'reactions return at the start of the next turn');
  kit.cast(target,{targets:[target,target]});
  endInitiative(battle);
  assert.equal(canReact(caster),true,'temporary combat fumbles clear when initiative ends');
}

assert.equal(d20Odds({bonus:0,threshold:25,save:true}).success,.05);
assert.ok(Math.abs(d20Odds({bonus:30,threshold:5,save:true}).success-.95)<1e-10);
assert.ok(Math.abs(d20Odds({bonus:0,threshold:25,save:true,advantage:true}).success-.0975)<1e-10);
assert.equal(d20Odds({bonus:0,threshold:25}).success,0,'ability checks still use the total');

console.log('Natural save outcomes, Fireball damage, preview odds, and the four combat fumble effects verified.');
