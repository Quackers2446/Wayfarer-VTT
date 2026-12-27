import {answerPlayerInspiration,executePlayerRoll,playerRollRecipe,startPlayerInspiration} from "../dist/player-inspiration.mjs";
import assert from "node:assert/strict";
import {advanceEnemyInspiration} from "../dist/enemy-inspiration.mjs";
import {createInspirationReplay} from "../dist/inspiration-roll.mjs";
import {readFile} from "node:fs/promises";
import {loadRules} from "../dist/rules-library.mjs";
import {loadCharacterRules,enrichCharacter} from "../dist/character-rules.mjs";
import {commitRoomState,roomBattle} from "../dist/room-state.mjs";
import {partyActor} from "../dist/encounters.mjs";
import {abilityFields,abilityReason,readAbilityOptions} from "../dist/class-abilities.mjs";
import {classActions,classSkillCheck,migrateDruidResources,restParty,spendHitDie,rollClassSkillCheck,syncClassResources,useClassAction} from "../dist/class-actions.mjs";
import {addCondition,advanceTime,applyDamage,attacksLeft,armorClass,attackMode,castSpell,deathSave,endWildShape,checkCast,condition,endTurn,jumpReachFt,makeActor,moveToken,newBattle,rollStrike,savingThrow,sneakAttackStatus,startInitiative} from "../dist/combat.mjs";
import {runEnemyTurns} from "../dist/enemy-turn.mjs";
import {prerequisiteProblems} from "../dist/class-choice-rules.mjs";
import {weaponManeuvers} from "../dist/class-core.mjs";
import {buildActionBar} from "../dist/action-bar.mjs";

globalThis.fetch=async path=>new Response(await readFile(new URL('../dist/'+path,import.meta.url)));
await Promise.all([loadRules(),loadCharacterRules()]);

const scores={STR:16,DEX:14,CON:14,INT:14,WIS:14,CHA:16};
function sheet(characterClass,level,extra={}) {
  return {id:crypto.randomUUID(),name:characterClass,characterClass,level,species:"Tiefling",background:"Acolyte",hp:60,maxHp:60,ac:15,speed:'30',
    abilities:Object.entries(scores).map(([abbr,score])=>({abbr,score,modifier:Math.floor((score-10)/2),save:null})),
    skills:[],spells:[],items:[],attacks:[],spellSlots:{},...extra};
}
const axe={name:'Greataxe',bonus:5,damage:'1d12+3',type:'slashing',reach:5};
const dull={name:'Club',bonus:5,damage:'1d6+3',type:'bludgeoning',reach:5};
function hero(characterClass,level,extra={},weapon=axe) {
  const actor=partyActor(sheet(characterClass,level,extra));
  Object.assign(actor,{x:2,y:2,initiative:100,attacks:[weapon]});
  return actor;
}
const foe=(extra={})=>makeActor({name:'Foe',x:3,y:2,hp:1000,maxHp:1000,ac:5,initiative:-5,...extra});
function fight(...actors) {
  const battle=newBattle();battle.actors=actors;startInitiative(battle,()=>.5);return battle;
}
const sequence=(...values)=>{let index=0;return ()=>values[Math.min(index++,values.length-1)];};
const names=(actor,battle)=>classActions(actor,battle).map(action=>action.id);

// ---- Sheet data: Rage counts, unlimited use, Lay on Hands, Channel Divinity, Arcane Recovery, derived AC and speed.
assert.equal(enrichCharacter(sheet('Barbarian',1)).resources.rage.maximum,2);
assert.equal(enrichCharacter(sheet('Barbarian',9)).resources.rage.maximum,4);
const unlimited=enrichCharacter(sheet('Barbarian',20));
assert.equal(unlimited.resources.rage.unlimited,true);
assert.equal(enrichCharacter(sheet('Paladin',5)).resources.layOnHands.maximum,25);
assert.equal(enrichCharacter(sheet('Paladin',2)).resources.channelDivinity,undefined);
assert.equal(enrichCharacter(sheet('Paladin',3)).resources.channelDivinity.maximum,1);
assert.deepEqual([2,6,18].map(level=>enrichCharacter(sheet('Cleric',level)).resources.channelDivinity.maximum),[1,2,3]);
assert.equal(enrichCharacter(sheet('Wizard',6)).resources.arcaneRecovery.maximum,1);
const bare=enrichCharacter(sheet('Barbarian',5,{ac:null,speed:null}));
assert.equal(bare.ac,14,'Barbarian Unarmored Defense: 10 + Dex + Con');
assert.equal(bare.speed,'40','Fast Movement adds 10 ft');
assert.equal(enrichCharacter(sheet('Barbarian',5,{ac:null,speed:null,sheetEdits:{armor:'plate'}})).speed,'30','Heavy armor blocks Fast Movement');
assert.equal(enrichCharacter(sheet('Barbarian',5,{sheetEdits:{armor:'plate'}})).classRules.heavyArmor,true);

// ---- Way of the Long Death: passives, targeting, turn-based fear, and variable Ki.
const longDeathMonk=level=>hero('Monk (Way of the Long Death)',level);
{
  const monk=longDeathMonk(3),near=foe({hp:1}),far=foe({x:5,hp:1}),down=foe({x:2,y:3,hp:0,resolveDeath:true});
  const battle=fight(monk,near,far,down);
  assert.ok(!names(monk,battle).includes('hour-of-reaping'));
  applyDamage(battle,far,1,'force',false,()=>.5,monk);
  assert.equal(monk.tempHp,0);
  applyDamage(battle,down,1,'force',false,()=>.5,monk);
  assert.equal(monk.tempHp,0,'Damaging a creature that was already at 0 HP grants no temp HP');
  Object.assign(monk,{tempHp:2,agathys:5,tempExpires:60,tempConcentration:true});
  rollStrike(battle,monk,near,monk.attacks[0],{},()=>.5);
  assert.equal(monk.tempHp,5);
  assert.equal(monk.agathys,null);
  assert.equal(monk.tempExpires,null);
  assert.equal(monk.tempConcentration,undefined);
  const another=foe({hp:1,resolveDeath:true});
  battle.actors.push(another);
  Object.assign(monk,{tempHp:8,tempExpires:90});
  applyDamage(battle,another,1,'force',false,()=>.5,monk);
  assert.equal(another.hp,0);
  assert.equal(another.dead,false);
  assert.equal(monk.tempHp,8);
  assert.equal(monk.tempExpires,90);
  assert.equal(monk.resources.ki.current,3);
}
{
  // Kill after kill adds up, onto whatever damage has left of it.
  const monk=longDeathMonk(3),foes=[1,2,3,4].map(()=>foe({hp:1})),battle=fight(monk,...foes);
  const kill=target=>applyDamage(battle,target,1,'force',false,()=>.5,monk);
  kill(foes[0]);kill(foes[1]);
  assert.equal(monk.tempHp,10);
  applyDamage(battle,monk,7,'force',false,()=>.5,foes[3]);
  assert.equal(monk.tempHp,3);
  kill(foes[2]);
  assert.equal(monk.tempHp,8);
  // Someone else’s larger ward replaces the pool and is not added to.
  monk.tempHp=20;
  kill(foes[3]);
  assert.equal(monk.tempHp,20);
}
{
  const monk=longDeathMonk(6),enemy=foe({initiative:-20}),ally=hero('Fighter',6),distant=foe({x:9}),
    blind=foe({x:4}),immune=foe({x:5,conditionImmune:['frightened']}),saved=foe({x:8});
  Object.assign(ally,{x:2,y:3,initiative:-15});
  const battle=fight(monk,enemy,ally,distant,blind,immune,saved);
  addCondition(battle,blind,'Blinded',60);
  assert.equal(buildActionBar(monk,battle,[]).find(entry=>entry.id==='feature:hour-of-reaping').instant,false);
  useClassAction(battle,monk,'hour-of-reaping',{},sequence(.05,.05,.05,.8));
  assert.equal(battle.action,'feature');
  assert.equal(monk.resources.ki.current,6);
  assert.equal(condition(enemy,'Frightened')?.source,monk.id);
  assert.equal(condition(ally,'Frightened')?.source,monk.id);
  for (const target of [distant,blind,immune,saved,monk]) assert.equal(condition(target,'Frightened'),undefined);
  ally.skillBonuses.athletics=2;
  assert.equal(classSkillCheck(battle,ally,'athletics',{},sequence(.8,.2)).kept,5);
  addCondition(battle,monk,'Invisible',60);
  assert.equal(classSkillCheck(battle,ally,'athletics',{},sequence(.8,.2)).kept,17);
  endTurn(battle,()=>.5,monk);
  assert.ok(condition(enemy,'Frightened'),'Fear remains after the turn it was applied');
  endTurn(battle,()=>.5,ally);
  for (let turns=0; turns<battle.order.length && battle.round===1; turns++) {
    endTurn(battle,()=>.5,battle.actors.find(actor=>actor.id===battle.order[battle.turn]));
  }
  assert.equal(battle.round,2);
  assert.ok(condition(enemy,'Frightened'),'Fear remains at the start of the monk’s next turn');
  endTurn(battle,()=>.5,monk);
  assert.equal(condition(enemy,'Frightened'),undefined);
  assert.equal(condition(ally,'Frightened'),undefined);
}
{
  const monk=longDeathMonk(11),enemy=longDeathMonk(3),battle=fight(monk,enemy);
  enemy.x=3;
  const mastery=()=>buildActionBar(monk,battle,[]).find(entry=>entry.id==='passive:mastery-of-death');
  assert.equal(mastery().toggled,true);
  monk.reactionUsed=true;
  applyDamage(battle,monk,monk.hp,'slashing',false,()=>.5,enemy);
  assert.equal(monk.hp,1);
  assert.equal(monk.resources.ki.current,10);
  assert.equal(monk.reactionUsed,true);
  assert.equal(enemy.tempHp,0);
  monk.masteryOfDeathArmed=false;
  assert.equal(mastery().toggled,false);
  applyDamage(battle,monk,1,'slashing',false,()=>.5,enemy);
  assert.equal(monk.hp,0);
  assert.equal(monk.resources.ki.current,10);
  assert.equal(enemy.tempHp,5);
  const spent=longDeathMonk(11);
  spent.resources.ki.current=0;
  applyDamage(fight(spent,foe()),spent,spent.hp,'slashing');
  assert.equal(spent.hp,0);
  assert.equal(spent.resources.ki.current,0);
}
for (const [face,expected] of [[.05,24],[.8,12],[.999,0]]) {
  const monk=longDeathMonk(17),enemy=foe(),battle=fight(monk,enemy);
  const action=classActions(monk,battle).find(entry=>entry.id==='touch-of-the-long-death');
  assert.equal(abilityFields(monk,battle,action)[0].max,10);
  monk.resources.ki.current=3;
  assert.equal(abilityFields(monk,battle,action)[0].max,3);
  assert.throws(()=>useClassAction(battle,monk,action.id,{ki:4,target:enemy}),/3 remaining/);
  assert.throws(()=>useClassAction(battle,monk,action.id,{ki:1.5,target:enemy}),/Ki points/);
  enemy.x=4;
  assert.throws(()=>useClassAction(battle,monk,action.id,{ki:2,target:enemy}),/within 5 feet/);
  assert.equal(monk.resources.ki.current,3);
  assert.ok(!battle.action);
  enemy.x=3;
  const options=readAbilityOptions(action,()=> '2');
  const recipe=playerRollRecipe('class',monk,enemy,action.id,options);
  executePlayerRoll(battle,undefined,recipe,sequence(face,.5));
  assert.equal(enemy.hp,1000-expected);
  assert.equal(monk.resources.ki.current,1);
  assert.equal(battle.action,'feature');
  assert.equal(battle.kiAction,true);
}
{
  const monk=hero('Monk (Way of the Long Death)',17,{rulesEdition:'2024'}),enemy=foe({hp:10}),battle=fight(monk,enemy);
  assert.equal(monk.classRules.edition,'2024');
  assert.ok(names(monk,battle).includes('hour-of-reaping'));
  const action=classActions(monk,battle).find(entry=>entry.id==='touch-of-the-long-death');
  assert.equal(action.resource,'focus-points');
  assert.match(abilityFields(monk,battle,action)[0].label,/Focus Points/);
  useClassAction(battle,monk,action.id,{ki:2,target:enemy},sequence(.05,.5));
  assert.equal(enemy.hp,0);
  assert.equal(monk.tempHp,19);
  assert.equal(monk.resources['focus-points'].current,15);
  applyDamage(battle,monk,monk.hp+monk.tempHp,'slashing');
  assert.equal(monk.hp,1);
  assert.equal(monk.resources['focus-points'].current,14);
  assert.equal(monk.resources.ki,undefined);
}

