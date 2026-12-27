// Subclass features and stat block traits that the combat engine applies.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadRules} from '../dist/rules-library.mjs';
import {loadCharacterRules} from '../dist/character-rules.mjs';
import {partyActor} from '../dist/encounters.mjs';
import {classActions,restParty,useClassAction} from '../dist/class-actions.mjs';
import {addCondition,applyDamage,attacksLeft,castSpell,condition,endTurn,heal,makeActor,moveToken,newBattle,rollStrike,savingThrow,startInitiative} from '../dist/combat.mjs';
import {builtinRule} from '../dist/spell-library/index.mjs';

globalThis.fetch=async path=>new Response(await readFile(new URL('../dist/'+path,import.meta.url)));
await Promise.all([loadRules(),loadCharacterRules()]);

const scores={STR:16,DEX:14,CON:14,INT:16,WIS:16,CHA:16};
function sheet(characterClass,level,extra={}) {
  return {id:crypto.randomUUID(),name:characterClass,characterClass,level,species:'Human',hp:60,maxHp:60,ac:15,speed:'30',
    abilities:Object.entries(scores).map(([abbr,score])=>({abbr,score,modifier:Math.floor((score-10)/2),save:null})),
    skills:[],spells:[],items:[],attacks:[],spellSlots:{},...extra};
}
const axe={name:'Greataxe',bonus:5,damage:'1d12+3',type:'slashing',reach:5};
function hero(characterClass,level,extra={}) {
  const actor=partyActor(sheet(characterClass,level,extra));
  Object.assign(actor,{x:2,y:2,initiative:100,attacks:[axe]});
  return actor;
}
const foe=(extra={})=>makeActor({name:'Foe',x:3,y:2,hp:1000,maxHp:1000,ac:5,initiative:-5,...extra});
function fight(...actors) {
  const battle=newBattle();battle.actors=actors;startInitiative(battle,()=>.5);return battle;
}
const map={cols:12,rows:12,size:70,offsetX:0,offsetY:0,width:840,height:840,key:'test',module:'training',regions:[]};
const logged=(battle,text)=>battle.log.some(line=>JSON.stringify(line).includes(text));
// A d20 face, as the number the random source has to give.
const face=n=>()=>(n-1)/20+.001;

// Champion: 19 is a critical hit at 3rd level, 18 at 15th, and a Survivor heals as the turn starts.
for (const [level,roll,critical] of [[2,19,false],[3,19,true],[3,18,false],[15,18,true]]) {
  const fighter=hero('Fighter (Champion)',level),target=foe(),battle=fight(fighter,target);
  assert.equal(rollStrike(battle,fighter,target,axe,{},face(roll)).critical,critical,'Champion '+level+' rolling '+roll);
}
{
  const fighter=hero('Fighter (Champion)',18),target=foe({initiative:200}),battle=fight(fighter,target);
  fighter.hp=10;
  endTurn(battle,()=>.5,target);
  assert.equal(fighter.hp,17,'5 + Constitution');
}

// Divine Strike lands once a turn, in the domain's damage.
{
  const cleric=hero('Cleric (Life Domain)',8),target=foe(),battle=fight(cleric,target);
  rollStrike(battle,cleric,target,axe,{},face(10));
  assert.ok(logged(battle,'Divine Strike'));
}

// Life: Disciple of Life adds to healing, the cleric is healed for helping, and Preserve Life stops at half.
{
  const cleric=hero('Cleric (Life Domain)',6,{spellSlots:{1:{current:4,maximum:4}}});
  const friend=hero('Fighter',3);Object.assign(friend,{x:3,y:2,hp:1,maxHp:60});
  cleric.hp=20;
  const battle=fight(cleric,friend,foe({x:9,y:9}));
  const cure=builtinRule('phb|cure wounds');
  castSpell(battle,cleric,friend,{...cure,key:'cure wounds',prepared:true},1,{map},()=>0);
  assert.equal(friend.hp,1+1+3+3,'1d8 + Wisdom + 2 + spell level');
  assert.equal(cleric.hp,23,'Blessed Healer');
  battle.action=null;friend.hp=1;
  useClassAction(battle,cleric,'preserve-life',{map});
  assert.equal(friend.hp,30,'up to half');
}

// Paladin auras keep fear and charm off those nearby; a Mindless Rage does it for the barbarian.
{
  const paladin=hero('Paladin (Oath of Devotion)',10),friend=hero('Fighter',3);Object.assign(friend,{x:3,y:2});
  const battle=fight(paladin,friend,foe({x:9,y:9}));
  addCondition(battle,friend,'Frightened',60);
  addCondition(battle,friend,'Charmed',60);
  assert.ok(!condition(friend,'Frightened') && !condition(friend,'Charmed'));
  friend.x=9;
  addCondition(battle,friend,'Frightened',60);
  assert.ok(condition(friend,'Frightened'),'out of the aura');
  const berserker=hero('Barbarian (Path of the Berserker)',6),target=foe(),second=fight(berserker,target);
  assert.ok(!classActions(berserker,second).some(entry=>entry.id==='frenzy'),'no frenzy before the rage');
  useClassAction(second,berserker,'rage');
  addCondition(second,berserker,'Frightened',60);
  assert.ok(!condition(berserker,'Frightened'));
  assert.ok(classActions(berserker,second).some(entry=>entry.id==='frenzy'));
}

