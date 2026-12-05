let worker, requestId=0;
const pending=new Map();

export function warmDicePhysics() {
  if(worker!==undefined || typeof Worker!=='function') return;
  try {
    const source=new Worker(new URL('./dice-physics-worker.mjs',import.meta.url),{type:'module'});
    source.addEventListener('message',({data:{id,solution}})=>pending.get(id)?.(solution));
    const fail=event=>{
      event?.preventDefault();
      source.terminate();
      worker=null;
      for(const complete of pending.values()) complete(null);
    };
    source.addEventListener('error',fail);
    source.addEventListener('messageerror',fail);
    worker=source;
  } catch { worker=null; }
}

export function prepareDicePhysics(dice,options) {
  warmDicePhysics();
  if(!worker) return null;
  return new Promise(resolve=>{
    const id=++requestId;
    function complete(solution) {
      clearTimeout(timeout);
      pending.delete(id);
      resolve(solution);
    }
    const timeout=setTimeout(()=>complete(null),4000);
    pending.set(id,complete);
    try { worker.postMessage({id,dice,options}); }
    catch { complete(null); }
  });
}
