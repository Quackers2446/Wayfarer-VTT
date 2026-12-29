import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {cp, mkdir, readdir, readFile, rm, stat, writeFile} from "node:fs/promises";
import {relative, sep} from "node:path";
import {fileURLToPath} from "node:url";
import {gzipSync} from "node:zlib";
import {bundleClient} from "./bundle-client.mjs";
import {writeAnswers} from "./oiad-answers.mjs";

// One shared, data-only validator is used by browser editing and room saves.
// What the server checks One in a Dungeon runs against comes from the game's own questions.
await writeAnswers();
await cp(new URL('../dist/spell-rule-schema.mjs',import.meta.url),new URL('../worker/spell-rule-schema.mjs',import.meta.url));
await cp(new URL('../dist/adventure-schema.mjs',import.meta.url),new URL('../worker/adventure-schema.mjs',import.meta.url));
await cp(new URL('../dist/state-patch.mjs',import.meta.url),new URL('../worker/state-patch.mjs',import.meta.url));
await cp(new URL('../dist/session-commands.mjs',import.meta.url),new URL('../worker/session-commands.mjs',import.meta.url));
const dist = new URL("../dist/",import.meta.url);
const client = new URL("client/",dist);
const server = new URL("server/",dist);
const wdmmDirectory = "assets/DungeonOfTheMadMageL1";
const wdmmPreview = wdmmDirectory + "/level-1-overview.webp";
const wdmmAvailable = await stat(new URL(wdmmPreview,dist)).then(stat=>stat.isFile(),error=>{
  if (error.code==="ENOENT") return false;
  throw error;
});
const includeWdmm = wdmmAvailable && !process.argv.includes("--no-wdmm-artwork");
const isWdmmAsset = path=>path===wdmmDirectory || path.startsWith(wdmmDirectory+"/");
const isWdmmOutput = path=>path===wdmmDirectory || path===wdmmPreview || path===wdmmDirectory+"/tiles" ||
  path.startsWith(wdmmDirectory+"/tiles/") && /^\d+-\d+\.webp$/.test(path.slice((wdmmDirectory+"/tiles/").length));
if (process.argv.includes("--wdmm-artwork") && !includeWdmm) {
  throw Error("Run node scripts/prepare-wdmm-artwork.mjs before packaging the Undermountain artwork.");
}
const localAnimationOutput = path => path === 'assets/animations/transparent' ||
  path.startsWith('assets/animations/_blfx-') ||
  (path.startsWith('assets/animations/') && (path.endsWith('.opaque.bak') || path.endsWith('.jb2a.bak')));
