import {listHomebrew} from './homebrew-store.mjs?v=species-library';
import {attachSuggestions} from './search-suggestions.mjs';
import {loadRules} from './rules-library.mjs';
import {loadBuilderData,plain} from './character-builder-rules.mjs';
import {homebrewSpeciesLabels} from './homebrew-species.mjs?v=species-library';
function description(entries){return (entries??[]).flatMap(entry=>typeof entry==='string'?[plain(entry)]:[entry.name,entry.entry?plain(entry.entry):'',description(entry.entries??entry.items)]).filter(Boolean).join('\n\n');}
function set(form,name,value){const field=form.elements.namedItem(name);if(field){field.value=value??'';field.dispatchEvent(new Event('input',{bubbles:true}));}}
export function initSheetSuggestions(dialog){
 for(const input of dialog.querySelectorAll('[data-suggest]')){
  const kind=input.dataset.suggest,form=input.form;let chosenName=input.value;
  if(kind==='spells')input.addEventListener('input',()=>{if(input.value!==chosenName)set(form,'source','');});
  attachSuggestions(input,{
   options:async()=>{let records;
    if(kind==='spells')records=(await loadRules()).spells;
    else if(kind==='weapons')records=[...listHomebrew('items').filter(item=>item.kind==='weapon'),...(await loadRules()).weapons];
    else if(kind==='equipment')records=[...listHomebrew('items'),...(await loadBuilderData()).equipment];
    else records=(await loadBuilderData())[kind]??[];
    const suggestions=records.filter(record=>kind!=='species'||!record.homebrewDefinition)
      .map(record=>({label:record.name,detail:[record.id?.startsWith('hb|') ? 'Homebrew' : record.source,kind==='spells'?(record.level?'Level '+record.level:'Cantrip')+' · '+record.edition:record.weaponCategory??(kind==='equipment'?'Equipment':'')].filter(Boolean).join(' · '),search:record.alias?.join(' '),record}));
    if(kind==='species') suggestions.push(...homebrewSpeciesLabels().map(entry=>({
      ...entry,detail:'Homebrew',record:{name:entry.label},
    })));
    return suggestions;
   },
   select:({record})=>{
    chosenName=record.name;
    if(kind==='spells'){set(form,'source',record.source);set(form,'level',record.level);set(form,'note',description(record.entries));}
    if(kind==='equipment'){
      set(form,'weight',record.weight);set(form,'note',record.note ?? description(record.entries));
      if(record.kind || record.weaponCategory) set(form,'kind',record.kind ?? 'weapon');
    }
    if(kind==='weapons'){
      const field=form.elements.namedItem('kind');
      const base=record.baseWeapon ?? (record.dmg1 ? record.name : "");
      if(base && field && Array.from(field.options).some(option=>option.value===base)) {
        field.value=base;field.dispatchEvent(new Event('change',{bubbles:true}));
      }
    }
   }
  });
 }
}
