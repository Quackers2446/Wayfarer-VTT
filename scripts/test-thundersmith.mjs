import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {partyActor} from "../dist/encounters.mjs";
import {enrichCharacter,loadCharacterRules} from "../dist/character-rules.mjs";
import {loadRules} from "../dist/rules-library.mjs";
import {castSpell,endTurn,keyAt,makeActor,newBattle,rollStrike,startInitiative} from "../dist/combat.mjs";
import {restParty,useClassAction} from "../dist/class-actions.mjs";
import {syncStormArmory,thunderJumpPool,thundermongerDice} from "../dist/thundersmith-rules.mjs";
import {stormAmmoCount,stormMoveCost,stormWeaponReason} from "../dist/thundersmith-play.mjs";
import {upgradeRoomState} from "../dist/room-upgrades.mjs";
import {commitRoomState} from "../dist/room-state.mjs";

globalThis.fetch=async name=>new Response(await readFile(new URL("../dist/"+name,import.meta.url)));
await Promise.all([loadCharacterRules(),loadRules()]);
const raw={name:"Meelit Wheatloaf",id:"meelit",characterClass:"Rogue | Artificer",level:12,maxHp:60,hp:60,ac:17,speed:"25",
  abilities:["STR","DEX","CON","INT","WIS","CHA"].map((abbr,i)=>({abbr,score:[10,20,14,14,10,10][i]})),
  spells:[],items:[],attacks:[{name:"Charged blade (d8)",bonus:9,damage:"d10+5d6+d4+4"}],currency:{gp:250}};
