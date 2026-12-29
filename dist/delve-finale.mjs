// The last fight of a delve as it is played: the boss's own trick, its help arriving at half its strength, and
// what the board shows across the top while a lord is in the fight.
import {actorIsUp,canStand,distanceFt,joinInitiative,lineClear,log,makeActor,occupies,placeToken} from './combat.mjs';
import {scheduleHazardTelegraph} from './adventure-triggers.mjs';
import {delveRoomInside,tell} from './delve-scenes.mjs';
import {ANCHORS} from './delve-anchors.mjs';
import {FINALES,finaleBoss} from './delve-finale-data.mjs';

// By the strength the party fights at: what a glowing square does, and how hard a thing is to break.
const rank=strength=>strength<=1?0:strength<=3?1:strength<=5?2:strength<=8?3:4;
const DICE=['1d6','2d6','3d6','4d6','6d6'],DC=[11,12,13,14,16],ANCHOR_HP=[8,12,16,22,28],ANCHOR_AC=[10,11,12,13,14];
const EVERY_DAMAGE=['acid','bludgeoning','cold','fire','force','lightning','necrotic','piercing','poison','psychic','radiant','slashing','thunder'];
const NEIGHBOURS=[[1,0],[-1,0],[0,1],[0,-1]];

const lordOf=(battle,map)=>{
  const leader=map?.pixel?.foes?.find(foe=>foe.leader);
  return leader?battle.actors.find(actor=>actor.id===map.pixel.id+':'+leader.id):null;
};
/** The fight's own notes, only while they belong to the floor on screen. */
const stateOf=(battle,map)=>{
  const state=battle.delveFinale;
  return state&&map?.module==='Delve'&&state.floor===map.pixel?.id?state:null;
};
const moveOf=state=>finaleBoss(state.place,state.boss)?.move??null;
const standing=(battle,state)=>battle.actors.filter(actor=>state.anchors?.includes(actor.id)&&!actor.dead&&actor.hp>0);
const beaten=boss=>boss.dead||boss.hp<=0||boss.escaped||boss.surrendered;
const partyUp=battle=>battle.actors.filter(actor=>actor.side==='party'&&actorIsUp(actor)&&occupies(actor));

/** The boss's room, square by square: floor to stand on, never a doorway. */
function roomCells(map,boss){
  const floor=map.pixel,leader=floor.foes.find(foe=>foe.leader),cells=[];
  const room=leader?.room??floor.area?.[boss.y]?.[boss.x];
  for(let y=0;y<floor.area.length;y++)for(let x=0;x<floor.area[y].length;x++){
    if(floor.area[y][x]!==room||floor.grid[y][x]!=='.')continue;
    if(floor.doors?.some(door=>door.cells?.some(cell=>cell.x===x&&cell.z===y)))continue;
    cells.push({x,y});
  }
  return cells;
}

/** Stand the coffins, stones, sacs or anvils round the lord's room, apart from each other and from it. */
function raiseAnchors(battle,map,boss,state){
  const move=moveOf(state);
  if(!move?.anchor)return;
  const def=ANCHORS[move.anchor],at=rank(state.strength);
  // Fewer of them when a side delve has seen to it: the Count's coffins, once the chapel is put right.
  const count=(state.size<=1?1:state.size>=5?3:2)-(move.anchor==='coffin'?state.fewer??0:0);
  const room=roomCells(map,boss),inRoom=new Set(room.map(cell=>cell.x+':'+cell.y));
  // Clear on every side where the room allows it, so nothing is walled in behind one.
  const open=room.filter(({x,y})=>[-1,0,1].every(dx=>[-1,0,1].every(dy=>inRoom.has((x+dx)+':'+(y+dy)))));
  const heroes=partyUp(battle),placed=[];
  for(let i=0;i<count;i++){
    const anchor=makeActor({id:map.pixel.id+':anchor-'+i,name:def.name+(count>1?' '+(i+1):''),side:'hostile',
      hp:ANCHOR_HP[at],maxHp:ANCHOR_HP[at],ac:ANCHOR_AC[at],speed:0,dex:1,cr:'0',rewardXp:0,rewardsPrepared:true,lootInitialized:true,loot:[],
      delveAnchor:move.anchor,creatureType:'object',immune:['poison','psychic'],sceneKey:map.key,origin:boss.origin});
    let best=null;
    for(const cells of [open,room]){
      for(const cell of cells){
        if(distanceFt(boss,cell)<10||heroes.some(hero=>distanceFt(hero,cell)<15)||!canStand(battle,anchor,cell.x,cell.y,map))continue;
        // Farthest from whatever is already there, within reach of the fight.
        const gap=Math.min(...[boss,...placed].map(other=>distanceFt(other,cell)));
        const score=Math.min(gap,30)-Math.max(0,distanceFt(boss,cell)-40)+(lineClear(battle,boss,cell,map)?5:0);
        if(!best||score>best.score)best={cell,score};
      }
      if(best)break;
    }
    if(!best)continue;
    placeToken(battle,anchor,best.cell.x,best.cell.y,map);
    battle.actors.push(anchor);placed.push(anchor);
  }
  state.anchors=placed.map(actor=>actor.id);
}

