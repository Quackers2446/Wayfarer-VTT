import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { levelFromEarnedXp, creationLevelCap } from "../dist/campaign-progression.mjs";
import { makeActor, newBattle, castSpell, startInitiative, deathSave, recoverDownedCharacter, canTakeTurn } from "../dist/combat.mjs";
import { commitRoomState } from "../dist/room-state.mjs";
import { trainingMap } from "../dist/encounters.mjs";
import { ypDefaultMap, seedYpHubScene, hubActions, runHubAction, planHubDeparture, expeditionStateForParties } from "../dist/hub-quests.mjs";
import {createSession,retryRoomRequest} from '../dist/multiplayer.mjs';
import { canWithdrawDefeatedParty, fallenSeats, partyHasRecoveryTurn, replaceFallenCharacter, resurrectFallenCharacter } from "../dist/party-recovery.mjs";
import { MAX_PARTY_SIZE, partyFull, partyMembers } from "../dist/parties.mjs";
import {createSpellCommand} from "../dist/session-commands.mjs";
import { sessionRequest } from "../worker/session.mjs";

const db = new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys=ON");
for (const name of (await readdir(new URL("../drizzle/", import.meta.url))).filter((file) => file.endsWith(".sql")).sort()) {
  db.exec(await readFile(new URL("../drizzle/"+name,import.meta.url),"utf8"));
}
const DB = {
  prepare(sql) {
    let args=[];
    return {
      bind(...values) { args=values;return this; },
      async first() { return db.prepare(sql).get(...args) ?? null; },
      async all() { return {results:db.prepare(sql).all(...args)}; },
      async run() { return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}; },
    };
  },
  async batch(statements) {return Promise.all(statements.map(statement=>statement.run()));},
};
const origin="https://recovery.test";
const api=(path,method="GET",body,cookie)=>sessionRequest(new Request(origin+path,{
  method,headers:{Origin:origin,"Content-Type":"application/json",...(cookie&&{Cookie:cookie})},
  body:body==null?undefined:JSON.stringify(body),
}),{DB});

const a=crypto.randomUUID(), b=crypto.randomUUID();
const fighter=(id,x,y,options={})=>makeActor({id,name:id,side:"party",resolveDeath:true,hp:10,maxHp:10,x,y,...options});
const hubMap=ypDefaultMap(), hub=newBattle();
hub.actors=[fighter("Fallen",9,11),fighter("Ally",10,11),fighter("Rival",14,11,{partyId:"party-2"})];
hub.controllers={Fallen:a,Ally:b,Rival:b};
seedYpHubScene(hubMap,hub);
hub.story.hub.quest="accepted";
const planA=planHubDeparture(hub,hub.actors[0],"separate"),planB=planHubDeparture(hub,hub.actors[2],"separate");
assert.notEqual(planA.id,planB.id);
const hubState=commitRoomState({room:{name:"Shared tavern",kind:"hub",adventure:"YPHub"}},hubMap,hub);
const departureA=expeditionStateForParties(hubState,planA),departureB=expeditionStateForParties(hubState,planB);
assert.deepEqual(departureA.battle.actors.map(a=>a.id),["Fallen","Ally"]);
assert.deepEqual(departureB.battle.actors.map(a=>a.id),["Rival"]);

const map={...trainingMap,module:"LMoP",key:"recovery-field"};
const battle=departureA.battle;
const fallen=battle.actors[0], ally=battle.actors[1];
Object.assign(fallen,{x:3,y:3,initiative:20,items:[{name:"Ring"}],earnedXp:900,level:9});
Object.assign(ally,{x:4,y:3,initiative:10});
battle.actors.push(makeActor({id:"foe",name:"Foe",hp:5,x:9,y:3}));
startInitiative(battle,()=>.5);
fallen.hp=0;
fallen.failures=2;
assert.equal(fallenSeats(battle,a).length,0);
assert.equal(partyHasRecoveryTurn(battle,"party-1"),true);
assert.equal(canWithdrawDefeatedParty(battle,fallen,a),false,"a conscious party member can still fight");
const wiped=structuredClone(battle);
wiped.actors.find(actor=>actor.id===ally.id).hp=0;
assert.equal(partyHasRecoveryTurn(wiped,"party-1"),true,"death saves are still possible");
assert.equal(canWithdrawDefeatedParty(wiped,wiped.actors[0],a),true,"all-down parties can evacuate before rolling more death saves");
assert.equal(canWithdrawDefeatedParty(wiped,wiped.actors[0],b),false,"another player's seat cannot initiate that withdrawal");
deathSave(battle,fallen,()=>.1);
assert.equal(fallen.dead,true);
assert.deepEqual(fallenSeats(battle,a).map(actor=>actor.id),["Fallen"]);
assert.equal(fallenSeats(battle,b).length,0);

