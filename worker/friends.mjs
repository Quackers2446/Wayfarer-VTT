// Friends, and the One in a Dungeon results they can compare. Nothing here ever hands out an email address.

// Day 1 of the game is 28 December 2026 wherever the player is, so a day either side of UTC is allowed.
function goodRun({day,hits}){
  const today=Math.floor((Date.now()-Date.UTC(2026,11,28))/864e5)+1;
  return Number.isSafeInteger(day)&&day>=1&&Math.abs(day-today)<=1
    &&Array.isArray(hits)&&hits.length===7
    &&hits.every(h=>h&&Number.isInteger(h.t)&&h.t>=-1&&h.t<=4&&typeof h.name==='string'&&h.name.length<=80);
}
const trimmed=hits=>JSON.stringify(hits.map(h=>({t:h.t,name:h.name})));

// A run is only believed if each answer is one the question accepts at that rarity or better. The game's own
// answer list is fetched once per server start; the scores and the monsters slain are then worked out here
// rather than taken from the browser.
let book;
async function answerBook(env,request){
  if(book)return book;
  try{
    const asset=await env.ASSETS?.fetch(new Request(new URL('/one-in-a-dungeon/answers.json',request.url)));
    if(!asset?.ok)return null;
    const {sets}=await asset.json();
    book=sets.map(day=>day.map(tiers=>{const best=new Map();tiers.forEach((names,tier)=>names.forEach(name=>best.set(name,tier)));return best}));
    return book;
  }catch{return null}
}
const POWER=[1,3,6,9,12],MONSTER_HP=[1,1,1,1,1,2,2,2,2,2,2,3,3,3,3,3,3,4,4,4,4,5,5,5,12];
// Damage carries over from one monster to the next, so the points alone say how many fell.
function monstersSlain(points){let sum=0,slain=0;for(const hp of MONSTER_HP){sum+=hp;if(sum>points)break;slain++}return slain}
// {points,slain} for a run that checks out, null for one that does not, undefined when the answers cannot be loaded.
async function checkedRun(env,request,{day,hits}){
  const sets=await answerBook(env,request);
  if(!sets)return undefined;
  const questions=sets[(day-1)%sets.length];
  let points=0;
  for(let i=0;i<7;i++){
    const {t,name}=hits[i];
    if(t<0){if(name!=='')return null;continue}
    const best=questions[i]?.get(name.toLowerCase());
    if(best===undefined||t>best)return null;
    points+=POWER[t];
  }
  return {points,slain:monstersSlain(points)};
}
const refused=(response,checked)=>checked===undefined
  ?response({message:'Scores are catching up. Try again in a minute.'},503)
  :checked===null?response({message:'That run could not be saved.'},400):null;
// A run's points, from the rarity of each answer. The game pays gold by the point.
const POINTS=`(SELECT SUM(CASE json_extract(value,'$.t') WHEN 0 THEN 1 WHEN 1 THEN 3 WHEN 2 THEN 6 WHEN 3 THEN 9 WHEN 4 THEN 12 ELSE 0 END) FROM json_each(hits))`;

