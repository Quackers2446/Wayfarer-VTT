// Things to do on a delve floor besides fighting: pots, kegs and egg sacs to smash; parts to cut
// from the fallen; shrines, springs, peddlers and lever puzzles.
import {actorIsUp,canTakeTurn,distanceFt,heal,incapacitated,lineClear,log,recordDamage,rollDice,savingThrow,turnView,weaponTurnReason} from './combat.mjs';
import {withActionEvent} from './action-events.mjs';
import {spendStormAttack} from './thundersmith-play.mjs';
import {resistKnockdown} from './artificer-play.mjs';
import {grantInventoryItem,syncRewardSheets,takeLoot,withinReach} from './world-interactions.mjs';
import {coinText,coinValueText,creditCoins,rewardCoins} from './coin-purse.mjs';
import {monsterParts} from './shop-stock.mjs';
import {atHeight} from './elevation.mjs';
import {delveLevel} from './hub-expeditions.mjs';
import {delveLootBlock} from './delve-result.mjs';
import {activeDelveId,addDelveCoins,delveFunds,spendDelveFunds} from './delve-purse.mjs';
import {addEnvironmentZone} from './custom-spells.mjs';
import {environmentRule} from './adventure-schema.mjs';
import {changeSceneLighting,sceneLighting} from './adventure-lighting.mjs';
import {normalizedMapPoint} from './adventure-projection.mjs';
import {vaultChallenge,vaultControl,vaultMatches,vaultReadout} from './delve-puzzles.mjs';
import {tell} from './delve-scenes.mjs';
import {questCard,useQuestFixture} from './delve-quest.mjs';

const fail=message=>{throw Error(message);};
const partNamed=new Map(monsterParts.map(offer=>[offer.item.name,offer]));
/** A stack of a sellable part, as an inventory item. */
export const part=(name,quantity=1)=>({...partNamed.get(name).item,quantity});

// ---------- parts from the fallen ----------
// Stat block name to [part, fewest, most].
const HARVEST={
  'magma mephit':[['Ember gland',1,1]],'fire snake':[['Ember gland',1,1]],'hell hound':[['Ember gland',1,2]],azer:[['Azer brass',1,1]],
  salamander:[['Salamander scale',1,3]],'helmed horror':[['Enchanted steel',1,2]],'black dragon wyrmling':[['Dragon scale',1,2]],
  'red dragon wyrmling':[['Dragon scale',1,3]],'young red dragon':[['Dragon scale',3,6]],
  'giant spider':[['Spider eye',2,4],['Spider silk',1,1]],'giant wolf spider':[['Spider eye',1,2]],skeleton:[['Old bone',1,2]],zombie:[['Old bone',1,1]],
  ghoul:[['Ghoul claw',1,2]],shadow:[['Shadow residue',1,1]],'flying sword':[['Enchanted steel',1,1]],'animated armor':[['Enchanted steel',1,2]],
  wight:[['Wight signet',1,1]],mummy:[['Grave wrappings',1,2]],'vampire spawn':[['Vampire fang',1,2]],
  troglodyte:[['Troglodyte gland',1,1]],'kuo-toa':[['Kuo-toa scale',1,3]],drow:[['Drow house badge',1,1]],'myconid adult':[['Myconid spores',1,2]],
  darkmantle:[['Darkmantle hide',1,1]],'quaggoth spore servant':[['Quaggoth pelt',1,1]],quaggoth:[['Quaggoth pelt',1,1]],duergar:[['Duergar steel',1,1]],
  grick:[['Grick beak',1,1]],'gibbering mouther':[['Mouther eye',1,4]],grell:[['Grell beak',1,1]],'hook horror':[['Hook horror claw',1,2]],
  'umber hulk':[['Umber hulk mandible',1,2]],drider:[['Drider venom sac',1,1],['Spider silk',1,3]],
};
const whole=(random,low,high)=>low+Math.floor(random()*(high-low+1));
/** What a creature can be cut up for. Small fry are not always worth it; a lord gives twice as much. */
export function monsterLoot(name,{cr=1,leader=false,random=Math.random}={}){
  const table=HARVEST[String(name).toLowerCase()];
  if(!table||cr<1&&!leader&&random()>=.6)return [];
  return table.map(([item,low,high])=>part(item,whole(random,low,high)*(leader?2:1)));
}

