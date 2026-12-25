// A line in the water, played out on the board: the float sits on the lake beside you, the card at the top
// says what it is doing, and one button (or Space) casts, strikes and reels. This player's own rod; what
// comes up is told to the table.
import {STRIKE_MS,hooked,nextBite,reel} from './wilds-fishing.mjs';

const SAYS={
  idle:'Cast, then strike when the float goes under.',
  flying:'Out it goes…',
  waiting:'Watch the float.',
  bite:'Strike now, before it gets away!',
  fight:'Hold to reel. Ease off when it runs.',
};
const LABELS={idle:'Cast a line',flying:'Reel in',waiting:'Reel in',bite:'Strike!',fight:'Hold to reel'};

/**
 * `changed` hears when the card's words change, `show` gets what to draw each frame (null to put it all
 * away), `onCast`/`onStop` let the table see the float, and `onCatch` answers with the words for a fish.
 */
export function createAngling({changed,show,onCast,onStop,onCatch}){
  let rod=null,frame=0,last=0;
  const card=()=>rod&&{seat:'vale:angling',title:rod.line.state==='bite'?'A bite!':'Fishing',
    text:rod.words||SAYS[rod.line.state],fixed:true,
    actions:[{id:'vale|angle|go',label:LABELS[rod.line.state]},{id:'vale|angle|away',label:'Put the rod away'}]};
  /** Show the table of things as it stands, and say so if the card would read differently. */
  function tell(){
    const words=JSON.stringify(card());
    if(words===rod?.told)return;
    if(rod)rod.told=words;
    changed();
  }
  const say=(words,seconds=4)=>{rod.words=words;rod.hush=seconds;};
  const idle=(words,seconds)=>{
    if(rod.line.state!=='idle')onStop(rod.actorId);
    rod.line={state:'idle'};rod.held=false;
    say(words??'',seconds);
  };
  function cast(){
    const bite=nextBite(rod.waters,rod.phase());
    rod.line={state:'flying',t:0,bite};say('');
    onCast(rod.actorId);
  }
  /** The one button: cast, reel back, strike, or start winding. */
  function press(){
    if(!rod)return;
    const {state}=rod.line;
    if(state==='idle')cast();
    else if(state==='bite'){rod.line={state:'fight',fight:hooked(rod.line.bite.id),bite:rod.line.bite};rod.held=true;say('');}
    else if(state==='fight')rod.held=true;
    else idle('You reel in.',1.6);
    tell();
  }
  const release=()=>{if(rod)rod.held=false;};
  function land(result){
    const {bite}=rod.line,id=rod.actorId,mine=rod;
    rod.line={state:'idle'};rod.held=false;
    if(result!=='caught'){say(result==='snapped'?'The line snaps. It was a big one, too.':'It slips the hook.');onStop(id);return;}
    rod.leap={age:0,id:bite.id};
    say('');
    Promise.resolve(onCatch(id,{id:bite.id,cm:bite.cm})).then(words=>{if(rod===mine){say(words||'Caught.',5);tell();}});
  }
  function step(dt){
    if(rod.hush>0&&(rod.hush-=dt)<=0)rod.words='';
    const {line}=rod;
    switch(line.state){
      case 'flying':
        line.t+=dt*1.8;
        if(line.t>=1)rod.line={state:'waiting',bite:line.bite,wait:line.bite.wait,nibbles:line.bite.nibbles,dip:0};
        break;
      case 'waiting':
        line.wait-=dt;line.dip=Math.max(0,line.dip-dt);
        if(line.nibbles>0&&line.wait<line.nibbles*.7){line.nibbles--;line.dip=.22;}
        if(line.wait<=0)rod.line={state:'bite',bite:line.bite,left:STRIKE_MS/1000};
        break;
      case 'bite':
        line.left-=dt;
        if(line.left<=0)idle('Too slow. It takes the bait and goes.',3);
        break;
      case 'fight':
        line.fight=reel(line.fight,rod.held,dt);
        if(line.fight.result)land(line.fight.result);
        break;
    }
    if(rod.leap&&(rod.leap.age+=dt)>1)rod.leap=null;
  }
  function picture(){
    const {line,actorId,spot,leap}=rod;
    return {actorId,spot,state:line.state,t:line.t??0,dip:line.dip??0,held:rod.held,leap:leap&&{...leap},
      line:line.fight?.line??0,strain:line.fight?.strain??0,run:Boolean(line.fight?.run)};
  }
  function tick(now){
    if(!rod)return;
    frame=requestAnimationFrame(tick);
    const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;
    step(dt);
    show(picture());
    tell();
  }
  function stop(){
    if(!rod)return;
    cancelAnimationFrame(frame);
    if(rod.line.state!=='idle')onStop(rod.actorId);
    rod=null;show(null);changed();
  }
  return {
    card,press,release,stop,
    get actorId(){return rod?.actorId??null;},
    /** For a test: where the line stands. */
    state:()=>rod&&{line:rod.line.state,fight:rod.line.fight},
    /** Take up the rod at `spot` and cast. `at` is where the hero stands, so walking off ends it. */
    start({actorId,spot,at,waters,phase}){
      stop();
      rod={actorId,spot,at,waters,phase,line:{state:'idle'},held:false,words:'',hush:0,leap:null,told:''};
      cast();show(picture());tell();
      last=performance.now();frame=requestAnimationFrame(tick);
    },
    /** Whether the hero is still where they were when they took up the rod. */
    stillAt:actor=>Boolean(rod&&actor&&actor.id===rod.actorId&&actor.x===rod.at.x&&actor.y===rod.at.y),
  };
}