const sheet=enrichCharacter(raw),actor=partyActor(raw);
assert.deepEqual(actor.classRules.levels,{Rogue:12});
assert.equal(actor.classRules.sneakDice,6);
assert.equal(sheet.thundersmith.level,12);
assert.equal(thundermongerDice(12),5);
assert.equal(thundermongerDice(3),1);
assert.equal(thundermongerDice(20),9);
assert.deepEqual(actor.attacks.slice(0,2).map(entry=>entry.damage),["1d8+5","1d10+5"]);
assert.equal(actor.attacks[0].finesse,true);
assert.deepEqual(actor.attacks[0].damageRiders,[{formula:"1d4",type:"lightning"}]);
assert.equal(actor.attacks[0].stormLoud,false);
assert.ok(sheet.rulesDetails.tools.includes("Smith’s Tools"));
assert.equal(actor.slots[2]?.maximum ?? 0,0);
assert.equal(enrichCharacter({...raw,name:"Another Rogue",characterClass:"Rogue",sheetEdits:{thundersmith:{
  level:9,weapon:"kinetic-hammer",upgrades:["jump"],
}}}).thundersmith.level,9);
const map={key:"storm-room",module:"training",title:"Workshop",cols:25,rows:20,width:1250,height:1000,size:50,offsetX:0,offsetY:0,regions:[]};
function setup(ac=12) {
  const hero={...structuredClone(actor),x:2,y:2,initiative:20};
  const foe=makeActor({name:"Dummy",id:"dummy",x:3,y:2,hp:100,maxHp:100,ac,initiative:0});
  return {hero,foe,battle:{...newBattle(),actors:[hero,foe]}};
}
function roll(face) {
  let first=true;
  return ()=>{if(!first)return .5;first=false;return (face-.5)/20;};
}
{
  const {hero,foe,battle}=setup();
  startInitiative(battle,()=>.5);
  rollStrike(battle,hero,foe,hero.attacks[0],{map},roll(11));
  assert.equal(100-foe.hp,33,"1d8+5, the blade’s d4, and five d6 once");
  assert.equal(hero.thundermongerSpent,true);
  endTurn(battle,()=>.5);
  endTurn(battle,()=>.5);
  assert.equal(hero.thundermongerSpent,undefined);
  rollStrike(battle,hero,foe,hero.attacks[1],{map},roll(20));
  assert.equal(67-foe.hp,63,"two-handed critical doubles the base and both damage riders");
}
{
  const {hero,foe,battle}=setup(30);
  startInitiative(battle,()=>.5);
  rollStrike(battle,hero,foe,hero.attacks[0],{map},roll(11));
  assert.equal(100-foe.hp,10,"miss deals half the rolled 5d6");
  assert.equal(hero.thundermongerSpent,true);
}
{
  const {hero,foe,battle}=setup();
  battle.spellZones=[{name:"Silence",cells:[keyAt(3,2)]}];
  startInitiative(battle,()=>.5);
  rollStrike(battle,hero,foe,hero.attacks[0],{map},roll(11));
  assert.equal(100-foe.hp,13,"Silence blocks thunder while slashing and lightning still land");
  assert.equal(hero.thundermongerSpent,undefined);
}
{
  const {hero,foe,battle}=setup();
  startInitiative(battle,()=>.5);
  rollStrike(battle,hero,foe,hero.attacks.find(entry=>entry.stormHarpoon),{map},roll(12));
  assert.equal(100-foe.hp,4);
  assert.equal(hero.stormHarpoon.target,foe.id);
  assert.equal(hero.thundermongerSpent,undefined);
  assert.match(stormWeaponReason(hero,hero.attacks.find(entry=>entry.stormHarpoon)),/Reel/);
  foe.x=6;
  useClassAction(battle,hero,"storm-reel",{map},()=>0);
  assert.equal(hero.x,5,"reel stops adjacent to a Medium creature");
  assert.equal(hero.stormHarpoon,undefined);
  const outside=setup();
  useClassAction(outside.battle,outside.hero,"storm-anchor",{map,square:{x:6,y:2}},()=>0);
  assert.equal(stormMoveCost(outside.battle,outside.hero,{x:18,y:2},{x:19,y:2},map),Infinity);
}
{
  const {hero,foe,battle}=setup();
  const jump=hero.spells.find(spell=>spell.stormPower==="jump");
  const ally=makeActor({id:"friend",name:"Friend",side:"party",creatureSize:"S",x:2,y:3,hp:16,maxHp:16});
  battle.actors.push(ally);
  // Meelit is Small, so someone Medium is too big to carry.
  ally.creatureSize="M";
  assert.throws(()=>castSpell(battle,hero,null,jump,0,{map,square:{x:9,y:6},jumpPassenger:ally.id},()=>0),/your size or smaller/);
  ally.creatureSize="S";
  castSpell(battle,hero,null,jump,0,{map,square:{x:9,y:6},jumpPassenger:ally.id},()=>0);
  assert.ok(ally.x>=8 && ally.y>=5);
  assert.equal(ally.hp,16);
  assert.deepEqual([hero.x,hero.y],[9,6]);
  assert.equal(foe.hp,97);
  assert.equal(hero.resources[thunderJumpPool].current,0);
  restParty(battle,false);
  assert.equal(hero.resources[thunderJumpPool].current,1);
  const silence=hero.spells.find(spell=>spell.stormPower==="silencer");
  assert.throws(()=>castSpell(battle,hero,null,silence,3,{map,square:{x:9,y:7}},()=>0),/2nd-level/);
  hero.slots[2]={current:1,maximum:1};
  castSpell(battle,hero,null,silence,2,{map,square:{x:9,y:7}},()=>0);
  assert.equal(hero.slots[2].current,0);
  assert.ok(battle.spellZones.some(zone=>zone.name==="Silence"));
}
{
  const {hero,battle}=setup();
  assert.throws(()=>useClassAction(battle,hero,"storm-ammo",{stormRounds:10}),/does not have/);
  restParty(battle,true);
  useClassAction(battle,hero,"storm-ammo",{stormRounds:50});
  assert.equal(stormAmmoCount(hero),50);
  assert.equal(hero.currency.gp,245);
  assert.throws(()=>useClassAction(battle,hero,"storm-ammo",{stormRounds:10}));
  useClassAction(battle,hero,"storm-forge",{stormWeapon:"thunder-cannon"});
  assert.equal(hero.currency.gp,45);
  assert.throws(()=>useClassAction(battle,hero,"storm-attune",{stormWeapon:"thunder-cannon"}));
  restParty(battle,true);
  useClassAction(battle,hero,"storm-attune",{stormWeapon:"thunder-cannon"});
  assert.equal(hero.stormforge.attuned,"thunder-cannon");
  assert.equal(hero.stormforge.owned.length,2);
  hero.items=hero.items.filter(item=>item.stormforgedWeapon!=="thunder-cannon");
  syncStormArmory(hero);
  assert.equal(hero.stormforge.attuned,null);
  assert.ok(!hero.attacks.some(attack=>attack.stormWeapon));
}
{
  const {hero,foe,battle}=setup(30);
  hero.thundersmith.upgrades.push("elemental","blast-radius");
  hero.items.push({name:"Holy Water",quantity:1});
  startInitiative(battle,()=>.5);
  rollStrike(battle,hero,foe,hero.attacks[0],{map,stormElement:"radiant"},roll(11));
  assert.equal(foe.hp,84);
  assert.equal(hero.items.find(item=>item.name==="Holy Water").quantity,0);
}
{
  const {foe,battle}=setup();
  const old=makeActor({id:"party:meelit",name:raw.name,side:"party",level:12,hp:29,maxHp:60,x:2,y:2,attacks:raw.attacks});
  battle.actors=[old,foe];
  const state=commitRoomState(null,map,battle);
  const migrated=upgradeRoomState(state,map);
  assert.equal(migrated.battle.actors[0].hp,29);
  assert.equal(migrated.battle.actors[0].attacks[0].stormWeapon,"charged-blade");
  assert.equal(migrated.battle.actors[0].classRules.levels.Rogue,12);
  assert.equal(upgradeRoomState(migrated,map),migrated);
}
console.log("Meelit’s independent Thundersmith progression, blade, miss rider, Silence, Thunder Jump, harpoon, crafting and room upgrade verified.");
