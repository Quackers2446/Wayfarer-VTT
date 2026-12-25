// The Ledger's server side: the daily calendar, its inbox and giving a reward to a character.
// scripts/build.mjs inlines this with the two modules it imports.
import {emptyLedger,ledgerView,planClaim,planZone} from '../dist/login-calendar.mjs';
import {ledgerCosmetics,ledgerItems,resolveRewards} from '../dist/login-rewards.mjs';
import {coinsFromCopper,copperBalance} from '../dist/coin-purse.mjs';

async function ledgerRow(env,userId){
  const row=await env.DB.prepare('SELECT data,revision FROM login_ledgers WHERE user_id=?').bind(userId).first();
  return {record:row ? {...emptyLedger(),...JSON.parse(row.data)} : emptyLedger(),revision:row?.revision ?? null};
}

/** The calendar, what waits to be collected and what is owned: two small reads. */
export async function ledgerSummary(env,userId,zone,known){
  const record=known ?? (await ledgerRow(env,userId)).record;
  const {results}=await env.DB.prepare('SELECT id,payload FROM login_rewards WHERE user_id=? AND collected_at IS NULL ORDER BY id LIMIT 200').bind(userId).all();
  return {
    ...ledgerView(record,Date.now(),zone),
    inbox:results.map(row=>({...JSON.parse(row.payload),id:row.id})),
    cosmetics:record.cosmetics ?? [],badges:record.badges ?? [],title:record.title ?? null,
  };
}

/** Writes the record only if nobody else has since it was read; `inserts` go in with it or not at all. */
async function saveLedger(env,userId,revision,record,inserts=[]){
  const token=crypto.randomUUID(),now=Date.now();
  const [saved]=await env.DB.batch([
    env.DB.prepare('UPDATE login_ledgers SET data=?,revision=revision+1,commit_token=? WHERE user_id=? AND revision=?')
      .bind(JSON.stringify(record),token,userId,revision),
    ...inserts.map(({id,payload,collected})=>env.DB.prepare(`INSERT INTO login_rewards(user_id,id,payload,created_at,collected_at)
      SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM login_ledgers WHERE user_id=? AND commit_token=?)
      ON CONFLICT(user_id,id) DO NOTHING`).bind(userId,id,JSON.stringify(payload),now,collected ? now : null,userId,token)),
  ]);
  return saved.meta.changes===1;
}

async function ledgerClaim(request,env,user,{response,jsonBody}){
  const input=await jsonBody(request,2048);
  await env.DB.prepare('INSERT INTO login_ledgers(user_id,data) VALUES (?,?) ON CONFLICT(user_id) DO NOTHING')
    .bind(user.id,JSON.stringify(emptyLedger())).run();
  for(let attempt=0;attempt<3;attempt++){
    const {record,revision}=await ledgerRow(env,user.id),now=Date.now();
    let plan,rewards;
    try{
      plan=planClaim(record,{now,zone:input.zone,day:input.day});
      rewards=resolveRewards(plan.month,plan.day,plan.sources,{choice:input.choice,owned:[...record.cosmetics ?? [],...(record.badges ?? []).map(badge=>badge.id)]});
    }catch(error){
      if(error.code!=='claimed')return response({message:error.message,code:error.code},400);
      // A repeated request: say what that day paid, and change nothing.
      const date=ledgerView(record,now,input.zone).month+'-'+String(input.day).padStart(2,'0');
      const {results}=await env.DB.prepare('SELECT id,payload FROM login_rewards WHERE user_id=? AND id>=? AND id<?')
        .bind(user.id,date+':',date+';').all();
      return response({repeat:true,date,rewards:results.map(row=>({...JSON.parse(row.payload),id:row.id})),
        ledger:await ledgerSummary(env,user.id,input.zone,record)});
    }
    // Cosmetics and badges belong to the account, so they are owned at once; the rest waits in the inbox.
    const unlocked=rewards.filter(reward=>reward.kind==='cosmetic').map(reward=>reward.id);
    const badges=rewards.filter(reward=>reward.kind==='badge').map(({id,name})=>({id,name}));
    const next={...plan.record,cosmetics:[...record.cosmetics ?? [],...unlocked],badges:[...record.badges ?? [],...badges]};
    const paid=rewards.map(reward=>({id:plan.date+':'+reward.source,payload:{...reward,date:plan.date},
      collected:reward.kind==='cosmetic'||reward.kind==='badge'}));
    if(await saveLedger(env,user.id,revision,next,paid))return response({date:plan.date,madeUp:plan.madeUp,
      rewards:paid.map(entry=>({...entry.payload,id:entry.id})),ledger:await ledgerSummary(env,user.id,input.zone,next)});
  }
  return response({message:'Your Ledger changed on another device. Try again.'},409);
}

