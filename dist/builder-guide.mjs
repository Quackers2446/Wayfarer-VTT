/** Plain-language help for someone who has never played: what each choice in the character builder is,
 *  in our own words, beside the rules text the game already carries. */
import {escape} from './format.mjs';
import {formatEntries} from './rules-library.mjs';

// [one line, a fuller picture, who would enjoy it, how much there is to keep track of]
export const CLASS_GUIDE = {
  Artificer:['An inventor who puts magic into objects.','You tinker with gadgets, imbue gear with magic and cast a modest set of spells through your tools. A strong helper who makes the whole party better equipped.','you like building things and having a clever tool for every problem','Complex'],
  Barbarian:['A fierce warrior who fights in a rage.','You charge in, hit very hard and shrug off damage while raging. The toughest class to knock down and one of the simplest to play.','you want to stand in front and swing something big','Simple'],
  Bard:['A performer whose music and words are magic.','You inspire friends, talk your way through trouble and cast a wide mix of spells. Good at almost every skill.','you like talking to characters and supporting your friends','Moderate'],
  Cleric:['A priest who channels the power of a god.','You heal, protect and strike with holy magic, and can be sturdy in armor. Your domain (the god’s area of influence) shapes the rest.','you want to keep everyone alive and still hold your own in a fight','Moderate'],
  Druid:['A guardian of nature who can turn into animals.','You cast spells drawn from the natural world and later change shape into beasts to fight, scout or escape.','you love animals and want many ways to approach a problem','Complex'],
  Fighter:['A trained expert with weapons and armor.','You attack well, wear anything and last a long time. Easy to start with, and your subclass can add tactics or a little magic.','you want a dependable hero without many rules to learn','Simple'],
  Monk:['A martial artist who fights with speed and focus.','You strike many times a turn, move very fast and spend Focus (ki) points on special moves. You wear no armor.','you like being quick, acrobatic and always in motion','Moderate'],
  Mystic:['A psychic who uses the power of the mind.','A playtest class: you spend psi points on mental disciplines that do things like read thoughts or move objects.','you want something unusual and don’t mind unfinished rules','Complex'],
  Paladin:['A holy knight bound by an oath.','You wear heavy armor, hit with bursts of radiant power and can heal by touch. Your oath is the promise that gives you strength.','you want to be a noble (or grim) champion who fights and protects','Moderate'],
  Ranger:['A hunter and scout of the wild.','You fight with bows or blades, track foes and cast a few nature spells. At home outdoors.','you like exploring, archery and animal friends','Moderate'],
  Rogue:['A sneaky, skillful opportunist.','You pick locks, hide, spot traps and land one big Sneak Attack when your target is distracted.','you like clever plays, stealth and being good at many things','Simple'],
  Sorcerer:['A caster born with magic in their blood.','You know only a few spells but can bend them: cast two at once, reach further or hit harder.','you want flashy magic with a manageable spell list','Moderate'],
  Warlock:['A caster who made a pact with a powerful being.','You trade a bargain for magic: few spell slots that come back after a short rest, a reliable magic blast and custom powers called invocations.','you like a dark or mysterious story and mixing and matching abilities','Moderate'],
  Wizard:['A scholar who learns magic from books.','You have the largest choice of spells of anyone, written in your spellbook. Powerful and versatile, but fragile: stay behind your friends.','you enjoy reading spells and planning the right one for the moment','Complex'],
};

