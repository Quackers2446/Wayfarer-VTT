// The Ledger's routes against a real schema: claim, replay, collect, the shop afterwards and the admin's reset.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {sessionRequest} from '../worker/session.mjs';

const db=new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys=ON');
for(const file of (await readdir(new URL('../drizzle/',import.meta.url))).filter(name=>name.endsWith('.sql')).sort())
  db.exec(await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8'));
let reads=0;
const DB={
  prepare(sql){
    let args=[];
    return {
      bind(...values){args=values;return this;},
      async first(){reads++;return db.prepare(sql).get(...args) ?? null;},
      async all(){reads++;return {results:db.prepare(sql).all(...args)};},
      async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};},
    };
  },
  async batch(items){
    db.exec('BEGIN');
    try{const results=[];for(const item of items)results.push(await item.run());db.exec('COMMIT');return results;}
    catch(error){db.exec('ROLLBACK');throw error;}
  },
};
const env={DB},origin='https://wayfarer.test';
const sha=value=>createHash('sha256').update(value).digest('hex');

function account(id,characters){
  const token=sha('session-'+id);
  db.prepare('INSERT INTO account_users(id,google_sub,email,display_name,bio,created_at,updated_at) VALUES (?,?,?,?,?,0,0)')
    .run(id,'google-'+id,id+'@example.test',id,'');
  db.prepare('INSERT INTO account_sessions(token_hash,user_id,expires_at) VALUES (?,?,?)').run(sha(token),id,Date.now()+1e9);
  if(characters)db.prepare('INSERT INTO account_workspaces(user_id,data,revision,updated_at) VALUES (?,?,0,0)')
    .run(id,JSON.stringify({characters,spellRules:{},active:null,preferredCharacter:null}));
  return '__Host-wayfarer-account='+token;
}
async function api(cookie,path,body,from=origin){
  const response=await sessionRequest(new Request(origin+path,{method:body===undefined ? 'GET' : 'POST',
    headers:{Origin:from,...(cookie && {Cookie:cookie}),...(body!==undefined && {'Content-Type':'application/json'})},
    body:body===undefined ? undefined : JSON.stringify(body)}),env);
  return {status:response.status,...await response.json()};
}
const hero={id:'hero',name:'Wren',level:3,items:[{name:'Torch',reference:'torch|phb',quantity:2,weight:1}],currency:{gp:1,cp:4}};
const alice=account('alice',[hero]),bob=account('bob');
const zone='Europe/London';
const today=Number(new Intl.DateTimeFormat('en-US',{timeZone:zone,day:'numeric'}).format(new Date()));

// Guests have no Ledger, and another site cannot claim for you.
assert.equal((await api(null,'/api/account/ledger')).status,401);
assert.equal((await api(alice,'/api/account/ledger/claim',{day:today,zone},'https://elsewhere.test')).status,403);

// Signing in asks for it once; the ordinary sync does not.
let got=await api(alice,'/api/account/workspace?ledger=1&zone='+zone);
assert.equal(got.ledger.canClaim,true);
assert.equal(got.ledger.zone,zone);
assert.equal((await api(alice,'/api/account/workspace')).ledger,undefined);
reads=0;await api(alice,'/api/account/workspace');const plain=reads;
reads=0;await api(alice,'/api/account/workspace?ledger=1');
assert.equal(reads-plain,2,'the calendar costs two reads at sign-in');

// A day with a choice needs one before anything is saved.
const picked={choice:0};
assert.equal((await api(alice,'/api/account/ledger/claim',{day:today+1,zone,...picked})).status,400);
const claim=await api(alice,'/api/account/ledger/claim',{day:today,zone,...picked});
assert.equal(claim.status,200,claim.message);
assert.ok(claim.rewards.length>=1);
assert.equal(claim.ledger.canClaim,false);
assert.deepEqual(claim.ledger.claimed,[today]);
const again=await api(alice,'/api/account/ledger/claim',{day:today,zone,...picked});
assert.equal(again.repeat,true);
assert.deepEqual(again.rewards.map(reward=>reward.id),claim.rewards.map(reward=>reward.id).sort());
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM login_rewards').get().n,claim.rewards.length,'a repeat adds nothing');

