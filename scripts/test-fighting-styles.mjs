import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {loadRules} from "../dist/rules-library.mjs";
import {enrichCharacter,loadCharacterRules} from "../dist/character-rules.mjs";
import {partyActor} from "../dist/encounters.mjs";
import {makeActor,newBattle,rollStrike,startInitiative} from "../dist/combat.mjs";
import {weaponProperties} from "../dist/weapon-properties.mjs";

globalThis.fetch=async path=>new Response(await readFile(new URL('../dist/'+path,import.meta.url)));
await Promise.all([loadRules(),loadCharacterRules()]);

const scores={STR:16,DEX:14,CON:14,INT:14,WIS:14,CHA:16};
const style=(id)=>id ? {featureChoices:{'fighter|phb|Fighting Style':[id]}} : {};
function sheet(extra={}) {
  return {id:crypto.randomUUID(),name:'Fighter',characterClass:'Fighter',level:1,species:'Tiefling',background:'Acolyte',
    hp:60,maxHp:60,ac:15,speed:'30',
    abilities:Object.entries(scores).map(([abbr,score])=>({abbr,score,modifier:Math.floor((score-10)/2),save:null})),
    skills:[],spells:[],items:[],attacks:[],spellSlots:{},...extra};
}
function hero(styleId,weapons) {
  const actor=partyActor(sheet({sheetEdits:style(styleId)}));
  Object.assign(actor,{x:2,y:2,initiative:100,attacks:weapons});
  return actor;
}
const foe=()=>makeActor({name:'Foe',x:3,y:2,hp:1000,maxHp:1000,ac:5,initiative:-5});
function fight(...actors) {
  const battle=newBattle();battle.actors=actors;startInitiative(battle,()=>.5);return battle;
}
const sequence=(...values)=>{let index=0;return()=>values[Math.min(index++,values.length-1)];};
const dealt=(battle,target)=>target.maxHp-target.hp;

// ---- Defense: +1 AC only while actually wearing armor and only when AC is not manually overridden.
{
  const worn=enrichCharacter(sheet({ac:15,sheetEdits:{armor:'chain-mail',...style('defense|phb')}}));
  assert.equal(worn.ac,17,'chain mail 16 + Defense 1');
  assert.equal(worn.classRules.wearingArmor,true);
  assert.ok(worn.rulesDetails.derived.includes('Fighting Style: Defense'));
  const plain=enrichCharacter(sheet({ac:15,sheetEdits:{armor:'chain-mail'}}));
  assert.equal(plain.ac,16,'without the style');
  const unarmored=enrichCharacter(sheet({ac:15,sheetEdits:{armor:'unarmored',...style('defense|phb')}}));
  const unarmoredPlain=enrichCharacter(sheet({ac:15,sheetEdits:{armor:'unarmored'}}));
  assert.equal(unarmored.ac,unarmoredPlain.ac,'Defense needs armor');
  assert.ok(!unarmored.rulesDetails.derived.includes('Fighting Style: Defense'));
  const manual=enrichCharacter(sheet({ac:15,sheetEdits:{armor:'chain-mail',ac:18,...style('defense|phb')}}));
  assert.equal(manual.ac,18,'a manual AC override is left alone');
}

// ---- Archery: +2 attack with a ranged weapon, but not with a thrown melee weapon.
{
  const bow={name:'Longbow',bonus:5,damage:'1d8+3',type:'piercing',normalRange:150,longRange:600};
  const plain=hero(null,[bow]),plainFoe=foe(),plainBattle=fight(plain,plainFoe);
  const plainRoll=rollStrike(plainBattle,plain,plainFoe,plain.attacks[0],{},sequence(.5)).roll.total;
  const archer=hero('archery|phb',[bow]),archerFoe=foe(),archerBattle=fight(archer,archerFoe);
  const archerRoll=rollStrike(archerBattle,archer,archerFoe,archer.attacks[0],{},sequence(.5)).roll.total;
  assert.equal(archerRoll,plainRoll+2,'Archery adds +2 to the ranged weapon attack');
  const thrown={name:'Handaxe (thrown)',baseName:'Handaxe',bonus:5,damage:'1d6+3',type:'slashing',normalRange:20,longRange:60};
  const thrownPlain=hero(null,[thrown]),thrownFoe=foe(),thrownBattle=fight(thrownPlain,thrownFoe);
  const thrownPlainRoll=rollStrike(thrownBattle,thrownPlain,thrownFoe,thrownPlain.attacks[0],{},sequence(.5)).roll.total;
  const thrownArcher=hero('archery|phb',[thrown]),thrownArcherFoe=foe(),thrownArcherBattle=fight(thrownArcher,thrownArcherFoe);
  const thrownArcherRoll=rollStrike(thrownArcherBattle,thrownArcher,thrownArcherFoe,thrownArcher.attacks[0],{},sequence(.5)).roll.total;
  assert.equal(thrownArcherRoll,thrownPlainRoll,'a thrown melee weapon is not a ranged weapon for Archery');
}

