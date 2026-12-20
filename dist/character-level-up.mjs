import {abilityModifiers, proficiencyFor} from "./attack-scaling.mjs";
import {addableClasses,enrichCharacter} from "./character-rules.mjs";

export const levelAbilities = {
  str:"Strength",dex:"Dexterity",con:"Constitution",int:"Intelligence",wis:"Wisdom",cha:"Charisma",
};

export function levelUpClasses(character) {
  const classes = character.rulesDetails?.classDetails?.classes ?? [];
  return character.rulesDetails?.edition === "2014" && character.level < 20 && classes.length &&
    classes.every(cls => cls.level && cls.hitDie) &&
    classes.reduce((total,cls) => total+cls.level,0) === character.level ? classes : [];
}

export function remainingAfterIncrease(previous, next) {
  if (!Number.isFinite(previous?.current)) return next.current ?? next.maximum;
  if (!Number.isFinite(previous.maximum)) return Math.min(previous.current,next.maximum);
  return Math.max(0, Math.min(next.maximum, next.maximum - (previous.maximum-previous.current)));
}

function increases(edits, scores, choice, advancement) {
  const option = choice.options.find(entry => entry.id === advancement.id && !entry.disabled);
  if (!option) throw new Error("Choose an ability score improvement or an available feat.");
  const add = (key, amount, max = 20) => {
    const score = edits.scores?.[key] ?? scores[key];
    if (!Number.isFinite(score) || !(key in levelAbilities)) throw new Error("Choose an ability with a recorded score.");
    if (score+amount > max) throw new Error(levelAbilities[key]+" cannot exceed "+max+" with this improvement.");
    (edits.scores ??= {})[key] = score+amount;
  };
  if (option.id === "asi") {
    add(advancement.first,advancement.second ? 1 : 2);
    if (advancement.second) {
      if (advancement.first === advancement.second) throw new Error("Choose two different abilities, or put both points in one.");
      add(advancement.second,1);
    }
    const note = advancement.second ? "+1 "+levelAbilities[advancement.first]+", +1 "+levelAbilities[advancement.second]
      : "+2 "+levelAbilities[advancement.first];
    edits.featureNotes = {...edits.featureNotes,[choice.id]:note};
  } else if (option.ability?.length) {
    const grants = option.ability[Number(advancement.variant) || 0];
    if (!grants) throw new Error("Choose an ability increase allowed by the feat.");
    for (const key of Object.keys(levelAbilities)) if (grants[key]) add(key,grants[key],grants.max);
    if (grants.choose) {
      const selected = [...new Set(advancement.featAbilities ?? [])];
      if (selected.length !== (grants.choose.count ?? 1) || selected.some(key => !grants.choose.from?.includes(key))) {
        throw new Error("Choose the ability scores granted by "+option.name+".");
      }
      for (const key of selected) add(key,grants.choose.amount ?? 1,grants.max);
      edits.featureNotes = {...edits.featureNotes,[choice.id]:selected.map(key => levelAbilities[key]).join(", ")};
    } else if (grants.weighted) {
      throw new Error("This feat’s ability increases require editing the sheet directly.");
    }
  }
  edits.featureChoices = {...edits.featureChoices,[choice.id]:[option.id]};
}