// Put a known item and a known coin reward in the inbox, so collecting does not depend on the date.
const add=(id,payload)=>db.prepare('INSERT INTO login_rewards(user_id,id,payload,created_at) VALUES (?,?,?,0)').run('alice',id,JSON.stringify(payload));
add('t:item',{kind:'item',item:'torch',quantity:5,name:'5 × Torch'});
add('t:coin',{kind:'coin',cp:25,name:'25 cp a level'});
const library=()=>JSON.parse(db.prepare('SELECT data FROM account_workspaces WHERE user_id=?').get('alice').data).characters[0];

assert.equal((await api(alice,'/api/account/ledger/collect',{rewardId:'t:item',characterId:'nobody'})).status,404);
assert.equal((await api(bob,'/api/account/ledger/collect',{rewardId:'t:item',characterId:'hero'})).status,404,'another account’s inbox is closed');
const collected=await api(alice,'/api/account/ledger/collect',{rewardId:'t:item',characterId:'hero'});
assert.equal(collected.status,200,collected.message);
// Gifted torches keep apart from bought ones, so they cannot be sold back.
assert.deepEqual(library().items.map(item=>[item.quantity,Boolean(item.unsellable)]),[[2,false],[5,true]]);
assert.equal(collected.account.revision,1);
assert.equal(collected.revision,library().shopRevision);
assert.ok(!collected.ledger.inbox.some(reward=>reward.id==='t:item'));
const twice=await api(alice,'/api/account/ledger/collect',{rewardId:'t:item',characterId:'hero'});
assert.equal(twice.status,200);
assert.equal(library().items[1].quantity,5,'collecting twice gives it once');

// Coin grows with the character's level: 25 cp at level 3 is 7 sp 5 cp.
await api(alice,'/api/account/ledger/collect',{rewardId:'t:coin',characterId:'hero'});
assert.deepEqual(library().currency,{gp:1,cp:9,sp:7});
// The shop sees the new purse and will not buy the gift.
const sale=await api(alice,'/api/account/shop',{receiptId:'ledger-test-sale',characterId:'hero',kind:'sell',key:'ledger:torch',quantity:1});
assert.equal(sale.status,400);
const purchase=await api(alice,'/api/account/shop',{receiptId:'ledger-test-buy1',characterId:'hero',kind:'buy',offerId:'torch|phb',quantity:1});
assert.equal(purchase.status,200,purchase.message);
assert.ok(library().shopRevision>collected.revision+1,'the revision only ever climbs');
assert.equal(library().items[1].quantity,5);
assert.equal(library().currency.gp*100+(library().currency.sp ?? 0)*10+library().currency.cp,178);

// Changing the time zone straight after the first claim is refused.
assert.equal((await api(alice,'/api/account/ledger/zone',{zone:'Asia/Tokyo'})).code,'zone-wait');
assert.equal((await api(alice,'/api/account/ledger/title',{id:'title-01'})).status,400,'only an earned title');
assert.equal((await api(bob,'/api/account/ledger/title',{id:null})).status,400);

// Only the site's admin can start a calendar over.
assert.equal((await api(alice,'/api/account/ledger/reset',{})).status,405);
env.BETA_ADMIN_EMAILS='alice@example.test';
const reset=await api(alice,'/api/account/ledger/reset',{});
assert.deepEqual([reset.ledger.canClaim,reset.ledger.claimed,reset.ledger.inbox],[true,[],[]]);
assert.equal(library().items[1].quantity,5,'what was collected stays');

// Before the migration is applied the routes say so, and sign-in still works.
db.exec('DROP TABLE login_rewards;DROP TABLE login_ledgers');
assert.equal((await api(alice,'/api/account/ledger')).status,503);
assert.equal((await api(alice,'/api/account/workspace?ledger=1')).status,200);
console.log('login ledger ok');
