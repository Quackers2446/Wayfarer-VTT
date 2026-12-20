// A player's drawing as ordinary token art, for flat maps and portraits.
import {composePixelArt, pixelArtKey} from './pixel-art.mjs';
import {paintDrawing} from './pixel/art.mjs';

const made = new WeakMap(), byKey = new Map();
export function drawnTokenArtwork(actor) {
  const drawing = actor.side === 'party' && !actor.wildShape && actor.pixelSprite === 'custom' && actor.pixelArt;
  if (!drawing) return null;
  if (made.has(drawing)) return made.get(drawing);
  const key = pixelArtKey(drawing);
  let art = byKey.get(key);
  if (!art) {
    const {cells} = composePixelArt(drawing);
    const image = document.createElement('canvas'), small = paintDrawing(document.createElement('canvas'), cells);
    image.width = image.height = 256;
    const c = image.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(small, 0, 0, 256, 256);
    // The token painter reads an image's natural size.
    art = {image: Object.assign(image, {naturalWidth: 256, naturalHeight: 256}), path: key, type: 'character'};
    byKey.set(key, art);
  }
  made.set(drawing, art);
  return art;
}
