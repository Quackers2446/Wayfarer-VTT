import {isGreatBeast} from './actor-space.mjs';
import {attackEffect,monsterTraitFields,lairOptions} from './monster-traits.mjs';
import {withSpecials} from './monster-specials.mjs';
import {driftwoodMap} from "./driftwood-tavern.mjs";
import {delveMap} from "./delve.mjs";
import {cleanPixelPalette} from "./character-sprites.mjs";
import {cleanPixelArt} from "./pixel-art-schema.mjs";
import {creatureSenses} from './creature-senses.mjs';
import {applyThundersmith} from "./thundersmith-rules.mjs";
import {applyHestiasFury} from './hestias-fury.mjs';
import {frostCharges} from './staff-of-frost.mjs';
import {applyVernalbloom} from './vernalbloom.mjs';
import {xpForCR,itemFromReference} from "./encounter-rewards.mjs";
import {catalogWeapon,monkWeapon,weaponProperties} from './weapon-properties.mjs';
import {cellAt, cellCenter, gridGeometry, legacyGeometry, sourceGrid, validGeometry} from "./map-grid.mjs";
import {diceTerms, makeActor, modifier} from "./combat.mjs";
import {enrichCharacter} from "./character-rules.mjs";
import {legacyEquipment} from "./equipment.mjs";
import {economyOf, healingItems} from "./character-sync.mjs";
import {xpAtLevel} from "./campaign-progression.mjs";
import {monsterLegendaryGroup,bestiaryTokenPath, matchSpell, matchWeapon, monsterRecord, readArchive, ruleKey, spellByKey, spellKey} from "./rules-library.mjs";
import {undermountainMap,WDMM_REFERENCE_MAP} from "./adventure-library/wdmm/dungeon-level.mjs";

const types = {S:"slashing", P:"piercing", B:"bludgeoning"};
const damageTypes = "acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder";
const abilities = ["str","dex","con","int","wis","cha"];

function *walk(entry) {
  if (Array.isArray(entry)) {
    for (const value of entry) yield *walk(value);
  } else if (entry && typeof entry === "object") {
    yield entry;
    for (const value of Object.values(entry)) yield *walk(value);
  }
}

export async function moduleMaps(id) {
  const opening = id.toUpperCase() === "WDMM" ? structuredClone(undermountainMap) : null;
  const archive = await readArchive("adventure/adventure-" + id.toLowerCase() + ".json").catch(error=>{
    if (!opening) throw error;
    return null;
  });
  const chapters = archive?.data ?? archive?.adventureData?.find((entry) => entry.id.toLowerCase() === id.toLowerCase())?.data;
  if (!chapters) return opening ? [opening] : [];
  const maps = [];
  const seen = new Set();
  // Track player-variant images by their parent DM image id, path, or title.
  const playerByParent = new Map();
  for (const chapter of chapters) {
    const nodes = [...walk(chapter)];
    const entries = new Map(nodes.filter((entry) => entry.id && !entry.href).map((entry) => [entry.id, entry]));
    const images = nodes.filter((entry) => entry.type === "image" && ["map","mapPlayer"].includes(entry.imageType));
    // Pre-pass: index player-variant images by parent reference or previous DM image in this chapter.
    let prevDm = null;
    for (const image of images) {
      const isPlayer = image.imageType === "mapPlayer" || image.title === "Player Version" || Boolean(image.title && /\(player\)/i.test(image.title));
      const parentId = typeof image.mapParent === "string" ? image.mapParent : image.mapParent?.id;
      if (isPlayer) {
        if (parentId) {
          playerByParent.set(parentId, image);
        } else if (prevDm) {
          if (prevDm.id) playerByParent.set(prevDm.id, image);
          if (prevDm.href?.path) playerByParent.set(prevDm.href.path, image);
          if (prevDm.title) playerByParent.set(prevDm.title, image);
        }
      } else {
        prevDm = image;
      }
    }
    for (const image of images) {
      if (image.grid?.type !== "square" || !image.grid.size || !image.width || !image.height) continue;
      const {width, height, grid} = image;
      if (grid.units && !["ft","feet","foot"].includes(grid.units.toLowerCase())) continue;
      const source = sourceGrid(grid);
      const geometry = gridGeometry({width,height,sourceGrid:source});
      if (!validGeometry(geometry)) continue;
      const parentId = typeof image.mapParent === "string" ? image.mapParent : image.mapParent?.id;
      const parent = parentId ? images.find((entry) => entry.id === parentId) : null;
      const baseRegions = image.mapRegions ?? parent?.mapRegions ?? [];
      const instances = new Map();
      const regions = baseRegions.map((region) => {
        const occurrence = (instances.get(region.area) ?? 0) + 1;
        instances.set(region.area,occurrence);
        return {
          id:region.area, key:occurrence === 1 ? region.area : region.area + ":" + occurrence,
          entry:entries.get(region.area),
          points:parent && !image.mapRegions && parent.width && parent.height
            ? region.points.map(([x,y]) => [x * width / parent.width, y * height / parent.height])
            : region.points,
        };
      }).filter((region) => region.points?.length >= 3);
      const key = image.href?.path ?? image.id ?? image.title;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      // If this is a DM map and a player variant exists, attach playerAsset so the
      // game displays the clean player artwork while preserving all DM data (regions,
      // monster rosters, room story text).
      const isPlayer = image.imageType === "mapPlayer" || image.title === "Player Version" || Boolean(image.title && /\(player\)/i.test(image.title));
      const playerVariant = !isPlayer ? (
        (image.id ? playerByParent.get(image.id) : null) ??
        (image.href?.path ? playerByParent.get(image.href.path) : null) ??
        (image.title ? playerByParent.get(image.title) : null)
      ) : null;
      const playerAsset = playerVariant?.href?.path ?? null;
      maps.push({
        key, module:id, id:image.id ?? parent?.id, width, height, regions,
        sourceGrid:source, legacyGrid:legacyGeometry(grid,width,height), ...geometry,
        title:image.title === "Player Version" && parent?.title ? parent.title + " (Player)" : image.title ?? key,
        caption:chapter.name ?? "", asset:image.href?.path, artist:image.credit,
        ...(playerAsset ? { playerAsset } : {}),
      });
    }
  }
  // Remove standalone player-variant maps that are paired with their DM parent,
  // as well as any orphaned bare "Player Version" entries or redundant (Player) variants.
  const pairedPlayerAssets = new Set(maps.filter(m => m.playerAsset).map(m => m.playerAsset));
  const dmTitles = new Set(maps.filter(m => !m.title.includes("(Player)") && m.title !== "Player Version").map(m => m.title));
  const choices = maps.filter(m => {
    if (opening && (m.key === WDMM_REFERENCE_MAP || m.key === opening.playerAsset)) return false;
    if (m.playerAsset) return true;
    if (m.asset && pairedPlayerAssets.has(m.asset)) return false;
    if (m.title === "Player Version") return false;
    if (m.title.endsWith(" (Player)")) {
      const baseTitle = m.title.slice(0, -9).trim();
      if (dmTitles.has(baseTitle)) {
        const dmMap = maps.find(other => other.title === baseTitle);
        if (dmMap && !dmMap.playerAsset && m.asset) {
          dmMap.playerAsset = m.asset;
        }
        return false;
      }
    }
    return true;
  });
  return opening ? [opening,...choices] : choices;
}

