import {diceTable,diceCamera} from './dice-layout.mjs';
import {escape} from './format.mjs';
import {diceModel,restingOrientation,rotateVector,faceFrame,dot} from './dice-geometry.mjs';
import {diceMaterial,readDiceStyle,resolveDiceStyle} from './dice-styles.mjs';
import {prepareDicePhysics,warmDicePhysics} from './dice-physics-client.mjs';
import {diceStageFor} from './dice-stage.mjs';

// The sound engine loads with the first dice table, so opening the desk doesn't wait for it.
let audio;
const loadAudio=()=>audio??=import('./audio-engine.mjs');
const playDiceClatter=hit=>void loadAudio().then(engine=>engine.playDiceClatter(hit)).catch(()=>{});

let rendererModule;
const loadRenderer=()=>rendererModule ??= import('./dice-scene.mjs');
let preloadScheduled=false;
export function warmDiceRenderer() {
  if(preloadScheduled) return;
  preloadScheduled=true;
  const preload=()=>{ warmDicePhysics(); void loadRenderer().catch(()=>{}); };
  if(typeof requestIdleCallback==='function') requestIdleCallback(preload);
  else setTimeout(preload,250);
}
const view=[0,1,0];
const project=p=>[p[0],p[2]];

export function diceNotation(roll) {
  if(roll.diceKinds) return roll.diceKinds.map(die=>(die.sign<0 ? '− ' : '')+die.count+'d'+die.faces).join(' + ').replace(/\+ − /g,'− ');
  const counts=new Map();
  for(const die of roll.dice ?? []) {
    const key=(die.sign<0 ? '-' : '')+'d'+die.faces;
    counts.set(key,(counts.get(key) ?? 0)+1);
  }
  return [...counts].map(([key,count])=>(key.startsWith('-') ? '− ' : '')+count+key.replace('-','')).join(' + ').replace(/\+ − /g,'− ');
}

export function visualDice(rolls,limit=16) {
  const all=rolls.flatMap((roll,group)=>roll.dice.map(die=>({...die,group}))),chosen=new Set(),types=new Set();
  // Keep every die type represented when a large pool needs a visual limit.
  for(let i=0;i<all.length && chosen.size<limit;i++) {
    const key=all[i].group+':'+all[i].faces;
    if(!types.has(key)) {types.add(key);chosen.add(i);}
  }
  for(let i=0;i<all.length && chosen.size<limit;i++) chosen.add(i);
  return [...chosen].sort((a,b)=>a-b).map(i=>all[i]);
}

// A readable, correctly numbered static die also works without WebGL.
function fallbackDie(ctx,die,x,y,radius) {
  const model=diceModel(die.faces);if(!model) return;
  const colors=diceMaterial(die.style,die.group);
  const q=restingOrientation(model,die.value);
  const vertices=model.vertices.map(v=>rotateVector(q,v));
  const faces=model.faces.map((face,i)=>({...face,i,normal:rotateVector(q,face.normal)}))
    .filter(face=>dot(face.normal,view)>0).sort((a,b)=>dot(a.normal,view)-dot(b.normal,view));
  ctx.save();ctx.translate(x,y);ctx.globalAlpha=die.discarded ? .55 : 1;
  for(const face of faces) {
    const points=face.indices.map(i=>project(vertices[i]).map(n=>n*radius));
    ctx.beginPath();points.forEach(([x,y],i)=>i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));ctx.closePath();
    const light=dot(face.normal,[-.4,.8,.4]);
    const gradient=ctx.createLinearGradient(-radius,-radius,radius,radius);
    gradient.addColorStop(0,light>.35 ? colors.highlight : colors.shade);
    gradient.addColorStop(1,colors.shade);
    ctx.fillStyle=gradient;ctx.fill();
    ctx.lineWidth=.8;ctx.strokeStyle=colors.edge;ctx.stroke();
    if(dot(face.normal,view)<.18) continue;
    const faceBasis=faceFrame(model,face.i),u=project(rotateVector(q,faceBasis.u)),v=project(rotateVector(q,faceBasis.v)),center=project(rotateVector(q,face.center));
    ctx.save();ctx.transform(u[0],u[1],-v[0],-v[1],center[0]*radius,center[1]*radius);
    ctx.fillStyle=colors.ink;ctx.textAlign='center';ctx.textBaseline='middle';
    if(model.sides===4) {
      ctx.font=`600 ${radius*.22}px Georgia,serif`;
      for(const i of face.indices) {
        const delta=model.vertices[i].map((x,k)=>x-face.center[k]),u=dot(delta,faceBasis.u),v=dot(delta,faceBasis.v);
        ctx.save();ctx.translate(u*radius*.56,-v*radius*.56);ctx.rotate(Math.atan2(u,v));ctx.fillText(String(i+1),0,0);ctx.restore();
      }
    } else {
      ctx.font=`600 ${radius*.38}px Georgia,serif`;ctx.fillText(String(face.value),0,0);
      if(face.value===6 || face.value===9) ctx.fillRect(-radius*.07,radius*.23,radius*.14,Math.max(1,radius*.02));
    }
    ctx.restore();
  }
  ctx.restore();
}

