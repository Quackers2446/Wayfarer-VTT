import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile,readdir} from 'node:fs/promises';
import {gearBonus,manageMagicItem} from '../dist/magic-inventory.mjs';
import {applyShopReceipt} from '../dist/shop-economy.mjs';
import {commitShopLedger,planShopCommit} from '../dist/shop-authority.mjs';
import {copperBalance} from '../dist/coin-purse.mjs';
import {sessionRequest} from '../worker/session.mjs';

const potion = 'potion of healing|dmg';
const hero = {id:'hero',name:'Hero',currency:{gp:100},items:[{name:'Rope',quantity:1}],xp:0};

function ledgerFrom(gold, revision = 0, workspaceRevision = -1) {
  return {
    purses:new Map([[hero.id,{gold_cp:gold,revision,workspaceRevision}]]),
    receipts:new Map(),
  };
}

{
  const ledger = ledgerFrom(0);
  const first = planShopCommit({character:hero,purse:ledger.purses.get(hero.id),workspaceRevision:1,command:{kind:'buy',offerId:potion,quantity:2,characterId:hero.id},receiptId:'receipt-a'});
  const second = planShopCommit({character:hero,purse:{...ledger.purses.get(hero.id)},workspaceRevision:1,command:{kind:'buy',offerId:potion,quantity:2,characterId:hero.id},receiptId:'receipt-b'});
  assert.equal(first.cost,10000);
  assert.equal(first.nextGold,0);
  const bought = commitShopLedger(ledger,first);
  assert.equal(ledger.purses.get(hero.id).gold_cp,0);
  assert.throws(() => commitShopLedger(ledger,second), /could not be committed/);
  assert.equal(ledger.purses.get(hero.id).gold_cp,0, 'a second spend planned against the same balance does not apply');
  assert.equal(commitShopLedger(ledger,first).replay, true);
  assert.equal(ledger.purses.get(hero.id).gold_cp,0, 'replaying a receipt does not charge again');
  assert.throws(() => planShopCommit({character:{...hero,currency:bought.economy.currency,items:bought.economy.items},purse:ledger.purses.get(hero.id),workspaceRevision:bought.workspaceRevision,command:{kind:'buy',offerId:potion,quantity:1,characterId:hero.id},receiptId:'receipt-c'}), /enough coin/);
}

{
  const ledger = ledgerFrom(0);
  const bought = commitShopLedger(ledger, planShopCommit({character:hero,purse:ledger.purses.get(hero.id),workspaceRevision:3,command:{kind:'buy',offerId:potion,quantity:1,characterId:hero.id},receiptId:'buy-one-a'}));
  assert.equal(bought.economy.currency.gp,50);
  assert.equal(bought.cost,5000);
  const key = bought.economy.items.find(item => item.name === 'Potion of Healing');
  const sold = commitShopLedger(ledger, planShopCommit({
    character:{...hero,currency:bought.economy.currency,items:bought.economy.items},
    purse:ledger.purses.get(hero.id),workspaceRevision:bought.workspaceRevision,
    command:{kind:'sell',key:String(key.reference).toLowerCase(),quantity:1,characterId:hero.id},receiptId:'sell-one-a',
  }));
  assert.equal(sold.proceeds,2500);
  assert.equal(sold.goldCp,7500);
  assert.equal(copperBalance(sold.coins),sold.proceeds);
  assert.ok(Object.keys(sold.coins).length>1,'the sale receipt records the actual coin mix');
  assert.equal(sold.economy.items.some(item => item.name === 'Potion of Healing'), false);
}

{
  const actor = {
    id:'party:hero',items:[{name:'Torch',quantity:1},{name:'Rope',quantity:1}],
    currency:{gp:100},xp:40,
    economyBase:{items:[{name:'Rope',quantity:1}],currency:{gp:100},xp:40},
  };
  const record = {id:'hero',name:'Hero',items:[{name:'Rope',quantity:1},{name:'Potion of Healing',quantity:1,reference:potion}],currency:{gp:50},xp:40};
  const receipt = {before:{items:[{name:'Rope',quantity:1}],currency:{gp:100},xp:0},economy:record};
  assert.equal(applyShopReceipt(actor,receipt,record,4), true);
  assert.equal(actor.currency.gp,50);
  assert.equal(actor.xp,40);
  assert.ok(actor.items.some(item => item.name === 'Torch'), 'room loot survives the purchase');
  assert.ok(actor.items.some(item => item.name === 'Potion of Healing'));
  assert.equal(actor.accountEconomyRevision,4);
  assert.equal(applyShopReceipt(actor,receipt,record,4), false);
  const conflicted = {items:[{name:'Torch',quantity:1},{name:'Rope',quantity:1}],currency:{gp:100},xp:40,economyBase:{items:[{name:'Rope',quantity:1}],currency:{gp:100},xp:40}};
  assert.equal(applyShopReceipt(conflicted,receipt,record,4), true);
  assert.equal(conflicted.currency.gp,50);
  assert.ok(conflicted.items.some(item => item.name === 'Torch'), 'the same receipt recovers after a room save conflict');
}