// ---- Rage: activation, damage, resistance, advantage, restrictions.
{
  const barbarian=hero('Barbarian',9),enemy=foe(),battle=fight(barbarian,enemy);
  assert.ok(names(barbarian,battle).includes('rage')&&names(barbarian,battle).includes('reckless'));
  assert.ok(!names(barbarian,battle).includes('end-rage'));
  useClassAction(battle,barbarian,'rage',{},()=>.5);
  assert.ok(condition(barbarian,'Raging'));
  assert.equal(barbarian.resources.rage.current,3);
  assert.equal(battle.bonusUsed,true);
  assert.throws(()=>useClassAction(battle,barbarian,'rage',{},()=>.5),/bonus action|Already raging/);
  assert.ok(names(barbarian,battle).includes('end-rage')&&!names(barbarian,battle).includes('rage'));
  // d12 → 7, +3, +3 Rage damage (rage damage at level 9 is +3)
  rollStrike(battle,barbarian,enemy,barbarian.attacks[0],{},()=>.5);
  assert.equal(enemy.hp,1000-13);
  assert.match(battle.log.join('\n'),/\+ Rage 3/);
  // Physical resistance only.
  const before=barbarian.hp;
  applyDamage(battle,barbarian,10,'slashing');
  assert.equal(barbarian.hp,before-5);
  applyDamage(battle,barbarian,10,'cold');
  assert.equal(barbarian.hp,before-15);
  // Strength save and Athletics advantage; Dexterity is only advantaged by Danger Sense.
  assert.equal(savingThrow(barbarian,'str',{random:sequence(.0,.9)}).kept,19);
  assert.equal(savingThrow(barbarian,'dex',{random:sequence(.0,.9)}).kept,19,'Danger Sense');
  assert.equal(savingThrow(barbarian,'wis',{random:sequence(.0,.9)}).kept,1);
  barbarian.skillBonuses.athletics=3;
  assert.equal(classSkillCheck(battle,barbarian,'athletics',{},sequence(.0,.9)).kept,19);
  // No spells while raging.
  assert.throws(()=>checkCast(battle,barbarian,1,1,'action'),/raging/);
}

// ---- Rage: concentration drops on activation; heavy armor blocks it.
{
  const barbarian=hero('Barbarian',3),enemy=foe(),battle=fight(barbarian,enemy);
  barbarian.concentration={name:'Bless',expires:600};
  useClassAction(battle,barbarian,'rage',{},()=>.5);
  assert.equal(barbarian.concentration,undefined);
  const armored=hero('Barbarian',3),armoredBattle=fight(armored,foe());
  armored.classRules={...armored.classRules,heavyArmor:true};
  assert.throws(()=>useClassAction(armoredBattle,armored,'rage',{},()=>.5),/heavy armor/);
  assert.equal(armored.resources.rage.current,3,'A refused rage spends nothing');
}

// ---- Rage upkeep: ends without an attack or damage; Persistent Rage lifts that.
{
  const barbarian=hero('Barbarian',3),enemy=foe(),battle=fight(barbarian,enemy);
  useClassAction(battle,barbarian,'rage',{},()=>.5);
  endTurn(battle,()=>.5);
  assert.equal(condition(barbarian,'Raging'),undefined,'idle rage fades');
  assert.match(battle.log.join('\n'),/rage fades/);
}
{
  const barbarian=hero('Barbarian',3),enemy=foe(),battle=fight(barbarian,enemy);
  useClassAction(battle,barbarian,'rage',{},()=>.5);
  rollStrike(battle,barbarian,enemy,barbarian.attacks[0],{},()=>.5);
  endTurn(battle,()=>.5);
  assert.ok(condition(barbarian,'Raging'),'attacking a hostile keeps the rage');
  assert.equal(condition(barbarian,'Raging').attacked,false,'upkeep flags reset each turn');
}
{
  const barbarian=hero('Barbarian',3),enemy=foe(),battle=fight(barbarian,enemy);
  useClassAction(battle,barbarian,'rage',{},()=>.5);
  applyDamage(battle,barbarian,3,'cold');
  endTurn(battle,()=>.5);
  assert.ok(condition(barbarian,'Raging'),'taking damage keeps the rage');
}
{
  const barbarian=hero('Barbarian',15),enemy=foe(),battle=fight(barbarian,enemy);
  useClassAction(battle,barbarian,'rage',{},()=>.5);
  endTurn(battle,()=>.5);
  assert.ok(condition(barbarian,'Raging'),'Persistent Rage does not end for lack of combat');
  barbarian.hp=1;barbarian.relentlessUses=5;
  applyDamage(battle,barbarian,50,'cold',false,()=>.45);
  assert.equal(condition(barbarian,'Raging'),undefined,'unconsciousness ends the rage');
}

// ---- Rage: duration, rests, unlimited uses, end early.
{
  const barbarian=hero('Barbarian',20),enemy=foe(),battle=fight(barbarian,enemy);
  assert.equal(barbarian.resources.rage.unlimited,true);
  useClassAction(battle,barbarian,'rage',{},()=>.5);
  assert.equal(barbarian.resources.rage.current,99,'unlimited rages are not spent');
  useClassAction(battle,barbarian,'end-rage',{},()=>.5);
  assert.equal(condition(barbarian,'Raging'),undefined);
}
{
  const barbarian=hero('Barbarian',3),battle=newBattle();battle.actors=[barbarian];
  const enemy=foe();battle.actors.push(enemy);startInitiative(battle,()=>.5);
  useClassAction(battle,barbarian,'rage',{},()=>.5);
  battle.round=0;battle.order=[];
  restParty(battle,false,{random:()=>.5});
  assert.equal(condition(barbarian,'Raging'),undefined,'resting ends the rage');
  assert.equal(barbarian.resources.rage.current,2,'a short rest does not refill Rage');
  restParty(battle,true,{random:()=>.5});
  assert.equal(barbarian.resources.rage.current,3);
}

// ---- Brutal Critical and Relentless Rage.
{
  const barbarian=hero('Barbarian',9),enemy=foe(),battle=fight(barbarian,enemy);
  useClassAction(battle,barbarian,'rage',{},()=>.5);
  // First die is the natural 20 (0.99), then damage dice all land on 7: two d12 doubled, one Brutal die, +3, +3.
  const rolls=sequence(.99,...Array(8).fill(.5));
  rollStrike(battle,barbarian,enemy,barbarian.attacks[0],{},rolls);
  assert.equal(enemy.hp,1000-(7+7+7+3+3));
  assert.match(battle.log.join('\n'),/Brutal Critical/);
}
{
  const barbarian=hero('Barbarian',11),enemy=foe(),battle=fight(barbarian,enemy);
  useClassAction(battle,barbarian,'rage',{},()=>.5);
  barbarian.hp=5;
  applyDamage(battle,barbarian,20,'cold',false,()=>.3);
  assert.equal(barbarian.hp,1,'Relentless Rage: DC 10 save succeeds (7 + 6)');
  assert.ok(condition(barbarian,'Raging'));
  barbarian.hp=5;
  applyDamage(battle,barbarian,20,'cold',false,()=>.3);
  assert.equal(barbarian.hp,0,'second use needs DC 15 and fails with a 13 (7 + 6)');
  barbarian.hp=1;Object.assign(battle,{round:0,order:[]});
  restParty(battle,false,{random:()=>.5});
  assert.equal(barbarian.relentlessUses,undefined,'a rest resets the DC');
}
{
  const barbarian=hero('Barbarian',11),enemy=foe(),battle=fight(barbarian,enemy);
  barbarian.hp=5;
  applyDamage(battle,barbarian,20,'cold',false,()=>.3);
  assert.equal(barbarian.hp,0,'Relentless Rage needs an active rage');
}

