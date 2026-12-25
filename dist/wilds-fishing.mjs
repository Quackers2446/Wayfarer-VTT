// What lives in Glasswater, when it bites, and how a fight on the line goes. No screen here: the view
// draws it and the tests play it.

/** `where` is which waters, `when` which times of day; `fight` is how hard it pulls, 0 to 1. */
export const FISH={
  minnow:{name:'Minnow',min:4,max:9,price:1,fight:.1,weight:9,where:['shore','beck'],colour:'#b9c9a0'},
  perch:{name:'Striped perch',min:12,max:40,price:3,fight:.35,weight:7,where:['shore','deep'],colour:'#8fae4a'},
  roach:{name:'Silver roach',min:10,max:30,price:2,fight:.25,weight:6,where:['shore'],colour:'#c9d4e0'},
  crayfish:{name:'Crayfish',min:6,max:15,price:2,fight:.15,weight:4,where:['beck','falls'],colour:'#c8563c'},
  trout:{name:'Glasswater trout',min:20,max:55,price:6,fight:.55,weight:5,where:['beck','falls','shore'],favours:{beck:3,falls:2,Dawn:1.6},colour:'#d8a35a'},
  char:{name:'Falls char',min:18,max:45,price:7,fight:.5,weight:5,where:['falls'],colour:'#e8746a'},
  carp:{name:'Bronze carp',min:30,max:80,price:7,fight:.6,weight:3,where:['shore','deep'],favours:{Dusk:3},colour:'#b98a3a'},
  eel:{name:'River eel',min:35,max:90,price:8,fight:.65,weight:3,where:['shore','beck','deep'],when:['Dusk','Night'],colour:'#5d6b4a'},
  pike:{name:'Old pike',min:40,max:110,price:12,fight:.9,weight:2,where:['deep'],colour:'#5f8a4a'},
  moonfish:{name:'Moonfish',min:15,max:30,price:30,fight:.75,weight:1.4,where:['deep'],when:['Night'],colour:'#bfe8ff'},
  weed:{name:'Weed',junk:'a fistful of weed',fight:0,weight:2,where:['shore','deep','beck','falls']},
  boot:{name:'Boot',junk:'a boot, full of lake',fight:.1,weight:1,where:['shore','beck']},
  bottle:{name:'Bottle',junk:'an empty bottle',fight:.05,weight:.7,where:['shore','deep']},
};
export const fishName=id=>FISH[id]?.name??'Fish';
/** Coppers Hob gives for one: more for a big one. */
export function fishPrice(id,cm){
  const fish=FISH[id];
  if(!fish||fish.junk)return 0;
  const size=(cm-fish.min)/(fish.max-fish.min||1);
  return Math.max(1,Math.round(fish.price*(.6+size*.8)));
}
/** What could take the hook here and now, with how likely each is. */
export function swimming(waters,phase){
  return Object.entries(FISH).filter(([,fish])=>fish.where.includes(waters)&&(!fish.when||fish.when.includes(phase)))
    .map(([id,fish])=>({id,weight:fish.weight*(fish.favours?.[waters]??1)*(fish.favours?.[phase]??1)}));
}
/** The next thing to take the hook: what it is, how big, and how long before it does. */
export function nextBite(waters,phase,random=Math.random){
  const list=swimming(waters,phase),total=list.reduce((sum,entry)=>sum+entry.weight,0);
  let roll=random()*total;
  const {id}=list.find(entry=>(roll-=entry.weight)<0)??list[list.length-1];
  const fish=FISH[id];
  // Most are middling; the big ones are rare.
  const size=fish.junk?0:Math.round(fish.min+(fish.max-fish.min)*((random()+random()+random())/3)**1.3);
  return {id,cm:size,wait:2+random()*5,nibbles:Math.floor(random()*3)};
}

/** How long the float stays under: strike while it does. */
export const STRIKE_MS=1400;
/** A fight just begun. */
export const hooked=id=>({id,line:.35,strain:0,run:0,surge:1.2,result:null});
/**
 * Move a fight on by `dt` seconds. Hold to wind in; the fish runs now and then, and winding against a run
 * strains the line. `line` reaching 1 lands it, 0 loses it; `strain` reaching 1 snaps the line.
 */
export function reel(state,holding,dt,random=Math.random){
  if(state.result)return state;
  const fight=FISH[state.id].fight;
  let {line,strain,run,surge}=state;
  surge-=dt;
  if(surge<=0){
    run=run?0:fight*(.6+random()*.4);
    surge=run?.5+random()*.9:.9+random()*(1.8-fight);
  }
  if(holding){
    line+=dt*(.28-run*.24);
    strain+=dt*(run?.55+run*.8:-.25);
  }else{
    line-=dt*(.04+run*.16);
    strain-=dt*.75;
  }
  strain=Math.max(0,Math.min(1,strain));line=Math.max(0,Math.min(1,line));
  const result=strain>=1?'snapped':line>=1?'caught':line<=0?'lost':null;
  return {id:state.id,line,strain,run,surge,result};
}
