import {adventureProblems} from '../adventure-schema.mjs';
import hideout from './lmop/cragmaw-hideout.mjs';
import tavern from './yawning-portal-lighting.mjs';
import yard from './training/wayfarer-yard.mjs';
import undermountain, {legacyBlueprint as entryWell} from './wdmm/dungeon-level.mjs';

import arcaneLanding from './wdmm/arcane-landing.mjs';

const scenes = new Map();
const mapIds = new Map();
export function registerAdventureScene(blueprint) {
  const problems=adventureProblems(blueprint);
  if (problems.length) throw Error(problems.join(' '));
  const module=scenes.get(blueprint.module) ?? new Map();
  if (module.has(blueprint.scene)) throw Error('Duplicate adventure scene.');
  const byId=mapIds.get(blueprint.module) ?? new Map();
  if (blueprint.mapId && byId.has(blueprint.mapId)) throw Error('Duplicate adventure map ID.');
  const entry=structuredClone(blueprint);
  module.set(entry.scene,entry);
  if (entry.mapId) {
    byId.set(entry.mapId,entry);
    mapIds.set(entry.module,byId);
  }
  scenes.set(blueprint.module,module);
}
registerAdventureScene(yard);
registerAdventureScene(hideout);
registerAdventureScene(entryWell);
registerAdventureScene(undermountain);
registerAdventureScene(arcaneLanding);
for(const floor of tavern)registerAdventureScene(floor);

export function adventureScene(map) {
  return map ? scenes.get(map.module)?.get(map.key) ?? mapIds.get(map.module)?.get(map.id) ?? null : null;
}