const pilotRooms = {
  "01b":[],
  "01e":[["Goblin",2]],
  "021":[["Wolf",3,null,null,"MM","neutral"]],
  "025":[],
  "029":[["Goblin",1,"Lookout"]],
  "02f":[["Goblin",5],["Goblin",1,"Yeemik",12],["Sildar Hallwinter",1,null,null,"LMoP","neutral",1,true]],
  "034":[["Goblin",3]],
  "037":[["Bugbear",1,"Klarg"],["Wolf",1,"Ripper"],["Goblin",2]],
};

export const roomNotes = {
  "021":"Wolves start chained to the pole. Calm them with Animal Handling, free them, or befriend them. The first failed check alerts the eastern den. A second failure breaks the ropes.",
  "025":"Western Passage: rubble and steep escarpments make it difficult terrain. The ledge between the escarpments is fragile — more than 100 lb on it sends the mass tumbling east (DC 10 Dex save, 2d6 bludgeoning, prone on a failure).",
  "029":"Goblin lookout on the bridge, out of the water. If he sees the party, he signals the twin pools and a flood surges down the whole tunnel from the pools to the cave mouth (DC 10 Dex to get clear near the passage or kennel steps, then DC 15 Str to hold on; failure is prone, 1d6 bludgeoning, washed to the cave mouth).",
  "02f":"Sildar starts bound, unarmed, and at 1 hit point.",
};

export function authoredRoster(map, region) {
  if (map.module !== "LMoP" || map.id !== "1ab" || !(region.id in pilotRooms)) return null;
  return pilotRooms[region.id].map(([name,count,nickname,hp,source="MM",side="hostile",currentHp,disarmed]) =>
    ({name,count,nickname,hp,source,side,currentHp,disarmed}));
}

export function roomRoster(map, region) {
  const authored = authoredRoster(map,region);
  if (authored) return authored;
  const choices = new Map();
  const gather = function* (entry) {
    if (typeof entry === "string") {
      yield *entry.matchAll(/\{@creature\s+([^|}]+)(?:\|([^|}]*))?(?:\|[^}]*)?\}/gi);
    } else if (Array.isArray(entry)) {
      for (const value of entry) yield *gather(value);
    } else if (entry && typeof entry === "object") {
      for (const value of [entry.entries, entry.entry, entry.items]) yield *gather(value);
    }
  };
  for (const [,name, tagSource] of gather(region.entry?.entries)) {
    const source = tagSource || "MM";
    choices.set(ruleKey(name) + "|" + source.toLowerCase(), {name, source, count:1});
  }
  return [...choices.values()];
}

export function pointInPolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length-1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < (xj-xi)*(y-yi)/(yj-yi)+xi) inside = !inside;
  }
  return inside;
}

export {cellCenter};

export function startingRegion(map) {
  if (!map?.regions?.length) return null;
  const tier1 = map.regions.find((r) => {
    const name = (r.entry?.name ?? "").trim();
    const id = (r.id ?? "").trim();
    if (/^(?:area\s+|room\s+)?0*1(?:\.|\b|:|\s)/i.test(name)) return true;
    if (/^0*1(?:\.|$)/.test(id)) return true;
    if (/^(?:area|room)[-_ ]?0*1(?:\b|$)/i.test(id)) return true;
    return false;
  });
  if (tier1) return tier1;

  const tier2 = map.regions.find((r) => {
    const name = (r.entry?.name ?? "").trim();
    const id = (r.id ?? "").trim();
    if (/^(?:area\s+|room\s+)?0*1[a-z](?:\.|\b|:|\s|$)/i.test(name)) return true;
    if (/^0*1[a-z](?:\b|$)/i.test(id)) return true;
    return false;
  });
  if (tier2) return tier2;

  const tier3 = map.regions.find((r) => {
    const name = (r.entry?.name ?? "").trim();
    const id = (r.id ?? "").trim();
    return /^(?:entry|entrance|start|gate)/i.test(name) || /^(?:entry|entrance|start|gate)/i.test(id);
  });
  if (tier3) return tier3;

  return map.regions[0] ?? null;
}

export function regionAt(map, x, y) {
  return map.regions.find((region) => pointInPolygon(x,y,region.points));
}

export function regionCells(map, region) {
  const xs = region.points.map(([x]) => x);
  const ys = region.points.map(([,y]) => y);
  const first = cellAt(map,Math.min(...xs),Math.min(...ys));
  const last = cellAt(map,Math.max(...xs),Math.max(...ys));
  const cells = [];
  for (let y = Math.max(0,first.y); y <= Math.min(map.rows-1,last.y); y++) {
    for (let x = Math.max(0,first.x); x <= Math.min(map.cols-1,last.x); x++) {
      if (pointInPolygon(...cellCenter(map,{x,y}),region.points)) cells.push({x,y});
    }
  }
  const centerX = xs.reduce((sum, x) => sum+x,0)/xs.length;
  const centerY = ys.reduce((sum, y) => sum+y,0)/ys.length;
  const distance = (cell) => {
    const [x,y] = cellCenter(map, cell);
    return (x-centerX)**2+(y-centerY)**2;
  };
  return cells.sort((a,b) => distance(a)-distance(b));
}

function attackFromSheet(item) {
  const name = item.name;
  const bonus = typeof item.bonus === "number" ? item.bonus :
    /^[+-]?\d+$/.test(String(item.bonus ?? "")) ? Number(item.bonus) : null;
  const weapon = catalogWeapon(item);
  const range = weapon?.range?.split("/").map(Number) ?? [];
  const suffix = String(item.damage || "").match(new RegExp("\\s+(" + damageTypes + ")$", "i"));
  const damage = suffix ? item.damage.slice(0, suffix.index) : item.damage;
  const unarmed = /^unarmed strike\b/i.test(name);
  const result = {name,baseName:weapon?.name,magical:Boolean(item.magical || /\+[123]\b/.test(name)),bonus, damage, type:suffix?.[1]?.toLowerCase() ?? (unarmed ? "bludgeoning" : diceTerms(damage) ? types[weapon?.dmgType] : undefined),
    reach:weapon?.property?.includes("R") ? 10 : 5,finesse:Boolean(item.finesse || weapon?.property?.includes("F")),
    monkWeapon:monkWeapon(item,weapon),archeryIncluded:item.archeryIncluded,attackAbility:item.attackAbility,
    bonusOverride:item.bonusOverride,damageOverride:item.damageOverride,animation:item.animation,sheetIndex:item.sheetIndex,damageRiders:item.damageRiders,homebrewId:item.homebrewId,stormWeapon:item.stormWeapon,stormHarpoon:item.stormHarpoon};
  if (unarmed) {result.unarmed=true;result.monkWeapon=true;}
  if (weapon?.type === "R") {
    result.normalRange = range[0];
    result.longRange = range[1];
  }
  if (weapon?.property?.includes("T") && range[0]) {
    result.thrown = {normalRange:range[0], longRange:range[1]};
  }
  return weaponProperties({...result,...Object.fromEntries(['finesse','rangedWeapon','weaponPropertiesEdited','baseWeapon','note','reach','normalRange','longRange'].filter(key=>item[key]!=null).map(key=>[key,item[key]]))});
}