assert.throws(() => manageMagicItem({id:'hero',items:[]},'missing','identify',{atSage:true}), /no longer/);
{
  const actor = {id:'hero',items:[
    {name:'Cloak of Protection',reference:'cloak of protection|dmg',attunement:true,unidentified:true,instanceId:'c1',bonuses:{ac:1}},
    {name:'Ring of Protection',reference:'ring of protection|dmg',attunement:true,instanceId:'r1',bonuses:{ac:1}},
    {name:'Wand',attunement:true,instanceId:'w1'},
    {name:'Second Wand',attunement:true,instanceId:'w2'},
  ]};
  assert.throws(() => manageMagicItem(actor,'c1','identify'), /Obaya|rest/);
  manageMagicItem(actor,'c1','identify',{afterRest:true});
  assert.equal(actor.items[0].unidentified, false);
  assert.throws(() => manageMagicItem(actor,'c1','equip'), /Attune/);
  manageMagicItem(actor,'c1','attune',{afterRest:true});
  manageMagicItem(actor,'r1','attune',{atSage:true});
  manageMagicItem(actor,'w1','attune',{atSage:true});
  assert.throws(() => manageMagicItem(actor,'w2','attune',{atSage:true}), /three attunement/);
  assert.equal(gearBonus(actor,'ac'), 0);
  manageMagicItem(actor,'c1','equip',{afterRest:true});
  assert.equal(gearBonus(actor,'ac'), 1);
  manageMagicItem(actor,'c1','unattune',{afterRest:true});
  assert.equal(gearBonus(actor,'ac'), 0);
  assert.equal(actor.items[0].equippedBy, undefined);
}