// ---------- breaking things ----------
// Small change found in breakable scenery.
const coins=(random,level)=>({lootCurrency:rewardCoins(random()<.5?whole(random,2,8)*level:10*whole(random,1,2)*Math.ceil(level/2),random)});
const potion={name:'Potion of Healing',reference:'dmg|potion of healing',magic:true,formula:'2d4+2',quantity:1};
const ration={name:'Rations (1 day)',reference:'rations (1 day)|phb',weight:2,quantity:1};
/** `loot` says what may fall out; `burst` is what happens to whoever is beside it. */
export const BREAKABLE={
  pot:{name:'Clay pot',loot:(random,level)=>random()<.3?coins(random,level):random()<.1?{items:[potion]}:null},
  crate:{name:'Crate',loot:(random,level)=>random()<.3?{items:[ration]}:random()<.3?coins(random,level):null},
  barrel:{name:'Barrel',loot:(random,level)=>random()<.2?{items:[ration]}:random()<.15?coins(random,level):null},
  table:{name:'Table'},
  coffin:{name:'Coffin',loot:(random,level)=>random()<.5?coins(random,level):{items:[part('Old bone',whole(random,1,3))]}},
  books:{name:'Bookshelf',loot:random=>random()<.2?{items:[{name:'Spell Scroll of Magic Missile',reference:'dmg|spell scroll of magic missile',magic:true,quantity:1,
    scroll:{name:'Magic Missile',rank:1,reference:'phb|magic missile',timing:'action',dc:13,attack:5},detail:'One use · level 1'}]}:null},
  bones:{name:'Bone pile',loot:random=>({items:[part('Old bone',whole(random,1,3))]})},
  keg:{name:'Powder keg',burst:{save:'dex',type:'fire',text:'goes up in a sheet of flame'}},
  mushrooms:{name:'Mushroom cluster',loot:random=>({items:[part('Glowcap',whole(random,1,3))]})},
  eggsac:{name:'Egg sac',loot:random=>({items:[part('Spider eye',whole(random,1,4))]})},
  ore:{name:'Crystal cluster',loot:random=>({items:[part('Underdark crystal',whole(random,1,2))]})},
  gaspod:{name:'Gas pod',burst:{save:'con',type:'poison',text:'bursts into a choking cloud'}},
  ingots:{name:'Ingot stack',loot:random=>random()<.4?{items:[part('Iron ingot')]}:null},
  dicetable:{name:'Dice table',loot:(random,level)=>random()<.5?coins(random,level):null},
  // Pushed over, these come down on whatever is beyond them.
  column:{name:'Cracked column',topple:true},
  spire:{name:'Cracked stalagmite',topple:true},
};
export const propKey=({x,z})=>x+':'+z;
export const isBroken=(battle,prop)=>Boolean(battle.broken?.[propKey(prop)]);
/** The unbroken thing on a square that can be smashed, if there is one. */
export const breakableAt=(battle,map,x,y)=>map?.pixel?.props?.find(prop=>prop.x===x&&prop.z===y&&BREAKABLE[prop.kind]&&!isBroken(battle,prop))??null;

const levelOf=map=>Math.max(1,...(map.pixel.chests??[]).map(chest=>chest.level??1));
const living=(battle,map)=>battle.actors.filter(actor=>actor.x!=null&&!actor.dead&&actor.hp>0&&(actor.sceneKey??map.key)===map.key);

function dropLoot(battle,prop,found){
  if(!found)return;
  (battle.markers??=[]).push({id:'drop-'+propKey(prop),type:'treasure',drop:true,name:BREAKABLE[prop.kind].name+' spill',x:prop.x,y:prop.z,lootInitialized:true,
    items:structuredClone(found.items??[]),lootCurrency:{...found.lootCurrency}});
}

/** Which way a thing falls when pushed from `from`, and the squares it comes down across. */
function fallOf(map,prop,from){
  const dx=prop.x-from.x,dz=prop.z-from.y;
  const fall=Math.abs(dx)>=Math.abs(dz)?[Math.sign(dx)||1,0]:[0,Math.sign(dz)];
  const cells=[{x:prop.x,y:prop.z}];
  for(let i=1;i<3;i++){
    const x=prop.x+fall[0]*i,y=prop.z+fall[1]*i;
    // A wall or a sound pillar stops it short.
    if('#p'.includes(map.pixel.grid[y]?.[x]??'#'))break;
    cells.push({x,y});
  }
  return {fall,cells};
}
function topple(battle,map,prop,cells,random,hurt){
  const dice=(levelOf(map)>=5?4:3)+'d6';
  for(const actor of living(battle,map).filter(actor=>cells.some(cell=>distanceFt(actor,cell)===0))){
    const rolled=rollDice(dice,{random}),save=savingThrow(actor,'dex',{battle,random,dc:13,map,damaging:true});
    recordDamage(battle,actor,save.saved?Math.floor(rolled.total/2):rolled.total,'bludgeoning',
      'DEX save '+save.total+' vs DC 13'+(save.saved?', half':''),false,random);
    if(!save.saved&&!(actor.conditionImmune??[]).includes('prone')&&!resistKnockdown(battle,actor))actor.prone=true;
    if(!hurt.includes(actor.id))hurt.push(actor.id);
  }
  // The pieces lie where they fell, and are hard going.
  for(const {x,y} of cells)(battle.terrain??={})[x+':'+y]??='difficult';
  for(const next of map.pixel.props.filter(next=>BREAKABLE[next.kind]&&!isBroken(battle,next)&&cells.some(cell=>cell.x===next.x&&cell.y===next.z)))
    if(!isBroken(battle,next))shatter(battle,map,next,random,hurt,{x:prop.x,y:prop.z});
}