export function partyActor(record) {
  const character = enrichCharacter(record);
  const customSpecies = Boolean(character.rulesDetails.creatureType);
  const {sizeCode}=character.rulesDetails;
  const speed = /^\d+(?:\s*ft\.?)?$/i.test(character.speed) ? Number.parseInt(character.speed,10) : null;
  if (!Number.isFinite(character.maxHp) || !Number.isFinite(character.ac) || speed == null) {
    throw new Error(character.name + " needs maximum HP, AC, and walking speed in the character sheet.");
  }
  const resources = structuredClone(character.resources);
  for (const feature of character.homebrewFeatures ?? []) {
    if (feature.resource) {
      const key = "homebrew:" + feature.id;
      if (!resources[key]) resources[key] = structuredClone(feature.resource);
    }
  }
  const spells = character.spells.map(({name,level,prepared,source,castUsage,castingAbility,grantedBy,reference,timing,stormPower,artificerSpell,importedWorkbook,castSeconds,itemChargeCost}) => {
    const bare = name.split(" (")[0];
    const sourceCode = source == null ? "" : String(source);
    const homebrewSource = /^HB$/i.test(sourceCode) || /^hb\|/i.test(sourceCode);
    const homebrewRef = homebrewSource
      ? (/^hb\|/i.test(sourceCode) ? sourceCode.toLowerCase() : "hb|" + ruleKey(bare))
      : "";
    // Explicit HB (or hb|…) must not fall back to a same-name PHB/catalog spell.
    const keyed = sourceCode && spellByKey((homebrewSource ? homebrewRef : sourceCode.toLowerCase()+"|"+ruleKey(bare)));
    const spell = keyed || (homebrewSource ? null : matchSpell(name));
    const ruleReference = spell ? spellKey(spell) : homebrewRef;
    const time=spell?.time?.[0];
    const duration=castSeconds ?? ({minute:60,hour:3600}[time?.unit] ?? 0)*(time?.number ?? 1);
    const resourceSpellKey = ruleReference || ruleKey(bare);
    const note = spell && ruleKey(name) !== ruleKey(spell.name) ? name : "";
    const customUse = (!spell && !homebrewRef && !reference) || Boolean(!castUsage && /without rolling|no spell slot|charges|unlimited|on snakes|infinite cast/i.test(note));
    const resource = castUsage?.resource ?? (castUsage?.resourceKey ? Object.keys(resources).find(key=>ruleKey(resources[key].name)===castUsage.resourceKey) ?? "missing:"+castUsage.resourceKey :
      castUsage?.maximum ? "spell:"+(castUsage.poolKey ? castUsage.poolKey+(castUsage.each ? ":"+resourceSpellKey : "") : resourceSpellKey) : null);
    if (resource && castUsage.maximum && !castUsage.itemOnly && !resources[resource]) resources[resource] = {
      name:castUsage.poolKey && !castUsage.each ? grantedBy ?? spell?.name ?? bare : spell?.name ?? bare,
      maximum:castUsage.maximum,current:castUsage.maximum,rest:castUsage.rest};
    return {name:spell?.name ?? bare, key:ruleKey(spell?.name ?? bare),
      edition:spell?.edition ?? "2014", level:spell?.level ?? level, note, customUse:customUse || Boolean(castUsage?.ritual), prepared,
      reference:reference ?? ruleReference, timing:timing ?? time?.unit,castUsage:castUsage ? {...castUsage,resource} : undefined,
      ...(importedWorkbook ? {importedWorkbook,castSeconds:duration || undefined,itemChargeCost} : {}),
      castingAbility,grantedBy,stormPower,artificerSpell,components:spell?.components,school:spell?.school};
  });
  const scores = Object.fromEntries(character.abilities.map(({abbr, score, modifier:mod}) => [abbr.toLowerCase(),mod ?? modifier(score)]));
  const saves = Object.fromEntries(character.abilities.map(({abbr, save}) => [abbr.toLowerCase(),save]));
  const abilityText = String(character.spellcastingAbility ?? "").slice(0,3).toLowerCase();
  const spellAbility = typeof character.spellcastingAbility === "number" ? character.spellcastingAbility :
    scores[abilityText] ?? (Number.isFinite(character.spellDC) && Number.isFinite(character.proficiency)
      ? character.spellDC - 8 - character.proficiency : null);
  const attacks = character.attacks.map(attackFromSheet);
  for(const attack of attacks) {
    if(character.classRules?.dedicatedWeapon && ruleKey(attack.baseName ?? attack.name)===ruleKey(character.classRules.dedicatedWeapon)) attack.monkWeapon=true;
  }
  if (character.classRules?.unarmoredMonk && character.classRules.martialDie) {
    const ability = Math.max(scores.str ?? 0,scores.dex ?? 0);
    const damage = "1d"+character.classRules.martialDie+(ability >= 0 ? "+" : "")+ability;
    if (!attacks.some((attack) => /^unarmed strike$/i.test(attack.name))) attacks.push({
      name:"Unarmed Strike",bonus:ability+character.proficiency,damage,type:"bludgeoning",reach:5,unarmed:true,monkWeapon:true,generatedUnarmed:true,
    });
  }
  const xp=xpAtLevel(character.xp,character.level);
  // `economyBase` is the last items/gold/XP this room and the account record agreed on (see character-sync.mjs).
  return applyThundersmith(applyVernalbloom(applyHestiasFury(makeActor({
    economyBase:economyOf({...character,xp}),sheetUpdatedAt:record.sheetUpdatedAt ?? 0,thundersmith:character.thundersmith,stormforgeStocked:character.stormforgeStocked,
    ...([...(character.items ?? []).map(item=>item.name),...(character.importedFeatures ?? [])].some(text=>/adamantine (armor|chain|plate|splint|scale|breastplate|half)/i.test(text)) ? {adamantineArmor:true} : {}),
    strength:character.abilities.find(ability=>ability.abbr==='STR')?.score,items:structuredClone(character.items ?? []),currency:structuredClone(character.currency ?? {}),xp,...(character.journal && {journal:structuredClone(character.journal)}),...(character.stash && {stash:structuredClone(character.stash)}),
    id:"party:" + character.id, side:"party", resolveDeath:true, name:character.name,
    creatureSize:isGreatBeast(character.name) ? 'L' : customSpecies || character.sheetEdits?.size || character.creation?.size || sizeCode==='S' ? sizeCode : undefined,
    ...(customSpecies && {customSpecies:true}),
    ac:character.equipmentBaseAC ?? character.ac, tokenImage:character.tokenImage,
    pixelSprite:character.pixelSprite,pixelPalette:cleanPixelPalette(character.pixelPalette),
    pixelArt:cleanPixelArt(character.pixelArt),
    frame:character.frame,
    loadout:character.loadout ? structuredClone(character.loadout) : undefined,
    equipmentRules:{...legacyEquipment(character),ignoreArmorSpeed:!customSpecies && character.classRules?.edition==='2014' && /\bdwarf\b/i.test(character.species ?? '')},
    hp:character.hp ?? character.maxHp, maxHp:character.maxHp, tempHp:character.tempHp ?? 0,
    initiative:character.initiative ?? scores.dex ?? 0, dex:character.abilities[1]?.score, ability:scores, saves,
    speed,
    ...(Number.isFinite(character.swimSpeed) && character.swimSpeed > 0 ? {swimSpeed: character.swimSpeed} : {}),
    ...(Number.isFinite(character.flySpeed) && character.flySpeed > 0 ? {flySpeed: character.flySpeed} : {}),
    ...(Number.isFinite(character.climbSpeed) && character.climbSpeed > 0 ? {climbSpeed: character.climbSpeed} : {}),
    darkvision:character.rulesDetails.darkvision, attacks, potions:healingItems(character.items),resist:character.resistances,
    classRules:character.classRules,resources,swings:character.classRules?.swings ?? 1,
    feats:[...(character.rulesDetails?.feats ?? [])],
    hitDice:structuredClone(character.rulesDetails?.hitDice ?? {}),
    powerfulBuild:!customSpecies && /\b(?:goliath|firbolg|bugbear|loxodon|centaur|(?<!half-)orc)\b/i.test(character.species ?? ''),
    proficiency:character.proficiency,
    speciesTraits:[...(character.rulesDetails.speciesTraits ?? [])],
    skillBonuses:Object.fromEntries(character.skills.map((skill) => [ruleKey(skill.name),skill.bonus ?? skill.base])),
    proficientSkills:character.rulesDetails.skillTraining.map(ruleKey),
    creatureType:character.rulesDetails.creatureType ?? "humanoid",sleepImmune:!customSpecies && /\b(?:elf|half-elf|eladrin|shadar-kai|drow)\b/i.test(character.species ?? ""),
    spells:[...new Map(spells.map(spell => {
      const origin=spell.stormPower ?? spell.castUsage?.itemId ?? (spell.castUsage?.itemOnly===frostCharges ? frostCharges : null);
      return [origin ? spell.key+":"+origin : spell.key,spell];
    })).values()],
    slots:{...Object.fromEntries(spells.filter(spell => spell.level && !spell.stormPower && !spell.castUsage?.itemOnly).map((spell) =>
      [spell.level,{current:null,maximum:null}])), ...structuredClone(character.spellSlots ?? {})},
    spellAbility, spellDC:character.spellDC, spellAttack:character.spellAttack, level:character.level,
  }))));
}

