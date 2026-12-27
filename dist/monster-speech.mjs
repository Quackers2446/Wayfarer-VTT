import {rewardCoins} from './coin-purse.mjs';

// What a creature does with its voice when its nerve breaks.
// Something that speaks Common can plead, and bargain. Something with a language of its own gabbles in it
// and bolts. Something with no language at all screeches, squeals or hisses, and bolts.
const pick=(list,random)=>list[Math.min(list.length-1,Math.floor(random()*list.length))];

/** Intelligent folk whose own tongue is not Common (the stat block lists no Common). Keyed by a word in the name. */
const TONGUE_ONLY=[
  [/gnoll/,'Gnoll'],[/lizardfolk/,'Draconic'],[/grimlock|quaggoth|kuo-toa/,'Undercommon'],[/bullywug/,'Bullywug'],
  [/troglodyte/,'Troglodyte'],[/derro|duergar/,'Dwarvish'],[/drow/,'Elvish'],[/deep gnome|svirfneblin/,'Gnomish'],
  [/kenku/,'Kenku'],[/merrow/,'Aquan'],[/umber hulk/,'Umber Hulk'],[/drider/,'Elvish'],[/yeti/,'Yeti'],
  [/azer|efreeti|salamander|mephit|magmin/,'Ignan'],[/xorn|galeb duhr/,'Terran'],[/slaad/,'Slaad'],
  [/mind flayer|grell|nothic|aboleth|cloaker|intellect devourer|ixitxachitl|flumph/,'Deep Speech'],
  [/troll|ettin|giant|fomorian/,'Giant'],[/worg/,'Worg'],[/barlgura|vrock|chasme/,'Abyssal'],
];
/** Types that, by the stat blocks, speak Common as a rule. */
const SPEAKS_COMMON=new Set(['humanoid','dragon','fiend','celestial','fey']);
const MUTE_UNDEAD=/skeleton|zombie|mummy|shadow\b|will-o|flameskull|coldlight/;
/** Bound to a master or to hunger, with no speech of its own. */
const MUTE=/hell hound|hound|displacer|hook horror|phase spider|ice toad/;

const baseName=actor=>String(actor.statName||actor.name||'').toLowerCase().replace(/\s+\d+$/,'');

/** {kind:'common'|'tongue'|'beast', tongue?} for one creature. */
export function speechOf(actor){
  const name=baseName(actor),type=String(actor.creatureType||'').toLowerCase();
  // Undead that were never people, and the dumb brutes of the dark, have no words.
  if(type==='undead')return MUTE_UNDEAD.test(name)?{kind:'beast'}:{kind:'common'};
  if(type==='beast'||MUTE.test(name))return {kind:'beast'};
  const own=TONGUE_ONLY.find(([pattern])=>pattern.test(name));
  if(own)return {kind:'tongue',tongue:own[1]};
  // A custom creature with no type on it is somebody's NPC: it talks.
  if(!type)return {kind:'common'};
  // Awakened plants and trees speak. Mere beasts, oozes and machines do not.
  if(SPEAKS_COMMON.has(type)||type==='plant'&&/awakened|treant/.test(name))return {kind:'common'};
  return {kind:'beast'};
}

const SYLLABLES={
  Gnoll:['hyak','yip','grrak','ow-ow','krah','yeek'],Draconic:['ssk','raath','zhiss','krath','ssa'],
  Undercommon:['glub','ak','ulk','shik','nar','drek'],Bullywug:['grok','blub','krrk','gah','ribb'],
  Troglodyte:['ssh','hurk','ghaar','tsk','kh'],Dwarvish:['grum','dur','khaz','bok','thar'],Elvish:['ael','sil','vael','ith','nor'],
  Gnomish:['pik','dib','nim','zok','twee'],Kenku:['*creak*','*clink*','caw','*slam*','*laughter*'],Aquan:['glor','blu','ssur','oo-ah'],
  'Umber Hulk':['gruk','shkk','thrum','krak'],Yeti:['hoo','uhh','grah','oogh'],Ignan:['krssh','ta','fsst','kraa','zzhk'],
  Terran:['grum','thok','kro','ghar'],Slaad:['rib','bit','ghrr','kek'],'Deep Speech':['ul’kth','xh','nglu','zzth','oorgh'],
  Giant:['ach','gur','thok','bar','ugh','mog'],Abyssal:['zhrak','ul','khaa','ssor','grath'],Worg:['grrh','yap','arrh','hrnn'],Goblin:['nik','grak','snik','gub'],
};
const gibberish=(tongue,random)=>{
  const set=SYLLABLES[tongue]??['ak','ul','gra','rk'];
  const word=()=>Array.from({length:1+Math.floor(random()*2)},()=>pick(set,random)).join('-');
  return '“'+[word(),word()].map((text,i)=>text[0].toUpperCase()+text.slice(1)+(i?'!':'—')).join(' ')+'”';
};