/** Break one thing where it stands, then whatever a blast from it takes with it. Returns who was hurt. */
function shatter(battle,map,prop,random,hurt,from){
  const rule=BREAKABLE[prop.kind],key=propKey(prop),falling=rule.topple&&fallOf(map,prop,from);
  (battle.broken??={})[key]=falling?{fall:falling.fall,length:falling.cells.length}:true;
  // What it was blocking is open now.
  if(map.pixel.grid[prop.z]?.[prop.x]==='c'){
    delete battle.terrain?.[key];
    if(battle.wallData?.cover){
      battle.wallData.cover=battle.wallData.cover.filter(cell=>cell.x!==prop.x||cell.y!==prop.z);
      battle.wallRevision=(battle.wallRevision??0)+1;
    }
  }
  dropLoot(battle,prop,rule.loot?.(random,levelOf(map)));
  if(falling){log(battle,'The '+rule.name.toLowerCase()+' comes down with a crash!');topple(battle,map,prop,falling.cells,random,hurt);}
  if(!rule.burst)return;
  const level=levelOf(map),dice=(level>=5?4:level>=3?3:2)+'d6',at={x:prop.x,y:prop.z};
  log(battle,'The '+rule.name.toLowerCase()+' '+rule.burst.text+'!');
  for(const actor of living(battle,map).filter(actor=>distanceFt(actor,at)<=5)){
    const rolled=rollDice(dice,{random}),save=savingThrow(actor,rule.burst.save,{battle,random,dc:12,map,damaging:true});
    recordDamage(battle,actor,save.saved?Math.floor(rolled.total/2):rolled.total,rule.burst.type,
      rule.burst.save.toUpperCase()+' save '+save.total+' vs DC 12'+(save.saved?', half':''),false,random);
    if(!hurt.includes(actor.id))hurt.push(actor.id);
  }
  for(const next of map.pixel.props.filter(next=>BREAKABLE[next.kind]&&!isBroken(battle,next)&&Math.max(Math.abs(next.x-prop.x),Math.abs(next.z-prop.z))===1))
    if(!isBroken(battle,next))shatter(battle,map,next,random,hurt,at);
}

/**
 * Smash the thing on a square with a weapon (or a boot, within reach). No roll: it cannot dodge.
 * In a fight this is one attack of the Attack action. Returns the ids of anyone a blast caught.
 */
export function smash(battle,map,actor,square,weapon=null,random=Math.random){
  const prop=breakableAt(battle,map,square.x,square.y);
  if(!prop)fail('There is nothing there to break.');
  if(!actorIsUp(actor)||incapacitated(actor)||actor.dragging)fail('Choose a conscious character with a free hand.');
  const reach=weapon?weapon.longRange??weapon.normalRange??weapon.reach??5:5,at={x:prop.x,y:prop.z};
  if(distanceFt(actor,at)>reach)fail('That is out of reach.');
  if(!lineClear(battle,actor,at,map))fail('Something is in the way.');
  const turn=turnView(battle,actor);
  if(battle.round){
    if(!weapon)fail('Choose a weapon to break it in a fight.');
    if(!canTakeTurn(battle,actor)||battle.movement||battle.classReaction)fail('Wait for this character’s turn.');
    const blocked=weaponTurnReason(turn,actor,weapon);
    if(blocked)fail(blocked);
  }
  const hurt=[],{name,topple:pushed}=BREAKABLE[prop.kind],verb=pushed?'Topple':'Smash';
  withActionEvent(battle,actor,{action:verb+' '+name.toLowerCase(),kind:'attack',target:name},()=>{
    if(weapon)spendStormAttack(actor,weapon);
    if(battle.round){turn.action='attack';turn.attacksMade+=1;}
    log(battle,actor.name+(pushed?' pushes over the ':' smashes the ')+name.toLowerCase()+'.');
    shatter(battle,map,prop,random,hurt,actor);
  });
  return {hurt};
}