// ---- Reckless Attack.
{
  const barbarian=hero('Barbarian',3),enemy=foe(),battle=fight(barbarian,enemy);
  useClassAction(battle,barbarian,'reckless',{},()=>.5);
  assert.ok(condition(barbarian,'Reckless Attack'));
  assert.equal(attackMode(battle,enemy,barbarian,{},false,5).advantage,true,'attacks against the reckless attacker have advantage');
  const rolls=sequence(.0,.9,...Array(4).fill(.5));
  rollStrike(battle,barbarian,enemy,barbarian.attacks[0],{},rolls);
  assert.match(battle.log.at(-2)+battle.log.at(-3)+battle.log.at(-4),/19/,'advantage keeps the higher d20');
  assert.throws(()=>useClassAction(battle,barbarian,'reckless',{},()=>.5),/already declared|first attack/);
  endTurn(battle,()=>.5);endTurn(battle,()=>.5);
  assert.equal(condition(barbarian,'Reckless Attack'),undefined,'ends at the start of the next turn');
}
{
  const barbarian=hero('Barbarian',3),enemy=foe(),battle=fight(barbarian,enemy);
  rollStrike(battle,barbarian,enemy,barbarian.attacks[0],{},()=>.5);
  assert.throws(()=>useClassAction(battle,barbarian,'reckless',{},()=>.5),/first attack/);
}

// ---- Feral Instinct and Superior Inspiration at initiative.
{
  const barbarian=hero('Barbarian',7);Object.assign(barbarian,{initiative:0});
  const battle=newBattle();battle.actors=[barbarian,foe()];
  startInitiative(battle,sequence(.0,.9));
  assert.equal(barbarian.initiativeRoll,19,'Feral Instinct: advantage on initiative');
  const bard=hero('Bard',20);
  bard.resources.inspiration.current=0;
  const bardBattle=newBattle();bardBattle.actors=[bard,foe()];startInitiative(bardBattle,()=>.5);
  assert.equal(bard.resources.inspiration.current,1,'Superior Inspiration');
}

// ---- Paladin: Lay on Hands.
{
  const paladin=hero('Paladin',5),ally=makeActor({name:'Ally',side:'party',x:3,y:3,hp:5,maxHp:30,resolveDeath:true});
  const far=makeActor({name:'Far',side:'party',x:8,y:8,hp:5,maxHp:30,resolveDeath:true});
  const battle=newBattle();battle.actors=[paladin,ally,far];
  assert.equal(paladin.resources.layOnHands.current,25);
  const lay=classActions(paladin,battle).find(action=>action.id==='lay-on-hands');
  assert.ok(lay&&lay.fields==='lay-on-hands'&&lay.target);
  assert.equal(abilityFields(paladin,battle,lay).find(field=>field.id==='ability-amount').max,25);
  assert.deepEqual(readAbilityOptions(lay,id=>({'ability-amount':'12','ability-cure':''})[id]),{amount:12,cure:''});
  useClassAction(battle,paladin,'lay-on-hands',{target:ally,amount:12},()=>.5);
  assert.equal(ally.hp,17);
  assert.equal(paladin.resources.layOnHands.current,13,'works out of combat and spends the points');
  assert.throws(()=>useClassAction(battle,paladin,'lay-on-hands',{target:far,amount:3},()=>.5),/within 5 feet/);
  assert.throws(()=>useClassAction(battle,paladin,'lay-on-hands',{target:ally,amount:99},()=>.5),/points left/);
  assert.throws(()=>useClassAction(battle,paladin,'lay-on-hands',{target:ally,amount:0},()=>.5),/Choose how many/);
  assert.equal(paladin.resources.layOnHands.current,13,'refused uses spend nothing');
  // Healing is capped at missing HP and only that many points are spent.
  useClassAction(battle,paladin,'lay-on-hands',{target:ally,amount:13},()=>.5);
  assert.equal(ally.hp,30);
  assert.equal(paladin.resources.layOnHands.current,0);
  assert.throws(()=>useClassAction(battle,paladin,'lay-on-hands',{target:ally,amount:1},()=>.5),/Not enough Lay on Hands/);
  // Revive from 0, cure poison, undead refusal.
  paladin.resources.layOnHands.current=10;ally.hp=0;ally.failures=2;
  useClassAction(battle,paladin,'lay-on-hands',{target:ally,amount:1},()=>.5);
  assert.equal(ally.hp,1);assert.equal(ally.failures,0);
  ally.conditions=[{name:'Poisoned',expires:9999}];
  useClassAction(battle,paladin,'lay-on-hands',{target:ally,cure:'poison'},()=>.5);
  assert.equal(condition(ally,'Poisoned'),undefined);
  assert.equal(paladin.resources.layOnHands.current,4);
  ally.creatureType='undead';
  assert.throws(()=>useClassAction(battle,paladin,'lay-on-hands',{target:ally,amount:1},()=>.5),/undead/);
}
{
  // In combat Lay on Hands uses the action.
  const paladin=hero('Paladin',5),ally=makeActor({name:'Ally',side:'party',x:3,y:3,hp:5,maxHp:30,resolveDeath:true,initiative:-9});
  const battle=fight(paladin,ally,foe({x:9,y:9}));
  useClassAction(battle,paladin,'lay-on-hands',{target:ally,amount:5},()=>.5);
  assert.equal(battle.action,'feature');
  assert.throws(()=>useClassAction(battle,paladin,'lay-on-hands',{target:ally,amount:5},()=>.5),/used their action/);
}

// ---- Paladin: Divine Smite after a hit.
{
  const paladin=hero('Paladin',5),enemy=foe(),battle=fight(paladin,enemy);
  const smite=classActions(paladin,battle).find(action=>action.id==='divine-smite');
  assert.ok(smite);
  assert.match(abilityReason(paladin,battle,smite),/Hit a creature/);
  assert.throws(()=>useClassAction(battle,paladin,'divine-smite',{rank:'1'},()=>.5),/Hit a creature/);
  enemy.ac=100;
  rollStrike(battle,paladin,enemy,paladin.attacks[0],{},()=>.5);
  assert.equal(paladin.smiteWindow,undefined,'a miss opens no window');
  enemy.ac=5;
  paladin.swings=3;
  rollStrike(battle,paladin,enemy,paladin.attacks[0],{},()=>.5);
  const afterHit=enemy.hp;
  assert.ok(paladin.smiteWindow);
  assert.deepEqual(abilityFields(paladin,battle,smite)[0].options.map(option=>option.value),['1','2']);
  assert.throws(()=>useClassAction(battle,paladin,'divine-smite',{rank:'3'},()=>.5),/slot/);
  assert.equal(paladin.slots[1].current,4);
  useClassAction(battle,paladin,'divine-smite',{rank:'2'},()=>.5);
  assert.equal(enemy.hp,afterHit-15,'level 2 slot = 3d8 (5 each)');
  assert.equal(paladin.slots[2].current,1);
  assert.equal(paladin.smiteWindow,undefined);
  assert.throws(()=>useClassAction(battle,paladin,'divine-smite',{rank:'1'},()=>.5),/Hit a creature/,'one smite per hit');
  // Undead take an extra die; critical hits double the dice.
  enemy.creatureType='undead';
  rollStrike(battle,paladin,enemy,paladin.attacks[0],{},()=>.5);
  const hp=enemy.hp;
  useClassAction(battle,paladin,'divine-smite',{rank:'1'},()=>.5);
  assert.equal(enemy.hp,hp-15,'2d8 + 1d8 against undead');
  // The window closes when the turn ends and does not survive a new attack.
  const second=hero('Paladin',5),target=foe(),secondBattle=fight(second,target);
  second.swings=2;
  rollStrike(secondBattle,second,target,second.attacks[0],{},()=>.5);
  rollStrike(secondBattle,second,target,second.attacks[0],{},()=>.99);
  assert.equal(second.smiteWindow.critical,true,'a critical hit is remembered for the smite');
  const hpCrit=target.hp;
  useClassAction(secondBattle,second,'divine-smite',{rank:'1'},()=>.5);
  assert.equal(target.hp,hpCrit-20,'critical smite doubles 2d8 to 4d8');
  const third=hero('Paladin',5),victim=foe(),thirdBattle=fight(third,victim);
  rollStrike(thirdBattle,third,victim,third.attacks[0],{},()=>.5);
  endTurn(thirdBattle,()=>.5);
  assert.equal(third.smiteWindow,undefined);
}
{
  // Ranged weapon hits do not open a smite window.
  const paladin=hero('Paladin',5,{},{name:'Longbow',bonus:5,damage:'1d8+3',type:'piercing',normalRange:150,longRange:600,rangedWeapon:true}),enemy=foe({x:6,y:2}),battle=fight(paladin,enemy);
  rollStrike(battle,paladin,enemy,paladin.attacks[0],{},()=>.5);
  assert.equal(paladin.smiteWindow,undefined);
}
{
  // Pact Magic slots can pay for a smite.
  const paladin=hero('Paladin',5),enemy=foe(),battle=fight(paladin,enemy);
  paladin.slots={};
  paladin.resources.pactMagic={name:'Pact Magic · level 3',maximum:1,current:1,rest:'short',slotLevel:3};
  rollStrike(battle,paladin,enemy,paladin.attacks[0],{},()=>.5);
  const hp=enemy.hp;
  useClassAction(battle,paladin,'divine-smite',{rank:'pact'},()=>.5);
  assert.equal(enemy.hp,hp-20,'level 3 pact slot = 4d8');
  assert.equal(paladin.resources.pactMagic.current,0);
}
{
  const paladin=hero('Paladin',11),enemy=foe(),battle=fight(paladin,enemy);
  rollStrike(battle,paladin,enemy,paladin.attacks[0],{},()=>.5);
  assert.equal(enemy.hp,1000-10-5,'Improved Divine Smite adds 1d8 radiant to every melee hit');
}

