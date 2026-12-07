import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const [input,directory] = process.argv.slice(2);
if (!input || !directory) throw Error('Usage: node unpack-review.mjs <export.json> <scratch-directory>');
const review = JSON.parse(await readFile(input,'utf8'));
if (review.version!==1 || typeof review.reviewId!=='string' || !Array.isArray(review.candidates) || review.candidates.length>18) {
  throw Error('Choose a Map Studio visual review export.');
}
const prefix='data:image/jpeg;base64,';
const ids=new Set();
for (const {id,image} of review.candidates) {
  if (typeof id!=='string' || !/^gray-\d+$/.test(id) || ids.has(id) || typeof image!=='string' || !image.startsWith(prefix)) {
    throw Error('The export has an invalid wall candidate.');
  }
  ids.add(id);
}
await mkdir(directory,{recursive:true});
for (const {id,image} of review.candidates) {
  await writeFile(join(directory,`${id}.jpg`),Buffer.from(image.slice(prefix.length),'base64'),{flag:'wx'});
}
const output=join(directory,'wall-review-result.json');
await writeFile(output,JSON.stringify({version:1,reviewId:review.reviewId,remove:[]},null,2)+'\n',{flag:'wx'});
console.log(`${review.title || review.mapKey} · ${ids.size} candidates. Result file ${output}`);
if (review.unlisted) console.log(`${review.unlisted} lower-priority candidates were omitted from this export.`);
