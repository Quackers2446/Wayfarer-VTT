import assert from 'node:assert/strict';
import {createCombatCues, cueDuration, resolvePace} from '../dist/combat-cues.mjs';
import {createZoneVisuals} from '../dist/zone-visuals.mjs';

console.log('Testing concurrent combat cues and rapid dice execution...');

assert.ok(resolvePace(1).revealAfter == null, 'Solo resolves wait for FX completion');
assert.ok(resolvePace(3).revealAfter != null && resolvePace(3).stagger < resolvePace(1).stagger, 'Backlog shortens stagger and overlaps FX');
assert.ok(resolvePace(6).motionScale === 0 && resolvePace(6).cueScale < resolvePace(2).cueScale, 'Deep backlog zeros motion gate and compresses cues');

// Setup a mock DOM environment
const mockElements = new Set();
class MockElement {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parentElement = null;
    this.style = {
      setProperty: (k, v) => { this.style[k] = v; }
    };
    this.dataset = {};
    this.className = '';
    this.classList = {
      add: name => { this.className += ' ' + name; },
      remove: name => { this.className = this.className.split(' ').filter(token=>token!==name).join(' '); },
    };
    this.offsetWidth = 220;
    this.offsetHeight = 80;
    this.isConnected = true;
    this._listeners = {};
    mockElements.add(this);
  }
  set innerHTML(html) {
    this._html = html;
    if (html.includes('<button')) this.append(new MockElement('button'));
    if (html.includes('<canvas')) this.append(new MockElement('canvas'));
    if (html.includes('class="dice-tallies"')) {
      const el = new MockElement('div');
      el.className = 'dice-tallies';
      this.append(el);
    }
    if (html.includes('class="dice-heading"')) {
      const el = new MockElement('div');
      el.className = 'dice-heading';
      const sm = new MockElement('small');
      const st = new MockElement('strong');
      const dv = new MockElement('div');
      dv.append(sm, st);
      const actions = new MockElement('div');
      actions.className = 'dice-heading-actions';
      const skip = new MockElement('button');
      skip.className = 'dice-skip';
      const reaction = new MockElement('button');
      reaction.className = 'dice-reaction';
      reaction.hidden = true;
      actions.append(skip, reaction);
      el.append(dv, actions);
      this.append(el);
    }
    if (html.includes('class="dice-reaction-panel"')) {
      const el = new MockElement('div');
      el.className = 'dice-reaction-panel';
      el.hidden = true;
      this.append(el);
    }
  }
  get innerHTML() {
    return this._html || '';
  }
  append(...nodes) {
    for (const node of nodes) {
      if (node.parentElement) {
        node.parentElement.removeChild(node);
      }
      node.parentElement = this;
      this.children.push(node);
    }
  }
  remove() {
    if (this.parentElement) {
      this.parentElement.removeChild(this);
    }
  }
  removeChild(node) {
    const idx = this.children.indexOf(node);
    if (idx !== -1) {
      this.children.splice(idx, 1);
      node.parentElement = null;
    }
  }
  replaceChildren(...nodes) {
    while (this.children.length) this.removeChild(this.children[0]);
    this.append(...nodes);
  }
  addEventListener(event, fn) {
    (this._listeners[event] ??= []).push(fn);
  }
  removeEventListener(event, fn) {
    const arr = this._listeners[event];
    if (arr) {
      const idx = arr.indexOf(fn);
      if (idx !== -1) arr.splice(idx, 1);
    }
  }
  dispatchEvent(event) {
    const listeners = this._listeners[event.type] ?? [];
    for (const fn of listeners) fn(event);
  }
  closest(selector) {
    if (selector.startsWith('.') && this.className.includes(selector.slice(1))) return this;
    if (selector.startsWith('#') && this.id === selector.slice(1)) return this;
    return this.parentElement?.closest(selector) ?? null;
  }
  querySelector(selector) {
    if (selector.startsWith('.') && this.className.includes(selector.slice(1))) return this;
    if (this.tagName.toLowerCase() === selector.toLowerCase()) return this;
    for (const child of this.children) {
      const match = child.querySelector(selector);
      if (match) return match;
    }
    return null;
  }
  querySelectorAll(selector) {
    return this.children.filter(c => (selector.startsWith('.') && c.className.includes(selector.slice(1))));
  }
  getBoundingClientRect() {
    return {
      left: 100,
      top: 100,
      right: 900,
      bottom: 700,
      width: 800,
      height: 600
    };
  }
  animate() {
    return {cancel() {}};
  }
  getAnimations() {
    return [];
  }
  setAttribute(k, v) {
    this[k] = v;
  }
  removeAttribute(k) { delete this[k]; }
  play() { this.paused=false; return Promise.resolve(); }
  pause() { this.paused=true; }
  load() {}
}

