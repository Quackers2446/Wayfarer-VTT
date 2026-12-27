import assert from 'node:assert/strict';
import {test} from 'node:test';
import {setup,addRule,face,natural,sequence,fixed,hasStatus,passUntil,nextRound} from './spell-test-kit.mjs';
import {applyDamage,advanceTime,d20,endTurn,fallingDamage,moveToken,rollStrike,savingThrow,turnView,canSee,lineClear,turnAction} from '../dist/combat.mjs';
import {createInspirationReplay} from '../dist/inspiration-roll.mjs';
import {bindAdventureBoard} from '../dist/adventure-triggers.mjs';
import {sustainCustomSpell} from '../dist/custom-spells.mjs';
import {armReaction,reactToFalling} from '../dist/reactions.mjs';
import {pocketFamiliar,recallFamiliar} from '../dist/summons.mjs';

const sword={name:'Longsword',bonus:9,damage:'1d8+3',type:'slashing',reach:5};
const bow={name:'Longbow',bonus:9,damage:'1d8+3',type:'piercing',normalRange:150,longRange:600};
const close={x:3,y:10};

test('saving throws halve a shared damage roll only when the spell allows it',()=>{
  const strong={saves:{dex:20}};
  const fireball=setup('phb|fireball',{targets:[{},strong,{...strong,resist:['fire'],
    conditions:[{name:'Fire Ward',mods:{resist:['fire']}}]}],random:sequence([face(4,6)],face(3,6))});
  fireball.cast(null,{square:{x:8,y:10}});
  assert.deepEqual(fireball.targets.map(target=>target.hp),[175,188,194]);
  const event=fireball.battle.actionEvents.find(entry=>entry.action==='Fireball');
  assert.deepEqual(event.rolls.filter(roll=>roll.label==='Fireball · fire').map(roll=>roll.total),[25]);

  const sacred=setup('phb|sacred flame',{targets:[strong]});
  sacred.cast(sacred.targets[0]);
  assert.equal(sacred.targets[0].hp,200);
  const mind=setup('xge|mind spike',{targets:[{saves:{wis:20}}]});
  mind.cast(mind.targets[0]);
  assert.equal(mind.targets[0].hp,194,'A successful save halves 3d8 psychic damage');

  const whispers=setup('phb|dissonant whispers',{targets:[{conditions:[{name:'Deafened'}]}]});
  const deaf=whispers.targets[0];
  whispers.cast(deaf);
  assert.equal(deaf.hp,196,'A deafened target takes half damage from its automatic save');
  assert.ok(!deaf.reactionUsed);
  const [save]=whispers.battle.actionEvents.find(entry=>entry.action==='Dissonant Whispers').saves;
  assert.equal(save.saved,true);
  assert.equal(save.total,undefined,'An automatic success does not roll a d20');
});

test('mixed spell damage is one hit with one concentration check',()=>{
  const ice=setup('phb|ice storm',{targets:[{concentration:{name:'Bless',expires:60},saves:{con:20}},
    {saves:{dex:20}},{saves:{dex:20},resist:['cold']},{hp:0,resolveDeath:true}],
    random:sequence([face(4,8),face(5,8),face(3,6),face(3,6),face(3,6),face(4,6)])});
  ice.cast(null,{square:{x:8,y:10}});
  assert.deepEqual(ice.targets.map(target=>target.hp),[178,189,193,0]);
  assert.equal(ice.targets[3].failures,1,'One hit causes one failed death save');
  const checks=ice.battle.actionEvents.filter(event=>event.actor===ice.targets[0].id&&event.action==='Concentration');
  assert.deepEqual(checks.map(check=>check.dc),[11]);
  assert.ok(ice.targets[0].concentration);
});

test('Phantasmal Killer damages only on failed end-of-turn saves and ends on success',()=>{
  const initial=setup('phb|phantasmal killer',{targets:[{saves:{wis:20}}]});
  initial.cast(initial.targets[0]);
  assert.equal(initial.targets[0].hp,200);
  assert.ok(!hasStatus(initial.targets[0],'Frightened')&&!initial.caster.concentration);

  const ongoing=setup('phb|phantasmal killer');
  const target=ongoing.targets[0];
  ongoing.cast(target,{},5);
  assert.equal(target.hp,200);
  assert.ok(hasStatus(target,'Frightened')&&ongoing.caster.concentration);
  passUntil(ongoing,target.id);
  endTurn(ongoing.battle,fixed(natural(1)));
  assert.equal(target.hp,195,'A 5th-level slot deals 5d10 on the failed repeat save');
  passUntil(ongoing,target.id);
  endTurn(ongoing.battle,fixed(natural(20)));
  assert.equal(target.hp,195);
  assert.ok(!hasStatus(target,'Frightened')&&!ongoing.caster.concentration);
});

