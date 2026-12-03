// Generate the 2014 Monster Manual forms from the local 5etools archive.
import {readFile, writeFile} from "node:fs/promises";
import {creatureActor} from "../dist/encounters.mjs";
import {challengeRating} from "../dist/class-core.mjs";

const source = process.argv[2] ?? new URL("../../5etools-v2.41.2/data/bestiary/bestiary-mm.json",import.meta.url);
const {monster} = JSON.parse(await readFile(source,"utf8"));
const elements = new Set(["Air Elemental","Earth Elemental","Fire Elemental","Water Elemental"]);
const fields = ["statName","source","tokenArt","creatureType","creatureSize","speed","swimSpeed","flySpeed",
  "strength","dex","ability","saves","resist","immune","vulnerable","conditionImmune","packTactics","ac","maxHp","attacks"];
function multiattack(data,attacks) {
  const text = data.action?.find(action => action.name === "Multiattack")?.entries?.[0];
  if (typeof text !== "string") return;
  const mixed = [...text.matchAll(/(one|two|three) with its ([a-z ]+?)(?= and |\.)/gi)];
  const repeated = text.match(/makes (two|three) ([a-z ]+?) attacks\.$/i);
  const pairs = mixed.length ? mixed.map(([,count,name]) => [count,name]) : repeated ? [repeated.slice(1)] : [];
  const names = pairs.flatMap(([count,name]) => {
    const attack = attacks.find(attack => [attack.name.toLowerCase(),attack.name.toLowerCase()+"s"].includes(name.toLowerCase()));
    return Array.from({length:{one:1,two:2,three:3}[count]},() => attack?.name);
  });
  if (names.length && names.every(Boolean)) return names;
}

const forms = [];
for (const data of monster) {
  const elemental = elements.has(data.name);
  const cr = challengeRating(data);
  const beast = (data.type?.type ?? data.type) === "beast" && !data.type?.swarmSize;
  if (!elemental && (!beast || cr == null || cr > 6)) continue;
  if (!data.hp?.average || !data.ac?.[0]) continue;
  const actor = await creatureActor({name:data.name,source:data.source,data});
  const stats = Object.fromEntries(fields.filter((key) => actor[key] !== undefined).map((key) => [key,actor[key]]));
  const darkvision = data.senses?.find((sense) => sense.startsWith("darkvision"))?.match(/\d+/)?.[0];
  if (darkvision) stats.darkvision = Number(darkvision);
  stats.skillBonuses = Object.fromEntries(Object.entries(data.skill ?? {}).map(([key,value]) => [key,Number(value)]).filter(([,value]) => Number.isFinite(value)));
  for (const action of data.action ?? []) {
    const description = action.entries?.[0];
    if (typeof description !== "string" || description.includes("reduces the target to 0 hit points")) continue;
    const poison = description.match(/must make a \{@dc (\d+)\} Constitution saving throw, taking (?:\d+ )?\(\{@damage ([^}]+)\}\) poison damage on a failed save, or half as much/i);
    if (!poison) continue;
    let attack = stats.attacks.find(weapon => weapon.name === action.name);
    const flat = description.match(/\{@h\}(\d+) (piercing|slashing|bludgeoning) damage/);
    if (!attack && flat) {
      const bonus = description.match(/\{@hit ([+-]?\d+)\}/)?.[1];
      if (!bonus) continue;
      attack = {name:action.name,bonus:Number(bonus),damage:flat[1],type:flat[2],reach:Number(description.match(/reach (\d+) ft/)?.[1]) || 5};
      stats.attacks.push(attack);
    }
    if (attack) attack.poisonSave = {dc:Number(poison[1]),damage:poison[2]};
  }
  stats.swings = 1;
  stats.beastMultiattack = multiattack(data,stats.attacks);
  const id = data.source.toLowerCase()+"|"+data.name.toLowerCase();
  forms.push([id,{name:data.name,cr,elemental,stats}]);
}
forms.sort(([,a],[,b]) => a.name.localeCompare(b.name,"en"));
const rows = forms.map(([id,form]) => "  "+JSON.stringify(id)+":"+JSON.stringify(form));
await writeFile(new URL("../dist/wild-shape-forms.mjs",import.meta.url),
  "// Generated from the 2014 Monster Manual by scripts/build-wild-shape-forms.mjs.\nexport const forms = {\n"+rows.join(",\n")+"\n};\n");
console.log(forms.length+" Wild Shape forms generated");
