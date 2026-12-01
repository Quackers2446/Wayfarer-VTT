import {creationLevelCap,levelFromEarnedXp} from '../dist/campaign-progression.mjs';
import {validRuleSet} from './spell-rule-schema.mjs';

export function databaseQuotaExceeded(error) {
  for (let cause = error; cause; cause = cause.cause) {
    if (/daily row (?:read|write) limit/i.test(cause.message ?? String(cause))) return true;
  }
  return false;
}

export async function campaignEarnedXp(env, controller, scope = null) {
  const result = await env.DB.prepare(`SELECT MAX(CAST(json_extract(hero.value,'$.earnedXp') AS INTEGER)) AS xp
    FROM game_sessions s JOIN json_each(s.state,'$.battle.actors') hero
    WHERE (? IS NULL OR s.id=? OR json_extract(s.state,'$.room.hubSession')=?)
    AND COALESCE(json_extract(s.map,'$.module'),'')<>'training'
    AND json_extract(hero.value,'$.side')='party'
    AND (EXISTS(SELECT 1 FROM session_players p WHERE p.session_id=s.id AND p.controller=?)
      OR EXISTS(SELECT 1 FROM account_rooms ar WHERE ar.room_id=s.id AND ar.user_id=?))
    AND (json_extract(hero.value,'$.fallenController')=? OR EXISTS(
      SELECT 1 FROM json_each(s.state,'$.battle.controllers') claim
      WHERE claim.key=json_extract(hero.value,'$.id') AND claim.value=?))`)
    .bind(scope,scope,scope,controller,controller,controller,controller).first();
  return result?.xp ?? 0;
}