/** Called once, when the floor is first set out, to put the boss's trick in place. */
export function startFinale(battle,map){
  const state=stateOf(battle,map),boss=lordOf(battle,map);
  if(!state||!boss)return;
  raiseAnchors(battle,map,boss,state);
  if(moveOf(state)?.kind==='ward'&&state.anchors?.length){
    state.resist=[...boss.resist??[]];
    boss.resist=[...state.resist,...EVERY_DAMAGE];
  }
}

/** Squares the boss's help can climb onto: close to it, seen by it, and not on top of anyone in the party. */
function ground(battle,map,boss,waiting){
  const heroes=partyUp(battle);
  const cells=[];
  for(let y=Math.max(0,boss.y-7);y<Math.min(map.rows,boss.y+8);y++)for(let x=Math.max(0,boss.x-7);x<Math.min(map.cols,boss.x+8);x++){
    const feet=distanceFt(boss,{x,y});
    if(feet<10||feet>35||!lineClear(battle,boss,{x,y},map))continue;
    cells.push({x,y,score:heroes.some(hero=>distanceFt(hero,{x,y})<10)?100+feet:feet});
  }
  cells.sort((a,b)=>a.score-b.score||a.y-b.y||a.x-b.x);
  const crowded={...battle,actors:[...battle.actors]},placed=[];
  for(const next of waiting){
    const actor=structuredClone(next);
    const cell=cells.find(cell=>canStand(crowded,actor,cell.x,cell.y,map));
    if(!cell)continue;
    placeToken(crowded,actor,cell.x,cell.y,map);
    actor.sceneKey=map.key;
    crowded.actors.push(actor);placed.push(actor);
  }
  return placed;
}

/** What the boss leans on fails: with the boss, everything crumbles; without them, the boss is bare. */
function settle(battle,map,state,boss){
  let changed=false;
  if(beaten(boss)){
    const left=standing(battle,state);
    for(const anchor of left){anchor.hp=0;anchor.dead=true;anchor.xpAwarded=true;}
    if(left.length){log(battle,'What '+boss.name+' leaned on crumbles with it.');changed=true;}
    // Nothing it had started still lands.
    if(battle.hazardTelegraphs?.some(entry=>entry.id.startsWith('boss:'))){
      battle.hazardTelegraphs=battle.hazardTelegraphs.filter(entry=>!entry.id.startsWith('boss:'));changed=true;
    }
    delete state.dive;
  }else if(state.resist&&!standing(battle,state).length){
    boss.resist=state.resist;
    delete state.resist;
    tell(battle,'The shield fails',boss.name+' has nothing left to hide behind. It takes full damage now.');
    changed=true;
  }
  return changed;
}

/**
 * Safe to call after anything. Lets the boss's trick fail when its props are broken or it falls, and once, when
 * it is down to half its hit points and still up, brings the help that was waiting and readies its breath
 * again. Returns whether anything happened.
 */