const ledgerEconomy=character=>({
  items:structuredClone(character.items ?? []),currency:{...character.currency},
  xp:Number(character.sheetEdits?.xp ?? character.xp) || 0,
  ...(character.loadout && {loadout:structuredClone(character.loadout)}),
});

/** A character's gear and coin with one reward added. Coin grows with their level, as chests do. */
function ledgerGrant(character,reward){
  const economy=ledgerEconomy(character);
  if(reward.kind==='coin'){
    const level=Math.min(20,Math.max(1,Math.trunc(Number(character.level)) || 1));
    for(const [unit,amount] of Object.entries(coinsFromCopper(reward.cp*level)))
      if(amount)economy.currency[unit]=(Number(economy.currency[unit]) || 0)+amount;
  }else{
    const item=ledgerItems[reward.item],held=economy.items.find(entry=>entry.instanceId===item.instanceId&&!entry.unidentified);
    if(held)held.quantity=(Number(held.quantity ?? 1) || 0)+reward.quantity;
    else economy.items.push({...item,quantity:reward.quantity});
  }
  return economy;
}

async function ledgerCollect(request,env,user,{response,jsonBody,workspace,validWorkspace}){
  const {rewardId,characterId}=await jsonBody(request,2048);
  if(typeof rewardId!=='string'||rewardId.length>40||typeof characterId!=='string'||!characterId||characterId.length>160)
    return response({message:'Choose a reward and a character.'},400);
  const find=()=>env.DB.prepare('SELECT payload,collected_at,character_id,receipt FROM login_rewards WHERE user_id=? AND id=?').bind(user.id,rewardId).first();
  const done=async receipt=>response({...receipt,account:await workspace(env,user),ledger:await ledgerSummary(env,user.id)});
  const replay=found=>found.character_id===characterId&&found.receipt ? done(JSON.parse(found.receipt))
    : response({message:'That reward has already been collected.'},409);
  const found=await find();
  if(!found)return response({message:'That reward is not in your Ledger.'},404);
  if(found.collected_at)return replay(found);
  const reward=JSON.parse(found.payload);
  const row=await env.DB.prepare('SELECT data,revision FROM account_workspaces WHERE user_id=?').bind(user.id).first();
  const library=row ? JSON.parse(row.data) : null;
  const index=(library?.characters ?? []).findIndex(character=>character?.id===characterId);
  if(index<0)return response({message:'Save that character to your account first.'},404);
  const character=library.characters[index];
  const before=ledgerEconomy(character),economy=ledgerGrant(character,reward);
  const purse=await env.DB.prepare('SELECT revision FROM character_purses WHERE user_id=? AND character_id=?').bind(user.id,characterId).first();
  // The shop's purse carries the revision that tells open rooms this character's belongings moved.
  const shopRevision=Math.max(purse?.revision ?? 0,character.shopRevision ?? 0)+1;
  const next={...character,items:economy.items,currency:economy.currency,shopRevision};
  const nextLibrary={...library,characters:library.characters.map((entry,at)=>at===index ? next : entry)};
  if(!validWorkspace(nextLibrary))return response({message:'Your character library is too full to take this.'},400);
  const receipt={rewardId,characterId,name:reward.name,before,economy,revision:shopRevision,workspaceRevision:row.revision+1};
  const token=crypto.randomUUID(),now=Date.now();
  const taken='EXISTS (SELECT 1 FROM login_rewards WHERE user_id=? AND id=? AND commit_token=?)';
  // All three go together: the reward is marked only if the library has not moved, and the rest only if it was.
  const [marked]=await env.DB.batch([
    env.DB.prepare(`UPDATE login_rewards SET collected_at=?,character_id=?,receipt=?,commit_token=?
      WHERE user_id=? AND id=? AND collected_at IS NULL AND EXISTS (SELECT 1 FROM account_workspaces WHERE user_id=? AND revision=?)`)
      .bind(now,characterId,JSON.stringify(receipt),token,user.id,rewardId,user.id,row.revision),
    env.DB.prepare(`UPDATE account_workspaces SET data=?,revision=revision+1,updated_at=? WHERE user_id=? AND revision=? AND ${taken}`)
      .bind(JSON.stringify(nextLibrary),now,user.id,row.revision,user.id,rewardId,token),
    env.DB.prepare(`INSERT INTO character_purses(user_id,character_id,gold_cp,revision,workspace_revision)
      SELECT ?,?,?,?,? WHERE ${taken}
      ON CONFLICT(user_id,character_id) DO UPDATE SET gold_cp=excluded.gold_cp,revision=excluded.revision,workspace_revision=excluded.workspace_revision`)
      .bind(user.id,characterId,copperBalance(economy.currency),shopRevision,row.revision+1,user.id,rewardId,token),
  ]);
  if(marked.meta.changes===1)return done(receipt);
  const again=await find();
  return again?.collected_at ? replay(again) : response({message:'The account changed while collecting. Try again.'},409);
}

