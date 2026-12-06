import {fileURLToPath} from "node:url";
import {mkdir} from "node:fs/promises";
import sharp from "./map-bake/node_modules/sharp/lib/index.js";
import {undermountainMap,WDMM_ARTWORK} from "../dist/adventure-library/wdmm/dungeon-level.mjs";

const folder = new URL("../dist/assets/DungeonOfTheMadMageL1/",import.meta.url);
const source = sharp(fileURLToPath(new URL("Level1COMP_LR_Reddit.jpg",folder)));
const metadata = await source.metadata();
if (metadata.width!==WDMM_ARTWORK.width || metadata.height!==WDMM_ARTWORK.height) {
  throw new Error("The composite dimensions changed. Register the artwork again before building the preview.");
}

// Register the composite to the reference grid from the well and relief hall.
const {scale:pixelsPerReferencePixel,x,y,tileSize}=WDMM_ARTWORK;
const overviewScale = .5;
const width = Math.round(undermountainMap.width*overviewScale);
const height = Math.round(undermountainMap.height*overviewScale);
const aligned = await source.clone().resize({
  width:Math.round(metadata.width/pixelsPerReferencePixel*overviewScale),
  height:Math.round(metadata.height/pixelsPerReferencePixel*overviewScale),
  fit:"fill",
}).toBuffer();
await sharp({create:{width,height,channels:3,background:"#292c2a"}})
  .composite([{input:aligned,left:Math.round(-x/pixelsPerReferencePixel*overviewScale),
    top:Math.round(-y/pixelsPerReferencePixel*overviewScale)}])
  .webp({quality:84})
  .toFile(fileURLToPath(new URL("level-1-overview.webp",folder)));
const tileDirectory=new URL("tiles/",folder);
await mkdir(tileDirectory,{recursive:true});
const {data,info}=await source.clone().removeAlpha().raw().toBuffer({resolveWithObject:true});
for (let row=0;row<Math.ceil(info.height/tileSize);row++) {
  const jobs=[];
  for (let col=0;col<Math.ceil(info.width/tileSize);col++) {
    const left=col*tileSize,top=row*tileSize;
    jobs.push(sharp(data,{raw:{width:info.width,height:info.height,channels:info.channels}})
      .extract({left,top,width:Math.min(tileSize,info.width-left),height:Math.min(tileSize,info.height-top)})
      .webp({quality:84}).toFile(fileURLToPath(new URL(col+"-"+row+".webp",tileDirectory))));
  }
  await Promise.all(jobs);
}
console.log("Wrote the local Undermountain overview and detail tiles.");
