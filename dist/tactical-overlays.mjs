export const pingNames = {move:'Move here',target:'Focus target',alert:'Danger / Wait'};
export const tacticalScopeKey = scope => scope ? JSON.stringify([scope.roomId,scope.sceneKey,scope.partyId]) : '';
export const visibleTacticalCells = (cells,sight) => (cells ?? []).filter(([x,y])=>sight?.has(x+':'+y));

export function createTacticalOverlays(now = () => performance.now()) {
  const pings = [], ghosts = new Map();
  let scope = '';
  function activePings(time=now()) {
    while (pings.length && pings[0].started+3000<=time) pings.shift();
    return pings.length>0;
  }
  return {
    scope(next) {
      const key = tacticalScopeKey(next);
      if (scope===key) return false;
      scope=key;
      this.clear();
      return true;
    },
    receive(message) {
      if (!scope || tacticalScopeKey(message)!==scope) return false;
      if (message.type==='ping' && pingNames[message.kind]) {
        pings.push({...message,started:now()});
        if (pings.length>24) pings.shift();
      } else if (message.type==='intent' && message.mode==='clear') {
        return ghosts.delete(message.source);
      } else if (message.type==='tactical-clear') {
        const count=pings.length;
        for (let index=pings.length-1;index>=0;index--) if (pings[index].source===message.source) pings.splice(index,1);
        return ghosts.delete(message.source) || count!==pings.length;
      } else if (message.type==='intent' && ['move','aoe'].includes(message.mode)) {
        ghosts.set(message.source,message);
      } else return false;
      return true;
    },
    activePings,
    frame(sight) {
      const time=now();
      return {
        active:activePings(time),
        pings:pings.filter(({x,y})=>sight?.has(x+':'+y)).map(ping=>({...ping,progress:(time-ping.started)/3000})),
        ghosts:[...ghosts.values()].map(ghost=>({...ghost,tiles:visibleTacticalCells(ghost.path ?? ghost.cells,sight)})),
      };
    },
    clear() { pings.length=0; ghosts.clear(); },
  };
}