const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys=ON');
for (const file of (await readdir(new URL('../drizzle/',import.meta.url))).filter(file => file.endsWith('.sql')).sort()) {
  db.exec(await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8'));
}
let chain = Promise.resolve();
const DB = {
  prepare(sql) {
    let args = [];
    return {
      bind(...values) { args = values; return this; },
      async first() { return db.prepare(sql).get(...args) ?? null; },
      async all() { return {results:db.prepare(sql).all(...args)}; },
      async run() { return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}; },
    };
  },
  async batch(items) {
    const run = chain.then(async () => {
      db.exec('BEGIN');
      try {
        const result = [];
        for (const item of items) result.push(await item.run());
        db.exec('COMMIT');
        return result;
      } catch (error) {
        try { db.exec('ROLLBACK'); } catch { /* the trigger may already have rolled back */ }
        throw error;
      }
    });
    chain = run.then(() => undefined, () => undefined);
    return run;
  },
};
const env = {DB,GOOGLE_CLIENT_ID:'qa-web.apps.googleusercontent.com'};
const origin = 'https://wayfarer.test';
const cookies = new Map();
async function api(path,{method='GET',body,as='guest'}={}) {
  const jar = cookies.get(as) ?? new Map();
  const cookie = [...jar].map(([key,value]) => key+'='+value).join('; ');
  const response = await sessionRequest(new Request(origin+path,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env);
  for (const header of response.headers.getSetCookie?.() ?? []) {
    const [pair] = header.split(';');
    const at = pair.indexOf('=');
    if (pair.slice(at+1)) jar.set(pair.slice(0,at),pair.slice(at+1));
    else jar.delete(pair.slice(0,at));
  }
  cookies.set(as,jar);
  return response;
}
const keypair = await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const publicKey = {...await crypto.subtle.exportKey('jwk',keypair.publicKey),kid:'qa-key',alg:'RS256',use:'sig'};
globalThis.fetch = async url => { assert.equal(url,'https://www.googleapis.com/oauth2/v3/certs'); return Response.json({keys:[publicKey]}); };
const b64 = bytes => Buffer.from(bytes).toString('base64url');
async function token(nonce) {
  const header = b64(JSON.stringify({alg:'RS256',kid:'qa-key'}));
  const now = Math.floor(Date.now()/1000);
  const body = b64(JSON.stringify({iss:'https://accounts.google.com',aud:env.GOOGLE_CLIENT_ID,sub:'shop-hero',email:'shop@example.com',email_verified:true,iat:now,exp:now+3600,nonce}));
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keypair.privateKey,new TextEncoder().encode(header+'.'+body));
  return header+'.'+body+'.'+b64(signature);
}
const nonce = await (await api('/api/auth/nonce',{method:'POST',as:'hero'})).json();
assert.equal((await api('/api/auth/google',{method:'POST',as:'hero',body:{credential:await token(nonce.nonce)}})).status,200);
const workspace = {characters:[{id:'hero',name:'Hero',currency:{gp:100},items:[{name:'Rope',quantity:1}]}],spellRules:{}};
assert.equal((await api('/api/account/workspace',{method:'PUT',as:'hero',body:{revision:0,workspace}})).status,200);
const buy = (receiptId,quantity=2) => api('/api/account/shop',{method:'POST',as:'hero',body:{characterId:'hero',kind:'buy',offerId:potion,quantity,receiptId}});
const [left,right] = await Promise.all([buy('concurrent-a'),buy('concurrent-b')]);
const statuses = [left.status,right.status].sort();
assert.equal(statuses[0],200);
assert.ok(statuses[1] === 400 || statuses[1] === 409, 'the second spend is rejected');
const saved = await (await api('/api/account/workspace',{as:'hero'})).json();
assert.equal(saved.workspace.characters[0].currency.gp,0);
assert.equal(saved.workspace.characters[0].items.filter(item => item.name === 'Potion of Healing').reduce((sum,item) => sum+(item.quantity??1),0),2);
const winner = left.status === 200 ? 'concurrent-a' : 'concurrent-b';
const replay = await buy(winner);
assert.equal(replay.status,200);
const afterReplay = await (await api('/api/account/workspace',{as:'hero'})).json();
assert.equal(afterReplay.workspace.characters[0].currency.gp,0);
assert.equal(afterReplay.revision,saved.revision);
assert.equal((await buy(winner,1)).status,400,'a receipt is bound to its original command');
const deposit=await api('/api/account/workspace',{method:'PUT',as:'hero',body:{revision:afterReplay.revision,
  workspace:{...afterReplay.workspace,characters:[{...afterReplay.workspace.characters[0],currency:{gp:100}}]}}});
assert.equal(deposit.status,200);
const [one,two]=await Promise.all([buy('equal-price-first',1),buy('equal-price-second',1)]);
const afterBoth=await (await api('/api/account/workspace',{as:'hero'})).json();
const successful=[one,two].filter(result=>result.status===200);
assert.equal(afterBoth.workspace.characters[0].currency.gp,100-50*successful.length);
assert.equal(afterBoth.workspace.characters[0].items.find(item=>item.reference===potion).quantity,2+successful.length);
for(const result of successful){
  const receipt=await result.json();
  assert.equal(receipt.account.revision>=receipt.workspaceRevision,true);
}
const oldReplay=await (await buy(winner)).json();
assert.equal(oldReplay.account.revision,afterBoth.revision,'a replay includes the current account without overwriting it');
const sale=(receiptId)=>api('/api/account/shop',{method:'POST',as:'hero',body:{characterId:'hero',kind:'sell',key:potion,quantity:1,receiptId}});
assert.equal((await sale('actual-sale')).status,200);
const postSale=await (await api('/api/account/workspace',{as:'hero'})).json();
assert.equal((await api('/api/account/workspace',{method:'PUT',as:'hero',body:{revision:postSale.revision,
  workspace:{...postSale.workspace,characters:[{...postSale.workspace.characters[0],currency:{gp:0}}]}}})).status,200);
assert.equal((await buy('spent-outside-shop',1)).status,400,'ordinary spending propagated to the account reduces the spendable purse');
console.log('Quartermaster pricing, one shared purse, duplicate receipts, room conflicts, and attunement limits verified.');