// ---- Wizard: Arcane Recovery.
{
  const wizard=hero('Wizard',6),battle=newBattle();battle.actors=[wizard];
  for(const slot of Object.values(wizard.slots)) slot.current=0;
  const action=classActions(wizard,battle).find(entry=>entry.id==='arcane-recovery');
  assert.ok(action);
  assert.match(abilityReason(wizard,battle,action),/short rest first/);
  restParty(battle,false,{random:()=>.5});
  assert.equal(wizard.arcaneRecoveryReady,true);
  for(const slot of Object.values(wizard.slots)) slot.current=0;
  assert.deepEqual(abilityFields(wizard,battle,action).map(field=>field.max),[3,1,1]);
  assert.throws(()=>useClassAction(battle,wizard,'arcane-recovery',{recover:{1:2,2:1}},()=>.5),/at most 3/);
  assert.throws(()=>useClassAction(battle,wizard,'arcane-recovery',{recover:{6:1}},()=>.5),/5th level or lower|no more expended/);
  assert.throws(()=>useClassAction(battle,wizard,'arcane-recovery',{recover:{}},()=>.5),/Choose the spell slots/);
  assert.equal(wizard.resources.arcaneRecovery.current,1,'refused recoveries spend nothing');
  useClassAction(battle,wizard,'arcane-recovery',{recover:{1:1,2:1}},()=>.5);
  assert.equal(wizard.slots[1].current,1);assert.equal(wizard.slots[2].current,1);assert.equal(wizard.slots[3].current,0);
  assert.equal(wizard.resources.arcaneRecovery.current,0);
  assert.equal(wizard.arcaneRecoveryReady,undefined);
  assert.throws(()=>useClassAction(battle,wizard,'arcane-recovery',{recover:{1:1}},()=>.5),/short rest first|Not enough/);
  // Once per day: a second short rest does not reopen it, a long rest does.
  restParty(battle,false,{random:()=>.5});
  assert.equal(wizard.arcaneRecoveryReady,undefined);
  restParty(battle,true,{random:()=>.5});
  assert.equal(wizard.resources.arcaneRecovery.current,1);
  assert.equal(wizard.arcaneRecoveryReady,undefined);
  const inCombat=hero('Wizard',6),foeBattle=fight(inCombat,foe());
  inCombat.arcaneRecoveryReady=true;
  assert.throws(()=>useClassAction(foeBattle,inCombat,'arcane-recovery',{recover:{1:1}},()=>.5),/outside combat|your turn|Use this class/i);
}

// ---- Sorcerer: Font of Magic.
{
  const sorcerer=hero('Sorcerer',5),battle=newBattle();battle.actors=[sorcerer];
  const points=sorcerer.resources['sorcery-points'];
  assert.equal(points.maximum,5);
  const toSlot=classActions(sorcerer,battle).find(action=>action.id==='points-to-slot');
  assert.deepEqual(abilityFields(sorcerer,battle,toSlot)[0].options.map(option=>option.value),['1','2','3']);
  useClassAction(battle,sorcerer,'points-to-slot',{rank:'2'},()=>.5);
  assert.equal(points.current,2);assert.equal(sorcerer.slots[2].current,4);
  assert.throws(()=>useClassAction(battle,sorcerer,'points-to-slot',{rank:'3'},()=>.5),/costs 5/);
  assert.equal(points.current,2,'a refused conversion spends nothing');
  assert.throws(()=>useClassAction(battle,sorcerer,'points-to-slot',{rank:'9'},()=>.5),/1st through 5th/);
  useClassAction(battle,sorcerer,'slot-to-points',{rank:'3'},()=>.5);
  assert.equal(points.current,5,'points are capped at the maximum');
  assert.equal(sorcerer.slots[3].current,1);
  assert.throws(()=>useClassAction(battle,sorcerer,'slot-to-points',{rank:'1'},()=>.5),/already full/);
  points.current=0;
  assert.throws(()=>useClassAction(battle,sorcerer,'points-to-slot',{rank:'1'},()=>.5),/Not enough sorcery points/);
  points.current=4;
  useClassAction(battle,sorcerer,'slot-to-points',{rank:'1'},()=>.5);
  assert.equal(points.current,5);
  // A created slot vanishes at the next long rest.
  points.current=2;
  useClassAction(battle,sorcerer,'points-to-slot',{rank:'1'},()=>.5);
  assert.equal(sorcerer.slots[1].current,4);
  sorcerer.slots[1].current=5;
  restParty(battle,true,{random:()=>.5});
  assert.equal(sorcerer.slots[1].current,4);
  // Both conversions are bonus actions in combat.
  const fighting=hero('Sorcerer',5),combat=fight(fighting,foe());
  useClassAction(combat,fighting,'points-to-slot',{rank:'1'},()=>.5);
  assert.equal(combat.bonusUsed,true);
  assert.throws(()=>useClassAction(combat,fighting,'slot-to-points',{rank:'1'},()=>.5),/bonus action/);
}

// ---- Cleric: Channel Divinity: Turn Undead and Destroy Undead.
{
  const cleric=hero('Cleric',5);cleric.spellDC=14;
  const zombie=makeActor({name:'Zombie',x:3,y:2,hp:22,maxHp:22,ac:8,creatureType:'undead',cr:'1/4',initiative:-1,ability:{wis:-2}});
  const wight=makeActor({name:'Wight',x:4,y:2,hp:45,maxHp:45,ac:14,creatureType:'undead',cr:'3',initiative:-2,ability:{wis:0}});
  const goblin=makeActor({name:'Goblin',x:3,y:3,hp:7,maxHp:7,ac:12,creatureType:'humanoid',cr:'1/4',initiative:-3,ability:{wis:-1}});
  const far=makeActor({name:'Far wight',x:20,y:20,hp:30,maxHp:30,ac:12,creatureType:'undead',cr:'3',initiative:-4});
  const battle=fight(cleric,zombie,wight,goblin,far);
  assert.equal(cleric.resources.channelDivinity.maximum,1);
  useClassAction(battle,cleric,'turn-undead',{},()=>.05);
  assert.equal(zombie.dead,true,'CR 1/4 is destroyed by Destroy Undead at 5th level');
  assert.ok(condition(wight,'Turned'),'CR 3 is turned instead');
  assert.equal(condition(goblin,'Turned'),undefined,'non-undead is unaffected');
  assert.equal(condition(far,'Turned'),undefined,'out of range');
  assert.equal(cleric.resources.channelDivinity.current,0);
  assert.equal(battle.action,'feature');
  assert.throws(()=>useClassAction(battle,cleric,'turn-undead',{},()=>.05),/used their action|Not enough/);
  // A damaged turned creature recovers.
  applyDamage(battle,wight,1,'slashing',false,()=>.5,cleric);
  assert.equal(condition(wight,'Turned'),undefined,'taking damage ends Turn Undead');
}
{
  const cleric=hero('Cleric',5);cleric.spellDC=10;
  const wight=makeActor({name:'Wight',x:4,y:2,hp:45,maxHp:45,ac:14,creatureType:'undead',cr:'3',initiative:-2,ability:{wis:5}});
  const battle=fight(cleric,wight);
  useClassAction(battle,cleric,'turn-undead',{},()=>.99);
  assert.equal(condition(wight,'Turned'),undefined,'a successful save resists');
  assert.equal(cleric.resources.channelDivinity.current,0,'the use is spent either way');
}
{
  const cleric=hero('Cleric',5);cleric.spellDC=14;
  const battle=fight(cleric,foe());
  assert.throws(()=>useClassAction(battle,cleric,'turn-undead',{},()=>.5),/No undead/);
  assert.equal(cleric.resources.channelDivinity.current,1,'nothing spent without a valid target');
}
{
  // A turned undead flees on its own turn instead of attacking.
  const cleric=hero('Cleric',5);cleric.spellDC=14;
  const wight=makeActor({name:'Wight',x:8,y:2,hp:45,maxHp:45,ac:14,creatureType:'undead',cr:'3',initiative:-2,ability:{wis:0},speed:30,
    attacks:[{name:'Slam',bonus:20,damage:'1d6',type:'bludgeoning',reach:5}]});
  const battle=fight(cleric,wight);
  const map={key:'open',cols:20,rows:20,cells:[]};
  useClassAction(battle,cleric,'turn-undead',{},()=>.05);
  const hp=cleric.hp;
  endTurn(battle,()=>.5);
  runEnemyTurns(battle,map,()=>.5);
  assert.equal(cleric.hp,hp,'a turned creature does not attack');
  assert.ok(wight.x>8,'it moved away from the cleric');
}