export const SUBCLASS_GUIDE = {
  Artificer:{Alchemist:'Brews magical elixirs that heal and boost the party.',Armorer:'Turns a suit of armor into a powered battle suit.',Artillerist:'Builds small magic cannons that blast or shield.','Battle Smith':'Fights alongside a loyal metal companion.',Cartographer:'Uses magical maps to guide and reposition the party.',Reanimator:'Stitches together a creature that serves them.'},
  Barbarian:{Berserker:'Pure fury: extra attacks while raging.','Totem Warrior':'Takes on the gifts of an animal spirit such as bear or eagle.',Battlerager:'Fights in spiked armor, up close and reckless.','Ancestral Guardian':'Calls on ancestor spirits to shield friends.','Storm Herald':'Rages inside an aura of storm, sea or desert heat.',Zealot:'A divine warrior who is very hard to keep dead.',Beast:'Grows claws, fangs or a tail while raging.','Wild Magic':'Each rage sets off a surprising magical effect.',Giant:'Grows larger while raging and hurls weapons and foes.','Wild Heart':'Draws strength and tricks from animal spirits.','World Tree':'Shares vitality and drags enemies close with cosmic roots.',Elements:'Rages with elemental power.','Spiritual Guardian':'Guardian spirits fight and protect beside them.'},
  Bard:{Lore:'The knowledgeable one: more skills and spells, and biting remarks that spoil enemy rolls.',Valor:'A battle bard with armor and weapons who inspires from the front.',Glamour:'Fey charm that dazzles crowds and moves allies around.',Swords:'A blade performer with showy sword flourishes.',Whispers:'A spy who deals in secrets and fear.',Creation:'Sings objects into being and animates them.',Eloquence:'A silver tongue that almost never fails to persuade.',Spirits:'Channels stories from spirits for unpredictable boons.',Dance:'An agile, unarmored dancer whose moves help the party.',Moon:'Draws on moonlit, primal magic to mend and protect.'},
  Cleric:{Knowledge:'God of learning: extra skills and insight into minds.',Life:'The best healer there is.',Light:'Fire and radiance that burns enemies.',Nature:'Heavy armor, plants, animals and a touch of druid magic.',Tempest:'Thunder and lightning, sturdy in a fight.',Trickery:'Illusions and stealth for a mischievous god.',War:'Extra attacks and help for allies’ aim.',Death:'Grim necrotic power.',Arcana:'A god of magic: some wizard tricks.',Forge:'Smithing, fire and very good armor.',Grave:'Guards the edge of death and saves the fallen.',Order:'Commands allies to strike when you cast on them.',Peace:'Bonds the party so they can help each other.',Twilight:'Watches over friends in the dark.',Discipline:'Faith expressed through rigorous self-control.',Shadow:'Serves a power of darkness and concealment.',
    'Ambition (PSA)':'A god of drive and ambition.','Knowledge (PSA)':'God of learning: extra skills and insight into minds.','Solidarity (PSA)':'Strength through standing together.','Strength (PSA)':'A god of might.','Zeal (PSA)':'Fiery passion that hits hard in battle.'},
  Druid:{Land:'A spellcaster tied to a landscape, with extra spells.',Moon:'Turns into much stronger beasts and fights as one.',Dreams:'Gentle fey magic that heals and shelters.',Shepherd:'Summons animals and protective spirits.',Spores:'Fungus and decay: a poisonous aura and tougher body.',Stars:'Takes constellation forms that shoot, heal or steady.',Wildfire:'Bonded to a fiery spirit companion.',Sea:'Wraps themself in surging ocean and storm.'},
  Fighter:{'Battle Master':'Tactical tricks: trip, disarm, parry and command.',Champion:'The simplest fighter: more critical hits.','Eldritch Knight':'A fighter who learns some wizard spells.','Purple Dragon Knight (Banneret)':'A leader who rallies and restores allies.','Arcane Archer':'Fires arrows with magical effects.',Cavalier:'A mounted defender who keeps enemies on them.',Samurai:'Bursts of resolve for accurate strikes.','Echo Knight':'Summons a ghostly double to attack from two places.','Psi Warrior':'Psychic force that shields and pushes.','Rune Knight':'Carves giant runes and grows huge.',Banneret:'A leader who rallies and restores allies.'},
  Monk:{Shadow:'A ninja: darkness, silence and stepping between shadows.','Four Elements':'Spends ki to throw fire, water, air and earth.','Open Hand':'The classic martial artist: knock down and shove.','Long Death':'Draws toughness from the fallen and refuses to die.','Drunken Master':'Weaving, stumbling moves that are hard to hit.',Kensei:'Makes chosen weapons part of their art.','Sun Soul':'Hurls bolts of radiant energy.',Mercy:'Heals with one hand and harms with the other.','Astral Self':'Summons spectral arms from their spirit.','Ascendant Dragon':'Dragon-inspired breath and power.',Elements:'Stretches strikes with elemental energy.','Mystic Arts':'Mixes martial arts with a little spellcasting.','Mystic Brews':'Drinks special brews that change how they fight.'},
  Mystic:{Avatar:'Stirs emotions to strengthen the party.',Awakened:'Telepathy and mental power.',Immortal:'Uses the mind to make the body unbreakable.',Nomad:'Gathers knowledge and teleports.','Soul Knife':'Fights with blades of pure thought.','Wu Jen':'Commands elements with psychic sorcery.'},
  Paladin:{Devotion:'The classic shining knight: honor and protection.',Ancients:'Guardian of life and light, resistant to magic.',Vengeance:'Hunts down one chosen enemy.',Oathbreaker:'A fallen paladin wielding dark power.',Crown:'Sworn to law and to keeping allies safe.',Conquest:'Rules through fear.',Redemption:'Prefers peace and takes harm for others.',Glory:'A heroic athlete seeking great deeds.',Watchers:'Stands guard against things from other worlds.','Noble Genies':'Draws on the splendor and elements of genies.',Holy:'A champion of pure sacred power.'},
  Ranger:{'Beast Master':'Fights with an animal companion.',Hunter:'Extra punch against big foes or groups.','Gloom Stalker':'An ambusher who thrives in the dark.','Horizon Walker':'Guards the planes and blinks between foes.','Monster Slayer':'Studies a monster’s weakness and exploits it.','Fey Wanderer':'Fey charm that also helps with people.',Swarmkeeper:'Travels with a helpful swarm of spirits.',Drakewarden:'Raises a drake companion.','Winter Walker':'A hunter hardened by deep cold.','Hollow Warden':'Takes on an eerie power of the deep woods.'},
  Rogue:{'Arcane Trickster':'A thief who learns illusion and other tricks.',Assassin:'Deadly in ambush and good with disguises.',Thief:'Quick hands, great climbing, fast item use.',Inquisitive:'A detective who reads people.',Mastermind:'A schemer who helps allies from a distance.',Scout:'A fast, woods-wise skirmisher.',Swashbuckler:'A dashing duelist who slips away freely.',Phantom:'Gains power from the dead.',Soulknife:'Stabs with blades made of thought.','Scion of the Three':'Wields a dark gift from three grim gods.'},
  Sorcerer:{Draconic:'Dragon blood: tougher, with a favored element.',Wild:'Spells can trigger random surges.','Pyromancer (PSK)':'All about fire.','Divine Soul':'Can also cast cleric spells, including healing.',Shadow:'Gloomy power: sees in darkness and resists death.',Storm:'Wind and lightning, with bursts of flight.','Aberrant Mind':'Strange telepathic powers.','Clockwork Soul':'Magic of order that cancels luck, good or bad.',Lunar:'Spells shift with the phases of the moon.',Aberrant:'Strange telepathic powers.',Clockwork:'Magic of order that cancels luck, good or bad.','Wild Magic':'Spells can trigger random surges.',Spellfire:'Raw magical fire that harms and mends.'},
  Warlock:{Archfey:'Your patron is a fey lord: charm, fear and vanishing.',Fiend:'Your patron is a devil or demon: fire and toughness from kills.','Great Old One':'Your patron is an unknowable alien mind: telepathy.',Undying:'Your patron has cheated death.',Celestial:'Your patron is a being of light: healing magic.',Hexblade:'Your patron is a living weapon: a fighting warlock.',Fathomless:'Your patron is something in the deep sea.',Genie:'Your patron is a genie, with a magic vessel to hide in.',Undead:'Your patron is deathless: a frightening form.',Vestige:'Your patron is what remains of a lost god.'},
  Wizard:{Abjuration:'Protective magic: a ward that soaks damage.',Conjuration:'Summons creatures and objects, and teleports.',Divination:'Sees ahead and can swap a dice roll for a foretold one.',Enchantment:'Charms and befuddles minds.',Evocation:'Big blasts that can spare your friends.',Illusion:'Tricks the senses; rewards creativity.',Necromancy:'Draws life from foes and raises the dead.',Transmutation:'Changes one thing into another.',War:'Quick magical defense and stronger damage.',Chronurgy:'Bends time.',Graviturgy:'Bends gravity and weight.',Bladesinging:'A nimble sword dance that keeps a wizard alive up close.',Scribes:'A wizard whose spellbook comes alive: swap damage types and cast through a floating mind.',Lorehold:'A scholar of history who calls up an ancient spirit.',
    Abjurer:'Protective magic: a ward that soaks damage.',Diviner:'Sees ahead and can swap a dice roll for a foretold one.',Evoker:'Big blasts that can spare your friends.',Illusionist:'Tricks the senses; rewards creativity.',Bladesinger:'A nimble sword dance that keeps a wizard alive up close.',Conjurer:'Summons creatures and objects, and teleports.',Enchanter:'Charms and befuddles minds.',Necromancer:'Draws life from foes and raises the dead.',Transmuter:'Changes one thing into another.'},
};

