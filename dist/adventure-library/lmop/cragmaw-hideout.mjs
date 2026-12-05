export default {
  version:1,
  module:'LMoP',
  scene:'adventure/LMoP/Cragmaw Hideout.webp',
  mapId:'1ab',
  restPolicy:'securedRequired',
  restSpots:['01b'],
  restEncounter:'wayfarer-cragmaw-patrol',
  lightingMode:'authored',
  lighting:{ambient:'dark',regions:{'01b':'bright','01e':'dim'},sources:[
    {point:[24.5/30,6.5/21],bright:15,dim:30},
  ]},
  stealth:true,
  playable:true,
  props:[],
  parleys:['yeemik'],
  sentryFacings:{'01e':110,'029':115,'02f':20,'034':180,'037':290},
  triggers:[{
    id:'yeemik_standoff',scope:'party',
    when:{event:'onEnterZone',zone:[[978,831],[917,665],[486,711],[311,1225],[708,1662],
      [1388,1782],[1569,1502],[1095,1194]].map(([x,y])=>[x/4937,y/3439])},
    do:[{type:'openParley',graph:'yeemik'}],
  }],
  hooks:[
    {event:'ready',handler:'cragmaw-progress'},
    {event:'ready',handler:'cragmaw-flood'},
    {event:'ready',handler:'western-passage'},
    {event:'ready',handler:'kennel-wolves'},
    {event:'step',handler:'western-passage'},
    {event:'approach',handler:'cragmaw-flood'},
    {event:'actions',handler:'kennel-wolves'},
    {event:'actions',handler:'sildar'},
    {event:'use',handler:'kennel-wolves'},
    {event:'use',handler:'sildar'},
  ],
};

export const FLOOD_LEVER_ID = "LMoP|1ab|029|flood-lever";
export const LOOKOUT_REGION = "029";
/**
 * The surge starts at the twin pools (area 7) and runs the whole main tunnel: out of the pool
 * cave, under the bridge (area 5), down the steep passage (area 4) and the steps to the kennel
 * (area 3), and out the cave mouth (area 1). The tunnel is authored as printed-grid spans
 * `{row: [firstCol, lastCol]}`; the lair's other rooms are not part of it.
 */
export const FLOOD_POOL_ROWS = Object.freeze({
  3: [23, 25], 4: [22, 27], 5: [22, 28], 6: [23, 28], 7: [24, 28],
});
export const FLOOD_TUNNEL_ROWS = Object.freeze({
  3: [16, 22], 4: [14, 17], 5: [13, 15], 6: [12, 14], 7: [11, 13], 8: [11, 13], 9: [11, 13],
  10: [11, 13], 11: [11, 13], 12: [11, 13], 13: [11, 13], 14: [11, 12], 15: [10, 12],
  16: [10, 12], 17: [10, 11], 18: [10, 11], 19: [10, 11],
});
/** Downstream centre line (printed cells), pool outlet to cave mouth. Failed saves ride it. */
export const FLOOD_SPINE = Object.freeze([
  [22, 3], [21, 3], [20, 3], [19, 3], [18, 3], [17, 3], [16, 4], [15, 4], [14, 5], [13, 6],
  [13, 7], [12, 8], [12, 9], [12, 10], [12, 11], [12, 12], [12, 13], [12, 14], [11, 15],
  [11, 16], [10, 17], [10, 18], [10, 19],
]);
/** Anything standing this high (bridge, ledges, climbing the wall) is above the surge. */
export const FLOOD_SAFE_FT = 10;
/**
 * Book rules (Flood!, p10). The surge threatens everything in the tunnel. A creature within 10 ft
 * of the disused passage (area 4) or the steps up to the kennel (area 3) can try a DC 10 Dexterity
 * save to get out of the way. One that doesn't, or can't, tries a DC 15 Strength save to hold on.
 * On that failure it is knocked prone and washed down to the cave mouth, taking 1d6 bludgeoning.
 */
export const FLOOD_DEX_DC = 10;
export const FLOOD_STR_DC = 15;
export const FLOOD_DAMAGE = "1d6";
export const FLOOD_ESCAPE_FT = 10;
/** Printed cells where a creature can scramble clear: the Western Passage mouth and the kennel steps. */
export const FLOOD_ESCAPE_CELLS = Object.freeze([[11, 6], [12, 6], [13, 10], [13, 11]]);
/** Lookout perch overlooks the approach — longer watch than a normal goblin scrap. */
export const LOOKOUT_SIGHT_FT = 90;

export const FLOOD_VISUAL = Object.freeze({
  url: "/assets/animations/blfx-tidal-wave.webm",
  kind: "burst",
  scale: 2.2,
  duration: 2800,
  diameter: 6,
});

export const WESTERN_PASSAGE_REGION = "025";
/** Ledge between the two escarpments, as printed-grid spans `{row: [firstCol, lastCol]}`. */
export const LEDGE_ROWS = Object.freeze({ 6: [9, 11] });
/** Where the tumbling mass lands: the first free square east of the ledge, nearest first. */
export const LEDGE_LANDING = Object.freeze([
  [12, 6], [12, 7], [13, 6], [13, 7], [12, 5], [13, 5], [12, 8], [13, 8],
]);
export const LEDGE_LIMIT_LB = 100;
export const LEDGE_SAVE_DC = 10;
export const LEDGE_DAMAGE = "2d6";
/** Flyers and climbers this far off the stone are not standing on the ledge. */
export const OFF_THE_LEDGE_FT = 5;

export const KENNEL_REGION = "021";
export const ALERT_REGION = "034"; // Goblin den east of the kennel
/** Stable id kept for saves; visual is the tether rock. */
export const POLE_ID = "LMoP|1ab|021|chain-pole";
/**
 * Board layout stamp.
 * 1 = one square west of rock-art (old intended).
 * 2 = mistaken second west shift — corrected in 3.
 * 3 = back to the one-west cell.
 * 4 = one square east of that (rope/wolves on the adventure rock-art cell).
 */
export const KENNEL_LAYOUT = 4;
export const CALM_DC = 15;
export const MEAT_NAME = "Scrap meat";
export const MEAT_COST_SP = 2;
export const FOLLOW_DISTANCE_FT = 15;

export const SILDAR_DEN_REGION = "02f";
export const SILDAR_REACH_FT = 5;
export const rescuedPassage = {
  key: "rescued:sildar",
  name: "Sildar is free",
  entries: ["Between breaths, Sildar tells you he believes the goblins took Gundren and his map to Cragmaw Castle. He asks you to see him safely to Phandalin, where someone might know the way to the castle."],
};

// Wayfarer patrols for unsecured camps in Cragmaw Hideout.
export const cragmawPatrol = {
  id:'wayfarer-cragmaw-patrol',caption:'Cragmaw patrol',intervalHours:1,faces:6,watchDC:12,
  chance:{faces:6,min:1,max:1},
  rows:[
    {min:1,max:4,text:'Two goblins on patrol.',creatures:[{name:'Goblin',source:'MM',count:'2'}]},
    {min:5,max:6,text:'A goblin and a wolf.',creatures:[{name:'Goblin',source:'MM',count:'1'},{name:'Wolf',source:'MM',count:'1'}]},
  ],
};