// ---- Bard: Song of Rest adds healing on a short rest.
{
  const bard=hero('Bard',9),ally=makeActor({name:'Ally',side:'party',x:3,y:3,hp:10,maxHp:40,resolveDeath:true});
  const battle=newBattle();battle.actors=[bard,ally];
  bard.hp=10;
  restParty(battle,false,{random:()=>.5});
  // The rest heals nothing by itself; Song of Rest adds its die to the first hit die spent.
  assert.equal(bard.hp,10);
  assert.ok(ally.hitDiceReady.song>=6);
  spendHitDie(battle,ally,8,()=>.5);
  // d8 (5) + Song of Rest d8 (5)
  assert.equal(ally.hp,20);
  assert.equal(ally.hitDiceReady.song,undefined);
}

// ---- Hotbar: instant versus form abilities, reasons, and exploration use.
{
  const barbarian=hero('Barbarian',9),enemy=foe(),battle=fight(barbarian,enemy);
  let entries=buildActionBar(barbarian,battle,[]);
  const rage=entries.find(entry=>entry.id==='feature:rage'),reckless=entries.find(entry=>entry.id==='feature:reckless');
  assert.ok(rage.instant&&!rage.reason&&reckless.instant&&!reckless.reason);
  useClassAction(battle,barbarian,'rage',{},()=>.5);
  entries=buildActionBar(barbarian,battle,[]);
  assert.ok(!entries.some(entry=>entry.id==='feature:rage')&&entries.find(entry=>entry.id==='feature:end-rage'));
  rollStrike(battle,barbarian,enemy,barbarian.attacks[0],{},()=>.5);
  assert.match(buildActionBar(barbarian,battle,[]).find(entry=>entry.id==='feature:reckless').reason,/first attack|already/i);

  const paladin=hero('Paladin',5),ally=makeActor({name:'Ally',side:'party',x:3,y:3,hp:5,maxHp:30,resolveDeath:true}),explore=newBattle();
  explore.actors=[paladin,ally];
  entries=buildActionBar(paladin,explore,[]);
  const lay=entries.find(entry=>entry.id==='feature:lay-on-hands');
  assert.equal(lay.instant,false,'Lay on Hands needs its amount and target');
  assert.equal(lay.reason,'','Lay on Hands is available while exploring');
  assert.match(entries.find(entry=>entry.id==='feature:divine-smite').reason,/Use this class ability during combat/);

  const wizard=hero('Wizard',6);
  entries=buildActionBar(wizard,explore,[]);
  assert.match(entries.find(entry=>entry.id==='feature:arcane-recovery').reason,/short rest/);
  const unlimitedBarbarian=hero('Barbarian',20),combat=fight(unlimitedBarbarian,foe());
  unlimitedBarbarian.resources.rage.current=0;
  assert.equal(buildActionBar(unlimitedBarbarian,combat,[]).find(entry=>entry.id==='feature:rage').reason,'','unlimited Rage never runs out');
}

// Lay on Hands can raise a downed ally, remove one tagged disease, and refuses a cure with no subject.
{
  const actor=hero("Paladin",3),ally=hero("Fighter",3);
  const battle=newBattle();
  Object.assign(ally,{x:3,hp:0,conditions:[{name:"Filth Fever",disease:true,expires:900},{name:"Diseased",expires:900}]});
  battle.actors=[actor,ally];
  useClassAction(battle,actor,"lay-on-hands",{target:ally,amount:4});
  assert.equal(ally.hp,4);
  useClassAction(battle,actor,"lay-on-hands",{target:ally,cure:"disease"});
  assert.deepEqual(ally.conditions.map(effect=>effect.name),["Diseased"]);
  assert.throws(()=>useClassAction(battle,actor,"lay-on-hands",{target:ally,cure:"poison"}),/no poison/);
  assert.equal(actor.resources.layOnHands.current,6);
  addCondition(battle,actor,"Filth Fever",900,{disease:true});
  assert.equal(condition(actor,"Filth Fever"),undefined);
  addCondition(battle,actor,"Poisoned",900);
  assert.ok(condition(actor,"Poisoned"));
}
{
  const cleric=hero("Cleric",5);cleric.spellDC=14;
  const wight=foe({name:"Deafened Wight",creatureType:"undead",cr:3,conditions:[{name:"Deafened",expires:100}]});
  const hidden=foe({name:"Deafened Wraith",x:2,y:4,creatureType:"undead",cr:5,conditions:[{name:"Deafened",expires:100}]});
  const battle=fight(cleric,wight,hidden);
  battle.terrain["2:3"]="wall";
  useClassAction(battle,cleric,"turn-undead",{map:{cols:12,rows:12,cells:[]}},()=>.01);
  assert.ok(condition(wight,"Turned"));
  assert.equal(condition(hidden,"Turned"),undefined);
}

// Inspiration can be offered in exploration and can be declined or spent after the skill d20 without rerolling it.
{
  const bard=hero("Bard",5),ally=hero("Fighter",5);
  Object.assign(ally,{x:3,partyId:"party-2",skillBonuses:{perception:2}});
  const battle=newBattle();battle.actors=[bard,ally];
  assert.throws(()=>useClassAction(battle,bard,"inspire",{target:ally}),/ally within 60/);
  assert.equal(bard.resources.inspiration.current,3);
  delete ally.partyId;
  useClassAction(battle,bard,"inspire",{target:ally});
  assert.equal(battle.bonusUsed,false);
  const shown=rollClassSkillCheck(ally,"perception",()=>.5);
  const declined=classSkillCheck(battle,ally,"perception",null,()=>.5,false);
  assert.equal(declined.total,shown.total);
  assert.equal(ally.inspiration.faces,8);
  const inspired=classSkillCheck(battle,ally,"perception",null,()=>.5,true);
  assert.equal(inspired.kept,shown.kept);
  assert.equal(inspired.total,shown.total+5);
  assert.equal(ally.inspiration,undefined);
}

// Wild Shape keeps the same actor and saved normal-body HP, including across a serialized room snapshot.
{
  const board={key:"woods",module:"training",cols:12,rows:12,cells:[],regions:[]};
  const druid=hero("Druid",2),battle=newBattle();
  const id=druid.id;
  battle.actors=[druid]; battle.controllers={[id]:"owner"};
  druid.hp=30;
  druid.concentration={name:"Entangle",expires:60};
  const shape=classActions(druid,battle).find(action=>action.id==="wild-shape");
  assert.equal(shape.timing,"action");
  assert.ok(abilityFields(druid,battle,shape)[0].options.some(form=>form.value==="mm|wolf"));
  for (const form of ["mm|crocodile","mm|giant eagle","mm|dire wolf"]) {
    assert.throws(()=>useClassAction(battle,druid,"wild-shape",{form,map:board}),/eligible Wild Shape/);
  }
  assert.equal(druid.resources.wildShape.current,2);
  useClassAction(battle,druid,"wild-shape",{form:"mm|wolf",map:board});
  assert.equal(druid.hp,11);
  assert.equal(druid.attacks[0].name,"Bite");
  assert.equal(druid.concentration.name,"Entangle");
  assert.equal(druid.ability.wis,2);
  assert.equal(battle.controllers[id],"owner");
  assert.throws(()=>castSpell(battle,druid,null,{key:"guidance",edition:"2014",level:0},0),/cannot cast spells/);
  const snapshot=JSON.parse(JSON.stringify(commitRoomState(null,board,battle)));
  const resumed=roomBattle(snapshot,board),wolf=resumed.actors[0];
  assert.equal(resumed.controllers[id],"owner");
  syncClassResources(wolf,hero("Druid",2));
  assert.equal(wolf.attacks[0].name,"Bite");
  assert.equal(wolf.resources.wildShape.current,1);
  applyDamage(resumed,wolf,14,"slashing",false,()=>.99);
  assert.equal(wolf.id,id);
  assert.equal(wolf.hp,27);
  assert.equal(wolf.attacks[0].name,"Greataxe");
  assert.equal(wolf.wildShape,undefined);
  useClassAction(resumed,wolf,"wild-shape",{form:"mm|wolf",map:board});
  advanceTime(resumed,3600);
  assert.equal(wolf.wildShape,undefined);
  assert.equal(wolf.hp,27);
  restParty(resumed);
  assert.equal(wolf.resources.wildShape.current,2);
  delete wolf.resources.wildShape;
  migrateDruidResources(wolf);
  assert.equal(wolf.resources.wildShape.current,2);
}
{
  const druid=hero("Druid",10,{sheetEdits:{subclasses:{"druid|phb":"circle of the moon|phb"}}});
  // A foe on each diagonal leaves no two-by-two square, on any side, that the druid's own square is in.
  const enemy=foe({x:3,y:2}),battle=fight(druid,enemy);
  const board={key:"woods",cols:12,rows:12,cells:[]};
  const shape=classActions(druid,battle).find(action=>action.id==="wild-shape");
  assert.equal(shape.timing,"bonus");
  const home={x:druid.x,y:druid.y};
  const ring=[[-1,-1],[1,-1],[-1,1],[1,1]].map(([dx,dy],index)=>foe({id:"ring"+index,x:home.x+dx,y:home.y+dy}));
  battle.actors.push(...ring);
  assert.throws(()=>useClassAction(battle,druid,"wild-shape",{form:"mm|dire wolf",map:board}),/does not fit/);
  assert.equal(druid.resources.wildShape.current,2);
  battle.actors=battle.actors.filter(actor=>!ring.includes(actor));
  // Blocked on the right only: the form takes the room on the other side, and reverting steps back.
  {
    const copy=structuredClone(battle),shifted=copy.actors[0];
    Object.assign(copy.actors[1],{x:home.x+1,y:home.y});
    useClassAction(copy,shifted,"wild-shape",{form:"mm|dire wolf",map:board});
    assert.equal(shifted.x,home.x-1);
    assert.equal(shifted.y,home.y);
    endWildShape(copy,shifted,board);
    assert.deepEqual({x:shifted.x,y:shifted.y},home);
  }
  enemy.x=6;
  useClassAction(battle,druid,"elemental-wild-shape",{form:"mm|earth elemental",map:board});
  assert.equal(druid.resources.wildShape.current,0);
  assert.equal(battle.bonusUsed,true);
  assert.equal(druid.creatureSize,"L");
  applyDamage(battle,druid,16,"force",false,()=>.5);
  const injured=druid.hp;
  assert.throws(()=>useClassAction(battle,druid,"wild-shape-heal",{rank:2}),/used their bonus action/);
  endTurn(battle,()=>.5);
  endTurn(battle,()=>.5);
  druid.slots[2]={current:1,maximum:2};
  useClassAction(battle,druid,"wild-shape-heal",{rank:2},()=>.5);
  assert.equal(druid.hp,injured+10);
  assert.equal(druid.slots[2].current,0);
}
{
  const druid=hero("Druid",5,{sheetEdits:{subclasses:{"druid|phb":"circle of the land|phb"}}});
  const battle=newBattle();battle.actors=[druid];
  druid.slots[3]={current:0,maximum:2};
  assert.throws(()=>useClassAction(battle,druid,"natural-recovery",{recover:{3:1}}),/short rest/);
  restParty(battle);
  useClassAction(battle,druid,"natural-recovery",{recover:{3:1}});
  assert.equal(druid.slots[3].current,1);
  assert.equal(druid.resources.naturalRecovery.current,0);
}
{
  const monk=hero("Monk",4),battle=fight(monk,foe());
  const reach=jumpReachFt(monk);
  useClassAction(battle,monk,"step-dash");
  assert.equal(jumpReachFt(monk),2*reach);
  endTurn(battle,()=>.5);
  endTurn(battle,()=>.5);
  assert.equal(jumpReachFt(monk),reach);
}
{
  const sorcerer=hero("Sorcerer",20),battle=newBattle();battle.actors=[sorcerer];
  sorcerer.resources["sorcery-points"].current=18;
  restParty(battle);
  assert.equal(sorcerer.resources["sorcery-points"].current,20);
}
{
  const record={name:"Homunculus Servant",source:"TCE",featureType:["AI"],prerequisite:[{item:["A gem or crystal worth at least 100 gp"]}]};
  assert.deepEqual(prerequisiteProblems(record,{items:[]}),[]);
  assert.ok(prerequisiteProblems({...record,name:"Other Infusion"},{items:[]}).length);
}

