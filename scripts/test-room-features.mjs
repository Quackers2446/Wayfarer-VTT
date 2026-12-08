import {createInspirationReplay} from "../dist/inspiration-roll.mjs";
import assert from "node:assert/strict";
import { automaticRoom, extractRegionFeatures } from "../dist/scene-data.mjs";
import {
  mergeFeatureLayers,
  normalizeFeature,
  stripSourceExcerpts,
  featureFromMarker,
  markerFromFeature,
} from "../dist/room-features.mjs";
import { authoredFeatureOverrides } from "../dist/feature-overrides.mjs";
import { makeActor, newBattle } from "../dist/combat.mjs";
import { dungeonLevelMonster } from "../dist/adventure-library/wdmm/level-1-monsters.mjs";
import { attachArchive } from "../dist/rules-library.mjs";
import { monsterArtKey } from "../dist/monster-art.mjs";
import { searchRegion, investigateFeature, useFeature, applyPassiveFeatureHints, featureCardModel, triggerFeaturesAt, takeLoot } from "../dist/world-interactions.mjs";

const map = {
  key: "qa", module: "LMoP", id: "1ab", cols: 40, rows: 20, width: 400, height: 200, size: 10, offsetX: 0, offsetY: 0,
  regions: [{
    id: "025", key: "025",
    points: [[0, 0], [100, 0], [100, 100], [0, 100]],
    entry: { name: "Goblin Trail", entries: [
      { type: "entries", name: "Trap", entries: [
        "A snare is hidden across the trail ({@dc 12} {@skill Perception}).",
      ]},
      "A {@trap hunting snare|DMG} waits here for careless travelers.",
    ]},
  }, {
    id: "17b", key: "17b",
    points: [[0, 0], [50, 0], [50, 50], [0, 50]],
    entry: { name: "Statue Chamber", entries: [
      "A marble statue stands in the center of the room (a {@creature black pudding|MM} clings to it, waiting to drop).",
    ]},
  }],
};

{
  const room = automaticRoom(map.regions[0], new Set(map.regions.map((r) => r.id)));
  assert.ok(room.features.some((f) => f.kind === "trap" || f.kind === "secret" || f.check), "trap/DC prose yields features");
  assert.ok(room.markers.some((m) => m.type === "trap"), "trap tag still yields marker");
}

{
  const features = extractRegionFeatures(map.regions[1], new Set(["17b"]));
  assert.ok(features.some((f) => f.kind === "creature_hint" && /pudding/i.test(f.name)), "parenthetical ambush creature becomes creature_hint");
  const actors = automaticRoom(map.regions[1], new Set(["17b"])).creatures;
  assert.equal(actors.filter((c) => /pudding/i.test(c.name)).length, 0, "ambush parenthetical does not auto-spawn roster");
}

