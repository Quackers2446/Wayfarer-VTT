// What the pointer last met on the 2.5D board: a figure, the planks of a bridge, or the ground. A square
// can hold two creatures, one over the other, so the square alone does not say which one is meant.
let last=null;

/** `x` and `y` are the square; `actor` the figure met, if any; `onDeck` and `altitudeFt` the height there. */
export const notePick=pick=>{last=pick;};
export const pickedAt=(x,y)=>last&&last.x===x&&last.y===y ? last : null;