export const SPECIES_GUIDE = {
  Aarakocra:'Bird folk who can fly.',Aasimar:'Mortals touched by the heavens.',Aetherborn:'Short-lived beings made of aether.','Astral Elf':'Elves from the silver void between worlds.',Autognome:'A small mechanical person.',Aven:'Bird-headed folk.',Boggart:'Mischievous goblin-kin.',Bugbear:'Big, sneaky goblinoids with a long reach.',Centaur:'Half person, half horse.',Changeling:'Shapeshifters who can change their face.','Custom Lineage':'Build your own: pick your size, a bonus and a feat.','Deep Gnome':'Gnomes of the dark underground.',Dhampir:'Part vampire.',Dracthyr:'Winged dragon folk.',Draenei:'Horned, noble wanderers.',Dragonborn:'Proud dragon people with a breath weapon.',Duergar:'Grim underground dwarves with mind magic.',Dwarf:'Short, hardy folk who love stone and craft.',Earthen:'People made of living stone.',Eladrin:'Elves whose mood follows the seasons.',Elf:'Graceful, long-lived and keen-eyed.',Faerie:'A tiny winged fey.',Fairy:'A small fey who can fly.',Firbolg:'Gentle giant-kin of the forest.',Flamekin:'Folk with fire in their bodies.',Forsaken:'Undead with their own minds.',Genasi:'People touched by air, earth, fire or water.',Giff:'Burly hippo folk who love gunpowder.',Gith:'Warriors from beyond the world, with psychic gifts.',Githyanki:'Psychic warrior raiders of the astral sea.',Githzerai:'Disciplined psychic monks.',Gnome:'Small, curious and clever.',Goblin:'Small, quick and crafty.',Goliath:'Towering mountain folk.',Grung:'Small poisonous frog folk.',Hadozee:'Ape-like sailors who can glide.','Half-Elf':'Between two worlds: charming and versatile.','Half-Orc':'Strong and hard to put down.',Halfling:'Small, lucky and brave.',Haranir:'Reclusive folk of deep roots.',Harengon:'Quick-footed rabbit folk.',Hexblood:'Marked by hag magic.',Hobgoblin:'Disciplined goblinoid soldiers.',Human:'Adaptable and ambitious: good at anything.',Kalashtar:'Humans bonded with dream spirits.',Kender:'Fearless, curious small folk.',Kenku:'Raven folk who mimic sounds.',Khenra:'Jackal-headed folk.',Khoravar:'A community of mixed elf and human heritage.',Kithkin:'Small, close-knit country folk.',Kobold:'Small dragon-kin who work together.',Kor:'Nimble climbers and wanderers.',Leonin:'Lion folk with a mighty roar.',Lizardfolk:'Practical reptile folk with a bite.',Locathah:'Fish folk.','Lorwyn Changeling':'Shapeshifting folk who mirror others.',Loxodon:'Calm, wise elephant folk.',Lupin:'Wolf or hound folk.',Mechagnome:'Gnomes with mechanical parts.',Merfolk:'People of the sea.',Minotaur:'Horned, powerful charge-first folk.',Mousefolk:'Tiny, brave mouse people.',Naga:'Serpent folk.',Orc:'Powerful and relentless.',Owlin:'Silent-flying owl folk.',Pandaren:'Easygoing bear folk.',Plasmoid:'A friendly living ooze.',Reborn:'Brought back from death, memories hazy.',Rimekin:'Folk of frost.',Satyr:'Merry goat-legged fey who resist magic.','Sea Elf':'Elves who live under the waves.','Shadar-Kai':'Somber elves of the shadow realm.',Shifter:'Part beast, able to grow more so for a while.','Simic Hybrid':'People altered with animal traits.',Siren:'Winged folk with beguiling voices.',Tabaxi:'Curious, very fast cat folk.',Tauren:'Steady, nature-loving bull folk.','Thri-kreen':'Four-armed insect folk.',Tiefling:'Mortals with a trace of the infernal: horns and some magic.',Tortle:'Turtle folk with a built-in shell.',Triton:'Proud guardians of the deep.',Troll:'Lanky folk who heal quickly.',Vampire:'A blood drinker.',Vedalken:'Calm, analytical blue-skinned folk.',Verdan:'Green folk who keep changing as they grow.',Vulpera:'Small fox folk.',Warforged:'Living constructs built for war.',Worgen:'Humans with a wolf form.','Yuan-Ti':'Serpent-blooded people, resistant to magic and poison.','Yuan-ti Pureblood':'Serpent-blooded people, resistant to magic and poison.',
};

