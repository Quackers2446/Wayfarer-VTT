import {applyRecordEconomy,reconcileEconomy,recordEconomy} from './character-sync.mjs';
import {settleLevelXp} from './campaign-progression.mjs';

const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const emptyWorkspace=()=>({characters:[],spellRules:{},active:null,preferredCharacter:null});
export function preferredCharacterId(workspace){
 const id=workspace?.preferredCharacter;
 return typeof id==='string'&&id&&(workspace.characters??[]).some(character=>character.id===id)?id:null;
}
export function mergeWorkspaces(base,local,cloud){
 const conflicts=[],characters=[],spellRules={};
 function merge(kind,id,b,l,r){if(equal(l,r))return l;if(equal(l,b))return r;if(equal(r,b))return l;conflicts.push({kind,id,name:l?.name??r?.name??id,local:l,cloud:r});return l;}
 const index=items=>new Map((items??[]).map(item=>[item.id,item]));const b=index(base.characters),l=index(local.characters),r=index(cloud.characters);
 for(const id of new Set([...r.keys(),...l.keys(),...b.keys()])){
   // Settle all three alike, so making up a level's XP never reads as an edit on one side.
   let [previous,here,there]=[b,l,r].map(side=>side.has(id)?settleLevelXp(structuredClone(side.get(id))):undefined);
   if(previous&&here&&there&&(there.shopRevision??0)>(previous.shopRevision??0)){
     const {merged}=reconcileEconomy(recordEconomy(previous),recordEconomy(here),recordEconomy(there));
     const withTrade=character=>applyRecordEconomy({...structuredClone(character),shopRevision:there.shopRevision},merged);
     [previous,here,there]=[previous,here,there].map(withTrade);
   }
   const result=merge('character',id,previous,here,there);
   if(result)characters.push(result);
 }
 for(const id of new Set([...Object.keys(cloud.spellRules??{}),...Object.keys(local.spellRules??{}),...Object.keys(base.spellRules??{})])){const result=merge('spell rule',id,base.spellRules?.[id],local.spellRules?.[id],cloud.spellRules?.[id]);if(result)spellRules[id]=result;}
 const active=equal(local.active,base.active)?cloud.active:local.active;
 const preferred=equal(local.preferredCharacter??null,base.preferredCharacter??null)?(cloud.preferredCharacter??null):(local.preferredCharacter??null);
 const workspace={characters,spellRules,active,preferredCharacter:preferred};
 workspace.preferredCharacter=preferredCharacterId(workspace);
 return {workspace,conflicts};
}
export function importGuestWorkspace(cloud,guest){
 const result=structuredClone(cloud),conflicts=[];result.characters??=[];result.spellRules??={};
 for(const character of guest.characters??[]){const existing=result.characters.find(item=>item.id===character.id);if(!existing)result.characters.push(character);else if(!equal(existing,character)){const copy={...character,id:crypto.randomUUID(),name:character.name+' (imported copy)'};result.characters.push(copy);}}
 for(const [id,rule]of Object.entries(guest.spellRules??{})){if(!result.spellRules[id])result.spellRules[id]=rule;else if(!equal(result.spellRules[id],rule)){conflicts.push({kind:'spell rule',id,name:rule.name,local:rule,cloud:result.spellRules[id]});result.spellRules[id]=rule;}}
 if(!result.active)result.active=guest.active??null;
 if(!preferredCharacterId(result))result.preferredCharacter=preferredCharacterId({characters:result.characters,preferredCharacter:guest.preferredCharacter??null});
 else result.preferredCharacter=preferredCharacterId(result);
 return {workspace:result,conflicts};
}
