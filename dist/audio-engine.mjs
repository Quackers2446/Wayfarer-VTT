import {escape} from './format.mjs';
import {subscribeActionEvents} from './action-events.mjs';

const storageKey='wayfarer-audio-v1';
const defaults={master:.7,sfx:.45,voice:1,muted:false};
const allowed=new Set(['dice-a','dice-b','dice-c','swing','hit','parry','critical','arcane','flame','frost','thunder','door','lock','coins','turn','card','chip','wheel']);
const channels=['master','sfx','voice'];
const titles={master:'Master',sfx:'SFX',voice:'Voice'};
const clamp=value=>Math.max(0,Math.min(1,value));
let settings={...defaults};
try {
  const saved=JSON.parse(globalThis.localStorage?.getItem(storageKey));
  for(const channel of channels)if(Number.isFinite(saved?.[channel]))settings[channel]=clamp(saved[channel]);
  if(typeof saved?.muted==='boolean')settings.muted=saved.muted;
} catch {}
const listeners=new Set();
export const voiceVolume=()=>settings.muted?0:settings.master*settings.voice;
export function subscribeVolume(callback){listeners.add(callback);return ()=>listeners.delete(callback);}
let context,master,sfx;
const buffers=new Map();
let voices=0,lastClatter=0,clatters=0,lastDie=0;
const lastPlayed=new Map();

function updateGains(){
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
  }</div>`;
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

let tune=null;
/** Play something made on the spot (`render` returns an AudioBuffer). One at a time; obeys mute. */
export async function playTune(render,{volume=1}={}){
  await unlock();
  if(!context||context.state!=='running'||settings.muted||!settings.master||!settings.sfx)return;
  tune?.stop();
  const source=context.createBufferSource(),gain=context.createGain();
  source.buffer=render(context);gain.gain.value=volume;
  source.connect(gain).connect(sfx);
  source.onended=()=>{source.disconnect();gain.disconnect();if(tune===source)tune=null;};
  tune=source;source.start();
}
export const stopTune=()=>tune?.stop();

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
  return ({door:['door'],lockpick:['lock'],loot:['coins'],trade:['coins']})[event.kind]??[];
}
subscribeActionEvents((event,phase)=>{
  for(const sound of actionSounds(event,phase))void playSound(sound);
});
if(globalThis.document){
  for(const type of ['pointerdown','keydown'])document.addEventListener(type,()=>{if(!context||context.state==='suspended')void unlock();},{passive:true,capture:true});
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