export function advanceFinale(battle,map,random=Math.random){
  const state=stateOf(battle,map),boss=state&&lordOf(battle,map);
  if(!boss)return false;
  const changed=settle(battle,map,state,boss);
  if(state.risen||!battle.round||!actorIsUp(boss)||boss.hp>boss.maxHp/2)return changed;
  state.risen=true;
  const help=ground(battle,map,boss,state.pool);
  state.pool=[];
  battle.actors.push(...help);
  for(const actor of help)joinInitiative(battle,actor,random);
  for(const action of boss.rechargeActions??[])action.ready=true;
  if(boss.rechargeActions?.length)boss.rechargeReady=boss.rechargeActions.map(action=>action.name);
  const rally=finaleBoss(state.place,state.boss)?.rally??FINALES[state.place]?.rally;
  if(rally)tell(battle,rally.title,rally.text);
  if(help.length)log(battle,help.map(actor=>actor.name).join(', ')+(help.length===1?' joins':' join')+' the fight.');
  return true;
}

/** Light up squares that go off when this turn comes round again, so everyone has a turn to get clear. */
function mark(battle,map,state,move,boss,key,cells,origin){
  const at=rank(state.strength);
  scheduleHazardTelegraph(battle,{
    id:'boss:'+map.pixel.id+':'+battle.combatId+':'+battle.round+':'+key,name:move.name,cells,tint:move.tint,
    resolveRound:battle.round+1,resolveTurn:battle.turn,resolveActorId:battle.order[battle.turn]??null,
    sceneKey:map.key,origin,dc:DC[at],
    effects:[{kind:'damage',save:'dex',onSave:'half',damage:[{formula:DICE[at],type:move.type}]}],
  });
}

/** The heroes close enough to the lord to be its business. */
const prey=(battle,map,boss)=>partyUp(battle).filter(hero=>battle.order.includes(hero.id)&&
  (distanceFt(boss,hero)<=60||delveRoomInside(map,hero)===delveRoomInside(map,boss)));

const MOVES={
  heal(battle,map,state,move,boss){
    const up=standing(battle,state).length;
    if(state.beat<2||!up||boss.hp>=boss.maxHp)return;
    const gain=Math.min(boss.maxHp-boss.hp,up*Math.ceil(boss.maxHp*.05));
    boss.hp+=gain;
    log(battle,boss.name+' drinks from '+(up===1?'the coffin':up+' coffins')+' and regains '+gain+' hit points.');
  },
  hatch(battle,map,state,move,boss,random){
    if(state.beat%2)return;
    const room=roomCells(map,boss),heroes=partyUp(battle);
    let alive=battle.actors.filter(actor=>actor.delveBrood&&actorIsUp(actor)).length;
    for(const sac of standing(battle,state)){
      if(alive>=Math.floor(state.size/2)+1||!state.brood?.length)break;
      const next=structuredClone(state.brood[0]);
      const cell=room.filter(cell=>distanceFt(sac,cell)<=10&&canStand(battle,next,cell.x,cell.y,map))
        // Never straight onto somebody's toes.
        .sort((a,b)=>heroes.filter(hero=>distanceFt(hero,a)<10).length-heroes.filter(hero=>distanceFt(hero,b)<10).length)[0];
      if(!cell)continue;
      state.brood.shift();
      placeToken(battle,next,cell.x,cell.y,map);
      battle.actors.push(next);alive++;
      joinInitiative(battle,next,random);
      log(battle,sac.name+' splits, and '+next.name+' crawls out.');
    }
  },
  marks(battle,map,state,move,boss){
    if(!(state.beat%2))return;
    const room=new Set(roomCells(map,boss).map(cell=>cell.x+':'+cell.y)),taken=new Set();
    // A cross round each hero's feet: one step on the diagonal is clear of it.
    prey(battle,map,boss).forEach((hero,i)=>{
      const cells=[[0,0],...NEIGHBOURS].map(([dx,dy])=>(hero.x+dx)+':'+(hero.y+dy))
        .filter(key=>(room.has(key)||key===hero.x+':'+hero.y)&&!taken.has(key));
      for(const key of cells)taken.add(key);
      if(cells.length)mark(battle,map,state,move,boss,i,cells,{x:hero.x,y:hero.y});
    });
  },
  lines(battle,map,state,move,boss){
    if(!(state.beat%2))return;
    // Every other row, then every other column, so the safe ground moves each time.
    const turn=(state.beat-1)/2,axis=turn%2?'x':'y',phase=Math.floor(turn/2)%2;
    const cells=roomCells(map,boss).filter(cell=>cell[axis]%2===phase).map(cell=>cell.x+':'+cell.y);
    if(cells.length)mark(battle,map,state,move,boss,'lines',cells,null);
  },
  burrow(battle,map,state,move,boss,random){
    if(!(state.beat%2))return;
    const targets=prey(battle,map,boss);
    if(!targets.length)return;
    const hero=targets[Math.floor(random()*targets.length)],room=new Set(roomCells(map,boss).map(cell=>cell.x+':'+cell.y));
    const cells=[];
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const key=(hero.x+dx)+':'+(hero.y+dy);
      if(room.has(key)||!dx&&!dy)cells.push(key);
    }
    state.dive={id:'boss:'+map.pixel.id+':'+battle.combatId+':'+battle.round+':dive',combat:battle.combatId,x:hero.x,y:hero.y};
    mark(battle,map,state,move,boss,'dive',cells,{x:hero.x,y:hero.y});
    log(battle,boss.name+' goes under.');
  },
};

