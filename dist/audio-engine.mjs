import {escape} from './format.mjs';
import {subscribeActionEvents} from './action-events.mjs';
import {DRIFTWOOD} from './hub-expeditions.mjs';
import {isWild} from './wild-areas.mjs';
import {FOLEY_CLIPS} from './foley.mjs';

const storageKey='wayfarer-audio-v1';
const defaults={master:.7,sfx:.45,music:.35,voice:1,muted:false};
const allowed=new Set(['dice-a','dice-b','dice-c','swing','hit','parry','critical','arcane','flame','frost','thunder','door','lock','coins','turn','card','chip','wheel',...FOLEY_CLIPS]);
const channels=['master','sfx','music','voice'];
const titles={master:'Master',sfx:'SFX',music:'Music',voice:'Voice'};
const tabletopAudio=(file,title)=>Object.freeze({
  file,title,author:'Tim / Tabletop Audio',source:'https://tabletopaudio.com/',
  license:'CC BY-NC-ND 4.0',licenseUrl:'https://creativecommons.org/licenses/by-nc-nd/4.0/',
});
const incompetech=(file,title,isrc)=>Object.freeze({
  file,title,author:'Kevin MacLeod (incompetech.com)',
  source:'https://incompetech.com/music/royalty-free/index.html?isrc='+isrc,
  license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',
});
export const BIOME_SOUNDTRACKS=Object.freeze({
  keep:tabletopAudio('delve-keep.mp3','Barovian Castle'),
  underdark:tabletopAudio('delve-underdark.mp3','The Underdark'),
  forge:tabletopAudio('delve-forge.mp3','Forge of Fury'),
  frost:incompetech('delve-frost.mp3','Night Vigil','USUAN1900047'),
  // The Hollows borrow the Underdark's quiet and the Reach's battle until they have music of their own.
  crystal:incompetech('delve-frost.mp3','Night Vigil','USUAN1900047'),
});
const BIOME_COMBAT=Object.freeze({
  keep:incompetech('delve-keep-combat.mp3','Clash Defiant','USUAN1600003'),
  underdark:incompetech('delve-underdark-combat.mp3','The Descent','USUAN1200094'),
  forge:incompetech('delve-forge-combat.mp3','Volatile Reaction','USUAN1400039'),
  frost:incompetech('delve-frost-combat.mp3','Five Armies','USUAN1100875'),
  crystal:incompetech('delve-underdark-combat.mp3','The Descent','USUAN1200094'),
});
const UNDERMOUNTAIN=incompetech('undermountain-ambient.mp3','Darkest Child','USUAN1100783');
const UNDERMOUNTAIN_COMBAT=incompetech('undermountain-combat.mp3','Crusade','USUAN1100884');
const DRIFTWOOD_MUSIC=incompetech('driftwood-tavern.mp3','Folk Round','USUAN1100357');
const YAWNING_PORTAL_MUSIC=incompetech('yawning-portal.mp3','The Britons','USUAN2600004');
const ninja=(file,title)=>Object.freeze({
  file,title,author:'Pixel-boy and AAA (Ninja Adventure)',source:'https://pixel-boy.itch.io/ninja-adventure-asset-pack',
  license:'CC0-1.0',licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/',
});
const VALE_MUSIC=ninja('wilds-vale.mp3','Vale');
const VALE_LAKE=ninja('wilds-lake.mp3','Lake');
const VALE_FIGHT=ninja('wilds-fight.mp3','Fight');
const ANEIRIN=incompetech('aneirin.mp3','Sardana','USUAN1400055');

