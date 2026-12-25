// The animation clips are not in git. For automated checks on a clean copy, stand a small placeholder
// in for each missing one. A build refuses to publish these unless WAYFARER_PLACEHOLDER_CLIPS=1.
import {access, mkdir, readFile, writeFile} from 'node:fs/promises';

const dist = new URL('../dist/', import.meta.url);
const {clips} = JSON.parse(await readFile(new URL('assets/animations/credits.json', dist), 'utf8'));
let made = 0;
for (const clip of clips) {
  const file = new URL(clip.file, dist);
  if (await access(file).then(() => true, () => false)) continue;
  await mkdir(new URL('.', file), {recursive: true});
  await writeFile(file, 'wayfarer-placeholder-clip'.padEnd(2048, '.'));
  made++;
}
console.log(made + ' placeholder clips, ' + (clips.length - made) + ' real ones');