// Keep the built-in illustrations restricted to the reviewed 5etools source images.
const artwork=JSON.parse(await readFile(new URL('assets/artwork-sources.json',dist),'utf8'));
const approved=new Map(artwork.images.map(image=>[image.file,image.sha256])),found=new Set();
// The pixel board's art is not from 5etools: it is CC0, and credited and pinned on its own.
const pixel=JSON.parse(await readFile(new URL('assets/pixel/credits.json',dist),'utf8'));
for(const clip of pixel.files){
  const hash=createHash('sha256').update(await readFile(new URL(clip.file,dist))).digest('hex');
  if(!/^assets\/pixel\/[a-z]+\.(png|txt)$/.test(clip.file)||!pixel.author||!pixel.license||!pixel.source||hash!==clip.sha256)throw Error('Pixel art differs from its credited source: '+clip.file);
  if(clip.file.endsWith('.png'))approved.set(clip.file,clip.sha256);
}
for(const pack of pixel.packs??[]){
  if(!/^assets\/pixel\/[a-z]+\.png$/.test(pack.file)||!pack.author||!pack.license||!pack.source||approved.has(pack.file))throw Error('Invalid pixel pack credit.');
  approved.set(pack.file,pack.sha256);
}
for(const sprite of pixel.originalSprites??[]){
  if(!/^assets\/pixel\/[a-z]+\.png$/.test(sprite.file)||!sprite.credit||approved.has(sprite.file))throw Error('Invalid original sprite credit.');
  approved.set(sprite.file,sprite.sha256);
}
// The pixel effects are CC0 too, imported by scripts/import-pvfx.mjs with a hash for every sheet.
const effects=JSON.parse(await readFile(new URL('assets/pvfx/credits.json',dist),'utf8'));
for(const sheet of effects.files){
  if(!/^assets\/pvfx\/[a-z]+\/[a-z0-9@-]+\.png$/.test(sheet.file)||!effects.author||!effects.license||approved.has(sheet.file))throw Error('Invalid pixel effect credit: '+sheet.file);
  approved.set(sheet.file,sheet.sha256);
}
const PLACEHOLDER='wayfarer-placeholder-clip';
const animations=JSON.parse(await readFile(new URL('assets/animations/credits.json',dist),'utf8'));
for(const clip of animations.clips){
  if(!clip.file.startsWith('assets/animations/')||!/\.webm$/.test(clip.file)||clip.file.includes('..'))throw Error('Invalid animation asset path.');
  const data=await readFile(new URL(clip.file,dist));
  // Automated checks run without the clips, which are kept out of git (see ci-stub-clips.mjs).
  if(data.subarray(0,PLACEHOLDER.length).toString()===PLACEHOLDER){
    if(process.env.WAYFARER_PLACEHOLDER_CLIPS!=='1')throw Error('This is a stand-in, not the real clip, so it must not be published: '+clip.file);
    continue;
  }
  if(createHash('sha256').update(data).digest('hex')!==clip.sha256)throw Error('Animation differs from its credited source: '+clip.file);
}
const audioDirectory=new URL('assets/audio/',dist);
const audio=JSON.parse(await readFile(new URL('credits.json',audioDirectory),'utf8'));
const audioCredits=new Set();
for(const clip of audio.clips){
  if(!/^assets\/audio\/[a-z-]+\.(?:wav|mp3)$/.test(clip.file)||audioCredits.has(clip.file)||!clip.author||!clip.license||!clip.source)throw Error('Invalid audio credit.');
  audioCredits.add(clip.file);
  const hash=createHash('sha256').update(await readFile(new URL(clip.file,dist))).digest('hex');
  if(hash!==clip.sha256)throw Error('Audio differs from its credited source: '+clip.file);
}
for(const file of await readdir(audioDirectory)){
  if(file!=='credits.json'&&!audioCredits.has('assets/audio/'+file))throw Error('Uncredited audio clip: '+file);
}
async function verifyArtwork(directory,prefix) {
  for(const file of await readdir(directory,{withFileTypes:true})) {
    const path=prefix+file.name;
    if(localAnimationOutput(path) || isWdmmAsset(path)) continue;
    const url=new URL(file.name,directory);
    if(file.isDirectory()) await verifyArtwork(new URL(file.name+'/',directory),path+'/');
    else if(/\.(png|jpe?g|webp|avif|gif)$/i.test(file.name)) {
      const hash=createHash('sha256').update(await readFile(url)).digest('hex');
      if(approved.get(path)!==hash) throw new Error('Unapproved built-in artwork: '+path+'. Use artwork referenced by 5etools and update artwork-sources.json.');
      found.add(path);
    }
  }
}
await verifyArtwork(new URL('assets/',dist),'assets/');
for(const path of approved.keys()) if(!found.has(path)) throw new Error('Missing approved artwork: '+path);
await rm(client,{recursive:true,force:true});
await mkdir(client,{recursive:true});
await mkdir(server,{recursive:true});
// Local-only Spell FX preview / QA fixtures: served from dist/ by scripts/serve.py, never published.
const localOnly = new Set([
  "spell-fx-gallery.html",
  "spell-fx-gallery.mjs",
  "spell-fx-gallery.css",
  "attack-fx-gallery.html",
  "attack-fx-gallery.mjs",
  "attack-fx-gallery.css",
  "pvfx-gallery.html",
  "pvfx-gallery.mjs",
  "pvfx-gallery.css",
  "height-test.html",
  "height-test-floor.mjs",
  "first-person.html",
  "fixtures",
]);
for (const name of await readdir(dist)) {
  // Copy the client assets and the data packages the engines import at runtime.
  if (localOnly.has(name)) continue;
  if (name === "assets" || name === "spell-library" || name === "adventure-library" || name === "compiled-features" || name === "pixel" || name === "icons" || name === "one-in-a-dungeon" || /\.(html|css|mjs|json|webmanifest)$/.test(name)) {
    await cp(new URL(name,dist),new URL(name,client),{
      recursive:true,
      filter: path => {
        const relativePath=relative(fileURLToPath(dist),path).split(sep).join('/');
        return !localAnimationOutput(relativePath) && (!isWdmmAsset(relativePath) ||
          includeWdmm && isWdmmOutput(relativePath));
      },
    });
  }
}
// What a first visit downloads before the desk can show, compressed. Screens opened later don't count.
const FIRST_LOAD_LIMIT_KB=400;
const {initial}=await bundleClient(dist,client);
const firstLoad=(await Promise.all(initial.map(async name=>gzipSync(await readFile(new URL(name,client))).length))).reduce((sum,size)=>sum+size,0);
console.log('First load: '+initial.length+' script files, '+Math.round(firstLoad/1024)+' KB compressed.');
assert.ok(firstLoad<FIRST_LOAD_LIMIT_KB*1024,'The first load grew past '+FIRST_LOAD_LIMIT_KB+' KB. Something heavy is imported at startup again.');
const sessionCode = await readFile(new URL("../worker/session.mjs",import.meta.url),"utf8");
const roomOwnerCode = await readFile(new URL("../worker/room-owner.mjs",import.meta.url),"utf8");
const playerAuthCode = await readFile(new URL("../worker/player-auth.mjs",import.meta.url),"utf8");
const spellRuleSchemaCode = await readFile(new URL("../worker/spell-rule-schema.mjs",import.meta.url),"utf8");
const accountsCode=await readFile(new URL("../worker/accounts.mjs",import.meta.url),"utf8");
const ledgerCode=await readFile(new URL("../worker/ledger.mjs",import.meta.url),"utf8");
const friendsCode=await readFile(new URL("../worker/friends.mjs",import.meta.url),"utf8");
const progressionCode = await readFile(new URL("../dist/campaign-progression.mjs",import.meta.url),"utf8");
const shopAuthorityCode = await readFile(new URL("../dist/shop-authority.mjs",import.meta.url),"utf8");
const loadoutStateCode = await readFile(new URL("../dist/loadout-state.mjs",import.meta.url),"utf8");
const spellMaterialsCode = await readFile(new URL('../dist/spell-materials.mjs',import.meta.url),'utf8');
const coinPurseCode = await readFile(new URL("../dist/coin-purse.mjs",import.meta.url),"utf8");
const shopStockCode = await readFile(new URL("../dist/shop-stock.mjs",import.meta.url),"utf8");
const petsCode = await readFile(new URL("../dist/pets.mjs",import.meta.url),"utf8");
const inlinedShop = shopAuthorityCode
  .replace(/import \{[^\n]*\} from '\.\/coin-purse\.mjs';/,"")
  .replace("import {cleanLoadout} from './loadout-state.mjs';",loadoutStateCode)
  .replace("import {shopOffers} from './shop-stock.mjs';",
    shopStockCode.replace("import {PETS,petItem} from './pets.mjs';",petsCode)
      // Magic items import nothing and share names with the stock list, so they are served from the client files.
      .replace("'./wondrous-items.mjs'","'../dist/wondrous-items.mjs'").replace(/export /g,""))
  .replace(/export /g,"");