/** The listener's current scene and initiative determine their local music. */
export function sceneSoundtrack(map,battle,listener,{onWater=false}={}){
  // The vale: its own tune on land, another out on the lake, and drums when something comes at you.
  if(map?.module==='YPHub'&&isWild(map)){
    if(onWater)return VALE_LAKE;
    return battle?.round&&listener&&battle.order?.includes(listener.id)?VALE_FIGHT:VALE_MUSIC;
  }
  if(map?.module==='YPHub')return map.key===DRIFTWOOD?DRIFTWOOD_MUSIC:YAWNING_PORTAL_MUSIC;
  const order=battle?.order??[];
  const fighting=battle?.round&&(listener?order.includes(listener.id):battle.actors?.some(actor=>
    actor.side==='party'&&(!actor.sceneKey||actor.sceneKey===map?.key)&&order.includes(actor.id)));
  if(map?.module==='WDMM')return fighting?UNDERMOUNTAIN_COMBAT:UNDERMOUNTAIN;
  if(map?.module==='Delve'){
    const theme=map.pixel?.theme;
    if(Object.hasOwn(BIOME_SOUNDTRACKS,theme))return fighting?BIOME_COMBAT[theme]:BIOME_SOUNDTRACKS[theme];
  }
  return null;
}
const clamp=value=>Math.max(0,Math.min(1,value));
let settings={...defaults};
try {
  const saved=JSON.parse(globalThis.localStorage?.getItem(storageKey));
  for(const channel of channels)if(Number.isFinite(saved?.[channel]))settings[channel]=clamp(saved[channel]);
  if(typeof saved?.muted==='boolean')settings.muted=saved.muted;
} catch {}
const listeners=new Set();
export const voiceVolume=()=>settings.muted?0:settings.master*settings.voice;
export const musicVolume=()=>settings.muted?0:clamp(settings.master*settings.music);
export function subscribeVolume(callback){listeners.add(callback);return ()=>listeners.delete(callback);}
let context,master,sfx;
const buffers=new Map();
let voices=0,lastClatter=0,clatters=0,lastDie=0;
let lastFootstep=-Infinity;
const lastPlayed=new Map();
let musicTrack=null,musicAudio=null,musicDesired=false,musicFade=0;
let sceneTrack=null,musicScope=null;
const musicPositions=new Map();
export const soundtrackInfo=()=>musicTrack;

