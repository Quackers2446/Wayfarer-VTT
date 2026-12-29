import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {THEMES} from '../dist/delve.mjs';
import {doorCue, doorFoley, foleyLevel, FOLEY_CLIPS} from '../dist/foley.mjs';
import {
  BIOME_SOUNDTRACKS, audioControls, musicVolume, playAneirin, sceneSoundtrack, setAudioVolume, setSoundtrack, soundtrackInfo
} from '../dist/audio-engine.mjs';

const credits = JSON.parse(await readFile(new URL('../dist/assets/audio/credits.json', import.meta.url), 'utf8'));
const nonCommercialDoc = await readFile(new URL('../NONCOMMERCIAL_ASSETS.md', import.meta.url), 'utf8');

for (const name of FOLEY_CLIPS) {
  const file = 'assets/audio/' + name + '.wav';
  const credit = credits.clips.find(entry=>entry.file===file);
  assert.ok(credit?.licenseUrl, file);
  const bytes = await readFile(new URL('../dist/' + file, import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),credit.sha256);
}
const closed = {id:'oak',state:'closed'};
const stone = {id:'secret-door',state:'secret'};
const foleyMap = {key:'foley',wallData:{doors:[stone]}};
assert.equal(doorCue(doorFoley(foleyMap,closed,true)), 'door-wood-open');
assert.equal(doorCue(doorFoley(foleyMap,closed,false)), 'door-wood-close');
assert.equal(doorCue(doorFoley(foleyMap,closed,true,true)), 'door-quiet');
assert.equal(doorCue(doorFoley(foleyMap,{...stone,state:'open'},false)), 'door-stone');
assert.equal(doorCue(doorFoley(foleyMap,{id:'gate',label:'Iron gate'},true)), 'door-metal');
assert.equal(foleyLevel({x:1,y:1},{x:1,y:1},6),1);
assert.equal(foleyLevel({x:1,y:1},{x:4,y:1},6),.25);
assert.equal(foleyLevel({x:1,y:1},{x:7,y:1},6),0);

for (const themeId of Object.keys(THEMES)) {
  const track = BIOME_SOUNDTRACKS[themeId];
  // The Frozen Reach and the Crystal Hollows play recordings that are free to use commercially.
  const openSky = themeId === 'frost' || themeId === 'crystal';
  assert.ok(track, `Delve biome "${themeId}" has a soundtrack entry`);
  const relFile = 'assets/audio/' + track.file;
  const credit = credits.clips.find(entry => entry.file === relFile);
  assert.ok(credit, `credits.json includes ${relFile}`);
  // The older floors use non-commercial recordings, tracked for removal; the newer ones are CC BY.
  assert.equal(credit.license, openSky ? 'CC-BY-4.0' : 'CC-BY-NC-ND-4.0');
  assert.equal(Boolean(credit.nonCommercial), !openSky);
  const bytes = await readFile(new URL('../dist/' + relFile, import.meta.url));
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  assert.equal(sha256, credit.sha256, `${relFile} sha256 matches credits.json`);
  if (!credit.nonCommercial) continue;
  assert.ok(nonCommercialDoc.includes(relFile), `NONCOMMERCIAL_ASSETS.md documents ${relFile}`);
  assert.ok(nonCommercialDoc.includes(sha256), `NONCOMMERCIAL_ASSETS.md records sha256 for ${relFile}`);
}

const hero = {id:'hero',side:'party'};
const fighting = {actors:[hero],round:1,order:[hero.id]};
const exploring = {actors:[hero],round:0,order:[]};
const driftwood = {module:'YPHub',key:'driftwood-tavern'};
const portal = {module:'YPHub',key:'/assets/yawning-portal/1st-floor.webp'};
const undermountain = {module:'WDMM',key:'dungeon-level'};
const trackFiles = new Set();
for (const theme of Object.keys(THEMES)) {
  const map = {module:'Delve',key:'delve:'+theme,pixel:{theme}};
  assert.equal(sceneSoundtrack(map,exploring,hero),BIOME_SOUNDTRACKS[theme]);
  assert.equal(sceneSoundtrack(map,fighting,{id:'scout'}),BIOME_SOUNDTRACKS[theme]);
  // The Crystal Hollows has no recordings of its own yet: it borrows two of the freely licensed ones.
  assert.equal(sceneSoundtrack(map,fighting,hero).file,`delve-${theme==='crystal'?'underdark':theme}-combat.mp3`);
  trackFiles.add(sceneSoundtrack(map,fighting,hero).file);
}
assert.equal(sceneSoundtrack(undermountain,exploring,hero).file,'undermountain-ambient.mp3');
assert.equal(sceneSoundtrack(undermountain,fighting,hero).file,'undermountain-combat.mp3');
assert.equal(sceneSoundtrack(undermountain,fighting).file,'undermountain-combat.mp3','spectators hear local initiative');
assert.equal(sceneSoundtrack(undermountain,{...fighting,actors:[{...hero,sceneKey:driftwood.key}]}).file,'undermountain-ambient.mp3');
assert.equal(sceneSoundtrack({module:'LMoP'},fighting,hero),null);
assert.notEqual(sceneSoundtrack(driftwood,fighting),sceneSoundtrack(portal,fighting));
assert.equal(sceneSoundtrack(portal,fighting),sceneSoundtrack({...portal,key:'/assets/yawning-portal/roof.webp'},fighting));
for (const track of [sceneSoundtrack(undermountain,exploring),sceneSoundtrack(undermountain,fighting),
  sceneSoundtrack(driftwood),sceneSoundtrack(portal)]) trackFiles.add(track.file);
