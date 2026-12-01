const xpThresholds = [0,300,900,2700,6500,14000,23000,34000,48000,64000,
  85000,100000,120000,140000,165000,195000,225000,265000,305000,355000];

export function levelFromEarnedXp(xp) {
  return xpThresholds.findLastIndex(required => required <= Math.max(0, Number(xp) || 0)) + 1;
}

export function creationLevelCap(highestLevel = 1) {
  return Math.max(1, Math.min(10, Math.ceil(highestLevel / 2)));
}
