// "Has this changed?" for big data that is edited in place, such as wall and door lists.
// Comparing against a flat private copy is exact and allocates nothing while the answer is no,
// which is far cheaper than stringifying tens of kilobytes on every sight check.
const seen = new WeakMap();
const OPEN = Symbol('object'), CLOSE = Symbol('end'), LIST = Symbol('array');
let issued = 0;

function record(value, out) {
  if (value === null || typeof value !== 'object') {out.push(value); return;}
  if (Array.isArray(value)) {
    out.push(LIST);
    for (let i = 0; i < value.length; i++) record(value[i], out);
  } else {
    out.push(OPEN);
    for (const key in value) {out.push(key); record(value[key], out);}
  }
  out.push(CLOSE);
}

// Returns the next unread position, or -1 at the first difference.
function match(value, copy, at) {
  if (value === null || typeof value !== 'object') return Object.is(copy[at], value) ? at + 1 : -1;
  if (Array.isArray(value)) {
    if (copy[at++] !== LIST) return -1;
    for (let i = 0; i < value.length; i++) if ((at = match(value[i], copy, at)) < 0) return -1;
  } else {
    if (copy[at++] !== OPEN) return -1;
    for (const key in value) {
      if (copy[at++] !== key || (at = match(value[key], copy, at)) < 0) return -1;
    }
  }
  return copy[at] === CLOSE ? at + 1 : -1;
}

/**
 * A number that changes only when the object's contents do. Primitives are returned as they are.
 * Pass a `slot` to compare successive objects that stand for the same thing, such as rebuilt copies.
 */
export function changeStamp(value, slot = value) {
  if (value === null || typeof value !== 'object') return value;
  const prior = seen.get(slot);
  if (prior && match(value, prior.copy, 0) === prior.copy.length) return prior.stamp;
  const copy = [];
  record(value, copy);
  seen.set(slot, {copy, stamp: ++issued});
  return issued;
}
