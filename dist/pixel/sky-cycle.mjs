// What time it is over a floor under the open sky, and what that does to the light. Read off the wall
// clock, so everyone at the table sees the same sky without anything being saved or sent. It only
// changes how the place looks: no rule reads it.

/** One whole day and night. The sun is up for the first half. */
export const DAY_MS=24*60*1000;
/** As high as the sun and moon climb: low, so they can be seen through a character's eyes. */
export const PEAK=.6;

const clamp=value=>Math.max(0,Math.min(1,value));
const ease=(from,to,value)=>{const t=clamp((value-from)/(to-from));return t*t*(3-2*t);};

// Night, day, and the colours of the sun on the horizon. Day is the light the floor has always had.
const LOOKS={
  night:{zenith:0x070b20,horizon:0x1d2b4c,cloud:0x2a3658,shade:0x141c36,above:0x7890d0,below:0x262e4c,fill:1,direct:0x9db6ff,strength:.75},
  day:{zenith:0x5d86c6,horizon:0xb4c8e4,cloud:0xeef3fb,shade:0x9fb0cc,above:0xbfd4ff,below:0x3f4d6c,fill:1.15,direct:0xfff1de,strength:1.35},
  twilight:{zenith:0x3c3a78,horizon:0xe8937a,cloud:0xffc0a0,shade:0x7a5480,above:0xd0b0dc,below:0x4a3a5c,fill:1.05,direct:0xffa860,strength:1.2},
};

const channels=hex=>[hex>>16&255,hex>>8&255,hex&255];
const blend=(a,b,t)=>{
  const from=channels(a),to=channels(b);
  return from.reduce((all,value,i)=>all<<8|Math.round(value+(to[i]-value)*t),0);
};

// Looking down on the board there is hardly any sky to tell the hour by, so the light on the ground has
// to do it: a darker blue night, and a low orange sun with violet shade at either end of the day.
const BOARD={
  night:{above:0x465690,below:0x131728,fill:.62,direct:0x88a0e4,strength:.4},
  day:LOOKS.day,
  twilight:{above:0xd0909a,below:0x3c2848,fill:.72,direct:0xff8418,strength:2.3},
};

/** The night, day or horizon value of each of `keys`, as far through the change as the hour is. */
function hourly(looks,keys,daylight,twilight){
  const look={};
  for(const key of keys){
    const mix=(a,b,t)=>key==='fill'||key==='strength'?a+(b-a)*t:blend(a,b,t);
    look[key]=mix(mix(looks.night[key],looks.day[key],daylight),looks.twilight[key],twilight*.85);
  }
  return look;
}

/** The sky at `ms` on the clock. Bearings are compass bearings (0 north, a quarter turn east). */
export function skyAt(ms){
  const through=(ms%DAY_MS+DAY_MS)%DAY_MS/DAY_MS,turn=through*Math.PI*2,height=Math.sin(turn);
  const daylight=ease(-.25,.3,height),twilight=1-ease(0,.5,Math.abs(height));
  const night=1-ease(-.35,.05,height);
  const look=hourly(LOOKS,Object.keys(LOOKS.day),daylight,twilight);
  // Up in the east, over by the south, down in the west; the moon follows half a day behind.
  const sun={bearing:Math.PI/2+turn,elevation:height*PEAK,across:through*2};
  const moon={bearing:turn-Math.PI/2,elevation:-height*PEAK,across:(through*2+1)%2};
  const minutes=ms/60000;
  return {
    ...look,through,daylight,twilight,night,sun,moon,
    phase:twilight>.45?(Math.cos(turn)>0?'Dawn':'Dusk'):height>0?'Day':'Night',
    stars:night,
    // Some nights burn brighter than others.
    aurora:night*(.8+.2*Math.sin(minutes*.9)),
    // It snows the whole time, so there is always cloud; the breaks in it open and close.
    cover:.5+.13*Math.sin(minutes*.71)+.07*Math.sin(minutes*1.93),
    /** How much more lamps and windows are worth once it is dark. */
    lamps:1+.15*night,
  };
}

/** What lights the floor at this hour when it is seen from above, in place of the sky's own values. */
export function boardLight({daylight,twilight,night}){
  return {
    ...hourly(BOARD,['above','below','fill','direct','strength'],daylight,twilight),
    // Lamps and torches have to carry the night.
    lamps:1+.9*night,
    // The sun may sit lower, so it rakes across walls and roofs.
    lowest:.26,
  };
}

/** The way the light falls: from the sun by day, the moon by night, never so low the ground goes unlit. */
export function lightFrom({sun,moon,daylight,lowest=.42}){
  const toward=({bearing,elevation})=>{
    const up=Math.max(lowest,elevation);
    return [Math.sin(bearing)*Math.cos(up),Math.sin(up),-Math.cos(bearing)*Math.cos(up)];
  };
  const a=toward(sun),b=toward(moon),mixed=a.map((value,i)=>b[i]+(value-b[i])*daylight);
  const length=Math.hypot(...mixed);
  return mixed.map(value=>value/length);
}