const create = await api("/api/sessions","POST",{map,state:commitRoomState({room:{name:"Party A",kind:"campaign",adventure:"LMoP"}},map,battle)});
assert.equal(create.status,201);
const {id}=await create.json(),path="/api/sessions/"+id;
const player = await api(path+"/players","POST",{controller:a,username:"Alice"});
assert.equal(player.status,200);
const cookie=player.headers.getSetCookie()[0].split(";")[0];
assert.deepEqual(await (await api("/api/character-level-limit?controller="+a)).json(),{highestLevel:3,maxLevel:2});
assert.deepEqual(await (await api("/api/character-level-limit?controller="+a+"&campaign="+crypto.randomUUID())).json(),{highestLevel:1,maxLevel:1});
const {state,revision}=await (await api(path)).json();
const beforeOther = JSON.stringify(departureB);
const resurrection=structuredClone(state);
const beforeCurrency={gp:7};
resurrection.battle.actors[0].currency=beforeCurrency;
assert.throws(()=>resurrectFallenCharacter(resurrection.battle,map,fallen.id,{controller:b}),/seat/);
const revived=resurrectFallenCharacter(resurrection.battle,map,fallen.id,{controller:a});
assert.equal(revived.hp,revived.maxHp);
assert.deepEqual(revived.currency,{gp:7});
assert.equal(revived.items[0].name,"Ring");
assert.equal(resurrection.battle.controllers[revived.id],a);
assert.equal(resurrection.battle.sharedEnded[revived.id],true);
assert.equal((await api(path,"PUT",{revision,state:resurrection,controller:a})).status,403);
assert.equal((await (await api("/api/game-settings")).json()).freeResurrection,true);
db.prepare("UPDATE game_settings SET enabled=0 WHERE key='free-resurrection'").run();
assert.equal((await api(path,"PUT",{revision,state:resurrection,controller:a},cookie)).status,403);
db.prepare("UPDATE game_settings SET enabled=1 WHERE key='free-resurrection'").run();
assert.equal((await api(path,"PUT",{revision,state:resurrection,controller:a},cookie)).status,200);
const revivedRoom=await(await api(path)).json();
assert.equal(revivedRoom.state.battle.actors.find(actor=>actor.id===revived.id).dead,false);
assert.equal((await api(path,"PUT",{revision:revivedRoom.revision,state,controller:a},cookie)).status,200);
const replacedRevision=revivedRoom.revision+1;
const newActor=fighter("Replacement",null,null);
replaceFallenCharacter(state.battle,map,fallen.id,newActor,{controller:a,random:()=>.5});
assert.equal(canTakeTurn(state.battle,newActor),false,"Replacement cannot act in the current round");
assert.equal(state.battle.sharedEnded[newActor.id],true);
assert.equal(state.battle.controllers[newActor.id],a);
assert.equal(state.battle.actors.find(actor=>actor.id===fallen.id).items[0].name,"Ring");
assert.equal(partyMembers(state.battle,"party-1").length,2);
assert.equal((await api(path,"PUT",{revision:replacedRevision,state,controller:a})).status,403,"A controller value alone cannot transfer a seat");
assert.equal((await api(path,"PUT",{revision:replacedRevision,state,controller:a},cookie)).status,200);
assert.equal((await api(path,"PUT",{revision:replacedRevision,state,controller:a},cookie)).status,409,"Retries cannot fill the seat twice");
assert.equal(JSON.stringify(departureB),beforeOther);
assert.deepEqual(await (await api("/api/character-level-limit?controller="+a)).json(),{highestLevel:3,maxLevel:2});

