// Sign-in and the friends list, then after a run: what your friends answered and every answer that would have counted.
// The game is open to everyone, so all of this works without the rest of Wayfarer.
// The game page passes in its own matcher, so a search finds exactly what would have scored.
window.OiadSocial=(()=>{
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),cap=s=>s.charAt(0).toUpperCase()+s.slice(1),FIRST=60;
const squares=hits=>`<span class="sq" role="img" aria-label="${hits.filter(h=>h.t>=0).length} of ${hits.length} answered">${hits.map(h=>`<i class="t${h.t}"></i>`).join('')}</span>`;
const face=p=>p.photo&&/^[a-f0-9]{64}$/.test(p.photo)?`<img class="face" alt="" src="/api/account/avatars/${encodeURIComponent(p.id)}/${p.photo}">`:`<span class="face" aria-hidden="true">${esc([...p.name][0]?.toUpperCase()??'?')}</span>`;

async function call(path,options={}){
 const response=await fetch(path,{credentials:'same-origin',...options});
 const data=await response.json();
 if(!response.ok)throw Object.assign(Error(data.message||'Wayfarer could not answer.'),{status:response.status});
 return data;
}
const json=(method,body,headers)=>({method,headers:{'Content-Type':'application/json',...headers},...(body&&{body:JSON.stringify(body)})});
const unreachable=error=>error.status?error.message:'Friends are available when you play through Wayfarer while online.';
function retry(host,error,again){host.innerHTML=`<p class="s">${esc(unreachable(error))}</p><button class="q" data-retry>Try again</button>`;host.querySelector('[data-retry]').onclick=again}

let gsi;
const loadGoogle=()=>gsi??=new Promise((resolve,reject)=>{if(window.google?.accounts?.id)return resolve();const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=resolve;s.onerror=()=>{gsi=null;reject(Error('Google sign-in could not load. Check your connection or content blocker.'))};document.head.append(s)});
async function signIn(host,clientId,done){
 // The desktop app cannot show Google's button; its own sign-in lives on the profile page.
 if(window.wayfarerDesktop){host.innerHTML='<a class="go" href="../index.html#profile">Sign in through Wayfarer</a>';return}
 if(!clientId){host.innerHTML='<p class="s">Sign-in is not set up on this server.</p>';return}
 host.innerHTML='<p class="s">Sign in to add friends and compare answers.</p><div class="google"></div><p class="no" role="alert"></p>';
 const slot=host.querySelector('.google'),problem=host.querySelector('.no');
 try{
  await loadGoogle();
  const {nonce}=await call('/api/auth/nonce',{method:'POST'});
  if(!host.isConnected)return;
  window.google.accounts.id.initialize({client_id:clientId,nonce,auto_select:false,callback:async({credential})=>{
   try{await call('/api/auth/google',json('POST',{credential,game:true}));done()}
   catch(error){await signIn(host,clientId,done);host.querySelector('.no')?.append(unreachable(error))}
  }});
  window.google.accounts.id.renderButton(slot,{theme:'filled_black',size:'large',text:'signin_with'});
 }catch(error){problem.textContent=unreachable(error)}
}

// The whole friends list: your code, adding theirs, requests and removing.
async function friendsPanel(host,{changed,state}={}){
 host.classList.add('list');host.innerHTML='<p class="s">Loading your friends…</p>';
 const again=()=>friendsPanel(host,{changed,state}),reload=()=>{void again();changed?.()};
 try{
  const {player,googleClientId}=await call('/api/auth/player');
  if(!host.isConnected)return;
  if(!player){state?.({signedIn:false,count:0});return signIn(host,googleClientId,reload)}
  const headers={'X-Wayfarer-Account':player.id};
  let book=await call('/api/account/friends',{headers}),busy=false,typed='';
  const act=async(path,method,body)=>{
   if(busy)return;busy=true;
   try{book=await call(path,json(method,body,headers));if(body)typed='';draw(book.notice);changed?.()}
   catch(error){draw(unreachable(error),true)}
   finally{busy=false}
  };
  const row=(p,buttons)=>`<li>${face(p)}<span class="name">${esc(p.name)}</span>${buttons}</li>`;
  const drop=(p,label)=>`<button class="q" data-remove="${esc(p.id)}" data-name="${esc(p.name)}" aria-label="${esc(label+' '+p.name)}">${label}</button>`;
  const draw=(message='',failed=false)=>{
   if(!host.isConnected)return;
   const code=book.code.slice(0,4)+'-'+book.code.slice(4);
   host.innerHTML=`<p class="code"><span class="s">Your friend code</span><code>${esc(code)}</code><button class="q" data-copy>Copy</button></p>
    <form><input aria-label="Their friend code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="Their code" required value="${esc(typed)}"><button type="submit">Add</button></form>
    <p class="${failed?'no':'s'}" role="status">${esc(message||'')}</p>
    ${book.incoming.length?`<h3>Asking to be your friend</h3><ul>${book.incoming.map(p=>row(p,`<button data-accept="${esc(p.id)}" aria-label="Accept ${esc(p.name)}">Accept</button>${drop(p,'Decline')}`)).join('')}</ul>`:''}
    ${book.friends.length?`<h3>Friends</h3><ul>${book.friends.map(p=>row(p,drop(p,'Remove'))).join('')}</ul>`:'<p class="s">No friends yet. Send someone your code.</p>'}
    ${book.outgoing.length?`<h3>Waiting for an answer</h3><ul>${book.outgoing.map(p=>row(p,drop(p,'Cancel'))).join('')}</ul>`:''}
    <p class="s small">Signed in as ${esc(player.name)}. <button class="q" data-out>Sign out</button></p>`;
   const input=host.querySelector('input'),copy=host.querySelector('[data-copy]');
   input.oninput=()=>{typed=input.value};
   host.querySelector('form').onsubmit=e=>{e.preventDefault();typed=input.value;void act('/api/account/friends','POST',{code:typed})};
   copy.onclick=async()=>{try{await navigator.clipboard.writeText(code);copy.textContent='Copied'}catch{getSelection().selectAllChildren(host.querySelector('code'));copy.textContent='Selected'}};
   for(const b of host.querySelectorAll('[data-accept]'))b.onclick=()=>void act('/api/account/friends/'+b.dataset.accept,'PUT');
   for(const b of host.querySelectorAll('[data-remove]'))b.onclick=()=>{if(b.textContent==='Remove'&&!confirm('Remove '+b.dataset.name+' from your friends?'))return;void act('/api/account/friends/'+b.dataset.remove,'DELETE')};
   host.querySelector('[data-out]').onclick=async()=>{try{await call('/api/auth/logout',{method:'POST'});reload()}catch(error){draw(unreachable(error),true)}};
  };
  draw();state?.({signedIn:true,count:book.friends.length,asking:book.incoming.length});
 }catch(error){if(host.isConnected)retry(host,error,again)}
}

// Where your score falls among everyone who has finished today: one bar per two monsters.
function drawCrowd(host,data,max){
 const {players,spread,mine}=data,others=players-1;
 if(others<1){host.innerHTML='<p class="beat">You’re the first to finish today’s dungeon.</p><p class="s">Come back later to see how you compare.</p>';return null}
 let below=0,total=0;for(const [score,n] of Object.entries(spread)){total+=score*n;if(+score<mine)below+=n}
 const beat=Math.round(Math.min(below,others)/others*100),average=total/players;
 const bins=[];for(let from=0;from<=max;from+=2){const to=Math.min(from+1,max);bins.push({from,to,n:(spread[from]??0)+(to>from?spread[to]??0:0)})}
 const top=Math.max(...bins.map(b=>b.n)),summary=`${players} players · average ${Math.round(average*10)/10}`;
 const say=b=>`${b.from}–${b.to} slain: ${b.n} ${b.n===1?'player':'players'} (${Math.round(b.n/players*100)}%)`;
 host.innerHTML=`<p class="beat">You beat <strong>${beat}%</strong> of players today</p>
  <div class="spread">${bins.map((b,i)=>{const you=mine>=b.from&&mine<=b.to;return `<button type="button" data-bin="${i}" class="${you?'you':''}" title="${say(b)}" aria-label="${say(b)}${you?', your score':''}"><span style="height:${b.n?Math.max(4,b.n/top*100):0}%">${you?'<em>You</em>':''}</span></button>`}).join('')}</div>
  <div class="axis" aria-hidden="true"><span>0</span><i style="left:${(average+.5)/(bins.length*2)*100}%">▲ avg</i><span>${max} slain</span></div>
  <p class="s readout" aria-live="polite">${summary}</p>`;
 const readout=host.querySelector('.readout');
 for(const bar of host.querySelectorAll('[data-bin]')){const show=()=>{readout.textContent=say(bins[+bar.dataset.bin])};bar.onmouseenter=bar.onfocus=bar.onclick=show;bar.onmouseleave=bar.onblur=()=>{readout.textContent=summary}}
 return beat;
}
const visitor=()=>{try{let id=localStorage.getItem('oiad-id');if(!id)localStorage.setItem('oiad-id',id=crypto.randomUUID());return id}catch{return crypto.randomUUID()}};

function mount(host,ctx){
 const {day,practice,hits,prompts,answers,judge,words,key,TIER,slain,slainOf,max,rows}=ctx;
 const books=[],open=new Set(),shownAll=new Set();
 // One entry per answer: its best tier, and every spelling that leads to it.
 const book=i=>books[i]??=(()=>{const by=new Map();for(const v of answers(prompts[i]).values()){const id=key(v.name);let e=by.get(id);if(!e)by.set(id,e={id,name:cap(v.name),t:v.t,keys:[]});e.t=Math.max(e.t,v.t);e.keys.push(v.k)}return [...by.values()].sort((a,b)=>a.name.localeCompare(b.name))})();
 let friends=[],crowd=null,query='';

 // How many players gave an answer: a percentage once there are enough of them for one to mean something.
 const share=(i,id)=>{if(!crowd||crowd.players<2)return '';let n=0;for(const [name,count] of Object.entries(crowd.said[i]??{}))if(key(name)===id)n+=count;
  return !n?'':crowd.players<10?`${n} of ${crowd.players}`:`${Math.max(1,Math.round(n/crowd.players*100))}%`};
 const picked=(i,id)=>{const who=[];if(hits[i]?.name&&key(hits[i].name)===id)who.push('You');for(const f of friends){const h=f.result?.hits[i];if(h?.name&&key(h.name)===id)who.push(f.name)}return who};
 const chip=(i,e,label)=>{const who=picked(i,e.id),note=[label&&TIER[e.t],share(i,e.id),who.join(', ')].filter(Boolean);return `<li class="t${e.t}${who.length?' mine':''}">${esc(e.name)}${note.length?`<small>${esc(note.join(' · '))}</small>`:''}</li>`};

 // Under each of your answers: everything that would have counted, opened on request.
 function drawRow(i){
  const row=rows[i],panel=row.querySelector('.all'),button=row.querySelector('.see'),line=row.querySelector('.said');
  const mine=hits[i]?.name?share(i,key(hits[i].name)):'';
  line.textContent=mine?(mine.endsWith('%')?mine+' of players':mine+' players')+' said this':'';line.hidden=!mine;
  panel.hidden=!open.has(i);button.setAttribute('aria-expanded',open.has(i));button.textContent=open.has(i)?'Hide answers':'See all answers';
  if(panel.hidden){panel.innerHTML='';return}
  const all=book(i);
  panel.innerHTML=[4,3,2,1,0].map(t=>{const tier=all.filter(e=>e.t===t),id=i+':'+t,first=shownAll.has(id)?tier:[...tier.filter(e=>picked(i,e.id).length),...tier.filter(e=>!picked(i,e.id).length)].slice(0,FIRST);
   return tier.length?`<h3 class="t${t}">${TIER[t]} <span>${tier.length}</span></h3><ul class="chips">${first.map(e=>chip(i,e)).join('')}</ul>${first.length<tier.length?`<button type="button" class="q" data-more="${id}">Show all ${tier.length}</button>`:''}`:''}).join('');
 }
 rows.forEach((row,i)=>{
  row.insertAdjacentHTML('beforeend','<span class="s said" hidden></span><button type="button" class="q see" aria-expanded="false">See all answers</button><div class="all" hidden></div>');
  row.querySelector('.see').onclick=()=>{open.has(i)?open.delete(i):open.add(i);drawRow(i)};
  row.querySelector('.all').onclick=e=>{const more=e.target.closest('[data-more]');if(more){shownAll.add(more.dataset.more);drawRow(i)}};
 });

 host.innerHTML=`<div class="friends"><h2>Friends</h2><div class="board" aria-live="polite"></div><details class="manage"><summary>Your friends list</summary><div class="panel"></div></details></div>
 <div class="answers"><h2>Search answers</h2>
  <input type="search" class="find" aria-label="Search every answer" placeholder="Would it have counted?" autocomplete="off" spellcheck="false">
  <div class="book" aria-live="polite"></div></div>`;
 const $=s=>host.querySelector(s),board=$('.board'),list=$('.book'),find=$('.find'),manage=$('.manage');
 const clearFriendLines=()=>{for(const row of rows)row.querySelector('.fr')?.remove()};

 function drawSearch(){
  const typed=query.trim();if(!typed){list.innerHTML='';return}
  const word=words(typed),part=key(typed);
  const found=prompts.map((p,i)=>{
   const near=judge(p,typed),exact=near?key(near.name):null;
   const matches=book(i).filter(e=>e.id===exact||part&&e.keys.some(k=>k.includes(part))||word&&words(e.name).includes(word))
    .sort((a,b)=>(b.id===exact)-(a.id===exact)||b.t-a.t||a.name.localeCompare(b.name));
   return {p,i,matches};
  }).filter(f=>f.matches.length);
  list.innerHTML=found.length?found.map(({p,i,matches})=>`<h3>${esc(p.q)} <span>${matches.length}</span></h3><ul class="chips">${matches.slice(0,FIRST).map(e=>chip(i,e,true)).join('')}</ul>${matches.length>FIRST?`<p class="s">Keep typing to narrow ${matches.length-FIRST} more.</p>`:''}`).join(''):`<p class="s">No accepted answer matches “${esc(typed)}”.</p>`;
 }
 find.oninput=()=>{query=find.value;drawSearch()};
 const redraw=()=>{rows.forEach((_,i)=>drawRow(i));drawSearch()};

 const note=text=>{board.innerHTML=`<p class="s">${esc(text)}</p>`};
 function drawBoard(mine){
  clearFriendLines();
  if(!friends.length)return note('No friends on your list yet.');
  const table=[{name:'You',you:true,result:{hits,slain}},...friends].sort((a,b)=>(b.result?.slain??-1)-(a.result?.slain??-1));
  board.innerHTML=`<ol>${table.map(f=>`<li>${f.you?'<span class="face" aria-hidden="true">★</span>':face(f)}<span class="name">${esc(f.name)}</span>${f.result?`${squares(f.result.hits)}<strong>${f.result.slain}</strong>`:'<span class="s wait">not played yet</span>'}</li>`).join('')}</ol>`;
  if(mine&&mine.hits.some((h,i)=>h.name!==hits[i]?.name))board.insertAdjacentHTML('beforeend','<p class="s">You already played today on another device. Friends see that first run.</p>');
  // What each friend said to the same question, above the list of all answers.
  const said=friends.filter(f=>f.result);
  if(said.length)rows.forEach((row,i)=>row.querySelector('.see').insertAdjacentHTML('beforebegin',`<div class="fr">${said.map(f=>{const h=f.result.hits[i];return `<span><em>${esc(f.name)}</em> ${esc(h.name||'Out of time')} <span class="t${h.t}">${h.t<0?'Natural 1':TIER[h.t]}</span></span>`}).join('')}</div>`));
 }
 let asked=0;
 const run=()=>({day,slain,hits:hits.map(({t,name})=>({t,name}))});
 async function loadBoard(){
  if(practice){$('.friends').hidden=true;return}
  const turn=++asked,stale=()=>turn!==asked||!host.isConnected;
  try{
   const {player}=await call('/api/auth/player');
   if(stale())return;
   if(!player){friends=[];clearFriendLines();redraw();board.innerHTML='';return}
   const data=await call('/api/account/daily',json('POST',run(),{'X-Wayfarer-Account':player.id}));
   if(stale())return;
   // A friend's stored total is recounted here, so everyone is scored by the same stairs.
   friends=data.friends.map(f=>f.result?{...f,result:{...f.result,slain:slainOf(f.result.hits)}}:f);
   drawBoard(data.mine);redraw();
  }catch(error){if(!stale())retry(board,error,loadBoard)}
 }
 async function loadCrowd(){
  if(practice)return;
  const spot=ctx.crowd;spot.innerHTML='<p class="s">Counting today’s runs…</p>';
  try{
   const data=await call('/api/account/scores',json('POST',{...run(),visitor:visitor()}));
   if(!spot.isConnected)return;
   crowd=data;ctx.ranked?.(drawCrowd(spot,data,max));
   if(data.mine!==slain)spot.insertAdjacentHTML('beforeend',`<p class="s">Your first run today (${data.mine}) is the one counted.</p>`);
   redraw();
  }catch{if(spot.isConnected)spot.innerHTML='<p class="s">Scores from other players show up when you play through Wayfarer while online.</p>'}
 }
 void friendsPanel($('.manage .panel'),{changed:loadBoard,state:({signedIn,count,asking})=>{manage.open=!signedIn||!count||!!asking}});
 void loadCrowd();void loadBoard();
}
return {mount,friendsPanel};
})();
