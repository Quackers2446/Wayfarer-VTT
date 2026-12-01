import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gameScreen } from '../dist/game-screen.mjs';
import { newBattle } from '../dist/combat.mjs';
import { trainingActors, trainingMap } from '../dist/encounters.mjs';

const battle = { ...newBattle(), actors: trainingActors() };
const base = {
  map: trainingMap, battle, roomName: 'Prompt QA', saveStatus: 'Saved',
  selected: battle.actors[0], party: battle.actors.filter(actor => actor.side === 'party'),
  category: 'move', actions: '', tacticalTools: '', status: '', logOpen: false,
  eventLogMode: 'compact', eventLogPlacement: 'separate', toolsOpen: false, storyOpen: false,
  storyContent: '', canAct: true, controllers: {}, controller: 'qa-player', hotbar: '',
  resourceControls: '', destination: '', adventureName: '', hasToken: true, tableOpen: false,
  tableContent: '', shared: false, visibleInitiative: null,
};

const rescue = gameScreen({
  ...base, rescueAvailable: true, hubActions: [], actionPanelOpen: true,
  hubActionsOpen: true, nearbyActions: 1,
});
assert.match(rescue, /Free Sildar/);
assert.match(rescue, /data-play="hub-actions-hide"/, 'rescue-only prompts can be dismissed');

const hidden = gameScreen({
  ...base, rescueAvailable: false, hubActions: [], actionPanelOpen: false,
  hubActionsOpen: false, nearbyActions: 1,
});
assert.doesNotMatch(hidden, /Free Sildar/, 'a hidden rescue prompt must not render over a flyout');
assert.doesNotMatch(hidden, /hub-action-stack/);
assert.match(hidden, /data-play="hub-actions-open"/, 'hidden prompts leave a Nearby control');

const story = gameScreen({
  ...base, rescueAvailable: false, hubActions: [{ id: 'talk-rook', label: 'Talk to Rook Vell' }],
  actionPanelOpen: true, hubActionsOpen: true, nearbyActions: 1,
});
assert.match(story, /Talk to Rook Vell/);
assert.match(story, /data-play="hub-actions-hide"/);

const play = await readFile(new URL('../dist/play.mjs', import.meta.url), 'utf8');
assert.match(
  play,
  /if \(!quietError\) status = "Another player acted first\. Review the board and try again\.";/,
  'background claim conflicts must not surface a status message'
);
assert.match(
  play,
  /rescueAvailable: rescuePrompt,/,
  'the rescue prompt must follow the nearby hide/flyout state'
);

console.log('Rescue and story prompts share the Nearby dismiss/hide state; background conflicts stay quiet.');