export const accounts=(()=>{
 const sessionCookie='__Host-wayfarer-account',nonceCookie='__Host-wayfarer-login',hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(''),random=()=>hex(crypto.getRandomValues(new Uint8Array(32))),sha=async value=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))),maxBytes=1536*1024;
 const response=(data,status=200,extra={})=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...extra}});
 const cookie=(name,value,seconds)=>`${name}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Strict`;
 const credential=(request,name)=>{const values=(request.headers.get('Cookie')??'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(name+'='));const value=values.length===1?values[0].slice(name.length+1):'';return /^[a-f0-9]{64}$/.test(value)?value:null;};
 const profile=row=>row?{id:row.id,email:row.email,displayName:row.display_name,bio:row.bio,createdAt:row.created_at,photo:row.photo_id??null}:null;
<<<<<<< Updated upstream
=======
 const normalizeEmail=value=>String(value||'').trim().toLowerCase();
 const emailOk=value=>{const email=normalizeEmail(value);return email.length>3&&email.length<=320&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);};
 const closedBeta=env=>env?.CLOSED_BETA==='1'||env?.CLOSED_BETA===1||env?.CLOSED_BETA===true;
 const adminEmails=env=>String(env?.BETA_ADMIN_EMAILS||'').split(/[,;\s]+/).map(normalizeEmail).filter(emailOk);
 const isAdminEmail=(env,email)=>adminEmails(env).includes(normalizeEmail(email));
 async function isApproved(env,email){
  const normalized=normalizeEmail(email);if(!emailOk(normalized))return false;
  if(isAdminEmail(env,normalized))return true;
  if(!closedBeta(env))return true;
  try{return Boolean(await env.DB.prepare('SELECT email FROM beta_allowlist WHERE email=?').bind(normalized).first());}
  catch(error){if(databaseQuotaExceeded(error))throw error;return false;}
 }
 async function ensureAdminListed(env,email){
  const normalized=normalizeEmail(email);if(!isAdminEmail(env,normalized))return;
  try{await env.DB.prepare('INSERT INTO beta_allowlist(email,note,created_at,created_by) VALUES (?,?,?,?) ON CONFLICT(email) DO NOTHING').bind(normalized,'Beta admin',Date.now(),'system').run();}catch{/* table may be missing until migration */}
 }
 async function allowlistEmail(env,email,{note='',createdBy=null}={}){
  const normalized=normalizeEmail(email);if(!emailOk(normalized))return false;
  await env.DB.prepare('INSERT INTO beta_allowlist(email,note,created_at,created_by) VALUES (?,?,?,?) ON CONFLICT(email) DO UPDATE SET note=CASE WHEN excluded.note=? THEN beta_allowlist.note ELSE excluded.note END').bind(normalized,note,Date.now(),createdBy,note).run();
  return true;
 }
 const inviteTokenOk=value=>typeof value==='string'&&/^[a-f0-9]{32,64}$/.test(value);
 /** Redeem a shareable invite for any Google email — adds them to the allowlist. */
 async function redeemInvite(env,rawToken,email){
  if(!inviteTokenOk(rawToken)||!emailOk(email))return {ok:false,message:'This invite link is invalid.'};
  const hash=await sha(rawToken);
  const row=await env.DB.prepare('SELECT token_hash,label,expires_at,max_uses,use_count,revoked FROM beta_invites WHERE token_hash=?').bind(hash).first();
  if(!row||row.revoked)return {ok:false,message:'This invite link is no longer valid.'};
  if(row.expires_at!=null&&row.expires_at<=Date.now())return {ok:false,message:'This invite link has expired.'};
  if(row.max_uses>0&&row.use_count>=row.max_uses)return {ok:false,message:'This invite link has already been used up.'};
  const note=row.label?('Invite: '+row.label):'Joined via invite link';
  await allowlistEmail(env,email,{note,createdBy:'invite:'+hash.slice(0,12)});
  const updated=await env.DB.prepare('UPDATE beta_invites SET use_count=use_count+1 WHERE token_hash=? AND revoked=0 AND (expires_at IS NULL OR expires_at>?) AND (max_uses=0 OR use_count<max_uses) RETURNING use_count').bind(hash,Date.now()).first();
  if(!updated)return {ok:false,message:'This invite link could not be redeemed. Try again or ask for a new invite.'};
  return {ok:true,label:row.label||null};
 }
 async function peekInvite(env,rawToken){
  if(!inviteTokenOk(rawToken))return {valid:false,message:'This invite link is invalid.'};
  const row=await env.DB.prepare('SELECT label,expires_at,max_uses,use_count,revoked FROM beta_invites WHERE token_hash=?').bind(await sha(rawToken)).first();
  if(!row||row.revoked)return {valid:false,message:'This invite link is no longer valid.'};
  if(row.expires_at!=null&&row.expires_at<=Date.now())return {valid:false,message:'This invite link has expired.'};
  if(row.max_uses>0&&row.use_count>=row.max_uses)return {valid:false,message:'This invite link has already been used up.'};
  return {valid:true,label:row.label||null,remaining:row.max_uses>0?Math.max(0,row.max_uses-row.use_count):null};
 }
>>>>>>> Stashed changes
 async function identity(request,env){const token=credential(request,sessionCookie);if(!token)return null;return env.DB.prepare('SELECT u.*,p.image_id AS photo_id FROM account_users u LEFT JOIN account_photos p ON p.user_id=u.id JOIN account_sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires_at>?').bind(await sha(token),Date.now()).first();}
 async function roomOwner(env,id){return env.DB.prepare("SELECT user_id FROM account_rooms WHERE room_id=? AND role='owner'").bind(id).first();}
 async function addRoom(env,user,id,owner=false){if(!user)return;await env.DB.prepare("INSERT INTO account_rooms (user_id,room_id,role) SELECT ?,id,? FROM game_sessions WHERE id=? ON CONFLICT(user_id,room_id) DO UPDATE SET role=CASE WHEN excluded.role='owner' THEN 'owner' ELSE account_rooms.role END").bind(user.id,owner?'owner':'member',id).run();}
 async function jsonBody(request,limit=maxBytes+2048){const reader=request.body?.getReader();if(!reader)throw Error('Missing request body.');let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('This account library is too large.');}chunks.push(value);}return JSON.parse(await new Blob(chunks).text());}
 const decode=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 let keysCache=null,keysExpires=0;
 async function googleKeys(force=false){if(!force&&keysCache&&Date.now()<keysExpires)return keysCache;const result=await fetch('https://www.googleapis.com/oauth2/v3/certs',{signal:AbortSignal.timeout(10000)});if(!result.ok)throw Error('Google verification is temporarily unavailable.');const data=await result.json();if(!Array.isArray(data.keys))throw Error('Google verification keys are unavailable.');keysCache=data.keys;keysExpires=Date.now()+Math.min(21600,Number(/max-age=(\d+)/.exec(result.headers.get('Cache-Control')??'')?.[1]??300))*1000;return keysCache;}
 async function verify(token,clientId,nonce){
  if(typeof token!=='string'||token.length>16000)throw Error('Invalid Google sign-in response.');const parts=token.split('.');if(parts.length!==3)throw Error('Invalid Google sign-in response.');let header,payload;try{header=JSON.parse(new TextDecoder().decode(decode(parts[0])));payload=JSON.parse(new TextDecoder().decode(decode(parts[1])));}catch{throw Error('Invalid Google sign-in response.');}
  if(header.alg!=='RS256'||typeof header.kid!=='string')throw Error('Invalid Google signature.');let key=(await googleKeys()).find(k=>k.kid===header.kid);if(!key)key=(await googleKeys(true)).find(k=>k.kid===header.kid);if(!key)throw Error('Unknown Google signing key.');const imported=await crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',imported,decode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))throw Error('Invalid Google signature.');
  const now=Math.floor(Date.now()/1000);if(!['accounts.google.com','https://accounts.google.com'].includes(payload.iss)||!(payload.aud===clientId||Array.isArray(payload.aud)&&payload.aud.includes(clientId))||payload.azp&&payload.azp!==clientId||!Number.isFinite(payload.exp)||payload.exp<=now||!Number.isFinite(payload.iat)||payload.iat>now+60||payload.iat<now-7200||payload.nonce!==nonce||typeof payload.sub!=='string'||!payload.sub||payload.sub.length>255||payload.email_verified!==true||typeof payload.email!=='string'||payload.email.length>320)throw Error('Google sign-in could not be verified. Please try again.');return payload;
 }
 const name=value=>typeof value==='string'&&value.trim().length>0&&value.trim().length<=24&&!/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
 const blank=()=>({characters:[],spellRules:{},active:null});
 function validWorkspace(value){return value&&typeof value==='object'&&!Array.isArray(value)&&Array.isArray(value.characters)&&value.characters.length<=100&&new Set(value.characters.map(c=>c?.id)).size===value.characters.length&&value.characters.every(c=>c&&typeof c==='object'&&!Array.isArray(c)&&typeof c.id==='string'&&c.id.length>0&&c.id.length<=160&&typeof c.name==='string'&&c.name.length<=50000&&(c.tokenImage==null||/^[a-f0-9]{64}$/.test(c.tokenImage)))&&validRuleSet(value.spellRules??{})&&new TextEncoder().encode(JSON.stringify(value)).byteLength<=maxBytes;}
 async function workspace(env,user){const row=await env.DB.prepare('SELECT data,revision FROM account_workspaces WHERE user_id=?').bind(user.id).first();const tokens=await env.DB.prepare('SELECT token_id FROM account_tokens WHERE user_id=?').bind(user.id).all();return {workspace:row?JSON.parse(row.data):blank(),revision:row?.revision??0,tokens:tokens.results.map(row=>row.token_id)};}
 async function route(request,env,{ownerHash,ownsRoom,validToken,boundedBody}={}){
  const url=new URL(request.url),path=url.pathname;if(!path.startsWith('/api/auth/')&&!path.startsWith('/api/account'))return null;
  if(request.method!=='GET'&&request.headers.get('Origin')!==url.origin)return response({message:'Open Wayfarer to update your account.'},403);
  const avatar=/^\/api\/account\/avatars\/([a-f0-9-]{36})\/([a-f0-9]{64})$/.exec(path);
  if(avatar&&request.method==='GET'){
   const image=await env.DB.prepare('SELECT content_type,body FROM account_photos WHERE user_id=? AND image_id=?').bind(avatar[1],avatar[2]).first();
   return image?new Response(new Uint8Array(image.body),{headers:{'Content-Type':image.content_type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}}):response({message:'This profile photo is unavailable.'},404);
  }
  const user=await identity(request,env);
  try{
   if(path==='/api/auth/session'&&request.method==='GET')return response({user:profile(user),googleClientId:env.GOOGLE_CLIENT_ID??null});
   if(path==='/api/auth/nonce'&&request.method==='POST'){
    if(!env.GOOGLE_CLIENT_ID)return response({message:'Google sign-in is waiting for site configuration.'},503);
    const nonce=random(),expires=Date.now()+600000;await env.DB.batch([env.DB.prepare('DELETE FROM account_challenges WHERE expires_at<?').bind(Date.now()),env.DB.prepare('INSERT INTO account_challenges(nonce_hash,expires_at) VALUES (?,?)').bind(await sha(nonce),expires)]);return response({nonce},200,{'Set-Cookie':cookie(nonceCookie,nonce,600)});
   }
   if(path==='/api/auth/google'&&request.method==='POST'){
    if(!env.GOOGLE_CLIENT_ID)return response({message:'Google sign-in is waiting for site configuration.'},503);const nonce=credential(request,nonceCookie);if(!nonce)return response({message:'Start Google sign-in again.'},401);const hash=await sha(nonce),challenge=await env.DB.prepare('SELECT expires_at FROM account_challenges WHERE nonce_hash=? AND expires_at>?').bind(hash,Date.now()).first();if(!challenge)return response({message:'This sign-in attempt expired. Please try again.'},401);
    const input=await jsonBody(request,20000);let google;try{google=await verify(input.credential,env.GOOGLE_CLIENT_ID,nonce);}catch(error){return response({message:error.message},401);}
    const consumed=await env.DB.prepare('DELETE FROM account_challenges WHERE nonce_hash=? AND expires_at>? RETURNING nonce_hash').bind(hash,Date.now()).first();if(!consumed)return response({message:'This sign-in attempt was already used. Please try again.'},401);
    const now=Date.now(),id=crypto.randomUUID(),suggested=String(google.given_name||google.name||'Adventurer').normalize('NFKC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,'').trim().slice(0,24)||'Adventurer';
    await env.DB.prepare('INSERT INTO account_users(id,google_sub,email,display_name,created_at,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(google_sub) DO UPDATE SET email=excluded.email,updated_at=excluded.updated_at').bind(id,google.sub,google.email,suggested,now,now).run();const row=await env.DB.prepare('SELECT u.*,p.image_id AS photo_id FROM account_users u LEFT JOIN account_photos p ON p.user_id=u.id WHERE u.google_sub=?').bind(google.sub).first(),session=random();await env.DB.batch([env.DB.prepare('DELETE FROM account_sessions WHERE expires_at<?').bind(now),env.DB.prepare('INSERT INTO account_sessions(token_hash,user_id,expires_at) VALUES (?,?,?)').bind(await sha(session),row.id,now+30*86400000)]);const result=response({user:profile(row)},200,{'Set-Cookie':cookie(sessionCookie,session,30*86400)});result.headers.append('Set-Cookie',cookie(nonceCookie,'',0));return result;
   }
   if(path==='/api/auth/logout'&&request.method==='POST'){const token=credential(request,sessionCookie);if(token)await env.DB.prepare('DELETE FROM account_sessions WHERE token_hash=?').bind(await sha(token)).run();return response({ok:true},200,{'Set-Cookie':cookie(sessionCookie,'',0)});}
   if(!user)return response({message:'Sign in to access your account.'},401);
   const expectedAccount=request.headers.get('X-Wayfarer-Account');
   if(expectedAccount && expectedAccount!==user.id)return response({message:'The signed-in account changed. Reload Wayfarer before syncing.'},403);
   if(path==='/api/account/profile'&&request.method==='PUT'){const input=await jsonBody(request,2048);if(!name(input.displayName)||typeof input.bio!=='string'||input.bio.length>240)return response({message:'Enter a display name of 1–24 characters and a bio of up to 240 characters.'},400);await env.DB.prepare('UPDATE account_users SET display_name=?,bio=?,updated_at=? WHERE id=?').bind(input.displayName.trim(),input.bio.trim(),Date.now(),user.id).run();return response({user:profile(await env.DB.prepare('SELECT u.*,p.image_id AS photo_id FROM account_users u LEFT JOIN account_photos p ON p.user_id=u.id WHERE u.id=?').bind(user.id).first())});}
   if(path==='/api/account/photo'){
    if(request.method==='DELETE'){
     await env.DB.prepare('DELETE FROM account_photos WHERE user_id=?').bind(user.id).run();
     return response({user:profile({...user,photo_id:null})});
    }
    if(request.method==='PUT'){
     const id=request.headers.get('X-Photo-Id');
     const blob=await boundedBody(request,256*1024);
     if(!blob)return response({message:'Choose an image under 256 KB after resizing.'},413);
     const image=new Blob([blob],{type:request.headers.get('Content-Type')});
     if(!/^[a-f0-9]{64}$/.test(id??'')||!await validToken(image,id))return response({message:'Choose a valid PNG, JPEG, or WebP photo.'},400);
     await env.DB.prepare('INSERT INTO account_photos(user_id,image_id,content_type,body) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET image_id=excluded.image_id,content_type=excluded.content_type,body=excluded.body').bind(user.id,id,image.type,await image.arrayBuffer()).run();
     return response({user:profile({...user,photo_id:id})});
    }
   }
   if(path==='/api/account/workspace'){
    if(request.method==='GET')return response(await workspace(env,user));
<<<<<<< Updated upstream
    if(request.method==='PUT'){const input=await jsonBody(request);if(!Number.isSafeInteger(input.revision)||input.revision<0||!validWorkspace(input.workspace))return response({message:'The character library or spell rules are invalid or exceed the 1.5 MB account limit.'},400);const value={characters:input.workspace.characters,spellRules:input.workspace.spellRules??{},active:input.workspace.active??null};const refs=[...new Set(value.characters.map(c=>c.tokenImage).filter(Boolean))];const available=await env.DB.prepare('SELECT token_id FROM account_tokens WHERE user_id=?').bind(user.id).all();if(refs.some(hash=>!available.results.some(row=>row.token_id===hash)))return response({message:'Upload missing character token images before saving the library.'},400);await env.DB.prepare('INSERT INTO account_workspaces(user_id,data,revision,updated_at) VALUES (?,?,0,?) ON CONFLICT(user_id) DO NOTHING').bind(user.id,JSON.stringify(blank()),Date.now()).run();const result=await env.DB.prepare('UPDATE account_workspaces SET data=?,revision=revision+1,updated_at=? WHERE user_id=? AND revision=? RETURNING revision').bind(JSON.stringify(value),Date.now(),user.id,input.revision).first();if(!result)return response({...await workspace(env,user),message:'This account changed on another device.'},409);return response({revision:result.revision});}
=======
    if(request.method==='PUT'){const input=await jsonBody(request);if(!Number.isSafeInteger(input.revision)||input.revision<0||!validWorkspace(input.workspace))return response({message:'The character library or spell rules are invalid or exceed the 1.5 MB account limit.'},400);const newBuilt=input.workspace.characters.filter(c=>c.creation?.version===1&&c.level>1);
      if(newBuilt.length){
        const stored=await env.DB.prepare('SELECT data FROM account_workspaces WHERE user_id=?').bind(user.id).first();
        const cap=creationLevelCap(levelFromEarnedXp(await campaignEarnedXp(env,user.id)));
        const previous=new Set((stored?JSON.parse(stored.data).characters:[]).map(c=>c.id));
        if(newBuilt.some(c=>!previous.has(c.id)&&(!Number.isInteger(c.level)||c.level>cap)))return response({message:'New characters can start at level '+cap+' or lower.'},400);
      }
      const value={characters:input.workspace.characters,spellRules:input.workspace.spellRules??{},active:input.workspace.active??null,preferredCharacter:preferredId(input.workspace)};const refs=[...new Set(value.characters.map(c=>c.tokenImage).filter(Boolean))];const available=await env.DB.prepare('SELECT token_id FROM account_tokens WHERE user_id=?').bind(user.id).all();if(refs.some(hash=>!available.results.some(row=>row.token_id===hash)))return response({message:'Upload missing character token images before saving the library.'},400);await env.DB.prepare('INSERT INTO account_workspaces(user_id,data,revision,updated_at) VALUES (?,?,0,?) ON CONFLICT(user_id) DO NOTHING').bind(user.id,JSON.stringify(blank()),Date.now()).run();const result=await env.DB.prepare('UPDATE account_workspaces SET data=?,revision=revision+1,updated_at=? WHERE user_id=? AND revision=? RETURNING revision').bind(JSON.stringify(value),Date.now(),user.id,input.revision).first();if(!result)return response({...await workspace(env,user),message:'This account changed on another device.'},409);return response({revision:result.revision});}
>>>>>>> Stashed changes
   }
   const token=/^\/api\/account\/tokens\/([a-f0-9]{64})$/.exec(path);
   if(token){if(request.method==='GET'){const asset=await env.DB.prepare('SELECT content_type,body FROM account_tokens WHERE user_id=? AND token_id=?').bind(user.id,token[1]).first();return asset?new Response(new Uint8Array(asset.body),{headers:{'Content-Type':asset.content_type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}}):response({message:'This token is not in your account.'},404);}
    if(request.method==='PUT'){if(Number(request.headers.get('Content-Length'))>1280*1024)return response({message:'Token image is too large.'},413);const reader=request.body?.getReader(),chunks=[];let size=0;if(!reader)return response({message:'Choose a token image.'},400);while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1280*1024){await reader.cancel();return response({message:'Token image is too large.'},413);}chunks.push(value);}const blob=new Blob(chunks,{type:request.headers.get('Content-Type')});if(!await validToken(blob,token[1]))return response({message:'Invalid token image.'},400);const bytes=await blob.arrayBuffer(),saved=await env.DB.prepare('INSERT INTO account_tokens(user_id,token_id,content_type,body,created_at) SELECT ?,?,?,?,? WHERE COALESCE((SELECT SUM(length(body)) FROM account_tokens WHERE user_id=?),0)+?<=16777216 ON CONFLICT(user_id,token_id) DO NOTHING').bind(user.id,token[1],blob.type,bytes,Date.now(),user.id,bytes.byteLength).run();if(!saved.meta.changes&&!await env.DB.prepare('SELECT token_id FROM account_tokens WHERE user_id=? AND token_id=?').bind(user.id,token[1]).first())return response({message:'Your account token images exceed 16 MB.'},413);return response({ok:true});}
   }
   if(path==='/api/account/link-rooms'&&request.method==='POST'){
    const input=await jsonBody(request,16000),roomIds=Array.isArray(input.rooms)?input.rooms.filter(id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id)).slice(0,100):[],presented=await ownerHash(request),owned=presented?await env.DB.prepare('SELECT id,state,revision FROM game_sessions WHERE owner_key_hash=?').bind(presented).all():{results:[]};let linked=0;
    for(const room of owned.results){const existing=await roomOwner(env,room.id);if(existing&&existing.user_id!==user.id)continue;await addRoom(env,user,room.id,true);linked++;
     if(typeof input.previousController==='string'&&/^[a-f0-9-]{36}$/.test(input.previousController)&&!await env.DB.prepare('SELECT id FROM account_users WHERE id=?').bind(input.previousController).first()){const state=JSON.parse(room.state),controllers=state.battle?.controllers??{};let changed=false;for(const actor of Object.keys(controllers))if(controllers[actor]===input.previousController){controllers[actor]=user.id;changed=true;}if(changed)await env.DB.prepare('UPDATE game_sessions SET state=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(state),room.id,room.revision).run();}
    }
    for(const id of roomIds)await addRoom(env,user,id,false);
    return response({linked});
   }
   return response({message:'This account action is unavailable.'},405);
  }catch(error){if(databaseQuotaExceeded(error))throw error;return response({message:error instanceof SyntaxError?'The request could not be read.':error.message||'Account storage is temporarily unavailable.'},400);}
 }
 return {route,identity,roomOwner,addRoom,profile,verify,validWorkspace};
})();
