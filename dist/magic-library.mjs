// Every official magic item, fetched only when someone goes looking for one.
import {itemFromRecord,variantName} from './magic-item-records.mjs';

let library = null, loading = null;
export const loadMagicItems = () => loading ??= fetch('magic-items.json').then(response => {
  if (!response.ok) throw Error('The item library could not be loaded.');
  return response.json();
}).then(data => library = data).catch(error => {loading = null; throw error;});

/** Names that can be typed into the item editor, each with a line about what the game does for it. */
export function magicItemEntries() {
  if (!library) return [];
  const about = record => [record.coverage === 'full' ? 'Fully automated.' : record.coverage === 'partial' ? 'Partly automated.' : 'Rules shown on the sheet.',
    record.description ?? ''].join(' ');
  // The empty note keeps the editor's notes box for what the player writes.
  const entry = (name, record) => ({name, source: record.source, note: '', entries: [about(record)]});
  return [...library.items.map(record => entry(record.name, record)),
    ...library.variants.flatMap(record => record.bases.map(base => entry(variantName(record, base), record)))];
}

/** A fresh copy of the named item, or null. "Flame Tongue Greatsword" and the like are made to order. */
export function createMagicItem(name, instanceId = crypto.randomUUID()) {
  if (!library) return null;
  const wanted = String(name).trim().toLowerCase();
  let item = null;
  const record = library.items.find(entry => entry.name.toLowerCase() === wanted);
  if (record) item = itemFromRecord(record);
  else for (const variant of library.variants) {
    const base = variant.bases.find(entry => variantName(variant, entry).toLowerCase() === wanted);
    if (base) {item = itemFromRecord(variant, base); break;}
  }
  return item && {...item, instanceId, quantity: 1};
}