{
  const rooms = [{id:"05a",entry:{name:"Lantern room",entries:[{
    type:"inset",entries:[{
      type:"entries",name:"Bandit Captain",entries:[
        "Unless awakened by loud noises, Harria Valashtar (NE human {@creature bandit captain} with {@skill Performance} +4) sleeps on a cot by the south wall.",
        "A {@creature flesh golem} under Harria's control stands guard in the middle of the room.",
      ],
    }],
  }]}},{id:"05d",entry:{name:"Stone table",entries:[
    "Sitting in chairs around a long stone table are five human {@creature Bandit||bandits} (members of the Undertakers, all disguised as vampires) and a {@creature doppelganger} (disguised to look like a sixth human vampire).",
  ]}},{id:"review",entry:{name:"Hall",entries:[
    "A dead {@creature basilisk} lies beside the door.",
    "If the alarm sounds, two {@creature Goblin||goblins} stand guard here.",
    "A statue stands by the stairs (a {@creature black pudding|MM} clings to it, waiting to drop).",
  ]}}];
  const facts=rooms.map(room=>automaticRoom(room,new Set(rooms.map(({id})=>id))));
  const [captain,golem]=facts[0].creatures;
  assert.equal(captain.nickname,"Harria Valashtar");
  assert.equal(captain.startsAsleep,true);
  assert.equal(golem.count,1);
  assert.deepEqual(facts[1].creatures.map(({name,count,disguised})=>[name.toLowerCase(),count,disguised]),
    [["bandit",5,true],["doppelganger",1,true]]);
  assert.equal(facts[1].features.some(feature=>feature.kind==="creature_hint"),false);
  assert.deepEqual(facts[2].creatures,[]);
  assert.deepEqual(facts[2].unresolvedCreatures.map(record=>record.name),["basilisk","Goblin","black pudding"]);
  assert.ok(facts[2].features.some(feature=>feature.kind==="creature_hint" && feature.name==="black pudding"));
  const concealed=automaticRoom({id:"hall",entry:{name:"Hall",entries:[
    "Standing guard here are two {@creature Bandit||bandits} and a {@creature mimic} (disguised as a chest).",
    "Renn Daro (human {@creature bandit captain}) lies dead under the table.",
  ]}},new Set());
  assert.deepEqual(concealed.creatures.map(({name,count})=>[name,count]),[["Bandit",2]]);
  assert.ok(concealed.features.some(feature=>feature.kind==="creature_hint" && feature.name==="mimic"));

  const files={"data/adventures.json":{},"data/items-base.json":{baseitem:["Chain Shirt","Flute"].map(name=>({name,source:"PHB"}))},
    "data/bestiary/index.json":{MM:"bestiary-mm.json"},"data/bestiary/bestiary-mm.json":{
    monster:["Bandit Captain","Flesh Golem","Bandit","Doppelganger"].map(name=>dungeonLevelMonster(name,"MM")),
  }};
  globalThis.document={dispatchEvent(){},addEventListener(){}};
  globalThis.window={JSZip:{loadAsync:async()=>({files,file:path=>files[path] && {async:async()=>JSON.stringify(files[path])}})}};
  await attachArchive(new Blob(),"fixture.zip");
  const {populateScene}=await import("../dist/scene-populate.mjs");
  const {captureTemplateFromBattle,previewBattleFromTemplate}=await import("../dist/map-templates.mjs");
  const nextFloor={...map,key:"wdmm-fixture",id:"wdmm-fixture",module:"WDMM",regions:rooms.slice(0,2).map((room,index)=>({
    ...room,points:[[index*120,0],[index*120+120,0],[index*120+120,120],[index*120,120]],
  }))};
  const startingBattle={...newBattle(),_fromTemplate:{}};
  await populateScene(nextFloor,startingBattle);
  assert.equal(startingBattle.actors.length,8);
  assert.equal(startingBattle.actors.find(actor=>actor.statName==="Bandit Captain").name,"Harria Valashtar");
  const disguised=startingBattle.actors.filter(actor=>actor.origin==="05d");
  assert.equal(disguised.length,6);
  assert.ok(disguised.every(actor=>actor.disguised && !monsterArtKey(actor,nextFloor)));
  assert.equal(startingBattle.features.some(feature=>feature.kind==="creature_hint"),false);
  startingBattle.sceneReady=false;
  await populateScene(nextFloor,startingBattle);
  assert.equal(startingBattle.actors.length,8);
  const preview=await previewBattleFromTemplate(nextFloor,captureTemplateFromBattle(startingBattle));
  assert.ok(preview.actors.find(actor=>actor.statName==="Doppelganger")?.disguised);

  const nestText="A search of the manticores' nests yields the following: a chain shirt, a {@item flail|PHB}, a wooden flute (2 gp), a {@item pouch|PHB} containing 14 sp and 29 cp, a {@item pouch|PHB} containing 21 gp, and a silver necklace with a bloodstone pendant (250 gp).";
  const nests={id:"nests",key:"nests",entry:{name:"Nests",entries:[{type:"entries",name:"Treasure",entries:[nestText]}]},
    points:[[0,0],[100,0],[100,100],[0,100]]};
  const duplicatePolygon={...nests,key:"nests:2",points:[[100,0],[150,0],[150,100],[100,100]]};
  const market={id:"market",key:"market",entry:{name:"Market",entries:[
    "{@b Treasure}. The goblin guards have a total of 25 cp and 20 sp. Each costs 10 gp to bribe.",
    "A chest contains a {@item potion of healing|DMG} and 5 gp.",
    "If the king's arm is turned, a compartment opens and a {@item circlet of blasting|DMG} comes into view.",
    "The book can be sold for 7 gp.",
    "This area contains a cobweb-draped wooden coffin resting on a 2-foot-high block of gray stone.",
  ]},points:[[150,0],[250,0],[250,100],[150,100]]};
  const lootMap={...nextFloor,regions:[nests,duplicatePolygon,market]};
  const hoardBattle={...newBattle(),_fromTemplate:{}};
  await populateScene(lootMap,hoardBattle);
  const stores=hoardBattle.markers.filter(marker=>marker.type==="treasure");
  assert.equal(stores.length,2,"Duplicate polygons and conditional or carried loot do not add extra stashes");
  const hoard=stores.find(marker=>marker.origin==="nests");
  assert.deepEqual(hoard.lootCurrency,{sp:14,cp:29,gp:21});
  assert.deepEqual(hoard.items.map(({name,quantity,valueCp})=>[name.toLowerCase(),quantity,valueCp]),[
    ["chain shirt",1,undefined],["flail",1,undefined],["flute",1,200],["pouch",2,undefined],
    ["silver necklace with a bloodstone pendant",1,25000],
  ]);
  assert.deepEqual(stores.find(marker=>marker.origin==="market").lootCurrency,{gp:5});
  const looter=makeActor({id:"looter",name:"Delver",side:"party",x:hoard.x,y:hoard.y,hp:10,maxHp:10});
  hoardBattle.actors.push(looter);
  assert.throws(()=>takeLoot(hoardBattle,looter,hoard,lootMap),/Discover this treasure/);
  searchRegion(hoardBattle,looter,lootMap,()=>.99);
  takeLoot(hoardBattle,looter,hoard,lootMap);
  assert.deepEqual(looter.currency,{sp:14,cp:29,gp:21});
  assert.equal(looter.items.find(item=>item.reference==="phb|pouch").quantity,2);
  const saved=JSON.parse(JSON.stringify(hoardBattle));
  await populateScene(lootMap,saved);
  assert.equal(saved.markers.find(marker=>marker.id===hoard.id).looted,true);
}