// ---- Dueling: +2 damage with a single one-handed melee weapon.
{
  const sword={name:'Longsword',bonus:5,damage:'1d8+3',type:'slashing',reach:5};
  const plain=hero(null,[sword]),plainFoe=foe(),plainBattle=fight(plain,plainFoe);
  rollStrike(plainBattle,plain,plainFoe,plain.attacks[0],{},sequence(.5));
  const duelist=hero('dueling|phb',[sword]),duelFoe=foe(),duelBattle=fight(duelist,duelFoe);
  rollStrike(duelBattle,duelist,duelFoe,duelist.attacks[0],{},sequence(.5));
  assert.equal(dealt(duelBattle,duelFoe),dealt(plainBattle,plainFoe)+2,'Dueling adds +2 damage');
  const twoWeapons=hero('dueling|phb',[sword,{name:'Dagger',bonus:5,damage:'1d4+3',type:'piercing',reach:5}]);
  const twoFoe=foe(),twoBattle=fight(twoWeapons,twoFoe);
  rollStrike(twoBattle,twoWeapons,twoFoe,twoWeapons.attacks[0],{},sequence(.5));
  assert.equal(dealt(twoBattle,twoFoe),dealt(plainBattle,plainFoe),'Dueling needs no other melee weapon');
  const great={name:'Greatsword',bonus:5,damage:'2d6+3',type:'slashing',reach:5};
  const greatHero=hero('dueling|phb',[great]),greatFoe=foe(),greatBattle=fight(greatHero,greatFoe);
  rollStrike(greatBattle,greatHero,greatFoe,greatHero.attacks[0],{},sequence(.5,.5,.5));
  const greatPlain=hero(null,[great]),greatPlainFoe=foe(),greatPlainBattle=fight(greatPlain,greatPlainFoe);
  rollStrike(greatPlainBattle,greatPlain,greatPlainFoe,greatPlain.attacks[0],{},sequence(.5,.5,.5));
  assert.equal(dealt(greatBattle,greatFoe),dealt(greatPlainBattle,greatPlainFoe),'Dueling does not apply to a two-handed weapon');
}

// ---- Great Weapon Fighting: reroll 1s and 2s on the weapon's damage dice.
{
  const great={name:'Greatsword',bonus:5,damage:'2d6+3',type:'slashing',reach:5};
  const plain=hero(null,[great]),plainFoe=foe(),plainBattle=fight(plain,plainFoe);
  rollStrike(plainBattle,plain,plainFoe,plain.attacks[0],{},sequence(.5,.1,.5));
  const fighter=hero('great weapon fighting|phb',[great]),fighterFoe=foe(),fighterBattle=fight(fighter,fighterFoe);
  rollStrike(fighterBattle,fighter,fighterFoe,fighter.attacks[0],{},sequence(.5,.1,.9,.5));
  assert.equal(dealt(fighterBattle,fighterFoe),dealt(plainBattle,plainFoe)+5,'the 1 becomes a 6');
  const mace={name:'Mace',bonus:5,damage:'1d6+3',type:'bludgeoning',reach:5};
  const macePlain=hero(null,[mace]),macePlainFoe=foe(),macePlainBattle=fight(macePlain,macePlainFoe);
  rollStrike(macePlainBattle,macePlain,macePlainFoe,macePlain.attacks[0],{},sequence(.5,.1));
  const maceFighter=hero('great weapon fighting|phb',[mace]),maceFoe=foe(),maceBattle=fight(maceFighter,maceFoe);
  rollStrike(maceBattle,maceFighter,maceFoe,maceFighter.attacks[0],{},sequence(.5,.1));
  assert.equal(dealt(maceBattle,maceFoe),dealt(macePlainBattle,macePlainFoe),'Great Weapon Fighting needs a two-handed or versatile weapon');
}

// ---- Thrown Weapon Fighting: +2 damage on a thrown weapon ranged attack.
{
  const axe={name:'Handaxe (thrown)',baseName:'Handaxe',bonus:5,damage:'1d6+3',type:'slashing',normalRange:20,longRange:60};
  assert.equal(weaponProperties(axe).rangedWeapon,false,'a thrown melee weapon keeps its melee category');
  const plain=hero(null,[axe]),plainFoe=foe(),plainBattle=fight(plain,plainFoe);
  rollStrike(plainBattle,plain,plainFoe,plain.attacks[0],{},sequence(.5,.5));
  const thrower=hero('thrown weapon fighting|tce',[axe]),throwFoe=foe(),throwBattle=fight(thrower,throwFoe);
  rollStrike(throwBattle,thrower,throwFoe,thrower.attacks[0],{},sequence(.5,.5));
  assert.equal(dealt(throwBattle,throwFoe),dealt(plainBattle,plainFoe)+2,'Thrown Weapon Fighting adds +2 damage');
  const bow={name:'Longbow',bonus:5,damage:'1d8+3',type:'piercing',normalRange:150,longRange:600};
  const bowThrower=hero('thrown weapon fighting|tce',[bow]),bowFoe=foe(),bowBattle=fight(bowThrower,bowFoe);
  rollStrike(bowBattle,bowThrower,bowFoe,bowThrower.attacks[0],{},sequence(.5,.5));
  const bowPlain=hero(null,[bow]),bowPlainFoe=foe(),bowPlainBattle=fight(bowPlain,bowPlainFoe);
  rollStrike(bowPlainBattle,bowPlain,bowPlainFoe,bowPlain.attacks[0],{},sequence(.5,.5));
  assert.equal(dealt(bowBattle,bowFoe),dealt(bowPlainBattle,bowPlainFoe),'a bow is not a thrown weapon');
}

console.log('Fighting styles: Archery, Defense, Dueling, Great Weapon Fighting and Thrown Weapon Fighting verified.');