export function monsterAttack(action) {
  const body = action.entries?.filter((entry) => typeof entry === "string").join(" ") ?? "";
  const bonus = body.match(/\{@hit ([+-]?\d+)\}/)?.[1];
  if (bonus == null) return [];
  const damages = [...body.matchAll(new RegExp("\\{@damage ([^}]+)\\}\\)?\\s+(" + damageTypes + ") damage", "gi"))];
  if (!damages.length || !diceTerms(damages[0][1])) return [];
  const reach = Number(body.match(/reach (\d+) ft/i)?.[1]) || 5;
  const range = body.match(/range (\d+)(?:\/(\d+))? ft/i);
  const actionType = body.match(/\{@atk ([^}]+)/)?.[1] ?? "";
  const proneDC = /^Bites?$/.test(action.name) && /knocked (?:prone|\{@condition prone\})/i.test(body)
    ? Number(body.match(/\{@dc (\d+)\} Strength saving throw/i)?.[1]) || null : null;
  const [first, alternate] = damages;
  // "plus 9 ({@damage 2d8}) poison damage" rides on every hit; anything behind a saving throw or an "if" does not.
  const clean = body.split(/saving throw/i)[0];
  const damageRiders = [...clean.matchAll(new RegExp("plus \\d+ \\(\\{@damage ([^}]+)\\}\\) (" + damageTypes + ") damage(?!\\s+(?:if|when|while)\\b)", "gi"))]
    .filter(match => match[1] !== first[1] || match[2] !== first[2]).map(match => ({formula:match[1], type:match[2].toLowerCase()}));
  const venom = body.match(/\{@dc (\d+)\} Constitution saving throw, taking \d+ \(\{@damage ([^}]+)\}\) poison damage on a failed save, or half/i);
  const numbing = body.match(/\{@dc (\d+)\} Constitution saving throw or be \{@condition poisoned\} for 1 minute\.[^.]{0,40}(?:target|creature) is (?:also )?\{@condition paralyzed\}/i);
  const effect = attackEffect(action, reach);
  const base = {name:action.name, bonus:Number(bonus), damage:first[1], type:first[2], reach, proneDC:proneDC ?? effect.proneDC,spellAttack:actionType.includes("s"),
    ...(effect.onHit ? {onHit:effect.onHit} : {}),
    ...(damageRiders.length ? {damageRiders} : {}),
    ...(venom ? {poisonSave:{dc:Number(venom[1]), damage:venom[2]}} : {}),
    ...(numbing ? {poisonParalysisDC:Number(numbing[1])} : {})};
  const ranged = range ? {normalRange:Number(range[1]), longRange:Number(range[2] || range[1])} : null;
  if (ranged && actionType.includes("m") && actionType.includes("r")) {
    return [base, {...base, ...ranged, name:action.name + " (thrown)", damage:alternate?.[1] ?? first[1]}];
  }
  if (ranged && !actionType.includes("m")) return [{...base, ...ranged}];
  return [base];
}

/** Pull rechargeable legendary/breath style actions from a 5etools action list. */
export function monsterRechargeActions(actions = []) {
  return actions.flatMap((action) => {
    const label = String(action.name ?? "");
    const body = action.entries?.filter((entry) => typeof entry === "string").join(" ") ?? "";
    const tag = label.match(/\{@recharge(?:\s+(\d)(?:\s*-\s*(\d))?)?\}/i) ||
      body.match(/\{@recharge(?:\s+(\d)(?:\s*-\s*(\d))?)?\}/i);
    const field = action.recharge != null ? String(action.recharge) : null;
    if (!tag && !field && !/recharge/i.test(label)) return [];
    const min = Number(tag?.[1] ?? field?.match(/(\d)/)?.[1] ?? 5);
    const max = Number(tag?.[2] ?? 6);
    const damages = [...body.matchAll(new RegExp("\\{@damage ([^}]+)\\}\\)?\\s+(" + damageTypes + ") damage", "gi"))];
    const area = body.match(/(\d+)[- ]foot(?:[- ]long)?(?:\s*,\s*(\d+)[- ]foot[- ]wide)?\s*(?:[- ](cone|line|radius|sphere|cylinder)|\{@variantrule (Cone|Line|Sphere|Cylinder))/i);
    const areaWord = String(area?.[3] ?? area?.[4] ?? "").toLowerCase();
    // Spat or hurled at one creature: no area, only a reach.
    const single = areaWord ? null : body.match(/\b(?:one|a) (?:creature|target)\b[^.]{0,60}?within (\d+) feet/i)?.[1];
    const shape = areaWord === "cone" || areaWord === "line" ? areaWord : areaWord ? "radius" : single ? "point" : null;
    const radius = Number(area?.[1]) || 15;
    const width = Number(area?.[2] ?? body.match(/line (?:that is )?(\d+) feet wide/i)?.[1] ??
      body.match(/(\d+)-foot-wide line/i)?.[1]) || null;
    const within = body.match(/within (\d+) feet/i)?.[1];
    // "within 10 feet of the dragon" / "around itself" bursts are self-centred;
    // ranged bursts are placed at a point the monster can see within their range.
    const selfCentred = /\b(?:within|around)\s+(?:\d+[- ]feet?\s+)?of\s+(?:the|this|itself|it)\b|\bextends out from (?:the|it)\b/i.test(body) ||
      /\bcentred on (?:the|itself|it)\b/i.test(body);
    const range = shape === "radius" ? (selfCentred ? 0 : Number(within ?? radius)) : single ? Number(single) : null;
    // Vrock spores hurt for as long as they cling, not on arrival.
    const linger = /poisoned\}[^.]*?, a target takes \d+ \(\{@damage ([^}]+)\}\) (\w+) damage at the start/i.exec(body);
    const dc = Number(body.match(/\{@dc (\d+)\}/)?.[1] ?? body.match(/\bDC (\d+)/i)?.[1]) || null;
    const saveWord = body.match(/\{@actSave (str|dex|con|int|wis|cha)\b/i)?.[1] ??
      body.match(/\bDC \d+\}?\s+(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\b/i)?.[1];
    const save = saveWord ? saveWord.slice(0, 3).toLowerCase() : null;
    const half = /half (?:as much |that |the )?damage/i.test(body);
    const name = label.replace(/\s*\{@recharge[^}]*\}/gi, "").replace(/\s*\(Recharge[^)]*\)/gi, "").trim() || "Recharge ability";
    const blindsUntilNextTurn=name==='Cinder Breath' && /\{@condition blinded\} until the end of the mephit's next turn/i.test(body);
    return [{
      name, recharge: `${min}-${max}`, ready: true, radius,
      ...(shape ? {shape, ...(shape === "radius" || shape === "point" ? {range} : {length: radius})} : {}),
      ...(width && shape === "line" ? {width} : {}),
      ...(linger ? {condition:'Poisoned', linger:{formula: linger[1], type: linger[2].toLowerCase()}} :
        damages[0] ? {damage: damages[0][1], type: damages[0][2].toLowerCase()} : {}),
      ...(save && dc ? {save, dc} : {}),
      ...(blindsUntilNextTurn ? {condition:'Blinded'} : {}),
      ...(half ? {half: true} : {}),
    }];
  });
}

