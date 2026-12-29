import assert from "node:assert/strict";
import { canStand, makeActor, newBattle } from "../dist/combat.mjs";
import { applySceneFogDefault, isBuiltinModule, mapFogDefault, moduleMapsOrBuiltin, ypHubMaps, cragmawHideoutMap } from "../dist/encounters.mjs";
import { AMBUSH_ID, triboarAmbushMap } from "../dist/goblin-ambush.mjs";
import { enterSavedTavern, expeditionStateForParties, hubPartyQuest, hubActions, hubDepartureActions, runHubAction, seedYpHubScene, tavernEntrance, YP_FIRST, YP_SECOND } from "../dist/hub-quests.mjs";
import { commitRoomState, travelExpedition, travelRoom } from "../dist/room-state.mjs";
import { copperBalance } from "../dist/coin-purse.mjs";

assert.equal(isBuiltinModule("YPHub"), true);
assert.equal(isBuiltinModule("training"), true);
assert.equal(isBuiltinModule("LMoP"), false);

const maps = moduleMapsOrBuiltin("YPHub");
// Five painted Yawning Portal floors, the Driftwood, Glasswater Vale behind it and the Count's country beyond.
assert.equal(maps.length, 14);
const first = maps.find((entry) => entry.key === YP_FIRST);
assert.ok(first);
assert.equal(first.cols, 35);
assert.equal(first.rows, 28);
assert.equal(first.size, 128);
assert.ok(first.asset.startsWith("/assets/yawning-portal/"));

{
  const driftwood=tavernEntrance("driftwood"),portal=tavernEntrance("yawning-portal");
  assert.equal(portal.map.key,YP_FIRST);
  const saved=newBattle();
  saved.actors=[makeActor({id:"party:ari",side:"party",hp:20,maxHp:20,x:8,y:12}),
    makeActor({id:"party:companion",side:"party",hp:20,maxHp:20,x:7,y:12})];
  saved.controllers={"party:ari":"first-player","party:companion":"second-player"};
  seedYpHubScene(driftwood.map,saved);
  const state=commitRoomState(null,driftwood.map,saved);
  const arrival=enterSavedTavern(state,portal,"first-player","party:companion");
  assert.equal(arrival.actorId,"party:ari","the selected entrance cannot move another player's character");
  assert.equal(arrival.state.currentMap.key,driftwood.map.key);
  const [ari,companion]=arrival.state.battle.actors;
  assert.deepEqual({x:ari.x,y:ari.y,scene:ari.sceneKey},{...portal.landing,scene:portal.map.key});
  assert.equal(companion.sceneKey,driftwood.map.key);
  assert.equal(enterSavedTavern(arrival.state,portal,"first-player").state,arrival.state);
  assert.equal(enterSavedTavern(arrival.state,driftwood,"first-player").state.battle.actors[0].sceneKey,driftwood.map.key);
  assert.throws(()=>enterSavedTavern(state,portal,"unclaimed"),/Claim a character/);
}

const battle = newBattle();
const hero = makeActor({
  name: "Hero", side: "party", hp: 20, maxHp: 20, ac: 15, initiative: 2, dex: 14, x: 11, y: 14,
  attacks: [{ name: "Sword", bonus: 4, damage: "1d8+2", type: "slashing", reach: 5 }],
});
battle.actors.push(hero);
seedYpHubScene(first, battle);
assert.ok(battle.actors.some((actor) => actor.hubId === "durnan"));
assert.ok(battle.actors.filter((actor) => actor.hubPatron).length >= 4, "common room patrons seed");
assert.ok(battle.features.some((feature) => feature.hubAction === "read-board"));

let actions = hubActions(battle, first, hero);
assert.ok(actions.some((entry) => entry.id === "talk-durnan"));

const talk = runHubAction("talk-durnan", battle, first, hero);
assert.equal(battle.story.hub.quest, "offered");
assert.ok(talk.status);

hero.x = 4; hero.y = 21;
actions = hubActions(battle, first, hero);
assert.ok(actions.some((entry) => entry.id === "read-board"));
runHubAction("read-board", battle, first, hero);
assert.equal(battle.story.hub.quest, "accepted");

