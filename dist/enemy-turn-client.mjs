let worker, busy=false;

export function simulateEnemyTurns(battle,map,options) {
  if (busy || worker===null || typeof Worker!=='function') return null;
  try {
    worker ??= new Worker(new URL('./enemy-turn-worker.mjs',import.meta.url),{type:'module'});
  } catch {
    worker=null;
    return null;
  }

  return new Promise(resolve=>{
    const source=worker;
    busy=true;
    function finish(result) {
      source.removeEventListener('message', receive);
      source.removeEventListener('error', fail);
      source.removeEventListener('messageerror', fail);
      busy=false;
      resolve(result);
    }
    const receive=({data})=>finish(data);
    function fail(event) {
      event?.preventDefault();
      source.terminate();
      worker=null;
      finish(null);
    }
    source.addEventListener('message', receive);
    source.addEventListener('error', fail);
    source.addEventListener('messageerror', fail);
    try { source.postMessage({battle,map,options}); }
    catch { finish(null); }
  });
}