globalThis.document = {
  createElement: tag => new MockElement(tag),
  body: new MockElement('body'),
  querySelector: () => null
};
globalThis.window = {
  visualViewport: {width: 1200, height: 800, offsetLeft: 0, offsetTop: 0, addEventListener: () => {}},
  addEventListener: () => {}
};
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
globalThis.matchMedia = () => ({matches: false});
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Create cues manager
const combatCues = createCombatCues();

const layer = new MockElement('div');
const frame = new MockElement('div');
const grid = new MockElement('div');
const map = {cols: 20, rows: 20, size: 40, width: 800, height: 800};
const sight = new Set(['5:5', '6:6']);

const viewport = {
  layer,
  frame,
  grid,
  map,
  sight,
  fogEnabled: false,
  feed: new MockElement('div'),
  motion: {remaining: () => 0}
};

{
  const sphere = {id:'sphere',name:'Flaming Sphere',rule:{name:'Flaming Sphere',shape:'movable',radius:0},
    square:{x:5,y:5},cells:['5:5'],expires:60,sceneKey:'floor'};
  const weapon = {id:'weapon',name:'Spiritual Weapon',summonSpell:'phb|spiritual weapon',spectralWeapon:true,summonExpires:60,
    x:6,y:6,sceneKey:'floor',hp:1};
  const view = {...viewport,map:{...map,key:'floor',offsetX:0,offsetY:0},layer:new MockElement('div'),fogEnabled:true,
    battle:{actors:[weapon],spellZones:[sphere],elapsed:0},motion:{positions:new Map()}};
  const loops=createZoneVisuals(()=>view);
  const video=id=>view.layer.children.flatMap(node=>node.children).find(node=>node.dataset.zoneId===id);
  loops.sync(view.battle);
  const sphereVideo=video(sphere.id),weaponVideo=video('summon:weapon');
  assert.ok(sphereVideo.loop && weaponVideo.loop);
  assert.equal(sphereVideo.paused,false);
  assert.match(sphereVideo.parentElement.style.clipPath,/^path\(/);

  const originalLeft=sphereVideo.style.left;
  view.battle.spellZones=[{...sphere,square:{x:7,y:5},cells:['7:5']}];
  view.zoneSight=new Set(['7:5','6:6']);
  loops.sync(view.battle);
  assert.equal(video(sphere.id),sphereVideo,'moving the sphere keeps the same running video');
  assert.notEqual(sphereVideo.style.left,originalLeft);
  view.motion.positions.set(weapon.id,{x:6.3,y:6});
  const weaponLeft=weaponVideo.style.left;
  loops.place();
  assert.notEqual(weaponVideo.style.left,weaponLeft,'the weapon follows the token slide');

  view.zoneSight=new Set(['6:6']);
  loops.place();
  assert.equal(sphereVideo.paused,true,'fog suspends a hidden loop');
  view.zoneSight=new Set(['7:5','6:6']);
  loops.place();
  assert.equal(video(sphere.id),sphereVideo,'returning to sight reuses the clip');
  assert.equal(sphereVideo.paused,false);

  view.battle.spellZones=[];
  loops.sync(view.battle);
  assert.equal(video(sphere.id),undefined,'dropping concentration removes the sphere video');
  view.battle.elapsed=60;
  loops.sync(view.battle);
  assert.equal(video('summon:weapon'),undefined,'summon duration removes the weapon video');
}

// Test 1: Non-dice events reveal immediately and multiple can co-exist
const event1 = {
  id: 1,
  actor: 'hero-1',
  name: 'Hero',
  action: 'Second Wind',
  kind: 'heal',
  x: 5,
  y: 5,
  visible: true,
  messages: ['Healed 12 HP']
};
const event2 = {
  id: 2,
  actor: 'hero-1',
  name: 'Hero',
  action: 'Action Surge',
  kind: 'ability',
  x: 5,
  y: 5,
  visible: true,
  messages: ['Extra action gained']
};

// Initialize scope
combatCues.sync('battle-1', [], viewport);

// Fresh events arriving in battle — backlog stagger overlaps resolves instead of await-complete
combatCues.sync('battle-1', [event1, event2], viewport);
await new Promise(resolve => setTimeout(resolve, 280));

// Both cue elements should be created and in the layer at the same time
const cueElements = layer.children.filter(c => c.className.includes('combat-cue'));
assert.equal(cueElements.length, 2, 'Both non-dice cues appear simultaneously in the layer');

// Action rail: same right-edge column, stacked with distinct tops (no scatter dodge)
assert.equal(
  cueElements[0].style.left,
  cueElements[1].style.left,
  'Action messages share a predictable right-edge rail column'
);
assert.notEqual(
  cueElements[0].style.top,
  cueElements[1].style.top,
  'Action rail stacks cues vertically without overlap'
);
assert.equal(cueElements[0].dataset.layout, 'rail');
assert.equal(cueElements[1].dataset.layout, 'rail');

// Test 2: Dismissing one cue removes only that specific cue
cueElements[0].dispatchEvent({type: 'click', stopPropagation: () => {}, target: {closest: sel => sel === '.cue-dismiss'}});
const remainingCues = layer.children.filter(c => c.className.includes('combat-cue'));
assert.equal(remainingCues.length, 1, 'Dismissing first cue leaves second cue intact');

// Test 3: Cue duration validation
assert.ok(cueDuration({outcome: 'Hit', side: 'party'}) > cueDuration({outcome: 'Hit', side: 'hostile'}));
assert.equal(cueDuration({kind: 'move'}), 0);

// Test 4: Backlog of non-dice events reveals with overlap (not serial await-complete)
const backlog = [];
for (let i = 0; i < 5; i++) {
  backlog.push({
    id: 10 + i,
    actor: 'goblin-' + i,
    name: 'Goblin ' + i,
    action: 'Scimitar',
    kind: 'attack',
    outcome: 'Hit',
    side: 'hostile',
    x: 5,
    y: 5,
    visible: true,
    messages: ['Hit for 4']
  });
}
combatCues.reset();
const backlogLayer = new MockElement('div');
const backlogView = {...viewport, layer: backlogLayer, feed: new MockElement('div')};
combatCues.sync('battle-backlog', [], backlogView);
combatCues.sync('battle-backlog', backlog, backlogView);
await new Promise(resolve => setTimeout(resolve, 220));
const afterBacklog = backlogLayer.children.filter(c => c.className.includes('combat-cue'));
assert.ok(afterBacklog.length >= 2, 'Backlog starts revealing overlapping cues without waiting for each FX to finish');

combatCues.reset();
const pacedStarts=[],pacedImpacts=[];
const pacedView={...viewport,paceMonsters:true,layer:new MockElement('div'),feed:new MockElement('div'),
  onStart:()=>pacedStarts.push(performance.now()),onReveal:()=>pacedImpacts.push(performance.now())};
combatCues.sync('paced-monsters',[],pacedView);
const pacedSettled=new Promise(resolve=>{pacedView.onSettled=resolve;});
combatCues.sync('paced-monsters',backlog.slice(0,2),pacedView);
assert.ok(combatCues.monsterActionsPending);
await pacedSettled;
assert.equal(pacedStarts.length,2);
assert.ok(pacedStarts[1]-pacedStarts[0]>=570,'Different monsters get time between actions');
assert.ok(pacedImpacts[0]-pacedStarts[0]>=150,'The first monster winds up before damage appears');
assert.equal(combatCues.monsterActionsPending,false);

// Each monster walks and then strikes, and the next does not set off until that has played out.
combatCues.reset();
const order=[];
const arrives=new Map(),steps={releaseAll(){},
  release:id=>{order.push('walk '+id);arrives.set(id,performance.now()+200);},
  remaining:id=>Math.max(0,(arrives.get(id)??0)-performance.now())};
const walkView={...viewport,paceMonsters:true,motion:steps,battle:{round:1,actors:[]},layer:new MockElement('div'),feed:new MockElement('div'),
  onStart:event=>order.push('strike '+event.actor)};
combatCues.sync('walking-monsters',[],walkView);
const walked=new Promise(resolve=>{walkView.onSettled=resolve;});
const strikes=backlog.slice(0,2);
const turns=strikes.flatMap((strike,index)=>[
  {id:index*2+1,actor:strike.actor,name:strike.name,side:'hostile',kind:'move',action:'Moved 30 ft',x:strike.x,y:strike.y},
  {...strike,id:index*2+2}]);
const begun=performance.now();
combatCues.sync('walking-monsters',turns,walkView);
assert.ok(combatCues.monsterActionsPending);
await walked;
assert.deepEqual(order,strikes.flatMap(strike=>['walk '+strike.actor,'strike '+strike.actor]));
assert.ok(performance.now()-begun>=1500,'Walks, strikes and the breath between them take turns');
assert.equal(combatCues.monsterActionsPending,false);

combatCues.reset();
const crowdedRolls=backlog.slice(0,4).map(event=>({
  ...event,rolls:[{label:'Attack',total:17,kept:13,breakdown:'13 + 4',dice:[{faces:20,value:13}]}],
}));
const crowdedReveals=[];
const crowdedView={...viewport,layer:new MockElement('div'),feed:new MockElement('div'),onReveal:event=>crowdedReveals.push(event.id)};
combatCues.sync('crowded-rolls',[],crowdedView);
const crowdedSettled=new Promise(resolve=>{crowdedView.onSettled=resolve;});
combatCues.sync('crowded-rolls',crowdedRolls,crowdedView);
assert.equal(document.body.querySelector('.dice-theatre'),null,'A hostile burst uses inline rolls');
await crowdedSettled;
assert.deepEqual(crowdedReveals,crowdedRolls.map(event=>event.id));
for(const line of crowdedView.feed.children[0].children) {
  assert.match(line.children[1].textContent,/13 \+ 4 = 17/);
}

combatCues.reset();
const remoteReveals = [];
const remoteView = {...viewport, layer:new MockElement('div'), feed:new MockElement('div'),
  fullDice:()=>false, onReveal:event=>remoteReveals.push(event.id)};
combatCues.sync('remote-rolls', [], remoteView);
combatCues.ingestChatRoll({id:1, name:'Ally', action:'Check', rolls:crowdedRolls[0].rolls, compactDice:true});
const remoteSettled = new Promise(resolve=>{remoteView.onSettled=resolve;});
combatCues.sync('remote-rolls', [{...crowdedRolls[0], id:1, side:'party',
  visual:{kind:'burst',builtin:'force',url:'',scale:1,duration:480}}], remoteView);
const remoteFeed = remoteView.feed.children[0].children;
assert.deepEqual(remoteFeed.map(line=>line.dataset.event), ['chat:1','1'], 'Chat never consumes a committed combat ID');
assert.match(remoteFeed[1].children[1].textContent, /13 \+ 4 = 17/, 'The ally sees the recorded dice before impact');
assert.equal(document.body.querySelector('.dice-theatre'), null, 'An incoming allied roll uses the compact cue');
assert.deepEqual(remoteReveals,['chat:1'], 'Roll totals are immediate and HP still waits for impact');
await remoteSettled;
assert.deepEqual(remoteReveals,['chat:1',1], 'Both rolls reveal exactly once');

combatCues.reset();
const animatedHits=crowdedRolls.slice(0,2).map(event=>({
  ...event,rolls:[],visual:{kind:'burst',builtin:'force',url:'',scale:1,duration:480},
}));
const animatedReveals=[];
const animatedView={...viewport,layer:new MockElement('div'),feed:new MockElement('div'),onReveal:event=>animatedReveals.push(event.id)};
combatCues.sync('animated-hits',[],animatedView);
const animatedSettled=new Promise(resolve=>{animatedView.onSettled=resolve;});
combatCues.sync('animated-hits',animatedHits,animatedView);
await new Promise(resolve=>setTimeout(resolve,250));
assert.equal(animatedView.layer.children.filter(node=>node.className.includes('spell-video-effect')).length,2);
assert.deepEqual(animatedReveals,[],'Overlapping attacks with visuals hold impact feedback until their clips finish');
await animatedSettled;
assert.deepEqual(animatedReveals,animatedHits.map(event=>event.id));

combatCues.reset();
const finalHitOrder = [];
const finalHitView = {
  ...viewport,
  layer: new MockElement('div'),
  feed: new MockElement('div'),
  onReveal: () => finalHitOrder.push('damage'),
};
combatCues.sync('final-hit', [], finalHitView);
const damageSettled = new Promise(resolve => {
  finalHitView.onSettled = () => {
    finalHitOrder.push('settled');
    resolve();
  };
});
combatCues.sync('final-hit', [{
  ...backlog[0],
  impacts: [{actor: 'victim', x: 5, y: 5, type: 'slashing', amount: 6}],
}], finalHitView);
assert.deepEqual(finalHitOrder, ['damage']);
assert.ok(finalHitView.layer.children.some(node => node.className === 'damage-effect'));
await damageSettled;
assert.deepEqual(finalHitOrder, ['damage', 'settled']);
assert.ok(!finalHitView.layer.children.some(node => node.className === 'damage-effect'));

console.log('Concurrent cues and anti-overlap tests passed successfully!');
