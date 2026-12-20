// Pure scene dialogue shared by the browser and the room commit validator.
export const parleyGraphs={
  yeemik:{
    module:'LMoP',mapId:'1ab',npc:'Yeemik',region:'02f',first:'opening',
    nodes:{
      opening:{line:'Yeemik holds up a hand. “Hold there. My prisoner is worth something. What are you offering?”',choices:[
        {id:'offer',label:'Ask what he wants',next:'bargain'},
        {id:'threaten',label:'Demand the prisoner’s release',skill:'intimidation',dc:15,next:'deal',failure:'refused'},
        {id:'leave',label:'Back away',next:'refused'},
      ]},
      bargain:{line:'“Klarg bosses everyone around. Tell me why I should trust you to deal with him.”',choices:[
        {id:'persuade',label:'Promise to deal with Klarg',skill:'persuasion',dc:12,next:'deal',failure:'refused'},
        {id:'leave',label:'Decline the bargain',next:'refused'},
      ]},
      deal:{line:'Yeemik lowers his blade. “Take the prisoner. I expect you to keep your word.”',flag:'yeemik_bargain'},
      refused:{line:'Yeemik steps back toward his crew. “We’re done talking.”'},
    },
  },
  undertakers:{
    module:'WDMM',mapId:'wdmm-dungeon-level',npc:'Uktarl Krannoc',first:'demand',
    guardOrigins:['049','04c','04f','05d','wdmm-north-passage'],
    breachFlag:'wdmm_undertakers_toll_broken',
    foughtFlag:'wdmm_undertakers_fought',
    nodes:{
      demand:{line:'The pale man holds out a velvet pouch. “Ten gold apiece. Pay me, and my people will let you through.”',choices:[
        {id:'pay',label:'Pay the toll',feePerCharacter:1000,next:'admitted'},
        {id:'study',label:'Study the speaker’s disguise',skill:'insight',dc:14,next:'exposed',failure:'demanded'},
        {id:'refuse',label:'Refuse the toll',next:'fight'},
      ]},
      exposed:{line:'The fangs shift as he talks. With the wig and makeup, he looks more like an actor dressed for a part.',choices:[
        {id:'challenge',label:'Call his bluff',skill:'intimidation',dc:15,next:'admitted',failure:'fight'},
        {id:'pay',label:'Pay the toll',feePerCharacter:1000,next:'admitted'},
        {id:'refuse',label:'Refuse the toll',next:'fight'},
      ]},
      demanded:{line:'He shakes the pouch. “Gold first. Questions later.”',choices:[
        {id:'pay',label:'Pay the toll',feePerCharacter:1000,next:'admitted'},
        {id:'refuse',label:'Refuse the toll',next:'fight'},
      ]},
      admitted:{line:'Uktarl signals to the others. “Let them pass.”',passage:true},
      fight:{line:'Uktarl drops the pouch and draws his blade.',fight:true},
    },
  },
};

export function parleyScope(sceneKey,partyId) {
  return JSON.stringify([sceneKey,partyId]);
}

export function parleyPassage(battle,map,partyId,guard) {
  if (map?.key==='wdmm-dungeon-level') {
    const flags=battle.flags ?? {};
    if (guard.name==='Harria Valashtar' && flags[partyId+':wdmm_harria_revealed'] && !flags[partyId+':wdmm_undertakers_toll_broken']) return true;
    if (['08c','08e','090','0a5','0a9','0d1','0d2','0d4'].includes(guard.origin) &&
        !flags[partyId+':wdmm_guild_breach']) {
      if (guard.statName==='Goblin' && flags[partyId+':wdmm_goblin_passage']) return true;
      if (guard.statName!=='Ettin' && (flags[partyId+':wdmm_guild_offer'] || flags[partyId+':wdmm_guild_parley']) &&
          battle.actors.some(entry=>entry.origin==='05a' && entry.statName==='Flesh Golem' && !entry.dead && entry.hp>0)) return true;
    }
  }
  const entry=battle.parley?.[parleyScope(map?.key,partyId)];
  const graph=entry && parleyGraphs[entry.graph];
  return Boolean(graph?.nodes[entry.node]?.passage && graph.guardOrigins?.includes(guard.origin) &&
    !battle.flags?.[partyId+':'+graph.breachFlag]);
}

export function parleyNext(graph,node,id,total) {
  const choice=graph?.nodes[node]?.choices?.find(choice=>choice.id===id);
  if (!choice || (choice.skill ? !Number.isInteger(total) || Math.abs(total)>100 : total!=null)) return null;
  return choice.skill && total<choice.dc ? choice.failure : choice.next;
}

export function validParleyRecord(id,entry) {
  if (!entry || typeof entry!=='object' || Array.isArray(entry)) return false;
  const graph=parleyGraphs[entry.graph];
  if (!graph || !Object.hasOwn(parleyGraphs,entry.graph) || !/^party-\d{1,3}$/.test(entry.partyId) ||
      typeof entry.sceneKey!=='string' || entry.sceneKey.length>240 || id!==parleyScope(entry.sceneKey,entry.partyId) ||
      !['speaker','actorId'].every(key=>typeof entry[key]==='string' && entry[key].length>0 && entry[key].length<=120) ||
      Object.keys(entry).some(key=>!['graph','sceneKey','partyId','speaker','actorId','node','history'].includes(key)) ||
      !Array.isArray(entry.history) || entry.history.length>12) return false;
  let node=graph.first;
  for (const step of entry.history) {
    if (step?.node!==node || Object.keys(step).some(key=>!['node','choice','total'].includes(key))) return false;
    node=parleyNext(graph,node,step.choice,step.total);
    if (!node) return false;
  }
  return node===entry.node;
}
