import {floorBoundary} from './level-1-doors.mjs';

const size=40;
const floorRows={
  1:[[2,3]],2:[[2,3]],3:[[2,3]],4:[[2,3]],5:[[2,3]],6:[[2,3]],7:[[2,3]],
  8:[[2,3]],9:[[2,3]],10:[[2,3]],11:[[2,3]],12:[[2,3]],13:[[2,6]],14:[[2,6]],
};
export const arcaneLanding={
  key:'wdmm-arcane-landing',id:'wdmm-arcane-landing',module:'WDMM',title:'Arcane Chambers · Stair Landing',
  width:8*size,height:16*size,size,cellWidth:size,cellHeight:size,offsetX:0,offsetY:0,cols:8,rows:16,
  fogDefault:true,floorRows,wallData:{manual:true,walls:floorBoundary(floorRows,8,16,[]),doors:[]},
  regions:[{id:'upper-stairs',key:'upper-stairs',points:[[2,1],[4,1],[4,7],[2,7]].map(([x,y])=>[x*size,y*size]),
    entry:{name:'1. Stair Landing',entries:[{type:'insetReadaloud',entries:[
      'The long stone staircase ends at a narrow passage. Hammer blows and voices carry from the passages ahead.',
    ]}]}},
  {id:'bazaar-approach',key:'bazaar-approach',points:[[2,7],[4,7],[4,13],[7,13],[7,15],[2,15]].map(([x,y])=>[x*size,y*size]),
    entry:{name:'Bazaar Approach',entries:[{type:'insetReadaloud',entries:['The passage bends east toward the noise of the goblin bazaar.']}]}}],
};
export default {
  version:1,module:'WDMM',scene:arcaneLanding.key,mapId:arcaneLanding.id,
  lightingMode:'authored',lighting:{ambient:'dark'},restPolicy:'forbidden',playable:true,
  props:[{id:'bazaar-route',kind:'inspection',name:'Passage to the bazaar',
    placement:{kind:'point',point:[6.5/8,13.5/16],verified:true},
    text:'The Arcane Chambers continue toward the goblin bazaar. This expedition currently ends at the stair landing.'}],
  hooks:['actions','use'].map(event=>({event,handler:'undermountain-landing'})),
};