{
  const baseline = [normalizeFeature({ id: "a", regionId: "025", kind: "trap", name: "Regex Trap", state: "hidden", surfaceText: "odd", truthText: "trap" })];
  const compiled = [normalizeFeature({ id: "b", regionId: "025", kind: "trap", name: "Compiled Trap", state: "hidden", surfaceText: "odd", truthText: "compiled", sourceExcerpt: "quote" })];
  const overrides = [normalizeFeature({ id: "b", regionId: "025", kind: "trap", name: "Override Trap", state: "hinted", surfaceText: "fixed", truthText: "override wins" })];
  const merged = mergeFeatureLayers({ baseline, compiled, overrides });
  // Id-overlay merge keeps unrelated baseline features in the same region.
  assert.equal(merged.length, 2);
  assert.equal(merged.find((f) => f.id === "b").name, "Override Trap");
  assert.equal(merged.find((f) => f.id === "b").state, "hinted");
  assert.equal(merged.find((f) => f.id === "a").name, "Regex Trap");
  assert.equal(stripSourceExcerpts(compiled)[0].sourceExcerpt, undefined);
}

{
  const overrides = authoredFeatureOverrides("LMoP", { id: "1ab" });
  assert.ok(overrides.length >= 3, "LMoP hideout ships sample overrides");
  assert.ok(overrides.some((f) => f.kind === "treasure" && /key/i.test(f.name)));
  assert.ok(overrides.some((f) => f.kind === "mechanism"));
  assert.ok(overrides.some((f) => f.kind === "secret"));
}

{
  const marker = featureFromMarker({ type: "treasure", name: "Chest", detail: "A locked chest.", hidden: true, items: [{ name: "Gem", quantity: 1 }] });
  assert.equal(marker.kind, "treasure");
  assert.equal(marker.state, "hidden");
  const board = markerFromFeature(marker);
  assert.equal(board.type, "treasure");
  assert.equal(board.hidden, true);
}