const partiesCode = await readFile(new URL("../dist/parties.mjs",import.meta.url),"utf8");
const hubExpeditionsCode = await readFile(new URL("../dist/hub-expeditions.mjs",import.meta.url),"utf8");
const adventureSchemaCode = await readFile(new URL("../worker/adventure-schema.mjs",import.meta.url),"utf8");
const parleyCode=await readFile(new URL("../dist/adventure-parley-data.mjs",import.meta.url),"utf8");
const pixelArtCode = await readFile(new URL("../dist/pixel-art-schema.mjs",import.meta.url),"utf8");
const bundledWorker = sessionCode
  .replace("import {validPixelArt} from '../dist/pixel-art-schema.mjs';",pixelArtCode.replace(/export /g,""))
  .replace("import {parleyGraphs,validParleyRecord} from '../dist/adventure-parley-data.mjs';",parleyCode.replace(/export /g,""))
  .replace("import {validAdventureDelta,validAdventureLighting,validEncounterDraft} from './adventure-schema.mjs';",
    adventureSchemaCode.replace("import {ruleProblems} from './spell-rule-schema.mjs';","").replace(/export /g,""))
  .replace(/import \{[^\n]*\} from '\.\.\/dist\/parties\.mjs';/,partiesCode.replace(/export /g,''))
  .replace("import {copperBalance} from '../dist/coin-purse.mjs';",coinPurseCode.replace(/export /g,''))
  .replace("import {deathAge,diamondPayment,consumeDiamonds} from '../dist/spell-materials.mjs';",spellMaterialsCode.replace(/export /g,''))
  .replace(/import \{[^\n]*\} from '\.\.\/dist\/hub-expeditions\.mjs';/,
    hubExpeditionsCode.replace("import {actorPartyId,isPlayerCharacter} from './parties.mjs';","").replace(/export /g,''))
  .replace("import {accounts,campaignEarnedXp,databaseQuotaExceeded} from './accounts.mjs';",accountsCode
    .replace("import {validRuleSet} from './spell-rule-schema.mjs';",'')
    .replace("import {validPixelArt} from '../dist/pixel-art-schema.mjs';",'')
    .replace("import {validAdventureLighting,validEncounterDraft} from './adventure-schema.mjs';",'')
    .replace("import {creationLevelCap,levelFromEarnedXp} from '../dist/campaign-progression.mjs';",'')
    .replace("import {planShopCommit,shopCommand} from '../dist/shop-authority.mjs';",inlinedShop)
    // The Ledger's coin maths is already in the bundle; its two other imports are served from the client files.
    .replace("import {ledgerRoute,ledgerSummary} from './ledger.mjs';",
      ledgerCode.replace("import {coinsFromCopper,copperBalance} from '../dist/coin-purse.mjs';",''))
    .replace("import {friendsRoute,scoresRoute} from './friends.mjs';",friendsCode)
    .replace(/export /g,''))
  .replace("import {creationLevelCap,levelFromEarnedXp} from '../dist/campaign-progression.mjs';",progressionCode.replace(/export /g,''))
  .replace(
    "import {newRoomOwner,ownerHash,ownsRoom} from './room-owner.mjs';",
    roomOwnerCode
  )
  .replace(
    "import {newPlayerCredential,playerCredentialHash,matchesPlayerCredential} from './player-auth.mjs';",
    playerAuthCode.replace(/export /g, "")
  )
  .replace(
    "import {validRuleSet} from './spell-rule-schema.mjs';",
    spellRuleSchemaCode.replace(/export /g, "")
  );