export const BACKGROUND_GUIDE = {
  Acolyte:'You served in a temple.',Artisan:'You learned a craft in a workshop.',Charlatan:'You made a living by tricking people.',Criminal:'You lived outside the law.',Entertainer:'You performed for crowds.',Farmer:'You worked the land.','Folk Hero':'Ordinary people already tell stories about you.',Guard:'You kept watch.',Guide:'You led travelers through the wild.','Guild Artisan':'You belonged to a craft guild.',Hermit:'You lived apart and found something out.',Merchant:'You bought, sold and traveled.',Noble:'You were born to title and privilege.',Outlander:'You grew up far from towns.',Sage:'You spent years studying.',Sailor:'You crewed a ship.',Scribe:'You copied and kept records.',Soldier:'You served in an army.',Urchin:'You survived on city streets as a child.',Wayfarer:'You grew up on the road.',
};

// The 2014 class records name no primary score, so they are listed here.
export const KEY_ABILITIES = {Artificer:['int'],Barbarian:['str','con'],Bard:['cha'],Cleric:['wis'],Druid:['wis'],Fighter:['str','dex'],
  Monk:['dex','wis'],Mystic:['int'],Paladin:['str','cha'],Ranger:['dex','wis'],Rogue:['dex'],Sorcerer:['cha'],Warlock:['cha'],Wizard:['int']};