test('Ice Knife bursts around the point of impact even on a miss',()=>{
  const s=setup('xge|ice knife',{targets:[{},{}],random:sequence([natural(1)],.1)});
  s.cast(s.targets[0],{cover:5});
  assert.deepEqual(s.targets.map(target=>target.hp),[198,198]);
});

test('Sacred Flame ignores partial cover and clustered spells validate before spending',()=>{
  const s=setup('phb|sacred flame',{random:fixed(natural(13))});
  s.cast(s.targets[0],{cover:5});
  assert.ok(s.targets[0].hp<200);
  const hold=setup('phb|hold person',{targets:[{x:3},{x:11}]});
  assert.throws(()=>hold.cast(hold.targets[0],{targets:[hold.targets[1]]},3),/within 30 ft/);
  assert.equal(hold.caster.slots[3].current,4);
  hold.targets[1].x=8;
  hold.cast(hold.targets[0],{targets:[hold.targets[1]]},3);
  assert.ok(hold.targets.every(target=>hasStatus(target,'Paralyzed')));
});

test('blade cantrips trigger on voluntary movement or the chosen adjacent creature',()=>{
  const boom=setup('tce|booming blade',{targets:[close],random:fixed(.5)});
  boom.cast(boom.targets[0],{weapon:sword});
  const hp=boom.targets[0].hp;
  passUntil(boom,boom.targets[0].id);
  createInspirationReplay(boom.targets[0].id,battle=>moveToken(battle,battle.actors.find(actor=>actor.id===boom.targets[0].id),4,10,boom.map),boom.random).commit(boom.battle);
  assert.equal(hp-boom.targets[0].hp,10);
  assert.ok(!hasStatus(boom.targets[0],'Booming Blade'));
  const green=setup('tce|green flame blade',{targets:[close,{x:4,y:10}],random:fixed(.5)});
  green.cast(green.targets[0],{weapon:sword,secondaryTarget:green.targets[1].id});
  assert.equal(green.targets[1].hp,192);
});

test('Chaos Bolt uses its rolled damage type and cannot hit the same target twice',()=>{
  const s=setup('xge|chaos bolt',{targets:[{immune:['fire']},{}],random:sequence([
    natural(12),face(3,8),face(3,8),face(2,6),
    natural(15),face(2,8),face(2,8),face(2,6),
  ])});
  s.cast(s.targets[0]);
  assert.deepEqual(s.targets.map(target=>target.hp),[200,194]);
  assert.equal(s.battle.log.filter(line=>line.includes('leaps to')).length,1);
});

test('Feather Fall protects a nearby ally before fall damage and spends the armed reaction',()=>{
  const s=setup('phb|feather fall',{allies:[close],targets:[{}]});
  bindAdventureBoard(s.battle,s.map);
  s.caster.spells=[s.spell];
  armReaction(s.caster,s.spell.reference);
  const result=fallingDamage(s.battle,s.allies[0],40,{inMotion:true},s.random);
  assert.equal(result.damage,0);
  assert.equal(s.caster.slots[1].current,3);
  assert.equal(s.caster.reactionUsed,true);
  assert.ok(!hasStatus(s.allies[0],'Feather Fall'));
});

test('restoration selects a condition and Revivify validates time, space and material',()=>{
  const s=setup('phb|lesser restoration',{allies:[{...close,conditions:[{name:'Poisoned'},{name:'Blinded'}]}]});
  s.cast(s.allies[0],{cureCondition:'Blinded'});
  assert.ok(hasStatus(s.allies[0],'Poisoned') && !hasStatus(s.allies[0],'Blinded'));
  const revive=setup('phb|revivify',{caster:{items:[{name:'Diamond',quantity:3,valueCp:10000}]},
    allies:[{...close,dead:true,hp:0,defeatedElapsed:0}]});
  advanceTime(revive.battle,61);
  assert.throws(()=>revive.cast(revive.allies[0]),/recently/);
  revive.allies[0].defeatedElapsed=55;
  revive.cast(revive.allies[0]);
  assert.equal(revive.allies[0].hp,1);
  assert.equal(revive.allies[0].dead,false);
  assert.equal(revive.caster.items.length,0);
  assert.equal(revive.caster.slots[3].current,3);
});

test('Guidance and Resistance apply to one qualifying roll each',()=>{
  const s=setup('phb|guidance',{allies:[close]});
  const ally=s.allies[0];
  s.cast(ally);
  assert.equal(savingThrow(ally,'str',{random:fixed(.45)}).total,10);
  assert.equal(d20(0,{actor:ally,check:true,random:fixed(.45)}).total,12);
  assert.equal(d20(0,{actor:ally,check:true,random:fixed(.45)}).total,10);
  addRule(s,'phb|resistance').cast(ally);
  assert.equal(savingThrow(ally,'str',{random:fixed(.45)}).total,12);
  assert.equal(savingThrow(ally,'str',{random:fixed(.45)}).total,10);
});

