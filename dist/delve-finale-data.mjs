// Who waits at the bottom of each delve: named bosses met nowhere else, one to a run, each with a warning on
// every floor above, the help it calls when the fight turns, and a trick of its own. Data only, so the
// generator can read it.

/**
 * `tiers` are picked by the party's real level (with the difficulty step), not by the floor's budget: the
 * last floor is already built two levels up. `hp` scales the stat block's hit points and `breath` replaces
 * its breath damage, so a famous monster can stand in front of a young party.
 */
export const FINALES={
  keep:{place:'the Count’s Keep',bosses:[
    {id:'count',boss:'The Count',
      tiers:[
        {upTo:1,name:'Ghoul',cr:1,hp:1.75},
        {upTo:3,name:'Wight',cr:3,hp:1.6,ranged:true},
        {upTo:8,name:'Vampire Spawn',cr:5,hp:1.4},
        {name:'Vampire',cr:13,hp:1.7},
      ],
      adds:[['Skeleton','Zombie'],['Ghoul','Skeleton'],['Ghast','Ghoul']],
      omens:[
        'Every portrait down here has its eyes scratched out. Under one, in old brown ink: THE COUNT DOES NOT SLEEP. He is two floors below you.',
        'The torches lean toward the stair, though there is no wind. Somewhere below, a chair scrapes back. The Count knows you are here.',
        'This is the bottom of the Keep. A long table is laid for guests, and the Count is rising to greet you.',
      ],
      rally:{title:'“Up. Up, all of you.”',text:'The Count raises one pale hand, and his household claws its way out of the floor to stand between you.'},
      fallen:'The Count falls, and for the first time in a hundred years the Keep is only a building.',
      move:{kind:'heal',anchor:'coffin',
        card:{title:'The coffins',text:'While his coffins stand the Count drinks from them and heals every round. Break them.'},
        hint:n=>'Healing from '+n+(n===1?' coffin':' coffins')},
    },
    {id:'castellan',boss:'The Iron Castellan',
      tiers:[
        {upTo:1,name:'Animated Armor',cr:1,hp:1.1,ac:15},
        {upTo:3,name:'Animated Armor',cr:1,hp:1.55,ac:15},
        {upTo:8,name:'Helmed Horror',cr:4,hp:1.6,ac:17},
        {name:'Helmed Horror',cr:4,hp:3.25},
      ],
      adds:[['Flying Sword','Skeleton'],['Animated Armor','Flying Sword'],['Animated Armor','Gargoyle']],
      omens:[
        'Every iron bracket has been polished, and recently. A plaque reads: THE CASTELLAN KEEPS THE KEEP. Whoever that is waits two floors down.',
        'Below you, metal scrapes on stone at an even pace. Someone is walking a round, and has been for a very long time.',
        'The gatehouse hall at the bottom of the Keep. A suit of black iron turns its empty helm to you and bars the way.',
      ],
      rally:{title:'“Garrison! To me!”',text:'The Castellan strikes its shield twice, and the armoury answers.'},
      fallen:'The Iron Castellan comes apart plate by plate. Nobody is inside. Nobody has been for years.',
      move:{kind:'lines',name:'Portcullis spikes',type:'piercing',tint:'#e8503c80',
        card:{title:'The floor is a trap',text:'Rows of the floor light up, and iron spikes rise through them at the start of next round. Stand between the rows.'},
        hint:()=>'Stand between the glowing rows'},
    },
    {id:'widow',boss:'The Weeping Lady',
      tiers:[
        {upTo:1,name:'Specter',cr:1,hp:1.95,solid:true},
        {upTo:3,name:'Ghost',cr:4,hp:1.7,solid:true},
        {upTo:8,name:'Wraith',cr:5,hp:1.7,solid:true},
        {name:'Wraith',cr:5,hp:3.25},
      ],
      adds:[['Skeleton','Zombie'],['Specter','Shadow'],['Specter','Ghast']],
      omens:[
        'Somebody has set fresh flowers in a dry vase, and they are already black. Far below, very faintly, a woman is crying.',
        'The crying is louder here, and the stones are wet with it. She has been asking for someone. She will not like that it is you.',
        'A chapel at the bottom of the Keep. The Weeping Lady lifts her veil, and draws breath to wail.',
      ],
      rally:{title:'“Don’t leave me.”',text:'The Lady’s cry goes on and on, and those who died in her house get up to keep you there.'},
      fallen:'The Weeping Lady lowers her veil, and for once there is no sound at all in the Keep.',
      move:{kind:'marks',name:'The wail',type:'psychic',tint:'#a8d8ff88',
        card:{title:'She draws breath',text:'The squares around you glow where her wail will land at the start of next round. Move off them.'},
        hint:()=>'Get off the glowing squares'},
    },
  ]},
  underdark:{place:'the Underdark',bosses:[
    {id:'mind',boss:'The Mind Below',
      tiers:[
        {upTo:1,name:'Grell',cr:3,hp:1.05},
        {upTo:4,name:'Grell',cr:3,hp:1.75},
        {upTo:10,name:'Mind Flayer',cr:7,hp:1.2},
        {name:'Mind Flayer',cr:7,hp:1.95},
      ],
      adds:[['Kuo-toa','Troglodyte'],['Duergar','Quaggoth'],['Quaggoth','Grick']],
      omens:[
        'You catch yourself humming a tune none of you know. The same word is scratched on the wall a hundred times: LISTENING. Something two floors down is.',
        'The thought arrives that you are expected. It is not your thought. The Mind Below is very close to the next stair.',
        'The cavern opens, and every whisper stops at once. The Mind Below turns its attention on you.',
      ],
      rally:{title:'Come to me',text:'The Mind Below does not shout. Its thralls simply rise from the dark and walk toward you, all together.'},
      fallen:'The whispering stops. For a long moment each of you is alone in your own head, and glad of it.',
      move:{kind:'ward',anchor:'thrallstone',
        card:{title:'The thrall stones',text:'While the humming stones stand, the Mind Below takes only half damage. Break them.'},
        hint:n=>'Shielded by '+n+(n===1?' thrall stone':' thrall stones')},
    },
    {id:'brood',boss:'The Brood Queen',
      tiers:[
        {upTo:1,name:'Giant Spider',cr:1,hp:1.5},
        {upTo:4,name:'Phase Spider',cr:3,hp:1.9},
        {upTo:8,name:'Drider',cr:6,hp:.75},
        {name:'Drider',cr:6,hp:1.2},
      ],
      spawn:['Giant Wolf Spider','Giant Wolf Spider','Giant Wolf Spider'],
      adds:[['Drow','Drow'],['Drow','Quaggoth'],['Quaggoth','Drow']],
      omens:[
        'Strands of web cross the passage at ankle height, all of them leading down. Something two floors below feels every step.',
        'Husks hang from the ceiling, wrapped tight. One still has boots on. The Brood Queen keeps her larder close to the nursery.',
        'The nursery. Egg sacs pulse among the webs, and the Brood Queen lowers herself between them.',
      ],
      rally:{title:'“Guard my young!”',text:'The Queen shrieks, and the drow who serve her come running out of the dark.'},
      fallen:'The Brood Queen curls up and is still. All through the dark, small legs stop moving.',
      move:{kind:'hatch',anchor:'eggsac',
        card:{title:'The egg sacs',text:'The sacs hatch new spiders for as long as they are whole. Burst them.'},
        hint:n=>n+(n===1?' egg sac':' egg sacs')+' still hatching'},
    },
    {id:'tremor',boss:'Old Tremor',
      tiers:[
        {upTo:1,name:'Grick',cr:2,hp:1.6},
        {upTo:4,name:'Grick',cr:2,hp:1.8},
        {upTo:8,name:'Bulette',cr:5,hp:1.1},
        {name:'Bulette',cr:5,hp:2.05},
      ],
      adds:[['Troglodyte','Grimlock'],['Grick','Troglodyte'],['Hook Horror','Grick']],
      omens:[
        'The floor shivers once, and pebbles walk across it. The deep folk carved a warning here: DO NOT STAND STILL OVER OLD TREMOR.',
        'A tunnel wider than a cart has been bored straight through the rock, and its edges are still warm. It goes down.',
        'A cavern floored with churned rubble. The rubble heaves, and Old Tremor comes up through it.',
      ],
      rally:{title:'The ground gives',text:'The cavern shakes apart at the edges, and what was sheltering in the cracks spills out around you.'},
      fallen:'Old Tremor slumps half out of its own burrow. The floor, at last, holds still.',
      move:{kind:'burrow',name:'Tremor',type:'bludgeoning',tint:'#c9925a99',
        card:{title:'It goes under',text:'The glowing ground is where Old Tremor will burst up at the start of next round. Get clear, then surround it.'},
        hint:()=>'It will burst up where the ground glows'},
    },
  ]},
  forge:{place:'Dragon’s Forge',bosses:[
    {id:'dragon',boss:'Old Smoulder',
      tiers:[
        {upTo:2,name:'Red Dragon Wyrmling',cr:4,hp:.85,breath:'3d6'},
        {upTo:4,name:'Red Dragon Wyrmling',cr:4,hp:.95,breath:'4d6'},
        {upTo:7,name:'Red Dragon Wyrmling',cr:4,hp:1.35,breath:'5d6'},
        {upTo:10,name:'Red Dragon Wyrmling',cr:4,hp:1.7},
        {name:'Young Red Dragon',cr:10,hp:.9,breath:'12d6'},
      ],
      adds:[['Kobold','Winged Kobold'],['Magma Mephit','Winged Kobold'],['Hell Hound','Azer']],
      omens:[
        'The dwarf runes by the door have been clawed through, and one word burned over them: SMOULDER. The forge-master’s heir is two floors down.',
        'The stone is warm underfoot and the air tastes of coins left in a fire. Something large shifts below.',
        'The last hall of the forge. Gold is heaped against the anvils, and on it Old Smoulder opens one eye.',
      ],
      rally:{title:'“Stoke the fires!”',text:'Old Smoulder roars, the bellows answer, and every servant left in the forge comes running. The dragon draws breath again.'},
      fallen:'Old Smoulder crashes among the anvils. The great chimney coughs once and goes cold.',
      move:{kind:'marks',name:'Falling embers',type:'fire',tint:'#ff7a2a88',
        card:{title:'Embers from the chimney',text:'Glowing squares are where the embers will land at the start of next round. Step off them.'},
        hint:()=>'Get off the glowing squares'},
    },
    {id:'tyrant',boss:'The Slag Tyrant',
      tiers:[
        {upTo:2,name:'Fire Snake',cr:1,hp:1.9},
        {upTo:4,name:'Salamander',cr:5,hp:.65},
        {upTo:10,name:'Salamander',cr:5,hp:1.5},
        {name:'Salamander',cr:5,hp:2.7},
      ],
      adds:[['Magmin','Kobold'],['Fire Snake','Magmin'],['Azer','Fire Snake']],
      omens:[
        'The old quenching channels are running again, orange instead of wet. Someone two floors down has taken charge of the fires.',
        'A dwarf’s ledger lies open and scorched: THE TYRANT WANTS THE CHANNELS FULL. The last entry stops mid-word.',
        'The casting floor. Channels of slag cross it like a grid, and the Slag Tyrant uncoils from the crucible.',
      ],
      rally:{title:'“Open the sluices!”',text:'The Tyrant hauls on a chain, and its stokers come out of the glare.'},
      fallen:'The Slag Tyrant cools from orange to grey, and stays exactly as it fell.',
      move:{kind:'lines',name:'Slag channels',type:'fire',tint:'#ff6a1f99',
        card:{title:'The channels fill',text:'Rows of the floor light up, and slag floods them at the start of next round. Stand between the rows.'},
        hint:()=>'Stand between the glowing rows'},
    },
    {id:'warden',boss:'The Anvil Warden',
      tiers:[
        {upTo:2,name:'Azer',cr:2,hp:1.1,ac:15},
        {upTo:4,name:'Azer',cr:2,hp:1,ac:15},
        {upTo:8,name:'Fire Elemental',cr:5,hp:1.2},
        {name:'Fire Elemental',cr:5,hp:2.05},
      ],
      adds:[['Kobold','Flying Sword'],['Azer','Magma Mephit'],['Azer','Hell Hound']],
      omens:[
        'Somewhere deep, a hammer falls in a slow, exact rhythm. The runes say the Warden was made to guard the first forge, and was never told to stop.',
        'Each blow of the hammer lights the runes along this wall. Whatever is down there draws its strength from the anvils.',
        'The first forge. Rune-cut anvils ring the fire, and the Anvil Warden rises out of it, armoured in their light.',
      ],
      rally:{title:'The hammer rings',text:'The Warden strikes the floor, and the old smiths’ servants march out of the side halls.'},
      fallen:'The hammer falls once more, on nothing, and the Anvil Warden goes dark.',
      move:{kind:'ward',anchor:'anvil',
        card:{title:'The rune anvils',text:'While the lit anvils stand, the Warden takes only half damage. Break them.'},
        hint:n=>'Armoured by '+n+(n===1?' anvil':' anvils')},
    },
  ]},
  frost:{
    place:'the Frozen Reach',trophy:'winter',
    adds:[['Wolf','Skeleton'],['Ice Mephit','Dire Wolf'],['Winter Wolf','Dire Wolf']],
    rally:{title:'The storm answers',text:'The lord of the hold calls, and the Reach sends what it has through the drifts.'},
    fallen:'The blue ice groans and settles. Outside, for the first time, the snow stops.',
  },
  crystal:{
    place:'the Crystal Hollows',trophy:'prism',
    adds:[['Kobold','Darkmantle'],['Dust Mephit','Gargoyle'],['Gargoyle','Xorn']],
    rally:{title:'The cavern sings',text:'The lord of the Hollows sounds one long note, and what lives in the walls comes to it.'},
    fallen:'The last note fades. Far above, a hundred small dragons begin, very quietly, to sing again.',
  },
  hold:{place:'the Broken Hold',bosses:[
    {id:'warlord',boss:'Warlord Gorrak',
      tiers:[
        {upTo:1,name:'Orc',cr:.5,hp:2.6},
        {upTo:3,name:'Orog',cr:2,hp:1.5},
        {upTo:8,name:'Orc War Chief',cr:4,hp:1.3},
        {name:'Orc War Chief',cr:4,hp:3},
      ],
      adds:[['Goblin','Orc'],['Orc','Gnoll'],['Orc','Ogre']],
      omens:[
        'A war banner hangs over the warrens, a red hand on black, and the goblins will not look at it. Its owner is two floors down.',
        'Every spear on these racks is stamped with the same red hand. Below, someone is shouting orders, and being obeyed.',
        'The deepest vault, made into a throne room. Warlord Gorrak rises from a chair of broken shields and takes up his axe.',
      ],
      rally:{title:'“To me, you dogs!”',text:'Gorrak bellows and beats his axe on the stones, and what is left of his warband comes running.'},
      fallen:'Gorrak falls with his banner over him. By morning there is nobody in the hold who will admit to having followed him.',
      move:{kind:'marks',name:'Rain of spears',type:'piercing',tint:'#e8503c80',
        card:{title:'Spears from the gallery',text:'Glowing squares are where the spears will fall at the start of next round. Step off them.'},
        hint:()=>'Get off the glowing squares'},
    },
    {id:'watcher',boss:'The Eye Beneath',
      tiers:[
        {upTo:1,name:'Spectator',cr:3,hp:.8},
        {upTo:4,name:'Spectator',cr:3,hp:1.6},
        {upTo:10,name:'Spectator',cr:3,hp:3},
        {name:'Spectator',cr:3,hp:4.5},
      ],
      adds:[['Darkmantle','Giant Rat'],['Grick','Ghoul'],['Gibbering Mouther','Grick']],
      omens:[
        'On the warren wall somebody has drawn one enormous eye, over and over, each careful copy smaller than the last.',
        'The orcs post no guard on the stair down. None of them will stand where it might see them.',
        'The bottom of the hold. An eye as wide as a shield turns in the dark, and the standing stones round it begin to hum.',
      ],
      rally:{title:'It blinks',text:'The great eye shuts, and in the dark around it other things wake and come to serve.'},
      fallen:'The eye closes and does not open. The stones go quiet one by one.',
      move:{kind:'ward',anchor:'thrallstone',
        card:{title:'The standing stones',text:'While the lit stones stand, the Eye takes only half damage. Break them.'},
        hint:n=>'Warded by '+n+(n===1?' stone':' stones')},
    },
    {id:'wyrm',boss:'Vexthorn the Green',
      tiers:[
        {upTo:2,name:'Green Dragon Wyrmling',cr:2,hp:1.1,breath:'3d6'},
        {upTo:4,name:'Green Dragon Wyrmling',cr:2,hp:1.7,breath:'4d6'},
        {upTo:7,name:'Green Dragon Wyrmling',cr:2,hp:2.8,breath:'6d6'},
        {upTo:10,name:'Young Green Dragon',cr:8,hp:.8,breath:'9d6'},
        {name:'Young Green Dragon',cr:8,hp:1.3},
      ],
      adds:[['Kobold','Winged Kobold'],['Kobold','Winged Kobold'],['Winged Kobold','Orc']],
      omens:[
        'The goblins have left offerings at the head of the stair: spoons, buttons, one good boot. Someone down there likes to be paid.',
        'There is a sharp green smell on the stairs, and the metal down here has begun to pit. The orcs call it their landlord.',
        'A flooded vault heaped with tribute. Vexthorn lifts her head from it and smiles with all her teeth.',
      ],
      rally:{title:'“Earn your keep, little ones.”',text:'Vexthorn hisses, and her kobolds pour out of every crack to defend the hoard.'},
      fallen:'Vexthorn sinks into her own hoard and stays there. Upstairs, a great many goblins suddenly have nobody to pay.',
      move:{kind:'lines',name:'Choking fumes',type:'poison',tint:'#7fd14a88',
        card:{title:'The fumes rise',text:'Rows of the floor light up, and poison fills them at the start of next round. Stand between the rows.'},
        hint:()=>'Stand between the glowing rows'},
    },
  ]},
  crown:{place:'the Hollow Crown',bosses:[
    {id:'crown',boss:'The Hollow King',
      tiers:[
        {upTo:3,name:'Wight',cr:3,hp:1.5,ranged:true},
        {upTo:6,name:'Revenant',cr:5,hp:1.05},
        {upTo:9,name:'Revenant',cr:5,hp:1.75},
        {name:'Efreeti',cr:11,hp:1.75},
      ],
      adds:[['Skeleton','Zombie'],['Ghoul','Specter'],['Ghast','Wight']],
      omens:[
        'Three trophies hang at the Driftwood, and each held a piece of something. The first floor wears the Keep’s stones. Its lord is up again, and someone sent them.',
        'Fungus and drow-cut rock, and another lord you have already laid low once. Below it, a king is putting on his crown.',
        'The forge again, gone black and cold. On a throne of slag sits the Hollow King, who lent each of your trophies its power.',
      ],
      rally:{title:'“Everything you killed was mine.”',text:'The Hollow King strikes the floor with his sceptre, and the dead he lent to his vassals come back to him.'},
      fallen:'The crown rings on the stones and splits into three. The Driftwood will need a bigger wall.',
      move:{kind:'marks',name:'The broken crown',type:'necrotic',tint:'#c58cff88',
        card:{title:'The crown’s light',text:'Glowing squares will burn at the start of next round, whoever stands there. Step off them.'},
        hint:()=>'Get off the glowing squares'},
    },
  ]},
};
/** The named bosses that can wait at the bottom of this place. The open Reach has none of its own. */
export const bossesOf=place=>FINALES[place]?.bosses??[];
export const finaleBoss=(place,id)=>bossesOf(place).find(boss=>boss.id===id)??bossesOf(place)[0]??null;
export const bossNamed=name=>Object.keys(FINALES).flatMap(bossesOf).find(boss=>boss.boss===name)??null;
/** Every stat block a final fight may put on the board. */
export const finaleCreatures=()=>Object.values(FINALES).flatMap(place=>[place,...place.bosses??[]])
  .flatMap(entry=>[...(entry.tiers??[]).map(tier=>tier.name),...(entry.adds??[]).flat(),...entry.spawn??[]]);
/** The places that must be cleared before the Hollow Crown opens. */
export const CROWN_NEEDS=['keep','underdark','forge'];

/** The level a party fights as: a few heroes have far fewer turns than a boss was written to face. */
export const strengthOf=(level,size=4)=>Math.max(1,level+[-6,-6,-3,-1,0,0,1][Math.min(6,Math.max(0,size))]);

/** Which of a finale's tiers a party of this strength meets. */
export function finaleTier(id,level,boss){
  const tiers=finaleBoss(id,boss)?.tiers;
  if(!tiers)return null;
  const index=tiers.findIndex(tier=>level<=(tier.upTo??Infinity));
  return tiers[index];
}
/** Low, middling or high help. */
export const rallyRank=level=>level<=3?0:level<=8?1:2;
/** A boss alone against six is a short fight, and against one a hopeless one. */
export const sizeScale=size=>[.4,.4,.6,.8,1,1.15,1.3][Math.min(6,Math.max(1,size))];