const workerWithRoomModules = root => bundledWorker.replace(
  /from\s+(['"])\.\.\/dist\/([^'"]+)\1/g,
  (_,quote,path)=>`from ${quote}${root}${path}${quote}`,
);
await writeFile(new URL("index.js",server),workerWithRoomModules("../client/"));
await cp(new URL("session-commands.mjs",client),new URL("session-commands.mjs",server));
await writeFile(new URL("_worker.js",client),workerWithRoomModules("./"));
await writeFile(new URL("wrangler.json",server),JSON.stringify({
  name:"wayfarer-vtt",main:"index.js",compatibility_date:"2026-05-25",
  assets:{directory:"../client",binding:"ASSETS",html_handling:"none"},
  vars:{CF_ACCOUNT_ID:"1a15c3ffd6933ad42e67777406cb8a61",TURN_USAGE_CAP_GB:"750",CLOSED_BETA:"1",BETA_ADMIN_EMAILS:"matthew.zhou@gmail.com"},
  d1_databases:[{binding:"DB",database_id:"af23b966-91b0-416b-87f5-89140e7ddbd2",migrations_dir:"../../drizzle"}],
  durable_objects:{bindings:[{name:"ROOM_SYNC",class_name:"RoomSync",script_name:"wayfarer-room-sync"}]},
},null,2));

await writeFile(new URL("accounts.mjs",server),accountsCode.replace("../dist/campaign-progression.mjs","../campaign-progression.mjs")
  .replace("../dist/pixel-art-schema.mjs","../pixel-art-schema.mjs"));
await cp(new URL("../worker/spell-rule-schema.mjs",import.meta.url),new URL("spell-rule-schema.mjs",server));
await writeFile(new URL("friends.mjs",server),friendsCode);
await writeFile(new URL("ledger.mjs",server),ledgerCode.replaceAll("'../dist/","'../"));

await cp(new URL("../worker/spell-rule-schema.mjs",import.meta.url),new URL("spell-rule-schema.mjs",client));

const migrations = new URL('../drizzle/',import.meta.url);
const journal = JSON.parse(await readFile(new URL('meta/_journal.json',migrations),'utf8'));
const sqlTags = (await readdir(migrations)).filter(name=>/^\d+_.*\.sql$/.test(name)).sort().map(name=>name.slice(0,-4));
assert.deepEqual(journal.entries.map(entry=>entry.tag),sqlTags,'Every SQL migration needs a journal entry.');

// Import the actual publishable files and exercise both routing paths before shipping them.
for (const url of [new URL('_worker.js',client),new URL('index.js',server)]) {
  const {default:worker} = await import(url);
  const env = {ASSETS:{fetch:()=>new Response('assets ok')}};
  const asset = await worker.fetch(new Request('https://wayfarer.test/'),env);
  assert.equal(await asset.text(),'assets ok',url.pathname);
  const api = await worker.fetch(new Request('https://wayfarer.test/api/sessions/invalid-room'),env);
  assert.equal(api.status,404,url.pathname);
  const auth = await worker.fetch(new Request('https://wayfarer.test/api/auth/session'),env);
  assert.equal(auth.status,200,url.pathname);
  assert.equal((await auth.json()).user,null,url.pathname);
}

// The desktop app runs this same server on the player's computer for offline play.
await writeFile(new URL('desktop-server.mjs',client),workerWithRoomModules('./'));
await writeFile(new URL('desktop-migrations.json',client),JSON.stringify(await Promise.all(
  sqlTags.map(async name=>({name,sql:await readFile(new URL(name+'.sql',migrations),'utf8')})))));

// Fingerprint what was just published. The service worker keeps an asset until its fingerprint
// changes, and an open app offers a reload when the build fingerprint changes.
const published={};
async function fingerprint(directory,prefix){
  const entries=(await readdir(directory,{withFileTypes:true})).sort((a,b)=>a.name<b.name?-1:1);
  for(const entry of entries){
    const path=prefix+entry.name;
    if(entry.isDirectory()) await fingerprint(new URL(encodeURIComponent(entry.name)+'/',directory),path+'/');
    else if(path!=='version.json'&&path!=='_worker.js') published[path]=createHash('sha256').update(await readFile(new URL(encodeURIComponent(entry.name),directory))).digest('hex').slice(0,16);
  }
}
await fingerprint(client,'');
await writeFile(new URL('version.json',client),JSON.stringify({
  build:createHash('sha256').update(JSON.stringify(published)).digest('hex').slice(0,16),
  assets:Object.fromEntries(Object.entries(published).filter(([path])=>path.startsWith('assets/'))),
  code:Object.fromEntries(Object.entries(published).filter(([path])=>!path.startsWith('assets/'))),
}));
