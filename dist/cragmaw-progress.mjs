import {setAdventureFlag} from './adventure-schema.mjs';

const fields = {
  cragmaw_flood_released:['flood','released'],
  cragmaw_ledge_collapsed:['westernPassage','collapsed'],
  cragmaw_wolves_failed_checks:['kennel','failedChecks'],
  cragmaw_wolves_calmed:['kennel','calmed'],
  cragmaw_wolves_agitated:['kennel','agitated'],
  cragmaw_wolves_freed:['kennel','freed'],
  cragmaw_wolves_befriended:['kennel','befriended'],
  cragmaw_wolves_alerted:['kennel','alerted'],
  cragmaw_wolves_betrayed:['kennel','betrayed'],
  sildar_freed:['rescued'],
};

function legacyProgress(battle, key) {
  return fields[key].reduce((data,field)=>data?.[field],battle.story);
}

export function cragmawProgress(battle, key) {
  return battle.flags?.[key] ?? legacyProgress(battle,key) ?? false;
}

export function markCragmawProgress(battle, key, value = true) {
  setAdventureFlag(battle,key,value);
  // Preserve the legacy journal and clients that still read the old record.
  battle.story ??= {visited:[],rescued:false};
  const [section,field]=fields[key];
  if (field) (battle.story[section] ??= {})[field]=value;
  else battle.story[section]=value;
}

export function importCragmawProgress(battle) {
  for (const key of Object.keys(fields)) {
    const saved=battle.flags?.[key];
    const legacy=legacyProgress(battle,key);
    if ((typeof saved==='boolean' || Number.isInteger(saved)) && saved!==legacy) markCragmawProgress(battle,key,saved);
    else if (saved==null && (legacy===true || Number.isInteger(legacy))) setAdventureFlag(battle,key,true);
  }
}