// Vow of Enmity and Sacred Weapon.
{
  const paladin=hero('Paladin (Oath of Vengeance)',3),target=foe({ac:30}),battle=fight(paladin,target);
  useClassAction(battle,paladin,'vow-of-enmity',{target,map});
  assert.equal(paladin.resources.channelDivinity.current,0);
  let rolls=0;
  rollStrike(battle,paladin,target,axe,{},()=>{rolls++;return .5;});
  assert.ok(rolls>=2,'advantage rolls two dice');
  const devoted=hero('Paladin (Oath of Devotion)',3),other=foe({ac:17}),second=fight(devoted,other);
  useClassAction(second,devoted,'sacred-weapon',{map});
  second.action=null;
  assert.equal(rollStrike(second,devoted,other,axe,{},face(9)).hit,true,'9 + 5 + 3 Charisma');
}

// Zealot Divine Fury, Bear totem resistance and Fiend temporary hit points.
{
  const zealot=hero('Barbarian (Path of the Zealot)',5),target=foe(),battle=fight(zealot,target);
  useClassAction(battle,zealot,'rage');
  rollStrike(battle,zealot,target,axe,{},face(10));
  assert.ok(logged(battle,'Divine Fury'));
  const bear=hero('Barbarian (Path of the Totem Warrior)',3,{sheetEdits:{featureChoices:{'totem-spirit|choice':['bear']}}});
  assert.ok(bear.classRules.traits.includes('Totem Spirit: Bear'),'the pick is recorded');
  const den=fight(bear,foe());
  useClassAction(den,bear,'rage');
  const before=bear.hp;
  applyDamage(den,bear,10,'fire');
  assert.equal(before-bear.hp,5);
  const fiend=hero('Warlock (The Fiend)',3),weak=foe({hp:1,maxHp:1}),pit=fight(fiend,weak,foe({x:9,y:9}));
  rollStrike(pit,fiend,weak,axe,{},face(10));
  assert.equal(fiend.tempHp,6,'Charisma + warlock level');
}

// War Domain: Guided Strike turns a near miss, and War Priest gives a bonus attack.
{
  const priest=hero('Cleric (War Domain)',2),target=foe({ac:20}),battle=fight(priest,target);
  useClassAction(battle,priest,'guided-strike');
  assert.equal(rollStrike(battle,priest,target,axe,{},face(8)).hit,true);
  assert.equal(priest.resources.channelDivinity.current,0);
  assert.equal(priest.resources.warPriest.current,3);
  rollStrike(battle,priest,target,axe,{bonusStrike:true,classStrike:'war-priest'},face(8));
  assert.equal(priest.resources.warPriest.current,2);
  assert.equal(battle.bonusUsed,true);
}

// Evocation: allies are sculpted out, and a saved-against cantrip still does half.
{
  const wizard=hero('Wizard (School of Evocation)',5,{spellSlots:{3:{current:2,maximum:2}}});
  const friend=hero('Fighter',3);Object.assign(friend,{x:6,y:6});
  const target=foe({x:7,y:6}),battle=fight(wizard,friend,target);
  const fireball=builtinRule('phb|fireball');
  castSpell(battle,wizard,null,{...fireball,key:'fireball',school:'V',prepared:true},3,{map,square:{x:6,y:6}},()=>.5);
  assert.equal(friend.hp,friend.maxHp);
  assert.ok(target.hp<1000);
}

// The same bonuses with the spells as a sheet carries them, school and all left to the catalog.
{
  const owned=(characterClass,level,spell,rank,extra={})=>{
    const caster=hero(characterClass,level,{spells:[{name:spell,level:rank,prepared:true,source:'PHB'}],
      spellSlots:rank ? {[rank]:{current:2,maximum:2}} : {},...extra});
    return [caster,caster.spells.find(entry=>entry.name===spell)];
  };
  const hurt=(characterClass,level,spell,rank,options,extra,stats)=>{
    const [caster,owns]=owned(characterClass,level,spell,rank,extra);
    const target=foe({x:7,y:6,...stats}),battle=fight(caster,target);
    assert.ok(owns,characterClass+' has '+spell);
    castSpell(battle,caster,options.square ? null : target,owns,rank,{map,...options},()=>.5);
    return 1000-target.hp;
  };
  const at={square:{x:7,y:6}};
  assert.equal(hurt('Wizard (School of Evocation)',10,'Fireball',3,at)-hurt('Wizard (School of Divination)',10,'Fireball',3,at),3,
    'Empowered Evocation adds Intelligence');
  const nimble={saves:{dex:30}};
  assert.ok(hurt('Wizard (School of Evocation)',6,'Sacred Flame',0,{},{},nimble)>0,'Potent Cantrip: a made save still hurts');
  assert.equal(hurt('Wizard (School of Divination)',6,'Sacred Flame',0,{},{},nimble),0);
  const dragon={sheetEdits:{featureChoices:{'dragon-ancestor|choice':['fire']}}};
  assert.equal(hurt('Sorcerer (Draconic Bloodline)',6,'Fireball',3,at,dragon)-hurt('Sorcerer (Wild Magic)',6,'Fireball',3,at),3,
    'Elemental Affinity adds Charisma');
}