// ---------- lighting braziers ----------
/** The cold brazier on a square that nobody has lit yet, if there is one. */
export const coldBrazierAt=(battle,map,x,y)=>map?.pixel?.props?.find(prop=>prop.kind==='brazier'&&prop.cold&&prop.x===x&&prop.z===y&&
  !battle.lit?.[x+':'+y]&&!battle.kicked?.[x+':'+y])??null;
/** A burning brazier that has not been knocked over: one that was lit, or one that never went out. */
export const burningBrazierAt=(battle,map,x,y)=>map?.pixel?.props?.find(prop=>prop.kind==='brazier'&&prop.x===x&&prop.z===y&&
  !battle.kicked?.[x+':'+y]&&(!prop.cold||battle.lit?.[x+':'+y]))??null;

/**
 * Light a brazier from beside it. Free out of a fight; in one it takes a bonus action.
 * The room it stands in is no longer black, to everyone, until the flame is somehow put out.
 */
export function kindle(battle,map,actor,square){
  const prop=coldBrazierAt(battle,map,square.x,square.y);
  if(!prop)fail('There is nothing there to light.');
  if(!actorIsUp(actor)||incapacitated(actor)||actor.dragging)fail('Choose a conscious character with a free hand.');
  if(distanceFt(actor,{x:prop.x,y:prop.z})>5)fail('Stand beside it first.');
  const turn=turnView(battle,actor);
  if(battle.round){
    if(!canTakeTurn(battle,actor)||battle.movement||battle.classReaction)fail('Wait for this character’s turn.');
    if(turn.bonusUsed)fail('This character has used their bonus action.');
  }
  withActionEvent(battle,actor,{action:'Light brazier',kind:'ability'},()=>{
    if(battle.round)turn.bonusUsed=true;
    (battle.lit??={})[prop.x+':'+prop.z]=true;
    const light={point:normalizedMapPoint(map,prop.x+.5,prop.z+.5),bright:20,dim:40};
    battle.wallData=changeSceneLighting(battle,map,{sources:[...(sceneLighting(battle,map).sources??[]),light]});
    battle.wallRevision=(battle.wallRevision??0)+1;
    log(battle,actor.name+' lights the brazier, and the dark pulls back.');
  });
}

/** Kick a burning brazier over, away from yourself: the coals spill across the squares beyond it, and its light goes out. */
export function kick(battle,map,actor,square,random=Math.random){
  const prop=burningBrazierAt(battle,map,square.x,square.y);
  if(!prop)fail('There is no burning brazier there.');
  if(!actorIsUp(actor)||incapacitated(actor)||actor.dragging)fail('Choose a conscious character.');
  if(distanceFt(actor,{x:prop.x,y:prop.z})>5)fail('Stand beside it first.');
  const turn=turnView(battle,actor);
  if(battle.round){
    if(!canTakeTurn(battle,actor)||battle.movement||battle.classReaction)fail('Wait for this character’s turn.');
    if(turn.bonusUsed)fail('This character has used their bonus action.');
  }
  const key=prop.x+':'+prop.z,{cells}=fallOf(map,prop,actor);
  withActionEvent(battle,actor,{action:'Kick over brazier',kind:'ability'},()=>{
    if(battle.round)turn.bonusUsed=true;
    (battle.kicked??={})[key]=true;
    if(battle.lit?.[key])delete battle.lit[key];
    // A brazier that lit a dark room takes its light with it.
    const light=sceneLighting(battle,map),point=normalizedMapPoint(map,prop.x+.5,prop.z+.5);
    if(light.sources?.some(source=>source.point?.[0]===point[0]&&source.point?.[1]===point[1])){
      battle.wallData=changeSceneLighting(battle,map,{sources:light.sources.filter(source=>source.point?.[0]!==point[0]||source.point?.[1]!==point[1])});
      battle.wallRevision=(battle.wallRevision??0)+1;
    }
    log(battle,actor.name+' kicks the brazier over. Burning coals scatter across the floor!');
    const dice=levelOf(map)>=5?'3d6':'2d6',squares=cells.map(cell=>cell.x+':'+cell.y);
    const scattered=squares.filter(square=>square!==key);
    for(const caught of living(battle,map).filter(other=>scattered.some(square=>square===other.x+':'+other.y))){
      const rolled=rollDice(dice,{random}),save=savingThrow(caught,'dex',{battle,random,dc:12,map,damaging:true});
      recordDamage(battle,caught,save.saved?Math.floor(rolled.total/2):rolled.total,'fire','DEX save '+save.total+' vs DC 12'+(save.saved?', half':''),false,random);
    }
    // They go on burning for a minute: anyone who walks in is scorched.
    const rule=environmentRule(map.pixel.id+'-coals-'+key,'Burning coals',[{kind:'damage',trigger:'enter',save:'dex',onSave:'half',damage:[{formula:'1d6',type:'fire'}]}]);
    const zone=scattered.length&&addEnvironmentZone(battle,map,normalizedMapPoint(map,prop.x+.5,prop.z+.5),rule,12,{duration:60,tint:'#ff7a2a66'},{cells:scattered});
    if(zone)zone.environment.fixedCells=true;
    syncRewardSheets(battle);
  });
}

