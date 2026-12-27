export const xpThresholds = [0,300,900,2700,6500,14000,23000,34000,48000,64000,
  85000,100000,120000,140000,165000,195000,225000,265000,305000,355000];
const freeAdvancementLevel = 6;

export function levelFromEarnedXp(xp) {
  return xpThresholds.findLastIndex(required => required <= Math.max(0, Number(xp) || 0)) + 1;
}

/** XP after being raised to a level by hand or by the wizard: never short of that level's minimum. */
export const xpAtLevel = (xp, level) =>
  Math.max(Number(xp) || 0, xpThresholds[Math.min(xpThresholds.length, Math.max(1, Number(level) || 1)) - 1]);

/** How far a hero has come from their level's minimum toward the next one, for the XP bars. */
export function xpProgress(level, xp) {
  const at = Math.min(xpThresholds.length, Math.max(1, Number(level) || 1)), have = xpAtLevel(xp, at);
  if (at === xpThresholds.length) return {level: at, have, next: null, part: 1, ready: false};
  const floor = xpThresholds[at - 1], next = xpThresholds[at];
  return {level: at, have, next, part: Math.min(1, (have - floor) / (next - floor)), ready: have >= next};
}

export function creationLevelCap(highestLevel = 1) {
  return Math.max(1, Math.min(10, Math.ceil(highestLevel / 2)));
}

export function characterXp(character) {
  if (character?.sheetEdits && Object.hasOwn(character.sheetEdits, 'xp')) return Number(character.sheetEdits.xp) || 0;
  return Number(character?.xp) || 0;
}

export const characterLevel = character => Number(character?.sheetEdits?.level ?? character?.level) || 1;

/** Heroes levelled by hand before XP came with the level are still short of it: make up the difference. */
export function settleLevelXp(character) {
  const had = characterXp(character), xp = xpAtLevel(had, characterLevel(character));
  if (xp > had) {
    character.xp = xp;
    if (character.sheetEdits && Object.hasOwn(character.sheetEdits, 'xp')) character.sheetEdits.xp = xp;
  }
  return character;
}

/** True when account XP has crossed the next 2014 level threshold and the character is below 20. */
export function canLevelFromXp(character) {
  const level = characterLevel(character);
  return level < 20 && levelFromEarnedXp(characterXp(character)) > level;
}

export function canLevelUp(character) {
  return Boolean(character) && (characterLevel(character) < freeAdvancementLevel || canLevelFromXp(character));
}

/** The guided wizard is offered in the tavern, or after a rest the party actually finished. */
export function levelUpOffered(character, {tavern = false, rested = false} = {}) {
  return (tavern || rested) && canLevelUp(character);
}