/** Changes the record in one step: a new time zone, or the title worn. */
async function ledgerChange(env,user,response,change){
  const {record,revision}=await ledgerRow(env,user.id);
  if(revision===null)return response({message:'Claim your first day before changing the Ledger.'},400);
  let next;
  try{next=change(record);}catch(error){return response({message:error.message,code:error.code},400);}
  if(!await saveLedger(env,user.id,revision,next))return response({message:'Your Ledger changed on another device. Try again.'},409);
  return response({ledger:await ledgerSummary(env,user.id,undefined,next)});
}

/** Everything under /api/account/ledger, for an account already signed in and allowed in. */
export async function ledgerRoute(request,env,user,tools){
  const url=new URL(request.url),action=url.pathname.slice('/api/account/ledger'.length).replace(/^\//,'');
  const {response,jsonBody}=tools;
  if(!action&&request.method==='GET')return response({ledger:await ledgerSummary(env,user.id,url.searchParams.get('zone'))});
  if(request.method!=='POST')return response({message:'This Ledger action is unavailable.'},405);
  if(action==='claim')return ledgerClaim(request,env,user,tools);
  if(action==='collect')return ledgerCollect(request,env,user,tools);
  if(action==='zone'){
    const {zone}=await jsonBody(request,512);
    return ledgerChange(env,user,response,record=>planZone(record,zone,Date.now()));
  }
  if(action==='title'){
    const {id}=await jsonBody(request,512);
    return ledgerChange(env,user,response,record=>{
      const owned=id===null||(record.cosmetics ?? []).includes(id)&&ledgerCosmetics[id]?.slot==='title'||(record.badges ?? []).some(badge=>badge.id===id);
      if(!owned)throw Error('You have not earned that title.');
      return {...record,title:id};
    });
  }
  // Starting over is for the site's admin, to try the calendar; it takes back nothing already collected.
  if(action==='reset'&&tools.isAdminEmail(env,user.email)){
    await env.DB.batch([
      env.DB.prepare('DELETE FROM login_rewards WHERE user_id=?').bind(user.id),
      env.DB.prepare('DELETE FROM login_ledgers WHERE user_id=?').bind(user.id),
    ]);
    return response({ledger:await ledgerSummary(env,user.id)});
  }
  return response({message:'This Ledger action is unavailable.'},405);
}