// Depart unlocks after accepting the board (not merely talking to Durnan).
actions = hubActions(battle, first, hero);
assert.ok(actions.some((entry) => entry.id === "ready-depart"));
const departAction = actions.find((entry) => entry.id === "ready-depart");
assert.ok(departAction);
assert.match(departAction.label, /Depart for the Triboar Trail/);
const depart = runHubAction("ready-depart", battle, first, hero);
assert.equal(battle.story.hub.ready, true);
assert.equal(battle.story.hub.quest, "active");
assert.equal(depart.travelExpedition.module, "LMoP");
assert.equal(depart.travelExpedition.id, AMBUSH_ID);
assert.equal(depart.travelExpedition.key, triboarAmbushMap.key);
// After an expedition starts, the hub must still offer a way back to the trail.
actions = hubActions(battle, first, hero);
const again = actions.find((entry) => entry.id === "ready-depart");
assert.ok(again, "active quest still offers depart/return");
assert.match(again.label, /Return to the Triboar Trail/);
const redepart = runHubAction("ready-depart", battle, first, hero);
assert.equal(redepart.travelExpedition.id, AMBUSH_ID);

const hubState = commitRoomState({ battle, room: { name: "Yawning Portal", adventure: "YPHub", kind: "hub" } }, first, battle);
assert.equal(hubState.room.kind, "hub");
assert.equal(hubState.battle.fogEnabled, true, "hub defaults fog on like other maps");
const expedition = travelExpedition(hubState, structuredClone(triboarAmbushMap));
assert.equal(expedition.currentMap.module, "LMoP");
assert.equal(expedition.currentMap.id, AMBUSH_ID);
assert.equal(expedition.room.adventure, "LMoP");
assert.equal(expedition.room.kind, "campaign");
assert.equal(expedition.room.name, "Triboar Trail", "room title follows the trail map, not the hub");
assert.equal(expedition.battle.fogEnabled, true, "expedition maps default fog on");
assert.ok(expedition.battle.actors.some((actor) => actor.side === "party" && actor.x != null));
// Hideout remains reachable after the ambush (tracks), not from the hub.
assert.equal(cragmawHideoutMap.id, "1ab");
const toCave = travelExpedition(expedition, structuredClone(cragmawHideoutMap));
assert.equal(toCave.currentMap.id, "1ab");
assert.equal(toCave.room.name, "Cragmaw Hideout", "following tracks renames the room off Triboar Trail");
assert.equal(toCave.battle.fogEnabled, true, "Cragmaw defaults fog on");

// A published Map Studio template saved fog off must not keep Cragmaw dark. The
// default applies once per scene so a later manual toggle still survives a revisit.
assert.equal(mapFogDefault(cragmawHideoutMap), true, "Cragmaw declares a fog default");
assert.equal(mapFogDefault(triboarAmbushMap), false, "the ambush map keeps its own default");
{
  const cragmawScene = { fogEnabled: false, fogSettings: { opacity: 1 } };
  applySceneFogDefault(cragmawHideoutMap, cragmawScene);
  assert.equal(cragmawScene.fogEnabled, true, "the template's fog-off loses to the map default");
  assert.equal(cragmawScene.fogDefaultApplied, true, "the default is recorded once per scene");
  cragmawScene.fogEnabled = false; // player toggles fog off after the default applied
  applySceneFogDefault(cragmawHideoutMap, cragmawScene);
  assert.equal(cragmawScene.fogEnabled, false, "a later manual fog toggle is respected");
  // A published template that cleared fog (`fog: null`) still opens Cragmaw dark on first entry ...
  const clearedScene = { fogEnabled: false, fogCleared: true };
  applySceneFogDefault(cragmawHideoutMap, clearedScene);
  assert.equal(clearedScene.fogEnabled, true, "a template-cleared Cragmaw still opens with fog on");
  assert.equal(clearedScene.fogCleared, false);
  // ... while a fog the players cleared afterwards stays clear.
  clearedScene.fogEnabled = false; clearedScene.fogCleared = true;
  applySceneFogDefault(cragmawHideoutMap, clearedScene);
  assert.equal(clearedScene.fogEnabled, false, "a scene cleared after the default applied stays clear");
  const otherScene = { fogEnabled: false };
  applySceneFogDefault(triboarAmbushMap, otherScene);
  assert.equal(otherScene.fogEnabled, false, "other maps are unaffected");
  const freshScene = {};
  applySceneFogDefault(triboarAmbushMap, freshScene);
  assert.equal(freshScene.fogEnabled, true, "fresh scenes still default fog on");
}
const fullTrail = structuredClone(expedition);
for (let i=1; i<6; i++) fullTrail.battle.actors.push(makeActor({
  id:"party:trail-"+i,name:"Trail adventurer "+i,side:"party",hp:8,sceneKey:triboarAmbushMap.key,
}));
const narrowCave = {...cragmawHideoutMap,regions:[{...cragmawHideoutMap.regions[0],
  points:[[1150,2945],[1470,2945],[1470,3110],[1150,3110]],
}]};
const fullArrival = travelExpedition(fullTrail,narrowCave);
const arrivals = fullArrival.battle.actors.filter(actor=>actor.side==="party");
assert.equal(arrivals.length,6);
assert.equal(new Set(arrivals.map(({x,y})=>x+":"+y)).size,6,"A full party has distinct arrivals after filling the entrance");
for (const actor of arrivals) {
  assert.ok(canStand(fullArrival.battle,actor,actor.x,actor.y,fullArrival.currentMap));
  assert.ok(actor.y>=15,"Fallback arrivals stay near the southern cave entrance");
}


