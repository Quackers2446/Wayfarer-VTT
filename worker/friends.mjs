// Friends, and the One in a Dungeon results they can compare. Nothing here ever hands out an email address.

// Day 1 of the game is 28 December 2026 wherever the player is, so a day either side of UTC is allowed.
function goodRun({day,hits,slain}){
  const today=Math.floor((Date.now()-Date.UTC(2026,11,28))/864e5)+1;
  return Number.isSafeInteger(day)&&day>=1&&Math.abs(day-today)<=1
    &&Number.isSafeInteger(slain)&&slain>=0&&slain<=100
    &&Array.isArray(hits)&&hits.length===7
    &&hits.every(h=>h&&Number.isInteger(h.t)&&h.t>=-1&&h.t<=4&&typeof h.name==='string'&&h.name.length<=80);
}
const trimmed=hits=>JSON.stringify(hits.map(h=>({t:h.t,name:h.name})));

// Where a score falls among everyone who has finished that day, and how many gave each answer. No sign-in needed.
export async function scoresRoute(request,env,player,{response,jsonBody}){
  if(request.method!=='POST')return response({message:'Not found.'},404);
  const run=await jsonBody(request,4096),{day,hits,slain,visitor}=run;
  const guest=typeof visitor==='string'&&/^[a-f0-9-]{36}$/.test(visitor)?'visitor:'+visitor:null;
  if(!(player||guest)||!goodRun(run))return response({message:'That run could not be saved.'},400);
  // Signing in after finishing must not count the same run twice.
  const played=guest&&await env.DB.prepare('SELECT player FROM daily_word_scores WHERE day=? AND player=?').bind(day,guest).first();
  const who=played?guest:player?player.id:guest;
  // The first run of the day is the one counted.
  const added=await env.DB.prepare('INSERT OR IGNORE INTO daily_word_scores(day,player,slain,hits,created_at) VALUES (?,?,?,?,?)').bind(day,who,slain,trimmed(hits),Date.now()).run();
  if(added.meta.changes){
    const count=(slot,value)=>env.DB.prepare('INSERT INTO daily_word_tally(day,slot,value,n) VALUES (?,?,?,1) ON CONFLICT(day,slot,value) DO UPDATE SET n=n+1').bind(day,slot,value);
    await env.DB.batch([count(-1,String(slain)),...hits.flatMap((h,i)=>h.name?[count(i,h.name)]:[])]);
  }
  const mine=await env.DB.prepare('SELECT slain FROM daily_word_scores WHERE day=? AND player=?').bind(day,who).first();
  const spread={},said=Array.from({length:7},()=>({}));let players=0;
  for(const row of (await env.DB.prepare('SELECT slot,value,n FROM daily_word_tally WHERE day=?').bind(day).all()).results){
    if(row.slot===-1){spread[row.value]=row.n;players+=row.n;}
    else if(said[row.slot])Object.defineProperty(said[row.slot],row.value,{value:row.n,enumerable:true});
  }
  return response({players,spread,said,mine:mine.slain});
}
export async function friendsRoute(request,env,user,path,{response,jsonBody}){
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
    return response({code:await myCode(),
      friends:rows.filter(r=>r.accepted_at).map(person),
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
    const run=await jsonBody(request,4096),{day,hits,slain}=run;
    if(!goodRun(run))return response({message:'That run could not be saved.'},400);
    // The first run of the day is the one that counts.
    await env.DB.prepare('INSERT OR IGNORE INTO daily_word_results(user_id,day,hits,slain,created_at) VALUES (?,?,?,?,?)')
      .bind(user.id,day,trimmed(hits),slain,now).run();
    return compare(day);
  }
  return response({message:'Not found.'},404);
}
