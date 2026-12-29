import {accountState,accountRequest} from './account-client.mjs';
import {profilePortrait} from './profile-photo.mjs';
import {escape} from './format.mjs';

const RARITY=['Common','Uncommon','Rare','Legendary','One in a Dungeon'];
const person=p=>({id:p.id,photo:p.photo,displayName:p.name});
// Day 1 of One in a Dungeon is 28 December 2026 by the player's own calendar, as in the game.
const gameDay=(now=new Date())=>Math.max(1,Math.round((Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())-Date.UTC(2026,11,28))/864e5)+1);
const ago=time=>{
 const minutes=Math.max(1,Math.round((Date.now()-time)/60000)),say=new Intl.RelativeTimeFormat('en',{numeric:'auto'});
 return minutes<60?say.format(-minutes,'minute'):minutes<1440?say.format(-Math.round(minutes/60),'hour'):say.format(-Math.round(minutes/1440),'day');
};
// A class as written on a sheet may carry its own levels, so the level is only added when it does not.
const hero=c=>[c.name,c.class,c.level&&!/\d/.test(c.class??'')?'level '+c.level:''].filter(Boolean).join(' · ');
/** Where a friend is at the tables. */
function whereabouts(p){
 const room=p.room;
 if(room?.private)return '<small class="friend-here">In a private room</small>';
 if(!room)return p.lastSeen===undefined?'':`<small>${p.lastSeen?'Last at a table '+ago(p.lastSeen):'Has not sat at a table yet'}</small>`;
 const playing=room.dm?'Running the game as DM':room.characters.length?'Playing '+room.characters.map(hero).join(', '):'No character claimed yet';
 const facts=[room.map!==room.name?room.map:'',room.here===1?'on their own':room.here>1?room.here+' at the table':'',room.round?'in a fight, round '+room.round:'exploring'].filter(Boolean).join(' · ');
 return `<small class="friend-here">In <strong>${escape(room.name)}</strong></small><small>${escape(facts)}</small><small>${escape(playing)}</small>`;
}
// What a run paid in One in a Dungeon: the same rates as the game.
const haul=hits=>hits.reduce((sum,h)=>sum+(h.t<0?0:[10,30,60,90,120][h.t]),0);
const spread=hits=>hits.map(h=>`<i class="friend-hit friend-hit-${h.t<0?'miss':h.t}" title="${escape(h.t<0?'Out of time':h.name+' · '+RARITY[h.t])}"></i>`).join('');

