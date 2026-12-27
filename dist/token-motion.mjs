const same=(a,b)=>a && b && a.x===b.x && a.y===b.y;
// Milliseconds a square takes at a walk, and the least any move takes.
const STRIDE={hostile:250,party:200,other:220},SHORTEST=220,LONGEST=6000;
// A held walk that nobody ever calls for sets off on its own.
const HELD_FOR=60000;
// A step shown ahead of the save that never comes through walks back after this long.
const AHEAD_FOR=5000;
const stamp=e=>e.id+':'+e.actor+':'+e.kind+':'+e.action;
export function createTokenMotion(onFrame,now=()=>performance.now(),reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const positions=new Map(),labels=new Map(),tracks=new Map(),last=new Map();
  // `pinned`: whose save is in flight. `settling`: whose next change is a correction. `ahead`: who is shown past their square.
  const pinned=new Set(),settling=new Set(),ahead=new Map();
  // Who is being walked freely by hand: drawn where the walker puts them, not on their square.
  const steered=new Set();
  let scope,cursor=0,frame,labelTimer,seen=new Set();
  function sample(track,time) {
    const t=Math.max(0,Math.min(1,(time-track.started)/track.duration));
    // Ease into a stride and slow before stopping without pausing at each grid square.
    const progress=t-track.easing*Math.sin(t*2*Math.PI)/(2*Math.PI);
    const distance=progress*track.length;
    let index=0;
    while(index<track.lengths.length-2 && track.lengths[index+1]<distance) index++;
    const a=track.points[index],b=track.points[index+1];
    const fraction=(distance-track.lengths[index])/(track.lengths[index+1]-track.lengths[index]);
    const point={x:a.x+(b.x-a.x)*fraction,y:a.y+(b.y-a.y)*fraction};
    // A leap rises and falls in squares; the board draws the token that far above its shadow.
    if(track.height) point.lift=4*track.height*progress*(1-progress);
    return {point,index,distance};
  }
  function release(id,time=now()) {
    const track=tracks.get(id);
    if(!track || track.started!==Infinity) return;
    track.started=time;
    if(track.text) labels.set(id,{text:track.text,until:time+Math.max(900,track.duration+500)});
    armLabels();
  }
  function tick(time) {
    frame=undefined;
    const steps=[];
    for(const [id,track] of tracks) {
      if(track.started===Infinity && time>=track.heldUntil) release(id,time);
      const {point,distance}=sample(track,time);
      positions.set(id,point);
      if(time>=track.started && distance>=track.nextStep){
        steps.push({actor:id,point});
        // Skip missed contacts when a tab catches up, rather than playing them all at once.
        track.nextStep+=1+Math.floor(distance-track.nextStep);
      }
      if(time>=track.started+track.duration) tracks.delete(id);
    }
    onFrame(steps);
    if(tracks.size) frame=requestAnimationFrame(tick);
  }
  // A movement label is static once painted. Keep one timer for its expiry instead of
  // holding the animation loop open just to redraw the same label for ~1 s after a stop.
  function flushLabels(time=now()) {
    labelTimer=undefined;
    let expired=false;
    for(const [id,label] of labels) if(time>=label.until){labels.delete(id);expired=true;}
    if(expired && frame===undefined) onFrame();
    armLabels();
  }
  function armLabels() {
    clearTimeout(labelTimer);labelTimer=undefined;
    let deadline=Infinity;
    for(const label of labels.values()) deadline=Math.min(deadline,label.until);
    if(deadline===Infinity) return;
    labelTimer=setTimeout(flushLabels,Math.max(0,deadline-now()));
    // Tests and background tabs must not be held open by a label timer.
    labelTimer.unref?.();
  }
  /** A walk that carries on from wherever the token is drawn right now. */
  function carryOn(id,then,keep=true) {
    const time=now(),old=tracks.get(id),current=old && sample(old,time);
    const points=[current?.point ?? positions.get(id)];
    if(keep && current) points.push(...old.points.slice(current.index+1));
    points.push(...then);
    const route=points.filter((p,i)=>!i || !same(p,points[i-1])).map(({x,y})=>({x,y}));
    if(route.length<2) {tracks.delete(id);positions.set(id,route[0]);return onFrame();}
    const lengths=[0];
    for(let i=1;i<route.length;i++) lengths.push(lengths[i-1]+Math.hypot(route[i].x-route[i-1].x,route[i].y-route[i-1].y));
    const length=lengths.at(-1);
    tracks.set(id,{points:route,started:time,duration:Math.max(SHORTEST,length*STRIDE.party),lengths,length,easing:.18,nextStep:Math.min(length*.75,.62)});
    positions.set(id,route[0]);
    if(frame===undefined) frame=requestAnimationFrame(tick);
  }
  function forget(id) {clearTimeout(ahead.get(id));ahead.delete(id);}
  /** Takes back a step shown ahead of a save that did not happen. */
  function revert(id) {
    if(!ahead.has(id)) return;
    forget(id);
    if(last.has(id) && positions.has(id)) carryOn(id,[last.get(id)],false);
  }
  /** Starts the next step before the save in front of it has come back. */
  function predict(id,square) {
    if(!positions.has(id) || reduced()) return;
    clearTimeout(ahead.get(id));
    const timer=setTimeout(()=>revert(id),AHEAD_FOR);timer.unref?.();
    ahead.set(id,timer);
    carryOn(id,[square]);
  }
  function reset() {for(const id of [...ahead.keys()]) forget(id);steered.clear();pinned.clear();settling.clear();seen=new Set();cancelAnimationFrame(frame);frame=undefined;clearTimeout(labelTimer);labelTimer=undefined;positions.clear();tracks.clear();last.clear();labels.clear();cursor=0;scope=undefined;}
  return {
    positions,labels,reset,predict,revert,
    /** Draws a token exactly here, anywhere on the floor, until it is let go. */
    steer(id,point) {
      forget(id);tracks.delete(id);steered.add(id);
      positions.set(id,{x:point.x,y:point.y,free:true});
      onFrame();
    },
    /** Lets go. It rests where it was drawn, and its next move sets off from there. */
    unsteer(id) {steered.delete(id);},
    /** Leaves these tokens as they are drawn while their move is being saved. */
    pin(ids) {for(const id of ids) pinned.add(id);},
    unpin(ids) {for(const id of ids) if(pinned.delete(id)) settling.add(id);},
    moving: id => tracks.has(id),
    remaining(id) {const t=tracks.get(id);return t && t.started!==Infinity ? Math.max(0,t.started+t.duration-now()) : 0;},
    /** A monster's walk waits where it began until the fight's playback reaches it (see combat-cues). */
    release,
    releaseAll() {for(const id of tracks.keys()) release(id);},
    sync(nextScope,battle) {
      // The log also steps back when a save is turned down; that is not a new scene while a token is waiting on one.
      const events=battle.actionEvents ?? [],latest=events.at(-1)?.id ?? 0,time=now(),initial=scope!==nextScope || latest<cursor && !pinned.size && !settling.size;
      if(initial) {reset();scope=nextScope;}
      // Told apart by what they say, not only by number: two players' unsaved moves can share one.
      const fresh=events.filter(e=>(e.id>cursor || !seen.has(stamp(e))) && (e.kind==='move' || e.kind==='jump' || /^Moved /.test(e.action))),live=new Set();
      // Give each monster a visible stride, in the order its move was recorded.
      const movingMonsters=new Set(battle.actors.filter(actor=>actor.side==='hostile' && actor.hp>0 && !actor.dead &&
        actor.x!=null && actor.y!=null && last.has(actor.id) && !same(last.get(actor.id),actor)).map(actor=>actor.id));
      const order=[...new Set(fresh.filter(event=>movingMonsters.has(event.actor)).map(event=>event.actor))];
      const delay=new Map(order.map((id,index)=>[id,Math.min(index*140,420)]));
      const instantSteps=[];
      for(const actor of battle.actors) {
        if(actor.x==null || actor.y==null) continue;live.add(actor.id);
        const previous=last.get(actor.id),destination={x:actor.x,y:actor.y};
        if(previous && (pinned.has(actor.id) || steered.has(actor.id))) {
          if(steered.has(actor.id)) last.set(actor.id,destination);
          continue;
        }
        // A fight is fought on squares: whoever was left standing between them steps onto their own.
        if(battle.round && previous && same(previous,destination) && positions.get(actor.id)?.free && !tracks.has(actor.id))
          carryOn(actor.id,[destination]);
        const correction=settling.delete(actor.id);
        // The save caught up with a step already on screen: let that walk finish as it is.
        const route=previous && ahead.has(actor.id) ? tracks.get(actor.id)?.points ?? [positions.get(actor.id)] : null;
        const shown=Boolean(route?.some(point=>same(point,destination)));
        if(shown && same(route.at(-1),destination)) forget(actor.id);
        if(previous && !same(previous,destination) && !initial && !shown) {
          forget(actor.id);
          const moves=fresh.filter(e=>e.actor===actor.id),old=tracks.get(actor.id);
          const current=old && sample(old,time),points=[current?.point ?? positions.get(actor.id) ?? previous];
          if (current) points.push(...old.points.slice(current.index+1));
          // Sent somewhere else after setting off: turn from here, without walking onto the square that was taken.
          if(correction) {
            const near=points.at(-2);
            if(near && Math.max(Math.abs(near.x-destination.x),Math.abs(near.y-destination.y))<=1.05) points.pop();
          } else if(moves.length) for(const move of moves) points.push(...(move.path?.length ? move.path : [{x:move.x,y:move.y}]));
          else if(!actor.concentration?.teleport) points.push(destination);
          if(!same(points.at(-1),destination)) points.push(destination);
          const route=points.filter((p,i)=>!i || !same(p,points[i-1]));
          const walking=moves.at(-1)?.action?.startsWith('Moved ') && !actor.draggedBy && actor.hp>0 && !actor.dead;
          // Dragged corpses also slide so they visibly trail behind the mover.
          if(((moves.length || correction) && actor.hp>0 && !actor.dead || actor.draggedBy) && !reduced() && route.length>1) {
            const lengths=[0];
            for (let i=1;i<route.length;i++) {
              lengths.push(lengths[i-1]+Math.hypot(route[i].x-route[i-1].x,route[i].y-route[i-1].y));
            }
            // Oars are slower than feet.
            const length=lengths.at(-1),stride=moves.at(-1)?.sailing ? 330 : STRIDE[actor.side] ?? STRIDE.other;
            const base=Math.min(LONGEST,Math.max(SHORTEST,length*stride/(1+length/145)));
            const leaping=moves.at(-1)?.kind==='jump';
            const duration=Math.round(leaping ? 380+Math.min(12,length)*45 : base);
            const held=Boolean(battle.round) && actor.side==='hostile' && moves.length>0;
            const started=held ? Infinity : time+(old ? 0 : delay.get(actor.id)??0);
            const nextContact=Number.isFinite(old?.nextStep)?Math.max(.08,old.nextStep-current.distance):.62;
            tracks.set(actor.id,{points:route,started,duration,lengths,length,easing:leaping ? 0 : old?.duration ? .18 : .48,
              nextStep:walking?Math.min(length*.75,nextContact):Infinity,
              ...(held ? {heldUntil:time+HELD_FOR} : {}),
              ...(leaping ? {height:Math.min(1.8,.5+length*.2)} : {})});
            positions.set(actor.id,route[0]);
          } else {
            tracks.delete(actor.id);positions.set(actor.id,destination);
            if(walking)instantSteps.push({actor:actor.id,point:destination});
          }
          // Nobody counts the feet they row.
          if(moves.length && !moves.at(-1).sailing) {
            const distance=moves.reduce((n,e)=>n+(e.distance ?? (Number(/Moved (\d+)/.exec(e.action)?.[1]) || 0)),0);
            const track=tracks.get(actor.id);
            // A held walk says how far only once it sets off.
            if(track?.started===Infinity) {track.text=distance+' ft';labels.delete(actor.id);}
            else labels.set(actor.id,{text:distance+' ft',until:time+Math.max(900,this.remaining(actor.id)+500)});
          }
        } else if(shown && !same(previous,destination)) {
          const moves=fresh.filter(e=>e.actor===actor.id);
          if(moves.length && !moves.at(-1).sailing) labels.set(actor.id,{text:moves.reduce((n,e)=>n+(e.distance ?? 0),0)+' ft',until:time+900});
        } else if(!positions.has(actor.id)) positions.set(actor.id,destination);
        last.set(actor.id,destination);
      }
      for(const id of last.keys()) if(!live.has(id)) {last.delete(id);positions.delete(id);tracks.delete(id);labels.delete(id);forget(id);steered.delete(id);pinned.delete(id);settling.delete(id);}
      cursor=latest;
      seen=new Set(events.map(stamp));
      armLabels();
      if(tracks.size && frame===undefined) frame=requestAnimationFrame(tick);
      if(instantSteps.length)onFrame(instantSteps);
    },
  };
}