/** Once the glowing ground has gone off, the burrower is standing in the middle of it. */
function surface(battle,map,state,boss){
  const dive=state.dive;
  if(!dive||battle.hazardTelegraphs?.some(entry=>entry.id===dive.id))return false;
  delete state.dive;
  if(dive.combat!==battle.combatId||!actorIsUp(boss))return false;
  const cell=roomCells(map,boss).filter(cell=>canStand(battle,boss,cell.x,cell.y,map))
    .sort((a,b)=>distanceFt(a,dive)-distanceFt(b,dive))[0];
  if(!cell)return false;
  placeToken(battle,boss,cell.x,cell.y,map);
  log(battle,boss.name+' bursts out of the floor!');
  return true;
}

/**
 * The boss's trick, once a round while it is up and in the fight. Call it where the enemy turns are run, so
 * only one player's game does it. Returns whether anything happened.
 */
export function runBossMoves(battle,map,random=Math.random){
  const state=stateOf(battle,map),boss=state&&lordOf(battle,map),move=state&&moveOf(state);
  if(!boss||!move||!battle.round||!actorIsUp(boss)||!battle.order.includes(boss.id))return false;
  const surfaced=surface(battle,map,state,boss);
  const stamp=battle.combatId+':'+battle.round;
  if(state.stamp===stamp)return surfaced;
  if(state.combat!==battle.combatId){state.combat=battle.combatId;state.beat=0;}
  state.stamp=stamp;state.beat++;
  // Said once, where everyone will see it, the first time the trick is met.
  if(!state.told){state.told=true;tell(battle,move.card.title,move.card.text);}
  MOVES[move.kind]?.(battle,map,state,move,boss,random);
  return true;
}

/** The bar across the top of the board while a lord is in the fight. */
export function bossView(battle,map){
  if(map?.module!=='Delve'||!battle.round)return null;
  const boss=lordOf(battle,map);
  if(!boss||boss.dead||boss.hp<=0||boss.escaped||boss.surrendered||!battle.order?.includes(boss.id))return null;
  const finale=Boolean(map.pixel.finale),state=stateOf(battle,map),move=finale&&state&&moveOf(state);
  // What to do about its trick, for as long as there is something to do.
  const up=move?.anchor?standing(battle,state).length:0;
  return {name:boss.name,title:finale?'Lord of '+(FINALES[map.delveTheme??map.pixel.theme]?.place??'this place'):'Floor lord',finale,
    fraction:Math.max(0,Math.min(1,boss.hp/boss.maxHp)),rallied:Boolean(state?.risen),
    hint:move&&(!move.anchor||up)?move.hint(up):''};
}
