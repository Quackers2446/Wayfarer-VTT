// A line in the water, played out on the board: fish cruise as shadows you can cast at, the float sits on
// the lake, and a small panel at the foot of the board says what it is doing. One button (or Space) casts,
// strikes and reels. This player's own rod; what comes up is told to the table.
import {STRIKE_MS,bulk,hooked,lured,nextBite,reel,shoal,swim} from './wilds-fishing.mjs';
import {createPanel} from './wilds-angling-panel.mjs';

const SAYS={
  idle:'Click the water to aim. Drop it by a shadow and that fish will come.',
  flying:'Out it goes…',
  waiting:'Watch the float. Wait for it to go right under.',
  bite:'Strike now!',
};
const LABELS={idle:'Cast',flying:'Reel in',waiting:'Reel in',bite:'Strike!',fight:'Hold to reel',landed:'Cast again'};
const SHADOWS=4;

/**
 * `changed` hears when the rod is taken up or put away, `show` gets what to draw each frame (null to put it
 * all away), `onCast`/`onStop` let the table see the float, `onCatch` answers with the words for a fish,
 * `sound` plays a cue and `host` is where the panel sits.
 */
export function createAngling({changed,show,onCast,onStop,onCatch,sound=()=>{},host=()=>null,random=Math.random}){
  let rod=null,frame=0,last=0;
  const panel=createPanel({press:()=>press(),release:()=>release(),away:()=>stop()});
  const say=(words,seconds=4)=>{rod.words=words;rod.hush=seconds;};
  const middle=spot=>({x:spot.x+.5,z:spot.y+.5});
  /** A shadow that was interested makes off. */
  function scare(){
    const {shadow}=rod.line;
    if(!shadow)return;
    const float=middle(rod.spot);
    shadow.heading=Math.atan2(shadow.z-float.z,shadow.x-float.x);shadow.flee=1.4;
  }
  const idle=(words,seconds)=>{
    if(rod.line.state!=='idle'&&rod.line.state!=='landed')onStop(rod.actorId);
    rod.line={state:'idle'};rod.held=false;rod.caught=null;
    say(words??'',seconds);
  };
  function cast(spot=rod.spot){
    rod.spot={x:spot.x,y:spot.y};rod.casts++;rod.held=false;rod.caught=null;
    rod.line={state:'flying',t:0};say('');
    sound('swing',{volume:.45,rate:1.25});
    onCast(rod.actorId,rod.spot);
  }
  /** The float is down: whoever saw it comes, or somebody wanders up out of the deep. */
  function settle(){
    const float=middle(rod.spot),seen=lured(rod.shadows,float.x,float.z);
    const bite=seen?{id:seen.id,cm:seen.cm,wait:1.6+random()*1.4,nibbles:1+Math.floor(random()*2)}:nextBite(rod.waters,rod.phase(),random);
    if(!seen)bite.wait+=2.5;
    let shadow=seen;
    if(!shadow&&bulk(bite.id,bite.cm)){
      // It swims in from a little way off, so there is something to watch for.
      for(let tries=0;tries<12&&!shadow;tries++){
        const turn=random()*Math.PI*2,x=float.x+Math.cos(turn)*2.4,z=float.z+Math.sin(turn)*2.4;
        if(rod.isWater(Math.floor(x),Math.floor(z))){shadow={id:bite.id,cm:bite.cm,x,z,heading:turn+Math.PI};rod.shadows.push(shadow);}
      }
    }
    rod.splash++;sound('step-water-a',{volume:.8,rate:1.1});
    rod.line={state:'waiting',bite,shadow,wait:bite.wait,nibbles:bite.nibbles,dip:0,since:9};
  }
  /** The one button: cast, reel back, strike, or start winding. */
  function press(){
    if(!rod)return;
    const {state}=rod.line;
    if(state==='idle'||state==='landed')cast();
    else if(state==='bite'){
      const {bite,shadow}=rod.line;
      if(shadow)rod.shadows.splice(rod.shadows.indexOf(shadow),1);
      rod.line={state:'fight',fight:hooked(bite.id),bite,side:1,running:false,click:0};rod.held=true;rod.splash++;say('');
      sound('step-water-a',{volume:1,rate:.8});
    }else if(state==='fight')rod.held=true;
    else if(state==='waiting'&&rod.line.since<.45){scare();idle('Too soon! It darts away.',3);}
    else idle('You reel in.',1.6);
    paint();
  }
  const release=()=>{if(rod)rod.held=false;};
  function land(result){
    const {bite}=rod.line,id=rod.actorId,mine=rod;
    rod.held=false;
    if(result!=='caught'){
      sound(result==='snapped'?'parry':'step-water-b',{volume:.5,rate:result==='snapped'?1.6:.8});
      rod.line={state:'idle'};say(result==='snapped'?'The line snaps. It was a big one, too.':'It slips the hook.');onStop(id);return;
    }
    rod.line={state:'landed',age:0};
    rod.caught={id:bite.id,cm:bite.cm,words:''};rod.leap={age:0,id:bite.id};
    sound('coins',{volume:.55});
    say('');
    Promise.resolve(onCatch(id,{id:bite.id,cm:bite.cm})).then(words=>{if(rod===mine&&rod.caught){rod.caught.words=words||'Caught.';paint();}});
  }
  /** Everything under the water, whether or not it cares about the hook. */
  function fishes(dt){
    const {line}=rod;
    for(const shadow of rod.shadows){
      shadow.lunge=Math.max(0,(shadow.lunge??0)-dt);
      if(shadow===line.shadow&&(line.state==='waiting'||line.state==='bite')){
        // Come nose to the hook, arriving as the nibbling starts, and darting at it on each one.
        const float=middle(rod.spot),dx=float.x-shadow.x,dz=float.z-shadow.z,far=Math.hypot(dx,dz)||1;
        const hold=line.state==='bite'||shadow.lunge?.12:.5;
        const step=Math.sign(far-hold)*Math.min(Math.abs(far-hold),dt*(shadow.lunge?2:Math.max(.35,(far-hold)/Math.max(.25,(line.wait??0)-line.nibbles*.7))));
        shadow.x+=dx/far*step;shadow.z+=dz/far*step;shadow.heading=Math.atan2(dz,dx);
      }else if(shadow.flee>0){
        shadow.flee-=dt;
        const x=shadow.x+Math.cos(shadow.heading)*dt*2.6,z=shadow.z+Math.sin(shadow.heading)*dt*2.6;
        if(rod.isWater(Math.floor(x),Math.floor(z))){shadow.x=x;shadow.z=z;}else shadow.heading+=2;
      }else swim(shadow,dt,rod.isWater,random);
    }
    // Others drift in to take the place of whatever has gone.
    if(rod.shadows.length<SHADOWS&&(rod.refill-=dt)<=0){
      rod.refill=6;
      rod.shadows.push(...shoal(rod.waters,rod.phase(),rod.cells,random,1));
    }
  }
  function step(dt){
    if(rod.hush>0&&(rod.hush-=dt)<=0)rod.words='';
    fishes(dt);
    const {line}=rod;
    switch(line.state){
      case 'flying':
        line.t+=dt*1.8;
        if(line.t>=1)settle();
        break;
      case 'waiting':
        line.wait-=dt;line.dip=Math.max(0,line.dip-dt);line.since+=dt;
        if(line.nibbles>0&&line.wait<line.nibbles*.7){
          line.nibbles--;line.dip=.22;line.since=0;
          if(line.shadow)line.shadow.lunge=.25;
          sound('step-water-b',{volume:.35,rate:1.7});
        }
        if(line.wait<=0){
          rod.line={state:'bite',bite:line.bite,shadow:line.shadow,left:STRIKE_MS/1000};rod.splash++;
          sound('step-water-a',{volume:1,rate:.65});
        }
        break;
      case 'bite':
        line.left-=dt;
        if(line.left<=0){scare();idle('Too slow. It takes the bait and goes.',3);}
        break;
      case 'fight': {
        line.fight=reel(line.fight,rod.held,dt,random);
        const running=Boolean(line.fight.run);
        if(running&&!line.running){line.side=random()<.5?-1:1;rod.splash++;sound('step-water-b',{volume:.8,rate:.9});}
        line.running=running;
        if(rod.held&&(line.click-=dt)<=0){line.click=running?.11:.17;sound('card',{volume:.22,rate:1.9});}
        if(line.fight.result)land(line.fight.result);
        break;
      }
      case 'landed':
        if((line.age+=dt)>9)idle('');
        break;
    }
    if(rod.leap&&(rod.leap.age+=dt)>1)rod.leap=null;
  }
  function picture(){
    const {line,actorId,spot,leap,caught,casts,splash}=rod;
    return {actorId,spot,casts,splash,state:line.state,t:line.t??0,dip:line.dip??0,held:rod.held,leap:leap&&{...leap},
      line:line.fight?.line??0,strain:line.fight?.strain??0,run:Boolean(line.fight?.run),side:line.side??1,
      hooked:line.state==='fight'?{size:bulk(line.bite.id,line.bite.cm)}:null,
      caught:line.state==='landed'?{...caught,age:line.age}:null,
      shadows:rod.shadows.map(({x,z,heading,id,cm,flee})=>({x,z,heading,size:bulk(id,cm),quick:flee>0}))};
  }
  function words(){
    const {line}=rod;
    if(rod.words)return rod.words;
    if(line.state==='fight')return line.fight.strain>.7?'The line is about to snap. Let go!':line.fight.run?'It’s running! Ease off.':'Hold to reel it in.';
    return SAYS[line.state]??'';
  }
  function paint(){
    if(!rod)return;
    const {line}=rod;
    panel.update({state:line.state,words:words(),label:LABELS[line.state],held:rod.held,
      line:line.fight?.line??0,strain:line.fight?.strain??0,run:Boolean(line.fight?.run),side:line.side??1,caught:rod.caught},host());
  }
  function tick(now){
    if(!rod)return;
    frame=requestAnimationFrame(tick);
    const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;
    step(dt);
    show(picture());
    paint();
  }
  function stop(){
    if(!rod)return;
    cancelAnimationFrame(frame);
    if(rod.line.state!=='idle'&&rod.line.state!=='landed')onStop(rod.actorId);
    rod=null;panel.remove();show(null);changed();
  }
  return {
    press,release,stop,
    get actorId(){return rod?.actorId??null;},
    /** For a test: where the line stands. */
    state:()=>rod&&{line:rod.line.state,fight:rod.line.fight,spot:rod.spot,shadows:rod.shadows},
    /** Throw again, somewhere else. A fish already on the hook is played out first. */
    aim(spot){
      if(!rod||rod.line.state==='fight')return false;
      cast(spot);paint();return true;
    },
    /**
     * Take up the rod and cast at `spot`. `at` is where the hero stands, so walking off ends it; `cells` are
     * the squares of water in reach and `isWater(x,z)` keeps the fish in it.
     */
    start({actorId,spot,at,waters,phase,cells=[spot],isWater=()=>true}){
      stop();
      rod={actorId,spot,at,waters,phase,cells,isWater,line:{state:'idle'},held:false,words:'',hush:0,leap:null,caught:null,
        casts:0,splash:0,refill:6,shadows:shoal(waters,phase(),cells,random,SHADOWS)};
      changed();
      cast(spot);show(picture());paint();
      last=performance.now();frame=requestAnimationFrame(tick);
    },
    /** Whether the hero is still where they were when they took up the rod. */
    stillAt:actor=>Boolean(rod&&actor&&actor.id===rod.actorId&&actor.x===rod.at.x&&actor.y===rod.at.y),
  };
}
