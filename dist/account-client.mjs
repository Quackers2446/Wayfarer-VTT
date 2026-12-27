import {applyRecordEconomy,recordEconomy,reconcileEconomy} from './character-sync.mjs';
import {settleLevelXp,canLevelUp,characterLevel,xpAtLevel} from './campaign-progression.mjs';
import {emptyWorkspace,mergeWorkspaces,importGuestWorkspace,preferredCharacterId} from './account-merge.mjs';
import {storedImage,prepareTokenImage} from './character-token.mjs';
import {knownRooms,rememberRooms} from './adventure-rooms.mjs';
const deskKey='wayfarer-desk-v1',rulesKey='wayfarer-spell-rules-v1',guestKey='wayfarer-guest-workspace-v1',ownerKey='wayfarer-active-account-v1',guestPlayer='wayfarer-guest-player-v1',pendingKey='wayfarer-pending-characters-v1',cacheKey=id=>'wayfarer-account-cache-v1:'+id;
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const store=(key,value)=>{const encoded=JSON.stringify(value);try{localStorage.setItem(key,encoded);}catch(error){for(const candidate of Object.keys(localStorage)){if(candidate.startsWith('wayfarer-account-cache-v1:')&&candidate!==key&&!read(candidate,{}).dirty)localStorage.removeItem(candidate);}localStorage.setItem(key,encoded);}};
const stashDrafts=scope=>store('wayfarer-device-drafts-v1:'+scope,{builder:read('wayfarer-character-builder-v1',null),spells:read('wayfarer-spell-rule-drafts-v1',{}),preview:read('wayfarer-preview-room-v2',null),activeMap:read('wayfarer-active-map-v1',null)});
const restoreDrafts=scope=>{const drafts=read('wayfarer-device-drafts-v1:'+scope,{builder:null,spells:{}});if(drafts.builder)store('wayfarer-character-builder-v1',drafts.builder);else localStorage.removeItem('wayfarer-character-builder-v1');store('wayfarer-spell-rule-drafts-v1',drafts.spells);if(drafts.preview)store('wayfarer-preview-room-v2',drafts.preview);else localStorage.removeItem('wayfarer-preview-room-v2');if(drafts.activeMap)store('wayfarer-active-map-v1',drafts.activeMap);else localStorage.removeItem('wayfarer-active-map-v1');};
const currentWorkspace=()=>{const state=read(deskKey,{});return {characters:state.characters??[],active:state.active??null,preferredCharacter:preferredCharacterId(state),spellRules:read(rulesKey,{})};};
const writeWorkspace=workspace=>{
 const previous=read(deskKey,{});
 const characters=workspace.characters??[];
 const preferred=preferredCharacterId({
  characters,
  preferredCharacter:workspace.preferredCharacter!==undefined?workspace.preferredCharacter:previous.preferredCharacter
 });
 const state={...previous,characters,active:workspace.active??null,preferredCharacter:preferred};
 store(deskKey,state);store(rulesKey,workspace.spellRules??{});document.dispatchEvent(new CustomEvent('wayfarer:cloud-workspace',{detail:state}));
};
/** Queue characters to merge after account/guest workspace settles (survives cloud apply). */
export function queuePendingCharacters(characters){
  const list=Array.isArray(characters)?characters:[characters];
  store(pendingKey,[...read(pendingKey,[]),...list.filter(Boolean)]);
}
function consumePendingCharacters(){
  const pending=read(pendingKey,[]);
  if(!pending.length)return [];
  localStorage.removeItem(pendingKey);
  const workspace=currentWorkspace();
  const added=[];
  for(const character of pending){
    if(!character?.id||!character?.name)continue;
    // Never replace real characters by display name. Fixture/test imports may only replace their own sourceKey/id.
    const isTestImport=typeof character.sourceKey==='string' && character.sourceKey.startsWith('test:');
    if(isTestImport && user) continue; // Do not inject QA fixtures into a signed-in cloud library.
    workspace.characters=(workspace.characters??[]).filter(existing=>
      existing.id!==character.id &&
      !(character.sourceKey && existing.sourceKey===character.sourceKey)
    );
    workspace.characters.push(character);
    added.push(character);
  }
  if(!added.length)return [];
  apply(workspace);
  if(user&&cache){
    // Skip cloud dirty for pure test imports (already filtered when signed in).
    if(added.some(character=>!(typeof character.sourceKey==='string' && character.sourceKey.startsWith('test:')))){
      cache.local=currentWorkspace();cache.dirty=true;try{persist();}catch{}void syncAccount();
    }
  }
  else store(guestKey,currentWorkspace());
  document.dispatchEvent(new CustomEvent('wayfarer:pending-characters',{detail:{characters:added}}));
  return added;
}
// Do not display cached private account data before this browser's login session is checked.
export function prepareAccountWorkspace(){try{const previous=localStorage.getItem(ownerKey);if(previous){stashDrafts(previous);restoreDrafts('guest');rememberRooms(read('wayfarer-guest-rooms-v1',[]),{authoritative:true});const guest=read(guestKey,emptyWorkspace());store(deskKey,{characters:guest.characters??[],active:guest.active??null,preferredCharacter:preferredCharacterId(guest)});store(rulesKey,guest.spellRules??{});}}catch{}}
const inviteKey='wayfarer-beta-invite-v1';
let retryAccountAt=0;
let user=null,googleClientId=null,status='Checking sign-in…',cache=null,conflicts=[],remote=null,ready=false,busy=false,sessionReached=false,closedBeta=false,betaAdmin=false,inviteInfo=null,timer,uploaded=new Set(),googleLoading;
const notify=()=>document.dispatchEvent(new Event('wayfarer:account-status'));
// The Ledger (login calendar): what the server last said about it, and its actions.
let ledger=null;
const browserZone=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone;}catch{return 'UTC';}};
function keepLedger(next){
 if(!next)return ledger;
 ledger=next;
 // The dice styles read this to know which dice have been earned.
 try{localStorage.setItem('wayfarer-ledger-cosmetics-v1',JSON.stringify(next.cosmetics??[]));}catch{}
 notify();return ledger;
}
export const accountLedger=()=>user?ledger:null;
export const accountCharacters=()=>user&&cache?cache.local.characters??[]:[];
export async function refreshLedger(){return user?keepLedger((await request('/api/account/ledger?zone='+encodeURIComponent(browserZone()))).ledger):null;}
export async function claimLedgerDay(day,choice){const result=await request('/api/account/ledger/claim',{method:'POST',body:{day,choice,zone:browserZone()}});keepLedger(result.ledger);return result;}
export async function changeLedger(action,body={}){const result=await request('/api/account/ledger/'+action,{method:'POST',body});keepLedger(result.ledger);return result;}
export function collectLedgerReward(rewardId,characterId){
 return campaignAccountAction(async()=>{
  const base=structuredClone(cache.base);
  const result=await request('/api/account/ledger/collect',{method:'POST',body:{rewardId,characterId}});
  acceptCampaignAccount(result.account,base,characterId);
  keepLedger(result.ledger);
  return result;
 });
}
export const accountState=()=>({user,googleClientId,status,ready,busy,conflicts,sessionReached,closedBeta,betaAdmin,inviteInfo,pendingInvite:readInvite()});
export function readInvite(){try{const token=sessionStorage.getItem(inviteKey);return /^[a-f0-9]{32,64}$/.test(token||'')?token:null;}catch{return null;}}
export function clearInvite(){try{sessionStorage.removeItem(inviteKey);}catch{/* ignore */}inviteInfo=null;}
export async function captureBetaInvite(token){
 if(!/^[a-f0-9]{32,64}$/.test(token||''))return {valid:false,message:'This invite link is invalid.'};
 try{sessionStorage.setItem(inviteKey,token);}catch{/* ignore */}
 try{
  inviteInfo=await request('/api/auth/invite/'+token);
  status=inviteInfo.valid?'Invite ready — sign in with Google to join the closed beta.':(inviteInfo.message||'This invite link cannot be used.');
 }catch(error){inviteInfo={valid:false,message:error.message};status=error.message;}
 notify();return inviteInfo;
}
async function request(path,{method='GET',body,headers}={}){const response=await fetch(path,{method,credentials:'same-origin',headers:{...(body&&!(body instanceof Blob)?{'Content-Type':'application/json'}:{}),...(user&&path.startsWith('/api/account/')?{'X-Wayfarer-Account':user.id}:{}),...headers},body:body instanceof Blob?body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});const data=await response.json().catch(()=>({}));if(!response.ok){const error=Error(data.message??'Account storage could not be reached.');error.status=response.status;error.data=data;throw error;}return data;}
export {request as accountRequest};
function persist(){if(!user||!cache)return;store(cacheKey(user.id),cache);}
export function accountLibraryChanged(){
 try{
 if(!ready)return;
 if(!user||!cache){store(guestKey,currentWorkspace());return;}
 cache.local=currentWorkspace();for(const conflict of conflicts)conflict.local=conflict.kind==='character'?cache.local.characters.find(c=>c.id===conflict.id):cache.local.spellRules[conflict.id];cache.dirty=true;try{persist();}catch{status='Browser storage is full. Keep this tab open and sync before signing out.';notify();return;}status=conflicts.length?'Resolve changes from another device.':'Changes saved on this device; syncing…';notify();clearTimeout(timer);timer=setTimeout(()=>void syncAccount(),650);
 }catch{status='Browser storage is full. Your changes remain in the open tab; free space before closing it.';notify();}
}
function apply(workspace){writeWorkspace(structuredClone(workspace));}
async function uploadTokens(workspace){for(const hash of new Set(workspace.characters.map(c=>c.tokenImage).filter(Boolean))){if(uploaded.has(hash))continue;let blob=await storedImage(hash).catch(()=>null);if(!blob){for(const room of knownRooms()){const result=await fetch(`/api/sessions/${room.id}/tokens/${hash}`);if(result.ok){blob=await result.blob();break;}}}if(!blob)throw Error('A character token is missing from this browser. Choose its image again to finish syncing.');await request('/api/account/tokens/'+hash,{method:'PUT',body:blob,headers:{'Content-Type':blob.type}});uploaded.add(hash);}}
export async function syncAccount(){
 if(!user||!cache||busy||conflicts.length)return;busy=true;notify();
 try{for(let attempt=0;attempt<4;attempt++){
   const local=currentWorkspace();cache.local=local;persist();
   if(!cache.dirty){const cloud=await request('/api/account/workspace');uploaded=new Set(cloud.tokens);if(cloud.revision!==cache.revision){const merge=mergeWorkspaces(cache.base,currentWorkspace(),cloud.workspace);remote=cloud;conflicts=merge.conflicts;if(conflicts.length){cache.local=merge.workspace;cache.conflicts=conflicts;cache.remote=remote;persist();apply(merge.workspace);status='Both devices changed the same items. Choose which changes to keep.';return;}cache={base:cloud.workspace,local:merge.workspace,revision:cloud.revision,dirty:JSON.stringify(merge.workspace)!==JSON.stringify(cloud.workspace)};persist();apply(merge.workspace);if(cache.dirty)continue;}if(cache.dirty)continue;status='Everything is synced.';return;}
   status='Saving your library…';notify();await uploadTokens(local);const snapshot=structuredClone(local);
   try{const result=await request('/api/account/workspace',{method:'PUT',body:{revision:cache.revision,workspace:snapshot}});const latest=currentWorkspace();cache={base:snapshot,local:latest,revision:result.revision,dirty:JSON.stringify(latest)!==JSON.stringify(snapshot)};persist();if(cache.dirty)continue;status='Everything is synced.';return;}
   catch(error){if(error.status!==409)throw error;const cloud=error.data;uploaded=new Set(cloud.tokens);const merge=mergeWorkspaces(cache.base,currentWorkspace(),cloud.workspace);remote=cloud;conflicts=merge.conflicts;if(conflicts.length){cache.local=merge.workspace;cache.conflicts=conflicts;cache.remote=remote;persist();apply(merge.workspace);status='Both devices changed the same items. Choose which changes to keep.';return;}cache={base:cloud.workspace,local:merge.workspace,revision:cloud.revision,dirty:true};persist();apply(merge.workspace);}
  }status='Your account is busy. Changes remain saved on this device and will retry.';
 }catch(error){status=error.status===401?'Your login expired. Sign in again to sync these saved changes.':'Saved on this device. '+error.message;}
 finally{busy=false;notify();}
}
export async function resolveAccountConflict(index,choice){const conflict=conflicts[index];if(!conflict)return;const workspace=structuredClone(cache.local),value=choice==='local'?conflict.local:conflict.cloud;if(conflict.kind==='character'){workspace.characters=workspace.characters.filter(c=>c.id!==conflict.id);if(value)workspace.characters.push(value);}else{delete workspace.spellRules[conflict.id];if(value)workspace.spellRules[conflict.id]=value;}conflicts.splice(index,1);cache.local=workspace;cache.conflicts=conflicts;persist();if(conflicts.length){apply(workspace);notify();return;}cache.base=remote.workspace;cache.revision=remote.revision;cache.dirty=true;delete cache.conflicts;delete cache.remote;persist();apply(workspace);await syncAccount();}
async function adopt(signedIn){
 const guest=read(guestKey,currentWorkspace()),guestRooms=knownRooms(),previousController=localStorage.getItem('wayfarer-player-v1'),old=read(cacheKey(signedIn.id),null);const cloud=await request('/api/account/workspace?ledger=1&zone='+encodeURIComponent(browserZone()));user=signedIn;uploaded=new Set(cloud.tokens);keepLedger(cloud.ledger);
 const merged=old?.dirty?mergeWorkspaces(old.base,old.local,cloud.workspace):{workspace:cloud.workspace,conflicts:[]};cache={base:cloud.workspace,local:merged.workspace,revision:cloud.revision,dirty:Boolean(old?.dirty)};conflicts=merged.conflicts;remote=cloud;
 const linked=localStorage.getItem('wayfarer-guest-linked-account-v1');if(!linked){stashDrafts('guest');store('wayfarer-device-drafts-v1:'+user.id,read('wayfarer-device-drafts-v1:guest',{builder:null,spells:{}}));const imported=importGuestWorkspace(cache.local,guest);cache.local=imported.workspace;conflicts.push(...imported.conflicts);cache.dirty=JSON.stringify(cache.local)!==JSON.stringify(cloud.workspace);}
 if(old?.conflicts?.length){conflicts=old.conflicts;remote=old.remote;cache.local=old.local;cache.dirty=true;}
 if(conflicts.length){cache.conflicts=conflicts;cache.remote=remote;}persist();if(!linked)localStorage.setItem('wayfarer-guest-linked-account-v1',user.id);store('wayfarer-guest-rooms-v1',guestRooms);restoreDrafts(user.id);localStorage.setItem(ownerKey,user.id);if(previousController&&previousController!==user.id&&!localStorage.getItem(guestPlayer))localStorage.setItem(guestPlayer,previousController);localStorage.setItem('wayfarer-player-v1',user.id);localStorage.setItem('wayfarer-username-v1',user.displayName);apply(cache.local);ready=true;
 await request('/api/account/link-rooms',{method:'POST',body:{previousController:previousController!==user.id?previousController:undefined,rooms:!linked||linked===user.id?guestRooms.map(room=>room.id):[]}}).catch(error=>{status='Signed in. Room linking will retry: '+error.message;});
 const linkedRooms=await request('/api/rooms?controller='+user.id).catch(()=>null);if(linkedRooms)rememberRooms(linkedRooms.rooms,{authoritative:true});
 if(!conflicts.length)await syncAccount();else{status='Choose which versions to keep before syncing.';notify();}
 return previousController!==user.id;
}
async function restoreSession(){
 try{
  const session=await request('/api/auth/session');
  sessionReached=true;
  googleClientId=session.googleClientId??null;
  closedBeta=Boolean(session.closedBeta);
  betaAdmin=Boolean(session.betaAdmin);
  if(session.user){
   const changed=await adopt(session.user);
   betaAdmin=Boolean(session.betaAdmin)||betaAdmin;
   if(changed){location.reload();return true;}
   consumePendingCharacters();
  }else{
   const previous=localStorage.getItem(ownerKey);
   user=null;ready=true;
   status=closedBeta
    ?(readInvite()?'Invite ready — sign in with Google to join.':'Wayfarer is in closed beta. Sign in with an approved Google account or invite link.')
    :'Guest mode · saved in this browser.';
   if(previous){
    localStorage.removeItem(ownerKey);
    const player=localStorage.getItem(guestPlayer)??crypto.randomUUID();
    localStorage.setItem('wayfarer-player-v1',player);
    apply(read(guestKey,emptyWorkspace()));
    location.reload();
    return true;
   }
   store(guestKey,currentWorkspace());
   store('wayfarer-guest-rooms-v1',knownRooms());
   consumePendingCharacters();
  }
  const pending=readInvite();
  if(pending&&!user)await captureBetaInvite(pending).catch(()=>{});
  notify();return false;
 }
 catch(error){
  sessionReached=false;ready=true;
  if(error.data?.code==='database-quota'){
   closedBeta=Boolean(error.data.closedBeta);
   retryAccountAt=Date.now()+60000;
   status=error.message;
  }else status=closedBeta?'Could not reach Wayfarer accounts. Refresh to try again.':'Account connection unavailable. Guest data remains on this device.';
  consumePendingCharacters();notify();return false;
 }
}
let settle;
const settled=new Promise(resolve=>{settle=resolve;});
// Resolves once the sign-in check is done. It stays pending when that check reloads the page,
// and gives up after a while so a slow account service cannot keep a guest out of a room.
export const accountSettled=(limit=8000)=>Promise.race([settled,new Promise(resolve=>setTimeout(resolve,limit))]);
export async function startAccounts(){
 if(!await restoreSession())settle();
 setInterval(()=>{if(Date.now()>=retryAccountAt&&document.visibilityState==='visible'&&!document.querySelector('dialog[open]')&&!document.activeElement?.matches('input,textarea,select')){if(!sessionReached&&!user)void restoreSession();else void syncAccount();}},20000);window.addEventListener('online',()=>{if(!sessionReached&&!user)void restoreSession();else void syncAccount();});window.addEventListener('focus',()=>{if(!ready)return;if(!sessionReached&&!user)void restoreSession();else void syncAccount();});document.addEventListener('wayfarer:library-saved',accountLibraryChanged);
}
async function googleScript(){if(window.google?.accounts?.id)return;googleLoading??=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;script.onload=resolve;script.onerror=()=>{googleLoading=null;reject(Error('Google sign-in could not load. Check your connection or content blocker.'));};document.head.append(script);});await googleLoading;}
export async function mountGoogleButton(host){
 if(window.wayfarerDesktop){
  if(!host||user)return;
  host.innerHTML='<button type="button" class="button">Sign in with your browser</button>';
  host.firstChild.onclick=()=>window.wayfarerDesktop.signIn();return;
 }
 if(!host||!googleClientId||user)return;try{await googleScript();if(!host.isConnected)return;const challenge=await request('/api/auth/nonce',{method:'POST'});if(!host.isConnected)return;window.google.accounts.id.initialize({client_id:googleClientId,nonce:challenge.nonce,auto_select:false,callback:async({credential})=>{try{status='Signing in…';notify();const invite=readInvite();const result=await request('/api/auth/google',{method:'POST',body:{credential,...(invite?{invite}:{})}});if(result.inviteRedeemed)clearInvite();store(guestKey,currentWorkspace());closedBeta=Boolean(result.closedBeta??closedBeta);betaAdmin=Boolean(result.betaAdmin);await adopt(result.user);const back=sessionStorage.getItem('wayfarer-auth-return-v1');sessionStorage.removeItem('wayfarer-auth-return-v1');if(back?.startsWith('#game/')||back?.startsWith('#characters/'))location.hash=back;else if(location.hash.startsWith('#invite/'))location.hash='#overview';location.reload();}catch(error){const reset=!localStorage.getItem(ownerKey);if(reset){user=null;cache=null;}status=error.message;notify();if(reset&&host.isConnected){host.innerHTML='';void mountGoogleButton(host);}}}});window.google.accounts.id.renderButton(host,{theme:'outline',size:'large',text:'signin_with',shape:'rectangular',width:Math.min(320,host.clientWidth||320)});}catch(error){host.textContent=error.message;}}