// ---------- picking things up ----------
/** Spills and carcasses still holding something, on the floor this map shows. */
export function lootLying(battle,map){
  const bodies=battle.actors.filter(actor=>actor.side!=='party'&&actor.dead&&actor.x!=null&&(actor.sceneKey??map.key)===map.key&&
    actor.loot?.some(item=>item.quantity>0));
  const spills=(battle.markers??[]).filter(marker=>marker.drop&&!marker.looted&&
    (marker.items?.some(item=>item.quantity>0)||Object.values(marker.lootCurrency??{}).some(amount=>amount>0)));
  return [...bodies,...spills];
}
/** Out of a fight, whoever walks up to loose loot picks it up. */
export function gather(battle,map,actor){
  if(battle.round||battle.movement||battle.classReaction||actor?.side!=='party'||!actorIsUp(actor)||incapacitated(actor)||actor.dragging)return 0;
  let taken=0;
  for(const source of lootLying(battle,map)){
    if(!withinReach(battle,actor,source,map)||battle.lootRolls?.some(roll=>roll.sourceId===source.id))continue;
    if(source.sealed||source.carriedBy||source.draggedBy||source.hidden&&!source.revealed||delveLootBlock(battle,map,source))continue;
    takeLoot(battle,actor,source,map);taken++;
  }
  return taken;
}

// ---------- shrines, springs, peddlers and levers ----------
const stateOf=(battle,id)=>battle.delveFixtures?.[id]??{};
const touch=(battle,id)=>((battle.delveFixtures??={})[id]??={});
export const puzzleSolved=(battle,room)=>Boolean(stateOf(battle,'puzzle-'+room).solved);
const nameOf={shrine:'Shrine',fountain:'Spring',trader:'Peddler',lever:'Levers',captive:'Prisoner',guide:'Scout',omen:'Frozen warden',relic:'Rime shard'};
const captives={
  keep:{name:'Mara',line:'I came to copy the names off the old tombs. Then one of them answered.',aid:'An old watch trick. Plant your feet, then take one slow breath before you move.'},
  underdark:{name:'Tavi',line:'I guide mushroom pickers through these tunnels. I ought to know better than to take a shortcut alone.',aid:'The dark makes every noise feel close. Count three breaths and listen again.'},
  frost:{name:'Quartermaster Ilse',line:'They wanted to know what I had sewn into my coat. I did not tell them.',aid:'On the ice we say: hands in your armpits, then move.'},
  forge:{name:'Orin',line:'I used to mend bellows here. The new smiths wanted me to test their shackles.',aid:'My shop had a saying. Get your breath back before you go back to the anvil.'},
};
const captiveOf=map=>captives[map.pixel.theme]??captives.keep;
const CAPTIVE_TEMP_HP=4;

function captiveScout(battle,map,fixture){
  const floor=map.pixel;
  const encounterRooms=new Set((floor.fights??[]).map(fight=>fight.room));
  const alive=new Set(battle.actors.filter(actor=>actor.side==='hostile'&&actorIsUp(actor)&&!actor.escaped&&!actor.surrendered).map(actor=>actor.id));
  const distance=foe=>Math.abs(fixture.x-foe.x)+Math.abs(fixture.z-foe.z);
  const guards=floor.foes.filter(foe=>foe.room!==fixture.room&&encounterRooms.has(foe.room)&&alive.has(floor.id+':'+foe.id));
  const nearest=guards.reduce((best,foe)=>!best||distance(foe)<distance(best)?foe:best,null);
  const room=nearest&&floor.rooms.find(room=>room.index===nearest.room);
  if(!room)return 'I passed no other guards still on their feet. Follow the passage back to the entrance when you need air.';
  const count=guards.filter(foe=>foe.room===nearest.room).length;
  const east=room.x+room.w/2-fixture.x,south=room.z+room.d/2-fixture.z;
  const direction=Math.abs(east)>Math.abs(south)?east>0?'east':'west':south>0?'south':'north';
  return `I saw ${count===1?'one guard':count+' guards'} in ${room.name}, to the ${direction} of here. Watch for ${nearest.nickname??nearest.name}.`;
}
/** Copper as the coins it is paid in: 125 is "1 gp 2 sp 5 cp". */
export const coinsText=coinValueText;
/** A peddler pays three quarters of what Mme Roseanne does. */
const peddlerPrice=offer=>Math.floor(offer.sell*.75);

