import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadRules} from '../dist/rules-library.mjs';
import {enrichCharacter,loadCharacterRules} from '../dist/character-rules.mjs';
import {partyActor} from '../dist/encounters.mjs';
import {armReaction} from '../dist/reactions.mjs';
import {attackVisual} from '../dist/attack-visuals.mjs';
import {castSpell,makeActor,newBattle,startInitiative,rollStrike} from '../dist/combat.mjs';
import {blankItem,itemProblems,itemToAttack,itemToSheetEntry} from '../dist/homebrew-schema.mjs';
import {listHomebrew} from '../dist/homebrew-store.mjs';
import {carriedLights,syncItemSpells} from '../dist/weapon-effects.mjs';
import {itemLightPolygon} from '../dist/dynamic-fog.mjs';

globalThis.fetch = async path => new Response(await readFile(new URL('../dist/'+path,import.meta.url)));
await Promise.all([loadRules(),loadCharacterRules()]);
const sheet = {
  id:'azuros',name:'Azuros Svane',characterClass:'Monk',level:5,ac:16,hp:30,maxHp:30,speed:'40',
  abilities:['STR','DEX','CON','INT','WIS','CHA'].map((abbr,i)=>({abbr,score:[12,18,14,10,14,10][i]})),
  spells:[],items:[],skills:[],attacks:[
    {name:'Shortsword',autoWeapon:true},
    {name:'Quarterstaff',autoWeapon:true},
    {name:'Longsword',autoWeapon:true},
    {name:'Naginata',bonus:4,damage:'1d10+1 slashing'},
  ],
};
const up = enrichCharacter(sheet);
assert.deepEqual(up.attacks.slice(0,3).map(a=>[a.bonus,a.damage]),[
  [7,'1d6+4 piercing'],[7,'1d6+4 bludgeoning'],[1,'1d8+1 slashing'],
]);
assert.equal(enrichCharacter({...sheet,sheetEdits:{scores:{dex:20}}}).attacks[0].bonus,8);
const fighter = enrichCharacter({...sheet,characterClass:'Fighter',level:1});
assert.equal(fighter.attacks[1].bonus,3);
const actor = partyActor(sheet);
assert.ok(actor.attacks[0].monkWeapon);
assert.ok(actor.attacks[1].monkWeapon);
assert.equal(actor.attacks[1].finesse,false);
assert.equal(actor.attacks[3].reach,10);

const item = {...blankItem('Storm Edge','weapon'),baseWeapon:'Shortsword',enhancement:2,
  damageRiders:[{formula:'1d6',type:'thunder'}],animation:'special:flame-blade',
  spellGrants:[{reference:'phb|cure wounds',uses:1,rest:'short',ability:'wis'}],
  light:{radius:20,color:'#ffbb66'},
};
assert.deepEqual(itemProblems(item),[]);
assert.ok(itemProblems({...item,enhancement:9}).length);
assert.ok(itemProblems({...item,damageRiders:[{formula:'1d6',natural:30}]}).length);
assert.ok(itemProblems({...item,spellGrants:[item.spellGrants[0],item.spellGrants[0]]}).length);
assert.ok(listHomebrew('items').some(entry=>entry.name==='Vernal Bloom'));
assert.ok(listHomebrew('items').some(entry=>entry.name==='Hestia’s Fury'));
assert.ok(listHomebrew('items').some(entry=>entry.name==='Thunder Sword'));
const stormSheet = {...sheet,attacks:[itemToAttack(item)],items:[itemToSheetEntry(item)]};
const storm = partyActor(stormSheet);
assert.equal(storm.attacks[0].bonus,9);
assert.equal(storm.attacks[0].damage,'1d6+6');
assert.equal(storm.attacks[0].magical,true);
assert.match(attackVisual(storm.attacks[0],{x:0,y:0},{x:1,y:0},5).visual.url,/flame-blade/);
assert.deepEqual(attackVisual({...storm.attacks[0],animation:'none'},{x:0,y:0},{x:1,y:0},5),{});
assert.deepEqual(carriedLights(storm),[item.light]);