function creditMarkup(track=musicTrack){
  if(!track)return '';
  const license=track.licenseUrl?`<a href="${escape(track.licenseUrl)}" target="_blank" rel="noopener">${escape(track.license)}</a>`:escape(track.license);
  return `<p class="audio-credit" data-audio-credit>Music: <strong>${escape(track.title)}</strong> · <a href="${escape(track.source)}" target="_blank" rel="noopener">${escape(track.author)}</a> · ${license}</p>`;
}
function refreshCreditNodes(){
  if(!globalThis.document)return;
  for(const host of document.querySelectorAll('.audio-controls')){
    const existing=host.querySelector('[data-audio-credit]');
    if(musicTrack){
      if(existing)existing.outerHTML=creditMarkup();
      else host.querySelector('[data-audio-credits]').insertAdjacentHTML('beforebegin',creditMarkup());
    }else existing?.remove();
  }
}
function stopMusicAudio(el=musicAudio){
  if(musicFade){cancelAnimationFrame(musicFade);musicFade=0;}
  if(!el)return;
  el.onended=el.onerror=null;
  try{el.pause?.();}catch{}
  try{
    if(el.removeAttribute){el.removeAttribute('src');el.load();}
    else el.src='';
  }catch{}
}
function syncMusicPlayback({ramp=false}={}){
  const el=musicAudio;
  if(!el)return;
  const target=musicVolume();
  if(target<=0){
    if(musicFade){cancelAnimationFrame(musicFade);musicFade=0;}
    el.volume=0;
    musicDesired=false;
    try{el.pause?.();}catch{}
    return;
  }
  if(ramp&&typeof requestAnimationFrame==='function'){
    if(musicFade)cancelAnimationFrame(musicFade);
    const started=performance.now(),duration=900;
    el.volume=0;
    const step=now=>{
      if(musicAudio!==el){musicFade=0;return;}
      const currentTarget=musicVolume();
      const progress=Math.min(1,Math.max(0,(now-started)/duration));
      el.volume=currentTarget*progress;
      if(progress<1&&currentTarget>0)musicFade=requestAnimationFrame(step);
      else musicFade=0;
    };
    musicFade=requestAnimationFrame(step);
  }else{
    if(musicFade){cancelAnimationFrame(musicFade);musicFade=0;}
    el.volume=target;
  }
  if(el.paused){
    musicDesired=true;
    try{
      const attempt=el.play?.();
      if(attempt?.then)attempt.then(()=>{if(musicAudio===el)musicDesired=false;},()=>{});
      else musicDesired=false;
    }catch{}
  }
}
export function setSoundtrack(biomeOrTrack,scope=null){
  const next=typeof biomeOrTrack==='string'?BIOME_SOUNDTRACKS[biomeOrTrack]??null:biomeOrTrack??null;
  const sameScope=musicScope===scope;
  if(sameScope&&next?.file===sceneTrack?.file)return;
  sceneTrack=next;musicScope=scope;
  switchMusic(next,{remember:sameScope&&Boolean(next)});
}
function switchMusic(next,{once=false,remember=true}={}){
  if(!remember)musicPositions.clear();
  else if(musicAudio?.loop&&musicAudio.currentTime>0)musicPositions.set(musicTrack.file,musicAudio.currentTime);
  musicTrack=next;
  stopMusicAudio(musicAudio);
  musicAudio=null;
  musicDesired=false;
  refreshCreditNodes();
  if(!next||typeof globalThis.Audio!=='function')return;
  const el=new globalThis.Audio(new URL('assets/audio/'+next.file,import.meta.url).href);
  el.loop=!once;
  el.preload='auto';
  el.volume=0;
  if(once){
    const finish=()=>{if(musicAudio===el)switchMusic(sceneTrack);};
    el.onended=finish;
    el.onerror=finish;
  }else if(musicPositions.has(next.file)){
    el.currentTime=musicPositions.get(next.file);
  }
  musicAudio=el;
  syncMusicPlayback({ramp:true});
}
export function playAneirin(){
  if(sceneTrack===DRIFTWOOD_MUSIC)switchMusic(ANEIRIN,{once:true});
}

function updateGains(){
  syncMusicPlayback();
  if(!context)return;
  master.gain.setTargetAtTime(settings.muted?0:settings.master,context.currentTime,.025);
  sfx.gain.setTargetAtTime(settings.sfx,context.currentTime,.025);
}
export function setAudioVolume(channel,value){
  if(channel==='muted')settings.muted=Boolean(value);
  else if(channels.includes(channel)&&Number.isFinite(value))settings[channel]=clamp(value);
  else return;
  try{localStorage.setItem(storageKey,JSON.stringify(settings));}catch{}
  updateGains();
  for(const listener of listeners)listener();
}

