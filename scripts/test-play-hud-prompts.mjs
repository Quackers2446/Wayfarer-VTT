import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gameScreen } from '../dist/game-screen.mjs';
import { addCondition, newBattle, removeCondition } from '../dist/combat.mjs';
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

assert.match(gameScreen({...base,shared:true}), /game-claim-cta/, 'players can still claim a party character');
const hostile = battle.actors.find(actor => actor.side === 'hostile');
assert.doesNotMatch(gameScreen({...base,shared:true,selected:hostile}), /game-claim-cta/,
  'hostiles selected during a reaction never get a character claim control');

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

const hiding=addCondition(battle,base.selected,'Hidden',60,{stealth:20,hideFeet:35,hideScene:trainingMap.key});
assert.match(gameScreen(base),/Hidden · 35 ft left/);
removeCondition(base.selected,hiding);
assert.doesNotMatch(gameScreen(base),/Hidden · \d+ ft left/);

const play = await readFile(new URL('../dist/play.mjs', import.meta.url), 'utf8');
assert.match(
  play,
  /if \(!quietError\) status = result\.message \|\| "Another player acted first\. Review the board and try again\.";/,
  'background claim conflicts must not surface a status message'
);
assert.match(
  play,
  /JSON\.stringify\(actor\) === actorBefore && turnBudgetStamp\(battle, actor\) === budgetBefore;\s*\};/,
  'a rebased shared action re-runs when the actor is unchanged'
);
assert.doesNotMatch(
  play,
  /canControl\(actor\) && canTakeTurn\(battle, actor\) && !battle\.movement/,
  'free world actions rebase outside initiative instead of failing with a conflict'
);
assert.match(
  play,
  /rescueAvailable: rescuePrompt,/,
  'the rescue prompt must follow the nearby hide/flyout state'
);
assert.match(play, /function syncPartyRailClearance\(\)/, 'the status text follows the party rail clearance');
assert.match(play, /classList\.toggle\("game-meta-clear-party"/, 'only a rail that reaches the status band shifts it');
assert.match(play, /function redraw\(\{ soft = false \} = \{\}\)/, 'redraw has a soft mode');
assert.match(play, /redraw\(\{ soft: true \}\)/, 'remote updates use soft rendering');
assert.match(play, /function scheduleSoftRedraw\(\)/, 'routine remote updates coalesce into one animation frame');
assert.match(play, /cancelAnimationFrame\(softRedrawFrame\)/, 'a full redraw cancels a pending soft frame');
assert.match(play, /if \(boardPaintFrame \|\| softRedrawFrame\) return;/, 'a board-only paint yields to a pending soft redraw');
assert.match(play, /if \(boardPaintFrame\) \{\s*cancelAnimationFrame\(boardPaintFrame\);\s*boardPaintFrame = 0;\s*\}/, 'a soft redraw cancels the board-only frame it supersedes');
assert.doesNotMatch(play, /scheduleBoardPaint\(\);\s*scheduleSoftRedraw\(\);/, 'an in-flight snapshot does not queue a board paint and a soft redraw together');
assert.match(play, /if \(root\(\) && context\?\.game\) redraw\(\{ soft: true \}\);/, 'damage reveals use soft rendering');
assert.match(play, /applyTableState\(connection, snapshot, \{ remote: true \}\)/, 'remote updates are marked as such');
assert.match(play, /patchGameScreen\(element, template\.content\)/, 'soft renders patch the mounted screen');
assert.match(play, /if \(!flushPendingTableState\(table\)\) renderDeferredChrome\(table\);/, 'gesture end flushes pending remote state or deferred chrome');
assert.doesNotMatch(play, /schedulePendingTableFlush/, 'the 40 ms pending-flush retry timer is gone');
assert.match(play, /if \(!remote \|\|/, 'remote updates preserve an unrelated local preview');
assert.match(play, /ackRevision > connection\.revision \+ 1/, 'a receipt ack beyond the local base recovers the committed snapshot');
assert.match(play, /renderedTableId = table\?\.id \?\? ""/, 'soft renders track the active table');
assert.match(play, /createMoveCommand/, 'shared moves send an immutable command intent');
assert.match(play, /connection\.pendingCommand = command \|\| null/, 'pending command intent survives the save');

const camera = await readFile(new URL('../dist/map-camera.mjs', import.meta.url), 'utf8');
assert.match(camera, /onGestureEnd/, 'camera reports gesture end');
assert.match(camera, /gesturing:\(\) => pointers\.size > 0/, 'gesturing clears as soon as the pointer lifts');
assert.match(camera, /export function createCamera\([\s\S]*?perfCount\("canvas"\)/, 'canvas counts real camera bindings');
assert.doesNotMatch(camera, /export function mapViewport\([^)]*\) \{\s*perfCount\("canvas"\)/, 'soft-render markup does not count as a canvas');
assert.match(camera, /perfCount\("cameraReraster"\)/, 'camera counts pan-buffer rerasters');
assert.match(camera, /perfCount\("cameraRerasterDrag"\)/, 'camera counts drag frames that ran out of cached pixels');
assert.match(camera, /perfCount\(force \? "cameraOverlayRepaint" : "cameraScrollReuse"\)/, 'camera counts frames served from the baked buffer');

const grid = await readFile(new URL('../dist/grid-view.mjs', import.meta.url), 'utf8');
assert.match(grid, /perfCount\(cached && cached\.key===backgroundKey \? "boardPanRebuild" : "boardKeyRebuild"\)/, 'board rebuilds distinguish pan from state changes');
assert.match(grid, /perfCount\("boardCacheHit"\)/, 'board background cache reuse is measured');

const css = await readFile(new URL('../dist/game.css', import.meta.url), 'utf8');
assert.match(css, /\.game-party\s*\{[^}]*mask-image:\s*linear-gradient\(to bottom/m, 'the party rail fades its scroll edge');
assert.match(css, /\.game-character\s*\{[^}]*scroll-snap-align:\s*start/m, 'party cards snap into view');
assert.match(css, /@media \(max-width: 600px\)\s*\{[\s\S]*?\.game-party,[\s\S]*?max-height:\s*calc\(100% - 104px\)/m, 'narrow layouts keep the rail above the status text');
assert.match(css, /\.game-board-meta\.game-meta-clear-party\s*\{\s*left:\s*68px/m, 'narrow layouts step the status past the rail');
assert.match(css, /\.game-compact \.game-board-meta\.game-meta-clear-party\s*\{[^}]*left:\s*calc\(max\(6px, env\(safe-area-inset-left, 0px\)\) \+ 72px\)/m, 'compact layouts clear the wider rail');

console.log('Prompt hide/dismiss, quiet conflicts, the fading party rail, and dynamic status clearance verified.');
