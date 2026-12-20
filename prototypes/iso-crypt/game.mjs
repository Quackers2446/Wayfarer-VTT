// Opens the real game on the crypt: the same rules, HUD and monster turns, with a 3D or pixel board.
// ?style=pixel picks the pixel one.
import {cryptMap,HERO_SQUARES,FOES} from './plan.mjs';
import {registerBoardView} from '/board-views.mjs';
import {partyActor,creatureActor} from '/encounters.mjs';
import {loadRules} from '/rules-library.mjs';
import {loadCharacterRules} from '/character-rules.mjs';
import {partyRecords} from '../party.mjs';

const note=text=>{const line=document.querySelector('.boot-loading .map-loading-copy span');if(line)line.textContent=text;};

async function encounter(){
  // Heroes are made before the app starts, so load what it would have: spells and class rules.
  await Promise.all([loadRules(),loadCharacterRules()]);
  const records=await partyRecords();
  const heroes=records.map((record,i)=>{
    const [x,y]=HERO_SQUARES[i];
    return Object.assign(partyActor(record),{x,y,classHint:record.characterClass});
  });
  const {monsters}=await (await fetch('/rest-encounters.json')).json();
  const foes=await Promise.all(FOES.map(async({name,nickname,x,z})=>Object.assign(
    await creatureActor({name,source:'MM',nickname,side:'hostile',data:monsters[name.toLowerCase()+'|mm']}),{x,y:z})));
  return [...heroes,...foes];
}

/** The chosen look: each gives a camera and says which squares its furniture fills. */
async function board(){
  if(new URLSearchParams(location.search).get('style')==='pixel'){
    const pixel=await import('/prototypes/pixel-crypt/board.mjs');
    await pixel.build();
    return {createCamera:pixel.createPixelCamera,solid:pixel.solid,rough:pixel.rough};
  }
  const [scene,three]=await Promise.all([import('./scene.mjs'),import('./board.mjs')]);
  await scene.build(share=>note('Lighting the candles… '+Math.round(share*100)+'%'));
  return {createCamera:three.createCryptCamera,solid:scene.solid,rough:scene.rough};
}

try{
  note('Lighting the candles…');
  const {createCamera,solid,rough}=await board();
  const actors=await encounter();
  const terrain=Object.fromEntries([...[...rough].map(cell=>[cell,'difficult']),...[...solid].map(cell=>[cell,'wall'])].map(([cell,kind])=>[cell.replace(',',':'),kind]));
  registerBoardView(cryptMap.key,{
    opening:true,map:cryptMap,createCamera,
    setup:battle=>Object.assign(battle,{
      actors:structuredClone(actors),terrain:{...terrain},
      wallData:structuredClone(cryptMap.wallData),wallRevision:1,
      sceneReady:true,fogEnabled:true,fogDefaultApplied:true,
    }),
  });
  if(!location.hash||location.hash==='#')history.replaceState(null,'','#game');
  await import(document.querySelector('meta[name=app-entry]').content);
}catch(error){
  note(error.message+' — has fetch-assets.mjs been run?');
  console.error(error);
}
