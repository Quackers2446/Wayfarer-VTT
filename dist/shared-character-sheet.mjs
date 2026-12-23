import {inventoryKey} from "./magic-inventory.mjs";

export const roomBuildFields=["sheetEdits","rulesEdition","rulesEditionOverride","creation","startingClass","importedFeatures",
  "abilities","skills","attacks","spells","level","proficiency","spellAttack","spellDC","spellAbility","spellSlots",
  "resources","maxHp","ac","speed","swimSpeed","flySpeed","hitDice","languages","tools","passivePerception"];

const identityFields=["name","species","characterClass","background","alignment","player","homebrewFeatures","homebrewSpecies","thundersmith"];
const pick=(source,fields)=>Object.fromEntries(fields.filter(key=>source?.[key]!=null).map(key=>[key,source[key]]));

export function roomSheetEconomy(actor) {
  const economy=pick(actor,["items","currency","xp"]);
  if(economy.items)economy.items=economy.items.filter(item=>!item.delveLoot);
  return economy;
}

/** Reconstruct the editable record from the room's authored sheet and live backpack. */
export function roomCharacterRecord(actor,sheet) {
  return structuredClone({
    id:sheet?.id ?? (actor.id.startsWith("party:") ? actor.id.slice(6) : actor.id),
    name:actor.name, hp:actor.hp, maxHp:actor.maxHp, ac:actor.equipmentBaseAC ?? actor.ac, speed:String(actor.speed),
    abilities:[], skills:[], attacks:actor.attacks ?? [], spells:actor.spells ?? [], spellSlots:actor.slots ?? {},
    ...pick(sheet,[...roomBuildFields,...identityFields]),...sheet?.build,
    items:roomSheetEconomy(actor).items ?? sheet?.items ?? [],loadout:actor.loadout,xp:actor.xp ?? sheet?.xp,
    pixelSprite:actor.pixelSprite,pixelPalette:actor.pixelPalette,pixelArt:actor.pixelArt,
  });
}

export function applyAuthoredRoomFields(target,record) {
  for (const key of [...roomBuildFields,...identityFields]) {
    if (record[key]!=null) target[key]=structuredClone(record[key]);
    else delete target[key];
  }
  return target;
}

const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const object=value=>value!=null && typeof value==="object" && !Array.isArray(value);
export const inventoryEditKey=item=>item?.sheetRowId ?? inventoryKey(item);
const itemRows=items=>{
  if (!Array.isArray(items)) return null;
  const rows=new Map(items.map(item=>[inventoryEditKey(item),item]));
  return rows.size===items.length && !rows.has("") ? rows : null;
};

/** Merge only changes made in the editor. Two writes to the same value require a decision. */
export function mergeSheetChanges(before,edited,current,path=[]) {
  if (equal(before,edited) || equal(edited,current)) return current;
  if (equal(before,current)) return edited;
  if (path.length===1 && path[0]==="items") {
    const base=itemRows(before),next=itemRows(edited),latest=itemRows(current);
    if (base && next && latest) {
      return [...new Set([...latest.keys(),...next.keys(),...base.keys()])].flatMap(key=>{
        const value=mergeSheetChanges(base.get(key),next.get(key),latest.get(key),[...path,key]);
        return value==null ? [] : [value];
      });
    }
  }
  if (object(edited) && object(current) && (before===undefined || object(before))) {
    return Object.fromEntries([...new Set([...Object.keys(current),...Object.keys(edited),...Object.keys(before ?? {})])].flatMap(key=>{
      const value=mergeSheetChanges(before?.[key],edited[key],current[key],[...path,key]);
      return value===undefined ? [] : [[key,value]];
    }));
  }
  const field=path[0]==="items" ? "the same inventory item" : "the same part of the sheet";
  throw Error("Another edit changed "+field+". Close this editor and reopen it to review the latest values.");
}
