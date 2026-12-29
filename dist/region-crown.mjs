// Black Tarn and the Hollow Crown in the middle of it: a long causeway over black water, and the gate at the
// end. Only walked once every other place is quiet. No side delves here. Names are working names.
import {buildRegion} from './region-map.mjs';

export const TARN='black-tarn';

const lay=t=>{
  t.mound(10,16,10,12);t.mound(86,14,10,11);t.mound(8,60,7,10);t.mound(90,46,7,9);t.mound(20,100,11,7);t.mound(76,102,10,6);
  t.pool(48,42,34,28);
  // The island and the Crown's gate.
  t.stand('cairn',48,100,{over:true});
  t.pave(38,26,58,36);
  for(const [x,z] of [[34,16],[58,16]])t.raise({x,z,w:5,d:5,kind:'turret',wall:'stone'});
  t.raise({x:41,z:14,w:15,d:8,kind:'donjon',wall:'stone'});
  t.raise({x:43,z:22,w:11,d:3,kind:'gate',wall:'stone'});
  for(const x of [40,56])t.stand('brazier',x,28,{block:true,over:true});
  // The causeway.
  t.road([[48,109],[48,96],[48,80],[48,58],[48,36]],{wide:3});
  t.road([[93,84],[72,84],[48,80]]);
  for(const z of [42,52,62,72])for(const x of [45,52])t.stand('pillar',x,z,{block:true,shield:true,over:true});
  for(const [x,z] of [[40,92],[56,92],[40,100],[56,100]])t.stand('menhir',x,z,{block:true,over:true});
  t.stand('campfire',40,97,{block:true,over:true});t.stand('tent',36,96,{block:true,over:true});
};

const scatter=(t,x,z,roll)=>{
  if(roll<.014)t.stand('deadtree',x,z,{block:true});
  else if(roll<.028)t.stand('boulder',x,z,{block:true,shield:true});
  else if(roll<.038)t.stand('brokenpillar',x,z,{block:true,shield:true});
  else if(roll<.048)t.stand('grave',x,z,{block:true,shield:true});
  else if(roll<.056)t.stand('bones',x,z);
};

export const blackTarn=buildRegion({
  key:TARN,id:'tarn',title:'Black Tarn',journal:'Black Tarn',seed:20261306,cols:96,rows:112,
  biome:'crown',gloom:[{x:48,z:28,r:70}],
  arrival:{x:48,y:103},
  lay,scatter,
  safe:[{x:44,z:96,r:12}],
  folk:[
    {hubId:'bt-keeper',name:'The Last Keeper',x:42,z:96,sprite:'elf_m',face:[1,0],
      lines:['I have kept this fire for longer than I meant to.','It is hollow. That is the trouble with it. It wants filling.','Nobody has come all five ways before. Sit a moment before you go on.'],
      after:['So. It is only water and stone after all.','I think I will go home. I will have to find out where that is.']},
  ],
  posts:[{id:'tarnshore',name:'The Tarn Shore',x:53,z:99,land:[50,99],place:'The Tarn Shore'}],
  camps:[
    {id:'wardens',name:'The Causeway Wardens',place:'causeway',scales:true,chest:{x:52,z:38,grade:'iron',gp:25},
      foes:[['Skeleton','Drowned Sentry 1',47,76],['Skeleton','Drowned Sentry 2',49,72],['Wight','Causeway Warden 1',48,66],['Wight','Causeway Warden 2',48,56],['Wraith','The Toll of the Tarn',48,46]]},
  ],
  chests:[{id:'chest-tarnshore',x:68,z:88,grade:'iron',gp:20}],
  sites:{
    crown:{x:48,z:30,name:'The Hollow Crown',theme:'crown',floors:3,boss:'crown',home:'the causeway',
      card:'The gate at the end of the causeway has no handle. It opens as you come to it. Three floors.',
      promise:'End it.',
      done:'The gate stands open on an empty hall.'},
  },
  fires:[{id:'keeper',x:40,z:97}],
  wildlife:[{kind:'heron',x:66,z:72,n:1,range:3},{kind:'frog',x:30,z:74,n:2,range:2}],
  forage:[['herbs',62,96],['mushrooms',24,86],['moonberries',80,70]],
  places:[
    ['tarnshore','The Tarn Shore',48,100,9,'Black water, flat as slate, and a causeway going out over it.'],
    ['causeway','The Causeway',48,62,8,'Pillars stand in pairs. Your steps come back late.'],
    ['crowngate','The Crown’s Gate',48,31,11,'A gate with no handle. It is very quiet.'],
    ['eastshore','The East Shore',86,84,8,'The road from the snow comes down to the water here.'],
  ],
  reserve:['Skeleton','Skeleton','Skeleton','Skeleton','Wight','Wight'],
  meetings:{Skeleton:'Something dry and patient climbs up out of the water.',Wight:'A cold voice, asking your name. A wight stands on the shore.'},
  quiet:['Not one ripple on the whole tarn.','You hear your own name, once, from the water.','The braziers lean toward the gate, though there is no wind.','A crown of mist sits on the far hills, and does not move.'],
  rescue:{spots:[[43,98],[44,98],[45,97],[43,94],[44,95],[45,99],[42,99],[46,98]],
    text:'The Last Keeper drags you back to the fire, one by one, saying nothing.',status:'You wake by the Keeper’s fire.'},
  exits:[
    {action:'walk-tarn-south',name:'the crown road',label:'South, to the Broken Hold',square:{x:48,y:109},to:'the-broken-hold',landing:{x:56,y:8},
      status:'You walk back down the black road.'},
    {action:'walk-tarn-east',name:'the tarn road',label:'East, to the Frozen Reach',square:{x:93,y:84},to:'the-frozen-reach',landing:{x:7,y:50},
      status:'You walk back east into the snow.'},
  ],
});
