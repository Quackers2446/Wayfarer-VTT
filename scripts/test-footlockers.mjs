// Each character's chest in the Driftwood: what goes in, what weighs nothing, and that the account keeps it.
import assert from 'node:assert/strict';
import {armorClass,canStand,makeActor,newBattle} from '../dist/combat.mjs';
import {equippedAttacks} from '../dist/equipment.mjs';
import {driftwoodMap} from '../dist/driftwood-tavern.mjs';
import {FOOTLOCKER_SPOTS,footlockerPanel,footlockers,moveStash,stashWeight} from '../dist/footlockers.mjs';
import {applyEconomy,applyRecordEconomy,besideStash,economyOf,syncActorEconomy} from '../dist/character-sync.mjs';
import {hubActions,seedYpHubScene} from '../dist/hub-quests.mjs';
import {MAX_PARTIES,MAX_PARTY_SIZE} from '../dist/parties.mjs';
import {carriedWeight,overloaded} from '../dist/survival.mjs';

const pack=()=>[
  {name:'Chain mail',weight:55,instanceId:'mail',equippedBy:'party:a',attunedBy:'party:a'},
  {name:'Rations',weight:2,quantity:10,reference:'rations|phb'},
  {name:'Potion of healing',weight:.5,quantity:2,reference:'potion of healing|phb'},
  {name:'Cursed blade',weight:3,curseBound:true},
  {name:'Cellar key',weight:0,delveLoot:'run'},
];
const hero=(id,extra={})=>makeActor({id,name:id.slice(6).toUpperCase(),side:'party',level:3,hp:24,maxHp:24,strength:8,x:14,y:2,
  items:pack(),currency:{gp:120},...extra});
const room=()=>{
  const battle=newBattle();
  battle.actors.push(hero('party:a'),hero('party:b',{x:8,y:12}));
  seedYpHubScene(driftwoodMap,battle);
  return battle;
};

// Every character the room can hold has a spot, on open floor, clear of doors, starts and patrons.
{
  const {grid,start}=driftwoodMap.pixel;
  assert.ok(FOOTLOCKER_SPOTS.length>=MAX_PARTIES*MAX_PARTY_SIZE);
  assert.equal(new Set(FOOTLOCKER_SPOTS.map(spot=>spot.x+':'+spot.y)).size,FOOTLOCKER_SPOTS.length);
  const patrons=room().actors.filter(actor=>actor.side!=='party');
  for(const {x,y} of FOOTLOCKER_SPOTS){
    assert.equal(grid[y][x],'.',`${x},${y} is open floor`);
    assert.ok(!start.some(([sx,sy])=>sx===x&&sy===y),`${x},${y} is not a starting square`);
    assert.ok(!patrons.some(actor=>actor.x===x&&actor.y===y),`${x},${y} is free of patrons`);
  }
}

// One chest each, and only its owner standing beside it is offered it.
{
  const battle=room(),[a,b]=battle.actors;
  assert.deepEqual(footlockers(battle,driftwoodMap).map(chest=>chest.actorId),['party:a','party:b']);
  const offered=actor=>hubActions(battle,driftwoodMap,actor,{}).some(action=>action.id==='footlocker');
  assert.ok(offered(a));
  assert.ok(!offered(b),'B is across the room');
  Object.assign(b,{x:14,y:1});
  assert.ok(!offered(b),'beside A’s chest but not their own');
  assert.throws(()=>moveStash(battle,driftwoodMap,b,{to:'chest',key:'rations|phb'}),/Stand beside your chest/);
}

// A chest is stood beside, never on: only the chests in use take their squares.
{
  const battle=room(),[a,b]=battle.actors;
  assert.ok(!canStand(battle,a,15,2,driftwoodMap));
  assert.ok(!canStand(battle,a,15,3,driftwoodMap));
  assert.ok(canStand(battle,a,15,4,driftwoodMap),'no third character, no third chest');
  // Someone joining finds their square cleared.
  Object.assign(b,{x:15,y:4});
  battle.actors.push(hero('party:c',{x:9,y:9}));
  seedYpHubScene(driftwoodMap,battle);
  assert.ok(!(b.x===15&&b.y===4));
  assert.ok(!canStand(battle,a,15,4,driftwoodMap));
  battle.actors.pop();
  seedYpHubScene(driftwoodMap,battle);
  assert.ok(canStand(battle,a,15,4,driftwoodMap));
}

// Goods and coin go in and come back, and what is stored weighs nothing.
{
  const battle=room(),a=battle.actors[0];
  assert.ok(overloaded(a)===false);
  const before=carriedWeight(a);
  moveStash(battle,driftwoodMap,a,{to:'chest',key:'mail'});
  assert.equal(carriedWeight(a),Math.round((before-55)*10)/10);
  assert.equal(stashWeight(a),55);
  assert.equal(a.stash.items[0].equippedBy,undefined);
  assert.equal(a.stash.items[0].attunedBy,undefined);
  moveStash(battle,driftwoodMap,a,{to:'chest',key:'rations|phb',quantity:'3'});
  assert.equal(a.items.find(item=>item.name==='Rations').quantity,7);
  assert.equal(a.stash.items.find(item=>item.name==='Rations').quantity,3);
  moveStash(battle,driftwoodMap,a,{to:'chest',key:'potion of healing|phb'});
  assert.deepEqual(a.potions??[],[],'stored potions are not to hand');
  moveStash(battle,driftwoodMap,a,{to:'chest',coin:'gp'});
  assert.equal(a.currency.gp,0);
  assert.equal(a.stash.currency.gp,120);
  moveStash(battle,driftwoodMap,a,{to:'pack',coin:'gp'});
  moveStash(battle,driftwoodMap,a,{to:'pack',key:'rations|phb',quantity:'all'});
  assert.equal(a.currency.gp,120);
  assert.equal(a.items.find(item=>item.name==='Rations').quantity,10);
  moveStash(battle,driftwoodMap,a,{to:'pack',key:'potion of healing|phb'});
  assert.equal(a.potions.length,1);
  assert.throws(()=>moveStash(battle,driftwoodMap,a,{to:'chest',key:'cursed blade'}),/cursed/);
  assert.throws(()=>moveStash(battle,driftwoodMap,a,{to:'chest',key:'delve:run:cellar key'}),/temporary/);
  assert.throws(()=>moveStash(battle,driftwoodMap,a,{to:'pack',key:'rations|phb'}),/no longer there/);
  battle.round=1;
  assert.throws(()=>moveStash(battle,driftwoodMap,a,{to:'chest',key:'rations|phb'}),/fight/);
  const html=footlockerPanel(a,{status:'<b>'});
  assert.match(html,/Chain mail/);
  assert.match(html,/&lt;b&gt;/);
}

