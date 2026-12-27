// What a hero has done over their whole life, for the Field Journal: creatures met, fish landed, money
// left at the tables and so on. Every `count` only ever adds up and every `best` only ever rises, so a
// sheet and a room that have both moved on can be put together without losing or doubling anything.
// No imports, so combat and the account sync can both use it.

const hero=actor=>Boolean(actor&&actor.side==='party'&&!actor.summoner&&!actor.kennelAlly&&!actor.homunculusOwner&&
  !actor.loreholdOwner&&!actor.summonOwnTurn);
/** A creature's kind, without the number that tells two of them apart. */
export const creatureKey=foe=>String(foe?.statName??foe?.name??'').replace(/\s\d+$/,'');

function add(actor,key,by=1){
  if(!hero(actor)||!(by>0))return;
  const count=((actor.journal??={}).count??={});
  count[key]=(count[key]??0)+by;
}
function raise(actor,key,value){
  if(!hero(actor)||!(value>0))return;
  const best=((actor.journal??={}).best??={});
  if(!(best[key]>=value))best[key]=value;
}

export const noteSeen=(actor,foe)=>{const kind=creatureKey(foe);if(kind)raise(actor,'seen:'+kind,1);};
export function noteSlain(actor,foe){noteSeen(actor,foe);if(creatureKey(foe))add(actor,'kill:'+creatureKey(foe));}
export const noteDown=actor=>add(actor,'downs');
export const noteDeath=actor=>add(actor,'deaths');
export function noteBlow(actor,amount){add(actor,'dealt',amount);raise(actor,'hit',amount);}
/** Copper won from, or (below nothing) lost to, the other side of a PvP bout. */
export const noteBet=(actor,copper)=>add(actor,copper>0?'bout:coinWon':'bout:coinLost',Math.abs(copper));
/** `staked` and `paid` are in copper. */
export function noteWager(actor,game,staked,paid){
  add(actor,game+':plays');add(actor,game+':staked',staked);add(actor,game+':paid',paid);
  if(paid>staked){add(actor,game+':wins');raise(actor,game+':win',paid-staked);}
}
export function noteFish(actor,id,cm){add(actor,'fish:'+id);raise(actor,'fish:'+id,cm);}
export const noteAnimal=(actor,kind)=>raise(actor,'animal:'+kind,1);
export function noteExpedition(actor,place,cleared){
  add(actor,'delve:'+place+':runs');
  if(cleared)add(actor,'delve:'+place+':clears');
}
export const noteLord=(actor,name)=>add(actor,'lord:'+name);
/** `result` is 'wins', 'losses' or 'draws'. */
export const noteBout=(actor,result)=>add(actor,'bout:'+result);

const numbers=source=>Object.fromEntries(Object.entries(source??{}).filter(([,value])=>Number.isFinite(value)));
/** Only what a journal may hold, or nothing at all for a hero who has done none of it yet. */
export function cleanJournal(journal){
  const count=numbers(journal?.count),best=numbers(journal?.best);
  return Object.keys(count).length||Object.keys(best).length ? {count,best} : undefined;
}

const keysOf=(...maps)=>[...new Set(maps.flatMap(map=>Object.keys(map??{})))];
/**
 * Three-way, like the rest of the economy: what each side added since they last agreed is kept. With no
 * remembered journal the larger number stands, so nothing is ever counted twice.
 */
export function mergeJournal(base,room,record){
  if(!room||!record)return room??record;
  const count=Object.fromEntries(keysOf(room.count,record.count).map(key=>{
    const here=room.count?.[key]??0,there=record.count?.[key]??0;
    return [key,base ? Math.max(here,there,here+there-(base.count?.[key]??0)) : Math.max(here,there)];
  }));
  const best=Object.fromEntries(keysOf(room.best,record.best).map(key=>[key,Math.max(room.best?.[key]??0,record.best?.[key]??0)]));
  return {count,best};
}

/** Several heroes' journals as one: the counts added, the best of each best. */
export function combineJournals(journals){
  const count={},best={};
  for(const journal of journals){
    for(const [key,value] of Object.entries(journal?.count??{}))count[key]=(count[key]??0)+value;
    for(const [key,value] of Object.entries(journal?.best??{}))best[key]=Math.max(best[key]??0,value);
  }
  return {count,best};
}