{
  const paladin=hero("Paladin",6),other=hero("Paladin",18),ally=hero("Fighter",5);
  Object.assign(ally,{x:4,y:2});
  Object.assign(other,{x:10,y:2,ability:{...other.ability,cha:2}});
  const battle=newBattle();battle.actors=[paladin,other,ally];
  const save = () => savingThrow(ally,"wis",{battle,random:()=>.5});
  assert.equal(save().total,16,"two overlapping auras use only the higher bonus");
  paladin.conditions=[{name:"Asleep",expires:100}];
  assert.equal(save().total,15,"the conscious level-18 paladin can cover an ally 30 ft away");
  other.partyId="party-2";
  assert.equal(save().total,13,"a different party does not grant the aura");
  delete paladin.conditions;
  ally.x=5;
  assert.equal(save().total,13,"moving beyond the 10 ft aura removes the bonus");
  const multiclass=hero("Cleric 6 / Paladin 3",9,{startingClass:"Cleric"});
  assert.equal(multiclass.resources.channelDivinity.maximum,2,"the multiclass pool uses the larger allowance");
}

{
  const moon=hero("Druid",4,{sheetEdits:{subclasses:{"druid|phb":"circle of the moon|phb"}}});
  const enemy=foe({x:4,y:2}),other=foe({x:2,y:4});
  const map={key:"moon",cols:12,rows:12,cells:[]};
  const battle=fight(moon,enemy,other);
  useClassAction(battle,moon,"wild-shape",{map,form:"mm|brown bear"});
  const bite=moon.attacks.find(weapon=>weapon.name==="Bite"),claws=moon.attacks.find(weapon=>weapon.name==="Claws");
  useClassAction(battle,moon,"beast-multiattack");
  assert.throws(()=>rollStrike(battle,moon,enemy,claws,{map},()=>.5),/Next Multiattack strike: Bite/);
  rollStrike(battle,moon,enemy,bite,{map},()=>.5);
  assert.throws(()=>rollStrike(battle,moon,enemy,bite,{map},()=>.5),/Next Multiattack strike: Claws/);
  rollStrike(battle,moon,other,claws,{map},()=>.5);
  assert.ok(other.hp<other.maxHp && enemy.hp<enemy.maxHp);
  assert.throws(()=>rollStrike(battle,moon,enemy,bite,{map},()=>.5),/used its attacks/);
}

{
  // Without pressing Multiattack, a beast form still swings once per attack in its stat block, in any order.
  const moon=hero("Druid",8,{sheetEdits:{subclasses:{"druid|phb":"circle of the moon|phb"}}});
  const enemy=foe({x:4,y:2});
  const map={key:"moon",cols:12,rows:12,cells:[]};
  const battle=fight(moon,enemy);
  useClassAction(battle,moon,"wild-shape",{map,form:"mm|cave bear"});
  const bite=moon.attacks.find(weapon=>weapon.name==="Bite"),claws=moon.attacks.find(weapon=>weapon.name==="Claws");
  rollStrike(battle,moon,enemy,claws,{map},()=>.5);
  assert.equal(attacksLeft(battle,moon),1,"the second strike of the Attack action remains");
  rollStrike(battle,moon,enemy,bite,{map},()=>.5);
  assert.throws(()=>rollStrike(battle,moon,enemy,bite,{map},()=>.5),/used its attacks/);
}

{
  const owner=hero("Artificer (TCE)",4,{sheetEdits:{featureChoices:{"artificer|tce|Infusions":["homunculus servant|tce"]}}});
  const ally=hero("Fighter",4),enemy=foe({x:10,y:2});
  owner.items=[{name:"Quartz",reference:"dmg|quartz",quantity:1},{name:"Pearl",reference:"dmg|pearl",quantity:2}];
  Object.assign(ally,{x:6,y:2,hp:10});
  const map={key:"workshop",module:"training",cols:20,rows:20,cells:[],regions:[]};
  const battle=newBattle();battle.actors=[owner,ally,enemy];
  assert.ok(names(owner,battle).includes("homunculus-create"));
  assert.throws(()=>useClassAction(battle,owner,"homunculus-create",{map,gem:"dmg|pearl"}),/long rest/);
  restParty(battle,true);
  assert.throws(()=>useClassAction(battle,owner,"homunculus-create",{map,gem:"dmg|quartz"}),/gem or crystal/);
  useClassAction(battle,owner,"homunculus-create",{map,gem:"dmg|pearl"});
  const servant=battle.actors.find(actor=>actor.homunculusOwner===owner.id);
  assert.equal(servant.hp,7);
  assert.equal(owner.items[1].quantity,1);
  assert.equal(servant.infusionHeart.name,"Pearl");
  assert.throws(()=>useClassAction(battle,owner,"homunculus-create",{map,gem:"dmg|pearl"}),/already active/);
  const saved=JSON.parse(JSON.stringify(commitRoomState(null,map,battle)));
  assert.equal(roomBattle(saved,map).actors.find(actor=>actor.id===servant.id).infusionHeart.name,"Pearl");
  Object.assign(servant,{x:5,y:2});
  ally.hp=10;
  owner.slots[1]={current:1,maximum:2};
  owner.spellAbility=2;
  castSpell(battle,owner,ally,{name:"Cure Wounds",key:"cure wounds",reference:"phb|cure wounds",level:1,edition:"2014"},1,{map},()=>.5);
  assert.ok(ally.hp>10);
  assert.equal(owner.slots[1].current,0);
  assert.equal(servant.reactionUsed,true);
  startInitiative(battle,()=>.5);
  assert.equal(battle.order[battle.order.indexOf(owner.id)+1],servant.id);
  assert.ok(!battle.encounterParticipants.includes(servant.id));
  endTurn(battle,()=>.5,owner);
  endTurn(battle,()=>.5,ally);
  runEnemyTurns(battle,map,()=>.5);
  assert.equal(enemy.hp,enemy.maxHp,"the servant Dodges without a command");
  assert.ok(servant.dodging);
  useClassAction(battle,owner,"homunculus-order",{order:"strike",target:enemy});
  assert.equal(battle.bonusUsed,true);
  endTurn(battle,()=>.5,owner);
  endTurn(battle,()=>.5,ally);
  runEnemyTurns(battle,map,()=>.5);
  assert.ok(enemy.hp<enemy.maxHp);
  applyDamage(battle,servant,100,"force",false,()=>.5);
  assert.equal(servant.dismissed,true);
  assert.equal(battle.markers.find(marker=>marker.name==="Homunculus heart").items[0].reference,"dmg|pearl");
}

{
  const sorcerer=hero("Sorcerer",10,{sheetEdits:{featureChoices:{"sorcerer|phb|Metamagic":["quickened spell|phb","distant spell|phb","extended spell|phb"]}}});
  const enemy=foe({x:30,y:2}),map={key:"field",cols:40,rows:10,cells:[]};
  const battle=fight(sorcerer,enemy);
  sorcerer.spellAttack=9;
  const spell={name:"Fire Bolt",key:"fire bolt",reference:"phb|fire bolt",level:0,edition:"2014"};
  const points=sorcerer.resources["sorcery-points"];
  assert.throws(()=>castSpell(battle,sorcerer,enemy,spell,0,{map},()=>.5),/range/);
  assert.equal(points.current,10);
  castSpell(battle,sorcerer,enemy,spell,0,{map,metamagic:"distant"},()=>.5);
  assert.equal(points.current,9);
  enemy.x=6;
  castSpell(battle,sorcerer,enemy,spell,0,{map,metamagic:"quickened"},()=>.5);
  assert.equal(battle.bonusUsed,true);
  assert.equal(points.current,7);
  assert.throws(()=>castSpell(battle,sorcerer,enemy,spell,0,{map,metamagic:"quickened"},()=>.5),/Metamagic/);
  assert.equal(points.current,7);
  const illusion={name:"Invisibility",key:"invisibility",reference:"phb|invisibility",level:2,edition:"2014"};
  const outside=newBattle();outside.actors=[sorcerer];
  sorcerer.slots[2]={current:1,maximum:1};
  castSpell(outside,sorcerer,sorcerer,illusion,2,{map,metamagic:"extended"},()=>.5);
  assert.equal(sorcerer.concentration.expires,7200);
}