export function mountFriends(host){
 const {user,ready}=accountState(),signature=user?user.id:ready?'guest':'loading';
 // Account notices arrive often; only a change of person rebuilds the page.
 if(host.dataset.account===signature)return;
 host.dataset.account=signature;
 if(!user){
  host.innerHTML=`<section class="friends-page"><h1>Friends</h1><div class="panel account-panel"><p>${ready?'Sign in with Google to add friends and compare your One in a Dungeon answers.':'Checking your account…'}</p>${ready?'<a class="button primary" href="#profile">Sign in</a>':''}</div></section>`;
  return;
 }
 host.innerHTML='<section class="friends-page"><h1>Friends</h1><div class="panel account-panel"><p>Loading your friends…</p></div></section>';
 let book,today,message='',failed=false,busy=false,typed='';
 const current=()=>host.isConnected&&host.dataset.account===signature;

 async function load(){
  try{
   [book,today]=await Promise.all([accountRequest('/api/account/friends'),accountRequest('/api/account/daily/'+gameDay())]);
   if(current())draw();
  }catch(error){
   if(!current())return;
   host.innerHTML=`<section class="friends-page"><h1>Friends</h1><div class="panel account-panel"><p role="alert">${escape(error.message)}</p><button class="button outline" type="button" data-retry>Try again</button></div></section>`;
   host.querySelector('[data-retry]').onclick=()=>{void load();};
  }
 }
 async function act(path,options){
  if(busy)return;busy=true;message='';failed=false;
  try{
   book=await accountRequest(path,options);message=book.notice??'';
   if(options.method==='POST')typed='';
   today=await accountRequest('/api/account/daily/'+gameDay());
  }catch(error){message=error.message;failed=true;}
  finally{busy=false;if(current())draw();}
 }
 const row=(p,extra,buttons)=>`<li>${profilePortrait(person(p),'account-avatar friend-avatar')}<span class="friend-name"><strong>${escape(p.name)}</strong>${extra}</span><span class="friend-actions">${buttons}</span></li>`;
 const remove=(p,label)=>`<button class="button outline" type="button" data-remove="${escape(p.id)}" data-name="${escape(p.name)}" aria-label="${escape(label+' '+p.name)}">${label}</button>`;
 function todayLine(p){
  if(!today.mine)return '<small>Play today’s game to see theirs.</small>';
  const result=today.friends.find(f=>f.id===p.id)?.result;
  return result?`<small class="friend-run">${spread(result.hits)}<span>${haul(result.hits)} gold today</span></small>`:'<small>Has not played today.</small>';
 }
 function draw(){
  const code=book.code.slice(0,4)+'-'+book.code.slice(4),focused=host.querySelector('[name="code"]')===document.activeElement;
  host.innerHTML=`<section class="friends-page"><h1>Friends</h1>
  <div class="panel account-panel">
   <h2>Add a friend</h2>
   <p>Swap friend codes. Friends see when you are at a table and can join you, unless the host has made that room private. Your email address is never shown to them.</p>
   <p class="friend-code"><span>Your code</span><code>${escape(code)}</code><button class="button outline" type="button" data-copy="${escape(code)}">Copy</button></p>
   <form class="friend-add"><label>Their code<input name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="XXXX-XXXX" required value="${escape(typed)}"></label><button class="button primary" type="submit">Send request</button></form>
   <p class="friend-message${failed?' is-error':''}" role="status">${escape(message)}</p>
  </div>
  ${book.incoming.length?`<div class="panel account-panel"><h2>Asking to be your friend</h2><ul class="friend-list">${book.incoming.map(p=>row(p,'',`<button class="button primary" type="button" data-accept="${escape(p.id)}" aria-label="Accept ${escape(p.name)}">Accept</button>${remove(p,'Decline')}`)).join('')}</ul></div>`:''}
  <div class="panel account-panel">
   <h2>Your friends${book.friends.length?' ('+book.friends.length+')':''}</h2>
   ${book.friends.length?`<ul class="friend-list">${[...book.friends].sort((a,b)=>Boolean(b.room)-Boolean(a.room)).map(p=>row(p,whereabouts(p)+todayLine(p),(p.room?.id?`<a class="button primary" href="#game/${escape(p.room.id)}" aria-label="Join ${escape(p.name)} in ${escape(p.room.name)}">Join</a>`:'')+remove(p,'Remove'))).join('')}</ul>`:'<p>No friends yet. Send someone your code.</p>'}
   <a class="button outline" href="one-in-a-dungeon/index.html">Play One in a Dungeon</a>
  </div>
  ${book.outgoing.length?`<div class="panel account-panel"><h2>Waiting for an answer</h2><ul class="friend-list">${book.outgoing.map(p=>row(p,'',remove(p,'Cancel'))).join('')}</ul></div>`:''}
  </section>`;
  const input=host.querySelector('[name="code"]');
  input.oninput=()=>{typed=input.value;};
  if(focused)input.focus({preventScroll:true});
  host.querySelector('.friend-add').onsubmit=event=>{event.preventDefault();typed=input.value;void act('/api/account/friends',{method:'POST',body:{code:typed}});};
  const copy=host.querySelector('[data-copy]');
  copy.onclick=async()=>{try{await navigator.clipboard.writeText(copy.dataset.copy);copy.textContent='Copied';}catch{getSelection().selectAllChildren(host.querySelector('.friend-code code'));copy.textContent='Selected';}};
  for(const button of host.querySelectorAll('[data-accept]'))button.onclick=()=>void act('/api/account/friends/'+button.dataset.accept,{method:'PUT'});
  for(const button of host.querySelectorAll('[data-remove]'))button.onclick=()=>{
   if(button.textContent==='Remove'&&!confirm('Remove '+button.dataset.name+' from your friends?'))return;
   void act('/api/account/friends/'+button.dataset.remove,{method:'DELETE'});
  };
 }
 void load();
 // People come and go, so the page looks again while it is being looked at.
 const watch=setInterval(async()=>{
  if(!current()){clearInterval(watch);return;}
  if(!book||busy||document.hidden||!host.offsetParent)return;
  try{
   const fresh=await accountRequest('/api/account/friends');
   delete fresh.notice;
   if(current()&&!busy&&JSON.stringify(fresh)!==JSON.stringify({...book,notice:undefined})){book=fresh;draw();}
  }catch{/* the next look will try again */}
 },20000);
}