export async function listBetaAllowlist(){return request('/api/account/beta/allowlist');}
export async function addBetaEmail(email,note=''){return request('/api/account/beta/allowlist',{method:'POST',body:{email,note}});}
export async function removeBetaEmail(email){return request('/api/account/beta/allowlist',{method:'DELETE',body:{email}});}
export async function listBetaInvites(){return request('/api/account/beta/invites');}
export async function createBetaInvite({label='',maxUses=0,days=30}={}){return request('/api/account/beta/invites',{method:'POST',body:{label,maxUses,days}});}
export async function revokeBetaInvite(id){return request('/api/account/beta/invites',{method:'DELETE',body:{id}});}
export async function requestBetaAccess({email,name='',message=''}={}){return request('/api/auth/beta-request',{method:'POST',body:{email,name,message}});}
export async function listBetaAccessRequests(){return request('/api/account/beta/requests');}
export async function reviewBetaAccessRequest(id,action,note=''){return request('/api/account/beta/requests',{method:'POST',body:{id,action,note}});}
export async function signOutAccount(){if(busy)throw Error('Wait for the current sync to finish.');await syncAccount();persist();stashDrafts(user.id);await request('/api/auth/logout',{method:'POST'});window.google?.accounts?.id.disableAutoSelect();user=null;cache=null;conflicts=[];restoreDrafts('guest');rememberRooms(read('wayfarer-guest-rooms-v1',[]),{authoritative:true});localStorage.removeItem(ownerKey);localStorage.setItem('wayfarer-player-v1',localStorage.getItem(guestPlayer)??crypto.randomUUID());apply(read(guestKey,emptyWorkspace()));location.reload();}
export async function saveAccountProfile(displayName,bio){const result=await request('/api/account/profile',{method:'PUT',body:{displayName,bio}});user=result.user;localStorage.setItem('wayfarer-username-v1',user.displayName);notify();}