export function createDiceTheatre(host = document.body, {actorForStyle} = {}) {
  void loadAudio().catch(()=>{});
  const panel=document.createElement('section');panel.className='dice-theatre';panel.setAttribute('aria-label','Dice roll');
  panel.innerHTML='<div class="dice-heading"><div><small></small><strong></strong></div><div class="dice-heading-actions"><button type="button" class="dice-skip" aria-label="Skip animation" title="Skip animation">Skip</button><button type="button" class="dice-reaction" aria-label="Use a reaction" title="Pause after this roll to use a reaction" disabled>Reaction</button></div></div><div class="dice-reaction-panel" hidden></div><canvas aria-hidden="true"></canvas><div class="dice-badges" aria-hidden="true"></div><div class="dice-tallies" aria-live="polite"></div>';
  const badges=panel.querySelector('.dice-badges');
  // Set while the dice are lying on a board's floor instead of the open table.
  let stage=null;
  let canvas=panel.querySelector('canvas');const tallies=panel.querySelector('.dice-tallies');
  const skipButton=panel.querySelector('.dice-skip');
  const reactionButton=panel.querySelector('.dice-reaction');
  const reactionPanel=panel.querySelector('.dice-reaction-panel');
  let frame,finish,active,started,phaseStarted,scene,ctx,attempted=false,generation=0,dice=[],width=1,height=1,duration=0,quiet=false,pace=1,hasMorePending=false;
  let viewportInsets={};
  let enabled=true;
  let reactionPaused=false;
  let held=null;
  let reactionOffer=null;
  let onReactionRequest=null;
  try {enabled=localStorage.getItem('wayfarer-dice-fx')!=='off';} catch {}
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');

  function setReactionArmed(armed) {
    reactionButton.hidden=false;
    reactionButton.disabled=!armed;
    reactionButton.title=armed
      ? 'Pause after this roll to use a reaction'
      : 'No reaction available for this roll';
    reactionButton.setAttribute('aria-disabled', String(!armed));
  }

  function clearReactionUi() {
    reactionPaused=false;
    reactionOffer=null;
    setReactionArmed(false);
    reactionPanel.hidden=true;
    reactionPanel.replaceChildren();
    panel.classList?.remove('reaction-paused');
  }

  function stop() {
    hasMorePending=false;held=null;
    clearReactionUi();
    generation++;cancelAnimationFrame(frame);panel.remove();scene?.clear();
    stage=null;badges?.replaceChildren();panel.classList?.remove('in-world');
    const done=finish;finish=undefined;active=undefined;done?.();
  }

  function finishNow() {
    if(reactionPaused) return;
    stop();
  }

  skipButton.addEventListener('click',()=>{
    if(reactionPaused) return;
    finishNow();
  });

  reactionButton.addEventListener('click',()=>{
    if(!active || reactionPaused || !reactionOffer || reactionButton.disabled) return;
    reactionPaused=true;
    panel.classList?.add('reaction-paused');
    setReactionArmed(false);
    reactionButton.disabled=true;
    if(duration) scene?.settle();
    tally('total');
    cancelAnimationFrame(frame);
    frame=0;
    onReactionRequest?.(active, reactionOffer);
  });

  function resize() {
    const viewport=window.visualViewport;
    Object.assign(panel.style,{width:(viewport?.width ?? innerWidth)+'px',height:(viewport?.height ?? innerHeight)+'px',left:(viewport?.offsetLeft ?? 0)+'px',top:(viewport?.offsetTop ?? 0)+'px'});
    const rect=canvas.getBoundingClientRect();width=Math.max(1,rect.width);height=Math.max(1,rect.height);
    const heading=panel.querySelector('.dice-heading').getBoundingClientRect(),results=tallies.getBoundingClientRect();
    const hud=document.querySelector('.game-hud')?.getBoundingClientRect();
    const playBottom=hud?.top ?? height;
    // With dice on the floor the middle of the screen is theirs: the result sits down by the hotbar.
    const resultTop=Math.min(height-results.height-12,Math.max(heading.bottom+40,Math.min(stage?height:height*.64,playBottom-results.height-(stage?10:24))));
    tallies.style.top=resultTop+'px';
    viewportInsets={top:heading.bottom-rect.top+16,bottom:Math.max(16,height-resultTop+20),left:16,right:16};
    if(scene) scene.resize(width,height,viewportInsets);
    else if(ctx) {
      const ratio=Math.min(2,devicePixelRatio || 1);
      const pixelWidth=Math.floor(width*ratio),pixelHeight=Math.floor(height*ratio);
      if(canvas.width!==pixelWidth) canvas.width=pixelWidth;
      if(canvas.height!==pixelHeight) canvas.height=pixelHeight;
      ctx.setTransform(ratio,0,0,ratio,0,0);
      ctx.clearRect(0,0,width,height);
      const supported=dice.filter(die=>diceModel(die.faces));
      const table=diceTable(supported.length,width,height,viewportInsets);
      const view=diceCamera(width,height,table,viewportInsets),{columns,rows,radius}=table;
      supported.forEach((die,i)=>fallbackDie(ctx,die,
        width/2+((i%columns-(columns-1)/2)*radius*2.7-view.x)*view.scale,
        height/2+((Math.floor(i/columns)-(rows-1)/2)*radius*2.7-view.z)*view.scale,radius*view.scale));
    }
  }

  function tally(phase) {
    const previous=panel.dataset.phase;
    if(previous===phase) return;
    panel.dataset.phase=phase;
    if(previous) {
      if(previous==='rolling') for(const natural of tallies.querySelectorAll('.dice-natural')) natural.textContent=natural.dataset.value;
      return;
    }
    tallies.innerHTML=active.rolls.slice(0,6).map(roll=>{
      const base=roll.kept ?? roll.base ?? roll.dice.reduce((sum,die)=>sum+(die.discarded ? 0 : die.value*(die.sign ?? 1)),0),modifier=roll.total-base;
      return `<div class="dice-tally"><small>${escape(roll.label || 'Roll')} · <b class="dice-types">${escape(diceNotation(roll))}</b>${roll.advantage ? ' · advantage' : roll.disadvantage ? ' · disadvantage' : ''}</small>
        <div><span class="dice-natural" data-value="${escape(base)}">${phase==='rolling' ? '…' : escape(base)}</span>
        <span class="dice-modifier">${modifier<0 ? '−' : '+'} ${Math.abs(modifier)}</span><span class="dice-equals">=</span>
        <strong class="dice-total">${escape(roll.total)}</strong></div><span class="dice-formula">${escape(roll.breakdown)}</span></div>`;
    }).join('')+(active.rolls.length>6 ? '<small class="dice-overflow">More rolls are recorded in the combat log.</small>' : '')+
      (active.rolls.reduce((n,r)=>n+(r.diceCount ?? r.dice.length),0)>dice.length ? '<small class="dice-overflow">Showing '+dice.length+' of '+active.rolls.reduce((n,r)=>n+(r.diceCount ?? r.dice.length),0)+' dice. Full results are in the combat log.</small>' : '');
  }

  // A die on the map is small on screen, so once it has landed its number is written over it too.
  function label() {
    const spots=stage && panel.dataset.phase!=='rolling' ? scene.spots?.() ?? [] : [];
    while(badges.children.length>spots.length) badges.lastChild.remove();
    const placed=[];
    spots.forEach((spot,i)=>{
      const badge=badges.children[i] ?? badges.appendChild(document.createElement('b'));
      badge.textContent=spot.value;badge.classList.toggle('dropped',spot.discarded);
      // Dice close together would stack their numbers: lift each clear of the ones before.
      let y=spot.y;
      while(placed.some(other=>Math.abs(other.x-spot.x)<30&&Math.abs(other.y-y)<24)) y-=24;
      placed.push({x:spot.x,y});
      badge.style.transform=`translate(${spot.x}px,${y}px) translate(-50%,-105%)`;
    });
  }

  function animate(now) {
    if(!active || reactionPaused) return;
    const elapsed=Math.max(0,now-started);
    const phase=panel.dataset.phase;
    // On a board the dice are redrawn every frame, so they stay put on its floor while the view moves.
    if(scene && !quiet && (stage || phase==='rolling')) {scene.draw(Math.min(elapsed,duration)/pace);if(stage) label();}
    const party=active.side==='party';
    const naturalWait=party ? 220 : 160;
    const modifierWait=party ? 250 : 180;
    const totalWait=(hasMorePending ? (party ? 350 : 250) : (party ? 650 : 450))+(stage ? 800 : 0);
    const quietWait=hasMorePending ? (party ? 1200 : 900) : (party ? 1700 : 1200);
    // Held dice stay where they land until whoever asked for them lets go.
    if(held) {
      if(quiet || elapsed>=duration) {tally('total');held();}
      frame=requestAnimationFrame(animate);
      return;
    }
    if(quiet) tally('total');
    else if(phase==='rolling' && elapsed>=duration) {tally('natural');phaseStarted=now;}
    else if(phase==='natural' && now-phaseStarted>=naturalWait) {tally('modifier');phaseStarted=now;}
    else if(phase==='modifier' && now-phaseStarted>=modifierWait) {tally('total');phaseStarted=now;}
    // Auto-open the reaction window once totals are known so players cannot miss Shield/Counterspell.
    if (reactionOffer && !reactionPaused && (quiet || panel.dataset.phase === 'total')) {
      reactionPaused = true;
      panel.classList?.add('reaction-paused');
      setReactionArmed(false);
      reactionButton.disabled = true;
      tally('total');
      cancelAnimationFrame(frame);
      frame = 0;
      onReactionRequest?.(active, reactionOffer);
      return;
    }
    if(quiet ? elapsed>quietWait : panel.dataset.phase==='total' && now-phaseStarted>totalWait) finishNow();
    else frame=requestAnimationFrame(animate);
  }

  async function begin(token) {
    resize();
    quiet=!enabled || reduced.matches || !dice.some(die=>diceModel(die.faces));
    const next=quiet || ctx ? null : diceStageFor(active.rolls[0]?.diceActor ?? active.actor);
    const planned=!quiet && !ctx && prepareDicePhysics(dice,{width,height,insets:viewportInsets,room:next?.room});
    if(!attempted) {
      try {
        const {createDiceScene}=await loadRenderer();if(token!==generation) return;
        scene=createDiceScene(canvas);attempted=true;
      } catch {
        if(token!==generation) return;attempted=true;
        const replacement=canvas.cloneNode();canvas.replaceWith(replacement);canvas=replacement;ctx=canvas.getContext('2d');canvas.dataset.renderer='canvas';canvas.dataset.projection='orthographic-overhead';
      }
      resize();
    }
    if(token!==generation || !active) return;
    const solution=scene && planned ? await planned : undefined;
    if(token!==generation || !active) return;
    quiet ||= !scene;
    try {
      pace=active.side==='party' ? 1.05 : 0.95;
      stage=quiet ? null : next;
      panel.classList?.toggle('in-world',Boolean(stage));
      duration=(scene ? scene.prepare(dice,quiet,playDiceClatter,solution,stage) : 0)*pace;
      if(stage) resize();
      if(duration && panel.dataset.phase==='total') scene.settle();
    }
    catch {
      scene?.dispose();scene=undefined;quiet=true;duration=0;
      const replacement=canvas.cloneNode();canvas.replaceWith(replacement);canvas=replacement;ctx=canvas.getContext('2d');canvas.dataset.renderer='canvas';canvas.dataset.projection='orthographic-overhead';resize();
    }
    started=performance.now();frame=requestAnimationFrame(animate);
  }

  const layoutObserver=new ResizeObserver(()=>{if(active) resize();});
  layoutObserver.observe(panel.querySelector('.dice-heading'));layoutObserver.observe(tallies);
  window.addEventListener('resize',()=>{if(active) resize();});
  window.visualViewport?.addEventListener('resize',()=>{if(active) resize();});
  return {
    get enabled() {return enabled;},
    get isPlaying() {return Boolean(active);},
    get isReactionPaused() {return reactionPaused;},
    toggle() {enabled=!enabled;try {localStorage.setItem('wayfarer-dice-fx',enabled ? 'on' : 'off');}catch{}return enabled;},
    /** Roll these and leave them lying: `settled` says when they have landed, `release` takes them away. */
    show(event) {
      let landed;const settled=new Promise(resolve=>landed=resolve);
      this.play(event,()=>landed(),false,{hold:landed});
      const token=generation;
      return {settled,release:()=>{if(token===generation) stop();}};
    },
    expedite() {
      if(!active || reactionPaused || held) return;
      hasMorePending=true;
      if(panel.dataset.phase==='total') finishNow();
      else if(panel.dataset.phase) {
        if(duration) scene?.settle();
        tally('total');
        phaseStarted=performance.now();
      }
    },
    play(event,done,hasMore=false,{reaction=null,onReaction=null,preview=false,hold=null}={}) {
      stop();active=event;finish=done;held=hold;panel.classList?.toggle('held',Boolean(hold));hasMorePending=Boolean(hasMore);duration=0;
      panel.querySelector('.dice-heading small').textContent=event.name;panel.querySelector('.dice-heading strong').textContent=event.action;
      const skipLabel=preview ? 'Close dice preview' : 'Skip animation';
      skipButton.textContent=preview ? 'Close' : 'Skip';
      skipButton.setAttribute('aria-label',skipLabel);skipButton.title=skipLabel;
      delete panel.dataset.phase;host.append(panel);
      const preference=readDiceStyle();
      const styles=event.rolls.map(roll=>resolveDiceStyle(preference,
        preference==='class' ? actorForStyle?.(roll.diceActor ?? event.actor) : null));
      dice=visualDice(event.rolls).map(die=>({...die,style:styles[die.group]}));
      const count=event.rolls.reduce((sum,roll)=>sum+(roll.diceCount ?? roll.dice.length),0);
      panel.querySelector('canvas').setAttribute('aria-label',dice.length<count ? `Showing ${dice.length} of ${count} dice; full results are in the combat log.` : 'Recorded dice');
      reactionOffer=reaction;
      onReactionRequest=onReaction;
      setReactionArmed(Boolean(reaction));
      reactionButton.hidden=preview;
      tally('rolling');begin(generation);
    },
    showReactionChoices(html) {
      if(!active || !reactionPaused) return;
      reactionPanel.hidden=false;
      reactionPanel.innerHTML=html;
      resize();
    },
    resume() {
      if(!active) return;
      reactionPaused=false;
      panel.classList?.remove('reaction-paused');
      reactionPanel.hidden=true;
      reactionPanel.replaceChildren();
      finishNow();
    },
    resize,stop,
    get panel() {return panel;},
  };
}