hero.x = 28; hero.y = 19;
hero.sceneKey = YP_FIRST;
const stairs = runHubAction("stairs-up", battle, first, hero);
assert.equal(stairs.travelActor.key, YP_SECOND);
assert.equal(stairs.travel, undefined);
const { travelActorFloor } = await import("../dist/room-state.mjs");
const upstairs = travelActorFloor(commitRoomState({ battle }, first, battle), hero, stairs.travelActor);
assert.equal(upstairs.battle.actors.find((actor) => actor.id === hero.id).sceneKey, YP_SECOND);
assert.equal(upstairs.currentMap.key, YP_FIRST, "stairs keep room focus; scene UI is per player");

assert.equal(ypHubMaps.length, 14);

// Map Studio template is the source of truth: apply first, then seed fills gaps only.
{
  const memoryStore = new Map();
  globalThis.localStorage ??= {
    getItem: (key) => memoryStore.has(key) ? memoryStore.get(key) : null,
    setItem: (key, value) => memoryStore.set(key, String(value)),
    removeItem: (key) => memoryStore.delete(key),
  };
  globalThis.document ??= {
    dispatchEvent() {},
    addEventListener() {},
    removeEventListener() {},
  };
  const { applyMapTemplate, normalizeTemplate } = await import("../dist/map-templates.mjs");
  const studio = newBattle();
  const hero2 = makeActor({ name: "Hero", side: "party", hp: 20, maxHp: 20, x: 10, y: 10 });
  studio.actors.push(hero2);
  // Premature seed (old play.mjs bug) places NPCs at authored defaults.
  seedYpHubScene(first, studio);
  const defaultDurnan = studio.actors.find((actor) => actor.hubId === "durnan");
  assert.ok(defaultDurnan);
  assert.notEqual(defaultDurnan.x, 5);
  assert.notEqual(defaultDurnan.y, 6);

  const template = normalizeTemplate({
    version: 1,
    actors: [
      { name: "Durnan", source: "WDH", side: "neutral", x: 5, y: 6, hubId: "durnan", hp: 45, maxHp: 45, ac: 16 },
      { name: "Mira", source: "MM", side: "neutral", x: 2, y: 3, hubId: "mira", hubPatron: true, hp: 8, maxHp: 8 },
    ],
    features: [
      {
        id: "YPHub|yp-first|board|quest-board",
        regionId: "board", kind: "object", name: "Quest board", state: "hinted",
        presentAs: "none", surfaceText: "Notices.", truthText: "Quest.",
        x: 8, y: 9, hubAction: "read-board",
      },
    ],
  });
  assert.ok(template);
  await applyMapTemplate(first, studio, template, { loadActors: true });
  seedYpHubScene(first, studio);

  const durnan = studio.actors.find((actor) => actor.hubId === "durnan");
  const mira = studio.actors.find((actor) => actor.hubId === "mira");
  const board = studio.features.find((entry) => entry.hubAction === "read-board");
  assert.equal(studio.actors.filter((actor) => actor.hubId === "durnan").length, 1, "single Durnan");
  assert.equal(durnan.x, 5, "studio Durnan x wins over seed default");
  assert.equal(durnan.y, 6, "studio Durnan y wins over seed default");
  assert.equal(mira.x, 2, "studio Mira x wins");
  assert.equal(mira.y, 3, "studio Mira y wins");
  assert.equal(board.x, 8, "studio quest-board x wins");
  assert.equal(board.y, 9, "studio quest-board y wins");
  assert.equal(board.presentAs, "none", "quest board stays artwork-only");
  assert.ok(studio.actors.some((actor) => actor.side === "party"), "party survives template actor replace");
}