const COUNTS = {one:1,two:2,three:3,four:4,five:5,six:6};
const NUMBER = "(one|two|three|four|five|six)";
/** A stat block's Multiattack sentence as the swings it grants, or null when it is a single attack or can't be read. */
export function repeatedAttacks(actions, attacks = []) {
  const entry = actions?.find(({name}) => name === "Multiattack")?.entries?.[0];
  if (typeof entry !== "string") return null;
  const text = entry.replace(/\{@\w+ ([^}|]+)[^}]*\}/g, "$1").replace(/\+\d+ /g, "");
  const base = name => name.replace(/ \(thrown\)$/i, "");
  const names = [...new Set(attacks.map(attack => base(attack.name)))];
  if (!names.length) return null;
  const kind = ranged => names.filter(name => attacks.some(attack => base(attack.name) === name && Boolean(attack.normalRange) === ranged));
  // "claws" names Claw, "tentacle" names Tentacles, "hooves" names Hoof.
  const named = phrase => names.filter(name => {
    const stem = name.toLowerCase().replace(/\s*\(.*?\)/g, "").replace(/(\w)s$/, "$1").replace(/[^a-z' -]/g, "").trim();
    return new RegExp("\\b" + stem.replace(/hoof$/, "(?:hoof|hoove)") + "(s|es)?\\b", "i").test(phrase);
  });
  const meant = (adjective, weapon) => {
    const phrase = weapon || adjective;
    if (/^(melee|melee weapon)$/i.test(phrase)) return kind(false);
    if (/^(ranged|ranged weapon)$/i.test(phrase)) return kind(true);
    if (!phrase || /^(weapon|other)$/i.test(phrase)) return names;
    return named(phrase);
  };

  const sentences = text.split(/(?<=\.)\s+/);
  const main = sentences.find(sentence => /\b(makes|can make)\b|\battacks (twice|three times)\b|\buses\b[^.]*\btwice\b/i.test(sentence));
  // A count that depends on the creature's heads or a spell's level is not a fixed routine.
  if (!main || /\b(as many|a number of)\b/i.test(main)) return null;
  let swings = [];
  const add = (count, choices) => { if (choices.length) for (let i = 0; i < count; i++) swings.push(choices); };
  const twice = main.match(/\buses (?:its |his |her )?([\w' -]+?) twice\b/i);
  // "only one of which can be a bite attack": the first swing may be it, the others may not.
  const limited = main.match(/\bonly one of which can be (?:a |an |its |with its )?([\w' -]+?)(?: attack)?[.,]/i);
  if (twice && !/\bmakes\b/i.test(main)) add(2, named(twice[1]));
  else if (limited) {
    const count = COUNTS[main.match(new RegExp("\\b" + NUMBER + "\\b", "i"))?.[1]?.toLowerCase()] ?? 0;
    const once = named(limited[1]), rest = names.filter(name => !once.includes(name));
    add(Math.min(1, count), [...rest, ...once]);
    add(count - 1, rest);
  } else if (/\battacks three times\b/i.test(main) && !/\bmakes\b/i.test(main)) {
    const choices = named(main.split(/\bor twice\b/i)[0]);
    add(3, choices.length ? choices : /\bmelee\b/i.test(main) ? kind(false) : names);
  } else if (/\battacks twice\b/i.test(main)) {
    for (const [, weapon] of main.matchAll(/\bonce with (?:its|his|her|their) ([\w' -]+?)(?=[.,;]| and\b|$)/gi)) add(1, named(weapon));
    if (!swings.length) add(2, names);
  } else {
    const body = main.slice(main.match(/\bmakes?\b/i).index).replace(/^makes?/i, "");
    const first = body.match(new RegExp("\\b" + NUMBER + "\\b", "i"));
    if (!first) return null;
    if (/\bany combination\b|\beither\b|\busing\b[^.]*\bor\b/i.test(body)) {
      const choices = named(body.replace(/\breplace\b.*$/i, ""));
      add(COUNTS[first[1].toLowerCase()], choices.length ? choices : names);
    } else {
      const read = part => {
        const colon = part.indexOf(":");
        const clauses = colon < 0 ? part : part.slice(colon + 1);
        const found = [];
        const clause = new RegExp("\\b" + NUMBER + "\\b(?:\\s+([\\w' -]*?)\\s*\\b(attacks?|strikes?)\\b)?(?:\\s*with\\s+(?:its|his|her|their)\\s+([\\w' -]+?))?(?=[.,;:)]|\\s+and\\b|\\s+or\\b|\\s*$)", "gi");
        for (const [, count, adjective = "", noun, weapon] of clauses.matchAll(clause)) {
          if (!noun && !weapon) continue;
          const phrase = !weapon && /strike/i.test(noun) ? (adjective + " " + noun).trim() : adjective;
          found.push([COUNTS[count.toLowerCase()], meant(phrase, weapon)]);
        }
        return found;
      };
      // "two longsword attacks or two longbow attacks" is either weapon; otherwise the first routine offered.
      const options = body.split(new RegExp(",?\\s+or\\s+(?:it makes\\s+)?(?=" + NUMBER.replace("(", "(?:") + "\\b)", "i")).map(read).filter(list => list.length);
      const [chosen = [], other] = options;
      if (other && chosen.length === 1 && other.length === 1 && chosen[0][0] === other[0][0])
        add(chosen[0][0], [...new Set([...chosen[0][1], ...other[0][1]])]);
      else for (const [count, choices] of chosen) add(count, choices);
    }
  }
  const routine = swings.slice(0, 7).map((choices, index) => ({
    name:choices[0], disadvantage:index === 1 && /second attack has disadvantage/i.test(text),
    ...(choices.length > 1 ? {names:choices} : {}),
  }));
  // A grick's beak only follows tentacles that landed.
  const follow = sentences.map(sentence => sentence.match(/^If that attack hits, .*?\bmake one ([\w' -]+?) attack/i)).find(Boolean);
  const then = follow && named(follow[1])[0];
  if (then && routine.length) routine.push({name:then, disadvantage:false, ifHit:true});
  return routine.length > 1 ? routine : null;
}

// Some books write hit points as a sentence: "127 (17d8 + 51) reduced to 107; …".
const writtenHp = hp => hp?.average ?? (Number(/reduced to (\d+)/.exec(hp?.special ?? "")?.[1] ?? /^(\d+) \(/.exec(hp?.special ?? "")?.[1]) || undefined);

export async function creatureActor({name, source, nickname, hp, side, currentHp, disarmed, named,data:providedData}) {
  const data = providedData ?? await monsterRecord(name, source);
  const bookHp = writtenHp(data?.hp);
  if (!data || !bookHp || !data.ac?.[0]) throw new Error("A full stat block is unavailable for " + name + " (" + source + ").");
  const baseAC = data.ac[0];
  const maxHp = hp ?? bookHp;
  const speed = data.speed?.walk;
  const modeSpeed = (mode) => {
    const value = data.speed?.[mode];
    if (Number.isFinite(value)) return value;
    if (value && Number.isFinite(value.number)) return value.number;
    if (value === true) {
      const walk = typeof speed === "number" ? speed : speed?.number;
      return Number.isFinite(walk) ? walk : null;
    }
    return null;
  };
  const swimSpeed = modeSpeed("swim");
  const flySpeed = modeSpeed("fly");
  const climbSpeed = modeSpeed("climb");
  const tokenArt = data.tokenHref?.type === "internal" ? data.tokenHref.path :
    data.hasToken || data.token ? bestiaryTokenPath(data.token ?? data) : null;
  const plain = disarmed ? [] : data.attacks ?? data.action?.flatMap(monsterAttack) ?? [];
  const {attacks, multiattack, special} = disarmed ? {attacks:plain, multiattack:null} :
    withSpecials(data, plain, data.multiattack ?? repeatedAttacks(data.action,plain));
  // Each creature gets its own copy: spending one wolf's breath must not spend the whole pack's.
  const rechargeActions = disarmed ? [] : data.rechargeActions?.map(action=>({...action})) ?? monsterRechargeActions(data.action);
  const lair = data.legendaryGroup && !disarmed ? lairOptions(await monsterLegendaryGroup(data.legendaryGroup)) : [];
  const abilityTraits = disarmed ? {} : monsterTraitFields(data,{parseAttack:monsterAttack,lair});
  return makeActor({
    name:nickname || data.name, ac:typeof baseAC === "number" ? baseAC : baseAC.ac,
    hp:currentHp ?? maxHp, maxHp,
    side:side ?? (named && data.isNpc ? "neutral" : "hostile"),
    cr:data.cr,rewardXp:Math.floor(xpForCR(data.cr)*(data.restXpMultiplier??1)),loot:disarmed ? [] : (data.attachedItems ?? []).filter(item=>typeof item==='string').map(itemFromReference),lootInitialized:true,rewardsPrepared:true,
    statName:data.name, source:data.source, tokenArt,creatureSize:data.size?.[0],
    // Keen senses are advantage on Perception, which a passive score counts as +5.
    ...creatureSenses(data.senses),passivePerception:Number.isFinite(data.passive) ? data.passive +
      (data.trait?.some(trait=>/^Keen (Smell|Hearing|Sight|Hearing and Smell|Hearing and Sight)$/.test(trait.name)) ? 5 : 0) : undefined,
    ...(data.trait?.some(trait=>trait.name==='Fey Ancestry') ? {sleepImmune:true} : {}),
    ...(data.reaction ? {reactionList:data.reaction} : {}),
    ...(data.trait?.some(trait=>trait.name==='Echolocation') ? {echolocation:true} : {}),
    ...(data.trait?.some(trait=>trait.name==='Incorporeal Movement') ? {incorporeal:true} : {}),
    speed:typeof speed === "number" ? speed : speed?.number ?? 0,
    ...(Number.isFinite(swimSpeed) && swimSpeed > 0 ? {swimSpeed} : {}),
    ...(Number.isFinite(flySpeed) && flySpeed > 0 ? {flySpeed} : {}),
    ...(Number.isFinite(climbSpeed) && climbSpeed > 0 ? {climbSpeed} : {}),
    strength:data.str,dex:data.dex,intelligence:data.int, initiative:modifier(data.dex) ?? 0, level:null,
    ability:Object.fromEntries(abilities.map((key) => [key,modifier(data[key])])),
    saves:Object.fromEntries(Object.entries(data.save ?? {}).map(([key,value]) => [key,Number(value)])),
    creatureType:typeof data.type === "string" ? data.type : data.type?.type,
    packTactics:data.trait?.some((trait) => trait.name === "Pack Tactics"),
    nimbleEscape:data.trait?.some((trait) => trait.name === "Nimble Escape"),
    packLeader:data.trait?.some((trait) => /leadership|pack leader/i.test(trait.name)),
    trait:data.trait, traits:data.trait,
    ...(data.aiRole ? {aiRole:data.aiRole} : {}),
    ...(data.spellcasting ? {spellcasting:true} : {}),
    attacks, multiattack, swings:multiattack?.length ?? 1, ...(special ? {special} : {}),
    rechargeActions, ...(rechargeActions.some((action) => action.ready) ?
      {rechargeReady:rechargeActions.filter((action) => action.ready).map((action) => action.name)} : {}),
    resist:data.resist, immune:data.immune, vulnerable:data.vulnerable, conditionImmune:data.conditionImmune,
    ...abilityTraits,
  });
}

const rect = (x,y,w,h) => [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
export const trainingMap = {
  module:"training", key:"wayfarer-yard", title:"Wayfarer practice yard", width:1050, height:630, size:70,
  cols:15, rows:9, offsetX:0, offsetY:0,
  regions:[
    {id:"entry",entry:{name:"Entry gate", entries:["A field for learning movement, reach, and initiative."]},points:rect(70,70,350,490)},
    {id:"yard",entry:{name:"Practice ring", entries:["The guard acts on its own initiative. Use the terrain tools to mark barriers and difficult squares."]},points:rect(420,70,560,490)},
  ],
};

/** Built-in modules that do not require a 5etools adventure ZIP. */
export function isBuiltinModule(id) {
  return id === "training" || id === "YPHub" || id === "Delve" || id === "custom" || id === "Bout";
}

const YP_W = 4480, YP_H = 3584, YP_SIZE = 128;
const ypCell = (cx, cy, w = 1, h = 1) => rect(cx * YP_SIZE, cy * YP_SIZE, w * YP_SIZE, h * YP_SIZE);
function ypLocation(id,name,area,description) {
  return {id,entry:{name,entries:[{type:"insetReadaloud",entries:[description]}]},points:ypCell(...area)};
}
const ypGeo = {
  width: YP_W, height: YP_H, size: YP_SIZE,
  cols: 35, rows: 28, offsetX: 0, offsetY: 0, cellWidth: YP_SIZE, cellHeight: YP_SIZE,
  sourceGrid: { width: YP_SIZE, height: YP_SIZE, x: 0, y: 0, divisions: 1 },
};

/** Roof art shown when standing on 1st-floor outdoor/street cells. */
export const YP_ROOF_KEY = "/assets/yawning-portal/roof.webp";

function ypFloor({ key, sceneId, title, asset, regions, id, buildingRoofKey }) {
  return {
    module: "YPHub", key, sceneId, id: id ?? sceneId, title, asset, caption: "Yawning Portal",
    artist: "Yawning Portal map pack", regions, ...ypGeo,
    ...(buildingRoofKey ? { buildingRoofKey } : {}),
  };
}

/** Five-floor private hub. Guest floors stack 1st ↔ 2nd ↔ 3rd via shared stair XY. */
export const ypHubMaps = [
  ypFloor({
    key: "/assets/yawning-portal/1st-floor.webp",
    sceneId: "hub:yawning-portal:first",
    id: "yp-first",
    title: "Yawning Portal — First floor",
    asset: "/assets/yawning-portal/1st-floor.webp",
    buildingRoofKey: YP_ROOF_KEY,
    regions: [
      { id: "entry", entry: { name: "Front entrance", entries: [
        { type: "insetReadaloud", entries: ["A crooked noticeboard leans toward the street. Someone has pinned a missing-person notice over a warning about the well. From inside the inn comes the scrape of a winch and the smell of onions."] },
      ] }, points: ypCell(2, 21, 5, 5) },
      ypLocation("kitchen","The Kitchen",[4,6,5,4],"Onions hiss in the fat. Nella tastes the stew with a clean spoon, frowns, and sends a runner looking for the cellar keeper."),
      ypLocation("gilded-wheel","The Gilded Wheel",[3,14,6,6],"The carpet muffles the taproom. You can hear the wheel’s little ball tick past the pockets. Rook’s ledger is shut, but the chair across from him is free."),
      ypLocation("hearth","The Hearth",[19,20,3,3],"Someone has left their boots beside the hearth to dry. One has a note tucked under the tongue: Back before the candle burns out."),
      ypLocation("east-taproom","The Long Tables",[27,8,5,12],"A server squeezes past with six mugs. Here the bets are usually about who comes back up the well, and what they leave behind."),
      { id: "common", entry: { name: "Common room", entries: [
        { type: "insetReadaloud", entries: ["Tables ring the famous well. Durnan keeps an eye on newcomers from the bar."] },
      ] }, points: ypCell(8, 8, 19, 12) },
      { id: "well", entry: { name: "The well", entries: [
        { type: "insetReadaloud", entries: ["A black shaft drops into Undermountain. Durnan’s winch stands ready at the rim."] },
      ] }, points: ypCell(15, 11, 5, 5) },
      { id: "stairs-spiral-se", entry: { name: "Spiral stairs", entries: [
        { type: "insetReadaloud", entries: ["A spiral stair climbs toward the guest floors."] },
      ] }, points: ypCell(27, 18, 3, 3) },
      { id: "stairs-spiral-ne", entry: { name: "Spiral stairs", entries: [
        { type: "insetReadaloud", entries: ["A spiral stair climbs toward the guest floors."] },
      ] }, points: ypCell(27, 5, 3, 3) },
      { id: "stairs-service", entry: { name: "Cellar stairs", entries: [
        { type: "insetReadaloud", entries: ["Stone steps by the kitchen drop into the cellar."] },
      ] }, points: ypCell(2, 5, 3, 3) },
      { id: "stairs-kitchen", entry: { name: "Kitchen stairs", entries: [
        { type: "insetReadaloud", entries: ["Stairs by the kitchen climb to the rooms above."] },
      ] }, points: ypCell(9, 5, 3, 3) },
      { id: "stairs-west-mid", entry: { name: "West stairs", entries: [
        { type: "insetReadaloud", entries: ["A west stairwell climbs toward the guest floors."] },
      ] }, points: ypCell(8, 11, 3, 3) },
      { id: "stairs-balcony-n", entry: { name: "Balcony stairs", entries: [
        { type: "insetReadaloud", entries: ["Wooden stairs on the north wall climb to a balcony above the street."] },
      ] }, points: ypCell(14, 3, 3, 3) },
      { id: "board", entry: { name: "Quest board", entries: [
        { type: "insetReadaloud", entries: ["A battered board near the door holds notices and leads for hire."] },
      ] }, points: ypCell(3, 20, 4, 4) },
    ],
  }),
  ypFloor({
    key: "/assets/yawning-portal/2nd-floor.webp",
    sceneId: "hub:yawning-portal:second",
    id: "yp-second",
    title: "Yawning Portal — Second floor",
    asset: "/assets/yawning-portal/2nd-floor.webp",
    regions: [
      ypLocation("guest-parlor","Guest Parlor",[3,11,5,5],"You hear spoons on porcelain and a very quiet argument about which floor a map depicts. Someone has wiped the blackboard clean except for the word SKULLPORT."),
      ypLocation("map-landing","The Cartographer’s Landing",[15,9,4,4],"Osric’s drying sketches are pegged to a line by the landing. He marks unreliable stairs with two cross strokes that look like rungs."),
      ypLocation("chandlers-table","The Candle Table",[18,17,6,3],"At the candle table, Bran keeps the clean linen apart from the bandages she’s already used. The small tapers still burning are for people who haven’t come back."),
      ypLocation("obaya-alcove","The Appraiser’s Alcove",[26,15,5,4],"A jeweler’s balance and several oilskin wrappers sit on a table. Obaya holds a wet folio over a lamp and watches the ink creep."),
      { id: "stairs-spiral-se", entry: { name: "Spiral stairs", entries: [
        { type: "insetReadaloud", entries: ["Stairs spiral down to the common room and up to the top floor."] },
      ] }, points: ypCell(27, 18, 3, 3) },
      { id: "stairs-spiral-ne", entry: { name: "Spiral stairs", entries: [
        { type: "insetReadaloud", entries: ["Stairs spiral between the guest floors."] },
      ] }, points: ypCell(27, 5, 3, 3) },
      { id: "stairs-kitchen", entry: { name: "Kitchen stairs", entries: [
        { type: "insetReadaloud", entries: ["Stairs by the kitchen return to the common room."] },
      ] }, points: ypCell(9, 5, 3, 3) },
      { id: "stairs-west-mid", entry: { name: "West stairs", entries: [
        { type: "insetReadaloud", entries: ["A stairwell climbs toward the top floor."] },
      ] }, points: ypCell(8, 11, 3, 3) },
      { id: "stairs-balcony-n", entry: { name: "Balcony stairs", entries: [
        { type: "insetReadaloud", entries: ["Balcony stairs drop to the street below."] },
      ] }, points: ypCell(14, 3, 3, 3) },
      { id: "lodging", entry: { name: "Guest rooms", entries: [
        { type: "insetReadaloud", entries: ["A place to plan in private before the next departure."] },
      ] }, points: ypCell(8, 8, 18, 12) },
    ],
  }),
  ypFloor({
    key: "/assets/yawning-portal/3rd-floor.webp",
    sceneId: "hub:yawning-portal:third",
    id: "yp-third",
    title: "Yawning Portal — Third floor",
    asset: "/assets/yawning-portal/3rd-floor.webp",
    regions: [
      ypLocation("quiet-gallery","The Quiet Gallery",[17,15,4,5],"The well is loudest when the room goes quiet. Esvele watches the stairs from a table with two cups and only one chair pulled out."),
      ypLocation("volos-table","Volo’s Table",[23,5,5,3],"Someone has weighted a sheaf of travel notes with an empty mug. The page at the top sketches an alabaster throne with a chipped arm."),
      ypLocation("upper-rail","The Upper Rail",[28,9,4,7],"From here you can see the outline of the hoist and hear conversations travel up the shaft. A copper coin spins to a stop on the rail."),
      ypLocation("linen-passage","The Linen Passage",[7,15,5,5],"Warmth bleeds out of the walls as you turn away from the well. The housekeeper has wedged a folded rag under a door that won’t stop rattling."),
      { id: "stairs-spiral-se", entry: { name: "Spiral stairs", entries: [
        { type: "insetReadaloud", entries: ["Stairs spiral back down through the guest floors."] },
      ] }, points: ypCell(27, 18, 3, 3) },
      { id: "stairs-spiral-ne", entry: { name: "Spiral stairs", entries: [
        { type: "insetReadaloud", entries: ["Stairs spiral back down through the guest floors."] },
      ] }, points: ypCell(27, 5, 3, 3) },
      { id: "stairs-west-mid", entry: { name: "West stairs", entries: [
        { type: "insetReadaloud", entries: ["Stairs return to the second floor."] },
      ] }, points: ypCell(8, 11, 3, 3) },
      { id: "lodging", entry: { name: "Upper lodging", entries: [
        { type: "insetReadaloud", entries: ["More lodging above the bustle of the common room."] },
      ] }, points: ypCell(8, 8, 18, 12) },
    ],
  }),
  ypFloor({
    key: "/assets/yawning-portal/roof.webp",
    sceneId: "hub:yawning-portal:roof",
    id: "yp-roof",
    title: "Yawning Portal — Roof",
    asset: "/assets/yawning-portal/roof.webp",
    regions: [
      { id: "entry", entry: { name: "Rooftop", entries: ["Wind off the city. The street sprawls far below."] }, points: ypCell(12, 12, 10, 8) },
    ],
  }),
  ypFloor({
    key: "/assets/yawning-portal/cellar.webp",
    sceneId: "hub:yawning-portal:cellar",
    id: "yp-cellar",
    title: "Yawning Portal — Cellar",
    asset: "/assets/yawning-portal/cellar.webp",
    regions: [
      { id: "stairs-service", entry: { name: "Cellar stairs", entries: [
        { type: "insetReadaloud", entries: ["The kitchen goes quiet behind you. Cool air and the smell of damp oak rise from the stairs."] },
      ] }, points: ypCell(7, 4, 2, 2) },
      ypLocation("entry","The Cellar",[3,6,7,5],"Bram has set a lantern on a cask hoop. Chalk slashes on the barrels tell him which are full, which have been tapped, and which must not be opened."),
      ypLocation("cask-aisle","The Cask Aisle",[4,11,5,6],"Something drips among the barrels. One cask has two fresh chalk stripes and a wet line running beneath it."),
      ypLocation("cold-stone","The Cold Wall",[4,17,5,3],"A draft comes through an older seam in the south wall. The air smells of wet stone. There’s no doorway here."),
    ],
  }),
];

// Drawn as pixel isometric from its own floor plan, not from artwork.
// wild-areas.mjs adds the open country after this.
ypHubMaps.push(driftwoodMap);

/** Hardcoded Cragmaw Hideout stub for hub depart when the archive is not attached yet. */
const cragmawSource = { width: 165, height: 165, x: -7, y: -13, divisions: 1 };
export const cragmawHideoutMap = {
  module: "LMoP",
  key: "adventure/LMoP/Cragmaw Hideout.webp",
  id: "1ab",
  title: "Cragmaw Hideout",
  caption: "Goblin Arrows",
  /** Fog of war belongs on for this dungeon unless its scene explicitly cleared fog. */
  fogDefault: true,
  asset: "adventure/LMoP/Cragmaw Hideout.webp",
  artist: "Mike Schley",
  width: 4937,
  height: 3439,
  sourceGrid: cragmawSource,
  legacyGrid: legacyGeometry({ size: 165, offsetX: -7, offsetY: -13 }, 4937, 3439),
  ...gridGeometry({ width: 4937, height: 3439, sourceGrid: cragmawSource }),
  regions: [
    { id: "entry", entry: { name: "Cave mouth", entries: [
      { type: "insetReadaloud", entries: ["The goblin trail ends at a damp cave mouth. Somewhere inside, a captive waits."] },
    ] }, points: rect(995, 2620, 600, 640) },
  ],
};

/**
 * Maps whose fog of war defaults on even when a Map Studio template saved it off or cleared it.
 * Once the default has been applied to a scene, its fog setting belongs to the players.
 */
export function mapFogDefault(map) {
  if (!map) return false;
  if (map.fogDefault === true) return true;
  if (map.module === "LMoP" && map.id === "1ab") return true;
  return /cragmaw\s*hideout/i.test(String(map.key ?? ""));
}

/**
 * Fog defaults on for fresh scenes. Maps with an authored fog default (Cragmaw Hideout) turn on
 * even when a saved Map Studio template left fog off or cleared it. The decision is recorded once
 * per scene so a later manual toggle, persisted in the scene, is respected on the next visit.
 */
export function applySceneFogDefault(map, scene) {
  if (!scene) return scene;
  if (mapFogDefault(map) && scene.fogDefaultApplied !== true) {
    scene.fogEnabled = true;
    scene.fogCleared = false;
    scene.fogDefaultApplied = true;
  } else if (scene.fogEnabled == null) {
    scene.fogEnabled = true;
  }
  return scene;
}

/**
 * Prefer the full archive Cragmaw map (regions + roster hooks). The stub alone cannot
 * populate goblins/Sildar because authored rooms use 5etools area ids (021, 02f, …).
 */
export async function resolveExpeditionMap(destination) {
  const stub = destination ?? cragmawHideoutMap;
  // A delve's floor is grown from its plan at the moment the room is made.
  if (stub.module === "Delve" && !stub.pixel) return delveMap(stub);
  // Ambush (and other non-hideout LMoP stubs) keep their authored geometry.
  if (stub.module !== "LMoP" || stub.id !== "1ab") return structuredClone(stub);
  try {
    const maps = await moduleMaps("LMoP");
    const full = maps.find((entry) => entry.id === "1ab" && !/\(player\)/i.test(entry.title ?? ""))
      ?? maps.find((entry) => /cragmaw\s*hideout/i.test(entry.title ?? "") && !/player/i.test(entry.title ?? ""));
    if (full?.regions?.length > 1) {
      // The archive map replaces the stub but keeps the authored fog default.
      return {...structuredClone(full), ...(mapFogDefault(stub) ? {fogDefault: true} : {})};
    }
  } catch {
    // Archive missing or unreadable — keep the stub.
  }
  return structuredClone(stub);
}

// Painted dungeons live in this browser; the builder's module hands them over once it loads.
let customMaps = () => [];
export function registerCustomMaps(maps) { customMaps = maps; }

export function moduleMapsOrBuiltin(id) {
  if (id === "custom") return customMaps();
  if (id === "training") return [trainingMap];
  if (id === "YPHub") return ypHubMaps.map((entry) => structuredClone(entry));
  if (id === "Delve" || id === "Bout") return [];
  return null;
}

export function trainingActors() {
  return [
    makeActor({name:"Rowan", side:"party", creatureType:"humanoid", resolveDeath:true, hp:21, maxHp:21, ac:16, initiative:2, dex:14, x:3,y:4,
      attacks:[{name:"Longsword", bonus:4, damage:"1d8+2", type:"slashing", reach:5}]}),
    makeActor({name:"Practice guard", creatureType:"humanoid", hp:11, maxHp:11, ac:13, initiative:1, dex:12, x:8,y:4,
      statName:"Guard",source:"MM",tokenArt:bestiaryTokenPath({name:"Guard",source:"MM"}),
      attacks:[{name:"Spear", bonus:3, damage:"1d6+1", type:"piercing", reach:5,
        thrown:{normalRange:20,longRange:60}}]}),
  ];
}