// Abjuration: the ward soaks damage first, and a long rest clears it.
{
  const wizard=hero('Wizard (School of Abjuration)',4,{spellSlots:{1:{current:4,maximum:4}}});
  const battle=fight(wizard,foe({x:9,y:9}));
  const armour=builtinRule('phb|mage armor');
  castSpell(battle,wizard,wizard,{...armour,key:'mage armor',school:'A',prepared:true},1,{map});
  assert.equal(wizard.arcaneWard,11,'2 × level + Intelligence');
  const before=wizard.hp;
  applyDamage(battle,wizard,15,'fire');
  assert.equal(before-wizard.hp,4);
  battle.round=0;
  restParty(battle,true);
  assert.equal(wizard.arcaneWard,undefined);
}

// ── Monsters ──
const beast=(traits,extra={})=>foe({traits,trait:traits,side:'hostile',...extra});
{
  // Parry turns aside the blow it can, once a round.
  const fighter=hero('Fighter',3),noble=beast([],{ac:10,reactionList:[{name:'Parry',entries:['The noble adds 2 to its AC against one melee attack that would hit it.']}]});
  const battle=fight(fighter,noble);
  assert.equal(rollStrike(battle,fighter,noble,axe,{},face(6)).hit,false,'11 against 10 + 2');
  assert.equal(noble.reactionUsed,true);
}
{
  // Split: a slashed pudding becomes two.
  const pudding=beast([],{creatureSize:'L',hp:40,maxHp:40,reactionList:[{name:'Split',entries:['When a pudding that is Medium or larger is subjected to lightning or slashing damage, it splits into two new puddings if it has at least 10 hit points.']}]});
  const fighter=hero('Fighter',3),battle=fight(fighter,pudding);
  applyDamage(battle,pudding,10,'slashing',false,Math.random,fighter,{map});
  const halves=battle.actors.filter(actor=>actor.side==='hostile');
  assert.equal(halves.length,2);
  assert.deepEqual(halves.map(actor=>[actor.hp,actor.creatureSize]),[[15,'M'],[15,'M']]);
  assert.ok(battle.order.includes(halves[1].id));
}
{
  // Pounce: a long run puts the target down.
  const claw={name:'Claw',bonus:10,damage:'1d4',type:'slashing',reach:5};
  const panther=beast([{name:'Pounce',entries:['If the panther moves at least 20 feet straight toward a creature and then hits it with a claw attack on the same turn, that target must succeed on a {@dc 12} Strength saving throw or be knocked {@condition prone}.']}],{x:9,y:2,attacks:[claw],initiative:200});
  const fighter=hero('Fighter',3),battle=fight(fighter,panther);
  panther.turnStart={x:9,y:2};panther.x=3;
  rollStrike(battle,panther,fighter,claw,{},face(5));   // low enough to fail the save
  assert.equal(fighter.prone,true);
}
{
  // Sneak attack needs an ally or advantage; a swarm bites half as hard once thinned, and cannot heal.
  const sneak=[{name:'Sneak Attack (1/Turn)',entries:['The spy deals an extra 7 ({@damage 2d6}) damage once per turn when it hits a target with a weapon attack and has advantage on the attack roll, or when the target is within 5 feet of an ally.']}];
  const spy=beast(sneak,{initiative:200}),fighter=hero('Fighter',3),friend=beast([],{x:2,y:3});
  const battle=fight(fighter,spy,friend);
  rollStrike(battle,spy,fighter,{name:'Blade',bonus:10,damage:'1d4',type:'piercing'},{},face(10));
  assert.ok(logged(battle,'Sneak Attack (1/Turn)'));
  const swarm=beast([{name:'Swarm'}],{hp:5,maxHp:40});
  assert.equal(heal(swarm,10),0);
}
{
  // Absorption heals, Relentless holds on once, and advantage follows a Reckless creature both ways.
  const shambler=beast([{name:'Lightning Absorption'}],{hp:10,maxHp:30});
  const battle=fight(hero('Fighter',3),shambler);
  applyDamage(battle,shambler,8,'lightning');
  assert.equal(shambler.hp,18);
  const boar=beast([{name:'Relentless',entries:['If the boar takes 7 damage or less that would reduce it to 0 hit points, it is reduced to 1 hit point instead.']}],{hp:5,maxHp:11});
  battle.actors.push(boar);
  applyDamage(battle,boar,6,'slashing');
  assert.equal(boar.hp,1);
  applyDamage(battle,boar,6,'slashing');
  assert.equal(boar.hp,0);
}