async function campaignAccountAction(action, {flush = true} = {}) {
  if (!user || !cache || busy) throw Error('Wait for the account to finish syncing.');
  if (flush) await syncAccount();
  if (!user || !cache || busy || conflicts.length || (flush && cache.dirty)) {
    throw Error('Finish syncing the character library before continuing.');
  }
  busy=true;
  try { return await action(); }
  finally { busy=false; notify(); }
}

export async function beginDashboardSheetShare(characterId) {
  await accountSettled();
  const deadline=Date.now()+5000;
  while (busy && Date.now()<deadline) await new Promise(resolve=>setTimeout(resolve,50));
  return campaignAccountAction(()=>request('/api/account/shared-sheets',{method:'POST',body:{characterId}}));
}

function acceptCampaignAccount(cloud, base, characterId) {
  if (cloud.revision < cache.revision) return;
  const current=currentWorkspace();
  const original=base.characters.find(character=>character.id===characterId);
  const local=current.characters.find(character=>character.id===characterId);
  const committed=cloud.workspace.characters.find(character=>character.id===characterId);
  if (original && local && committed) {
    const settled=character=>settleLevelXp(structuredClone(character));
    const {items,currency,xp,stash,journal,...currentSheet}=settled(local);
    const {items:oldItems,currency:oldCurrency,xp:oldXp,stash:oldStash,journal:oldJournal,...previousSheet}=settled(original);
    if (JSON.stringify(currentSheet)===JSON.stringify(previousSheet)) {
      const saved=structuredClone(committed);
      const change=reconcileEconomy(recordEconomy(original),recordEconomy(local),recordEconomy(committed));
      applyRecordEconomy(saved,change.merged);
      current.characters[current.characters.indexOf(local)]=saved;
      base={...base,characters:base.characters.map(character=>character.id===characterId?committed:character)};
    }
  }
  const merged=mergeWorkspaces(base,current,cloud.workspace);
  uploaded=new Set(cloud.tokens??uploaded);
  remote=cloud;
  conflicts=merged.conflicts;
  cache={base:cloud.workspace,local:merged.workspace,revision:cloud.revision,
    dirty:JSON.stringify(merged.workspace)!==JSON.stringify(cloud.workspace)};
  if(conflicts.length){cache.conflicts=conflicts;cache.remote=cloud;}
  persist();
  apply(merged.workspace);
  if(cache.dirty&&!conflicts.length){
    clearTimeout(timer);
    timer=setTimeout(()=>void syncAccount(),650);
  }
}