/** The parts someone is carrying, as [offer, quantity]. */
export function carriedParts(actor){
  const counts=new Map();
  for(const item of actor.items??[]){
    const offer=partNamed.get(item.name);
    if(offer&&item.quantity!==0)counts.set(offer,(counts.get(offer)??0)+(item.quantity??1));
  }
  return [...counts];
}
/** Sell every part this character carries, each at `price(offer)`. Returns the coins paid. */
export function sellParts(actor,price=offer=>offer.sell,random=Math.random){
  const carried=carriedParts(actor);
  if(!carried.length)fail('You have no monster parts to sell.');
  let paid=0,staged=0;
  for(const [offer] of carried)for(const item of (actor.items??[]).filter(item=>item.name===offer.item.name&&item.quantity!==0)){
    const value=price(offer)*(item.quantity??1);
    if(item.delveLoot)staged+=value;
    else paid+=value;
    item.quantity=0;
  }
  actor.items=actor.items.filter(item=>!partNamed.has(item.name)||item.quantity>0);
  const takeHome=rewardCoins(paid,random),found=rewardCoins(staged,random);
  if(paid){
    addDelveCoins(actor,takeHome,false);
    actor.rewardsRevision=(actor.rewardsRevision??0)+1;
  }
  if(staged)addDelveCoins(actor,found,true);
  return creditCoins({...takeHome},found);
}
export const partsList=actor=>carriedParts(actor).map(([offer,count])=>count+' × '+offer.item.name).join(', ');
export const partsWorth=(actor,price=offer=>offer.sell)=>carriedParts(actor).reduce((sum,[offer,count])=>sum+price(offer)*count,0);

export const fixtureNear=(map,actor)=>map?.pixel?.fixtures?.filter(fixture=>distanceFt(actor,{x:fixture.x,y:fixture.z})<=5)??[];

function vaultPlan(map,room,state) {
  const floor=map.pixel,plan=floor.puzzles?.find(entry=>entry.room===room);
  if (!plan || plan.type || state.legacy || state.pulled?.length && !state.values || state.solved) return plan;
  const symbols=floor.fixtures.filter(entry=>entry.room===room&&entry.kind==='lever').map(entry=>entry.symbol);
  return symbols.length===3 ? vaultChallenge(symbols,plan.solution,(floor.seed??1)+room) : plan;
}

function unlockVault(battle,puzzle) {
  puzzle.solved=true;
  for(const door of battle.wallData?.doors ?? []) {
    if(!door.bar || door.state!=='locked')continue;
    door.state='closed';delete door.bar;battle.wallRevision=(battle.wallRevision??0)+1;
    log(battle,'Somewhere far off a heavy bar crashes down. A way has opened.');
  }
}

function vaultDarts(battle,map,actor,random) {
  const save=savingThrow(actor,'dex',{battle,random,dc:12,map,damaging:true});
  const darts=rollDice(levelOf(map)>=5?'3d6':'1d6',{random});
  recordDamage(battle,actor,save.saved?Math.floor(darts.total/2):darts.total,'piercing',
    'DEX save '+save.total+' vs DC 12'+(save.saved?', half':''),false,random);
}

