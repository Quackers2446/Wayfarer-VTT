// Turns a library record (dist/magic-items.json, or a chest find) into an item for someone's pack.
// No imports: chest rolls use it and have to give the same answer on every screen.
const titled = name => name.replace(/\b[a-z]/g, letter => letter.toUpperCase()).replace(/ Of /g, ' of ');

export const variantName = (variant, base) => (variant.prefix + base + variant.suffix).replace(/ Armor( of [\w ]+)? Armor$/, ' Armor$1');

export function itemFromRecord(record, base) {
  const name = base ? variantName(record, base) : record.name;
  const item = {name, reference: record.source.toLowerCase() + '|' + name.toLowerCase(), magic: true, rarity: record.rarity,
    wondrous: record.wondrous ?? record.id, attunement: Boolean(record.attunement), unidentified: false};
  for (const key of ['bonuses', 'enhancement', 'effects', 'formula', 'slot', 'classes', 'curseBound', 'description', 'manual']) {
    if (record[key] != null) item[key] = structuredClone(record[key]);
  }
  const kind = base ?? (record.base ? titled(record.base) : null);
  if (record.category === 'weapon' && kind) Object.assign(item, {weapon: true, baseWeapon: kind});
  if (record.category === 'armor' && kind) item.baseArmor = kind;
  return item;
}