export function commitQuartermasterTrade(command) {
  const key='wayfarer-shop-pending:'+user?.id+':'+command.characterId;
  const pending=read(key,null);
  return campaignAccountAction(async()=>{
    const base=structuredClone(cache.base);
    // Keep a submitted command across a lost response or reload, so retries use its original receipt.
    const signature=value=>JSON.stringify([value.kind,value.offerId,value.key,value.quantity]);
    const trade=pending??command;
    store(key,trade);
    let receipt;
    try{
      for(let attempt=0;attempt<3;attempt++){
        try{receipt=await request('/api/account/shop',{method:'POST',body:trade});break;}
        catch(error){if(error.status!==409||attempt===2)throw error;}
      }
    }catch(error){
      if(error.status===400||error.status===404||error.status===409)localStorage.removeItem(key);
      throw error;
    }
    acceptCampaignAccount(receipt.account,base,trade.characterId);
    localStorage.removeItem(key);
    return {...receipt,recovered: Boolean(pending && signature(pending)!==signature(command))};
  },{flush:!pending});
}

export function commitCampaignLevel(characterId, {before,edits,after}) {
  return campaignAccountAction(async()=>{
    const base=structuredClone(cache.base);
    const record=base.characters.find(character=>character.id===characterId);
    if(!canLevelUp(record) || characterLevel(record)!==before.level || after.level!==before.level+1) {
      throw Error('The character’s level or experience changed. Reopen the wizard.');
    }
    const xp=xpAtLevel(recordEconomy(record).xp,after.level);
    const saved={...record,xp,sheetEdits:{...edits,xp},sheetUpdatedAt:Math.max(Date.now(),(record.sheetUpdatedAt??0)+1),
      progressionRevision:cache.revision+1};
    const workspace={...base,characters:base.characters.map(character=>character.id===characterId?saved:character)};
    let result;
    try{result=await request('/api/account/workspace',{method:'PUT',body:{revision:cache.revision,workspace}});}
    catch(error){
      const cloud=error.status===409?error.data:await request('/api/account/workspace');
      const latest=cloud.workspace?.characters.find(character=>character.id===characterId);
      acceptCampaignAccount(cloud,base,characterId);
      if(latest?.progressionRevision!==saved.progressionRevision || JSON.stringify(latest.sheetEdits)!==JSON.stringify(saved.sheetEdits)) {
        throw Error('The account changed during level-up. Reopen the wizard to review the latest character.');
      }
      return latest;
    }
    acceptCampaignAccount({workspace,revision:result.revision,tokens:[...uploaded]},base,characterId);
    return saved;
  });
}

document.addEventListener('click',event=>{const link=event.target.closest?.('[data-account-return]');if(link)sessionStorage.setItem('wayfarer-auth-return-v1',link.dataset.accountReturn);});

export async function saveAccountPhoto(file) {
 const accountId=user?.id;
 if(!accountId)throw Error('Sign in to save a profile photo.');
 const image=file?await prepareTokenImage(file,256):null;
 if(user?.id!==accountId)throw Error('Your account changed. Choose the photo again.');
 const result=await request('/api/account/photo',image?{
  method:'PUT',body:image.blob,headers:{'Content-Type':image.blob.type,'X-Photo-Id':image.id}
 }:{method:'DELETE'});
 if(user?.id===accountId){user=result.user;notify();}
}