/** What a character standing by a fixture can do with it, or null. `id` in each action is `fixture|choice`. */
export function fixtureCard(battle,map,actor){
  if(!actor||actor.x==null||!actorIsUp(actor)||incapacitated(actor)||(actor.sceneKey??map.key)!==map.key)return null;
  const near=fixtureNear(map,actor),first=near.find(fixture=>{
    const state=stateOf(battle,fixture.id);
    return fixture.kind!=='captive'||!state.freed||state.awaitingThanks;
  });
  if(!first)return null;
  const state=stateOf(battle,first.id),action=(fixture,choice,label,disabled=false)=>({id:fixture.id+'|'+choice,label,disabled:Boolean(battle.round)||disabled});
  const card=(title,text,actions)=>({seat:actor.id+':'+first.id+(state.awaitingThanks?':freed':''),title,text:battle.round?'Not while there is fighting to do.':text,actions});
  const quest=questCard(battle,map,actor,first,action);
  if(quest)return card(quest.title,quest.text,quest.actions);
  if(first.kind==='shrine'){
    if(state.used?.includes(actor.id))return card('A quiet shrine','It has given '+actor.name+' what it will.',[]);
    return card('A shrine','Each adventurer may ask it for one thing.',[action(first,'mend','Pray for mending',actor.hp>=actor.maxHp),action(first,'ward','Pray for warding')]);
  }
  if(first.kind==='fountain'){
    if(state.used?.includes(actor.id))return card('A spring','One taste was enough.',[]);
    return card('A spring','The water glimmers. It may mend you, or it may not.',[action(first,'drink','Drink')]);
  }
  if(first.kind==='captive'){
    if(state.awaitingThanks){
      const {name,line}=captiveOf(map);
      return card(name,`“Thanks for getting me out. ${line} I can tell you what’s ahead, or help you catch your breath.”`,[
        action(first,'ask-scout','Ask about nearby enemies'),action(first,'ask-aid',`Catch your breath · ${CAPTIVE_TEMP_HP} temporary HP`),
      ]);
    }
    return card('A prisoner',first.style==='cocoon'?'Something inside the silk is still breathing.':'“Please. Get me out of here.”',[action(first,'free','Cut them loose')]);
  }
  if(first.kind==='trader'){
    const funds=delveFunds(actor),worth=partsWorth(actor,peddlerPrice);
    const buy=first.stock.map((entry,i)=>{
      const left=entry.quantity-(state.bought?.[i]??0);
      return action(first,'buy-'+i,entry.name+' · '+coinsText(entry.price)+(left?' ('+left+' left)':' (sold out)'),!left||funds<entry.price);
    });
    return card('A peddler',worth?'“I’ll give you '+coinsText(worth)+' for '+partsList(actor)+'. Roseanne would pay more, but she is not here.”'
      :'“Potions, oddments. I buy what you cut off things, too.”',[...buy,...(worth?[action(first,'sell','Sell your parts · '+coinsText(worth))]:[])]);
  }
  const room='puzzle-'+first.room,puzzle=stateOf(battle,room),pulled=puzzle.pulled??[];
  if(puzzle.solved)return card('Open lock','The chest has unlocked.',[]);
  const plan=vaultPlan(map,first.room,puzzle);
  if(!plan)return null;
  const controls=near.filter(fixture=>fixture.kind==='lever'&&fixture.room===first.room);
  if(plan.type) {
    const {title,text,control,check}=vaultReadout(plan,puzzle.values??plan.initial);
    return card(title,text,[...controls.map(fixture=>action(fixture,'adjust',control+' '+fixture.symbol)),action(first,'verify',check)]);
  }
  const {solution}=plan;
  return card('Three levers','Carved above them: “'+solution[0]+' leads the night. '+solution[2]+' waits until the others have gone.”'+
    (pulled.length?' Pulled: '+pulled.join(', ')+'.':''),
    controls.map(fixture=>action(fixture,'pull','Pull the '+fixture.symbol+' lever',pulled.includes(fixture.symbol))));
}

const SPRING=[
  ['poison',(battle,actor,random)=>{const hit=rollDice('1d6',{random});recordDamage(battle,actor,hit.total,'poison','the water was foul',false,random);}],
  ['nothing',(battle,actor)=>log(battle,actor.name+' tastes nothing but cold.')],
  ['heal',(battle,actor,random)=>log(battle,actor.name+' feels better: '+heal(actor,rollDice('2d4+2',{random}).total)+' hit points back.')],
  ['heal',(battle,actor,random)=>log(battle,actor.name+' feels better: '+heal(actor,rollDice('2d4+2',{random}).total)+' hit points back.')],
  ['ward',(battle,actor)=>ward(battle,actor)],
  ['find',(battle,actor)=>{grantInventoryItem(actor,structuredClone(potion));actor.rewardsRevision=(actor.rewardsRevision??0)+1;
    log(battle,actor.name+' finds a stoppered healing potion under the water.');}],
];
function ward(battle,actor){
  const amount=5+2*delveLevel(actor);
  actor.tempHp=Math.max(actor.tempHp??0,amount);
  log(battle,actor.name+' is warded: '+actor.tempHp+' temporary hit points.');
}