const NOISES=[
  [/spider|ettercap|phase|swarm of (?:insects|spiders)|scorpion/,['chitters and hisses','clicks its jaws in a frantic rattle']],
  [/wolf|worg|hound|jackal|dog|boar/,['yelps and whines','lets out a high, wounded whine']],
  [/bat|raven|bird|owl|hawk|vulture|swarm of ravens/,['shrieks','screeches and beats its wings']],
  [/rat|mouse|ooze mascot|inkling/,['squeals','squeals, tail lashing']],
  [/snake|serpent|naga|basilisk|lizard|toad|crocodile/,['hisses','hisses, thrashing']],
];
const BY_TYPE={
  ooze:['quivers and gurgles'],plant:['rustles and shudders'],construct:['grinds and clanks'],undead:['wails thinly','rattles and moans'],
  elemental:['crackles and hisses'],monstrosity:['screeches','bellows in a panic'],beast:['squeals','screeches'],aberration:['gibbers and burbles'],
  giant:['bellows'],dragon:['roars'],fiend:['shrieks'],fey:['shrieks'],celestial:['cries out'],humanoid:['cries out'],
};
/** The noise a creature with no words makes when it breaks. */
export function noiseOf(actor,random=Math.random){
  const name=baseName(actor),type=String(actor.creatureType||'').toLowerCase();
  const listed=NOISES.find(([pattern])=>pattern.test(name));
  const list=listed?.[1]??BY_TYPE[type]??BY_TYPE.monstrosity;
  return pick(list,random);
}

/** What is said as the creature runs. Returns a line for the log. */
export function fleeingCry(actor,random=Math.random,understood=false){
  const speech=speechOf(actor);
  if(speech.kind==='common'||understood&&speech.kind==='tongue')return actor.name+' cries out “Run! Run!” and bolts.';
  if(speech.kind==='tongue')return actor.name+' yammers '+gibberish(speech.tongue,random)+' in '+speech.tongue+' — none of it is a word you know — and bolts for another room.';
  return actor.name+' '+noiseOf(actor,random)+' and bolts for another room.';
}

const FLAVOUR=[
  // [name or type pattern, lines]
  [/goblin|hobgoblin|bugbear|kobold|orc|orog/,[
    '“No kill! No kill! Me show you where good shinies are!”','“Spare me! Spare me, big folk! I go, I never come back!”',
    '“Yield, yield! Take my stuff — take it all!”']],
  [/hag/,['“Let an old woman go, dearies… I know things worth far more than my bones.”']],
  [/imp|quasit|devil|demon|vrock|barlgura|chasme|fiend/,[
    '“Surely we can come to terms. Name your price — everything has one.”','“A bargain! Spare me, and I owe you a favour. Devils pay their debts.”']],
  [/ghoul|ghast|wight|wraith|specter|ghost|revenant|vampire|lacedon|demilich/,[
    '“Enough… enough. Let me slip away, and I will trouble you no more.”']],
  [/dragon|wyrmling/,['“Peace! You have shown your strength. Let us speak as equals.”']],
  [/bandit|thug|guard|cultist|veteran|scout|berserker|knight|warrior|spy|assassin|priest|noble|commoner|mage|druid|evoker/,[
    '“Alright, alright — I yield! Don’t kill me!”','“Mercy! I’ve a family — please!”','“Enough! Let me walk away and you’ll never see me again!”']],
];
const GENERIC=['“Wait! Wait — I yield!”','“Mercy! I surrender, I surrender!”'];

/** What a Common speaker says when it throws down its weapon, and what, if anything, it offers. */
export function pleaOf(actor,random=Math.random){
  const name=baseName(actor),type=String(actor.creatureType||'').toLowerCase();
  const voice=FLAVOUR.find(([pattern])=>pattern.test(name)||pattern.test(type))?.[1]??GENERIC;
  const roll=random();
  // About a third of those who plead put a price on it, and about a third promise a secret.
  const offer=roll<.34?'purse':roll<.67?'secret':null;
  const line=pick(voice,random);
  if(offer==='purse')return {line:line+' “Take my purse — here, all of it!”',offer};
  if(offer==='secret')return {line:line+' “There’s worse than me further in. Let me live, and I’ll say where.”',offer};
  return {line,offer};
}

/** A bribe, small: gold is for chests. */
export function purseOf(actor,random=Math.random){
  const level=Math.max(1,Math.ceil(Number(String(actor.cr).includes('/')?1:actor.cr)||1));
  const silver=1+Math.floor(random()*2)+Math.floor(level/2);
  return rewardCoins(silver*10,random);
}