{
  const fighter=hero("Fighter",10,{sheetEdits:{
    subclasses:{"fighter|phb":"battle master|phb"},
    featureChoices:{"fighter|phb|Maneuvers":["precision attack|phb","trip attack|phb"]},
  }});
  const target=foe({ac:18}),battle=fight(fighter,target);
  assert.deepEqual(weaponManeuvers(fighter).map(entry=>entry.id),["precision","trip"]);
  assert.equal(fighter.resources["superiority-dice"].current,5);
  const first=rollStrike(battle,fighter,target,fighter.attacks[0],{maneuver:"precision"},sequence(.45,.8,.5));
  assert.equal(first.hit,true);
  assert.equal(first.critical,false);
  assert.equal(fighter.resources["superiority-dice"].current,4);
  rollStrike(battle,fighter,target,fighter.attacks[0],{maneuver:"trip"},sequence(.9,.5,.6,0));
  assert.equal(target.prone,true);
  assert.equal(fighter.resources["superiority-dice"].current,3);
}
{
  const sorcerer=hero("Sorcerer",5,{sheetEdits:{featureChoices:{"sorcerer|phb|Metamagic":["subtle spell|phb"]}}});
  sorcerer.spellAttack=8;
  const counter={name:"Counterspell",key:"counterspell",reference:"phb|counterspell",edition:"2014",level:3};
  const enemy=foe({slots:{3:{current:1,maximum:1}},spells:[counter],reactions:[{reference:counter.reference}]});
  const battle=fight(sorcerer,enemy),map={key:"field",cols:12,rows:12,cells:[]};
  const firebolt={name:"Fire Bolt",key:"fire bolt",reference:"phb|fire bolt",edition:"2014",level:0,components:{v:true,s:true}};
  castSpell(battle,sorcerer,enemy,firebolt,0,{map,metamagic:"subtle"},()=>.5);
  assert.equal(enemy.slots[3].current,1);
  assert.ok(enemy.hp<enemy.maxHp);
  assert.equal(sorcerer.resources["sorcery-points"].current,4);
}
{
  const actor=hero("Fighter",5),enemy=foe({ac:20}),battle=fight(actor,enemy);
  actor.inspiration={id:"inspire-attack",faces:6,expires:900};
  const command=createInspirationReplay(actor.id,(state,random)=>rollStrike(state,state.actors[0],state.actors[1],axe,{},random),sequence(.5,.9,.5));
  assert.equal(command.inspect(battle).offer.kept,11);
  assert.equal(battle.attacksMade,0);
  assert.equal(enemy.hp,enemy.maxHp);
  assert.ok(actor.inspiration);
  command.answer(true);
  assert.equal(command.commit(battle).hit,true);
  assert.equal(actor.inspiration,undefined);
  assert.equal(battle.attacksMade,1);
  assert.equal(battle.actionEvents.at(-1).rolls[0].kept,11);
}
{
  const actor=hero("Rogue",5),enemy=foe(),battle=fight(actor,enemy);
  actor.hp=0;actor.inspiration={id:"inspire-death",faces:6,expires:900};
  const command=createInspirationReplay(actor.id,(state,random)=>deathSave(state,state.actors[0],random),sequence(.25,.99));
  assert.equal(command.inspect(battle).offer.kept,6);
  assert.equal(actor.successes,0);
  assert.equal(battle.deathRolled,false);
  command.answer(true);
  assert.equal(command.commit(battle).total,12);
  assert.equal(actor.successes,1);
  assert.equal(actor.failures,0);
  assert.equal(battle.deathRolled,true);
}
{
  const sorcerer=hero("Sorcerer",17,{sheetEdits:{
    featureChoices:{"sorcerer|phb|Metamagic":["heightened spell|phb","careful spell|phb","twinned spell|phb","seeking spell|tce"]},
  }});
  sorcerer.spellAttack=8;sorcerer.spellDC=15;sorcerer.spellAbility=3;
  const map={key:"field",cols:30,rows:20,cells:[]};
  const enemy=foe({x:7,y:2,ac:20,creatureType:"humanoid"});
  const ally=foe({side:"party",x:8,y:2,hp:5,maxHp:100});
  const other=foe({side:"party",x:7,y:3,hp:50,maxHp:100});
  const battle=newBattle();battle.actors=[sorcerer,enemy,ally,other];
  sorcerer.slots={1:{current:2,maximum:2},2:{current:2,maximum:2},3:{current:2,maximum:2}};
  const spell=(key,level)=>({name:key,key,reference:"phb|"+key,edition:"2014",level});
  assert.throws(()=>castSpell(battle,sorcerer,enemy,spell("hold person",2),2,{map,metamagic:"twinned",targets:[enemy]},()=>.5),/two different/);
  assert.equal(sorcerer.slots[2].current,2);
  castSpell(battle,sorcerer,enemy,spell("hold person",2),2,{map,metamagic:"heightened"},sequence(.95,0));
  assert.ok(condition(enemy,"Paralyzed"));
  condition(enemy,"Paralyzed").expires=0;
  advanceTime(battle,6);
  ally.x=3;other.x=2;
  castSpell(battle,sorcerer,ally,spell("cure wounds",1),1,{map,metamagic:"twinned",targets:[other]},()=>.5);
  assert.ok(ally.hp>5 && other.hp>50);
  assert.equal(sorcerer.slots[1].current,1);
  ally.x=8;ally.hp=100;enemy.hp=100;
  castSpell(battle,sorcerer,null,spell("fireball",3),3,{map,square:{x:7,y:2},metamagic:"careful",carefulTargets:[ally.id]},()=>.1);
  assert.equal(100-ally.hp,Math.floor((100-enemy.hp)/2));
  const points=sorcerer.resources["sorcery-points"],before=points.current;
  castSpell(battle,sorcerer,enemy,spell("fire bolt",0),0,{map,metamagic:"seeking"},sequence(0,.95,.5));
  assert.equal(points.current,before-2);
  castSpell(battle,sorcerer,enemy,spell("fire bolt",0),0,{map,metamagic:"seeking"},()=>.95);
  assert.equal(points.current,before-2);
}
{
  const sorcerer=hero("Sorcerer",5,{sheetEdits:{featureChoices:{"sorcerer|phb|Metamagic":["transmuted spell|tce"]}}});
  sorcerer.spellAttack=8;
  const enemy=foe({immune:["fire"]}),battle=fight(sorcerer,enemy);
  const spell={name:"Fire Bolt",key:"fire bolt",reference:"phb|fire bolt",edition:"2014",level:0};
  assert.throws(()=>castSpell(battle,sorcerer,enemy,spell,0,{metamagic:"transmuted",transmuteType:"force"},()=>.95),/new damage type/);
  assert.equal(battle.action,null);
  castSpell(battle,sorcerer,enemy,spell,0,{metamagic:"transmuted",transmuteType:"cold"},()=>.95);
  assert.ok(enemy.hp<enemy.maxHp);
}
{
  const wizard=hero("Wizard",14,{sheetEdits:{subclasses:{"wizard|phb":"bladesinging|tce"}}},dull);
  const enemy=foe(),battle=fight(wizard,enemy);
  useClassAction(battle,wizard,"bladesong");
  wizard.songDefenseArmed=true;
  wizard.slots={1:{current:1,maximum:1},2:{current:1,maximum:1}};
  assert.equal(applyDamage(battle,wizard,7,"force",false,()=>.5).damage,0);
  assert.equal(wizard.slots[1].current,1);
  assert.equal(wizard.slots[2].current,0);
  const hp=enemy.hp;
  rollStrike(battle,wizard,enemy,dull,{},()=>.5);
  assert.equal(hp-enemy.hp,9);
}
{
  const monk=hero("Monk",17,{sheetEdits:{subclasses:{"monk|phb":"way of the astral self|tce"}}});
  const enemy=foe(),battle=fight(monk,enemy);
  const initialAC=armorClass(monk);
  useClassAction(battle,monk,"astral-awaken");
  assert.equal(monk.resources.ki.current,12);
  assert.equal(armorClass(monk),initialAC+2);
  const arms={name:"Astral Arms",bonus:9,damage:"1d10+2",type:"force",reach:10};
  for (let step=0;step<3;step++) rollStrike(battle,monk,enemy,arms,{},()=>.5);
  assert.equal(enemy.maxHp-enemy.hp,30);
  assert.throws(()=>rollStrike(battle,monk,enemy,arms,{},()=>.5),/used its attacks/);
  monk.deflectEnergyArmed=true;
  assert.equal(applyDamage(battle,monk,10,"force",false,()=>.5).damage,2);
  assert.equal(applyDamage(battle,monk,10,"force",false,()=>.5).damage,10);
}
{
  const rogue=hero("Rogue",5,{sheetEdits:{subclasses:{"rogue|phb":"swashbuckler|xge"}}});
  const enemy=foe(),battle=fight(rogue,enemy),rapier={name:"Rapier",finesse:true};
  assert.equal(rogue.initiativeRoll,114);
  assert.equal(sneakAttackStatus(battle,rogue,enemy,rapier).eligible,true);
  battle.actors.push(foe({x:2,y:3}));
  assert.equal(sneakAttackStatus(battle,rogue,enemy,rapier).eligible,false);
}

