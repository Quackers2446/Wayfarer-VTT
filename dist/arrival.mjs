// The wait between asking for a table and seeing it: one tavern door, ajar while things load, that
// swings open onto the room. It lives outside the app's markup, so screen redraws never restart it.

const DOOR=(()=>{
  const rect=(x,y,w,h,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
  const art=(box,body,name)=>`<svg class="${name}" viewBox="${box}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
  // How far each row of the doorway is stepped in from its sides: a rounded top, dot by dot.
  const inset=row=>[7,5,3,2,1,1][row]??0;
  let planks='',stones='';
  for(let row=0;row<34;row++){
    const left=inset(row),right=22-inset(row);
    for(let x=left;x<right;x++){
      const seam=x%6===5,fill=seam?'#3b2415':x%6===0?'#9a6338':Math.floor(x/6)%2?'#7a4a2a':'#85522f';
      planks+=rect(x,row,1,1,fill);
    }
  }
  for(const y of [9,26]){
    planks+=rect(0,y,17,2,'#2f2b28')+rect(0,y,17,1,'#4a4540');
    for(const x of [1,6,11,15])planks+=rect(x,y,1,1,'#b9ad97');
  }
  planks+=rect(16,17,4,4,'#e0b040')+rect(17,18,2,2,'#7a4a2a')+rect(17,16,2,1,'#8a6a20');
  // Stones up both sides and round the top.
  for(let row=0;row<34;row++){
    const left=inset(row)+2,width=22-inset(row)*2;
    for(const [x,w] of [[left-3,3],[left+width,3]])stones+=rect(x,row+4,w,1,row%5===4?'#4d4248':row%10<5?'#8d7a72':'#7e6c68');
  }
  stones+=rect(9,1,8,3,'#8d7a72')+rect(9,1,8,1,'#b5a095')+rect(12,1,2,3,'#b5a095')+rect(6,3,3,3,'#7e6c68')+rect(17,3,3,3,'#7e6c68')+rect(-1,38,28,2,'#5d5056')+rect(-1,38,28,1,'#8d7a72');
  const lantern=art('0 0 7 12',rect(3,0,1,2,'#4a4540')+rect(1,2,5,1,'#2f2b28')+rect(1,3,1,6,'#2f2b28')+rect(5,3,1,6,'#2f2b28')+
    rect(2,3,3,6,'#ffcf6a')+rect(3,5,1,3,'#fff3c4')+rect(1,9,5,1,'#2f2b28')+rect(3,10,1,1,'#4a4540'),'arrival-lantern');
  // Firelight beyond, in rings about the hearth.
  let light='';
  for(let row=0;row<34;row++)for(let x=inset(row);x<22-inset(row);x++){
    const ring=Math.floor(Math.hypot(x-10.5,(row-23)*.75)/3.4);
    light+=rect(x,row,1,1,['#fff3c4','#ffd477','#f5ab45','#d27c2c','#9b5022','#6b351c','#4a2616'][Math.min(6,ring)]);
  }
  return `<div class="arrival-door" aria-hidden="true">
    <div class="arrival-glow"></div>
    ${art('-1 0 28 40',stones,'arrival-arch')}
    <div class="arrival-way">${art('0 0 22 34',light,'arrival-inside')}${art('0 0 22 34',planks,'arrival-leaf')}</div>
    ${lantern}
  </div>`;
})();

/** The door and its two lines of words, for any wait. */
export const doorMarkup=(title,detail)=>`${DOOR}<p class="map-loading-copy"><strong></strong><span></span></p>`
  .replace('<strong></strong>',()=>'<strong>'+words(title)+'</strong>').replace('<span></span>',()=>'<span>'+words(detail)+'</span>');
const words=text=>String(text).replace(/[&<>"]/g,mark=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[mark]);

const SEEN=450,SWING=800,GIVE_UP=30000;
let veil=null,since=0,opening=0,removal=0,failsafe=0;

/** Shut the door over the screen, or just change what it says if it is already there. */
export function showArrival(title,detail){
  if(typeof document==='undefined')return;
  if(!veil){
    veil=document.createElement('div');veil.className='map-loading arrival-veil';
    veil.setAttribute('role','status');veil.setAttribute('aria-live','polite');
    veil.innerHTML=doorMarkup(title,detail);
    document.body.append(veil);since=Date.now();
  }
  clearTimeout(opening);clearTimeout(removal);opening=removal=0;
  veil.classList.remove('open');
  veil.querySelector('.map-loading-copy strong').textContent=title;
  veil.querySelector('.map-loading-copy span').textContent=detail;
  // Whatever goes wrong, the door must not stay shut on a working screen.
  clearTimeout(failsafe);failsafe=setTimeout(dropArrival,GIVE_UP);
}
export const arriving=()=>Boolean(veil)&&!opening&&!removal;

/** The room is drawn: swing the door and let it through. */
export function openArrival(){
  if(!arriving())return;
  // Long enough to be seen shut, so a quick load is an entrance rather than a flicker.
  opening=setTimeout(()=>{
    opening=0;veil.classList.add('open');
    removal=setTimeout(dropArrival,SWING);
  },Math.max(0,SEEN-(Date.now()-since)));
}

/** Take it away at once: something needs the screen (an error, a form, another page). */
export function dropArrival(){
  clearTimeout(opening);clearTimeout(removal);clearTimeout(failsafe);opening=removal=failsafe=0;
  veil?.remove();veil=null;
}

// Leaving for anywhere that is not a table abandons the wait.
globalThis.addEventListener?.('hashchange',()=>{if(!location.hash.startsWith('#game'))dropArrival();});
