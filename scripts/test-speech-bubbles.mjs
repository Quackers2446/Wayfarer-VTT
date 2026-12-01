import assert from 'node:assert/strict';
import {createSpeechBubbles, spokenLines} from '../dist/speech-bubbles.mjs';

assert.deepEqual(
  spokenLines([
    'Durnan polishes a mug and sizes you up.',
    '"Party went missing on the Triboar Trail."',
  ]),
  ['Party went missing on the Triboar Trail.']
);
assert.deepEqual(
  spokenLines(['Durnan nods. "You look like you\'ve earned a drink."']),
  ['You look like you\'ve earned a drink.']
);
assert.deepEqual(spokenLines(['No quotes here, just narration.']), ['No quotes here, just narration.']);
assert.deepEqual(spokenLines([]), []);

// Bubbles behind walls / fog must not play for unobservable NPCs.
globalThis.matchMedia = () => ({matches: true, addEventListener() {}, removeEventListener() {}});
globalThis.document = {
  body: {append() {}},
  createElement() {
    return {
      className: '', dataset: {}, style: {}, hidden: false, innerHTML: '',
      classList: {add() {}, remove() {}, toggle() {}},
      querySelector() { return {textContent: ''}; },
      setAttribute() {}, remove() {}, offsetWidth: 40, offsetHeight: 20,
    };
  },
};
const bubbles = createSpeechBubbles();
const npc = {id: 'mira', name: 'Mira', side: 'neutral', x: 2, y: 2};
const map = {width: 100, height: 100, cols: 10, rows: 10, size: 10, offsetX: 0, offsetY: 0, cellWidth: 10, cellHeight: 10};
bubbles.sync({battle: {actors: [npc]}, map, surface: null, canShow: () => false});
assert.equal(await bubbles.say('mira', ['"Hello!"'], {name: 'Mira'}), false, 'hidden NPC speech is suppressed');
bubbles.destroy();

console.log('Speech bubble line picking: quoted dialogue preferred, narration fallback verified; LOS gate verified.');
