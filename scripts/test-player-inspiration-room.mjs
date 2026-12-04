import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {DatabaseSync} from "node:sqlite";
import {sessionRequest} from "../worker/session.mjs";
import {makeActor,newBattle,startInitiative} from "../dist/combat.mjs";
import {trainingMap} from "../dist/encounters.mjs";
import {answerPlayerInspiration,playerRollRecipe,startPlayerInspiration} from "../dist/player-inspiration.mjs";
import {commitRoomState} from "../dist/room-state.mjs";

const sqlite = new DatabaseSync(":memory:");
for (const file of (await readdir(new URL("../drizzle/",import.meta.url))).filter(file=>file.endsWith(".sql")).sort()) {
  sqlite.exec(await readFile(new URL("../drizzle/"+file,import.meta.url),"utf8"));
}
const DB = {
  prepare(sql) {
    let values = [];
    return {
      bind(...args) {values=args;return this;},
      async first() {return sqlite.prepare(sql).get(...values) ?? null;},
      async all() {return {results:sqlite.prepare(sql).all(...values)};},
      async run() {return {meta:{changes:Number(sqlite.prepare(sql).run(...values).changes)}};},
    };
  },
};
const origin = "https://wayfarer.test";
const seat = () => ({id:crypto.randomUUID(),cookies:new Map()});
const casterSeat = seat(), recipientSeat = seat(), unauthenticated = seat();
async function request(browser,path,method="GET",body) {
  const response = await sessionRequest(new Request(origin+path,{
    method,
    headers:{Origin:origin,"Content-Type":"application/json",Cookie:[...browser.cookies.values()].join("; ")},
    ...(body ? {body:JSON.stringify(body)} : {}),
  }),{DB});
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(";")[0];
    browser.cookies.set(pair.split("=")[0],pair);
  }
  return response;
}

const map = {...trainingMap,key:"inspiration-qa"};
const caster = makeActor({id:"party:caster",side:"party",name:"Caster",resolveDeath:true,x:2,y:2,hp:60,maxHp:60,
  initiative:100,spellDC:15,slots:{3:{current:1,maximum:1}}});
const recipient = makeActor({id:"party:recipient",side:"party",name:"Recipient",resolveDeath:true,x:4,y:2,hp:60,maxHp:60,
  initiative:15,inspiration:{id:"qa-inspiration",faces:8,expires:600}});
const enemy = makeActor({id:"enemy",name:"Enemy",x:11,y:6,hp:50,maxHp:50,initiative:-20});
const battle = {...newBattle(),actors:[caster,recipient,enemy],controllers:{
  [caster.id]:casterSeat.id,[recipient.id]:recipientSeat.id,
}};
startInitiative(battle,()=>.5);
const room = commitRoomState({room:{name:"Inspiration QA",kind:"campaign",adventure:"training"}},map,battle);
const created = await request(casterSeat,"/api/sessions","POST",{map,state:room});
assert.equal(created.status,201);
const path = "/api/sessions/"+(await created.json()).id;
for (const [browser,username] of [[casterSeat,"Caster"],[recipientSeat,"Recipient"]]) {
  assert.equal((await request(browser,path+"/players","POST",{controller:browser.id,username})).status,200);
}
const read = async browser => (await request(browser,path)).json();
const save = (browser,snapshot,controller=browser.id) => request(browser,path,"PUT",{...snapshot,controller});
const initial = await read(casterSeat);
const spell = {name:"Fireball",key:"fireball",reference:"phb|fireball",level:3,edition:"2014"};
const intent = playerRollRecipe("spell",caster,null,{spell,slot:3},{map,square:{x:7,y:2}});
assert.equal(startPlayerInspiration(initial.state.battle,map,intent,{seed:1}),false);
assert.equal((await save(casterSeat,initial)).status,200);
const reloaded = await read(recipientSeat);
assert.equal(reloaded.state.battle.actors[0].slots[3].current,1);
assert.equal(reloaded.state.battle.playerInspiration.offer.actorId,recipient.id);
const denied = structuredClone(reloaded);
delete denied.state.battle.playerInspiration;
assert.equal((await save(casterSeat,denied)).status,403,"the acting player's seat cannot answer the other player's roll");
assert.equal((await save(unauthenticated,denied,recipientSeat.id)).status,403,"a bare recipient controller ID has no authority");
assert.equal(answerPlayerInspiration(reloaded.state.battle,map,{answer:true,seat:recipientSeat.id}),true);
assert.equal((await save(recipientSeat,reloaded)).status,200);
assert.equal((await save(recipientSeat,reloaded)).status,409,"a stale retry cannot run the pending spell again");
const final = (await read(casterSeat)).state.battle;
assert.equal(final.actors[0].slots[3].current,0);
assert.equal(final.actors[1].inspiration,undefined);
assert.ok(final.actors[1].hp<60);
assert.equal(final.playerInspiration,undefined);
console.log("Shared Inspiration belongs to the recipient, survives a room reload, and commits damage and resources once.");