// A spell revives a party member through an authorized caster's action and material payment.
const spell={name:"Revivify",key:"revivify",reference:"phb|revivify",source:"PHB",edition:"2014",level:3,prepared:true};
const rescue=newBattle();
rescue.actors=[
  fighter("Casualty",3,3,{dead:true,hp:0,defeatedAt:Date.now()-1000,defeatedElapsed:0}),
  fighter("Cleric",4,3,{spells:[spell],slots:{3:{maximum:1,current:1}},items:[{name:"Diamond",valueCp:30000,quantity:1}]}),
];
rescue.controllers={Casualty:a,Cleric:b};
const rescueCreated=await api("/api/sessions","POST",{map,state:commitRoomState({room:{name:"Spell recovery",kind:"campaign",adventure:"LMoP"}},map,rescue)});
assert.equal(rescueCreated.status,201);
const rescuePath="/api/sessions/"+(await rescueCreated.json()).id;
const clericSeat=await api(rescuePath+"/players","POST",{controller:b,username:"Bea"});
const clericCookie=clericSeat.headers.getSetCookie()[0].split(";")[0];
const rescueBefore=await (await api(rescuePath)).json();
const rescueAfter=structuredClone(rescueBefore.state);
castSpell(rescueAfter.battle,rescueAfter.battle.actors[1],rescueAfter.battle.actors[0],spell,3,{map});
const rescueSave={revision:rescueBefore.revision,state:rescueAfter,controller:b,
  command:createSpellCommand("Cleric",{spell:"phb|revivify",slot:3,target:"Casualty"})};
const unpaid=structuredClone(rescueSave);
unpaid.state.battle.actors[1].items=rescueBefore.state.battle.actors[1].items;
db.prepare("UPDATE game_settings SET enabled=0 WHERE key='free-resurrection'").run();
assert.equal((await api(rescuePath,"PUT",unpaid,clericCookie)).status,403);
assert.equal((await api(rescuePath,"PUT",rescueSave,clericCookie)).status,200);
const rescued=(await (await api(rescuePath)).json()).state.battle;
assert.equal(rescued.actors[0].hp,1);
assert.equal(rescued.controllers.Casualty,a);
assert.equal(rescued.actors[1].items.length,0);
db.prepare("UPDATE game_settings SET enabled=1 WHERE key='free-resurrection'").run();

const injured=fighter("Scout",4,4,{hp:0,failures:2});
const alone={...newBattle(),actors:[injured]};
recoverDownedCharacter(alone,injured,{random:()=>.1});
assert.equal(injured.dead,true);
const stable=fighter("Stable",4,4,{hp:0,stable:true});
recoverDownedCharacter({...newBattle(),actors:[stable]},stable,{random:()=>0});
assert.equal(stable.hp,1);
const inWell=fighter("Delver",22,12,{currency:{}});
hub.actors.push(inWell);
assert.ok(hubActions(hub,hubMap,inWell).some(action=>action.id==="call-winch"));
runHubAction("call-winch",hub,hubMap,inWell);
assert.equal(inWell.winchDebtGp,1);
assert.deepEqual([inWell.x,inWell.y],[18,12]);
assert.equal(creationLevelCap(levelFromEarnedXp(0)),1);
assert.equal(creationLevelCap(levelFromEarnedXp(48000)),5);
assert.equal(creationLevelCap(levelFromEarnedXp(355000)),10);
console.log("Separate party expeditions, final death saves, authenticated seat replacement, corpse loot, level cap and well recovery verified.");