console.log("test-hub-quests: ok");

const a = makeActor({id: "party:alpha", name: "Alpha", side: "party", partyId: "party-1", hp: 20});
const b = makeActor({id: "party:bravo", name: "Bravo", side: "party", partyId: "party-2", hp: 20});
const partyState = {
  battle: {
    ...newBattle(),
    actors: [a, b, makeActor({name: "Durnan", side: "neutral", hp: 30})],
    controllers: {[a.id]: "alpha", [b.id]: "bravo"},
    sheets: {[a.id]: {name: "Alpha"}, [b.id]: {name: "Bravo"}},
    parties: [{id: "party-1", name: "Party A"}, {id: "party-2", name: "Party B"}],
  },
};
const opts = {hubSessionId: crypto.randomUUID()};
hubPartyQuest(partyState.battle, "party-1").quest = "accepted";
assert.equal(hubPartyQuest(partyState.battle, "party-2").quest, "none");
assert.ok(!hubActions(partyState.battle, first, b, opts).some(action => action.id === "ready-depart"));
const panelFloor = structuredClone(partyState.battle);
panelFloor.actors = [{...b,sceneKey:YP_SECOND}];
const panelFloorMap = maps.find(entry=>entry.key===YP_SECOND);
const panelOptions = {...opts,partyPanel:true,parties:["party-1","party-2"]};
assert.deepEqual(hubDepartureActions(panelFloor,panelFloorMap,panelFloor.actors[0],panelOptions).map(action=>action.id),
  ["ready-depart","depart-together"]);
const panelFloorPlan = runHubAction("ready-depart",panelFloor,panelFloorMap,panelFloor.actors[0],panelOptions).plan;
assert.deepEqual(panelFloorPlan.partyIds,["party-2"]);
assert.equal(hubPartyQuest(panelFloor,"party-2").quest,"active");
assert.equal(hubPartyQuest(panelFloor,"party-1").quest,"accepted");

hubPartyQuest(partyState.battle, "party-2").quest = "accepted";
assert.match(hubActions(partyState.battle, first, a, opts).find(action => action.id === "ready-depart").label, /recommended/);
const separated = structuredClone(partyState);
const separateA = runHubAction("ready-depart", separated.battle, first, a, opts).plan;
const separateB = runHubAction("ready-depart", separated.battle, first, b, opts).plan;
assert.notEqual(separateA.id, separateB.id);
const worldA = expeditionStateForParties(separated, separateA);
const worldB = expeditionStateForParties(separated, separateB);
assert.deepEqual(worldA.battle.actors.map(actor => actor.id), [a.id]);
assert.deepEqual(worldB.battle.actors.map(actor => actor.id), [b.id]);
assert.deepEqual(Object.keys(worldA.battle.sheets), [a.id]);
assert.deepEqual(worldB.battle.controllers, {[b.id]: "bravo"});
worldA.battle.story.hub.quest = "resolved";
assert.equal(worldB.battle.story.hub.quest, "active");
hubPartyQuest(separated.battle, "party-1").quest = "resolved";
assert.deepEqual(runHubAction("ready-depart", separated.battle, first, a, opts).plan, separateA);
assert.equal(hubPartyQuest(separated.battle, "party-1").quest, "resolved", "Reopening preserves a completed quest");
const requested = runHubAction("depart-together", partyState.battle, first, a, opts);
assert.equal(requested.travelExpedition, undefined, "Together needs consent from both parties");
const jointB = runHubAction("depart-together", partyState.battle, first, b, opts).plan;
const jointA = runHubAction("ready-depart", partyState.battle, first, a, opts).plan;
assert.deepEqual(jointA, jointB);
const joint = expeditionStateForParties(partyState, jointA);
assert.deepEqual(joint.battle.actors.map(actor => actor.id), [a.id, b.id]);
assert.deepEqual(joint.battle.actors.map(actor => actor.partyId), ["party-1", "party-1"]);
assert.equal(partyState.battle.actors[1].partyId, "party-2", "The hub retains the original parties");
console.log("Separate expeditions isolate rosters and quest state. Together requires both parties and shares one expedition and combat team.");