export function audioControls(){
  return `<div class="audio-controls"><label><input type="checkbox" data-audio-channel="muted"${settings.muted?' checked':''}> Mute all audio</label>${
    channels.map(channel=>`<label><span>${escape(titles[channel])}</span><input type="range" min="0" max="100" value="${Math.round(settings[channel]*100)}" data-audio-channel="${channel}"></label>`).join('')
  }${creditMarkup()}<p class="audio-credit" data-audio-credits><a href="/assets/audio/credits.json" target="_blank" rel="noopener">Audio credits</a></p></div>`;
}
function buffer(name){
  if(!buffers.has(name))buffers.set(name,fetch(new URL('assets/audio/'+name+'.wav',import.meta.url))
    .then(response=>{if(!response.ok)throw Error('Audio unavailable.');return response.arrayBuffer();})
    .then(data=>context.decodeAudioData(data)).catch(()=>{buffers.delete(name);return null;}));
  return buffers.get(name);
}
async function unlock(){
  if(!context){
    const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)return;
    context=new Audio();
    master=context.createGain();sfx=context.createGain();
    master.connect(context.destination);sfx.connect(master);
    updateGains();
    // Decode up front so the first cue of each kind lands on its action, not after a download.
    for(const name of allowed)void buffer(name);
  }
  try{
    if(context.state!=='running')await context.resume();
  }catch{}
}
export async function playSound(name,{volume=1,rate=1}={}){
  if(!context||context.state!=='running'||settings.muted||!settings.master||!settings.sfx||voices>=6||!allowed.has(name))return;
  // Several creatures resolving at once get one cue, not a stack of the same one.
  const now=performance.now();
  if(name.startsWith('step-')){
    if(voices>=3||now-lastFootstep<120)return;
    lastFootstep=now;
  }
  if(!name.startsWith('dice-')&&name!=='card'&&name!=='chip'&&now-(lastPlayed.get(name)??-Infinity)<220)return;
  lastPlayed.set(name,now);
  voices++;
  try{
    const clip=await buffer(name);
    if(!clip||context.state!=='running'||settings.muted)return;
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=clip;source.playbackRate.value=rate;gain.gain.value=volume;
    source.connect(gain).connect(sfx);
    playing.add({name,source});
    await new Promise(resolve=>{source.onended=resolve;source.start();});
    for(const entry of playing)if(entry.source===source)playing.delete(entry);
    source.disconnect();gain.disconnect();
  }finally{voices--;}
}
const playing=new Set();
/** Cut a long cue short, such as the roulette wheel when its table is closed. */
export function stopSound(name){
  for(const entry of playing)if(entry.name===name){try{entry.source.stop();}catch{}playing.delete(entry);}
}

// One distinct click per bounce, loud on the throw and softer as the dice settle.
// Simultaneous hits merge into one so a handful of dice never turns into a rattle.
export function playDiceClatter({faces,speed}){
  const now=performance.now(),quiet=now-lastClatter;
  if(speed<1.2||quiet<45)return;
  if(quiet>600)clatters=0;
  if(clatters>=10)return;
  clatters++;
  lastClatter=now;
  lastDie=(lastDie+1+Math.floor(Math.random()*2))%3;
  void playSound('dice-'+'abc'[lastDie],{rate:1.1-faces*.007+(Math.random()-.5)*.08,volume:Math.min(1,.15+speed/11)});
}

export function actionSounds(event,phase){
  if(phase==='start'&&event.kind==='attack')return ['swing'];
  if(phase!=='reveal')return [];
  if(event.kind==='attack')return [/critical/i.test(event.outcome??'')?'critical':/miss|block|parry/i.test(event.outcome??'')?'parry':'hit'];
  if(event.kind==='spell'){
    const type=event.type??event.impacts?.find(impact=>impact.type)?.type;
    return [({fire:'flame',cold:'frost',thunder:'thunder',lightning:'thunder',necromancy:'frost',N:'frost',evocation:'flame',V:'flame',abjuration:'arcane',A:'arcane',T:'arcane'})[type??event.school]??'arcane'];
  }
  return ({lockpick:['lock'],loot:['coins'],trade:['coins']})[event.kind]??[];
}
subscribeActionEvents((event,phase)=>{
  for(const sound of actionSounds(event,phase))void playSound(sound);
});
if(globalThis.document){
  for(const type of ['pointerdown','keydown'])document.addEventListener(type,()=>{
    if(!context||context.state==='suspended')void unlock();
    if(musicDesired&&musicAudio?.paused&&musicVolume()>0)syncMusicPlayback();
  },{passive:true,capture:true});
  document.addEventListener('input',event=>{
    const channel=event.target.dataset?.audioChannel;
    if(!channel)return;
    setAudioVolume(channel,channel==='muted'?event.target.checked:Number(event.target.value)/100);
    for(const input of document.querySelectorAll('[data-audio-channel="'+channel+'"]')){
      if(input===event.target)continue;
      if(channel==='muted')input.checked=event.target.checked;
      else input.value=event.target.value;
    }
  });
}