trackFiles.add('aneirin.mp3');
assert.equal(trackFiles.size,9);
for (const file of trackFiles) {
  const relFile = 'assets/audio/' + file;
  const credit = credits.clips.find(entry=>entry.file===relFile);
  assert.equal(credit?.license,'CC-BY-4.0');
  assert.ok(credit.licenseUrl);
  const bytes = await readFile(new URL('../dist/' + relFile, import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),credit.sha256);
}

const created = [];
globalThis.Audio = class MockAudio {
  constructor(src) {
    this.src = src;
    this.loop = false;
    this.preload = '';
    this.volume = 1;
    this.currentTime = 0;
    this.paused = true;
    this.playCount = 0;
    this.pauseCount = 0;
    created.push(this);
  }
  play() {
    this.paused = false;
    this.playCount++;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.pauseCount++;
  }
};

try {
  setAudioVolume('muted', false);
  setAudioVolume('master', 0.8);
  setAudioVolume('music', 0.5);
  assert.ok(Math.abs(musicVolume() - 0.4) < 1e-6);

  setSoundtrack('underdark');
  assert.equal(soundtrackInfo()?.title, 'The Underdark');
  assert.equal(created.length, 1);
  assert.equal(created[0].loop, true);
  assert.equal(created[0].paused, false);
  assert.match(created[0].src, /delve-underdark\.mp3$/);
  assert.match(audioControls(), /The Underdark/);
  assert.match(audioControls(), /Tabletop Audio/);
  assert.match(audioControls(), /data-audio-channel="music"/);

  setSoundtrack('underdark');
  assert.equal(created.length, 1, 'Setting the same biome does not recreate the audio stream');

  setAudioVolume('muted', true);
  assert.equal(musicVolume(), 0);
  assert.equal(created[0].paused, true, 'Muting pauses active soundtrack');

  setAudioVolume('muted', false);
  assert.equal(created[0].paused, false, 'Unmuting resumes active soundtrack');

  setSoundtrack('forge');
  assert.equal(created.length, 2);
  assert.equal(created[0].paused, true, 'Previous biome soundtrack stops on switch');
  assert.equal(created[1].paused, false);
  assert.equal(soundtrackInfo()?.title, 'Forge of Fury');

  setSoundtrack(null);
  assert.equal(soundtrackInfo(), null);
  assert.equal(created[1].paused, true, 'Leaving delve stops the soundtrack');
  assert.doesNotMatch(audioControls(), /data-audio-credit\b/);

  const delve = {module:'Delve',pixel:{theme:'forge'}};
  const forgeAmbient = sceneSoundtrack(delve,exploring,hero);
  const forgeCombat = sceneSoundtrack(delve,fighting,hero);
  setSoundtrack(forgeAmbient,'room-a');
  created.at(-1).currentTime = 24;
  setSoundtrack(forgeCombat,'room-a');
  assert.equal(created.at(-2).paused,true);
  assert.equal(soundtrackInfo(),forgeCombat);
  setSoundtrack(forgeAmbient,'room-a');
  assert.equal(created.at(-1).currentTime,24,'ambience resumes after initiative ends');
  setSoundtrack(forgeAmbient,'room-b');
  assert.equal(created.at(-1).currentTime,0,'a new table starts fresh');

  const driftwoodTrack = sceneSoundtrack(driftwood);
  const portalTrack = sceneSoundtrack(portal);
  setSoundtrack(driftwoodTrack,'room-b');
  created.at(-1).currentTime = 12;
  playAneirin();
  const bard = created.at(-1);
  assert.match(bard.src,/aneirin\.mp3$/);
  assert.equal(bard.loop,false);
  assert.equal(created.at(-2).paused,true);
  setSoundtrack(driftwoodTrack,'room-b');
  assert.equal(created.at(-1),bard,'a same-scene redraw leaves the performance playing');
  bard.onended();
  assert.equal(soundtrackInfo(),driftwoodTrack);
  assert.equal(created.at(-1).currentTime,12);
  playAneirin();
  created.at(-1).onerror();
  assert.equal(soundtrackInfo(),driftwoodTrack,'a missing recording falls back to the tavern');
  playAneirin();
  const departedBard = created.at(-1);
  const obsoleteFinish = departedBard.onended;
  setSoundtrack(portalTrack,'room-b');
  obsoleteFinish();
  assert.equal(departedBard.paused,true);
  assert.equal(soundtrackInfo(),portalTrack,'leaving the tavern cancels the performance');
} finally {
  setSoundtrack(null);
  delete globalThis.Audio;
}

console.log('Scene and initiative soundtracks, Aneirin’s performance, mute and volume controls, and audio credits verified.');
