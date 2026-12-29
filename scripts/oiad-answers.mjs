// What each One in a Dungeon question accepts, by rarity, for the server to check finished runs against.
// Built from the same matcher the game page uses, so the two cannot disagree. Run by the build; the test
// fails if the saved file is out of date.
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=new URL('../dist/one-in-a-dungeon/',import.meta.url);
export const target=new URL('answers.json',root);
export async function answerBook(){
  const [data,page]=await Promise.all(['questions.js','index.html'].map(file=>readFile(new URL(file,root),'utf8')));
  const matcher=page.slice(page.indexOf('// --- matching'),page.indexOf('const now=new Date()'));
  const {SETS,answers}=new Function(`${data}\n${matcher}\nreturn {SETS,answers}`)();
  // sets[day][question][rarity] lists the lower-case names that earn that rarity. A name appears once, at the
  // best rarity it can earn; an adjective in front ("rusty sword") can only lower it.
  const sets=SETS.map(day=>day.map(question=>{
    const best=new Map();
    for(const entry of answers(question).values()){const name=entry.name.toLowerCase();best.set(name,Math.max(best.get(name)??0,entry.t))}
    const tiers=[[],[],[],[],[]];
    for(const [name,tier] of best)tiers[tier].push(name);
    return tiers.map(names=>names.sort());
  }));
  return JSON.stringify({sets});
}
export const writeAnswers=async()=>writeFile(target,await answerBook());
if(process.argv[1]===fileURLToPath(import.meta.url)){await writeAnswers();console.log('Wrote answers.json');}
