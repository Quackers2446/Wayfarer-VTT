// Who plays a prototype: your own characters if this address has any, otherwise four ready-made ones.
import {loadBuilderData,newBuilderDraft,buildCharacter,builderId} from '/character-builder-rules.mjs';

const DESK='wayfarer-desk-v1';
const PARTY=[
  {name:'Aria',scores:{str:15,dex:13,con:14,int:8,wis:12,cha:10},classId:'fighter|phb',subclass:'champion|phb',prefer:['defense','dueling','longsword']},
  {name:'Brom',scores:{str:14,dex:10,con:13,int:8,wis:15,cha:12},classId:'cleric|phb',subclass:'life domain|phb',prefer:['sacred flame','spare the dying','guidance','healing word','guiding bolt','bless','spiritual weapon','cure wounds','warhammer']},
  {name:'Cyn',scores:{str:8,dex:15,con:14,int:12,wis:13,cha:10},classId:'rogue|phb',subclass:'thief|phb',prefer:['shortbow','stealth','perception']},
  {name:'Dax',scores:{str:8,dex:14,con:13,int:15,wis:12,cha:10},classId:'wizard|phb',subclass:'school of evocation|phb',prefer:['fire bolt','ray of frost','mage hand','magic missile','scorching ray','burning hands','shield','misty step','sleep','thunderwave','mage armor','web','shatter']},
];
/** A ready level 3 character, made with the game's own builder. */
function pregen({name,classId,subclass,prefer,scores},db){
  const draft=Object.assign(newBuilderDraft(),{name,classId,level:3,baseScores:scores});
  const rank=option=>{const at=prefer.indexOf(builderId(option).split('|')[0].toLowerCase());return at<0?prefer.length:at;};
  for(let pass=0;pass<15;pass++){
    const built=buildCharacter(draft,db);
    if(built.species.size?.length>1&&!draft.size)draft.size=built.species.size[0];
    draft.subclass||=subclass;
    for(const info of built.abilityInfo){
      const used=[];
      for(const group of info.groups){
        if(!group.from.includes(draft.allocations[group.id]))draft.allocations[group.id]=group.from.find(value=>!group.distinct||!used.includes(value));
        used.push(draft.allocations[group.id]);
      }
    }
    for(const selector of built.equipment.selectors){
      if(!draft.gearChoices[selector.id])draft.gearChoices[selector.id]=builderId([...selector.options].sort((a,b)=>rank(a)-rank(b))[0]);
    }
    for(const choice of built.choices){
      if(choice.kind==='record'){draft.notes[choice.id]='Chosen from source rules';continue;}
      if(choice.optional&&choice.kind!=='prepared')continue;
      const open=choice.options.filter(option=>!option.disabled).sort((a,b)=>rank(a)-rank(b));
      const old=draft.featureChoices[choice.id]??[];
      if(old.length===choice.count&&old.every(id=>open.some(option=>option.id===id)))continue;
      draft.featureChoices[choice.id]=choice.kind==='advancement'?['asi']:open.slice(0,choice.count).map(option=>option.id);
    }
  }
  return buildCharacter(draft,db).character;
}

/** Your own characters if this address has any; otherwise four ready-made ones, saved so their sheets open. */
export async function partyRecords(){
  let desk;
  try{desk=JSON.parse(localStorage.getItem(DESK));}catch{}
  // The game re-sorts its list, so put the ready-made four back in marching order.
  const place=record=>{const at=PARTY.findIndex(entry=>entry.name===record.name);return at<0?PARTY.length:at;};
  if(desk?.characters?.length)return [...desk.characters].sort((a,b)=>place(a)-place(b)).slice(0,4);
  const db=await loadBuilderData(),characters=PARTY.map(entry=>pregen(entry,db));
  localStorage.setItem(DESK,JSON.stringify({characters,active:null,preferredCharacter:null}));
  return characters;
}