export function useFixture(battle,map,actor,id,choice,random=Math.random){
  const fixture=map?.pixel?.fixtures?.find(entry=>entry.id===id);
  if(!fixture)fail('That is not here.');
  if(!actorIsUp(actor)||incapacitated(actor))fail('Choose a conscious character.');
  if(battle.round)fail('Not while there is fighting to do.');
  if(distanceFt(atHeight(battle,actor),atHeight(battle,{x:fixture.x,y:fixture.z}))>5)fail('Stand beside it first.');
  const once=()=>{const state=touch(battle,id);if(state.used?.includes(actor.id))fail(actor.name+' has already had their turn here.');(state.used??=[]).push(actor.id);};
  withActionEvent(battle,actor,{action:nameOf[fixture.kind],kind:'ability'},()=>{
    if(['guide','omen','relic'].includes(fixture.kind))useQuestFixture(battle,map,actor,fixture,choice,random);
    else if(fixture.kind==='shrine'){
      if(choice!=='mend'&&choice!=='ward')fail('The shrine does not understand.');
      once();
      if(choice==='ward')ward(battle,actor);
      else log(battle,'The shrine answers '+actor.name+': '+heal(actor,rollDice('2d8',{random}).total+delveLevel(actor))+' hit points back.');
    }else if(fixture.kind==='fountain'){
      once();
      log(battle,actor.name+' drinks from the spring.');
      SPRING[Math.floor(random()*SPRING.length)][1](battle,actor,random);
    }else if(fixture.kind==='captive'){
      if((actor.sceneKey??map.key)!==map.key)fail('Stand beside the prisoner first.');
      const state=touch(battle,id);
      if(choice==='free'){
        if(state.freed)fail('They are already free.');
        state.freed=state.awaitingThanks=true;
        const runId=activeDelveId(battle);
        grantInventoryItem(actor,{...structuredClone(potion),...(runId&&{delveLoot:runId})});actor.rewardsRevision=(actor.rewardsRevision??0)+1;
        log(battle,actor.name+' cuts the prisoner loose. They press a healing potion on their rescuer.');
      }else{
        if(!state.awaitingThanks)fail('The prisoner has nothing to say right now.');
        const {name,aid}=captiveOf(map);
        if(choice==='ask-scout')tell(battle,name,`“${captiveScout(battle,map,fixture)}” ${name} heads for the way out.`);
        else if(choice==='ask-aid'){
          const bonus=Math.max(0,CAPTIVE_TEMP_HP-(actor.tempHp??0));
          actor.tempHp=Math.max(actor.tempHp??0,CAPTIVE_TEMP_HP);
          tell(battle,name,`“${aid}” ${actor.name} ${bonus?'takes a breath and gains '+bonus+' temporary HP':'takes a breath and keeps their temporary HP'}. ${name} heads for the way out.`);
        }else fail('Choose what to ask the prisoner.');
        delete state.awaitingThanks;
      }
    }else if(fixture.kind==='trader'){
      if(choice==='sell'){
        const list=partsList(actor),paid=sellParts(actor,peddlerPrice,random);
        log(battle,actor.name+' sells '+list+' to the peddler for '+coinText(paid)+'.');
      }else{
        const index=Number(choice.slice(4)),entry=fixture.stock[index],state=touch(battle,id);
        if(!entry||(state.bought?.[index]??0)>=entry.quantity)fail('The peddler has none left.');
        const staged=spendDelveFunds(actor,entry.price),runId=activeDelveId(battle);
        grantInventoryItem(actor,{...structuredClone(entry.item),quantity:1,...(staged&&runId&&{delveLoot:runId})});
        actor.rewardsRevision=(actor.rewardsRevision??0)+1;
        (state.bought??={})[index]=(state.bought[index]??0)+1;
        log(battle,actor.name+' buys '+entry.name+' for '+coinsText(entry.price)+'.');
      }
    }else{
      const key='puzzle-'+fixture.room,puzzle=touch(battle,key);
      if(puzzle.solved)fail('The lock is already open.');
      const plan=vaultPlan(map,fixture.room,puzzle);
      if(!plan)fail('There is no lock here.');
      if(plan.type) {
        const values=puzzle.values??plan.initial;
        if(choice==='adjust') {
          puzzle.values=vaultControl(plan,values,fixture.symbol);
          puzzle.pulled=plan.symbols.filter((_,index)=>puzzle.values[index]>0);
          log(battle,actor.name+' adjusts the '+fixture.symbol+' control.');
        } else if(choice==='verify') {
          if(vaultMatches(plan,values)) {
            unlockVault(battle,puzzle);
            log(battle,actor.name+' tests the lock. The chest clicks open.');
          } else {
            log(battle,actor.name+' tests the lock. It holds, and a dart flies!');
            vaultDarts(battle,map,actor,random);
          }
        } else fail('Choose a control to adjust or test the lock.');
        return;
      }
      if(choice!=='pull')fail('Choose a lever to pull.');
      puzzle.legacy=true;
      const {solution}=plan,pulled=puzzle.pulled??=[];
      if(pulled.includes(fixture.symbol))fail('That lever is already down.');
      if(solution[pulled.length]===fixture.symbol){
        pulled.push(fixture.symbol);
        if(pulled.length===solution.length)unlockVault(battle,puzzle);
        log(battle,actor.name+' pulls the '+fixture.symbol+' lever. '+(puzzle.solved?'Stone grinds, and the chest’s lock falls open.':'Something clicks into place.'));
      }else{
        puzzle.pulled=[];
        log(battle,actor.name+' pulls the '+fixture.symbol+' lever. The levers snap back up and darts fly!');
        vaultDarts(battle,map,actor,random);
      }
    }
    syncRewardSheets(battle);
  });
}