{
  const battle = newBattle();
  const hero = makeActor({
    id: "party:a", name: "Hero", side: "party", x: 2, y: 2, hp: 30, maxHp: 30,
    ability: { wis: 3, int: 2 }, skillBonuses: { perception: 5, investigation: 4 }, passivePerception: 15,
  });
  battle.actors = [hero];
  battle.features = [
    normalizeFeature({
      id: "qa|025|snare", regionId: "025", kind: "trap", name: "Snare", state: "hidden",
      surfaceText: "Muddy floor.", truthText: "A snare is here.", check: { skill: "perception", dc: 12 },
      passivePerceptionDC: 12, x: 3, y: 2,
      outcomes: [{ on: "success", effect: "reveal" }],
    }),
    normalizeFeature({
      id: "qa|025|empty-ish", regionId: "025", kind: "lore", name: "Scratch", state: "resolved",
      surfaceText: "Old marks.", truthText: "Old marks.", x: 4, y: 2,
    }),
  ];
  battle.markers = [];
  const tinyMap = {
    ...map,
    regions: [{
      ...map.regions[0],
      // Place the hero inside the region polygon in grid space via cellCenter expectations:
      // regionAt uses polygon in map pixel space; for tests stub regionAt via matching origin search.
    }],
  };

  // Direct feature APIs (region lookup uses regionAt; stub by putting hero cells and a fake region covering them).
  const playMap = {
    key: "qa", module: "LMoP", id: "1ab", cols: 40, rows: 20, width: 400, height: 200,
    size: 10, offsetX: 0, offsetY: 0, cellWidth: 10, cellHeight: 10,
    regions: [{
      id: "025", key: "025",
      points: [[0, 0], [400, 0], [400, 200], [0, 200]],
      entry: { name: "Trail", entries: ["Empty mud."] },
    }],
  };

  const hinted = applyPassiveFeatureHints(battle, playMap, hero);
  assert.ok(hinted.some((f) => f.id === "qa|025|snare"));
  assert.equal(battle.features[0].state, "hinted");

  // Search with a high roll should reveal.
  searchRegion(battle, hero, playMap, () => 0.99);
  assert.equal(battle.features[0].state, "revealed");
  assert.ok(battle.log.some((line) => /searches|discover|Snare|snare/i.test(line)));

  // Empty search messaging: clear features then search again.
  battle.features = [];
  searchRegion(battle, hero, playMap, () => 0.5);
  assert.ok(battle.log.at(-1).match(/nothing of note/i));

  battle.features = [normalizeFeature({
    id: "qa|025|lever", regionId: "025", kind: "mechanism", name: "Lever", state: "revealed",
    surfaceText: "A lever.", truthText: "Pulling the lever opens a gate.", x: 3, y: 2,
    outcomes: [{ on: "use", effect: "log", text: "The gate grinds open." }],
  })];
  useFeature(battle, hero, battle.features[0], playMap);
  assert.ok(battle.log.some((line) => /gate grinds open/i.test(line)));

  battle.features[0].state = "hinted";
  const hintedCard = featureCardModel(battle.features[0]);
  assert.equal(hintedCard.canUse, false, "hinted features cannot be Used yet");
  assert.equal(hintedCard.text, "A lever.", "hinted cards stay on surface text");
  assert.equal(hintedCard.check, undefined, "DC stays hidden until revealed");
  assert.throws(() => useFeature(battle, hero, battle.features[0], playMap), /Reveal this fully/);

  battle.features[0].check = {skill:"investigation",dc:13};
  hero.skillBonuses = {investigation:0};
  hero.inspiration = {id:"feature-inspiration",faces:6,expires:600};
  const outcomes = [.4,.99];
  const check = createInspirationReplay(hero.id,(state,random)=>investigateFeature(state,state.actors.find(actor=>actor.id===hero.id),state.features[0],playMap,random),
    ()=>outcomes.shift());
  assert.equal(check.inspect(battle).offer.kept,9);
  assert.equal(battle.features[0].state,"hinted");
  assert.ok(hero.inspiration);
  check.answer(true);
  assert.equal(check.commit(battle).success,true);
  assert.equal(hero.inspiration,undefined);
  assert.equal(battle.features[0].state,"revealed");

  const card = featureCardModel(battle.features[0]);
  assert.equal(card.canUse, true);
  assert.match(card.text, /gate|opens a gate/i);

  battle.features = [normalizeFeature({
    id: "qa|025|floor-snare", regionId: "025", kind: "trap", name: "Floor snare", state: "hidden",
    surfaceText: "Mud.", truthText: "A snare.", x: 2, y: 2,
    outcomes: [{ on: "trigger", effect: "log", text: "The snare snaps!" }],
  })];
  hero.x = 2; hero.y = 2;
  const sprung = triggerFeaturesAt(battle, hero, playMap);
  assert.equal(sprung.length, 1);
  assert.equal(battle.features[0].state, "triggered");
  assert.ok(battle.log.some((line) => /snare snaps/i.test(line)));
}

console.log("Room features: extraction, merge priority, overrides, Search/Investigate/Use, passive hints verified.");
