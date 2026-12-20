const reduce=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const stamp=()=>performance.now();

export function createBoardEffects(paint,{now=stamp,animate=callback=>requestAnimationFrame(callback),cancel=frame=>cancelAnimationFrame(frame)}={}){
  const motions=new Map();
  const decals=[];
  const frozenPositions=new Map();
  let scope,encounter,frame,stopUntil=0;
  const limit=18;
  const active=()=>motions.size>0||stopUntil>now();

  function tick(){
    frame=null;
    if(reduce()){motions.clear();stopUntil=0;}
    const time=now();
    for(const [id,motion] of motions)if(time>=motion.until)motions.delete(id);
    paint();
    if(active())frame=animate(tick);
  }
  function request(){
    if(frame==null)frame=animate(tick);
  }
  function motion(id,from,to,distance,duration,{recoil=false,delay=0}={}){
    if(!id||!from||!to)return;
    const length=Math.hypot(to.x-from.x,to.y-from.y);
    if(!length)return;
    const start=now()+delay;
    if(motions.size>=limit)motions.delete(motions.keys().next().value);
    motions.set(id,{x:(to.x-from.x)/length*distance,y:(to.y-from.y)/length*distance,start,until:start+duration,recoil});
  }

  return {
    sync(nextScope,nextEncounter){
      if(scope!==nextScope){scope=nextScope;motions.clear();decals.length=0;stopUntil=0;if(frame!=null)cancel(frame);frame=null;}
      if(nextEncounter&&encounter!==nextEncounter)decals.length=0;
      encounter=nextEncounter;
    },
    start(event,visible,from,to){
      if(reduce()||event.kind!=='attack'||!event.melee||!visible(from)||!visible(to))return;
      motion(event.actor,from,to,.28,120);
      request();
    },
    reveal(event,visible,from,board){
      if(event.kind==='forced-move'&&visible(event.pushTo)&&!reduce()){
        motion(event.actor,event.from,event.pushTo,.2,135,{recoil:true});
        request();
        return;
      }
      const critical=/^critical hit$/i.test(event.outcome??'')||(event.impacts??[]).some(impact=>impact.critical&&visible(impact));
      const heavy=event.areaEffect&&event.kind==='spell'&&(event.impacts??[]).some(visible);
      if((critical&&visible(event.visualPoint??from)||heavy)&&!reduce()){
        stopUntil=now()+40;
        frozenPositions.clear();
        board?.animate?.([{translate:'0 0'},{translate:'3px -2px'},{translate:'-2px 1px'},{translate:'0 0'}],{duration:112});
      }
      for(const impact of event.impacts??[]){
        if(!visible(impact)||impact.healing||impact.amount<=0)continue;
        if(!reduce()&&(impact.amount>=10||critical||impact.forced)){
          motion(impact.actor,from,impact,.18,135,{recoil:true,delay:Math.max(0,stopUntil-now())});
        }
      }
      const kind=event.type??event.impacts?.find(impact=>impact.type)?.type;
      if(event.kind==='spell'&&event.areaEffect&&['fire','cold','thunder','force'].includes(kind)){
        const points=[event.visualPoint,...(event.impacts??[])].filter(visible).slice(0,8);
        for(const point of points){
          if(decals.some(decal=>decal.x===point.x&&decal.y===point.y&&decal.kind===kind))continue;
          if(decals.length>=36)decals.shift();
          decals.push({x:point.x,y:point.y,kind,at:now()});
        }
      }
      request();
    },
    offset(id){
      const motion=motions.get(id);
      if(!motion||reduce())return null;
      const progress=Math.max(0,Math.min(1,(now()-motion.start)/(motion.until-motion.start)));
      const weight=motion.recoil?(progress<.25?progress*4:(1-progress)/.75):Math.sin(Math.PI*progress);
      return {x:motion.x*weight,y:motion.y*weight};
    },
    /** Whether this creature is mid-swing (a recoil from being hit is not). */
    striking(id){
      const motion=motions.get(id),at=now();
      return Boolean(motion && !motion.recoil && !reduce() && at>=motion.start && at<motion.until);
    },
    position(id,position){
      if(stopUntil<=now()||reduce())return position;
      if(!frozenPositions.has(id))frozenPositions.set(id,position);
      return frozenPositions.get(id);
    },
    get decals(){return decals;},
  };
}
