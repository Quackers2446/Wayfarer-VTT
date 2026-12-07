import {isDungeonOpening,WDMM_ARTWORK,WDMM_OVERVIEW,WDMM_PLAYER_BOUNDS} from "./adventure-library/wdmm/dungeon-level.mjs";
import {mapArtworkTiles} from "./map-artwork-tiles.mjs";

export async function loadUndermountainArtwork(map,decode,{signal,onTile}={}) {
  if (!isDungeonOpening(map)) return null;
  try {
    const response=await fetch(WDMM_OVERVIEW,{signal});
    if (!response.ok) return null;
    const image=await decode(await response.blob(),map);
    if (!image) return null;
    image.detailTiles=mapArtworkTiles(WDMM_ARTWORK,()=>onTile?.(image));
    return image;
  } catch {
    return null;
  }
}

export function alignUndermountainFallback(map,image,asset) {
  if (image && isDungeonOpening(map) && asset===map.playerAsset) image.artworkBounds=WDMM_PLAYER_BOUNDS;
  return image;
}
