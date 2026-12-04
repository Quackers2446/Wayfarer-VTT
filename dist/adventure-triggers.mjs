import {adventureScene} from './adventure-library/index.mjs';

const handlers = new Map();

export function registerAdventureHandler(id, callbacks) {
  if (handlers.has(id)) throw Error('Duplicate adventure handler '+id+'.');
  handlers.set(id,callbacks);
}

// Movement and action hooks stop after one handler claims the event. Setup and
// action discovery can collect results from every handler in blueprint order.
export function runAdventureHooks(event, battle, map, context = {}) {
  const results=[];
  for (const hook of adventureScene(map)?.hooks ?? []) {
    if (hook.event!==event) continue;
    const handle=handlers.get(hook.handler)?.[event];
    if (!handle) throw Error('Missing adventure handler '+hook.handler+' for '+event+'.');
    const result=handle(battle,map,context);
    if (!result) continue;
    results.push(result);
    if (event==='step' || event==='approach' || event==='use') break;
  }
  return results;
}