function strike(source,index,natural,defender={}) {
  const attacker = {...structuredClone(source),x:1,y:1,initiative:10};
  const target = makeActor({name:'Target',x:2,y:1,ac:10,hp:80,maxHp:80,...defender});
  const battle = {...newBattle(),actors:[attacker,target]};
  startInitiative(battle,()=>.25);
  let first = true;
  const result = rollStrike(battle,attacker,target,attacker.attacks[index],{},()=>{
    if (first) { first=false;return (natural-.5)/20; }
    return 0;
  });
  return {result,damage:80-target.hp,target};
}
assert.equal(strike(actor,3,18).damage,2);
const nineteen = strike(actor,3,19);
assert.equal(nineteen.damage,5);
assert.equal(nineteen.result.critical,false);
const twenty = strike(actor,3,20);
assert.equal(twenty.damage,9);
assert.equal(twenty.result.critical,true);
assert.equal(strike(actor,3,19,{ac:30}).damage,0);
assert.equal(strike(storm,0,11,{immune:['thunder']}).damage,7);
const savedMonk = {...actor,attacks:[{name:'Quarterstaff',bonus:4,damage:'1d6+1',type:'bludgeoning',monkWeapon:true}]};
assert.equal(strike(savedMonk,0,11).damage,5);
const archer = partyActor({...sheet,characterClass:'Fighter',level:1,attacks:[{name:'Longbow',autoWeapon:true}],
  sheetEdits:{featureChoices:{'fighter|phb|Fighting Style':['archery|phb']}}});
assert.equal(archer.attacks[0].bonus,8);
assert.equal(strike(archer,0,11,{x:3}).result.roll.total,19);
assert.equal(strike(storm,0,11,{resist:['piercing']}).damage,4);

// Extra damage is part of one hit even when the target is down.
const downed = strike(storm,0,11,{hp:0,resolveDeath:true});
assert.equal(downed.target.failures,1);
const healer = {...storm,x:1,y:1,hp:15};
const target = makeActor({id:'wounded',side:'party',x:2,y:1,name:'Wounded',hp:1,maxHp:10});
const battle = {...newBattle(),actors:[healer,target]};
const spell = healer.spells.find(entry=>entry.name==='Cure Wounds');
assert.ok(spell.castUsage.itemId);
assert.deepEqual(healer.slots,{});
castSpell(battle,healer,target,spell,0,{},()=>0);
assert.equal(target.hp,4);
assert.equal(healer.resources[spell.castUsage.resource].current,0);
assert.throws(()=>castSpell(battle,healer,target,spell,0,{},()=>0),/expended/);
healer.items = [];
assert.throws(()=>castSpell(battle,healer,target,spell,0,{},()=>0),/Cast this spell through Storm Edge/);
syncItemSpells(healer);
assert.ok(!healer.spells.includes(spell));
assert.deepEqual(carriedLights(healer),[]);
const shieldItem = {...item,spellGrants:[{reference:'phb|shield',uses:1,rest:'long',ability:'int'}]};
const wearer = partyActor({...sheet,items:[itemToSheetEntry(shieldItem)]});
const attacking = makeActor({side:'hostile',name:'Threat',x:1,y:1,initiative:20,hp:30,attacks:[{name:'Club',bonus:5,damage:'1d4+2',type:'bludgeoning'}]});
Object.assign(wearer,{x:2,y:1,initiative:0});
const fight = {...newBattle(),actors:[attacking,wearer]};
startInitiative(fight,()=>.5);
armReaction(wearer,'phb|shield');
assert.equal(rollStrike(fight,attacking,wearer,attacking.attacks[0],{},()=>.55).hit,false);
assert.equal(wearer.resources[wearer.spells[0].castUsage.resource].current,0);

const map = {key:'test',cols:10,rows:10,width:500,height:500,size:50,offsetX:0,offsetY:0};
battle.wallData={manual:true,walls:[{x1:2,y1:0,x2:2,y2:10}],doors:[]};
assert.ok(itemLightPolygon(battle,map,healer,20).every(point=>point.x <= 2.00001));
console.log('Automatic weapon formulas, Monk Dexterity, +2 homebrew, typed riders, natural 19/20, item spell charges, animations, and wall-bounded light verified.');
