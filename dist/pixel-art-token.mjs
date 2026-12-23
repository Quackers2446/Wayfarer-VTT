// A player's drawing as ordinary token art, for flat maps and portraits.
import {composePixelArt, pixelArtKey} from './pixel-art.mjs';
import {paintDrawing} from './pixel/art.mjs';

const made = new WeakMap(), byKey = new Map();
const MAX_DRAWN_PORTRAITS = 32;
export function drawnTokenArtwork(actor) {
  const drawing = actor.side === 'party' && !actor.wildShape && actor.pixelSprite === 'custom' && actor.pixelArt;
  if (!drawing) return null;
  if (made.has(drawing)) return made.get(drawing);
  const key = pixelArtKey(drawing);
  let art = byKey.get(key);
  if (art) byKey.delete(key);
  else {
    const {cells} = composePixelArt(drawing);
    const image = document.createElement('canvas'), small = paintDrawing(document.createElement('canvas'), cells);
    image.width = image.height = 256;
    const c = image.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(small, 0, 0, 256, 256);
    // The token painter reads an image's natural size.
    art = {image: Object.assign(image, {naturalWidth: 256, naturalHeight: 256}), path: key, type: 'character'};
  }
  byKey.set(key, art);
  if (byKey.size > MAX_DRAWN_PORTRAITS) byKey.delete(byKey.keys().next().value);
  made.set(drawing, art);
  return art;
}