const {runTavernChoice,tavernConversation,tavernJournal,tavernSupplyFingerprint,applyReturnedTavernSupplies} = await import("../dist/tavern-life.mjs");
const tavern = newBattle();
const adventurer = makeActor({id:"life-a",name:"Rowan",side:"party",partyId:"party-1",hp:8,maxHp:20,currency:{gp:3}});
const rival = makeActor({id:"life-b",name:"Ianthe",side:"party",partyId:"party-2",hp:20,maxHp:20,currency:{gp:2}});
tavern.actors.push(adventurer,rival);
seedYpHubScene(first,tavern);
const near = (actor, tokenId) => {
  const token = tavern.actors.find(entry => entry.hubId === tokenId);
  actor.x = token.x;
  actor.y = token.y + 1;
};
const say = (actor, place, id, random) => {
  near(actor,place);
  return runTavernChoice(tavern,first,actor,place,id,random);
};
say(adventurer,"cass","tally-start");
assert.equal(tavernJournal(tavern,rival).length,0);
say(adventurer,"mira","tally-mira");
assert.match(say(adventurer,"pell","tally-question",()=>0),/vs DC 12/);
assert.throws(() => say(adventurer,"pell","tally-question",()=>0.99),/unavailable/);
say(adventurer,"torvin","tally-witness");
say(adventurer,"pell","tally-proof");
say(adventurer,"pell","tally-settle");
assert.equal(adventurer.potions[0].formula,"2d4+2");
assert.match(tavernJournal(tavern,adventurer)[0].text,/privately/);
assert.throws(() => say(adventurer,"cass","tally-report"),/unavailable/);
say(rival,"cass","tally-start");
say(rival,"mira","tally-mira");
rival.classRules = {levels:{Rogue:1}};
assert.match(say(rival,"pell","tally-forgery",()=>.99),/Investigation.*DC 10/);
say(rival,"cass","tally-report");
assert.equal(copperBalance(rival.currency),700);
assert.match(say(rival,"torvin","bones",()=>.5),/returned/);
assert.throws(() => say(rival,"torvin","bones",()=>.5),/unavailable/);
const rivalCompanion=makeActor({id:"life-c",name:"Juniper",side:"party",partyId:rival.partyId,hp:20,currency:{gp:1}});
tavern.actors.push(rivalCompanion);
near(rivalCompanion,"torvin");
assert.ok(tavernConversation(tavern,first,rivalCompanion,"torvin").choices.some(choice=>choice.id==='bones'));
assert.match(say(rivalCompanion,"torvin","bones",()=>.5),/returned/);
assert.throws(() => say(adventurer,"mira","buy-potion"),/enough coin/);
say(adventurer,"mira","buy-torch");
assert.ok(adventurer.items.some(item => item.name === "Torch"));
say(adventurer,"lirael","bells-start");
adventurer.x=21; adventurer.y=13;
runTavernChoice(tavern,first,adventurer,"well","bells-listen");
const tavernUpstairs = ypHubMaps.find(entry => entry.key === YP_SECOND);
seedYpHubScene(tavernUpstairs,tavern);
near(adventurer,"osric");
assert.equal(tavernConversation(tavern,first,adventurer,"osric"),null);
runTavernChoice(tavern,tavernUpstairs,adventurer,"osric","bells-read");
runTavernChoice(tavern,tavernUpstairs,adventurer,"osric","bells-quiet");
near(adventurer,"sister-bran");
assert.match(runTavernChoice(tavern,tavernUpstairs,adventurer,"sister-bran","treatment",()=>0),/4 HP/);
assert.equal(adventurer.hp,12);
assert.equal(tavern.story.tavern["party-2"].bells,undefined);

const expeditionHero = structuredClone(adventurer);
const resumedHubHero = structuredClone(adventurer);
const departureId = crypto.randomUUID();
resumedHubHero.tavernCheckpoint = {
  campaignId:departureId,
  update:expeditionHero.tavernUpdate,
  fingerprint:await tavernSupplyFingerprint(expeditionHero),
};
say(resumedHubHero,"mira","buy-torch");
assert.equal(await applyReturnedTavernSupplies(expeditionHero,resumedHubHero,departureId),true);
assert.equal(expeditionHero.items.find(item=>item.name==="Torch").quantity,2);
assert.equal(await applyReturnedTavernSupplies(expeditionHero,resumedHubHero,departureId),false);
say(resumedHubHero,"mira","buy-torch");
await assert.rejects(() => applyReturnedTavernSupplies(expeditionHero,resumedHubHero,departureId),/changed in the expedition/);
console.log("Tavern dialogue branches, failed-check fallback, party isolation, trade, treatment, upstairs leads, and returning expedition supplies verified.");