test('the five strike riders consume once, only on an eligible hit',()=>{
  const sear=setup('phb|searing smite',{targets:[close],random:fixed(.45)});
  sear.cast(null,{},2);
  rollStrike(sear.battle,sear.caster,sear.targets[0],sword,{map:sear.map},fixed(natural(1)));
  assert.ok(hasStatus(sear.caster,'Searing Smite'));
  nextRound(sear);
  rollStrike(sear.battle,sear.caster,sear.targets[0],sword,{map:sear.map},sear.random);
  assert.ok(hasStatus(sear.targets[0],'Searing Smite'));
  const hp=sear.targets[0].hp;
  passUntil(sear,sear.targets[0].id);
  assert.equal(sear.targets[0].hp,hp-3);
  const thunder=setup('phb|thunderous smite',{targets:[close]});
  thunder.cast(null);
  rollStrike(thunder.battle,thunder.caster,thunder.targets[0],sword,{map:thunder.map},thunder.random);
  assert.equal(thunder.targets[0].x,5);
  assert.equal(thunder.targets[0].prone,true);
  for(const [key,name] of [['wrathful smite','Frightened'],['ensnaring strike','Restrained']]){
    const s=setup('phb|'+key,{targets:[close]});
    s.cast(null);
    rollStrike(s.battle,s.caster,s.targets[0],sword,{map:s.map},s.random);
    assert.ok(hasStatus(s.targets[0],name));
    assert.ok(s.caster.concentration);
  }
  const hail=setup('phb|hail of thorns',{targets:[{},{},{x:8,y:11,saves:{dex:20},classRules:{edition:'2014',traits:['Evasion']}}]});
  hail.cast(null);
  rollStrike(hail.battle,hail.caster,hail.targets[0],bow,{map:hail.map},hail.random);
  assert.equal(hail.targets[1].hp,195);
  assert.equal(hail.targets[2].hp,200,'Evasion negates the thorn burst on a successful save');
  assert.ok(!hail.caster.concentration);
});

test('Heat Metal persists on worn armor and Call Lightning selects a new point without spending slots',()=>{
  const heat=setup('phb|heat metal',{targets:[{wornArmor:'chain mail'}]});
  heat.cast(heat.targets[0]);
  assert.equal(heat.targets[0].hp,192);
  assert.throws(()=>sustainCustomSpell(heat.battle,heat.caster,null,heat.map,heat.random),/next turn/);
  nextRound(heat);
  sustainCustomSpell(heat.battle,heat.caster,null,heat.map,heat.random);
  assert.equal(heat.targets[0].hp,184);
  assert.equal(heat.caster.slots[2].current,3);
  assert.equal(turnView(heat.battle,heat.caster).bonusUsed,true);

  const lightning=setup('phb|call lightning',{targets:[{}, {x:11,y:10}]});
  lightning.battle.ceilingFt=10;lightning.battle.ceilingChosen=true;
  assert.throws(()=>lightning.cast(null,{square:lightning.targets[0]}),/ceiling/);
  delete lightning.battle.ceilingFt;
  lightning.cast(null,{square:lightning.targets[0]});
  assert.equal(lightning.targets[0].hp,185);
  nextRound(lightning);
  sustainCustomSpell(lightning.battle,lightning.caster,lightning.targets[1],lightning.map,lightning.random);
  assert.equal(lightning.targets[1].hp,185);
  assert.equal(lightning.caster.slots[3].current,3);
});

test('Find Familiar preserves its selected form and Summon Beast scales with the slot',()=>{
  const familiar=setup('phb|find familiar',{combat:false,caster:{items:[{name:'Familiar components',quantity:1}]}});
  familiar.cast(null,{square:close,summonForm:'owl',summonType:'celestial'});
  const owl=familiar.battle.actors.find(actor=>actor.familiar);
  assert.equal(familiar.battle.elapsed,3600);
  assert.equal(owl.flySpeed,60);
  assert.equal(owl.creatureType,'celestial');
  assert.deepEqual(owl.attacks,[]);
  pocketFamiliar(familiar.battle,familiar.caster);
  recallFamiliar(familiar.battle,familiar.caster,close,familiar.map);
  assert.equal(owl.x,3);

  const s=setup('tce|summon beast');
  s.cast(null,{square:{x:5,y:10},summonForm:'air'},4);
  const spirit=s.battle.actors.find(actor=>actor.summoner==='caster');
  assert.deepEqual([spirit.hp,spirit.ac,spirit.swings,spirit.flySpeed],[30,15,2,60]);
  applyDamage(s.battle,s.caster,100,'force',false,s.random);
  assert.ok(spirit.dismissed);
});