export const ABILITY_GUIDE = {
  str:'Muscle: melee attacks, lifting, climbing.',
  dex:'Agility: ranged attacks, dodging, sneaking.',
  con:'Toughness: more hit points.',
  int:'Learning and reasoning: wizard magic.',
  wis:'Awareness and intuition: noticing things, cleric and druid magic.',
  cha:'Force of personality: persuading, bard and sorcerer magic.',
};

const TERMS = {
  'Primary abilities':'The scores this class leans on. Put your highest numbers here.',
  'Primary & spellcasting':'The score this class leans on, also used for its spells. Put your highest number here.',
  'Spellcasting ability':'The score that powers your spells.',
  'Hit die':'How tough you are. A bigger die means more hit points each level.',
  'Saving throws':'What you are better at resisting, such as a trap or a spell.',
  'Armor training':'The armor you can wear without penalty.',
  'Weapon training':'The weapons you use well.',
  Size:'How much room you take up. Small and Medium play much the same.',
  Movement:'How far you can move in one turn. 5 ft is one square.',
  Darkvision:'How far you can see in the dark.',
  Skills:'Things you are practiced at, like Stealth or Persuasion. You add a bonus to those rolls.',
  Resistances:'Damage types that only hurt you half as much.',
  Tools:'Kits and instruments you know how to use.',
  Languages:'What you can speak and read.',
  Feat:'A special perk on top of your class.',
  Traits:'Special things your species can do.',
};

const card = (title, tag, body) => `<div class="builder-guide"><div class="builder-guide-head"><strong>${escape(title)}</strong>${tag ? `<span>${escape(tag)}</span>` : ''}</div>${body}</div>`;

export function termsHTML(labels) {
  const shown = labels.filter(label => TERMS[label]);
  return shown.length ? `<details class="builder-terms"><summary>What do these words mean?</summary><dl>${shown.map(label =>
    `<div><dt>${escape(label)}</dt><dd>${escape(TERMS[label])}</dd></div>`).join('')}</dl></details>` : '';
}

export function classGuideHTML(name) {
  const guide = CLASS_GUIDE[name];
  if (!guide) return '';
  const [line, about, who, effort] = guide;
  return card(name, effort + ' to play', `<p class="builder-guide-line">${escape(line)}</p><p>${escape(about)}</p><p><b>Pick it if</b> ${escape(who)}.</p>`);
}

/** Each feature with its rules text folded under it; the ones still to come say when they arrive. */
export function featureListHTML(features, level) {
  return `<div class="builder-features">${features.map(feature => {
    const later = feature.level > level ? ' <em>later</em>' : '';
    const head = `<span>Level ${feature.level}</span> ${escape(feature.name)}${later}`;
    return feature.entries?.length ? `<details><summary>${head}</summary>${formatEntries(feature.entries)}</details>` : `<p>${head}</p>`;
  }).join('')}</div>`;
}

export function subclassLine(className, subclass) {
  return SUBCLASS_GUIDE[className]?.[subclass?.shortName] ?? SUBCLASS_GUIDE[className]?.[subclass?.name] ?? '';
}

export function subclassGuideHTML(className, subclass, level) {
  if (!subclass) return '';
  const line = subclassLine(className, subclass);
  const features = subclass.featureDetails ?? [];
  return card(subclass.name, subclass.source, `${line ? `<p class="builder-guide-line">${escape(line)}</p>` : ''}
    ${features.length ? `<p class="builder-guide-label">What it gives you, and when. Tap one to read it.</p>${featureListHTML(features, level)}` : ''}`);
}

const plainName = name => name.replace(/\s*\(.*\)$/, '');

export function originGuideHTML(table, name) {
  const line = table[name] ?? table[plainName(name)];
  return line ? card(name, '', `<p class="builder-guide-line">${escape(line)}</p>`) : '';
}
