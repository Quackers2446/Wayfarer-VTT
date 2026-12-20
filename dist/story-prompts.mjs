// Who the story is waiting on right now, for a party looking at this scene.
import {parleyPrompts} from './parley-engine.mjs';
import {hubPrompts} from './hub-quests.mjs';
import {rescuePrompts} from './adventure-story.mjs';

/** [{action, name, label, actor | square}] — nothing during a fight. */
export function storyPrompts(battle, map, partyId) {
  if (battle.round || !partyId) return [];
  return [...parleyPrompts(battle, map, partyId), ...hubPrompts(battle, map, partyId), ...rescuePrompts(battle, map, partyId)];
}
