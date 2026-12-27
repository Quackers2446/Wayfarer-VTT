import {matchSpell,ruleKey,spellByKey,spellKey} from "./rules-library.mjs";

const storedSpell = Symbol("storedSpell");
const spellGrant = Symbol("spellGrant");

const isSpell = spell => typeof spell?.name === "string" && Boolean(spell.name.trim());
const spellList = spells => Array.isArray(spells) ? spells : [];
const playtestSpells={
  'id insinuation':{source:'UAPSY',reference:'uapsy|id insinuation',timing:'action'},
  'summon warrior spirit':{source:'UAWM',reference:'uawm|summon warrior spirit',timing:'action'},
  'healing elixir':{source:'UASS',reference:'uass|healing elixir',timing:'minute',castSeconds:60},
  'guiding hand':{source:'UASS',reference:'uass|guiding hand',timing:'minute',castSeconds:60},
};

export function workbookSpell(spell,edition) {
  if (!spell.workbook && !/\shttps?:\/\/\S+$/i.test(spell.name)) return spell;
  const [label,url]=spell.name.split(/\s+(?=https?:\/\/)/i);
  // Pebbly's homebrew is written out in full in the name cell; it is cast at will.
  if (/^illus[aio]ry armou?r\b/i.test(label)) {
    const {workbook,linkedSpell,recordedCharges,...kept}=spell;
    return {...kept,name:'Illusory Armor',level:0,source:'HB',importedWorkbook:true};
  }
  const slug=spell.linkedSpell ?? url?.match(/^https?:\/\/dnd5e\.wikidot\.com\/spell:([a-z0-9-]+)$/i)?.[1].replaceAll('-',' ');
  const found=(slug && matchSpell(slug)) || matchSpell(label);
  const rule=found && (edition==='2024' ? spellByKey('xphb|'+ruleKey(found.name)) ?? found : found);
  const {workbook,linkedSpell,recordedCharges,...rest}=spell;
  const uses=recordedCharges>0 ? {maximum:recordedCharges,rest:'manual',resource:'workbook:'+ruleKey(rule?.name ?? label)} : null;
  const itemChargeCost=Number(/^[^(]+\((\d+) charges?\)/i.exec(label)?.[1])||undefined;
  return {...rest,name:rule?.name ?? label,level:rule?.level ?? spell.level,importedWorkbook:true,
    ...(rule ? {source:rule.source} : playtestSpells[ruleKey(label)]),...(uses ? {castUsage:uses} : {}),
    ...(itemChargeCost ? {itemChargeCost} : {})};
}

export function storedSpellRows(spells) {
  // Older spell edits could leave empty slots in the saved list. Keep each valid row's original position.
  return spellList(spells).flatMap((spell, index) => isSpell(spell) ? [{...spell, [storedSpell]: {index, spell}}] : []);
}

function grantKey(spell) {
  return JSON.stringify([spell.stormPower ?? spell.grantedBy ?? "class", spell.source ?? "", ruleKey(spell.name)]);
}

export function applySpellGrantEdits(spells, edits) {
  if (!edits) return spells;
  return spells.flatMap(spell => {
    if (spell[storedSpell] || spell.castUsage?.itemOnly) return [spell];
    const key = grantKey(spell);
    const edit = edits[key];
    return edit === null ? [] : [edit ? {...spell, ...edit, [spellGrant]: key} : spell];
  });
}

export function addCharacterSpell(record, spell) {
  record.spells = [...spellList(record.spells).filter(isSpell), spell];
}

export function updateCharacterSpell(record, spell, changes) {
  const backing = spell[storedSpell];
  if (backing) {
    const rows = spellList(record.spells);
    const current = rows[backing.index];
    if (current?.name !== backing.spell.name || current?.source !== backing.spell.source || current?.level !== backing.spell.level) {
      throw new Error("This spell changed while the editor was open. Reopen it to try again.");
    }
    record.spells = rows.flatMap((row, index) => {
      if (index === backing.index) return changes === null ? [] : [{...row, ...changes}];
      return isSpell(row) ? [row] : [];
    });
    return;
  }
  // A grant is generated again on every render. Save just the edits under its original identity.
  const key = spell[spellGrant] ?? grantKey(spell);
  const edits = record.spellGrantEdits ?? {};
  record.spells = spellList(record.spells).filter(isSpell);
  record.spellGrantEdits = {...edits, [key]: changes === null ? null : {...edits[key], ...changes}};
}

const spellName = spell => spell.name.split(' (')[0];
const nameKey = spell => ruleKey(spellName(spell));
const sameSpell = (spell,option) => spell.level===option.level && nameKey(spell)===nameKey(option) &&
  (!spell.source || spell.source.toLowerCase()===option.source?.toLowerCase());

function spellChoices(character) {
  const details=character.rulesDetails?.classDetails;
  const ids=new Set(details?.classes?.flatMap(({id})=>['cantrips','spells','spellbook','prepared'].map(kind=>id+'|'+kind)));
  return (details?.choices ?? []).filter(choice=>ids.has(choice.id));
}

const chosenSpell = (choice,spell) => spell && choice.options.find(option=>choice.selected.includes(option.id) && sameSpell(spell,option));
const selectionKey = (choice,spell) => JSON.stringify([choice.id,spell.id]);

/** The same class and subclass lists that drive the character builder and level-up wizard. */
export function sheetSpellOptions(character, previous) {
  const choices=spellChoices(character);
  const books=new Set(choices.filter(choice=>choice.kind==='spellbook').map(choice=>choice.id.replace(/\|spellbook$/,'|prepared')));
  const learning=choices.filter(choice=>!books.has(choice.id));
  const original=learning.filter(choice=>chosenSpell(choice,previous));
  // Spells granted by equipment, ancestry, feats, and fixed subclass features are not free swaps.
  if(previous && (previous.castUsage || previous.grantedBy || !previous[storedSpell] && !original.length)) return [];
  const known=new Set((character.spells ?? []).filter(spell=>spell!==previous).map(nameKey));
  const preferred=new Map();
  for(const choice of original.length ? original : learning){
    if(choice.kind!=='prepared' && !choice.minimum && choice.selected.length>=choice.count && !original.includes(choice)) continue;
    const spells=choice.options.filter(option=>!option.disabled && !choice.selected.includes(option.id) && !known.has(nameKey(option)) &&
      (!previous || (previous.level===0)===(option.level===0)) && (!previous || !sameSpell(previous,option)));
    for(const spell of spells){
      const name=nameKey(spell);
      const first=preferred.get(name);
      if(!first || spell.source==='PHB' && first.spell.source!=='PHB') preferred.set(name,{choice,spell});
    }
  }
  const groups=new Map();
  for(const {choice,spell} of preferred.values()){
    if(!groups.has(choice)) groups.set(choice,[]);
    groups.get(choice).push({...spell,value:selectionKey(choice,spell)});
  }
  return [...groups].map(([choice,spells])=>({choice,spells}));
}

/** Commit a sheet spell edit with the same spell choices used to derive the playable character. */
export function saveSheetSpell(record, character, previous, {selection='',prepared,note,remove=false}={}) {
  if(previous){
    const latest=character.spells.find(spell=>sameSpell(spell,previous) && spell.source===previous.source);
    if(!latest) throw Error('This spell changed while the editor was open. Reopen it to try again.');
    previous=latest;
  }
  const choices=spellChoices(character);
  const edits={...record.sheetEdits?.featureChoices};
  const write=(choice,ids)=>{edits[choice.id]=ids;};
  const previousChoices=choices.filter(choice=>chosenSpell(choice,previous));

  if(selection || !previous){
    const offer=sheetSpellOptions(character,previous).find(group=>group.spells.some(spell=>spell.value===selection));
    if(!offer) throw Error('Choose an available spell from this character’s class lists.');
    const {choice}=offer;
    const spell=offer.spells.find(entry=>entry.value===selection);
    const preparation=choice.kind==='prepared' ? choice : choice.kind==='spellbook' ?
      choices.find(entry=>entry.id===choice.id.replace(/\|spellbook$/,'|prepared')) : null;
    for(const old of previousChoices) write(old,old.selected.filter(id=>id!==chosenSpell(old,previous).id));
    if(choice.kind!=='prepared') write(choice,[...(edits[choice.id] ?? choice.selected),spell.id]);
    if(prepared && preparation) {
      const selected=edits[preparation.id] ?? preparation.selected;
      if(selected.length>=preparation.count) throw Error('Unprepare a spell first to make room for this one.');
      write(preparation,[...selected,spell.id]);
    }
    if(previous?.[storedSpell]) updateCharacterSpell(record,previous,null);
    addCharacterSpell(record,{name:note ? `${spell.name} (${note})` : spell.name,source:spell.source,level:spell.level,
      reference:spellKey(spell),castingAbility:choice.castingAbility,learningChoice:choice.id,
      prepared:choice.kind==='spells' || Boolean(prepared),note});
  } else if(remove){
    for(const choice of previousChoices) write(choice,choice.selected.filter(id=>id!==chosenSpell(choice,previous).id));
    if(previous[storedSpell] || !previousChoices.length || previous.grantedBy || previous.castUsage) updateCharacterSpell(record,previous,null);
  } else {
    const changes={};
    if(note!==undefined && note!==(previous.note ?? '')){
      const name=spellName(previous);
      changes.name=note ? `${name} (${note})` : name;
      changes.note=note;
    }
    if(prepared!==undefined && prepared!==previous.prepared){
      const preparations=choices.filter(choice=>choice.kind==='prepared' && choice.options.some(option=>sameSpell(previous,option)));
      const learningPreparation=previous.learningChoice?.replace(/\|(?:spellbook|spells)$/,'|prepared');
      const preparation=!previous.grantedBy && !previous.castUsage && (preparations.find(choice=>choice.id===learningPreparation) ??
        preparations.find(choice=>chosenSpell(choice,previous)) ?? preparations[0]);
      if(preparation){
        const option=preparation.options.find(entry=>sameSpell(previous,entry));
        const selected=preparation.selected.filter(id=>id!==option.id);
        if(prepared && selected.length>=preparation.count) throw Error('Unprepare a spell first to make room for this one.');
        write(preparation,prepared ? [...selected,option.id] : selected);
      }
      changes.prepared=prepared;
    }
    if(Object.keys(changes).length) updateCharacterSpell(record,previous,changes);
  }
  if(Object.keys(edits).length) (record.sheetEdits ??= {}).featureChoices=edits;
}