// How everyone who has finished that day scored, and how many gave each answer. No sign-in needed.
export async function scoresRoute(request,env,player,{response,jsonBody}){
  if(request.method!=='POST')return response({message:'Not found.'},404);
  const run=await jsonBody(request,4096),{day,hits,visitor}=run;
  const guest=typeof visitor==='string'&&/^[a-f0-9-]{36}$/.test(visitor)?'visitor:'+visitor:null;
  if(!(player||guest)||!goodRun(run))return response({message:'That run could not be saved.'},400);
  const checked=await checkedRun(env,request,run),no=refused(response,checked);
  if(no)return no;
  const {slain}=checked;
  // Signing in after finishing must not count the same run twice.
  const played=guest&&await env.DB.prepare('SELECT player FROM daily_word_scores WHERE day=? AND player=?').bind(day,guest).first();
  const who=played?guest:player?player.id:guest;
  // The first run of the day is the one counted.
  const added=await env.DB.prepare('INSERT OR IGNORE INTO daily_word_scores(day,player,slain,hits,created_at) VALUES (?,?,?,?,?)').bind(day,who,slain,trimmed(hits),Date.now()).run();
  if(added.meta.changes){
    const count=(slot,value)=>env.DB.prepare('INSERT INTO daily_word_tally(day,slot,value,n) VALUES (?,?,?,1) ON CONFLICT(day,slot,value) DO UPDATE SET n=n+1').bind(day,slot,value);
    const answered=hits.flatMap((h,i)=>h.name?[count(i,h.name)]:[]);
    if(answered.length)await env.DB.batch(answered);
  }
  const mine=await env.DB.prepare(`SELECT ${POINTS} AS points FROM daily_word_scores WHERE day=? AND player=?`).bind(day,who).first();
  const spread={},said=Array.from({length:7},()=>({}));let players=0;
  for(const row of (await env.DB.prepare(`SELECT points,COUNT(*) AS n FROM (SELECT ${POINTS} AS points FROM daily_word_scores WHERE day=?) GROUP BY points`).bind(day).all()).results){
    spread[row.points]=row.n;players+=row.n;
  }
  for(const row of (await env.DB.prepare('SELECT slot,value,n FROM daily_word_tally WHERE day=? AND slot>=0').bind(day).all()).results){
    if(said[row.slot])Object.defineProperty(said[row.slot],row.value,{value:row.n,enumerable:true});
  }
  return response({players,spread,said,mine:mine.points});
}
// A room counts while it has heard from them lately: the game checks in every 20 seconds, but a hidden tab
// may only manage once a minute.
const HERE_MS=90000;
// Where each friend is now, for those at a table, or when they were last at one. A private room, or one the
// asker was sent away from, is only said to be private.
async function whereabouts(env,user,friends){
  const now=Date.now(),since=now-HERE_MS;
  const seen=new Map((await env.DB.prepare(
    'SELECT p.controller AS friend,p.session_id AS room,MAX(p.last_seen) AS last_seen FROM account_friends f JOIN session_players p ON p.controller=CASE WHEN f.low_id=? THEN f.high_id ELSE f.low_id END WHERE (f.low_id=? OR f.high_id=?) AND f.accepted_at IS NOT NULL GROUP BY p.controller')
    .bind(user.id,user.id,user.id).all()).results.map(row=>[row.friend,row]));
  return Promise.all(friends.map(async friend=>{
    const at=seen.get(friend.id);
    if(!at||at.last_seen<=since)return {...friend,lastSeen:at?.last_seen??null};
    // An expedition answers to its tavern as well: privacy, membership and removal all carry over.
    const room=await env.DB.prepare(`SELECT json_extract(s.state,'$.room.name') AS name,
        COALESCE(json_extract(s.state,'$.currentMap.title'),json_extract(s.map,'$.title')) AS map,
        json_extract(s.state,'$.battle.round') AS round,json_extract(s.state,'$.battle.dm') AS dm,
        (SELECT COUNT(*) FROM session_players p WHERE p.session_id=s.id AND p.last_seen>?) AS here,
        EXISTS(SELECT 1 FROM private_rooms r WHERE r.room_id IN (s.id,json_extract(s.state,'$.room.hubSession'))) AS private,
        EXISTS(SELECT 1 FROM session_players p WHERE p.controller=? AND p.session_id IN (s.id,json_extract(s.state,'$.room.hubSession'))) AS member,
        EXISTS(SELECT 1 FROM session_removed x WHERE x.controller=? AND x.session_id IN (s.id,json_extract(s.state,'$.room.hubSession'))) AS removed
      FROM game_sessions s WHERE s.id=?`).bind(since,user.id,user.id,at.room).first();
    if(!room)return {...friend,lastSeen:at.last_seen};
    if(room.removed||room.private&&!room.member)return {...friend,room:{private:true}};
    const {results}=await env.DB.prepare(`SELECT json_extract(a.value,'$.name') AS name,json_extract(a.value,'$.level') AS level,
        (SELECT json_extract(h.value,'$.characterClass') FROM json_each(s.state,'$.battle.sheets') h WHERE h.key=json_extract(a.value,'$.id')) AS class
      FROM game_sessions s,json_each(s.state,'$.battle.actors') a
      WHERE s.id=? AND json_extract(a.value,'$.side')='party'
        AND EXISTS(SELECT 1 FROM json_each(s.state,'$.battle.controllers') c WHERE c.key=json_extract(a.value,'$.id') AND c.value=?)
      LIMIT 6`).bind(at.room,friend.id).all();
    return {...friend,room:{id:at.room,name:room.name||room.map,map:room.map,round:room.round||0,here:room.here,
      dm:room.dm===friend.id,characters:results}};
  }));
}

