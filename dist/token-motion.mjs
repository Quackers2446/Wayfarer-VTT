const same=(a,b)=>a && b && a.x===b.x && a.y===b.y;
export function createTokenMotion(onFrame,now=()=>performance.now(),reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const positions=new Map(),labels=new Map(),tracks=new Map(),last=new Map();
  let scope,cursor=0,frame,labelTimer;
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
    return {point,index};
  }
  function tick(time) {
    frame=undefined;
    for(const [id,track] of tracks) {
      positions.set(id,sample(track,time).point);
      if(time>=track.started+track.duration) tracks.delete(id);
    }
    onFrame();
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
  function reset() {cancelAnimationFrame(frame);frame=undefined;clearTimeout(labelTimer);labelTimer=undefined;positions.clear();tracks.clear();last.clear();labels.clear();cursor=0;scope=undefined;}
  return {
    positions,labels,reset,
    moving: id => tracks.has(id),
    remaining(id) {const t=tracks.get(id);return t ? Math.max(0,t.started+t.duration-now()) : 0;},
    sync(nextScope,battle) {
      const events=battle.actionEvents ?? [],latest=events.at(-1)?.id ?? 0,time=now(),initial=scope!==nextScope || latest<cursor;
      if(initial) {reset();scope=nextScope;}
      const fresh=events.filter(e=>e.id>cursor && (e.kind==='move' || e.kind==='jump' || /^Moved /.test(e.action))),live=new Set();
      // Give each monster a visible stride, in the order its move was recorded.
      const movingMonsters=new Set(battle.actors.filter(actor=>actor.side==='hostile' && actor.hp>0 && !actor.dead &&
        actor.x!=null && actor.y!=null && last.has(actor.id) && !same(last.get(actor.id),actor)).map(actor=>actor.id));
      const order=[...new Set(fresh.filter(event=>movingMonsters.has(event.actor)).map(event=>event.actor))];
      const delay=new Map(order.map((id,index)=>[id,Math.min(index*140,420)]));
      for(const actor of battle.actors) {
        if(actor.x==null || actor.y==null) continue;live.add(actor.id);
        const previous=last.get(actor.id),destination={x:actor.x,y:actor.y};
        if(previous && !same(previous,destination) && !initial) {
          const moves=fresh.filter(e=>e.actor===actor.id),old=tracks.get(actor.id);
          const current=old && sample(old,time),points=[current?.point ?? positions.get(actor.id) ?? previous];
          if (current) points.push(...old.points.slice(current.index+1));
          if(moves.length) for(const move of moves) points.push(...(move.path?.length ? move.path : [{x:move.x,y:move.y}]));
          else if(!actor.concentration?.teleport) points.push(destination);
          if(!same(points.at(-1),destination)) points.push(destination);
          const route=points.filter((p,i)=>!i || !same(p,points[i-1]));
          // Dragged corpses also slide so they visibly trail behind the mover.
          if((moves.length && actor.hp>0 && !actor.dead || actor.draggedBy) && !reduced() && route.length>1) {
            const lengths=[0];
            for (let i=1;i<route.length;i++) {
              lengths.push(lengths[i-1]+Math.hypot(route[i].x-route[i-1].x,route[i].y-route[i-1].y));
            }
            const length=lengths.at(-1),stride=actor.side==='hostile' ? 172 : actor.side==='party' ? 126 : 145;
            const base=Math.min(4200,Math.max(155,length*stride/(1+length/145)));
            const leaping=moves.at(-1)?.kind==='jump';
            const duration=Math.round(leaping ? 380+Math.min(12,length)*45 : base);
            const started=time+(old ? 0 : delay.get(actor.id)??0);
            tracks.set(actor.id,{points:route,started,duration,lengths,length,easing:leaping ? 0 : old?.duration ? .18 : .48,
              ...(leaping ? {height:Math.min(1.8,.5+length*.2)} : {})});
            positions.set(actor.id,route[0]);
          } else {tracks.delete(actor.id);positions.set(actor.id,destination);}
          if(moves.length) {
            const distance=moves.reduce((n,e)=>n+(e.distance ?? (Number(/Moved (\d+)/.exec(e.action)?.[1]) || 0)),0);
            labels.set(actor.id,{text:distance+' ft',until:time+Math.max(900,this.remaining(actor.id)+500)});
          }
        } else if(!positions.has(actor.id)) positions.set(actor.id,destination);
        last.set(actor.id,destination);
      }
      for(const id of last.keys()) if(!live.has(id)) {last.delete(id);positions.delete(id);tracks.delete(id);labels.delete(id);}
      cursor=latest;
      armLabels();
      if(tracks.size && frame===undefined) frame=requestAnimationFrame(tick);
    },
  };
}