export function planLevelUp(record, {classId, subclassId, hpRoll, advancement, selections = {}} = {}) {
  const before = enrichCharacter(record);
  const classes = levelUpClasses(before);
  const adding = String(classId ?? "").startsWith("new:")
    ? classes.length && addableClasses(before).find(entry => entry.id === classId) : null;
  if (String(classId ?? "").startsWith("new:") && !adding) throw new Error("This character does not meet the requirements for that class.");
  let cls = adding || (classes.find(entry => entry.id === classId) ?? classes[0]);
  if (!cls) throw new Error("Record your class levels before leveling up.");
  const level = before.level+1;
  const classLevel = cls.level+1;
  const edits = {
    ...structuredClone(record.sheetEdits ?? {}),
    level,classLevels:Object.fromEntries(classes.map(entry => [entry.id,entry.level+Number(entry.id === cls.id)])),
  };
  if (adding) {
    edits.characterClass = before.characterClass+" / "+adding.name+" ("+adding.source+")";
    // Saving throws and starting hit points stay with the class the character began in.
    edits.startingClass = before.startingClass || classes[0].name;
    edits.classLevels[adding.key] = 1;
    if (subclassId) (edits.subclasses ??= {})[adding.key] = subclassId;
  }
  const proficiency = (before.proficiency ?? proficiencyFor(before.level))+proficiencyFor(level)-proficiencyFor(before.level);
  if (proficiency !== before.proficiency) edits.proficiency = proficiency;
  if (adding) {
    cls = enrichCharacter({...record,sheetEdits:edits}).rulesDetails.classDetails.classes.find(entry => entry.name === adding.name);
    if (!cls) throw new Error("That class could not be added to this sheet.");
  }
  const chooseSubclass = adding ? classLevel >= cls.subclassLevel : !cls.subclassId && classLevel >= cls.subclassLevel;
  if (chooseSubclass && cls.subclasses.some(entry => entry.id === subclassId)) {
    (edits.subclasses ??= {})[cls.id] = subclassId;
  }
  const preview = () => enrichCharacter({...record,sheetEdits:edits});
  const previousDetails = before.rulesDetails.classDetails;
  let after = preview();
  const choicesFor = (sheet) => {
    const previous = new Map(previousDetails.choices.map(choice => [choice.id,choice]));
    return sheet.rulesDetails.classDetails.choices.filter(choice => {
      const old = previous.get(choice.id);
      if (!old || choice.count > old.count) return true;
      if (choice.kind==='plans' && choice.id.startsWith(cls.id+'|')) return true;
      if (!["spells","prepared","spellbook"].includes(choice.kind)) return false;
      const oldOptions = new Set(old.options.map(option => option.id));
      return choice.options.some(option => !oldOptions.has(option.id));
    });
  };
  const improvement = choicesFor(after).find(choice => choice.kind === "advancement");
  if (improvement) {
    const previousFeats = new Set((before.rulesDetails.feats ?? []).map(name => name.toLowerCase()));
    improvement.options = improvement.options.filter(entry => entry.id === "asi" || entry.repeatable || !previousFeats.has(entry.name.toLowerCase()));
    if (advancement?.id) {
      const scores = Object.fromEntries(before.abilities.map(({abbr,score}) => [abbr.toLowerCase(),score]));
      increases(edits,scores,improvement,advancement);
      after = preview();
    }
  }
  const applied = new Set();
  // A parent choice can unlock dependent choices, such as the spells granted by an invocation.
  while (true) {
    const choices = choicesFor(after).filter(({id,kind}) => kind !== "advancement" && !applied.has(id) &&
      (Object.hasOwn(selections.featureChoices ?? {},id) || Object.hasOwn(selections.featureNotes ?? {},id)));
    if (!choices.length) break;
    for (const {id} of choices) {
      applied.add(id);
      for (const key of ["featureChoices","featureNotes"]) {
        if (Object.hasOwn(selections[key] ?? {},id)) (edits[key] ??= {})[id] = selections[key][id];
      }
    }
    after = preview();
  }
  const previousCon = abilityModifiers(before).con;
  const con = abilityModifiers(after).con;
  const fixedGain = Math.floor(cls.hitDie/2)+1;
  const roll = hpRoll === "" || hpRoll == null ? fixedGain : Number(hpRoll);
  if (!Number.isInteger(roll) || roll < 1 || roll > cls.hitDie) throw new Error("Enter a hit die roll from 1 to "+cls.hitDie+".");
  const basicGain = Math.max(1,roll+(con ?? 0)) + ((con ?? 0)-(previousCon ?? 0))*before.level;
  const fixedBefore = before.rulesDetails.fixedMaximum;
  const fixedAfter = after.rulesDetails.fixedMaximum;
  const baselineGain = Math.max(1,fixedGain+(con ?? 0)) + ((con ?? 0)-(previousCon ?? 0))*before.level;
  const hpGain = basicGain + (Number.isFinite(fixedAfter) && Number.isFinite(fixedBefore) ? fixedAfter-fixedBefore-baselineGain : 0);
  if (Number.isFinite(before.maxHp)) {
    edits.maxHp = Math.max(1,before.maxHp+hpGain);
    if (Number.isFinite(before.hp)) edits.hp = Math.max(0,Math.min(edits.maxHp,before.hp+(before.hp > 0 ? hpGain : 0)));
  } else if (Number.isFinite(fixedAfter)) {
    edits.maxHp = Math.max(1,fixedAfter+roll-fixedGain);
  }
  if (Number.isFinite(con)) {
    if (edits.maxHp != null) edits.maxHpCon = con;
    if (edits.hp != null) edits.hpCon = con;
  }
  for (const [rank,maximum] of Object.entries(after.rulesDetails.slotCapacity)) {
    if (maximum === before.rulesDetails.slotCapacity[rank]) continue;
    const current = remainingAfterIncrease(before.spellSlots[rank],{maximum});
    (edits.slots ??= {})[rank] = {maximum,current};
  }
  for (const [key,pool] of Object.entries(after.resources)) {
    const old = before.resources[key];
    if (old?.maximum === pool.maximum && old?.slotLevel === pool.slotLevel) continue;
    (edits.resources ??= {})[key] = remainingAfterIncrease(old,pool);
  }
  after = preview();
  const existing = new Set(previousDetails.features.map(feature => feature.id));
  const features = after.rulesDetails.classDetails.features.filter(feature => !existing.has(feature.id));
  return {before,after,cls,classLevel,edits,chooseSubclass,improvement,hpGain,fixedGain,features,
    choices:choicesFor(after).filter(choice => choice.kind !== "advancement")};
}

/** Copy a committed level onto a room actor without refilling HP or spent spell slots. */
export function projectLevelOntoActor(actor, sheet) {
  const oldMaximum = actor.maxHp;
  if (sheet?.level != null) actor.level = sheet.level;
  if (Number.isFinite(sheet?.maxHp)) {
    actor.maxHp = sheet.maxHp + (actor.aid ?? 0);
    const gain = Math.max(0, actor.maxHp - (oldMaximum ?? actor.maxHp));
    actor.hp = Math.min((actor.hp ?? 0) + ((actor.hp ?? 0) > 0 ? gain : 0), actor.maxHp);
  }
  if (sheet?.slots) {
    actor.slots ??= {};
    for (const [rank, slot] of Object.entries(sheet.slots)) {
      const existing = actor.slots[rank];
      const extra=Number(actor.efaDrainedRank===Number(rank));
      const maximum = slot.maximum == null ? existing?.maximum ?? null : slot.maximum+extra;
      const current = maximum == null ? existing?.current ?? slot.current ?? null
        : remainingAfterIncrease(existing, {...slot, maximum});
      actor.slots[rank] = {maximum, current};
    }
  }
  return actor;
}