export async function friendsRoute(request,env,user,path,{response,jsonBody,inGame=false}){
  const method=request.method,now=Date.now();
  const ALPHABET='ABCDEFGHJKMNPQRSTUVWXYZ23456789',MAX_LINKS=200;
  const pair=other=>user.id<other?[user.id,other]:[other,user.id];
  const person=row=>({id:row.id,name:row.display_name,photo:row.photo_id??null});
  const links=async()=>(await env.DB.prepare(
    'SELECT u.id,u.display_name,p.image_id AS photo_id,f.requested_by,f.accepted_at FROM account_friends f JOIN account_users u ON u.id=CASE WHEN f.low_id=? THEN f.high_id ELSE f.low_id END LEFT JOIN account_photos p ON p.user_id=u.id WHERE f.low_id=? OR f.high_id=? ORDER BY u.display_name')
    .bind(user.id,user.id,user.id).all()).results;
  const myCode=async()=>{
    for(let tries=0;tries<5;tries++){
      const row=await env.DB.prepare('SELECT code FROM account_friend_codes WHERE user_id=?').bind(user.id).first();
      if(row)return row.code;
      const code=Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>ALPHABET[b%ALPHABET.length]).join('');
      await env.DB.prepare('INSERT OR IGNORE INTO account_friend_codes(user_id,code) VALUES (?,?)').bind(user.id,code).run();
    }
    throw Error('A friend code could not be made. Try again.');
  };
  const list=async(extra={})=>{
    const rows=await links();
    const friends=rows.filter(r=>r.accepted_at).map(person);
    return response({code:await myCode(),
      friends:inGame?await whereabouts(env,user,friends):friends,
      incoming:rows.filter(r=>!r.accepted_at&&r.requested_by!==user.id).map(person),
      outgoing:rows.filter(r=>!r.accepted_at&&r.requested_by===user.id).map(person),...extra});
  };
  const accept=other=>env.DB.prepare('UPDATE account_friends SET accepted_at=? WHERE low_id=? AND high_id=? AND requested_by<>? AND accepted_at IS NULL').bind(now,...pair(other),user.id).run();

  if(path==='/api/account/friends'){
    if(method==='GET')return list();
    if(method==='POST'){
      const {code}=await jsonBody(request,512);
      const clean=typeof code==='string'?code.toUpperCase().replace(/[^A-Z0-9]/g,''):'';
      const found=clean.length===8?await env.DB.prepare('SELECT user_id FROM account_friend_codes WHERE code=?').bind(clean).first():null;
      if(!found)return response({message:'No adventurer has that friend code.'},404);
      const other=found.user_id;
      if(other===user.id)return response({message:'That is your own code. Send it to a friend.'},400);
      const existing=await env.DB.prepare('SELECT requested_by,accepted_at FROM account_friends WHERE low_id=? AND high_id=?').bind(...pair(other)).first();
      if(existing?.accepted_at)return list({notice:'You are already friends.'});
      if(existing?.requested_by===user.id)return list({notice:'Your request is already waiting.'});
      // They asked first, so entering their code is a yes.
      if(existing){await accept(other);return list({notice:'You are now friends.'});}
      if((await links()).length>=MAX_LINKS)return response({message:'Your friends list is full.'},400);
      await env.DB.prepare('INSERT OR IGNORE INTO account_friends(low_id,high_id,requested_by,created_at) VALUES (?,?,?,?)').bind(...pair(other),user.id,now).run();
      return list({notice:'Friend request sent.'});
    }
  }
  const friend=/^\/api\/account\/friends\/([a-f0-9-]{36})$/.exec(path);
  if(friend){
    if(method==='PUT'){await accept(friend[1]);return list();}
    if(method==='DELETE'){await env.DB.prepare('DELETE FROM account_friends WHERE low_id=? AND high_id=?').bind(...pair(friend[1])).run();return list();}
  }

  const read=row=>row?.hits?{hits:JSON.parse(row.hits),slain:row.slain}:null;
  const compare=async day=>{
    const mine=read(await env.DB.prepare('SELECT hits,slain FROM daily_word_results WHERE user_id=? AND day=?').bind(user.id,day).first());
    // No peeking: friends' answers stay hidden until your own run for that day is in.
    if(!mine)return response({day,mine:null,friends:[]});
    const rows=(await env.DB.prepare(
      'SELECT u.id,u.display_name,p.image_id AS photo_id,r.hits,r.slain FROM account_friends f JOIN account_users u ON u.id=CASE WHEN f.low_id=? THEN f.high_id ELSE f.low_id END LEFT JOIN account_photos p ON p.user_id=u.id LEFT JOIN daily_word_results r ON r.user_id=u.id AND r.day=? WHERE (f.low_id=? OR f.high_id=?) AND f.accepted_at IS NOT NULL ORDER BY r.slain DESC,u.display_name')
      .bind(user.id,day,user.id,user.id).all()).results;
    return response({day,mine,friends:rows.map(row=>({...person(row),result:read(row)}))});
  };
  const asked=/^\/api\/account\/daily\/([1-9]\d{0,5})$/.exec(path);
  if(asked&&method==='GET')return compare(Number(asked[1]));
  if(path==='/api/account/daily'&&method==='POST'){
    const run=await jsonBody(request,4096),{day,hits}=run;
    if(!goodRun(run))return response({message:'That run could not be saved.'},400);
    const checked=await checkedRun(env,request,run),no=refused(response,checked);
    if(no)return no;
    const {slain}=checked;
    // The first run of the day is the one that counts.
    await env.DB.prepare('INSERT OR IGNORE INTO daily_word_results(user_id,day,hits,slain,created_at) VALUES (?,?,?,?,?)')
      .bind(user.id,day,trimmed(hits),slain,now).run();
    return compare(day);
  }
  return response({message:'Not found.'},404);
}
