export const waitsForImpact=event=>event.kind==='attack' || Boolean(event.healthChanges?.length || event.impacts?.length);

// Rules commit immediately; the viewer reveals health and hit feedback together.
export function createHealthPresentation(){
  let scope,cursor=0;const pending=new Map();
  return {
    sync(nextScope,events=[],accept=()=>true){
      const latest=events.at(-1)?.id ?? 0;
      if(scope!==nextScope || latest<cursor){scope=nextScope;cursor=latest;pending.clear();return;}
      if(latest===cursor)return;
      for(const event of events) if(event.id>cursor && waitsForImpact(event) && accept(event)) pending.set(event.id,event);
      cursor=latest;
    },
    reset(){scope=undefined;cursor=0;pending.clear();},
    reveal(event){for(const entry of event.partyEvents ?? [event]) pending.delete(entry.id);},
    actor(actor,{snapshot=false}={}){
      if(!actor) return actor;
      for(const event of pending.values()) {
        const change=event.healthChanges?.find(change=>change.actor===actor.id);
        if(change) return {...actor,...change.before};
      }
      // The last painted board can redraw while the rules mutate the live actor.
      return snapshot ? {...actor} : actor;
    },
    message(text,uncommitted=[]){
      for(const event of pending.values()) if(event.messages?.includes(text)) return '';
      if(uncommitted.some(event=>event.id>cursor && waitsForImpact(event) && event.messages?.includes(text))) return '';
      return text;
    },
    log(history){
      if(!pending.size) return history;
      const hidden=new Map();
      for(const event of pending.values()) for(const message of event.messages ?? []) {
        hidden.set(message,(hidden.get(message) ?? 0)+1);
      }
      const visible=[];
      // Match pending entries from the end so identical older log lines stay visible.
      for(let i=history.length-1;i>=0;i--){
        const line=history[i],remaining=hidden.get(line) ?? 0;
        if(remaining) hidden.set(line,remaining-1);
        else visible.push(line);
      }
      return visible.reverse();
    },
  };
}