test('one Feather Fall reaction can catch multiple party members in the same fall',()=>{
  const s=setup('phb|feather fall',{allies:[close,{x:4,y:10}]});
  s.caster.spells=[s.spell];
  armReaction(s.caster,s.spell.reference);
  assert.throws(()=>s.cast(s.allies[0]),/Arm this spell/);
  reactToFalling(s.battle,s.allies,s.map,s.random);
  assert.ok(s.allies.every(ally=>hasStatus(ally,'Feather Fall')));
  assert.equal(s.caster.slots[1].current,3);
});

test('Phantasmal Force repeats while in reach and Investigation can end it',()=>{
  const s=setup('phb|phantasmal force',{targets:[{skillBonuses:{investigation:20}}]});
  const [target]=s.targets;
  s.cast(target);
  assert.equal(target.hp,197);
  nextRound(s);
  assert.equal(target.hp,194);
  passUntil(s,target.id);
  turnAction(s.battle,target,'escape',s.random);
  assert.ok(!s.caster.concentration);

  const harmless=setup('phb|phantasmal force');
  harmless.cast(harmless.targets[0],{illusion:'harmless'});
  nextRound(harmless);
  assert.equal(harmless.targets[0].hp,200);
  assert.ok(hasStatus(harmless.targets[0],'Phantasmal Force'));
});

test('Heat Metal can disarm a creature that fails its save against a heated weapon',()=>{
  const s=setup('phb|heat metal',{targets:[{attacks:[sword]}]});
  s.cast(s.targets[0],{equipment:'weapon:Longsword'});
  assert.deepEqual(s.targets[0].attacks,[]);
  assert.ok(s.battle.markers.some(marker=>marker.items?.some(item=>item.name==='Longsword')));
  nextRound(s);
  assert.throws(()=>sustainCustomSpell(s.battle,s.caster,null,s.map,s.random),/holding or wearing/);
  assert.equal(turnView(s.battle,s.caster).bonusUsed,false);
});

test('Color Spray draws from a shared HP budget and blinds through the caster’s next turn',()=>{
  const s=setup('phb|color spray',{targets:[{x:3,y:10,hp:8},{x:4,y:10,hp:21},{x:5,y:10,hp:30}]});
  s.cast(null,{square:{x:8,y:10}});
  const [first,second,third]=s.targets;
  assert.ok(hasStatus(first,'Blinded') && hasStatus(second,'Blinded') && !hasStatus(third,'Blinded'));
  assert.equal(canSee(s.battle,first,s.caster,s.map),false);
  nextRound(s);
  assert.ok(hasStatus(first,'Blinded'));
  passUntil(s,first.id);
  assert.ok(!hasStatus(first,'Blinded'));
});

test('5th and 6th level additions respect geometry, base spell rank, and revival limits',()=>{
  const chain=setup('phb|chain lightning',{targets:[{x:8,y:11},{x:14},{x:20}]});
  assert.throws(()=>chain.cast(chain.targets[0],{targets:[chain.targets[2]]}),/clear path/);
  chain.cast(chain.targets[1],{targets:[chain.targets[0],chain.targets[2]]});
  assert.ok(chain.targets.every(target=>target.hp===160));

  const wall=setup('phb|wall of force');
  wall.cast(null,{square:{x:5,y:8},end:{x:5,y:12}});
  assert.equal(lineClear(wall.battle,wall.caster,wall.targets[0],wall.map),false);
  assert.equal(canSee(wall.battle,wall.caster,wall.targets[0],wall.map),true);

  const globe=setup('phb|globe of invulnerability',{caster:{slots:{6:{current:1,maximum:1}}},allies:[close],
    targets:[{x:7,y:10,spellAttack:20,spellDC:15,slots:{6:{current:2,maximum:2}}}]});
  globe.cast(null);
  passUntil(globe,globe.targets[0].id);
  addRule(globe,'phb|fire bolt').cast(globe.allies[0],{},0,globe.targets[0]);
  assert.equal(globe.allies[0].hp,100);
  addRule(globe,'phb|disintegrate').cast(globe.allies[0],{},6,globe.targets[0]);
  assert.equal(globe.allies[0].hp,30);

  const dust=setup('phb|disintegrate',{targets:[{hp:12,resolveDeath:true}]});
  dust.cast(dust.targets[0]);
  assert.ok(dust.targets[0].dead && dust.targets[0].missingVitalParts);
});