const roster = newBattle();
roster.actors = Array.from({length:12},(_,i)=>fighter("Adventurer "+i,3+i%6,22+Math.floor(i/6),{
  partyId:i<6?"party-1":"party-2",
}));
roster.controllers = Object.fromEntries(roster.actors.map(actor=>[actor.id,crypto.randomUUID()]));
assert.equal(MAX_PARTY_SIZE,6);
assert.ok(partyFull(roster,"party-1") && partyFull(roster,"party-2"));
const rosterA = roster.actors[0];
const rosterB = roster.actors[6];
seedYpHubScene(hubMap,roster);
const stateForRoster = commitRoomState({room:{name:"Six each",kind:"hub",adventure:"YPHub"}},hubMap,roster);
const fullHub = await api("/api/sessions","POST",{map:hubMap,state:stateForRoster});
assert.equal(fullHub.status,201);
const {id:fullHubId}=await fullHub.json();
const fullHubPath="/api/sessions/"+fullHubId;
const {state: savedRoster,revision: rosterRevision}=await (await api(fullHubPath)).json();
assert.equal(Object.keys(savedRoster.battle.controllers).length,12);
const overfilled = structuredClone(savedRoster);
overfilled.battle.actors.find(actor=>actor.id===rosterB.id).partyId="party-1";
assert.equal((await api(fullHubPath,"PUT",{revision:rosterRevision,state:overfilled})).status,400);
assert.equal((await api("/api/sessions","POST",{map:hubMap,state:overfilled})).status,400);

let rosterSeatCookie;
async function launchRoster(mode) {
  const launch = structuredClone(savedRoster);
  planHubDeparture(launch.battle,rosterA,mode);
  const second = planHubDeparture(launch.battle,rosterB,mode);
  const plan = mode==="together" ? second : launch.battle.story.hubExpeditions["party-1"];
  const current = await (await api(fullHubPath)).json();
  assert.equal((await api(fullHubPath,"PUT",{revision:current.revision,state:launch})).status,200);
  const initiator = launch.battle.controllers[rosterA.id];
  const seat = await api(fullHubPath+"/players","POST",{controller:initiator,username:"Leader"},rosterSeatCookie);
  assert.equal(seat.status,200);
  const next = expeditionStateForParties(launch,plan);
  const room = {name:"Six each "+mode,kind:"campaign",adventure:"LMoP",hubSession:fullHubId,expeditionPartyIds:plan.partyIds};
  const state = commitRoomState({room},map,next.battle);
  rosterSeatCookie=seat.headers.getSetCookie()[0]?.split(";")[0] ?? rosterSeatCookie;
  const response = await api("/api/sessions","POST",{map,state,controller:initiator,expeditionId:plan.id},rosterSeatCookie);
  assert.equal(response.status,201);
  const {id} = await response.json();
  if (mode==='together') {
    const requests=[];
    const originalFetch=globalThis.fetch;
    try {
      globalThis.fetch=async (path,init)=>{
        requests.push(init.body);
        const result=await api(path,init.method,JSON.parse(init.body),rosterSeatCookie);
        if (requests.length===1) throw new TypeError('Failed to fetch');
        return result;
      };
      const resumed=await createSession(map,state,null,new Map(),initiator,plan.id);
      assert.equal(resumed.id,id,'retrying a lost expedition response opens the reserved room');
      assert.deepEqual(requests,[requests[0],requests[0]],'the retry uses the identical expedition request');
    } finally { globalThis.fetch=originalFetch; }
  }
  const stored = await (await api("/api/sessions/"+id)).json();
  assert.equal(Object.keys(stored.state.battle.controllers).length,mode==="together"?12:6);
  const updatedHub = await (await api(fullHubPath)).json();
  const plans = updatedHub.state.battle.story.hubExpeditions;
  assert.ok(plans["party-1"].openedAt > 0);
  assert.equal(plans["party-2"].openedAt,mode==="together" ? plans["party-1"].openedAt : undefined);
}

await launchRoster("separate");
await launchRoster("together");
let invalidAttempts=0;
const permission=Object.assign(new Error('Claim a character first.'),{status:403});
await assert.rejects(retryRoomRequest(()=>{ invalidAttempts++; throw permission; }),error=>error===permission);
assert.equal(invalidAttempts,1,'a player permission error does not retry');
console.log("Six per party, all twelve claims, seventh-member rejection and separate/joint expeditions verified.");