{
  const {map}=tavernEntrance('driftwood'),room=newBattle();
  const heroes=['Rowan','Juniper'].map((name,index)=>makeActor({id:'talker-'+index,name,side:'party',hp:20}));
  room.actors.push(...heroes);
  seedYpHubScene(map,room);
  const sarith=room.actors.find(npc=>npc.hubId==='sarith');
  heroes.forEach((hero,index)=>Object.assign(hero,{x:sarith.x,y:sarith.y+(index===0 ? 1 : -1),sceneKey:map.key}));
  const conversation=hero=>tavernConversation(room,map,hero,'sarith');
  const opening=conversation(heroes[1]);
  // In December the first thing offered is a memory, which lives on the card rather than the hero.
  const topic=opening.choices.find(choice=>choice.id.startsWith('ask:')&&choice.id!=='ask:christmas').id;
  runTavernChoice(room,map,heroes[0],'sarith',topic);
  assert.notEqual(conversation(heroes[0]).text,opening.text);
  assert.deepEqual(conversation(heroes[1]),opening,'The same NPC keeps each teammate’s conversation independent');
  runTavernChoice(room,map,heroes[1],'sarith',topic);
  assert.equal(conversation(heroes[1]).text,conversation(heroes[0]).text);
}


const portal = newBattle();
const delver = makeActor({id:"kitchen-hero",name:"Jun",side:"party",partyId:"party-1",hp:15,x:7,y:8,currency:{gp:1}});
const guest = makeActor({id:"other-party",name:"Moss",side:"party",partyId:"party-2",hp:15,x:7,y:8});
portal.actors.push(delver,guest);
seedYpHubScene(first,portal);
const cellar = ypHubMaps.find(floor=>floor.id==="yp-cellar");
portal.features = [];
seedYpHubScene(cellar,portal);
assert.deepEqual(portal.features.find(f=>f.stairId==="service" && f.y===5)?.x,7);
assert.match(runTavernChoice(portal,first,delver,"nella","cask-start"),/center aisle/);
assert.ok(!tavernJournal(portal,guest).some(entry=>entry.title==="A Leaky Cask"));
assert.throws(()=>runTavernChoice(portal,first,delver,"cellar-cask","cask-repair"),/unavailable/);
Object.assign(delver,{x:6,y:13,sceneKey:cellar.key});
assert.ok(hubActions(portal,cellar,delver).some(action=>action.id==="cellar-cask"));
assert.match(runTavernChoice(portal,cellar,delver,"cellar-cask","cask-repair",()=>0),/wedge slips/);
assert.throws(()=>runTavernChoice(portal,cellar,delver,"cellar-cask","cask-repair",()=>.9),/unavailable/);
Object.assign(delver,{x:7,y:8,sceneKey:first.key});
seedYpHubScene(first,portal);
runTavernChoice(portal,first,delver,"nella","cask-supplies");
assert.ok(delver.items.some(item=>item.name==="Scrap meat"));
assert.throws(()=>runTavernChoice(portal,first,delver,"nella","cask-coin"),/unavailable/);
Object.assign(delver,{x:12,y:14});
assert.match(runTavernChoice(portal,first,delver,"durnan","well-rope"),/140 feet/);
assert.ok(tavernJournal(portal,delver).some(entry=>entry.title==="The Well into Undermountain"));
runTavernChoice(portal,first,delver,"durnan","buy-oil");
assert.ok(delver.items.some(item=>item.name==="Oil (flask)"));
for(const [id,floorId,title] of [["threestrings","yp-first","A Harper Debt"],["obaya","yp-second","Magic for Obaya"],
    ["esvele","yp-third","The Rosznar Signet"],["volo","yp-third","Throne of the Coronal"]]){
  const floor=ypHubMaps.find(entry=>entry.id===floorId);
  seedYpHubScene(floor,portal);
  const token=portal.actors.find(actor=>actor.hubId===id);
  Object.assign(delver,{x:token.x,y:token.y+1,sceneKey:floor.key});
  runTavernChoice(portal,floor,delver,id,"record-lead");
  assert.ok(tavernJournal(portal,delver).some(entry=>entry.title===title));
  assert.ok(!tavernJournal(portal,guest).some(entry=>entry.title===title));
}
console.log("Kitchen and cellar work, Durnan’s supplies and briefing, and four independent Undermountain leads verified.");