{
  const heroActor=hero("Wizard",5),enemy=foe({initiative:200,attacks:[{name:"Slam",bonus:20,damage:"4",type:"bludgeoning",reach:5}]});
  heroActor.ac=2;
  heroActor.inspiration={id:"enemy-save",faces:6,expires:900};
  heroActor.concentration={name:"Blur",expires:900};
  const battle=fight(heroActor,enemy),map={key:"field",cols:12,rows:12,cells:[]};
  battle.controllers={[heroActor.id]:"owner"};
  advanceEnemyInspiration(battle,map,{now:100,seed:1});
  assert.equal(battle.enemyInspiration.offer.actorId,heroActor.id);
  assert.equal(heroActor.hp,heroActor.maxHp,"no damage is committed ahead of the save choice");
  const restored=JSON.parse(JSON.stringify(battle));
  advanceEnemyInspiration(restored,map,{now:110,answer:true});
  assert.equal(restored.enemyInspiration,undefined);
  assert.equal(restored.actors[0].hp,heroActor.maxHp-4);
  assert.equal(restored.actors[0].inspiration,undefined);
  const expired=JSON.parse(JSON.stringify(battle));
  advanceEnemyInspiration(expired,map,{now:expired.enemyInspiration.deadline+1});
  assert.equal(expired.enemyInspiration,undefined);
  assert.equal(expired.actors[0].inspiration.id,"enemy-save");
}
{
  const fighter=hero("Fighter",10,{sheetEdits:{subclasses:{"fighter|phb":"battle master|phb"},
    featureChoices:{"fighter|phb|Maneuvers":["pushing attack|phb","menacing attack|phb","goading attack|phb","rally|phb"]}}});
  const enemy=foe({x:3,y:2});
  const ally=hero("Rogue",3);ally.x=2;ally.y=3;
  const battlefield={key:"field",cols:12,rows:12,cells:[]};
  let battle=fight(fighter,enemy,ally);
  useClassAction(battle,fighter,"rally",{target:ally,map:battlefield},()=>.5);
  assert.equal(ally.tempHp,9);
  rollStrike(battle,fighter,enemy,axe,{maneuver:"pushing",map:battlefield},sequence(.9,.5,.5,0));
  assert.equal(enemy.x,6);
  enemy.x=3;
  battle=fight(fighter,enemy,ally);
  rollStrike(battle,fighter,enemy,axe,{maneuver:"menacing",map:battlefield},sequence(.9,.5,.5,0));
  assert.equal(condition(enemy,"Frightened").source,fighter.id);
  battle=fight(fighter,enemy,ally);
  enemy.conditions=[];
  rollStrike(battle,fighter,enemy,axe,{maneuver:"goading",map:battlefield},sequence(.9,.5,.5,0));
  assert.equal(attackMode(battle,enemy,ally,{map:battlefield},false,5).disadvantage,true);
  assert.equal(attackMode(battle,enemy,fighter,{map:battlefield},false,5).disadvantage,false);
}

{
  const sorcerer=hero("Sorcerer",5,{sheetEdits:{featureChoices:{"sorcerer|phb|Metamagic":["empowered spell|phb","transmuted spell|tce"]}}});
  const enemy=foe({x:6,immune:["fire"]}),battle=fight(sorcerer,enemy);
  sorcerer.spellAttack=8;
  const spell={name:"Fire Bolt",key:"fire bolt",reference:"phb|fire bolt",edition:"2014",level:0};
  const cast=createInspirationReplay(sorcerer.id,(state,random)=>castSpell(state,state.actors[0],state.actors[1],spell,0,
    {metamagic:"transmuted",transmuteType:"cold",empoweredExtra:true},random),sequence(.9,0,.4,.9));
  const offered=cast.inspect(battle).offer;
  assert.equal(offered.kind,"empowered");
  assert.deepEqual(offered.dice.map(die=>die.value),[1,5]);
  assert.equal(enemy.hp,enemy.maxHp);
  assert.equal(sorcerer.resources["sorcery-points"].current,5);
  cast.answer([0]);
  cast.commit(battle);
  assert.equal(enemy.maxHp-enemy.hp,15);
  assert.equal(sorcerer.resources["sorcery-points"].current,3);
}
{
  const monk=hero("Monk",6,{sheetEdits:{subclasses:{"monk|phb":"way of the open hand|phb"}}},{name:"Unarmed Strike",unarmed:true,bonus:9,damage:"1d6+2",type:"bludgeoning"});
  const enemy=foe(),battle=fight(monk,enemy),map={key:"field",cols:12,rows:12,cells:[]};
  const fist=monk.attacks[0];
  rollStrike(battle,monk,enemy,fist,{map},()=>.5);
  useClassAction(battle,monk,"flurry");
  rollStrike(battle,monk,enemy,fist,{map,bonusStrike:true,openHand:"prone"},sequence(.9,.5,0));
  assert.ok(enemy.prone);
  rollStrike(battle,monk,enemy,fist,{map,bonusStrike:true,openHand:"reactions"},()=>.8);
  assert.ok(condition(enemy,"Open Hand Technique")?.mods.noReactions);
  const exploration=newBattle();exploration.actors=[monk];monk.hp=20;
  useClassAction(exploration,monk,"wholeness");
  assert.equal(monk.hp,38);
  assert.throws(()=>useClassAction(exploration,monk,"wholeness"),/Not enough/);
}
{
  const defender=hero("Fighter",5,{sheetEdits:{subclasses:{"fighter|phb":"battle master|phb"},
    featureChoices:{"fighter|phb|Maneuvers":["parry|phb","riposte|phb","brace|tce"]}}});
  defender.ac=16;
  const foeWeapon={name:"Slam",bonus:10,damage:"12",type:"bludgeoning",reach:5};
  const enemy=foe({x:3,initiative:250,attacks:[foeWeapon]});
  const map={key:"field",cols:12,rows:12,cells:[]};
  const battle=fight(defender,enemy),pool=defender.resources["superiority-dice"];
  const passiveIds=buildActionBar(defender,battle,[]).map(entry=>entry.id);
  assert.ok(passiveIds.includes("passive:maneuver-parry")&&passiveIds.includes("passive:maneuver-riposte")&&passiveIds.includes("passive:maneuver-brace"));
  defender.maneuverReactions={parry:true,riposte:true,brace:true};
  rollStrike(battle,enemy,defender,foeWeapon,{map},sequence(.6,.5));
  assert.equal(defender.hp,55,"Parry rolls d8 + 2 Dexterity and absorbs 7 damage");
  assert.equal(pool.current,3);
  assert.equal(defender.reactionUsed,true);

  const riposte=fight(defender,enemy);
  defender.reactionUsed=false;
  const enemyHp=enemy.hp;
  rollStrike(riposte,enemy,defender,foeWeapon,{map},sequence(0,.9,.5,.5));
  assert.equal(enemyHp-enemy.hp,15,"Riposte applies weapon damage plus a superiority die");
  assert.equal(pool.current,2);
  assert.equal(riposte.actionEvents.at(-1).action,"Greataxe");
  rollStrike(fight(defender,enemy),enemy,defender,{...foeWeapon,normalRange:30},{map},()=>.7);
  assert.equal(pool.current,2,"a ranged attack does not trigger Parry");

  enemy.x=5;
  defender.reactionUsed=false;
  const brace=fight(defender,enemy);
  const before=enemy.hp;
  const step=createInspirationReplay(defender.id,(state)=>moveToken(state,state.actors[1],3,2,map),sequence(.9,.5,.5));
  step.commit(brace);
  assert.equal(before-enemy.hp,15);
  assert.equal(pool.current,1);
  assert.equal(defender.reactionUsed,true);
  assert.equal(enemy.x,3);
  moveToken(brace,enemy,3,3,map);
  assert.equal(pool.current,1,"moving within reach does not trigger Brace again");
}

{
  const caster=hero("Wizard",5),recipient=hero("Fighter",4),other=foe({x:9,y:9});
  recipient.x=3;
  caster.spellDC=16;
  caster.slots[3]={current:1,maximum:1};
  recipient.inspiration={id:"other-player",faces:8,expires:600};
  recipient.creatureType="humanoid";
  const map={key:"shared",module:"training",cols:12,rows:12,cells:[],regions:[]};
  const battle=fight(caster,recipient,other);
  battle.controllers={[caster.id]:"caster-seat",[recipient.id]:"recipient-seat"};
  const recipe=playerRollRecipe("spell",caster,null,{
    spell:{name:"Fireball",key:"fireball",reference:"phb|fireball",edition:"2014",level:3},slot:3,
  },{map,square:{x:6,y:2}});
  assert.equal(startPlayerInspiration(battle,map,recipe,{now:100,seed:1}),false);
  assert.equal(battle.playerInspiration.offer.actorId,recipient.id);
  assert.equal(caster.slots[3].current,1,"the spell has not spent a slot before the reply");
  assert.equal(recipient.hp,recipient.maxHp);
  assert.throws(()=>answerPlayerInspiration(battle,map,{now:101,answer:true,seat:"caster-seat"}),/another player/);
  const restored=roomBattle(JSON.parse(JSON.stringify(commitRoomState(null,map,battle))),map);
  assert.equal(answerPlayerInspiration(restored,map,{now:102,answer:true,seat:"recipient-seat"}),true);
  assert.equal(restored.actors[0].slots[3].current,0);
  assert.equal(restored.actors[1].inspiration,undefined);
  assert.equal(restored.playerInspiration,undefined);
  assert.equal(answerPlayerInspiration(restored,map,{now:103,answer:true,seat:"recipient-seat"}),false);
  assert.equal(answerPlayerInspiration(battle,map,{now:battle.playerInspiration.deadline}),true);
  assert.equal(recipient.inspiration.id,"other-player","timing out keeps the die");
}
console.log('class abilities ok');
