/** A map may bring its own way of being drawn. Without one, the flat canvas board is used. */
const views = new Map();
export const registerBoardView = (key, view) => views.set(key, view);
export const boardViewFor = key => views.get(key);
/** The map a local (not shared) table should open on, when a view asks for one. */
export const openingBoardView = () => [...views.values()].find(view => view.opening);

/** Where map pixels land on screen. A custom surface answers for itself; a flat one is a plain stretch. */
export function boardProjection(surface, map, bounds = surface.getBoundingClientRect()) {
  const custom = surface.boardProjection?.(map);
  if (custom) return custom;
  const scaleX = bounds.width / map.width, scaleY = bounds.height / map.height;
  return {
    scaleX, scaleY,
    point: (x, y) => ({x: bounds.left + x * scaleX, y: bounds.top + y * scaleY}),
    unproject: (x, y) => ({x: (x - bounds.left) / scaleX, y: (y - bounds.top) / scaleY}),
  };
}
