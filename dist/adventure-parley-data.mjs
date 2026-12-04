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
};

export function parleyScope(sceneKey,partyId) {
  return JSON.stringify([sceneKey,partyId]);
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