// Armor and weapons left behind are left behind, even where only the sheet says they are worn.
{
  const gear=[{name:'Chain Mail',weight:55,type:'HA',ac:16,instanceId:'mail'},{name:'Shield',weight:6,type:'S',instanceId:'shield'},
    {name:'Battleaxe',weight:4,instanceId:'axe'}];
  const battle=room(),a=battle.actors[0];
  Object.assign(a,{items:structuredClone(gear),ac:18,ability:{str:3,dex:2},sheetEdits:{armor:'chain-mail',shield:true},
    attacks:[{name:'Battleaxe'},{name:'Dagger'},{name:'Unarmed Strike',unarmed:true}]});
  const swings=()=>equippedAttacks(a).map(attack=>attack.name);
  assert.equal(armorClass(a,battle),18);
  moveStash(battle,driftwoodMap,a,{to:'chest',key:'mail'});
  assert.equal(armorClass(a,battle),14,'no armour: 10 + Dexterity, and the shield');
  moveStash(battle,driftwoodMap,a,{to:'chest',key:'shield'});
  assert.equal(armorClass(a,battle),12);
  moveStash(battle,driftwoodMap,a,{to:'chest',key:'axe'});
  assert.deepEqual(swings(),['Dagger','Unarmed Strike']);
  moveStash(battle,driftwoodMap,a,{to:'pack',key:'mail'});
  moveStash(battle,driftwoodMap,a,{to:'pack',key:'shield'});
  moveStash(battle,driftwoodMap,a,{to:'pack',key:'axe'});
  assert.equal(armorClass(a,battle),18,'taken back, they go back on');
  assert.ok(swings().includes('Battleaxe'));
  assert.ok(a.items.every(item=>!('wasWorn' in item)));
}

// The account record keeps the chest, and every room of the character's ends up agreeing without copies.
{
  const record={id:'a',items:pack(),currency:{gp:120},xp:0};
  const battle=room(),a=battle.actors[0];
  const elsewhere=hero('party:a');
  for(const actor of [a,elsewhere])syncActorEconomy(actor,record);
  const count=(holder,name)=>(holder?.items??[]).filter(item=>item.name===name).reduce((sum,item)=>sum+(item.quantity??1),0);
  const agree=(holder,carried,stored,gold,kept)=>{
    assert.equal(count(holder,'Rations'),carried);
    assert.equal(count(holder.stash,'Rations'),stored);
    assert.equal(holder.currency.gp??0,gold);
    assert.equal(holder.stash?.currency.gp??0,kept);
  };
  moveStash(battle,driftwoodMap,a,{to:'chest',key:'rations|phb',quantity:4});
  moveStash(battle,driftwoodMap,a,{to:'chest',coin:'gp'});
  syncActorEconomy(a,record);
  agree(record,6,4,0,120);
  syncActorEconomy(elsewhere,record);
  agree(elsewhere,6,4,0,120);
  syncActorEconomy(a,record);
  agree(a,6,4,0,120);
  agree(record,6,4,0,120);
  // Emptied again: the empty chest is still a fact, and is not refilled by an old copy.
  moveStash(battle,driftwoodMap,a,{to:'pack',key:'rations|phb'});
  moveStash(battle,driftwoodMap,a,{to:'pack',coin:'gp'});
  syncActorEconomy(a,record);
  syncActorEconomy(elsewhere,record);
  agree(record,10,0,120,0);
  agree(elsewhere,10,0,120,0);
  // A source that knows nothing of chests, such as a shop receipt, leaves one alone.
  moveStash(battle,driftwoodMap,a,{to:'chest',key:'rations|phb'});
  const {stash,...receipt}=economyOf(a);
  applyEconomy(a,receipt);
  assert.equal(count(a.stash,'Rations'),10);
  const kept={...record};
  applyRecordEconomy(kept,receipt);
  assert.deepEqual(kept.stash,record.stash);
  assert.equal('stash' in economyOf({items:[]}),false);
}

// Importing the sheet again does not fill the pack with a second copy of what is in the chest.
{
  const stash={items:[{name:'Chain Mail',quantity:1},{name:'Rations',quantity:4}],currency:{gp:100}};
  const pack=besideStash({items:[{name:'chain mail'},{name:'Rations',quantity:10},{name:'Rope'}],currency:{gp:120,sp:3}},stash);
  assert.deepEqual(pack.items,[{name:'Rations',quantity:6},{name:'Rope'}]);
  assert.deepEqual(pack.currency,{gp:20,sp:3});
}

console.log('ok footlockers');
