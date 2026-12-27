// Which pixel effect stands for what (ROADMAP.md, plan 3, sections A to O). Data only: pvfx-cues.mjs
// reads these tables, pvfx.mjs draws the result. An id is "family/name" from PVFX Foundry, with
// "@variant" for a colour variant. scripts/pvfx-coverage.mjs reports which effects nothing here reaches.

/** One spelling for names typed by rules, sheets and monster books alike. */
export const fxKey = text => String(text ?? '').split('|').at(-1).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const P = 'projectiles/';
const shot = (flight, impact) => ({flight: P + flight, impact: impact && P + impact});

// ---------- A. weapon strikes ----------
/** First match on the weapon's name wins. `dir` turns the art from the attacker toward the target. */
export const MELEE = [
  [/dagger|knife|shortsword|short sword|dirk/, {id: 'melee/dagger-slash', off: 'melee/x-slash'}],
  [/rapier|estoc/, {id: 'melee/rapier-flurry', dir: true}],
  [/katana|sun blade|moon blade/, {id: 'melee/iaijutsu-sheathe-flash', also: 'melee/quickdraw-slash'}],
  [/greatsword|great sword|zweihander/, {id: 'melee/greatsword-sweep'}],
  [/longsword|long sword|scimitar|sabre|saber|cutlass|sword|blade/, {id: 'melee/quickdraw-slash', off: 'melee/sword-combo'}],
  [/greataxe|great axe/, {id: 'melee/heavy-cleave'}],
  [/axe|halberd|glaive|cleaver|naginata/, {id: 'melee/axe-smear'}],
  [/hammer|maul|mace|morningstar|club|flail|pick|staff|quarterstaff|cudgel|slam|hoof|hooves|stomp/, {id: 'melee/hammer-smash'}],
  [/lance/, {id: 'melee/lance-charge-cone', dir: true}],
  [/spear|pike|trident|javelin|fork|horn|gore|tusk|sting|stinger|spike/, {id: 'melee/spear-thrust', dir: true}],
  [/whip|lash|tentacle|tendril|vine|root/, {id: 'melee/whip-crack', dir: true}],
  [/scythe/, {id: 'melee/scythe-reap'}],
  [/sickle/, {id: 'melee/scythe-reap', also: 'crafting/sickle-grass-cut'}],
  [/shield/, {id: 'melee/shield-bash', dir: true}],
  [/kick/, {id: 'melee/kick-arc'}],
  [/uppercut/, {id: 'melee/uppercut'}],
  [/palm|open hand/, {id: 'melee/palm-strike-burst', dir: true}],
  [/unarmed|fist|punch|astral arms|gauntlet/, {id: 'impacts/punch-hit', off: 'melee/uppercut'}],
  [/life drain|strength drain|withering|corrupting touch|shadow|spectral|ghostly/, {id: 'melee/shadow-claw'}],
  [/claw|talon|rend|paw|pincer/, {id: 'melee/dual-claw-rend'}],
  [/bite|beak|jaw|fang|mandible/, {id: 'melee/x-slash', also: 'shadow/blood-slash'}],
];
export const MELEE_DEFAULT = {id: 'melee/quickdraw-slash'};

/** Ranged and thrown weapons: what flies, and what it does on arrival. */
export const RANGED = [
  [/crossbow/, shot('arrow-flight', 'arrow-impact')],
  [/bow|arrow|verdant/, shot('arrow-flight', 'arrow-impact')],
  [/blowgun|dart|needle/, {flight: P + 'poison-dart', impact: 'hazards/poison-dart-puff'}],
  [/dagger|knife|handaxe|hand axe|axe|hammer|shuriken|chakram|boomerang/, shot('shuriken-flight', 'shuriken-impact')],
  [/javelin|spear|trident|harpoon/, shot('bone-spear-flight', 'bone-spear-impact')],
  [/rock|boulder/, {lob: 'nature/boulder-toss', impact: 'impacts/crater-impact'}],
  [/sling|stone|pebble/, {flight: P + 'shuriken-flight', impact: 'impacts/rock-shatter'}],
  [/acid|spit|spittle|gland/, {lob: 'nature/acid-spit', flight: P + 'acid-glob-flight', impact: P + 'acid-glob-impact'}],
  [/web/, {flight: P + 'thorn-shot-flight', impact: 'nature/vine-snare'}],
  [/flask|bomb|grenade|alchemist|oil|holy water|vial/, {flight: P + 'acid-glob-flight', impact: 'explosions/cluster-bomb'}],
  [/fire|flame|ember|magma/, shot('fireball-flight', 'fireball-impact')],
  [/frost|ice|cold/, shot('ice-shard-flight', 'ice-shard-impact')],
  [/lightning|storm|thunder|shock/, shot('lightning-bolt-flight', 'lightning-bolt-impact')],
  [/necrotic|shadow|ray/, shot('shadow-bolt-flight', 'shadow-bolt-impact')],
  [/radiant|holy|light/, shot('holy-lance-flight', 'holy-lance-impact')],
  [/thorn|quill|bramble/, shot('thorn-shot-flight', 'thorn-shot-impact')],
  [/water|tide/, shot('water-bolt-flight', 'water-bolt-impact')],
];
export const RANGED_DEFAULT = shot('arcane-bolt-flight', 'arcane-bolt-impact');
/** The bow in hand, or a marksman taking their time. */
export const DRAW = {aimed: 'telegraphs/laser-sightline', lock: 'telegraphs/lock-on-reticle', glint: 'melee/weapon-charge-glint'};

/** Things said in an attack's own notes that earn a flourish on top of the swing. */
export const STRIKE_NOTES = [
  [/sneak attack/, {at: 'target', id: 'melee/backstab-flash'}],
  [/divine smite|smite/, {at: 'target', id: 'holy/smite-chain', crit: 'holy/holy-sword-fall'}],
  [/great weapon master|heavy cleave|brutal critical/, {at: 'target', id: 'melee/heavy-cleave'}],
  [/stunning strike|pommel/, {at: 'target', id: 'melee/pommel-stun'}],
  [/sweeping/, {at: 'actor', id: 'melee/spin-slash'}],
  [/whirlwind|cyclone/, {at: 'actor', id: 'melee/whirlwind-cyclone-slash'}],
  [/trip attack|knocked prone|topple/, {at: 'target', id: 'melee/ground-uppercut-wave'}],
  [/riposte/, {at: 'target', id: 'melee/x-slash'}],
  [/flurry/, {at: 'target', id: 'melee/flurry-strikes'}],
  [/pushing attack|shove|pushed/, {at: 'target', id: 'melee/kick-arc'}],
  [/booming|thunderous|blade beam|radiance|spring’s momentum|springs momentum/, {at: 'target', id: 'melee/blade-beam-slash'}],
  [/searing|branding|banishing|blinding smite/, {at: 'target', id: 'holy/holy-smite'}],
  [/open hand/, {at: 'target', id: 'melee/palm-strike-burst'}],
  [/bleed|wounding/, {at: 'target', id: 'shadow/blood-nova'}],
  [/drains|life drain|siphon|vampir/, {at: 'actor', id: 'status/lifesteal-orb', also: 'shadow/crimson-mist'}],
];

// ---------- B. hits and reactions ----------
export const DAMAGE = {
  acid: {hit: 'nature/acid-splash', big: P + 'acid-glob-impact'},
  bludgeoning: {hit: 'impacts/punch-hit', big: 'impacts/heavy-punch-ring'},
  cold: {hit: 'ice/snowball-impact', big: 'ice/ice-shatter'},
  fire: {hit: P + 'fireball-impact', big: 'explosions/small-explosion', after: 'smoke/soot-burst'},
  force: {hit: 'impacts/magic-hit', big: 'explosions/arcane-burst'},
  lightning: {hit: 'lightning/arc-discharge', big: 'lightning/static-burst'},
  necrotic: {hit: 'shadow/shadow-burst', big: 'shadow/soul-drain'},
  piercing: {hit: 'impacts/hit-spark', big: 'impacts/blood-splat'},
  poison: {hit: 'hazards/poison-dart-puff', big: 'explosions/toxic-explosion'},
  psychic: {hit: 'emotes/shock-lines', big: 'impacts/hit-spark@void'},
  radiant: {hit: 'holy/radiant-burst', big: 'explosions/holy-explosion'},
  slashing: {hit: 'impacts/hit-spark', big: 'shadow/blood-slash'},
  thunder: {hit: 'impacts/shockwave-ring', big: 'lightning/thunderclap'},
};
export const BIG_HIT = 12;
export const HIT = {
  crit: ['impacts/crit-hit', 'ui/combo-flash'],
  resisted: 'impacts/elemental-resist-plink',
  absorbed: 'scifi/shield-hit',
  wardBroken: 'holy/divine-shield-break',
  guardBroken: 'impacts/guard-crush-shatter',
  armorBroken: 'impacts/armor-break-shards',
  blocked: ['impacts/block-guard', 'impacts/metal-clang'],
  parried: 'impacts/parry',
  perfectParry: 'impacts/perfect-parry-flash',
  counter: ['impacts/counter-hit-burst', 'impacts/clash-sparks'],
  stagger: 'impacts/stagger-flash',
  prone: 'impacts/floor-bounce-shock',
  launched: 'impacts/launcher-burst',
  knockout: 'impacts/knockout-blast',
  slam: 'impacts/ground-slam',
  wall: 'impacts/wall-bounce-slam',
};
/** How a fallen creature goes, by its name then its type. */
export const DEATHS = [
  [/skeleton|lich|bone/, 'impacts/death-poof', 'shadow/bone-shatter'],
  [/ooze|slime|jelly|pudding|cube/, 'impacts/slime-splat'],
  [/ghost|wraith|specter|spectre|shadow|will o|poltergeist|banshee/, 'shadow/ghost-wisp', 'shadow/soul-harvest'],
  [/fire|magma|magmin|phoenix|salamander|efreet/, 'fire/phoenix-burst'],
  [/undead|zombie|ghoul|wight|mummy|vampire/, 'impacts/death-poof', 'shadow/soul-harvest'],
  [/water|merrow|sahuagin|kuo/, 'water/bubble-burst', 'impacts/death-poof'],
  [/construct|armor|golem|sword|helmed/, 'impacts/armor-break-shards', 'impacts/metal-clang'],
];
export const DEATH_DEFAULT = 'impacts/death-poof';
export const HERO_FALLS = ['impacts/knockout-blast', 'ui/guard-break'];

// ---------- D and F. spells ----------
/** The flourish on a caster as a spell of an element starts. */
export const CAST = {
  arcane: 'arcane/arcane-cast', fire: 'fire/fire-cast', ice: 'ice/ice-cast', lightning: 'lightning/lightning-cast',
  holy: 'holy/holy-cast', shadow: 'shadow/shadow-cast', nature: 'nature/nature-cast', water: 'water/water-cast',
};
export const ELEMENT_OF_DAMAGE = {
  acid: 'nature', bludgeoning: 'arcane', cold: 'ice', fire: 'fire', force: 'arcane', lightning: 'lightning', necrotic: 'shadow',
  piercing: 'arcane', poison: 'nature', psychic: 'shadow', radiant: 'holy', slashing: 'arcane', thunder: 'lightning', heal: 'holy',
};
/**
 * A spell's parts, in the order they happen:
 * fly   — a shot from the caster to each target, then `hit`
 * beam  — stretched from the caster to the target
 * cone  — thrown from the caster toward the aim
 * at    — played on each target
 * area  — played at the aim, sized to the spell's area
 * self  — played on the caster
 * from  — played where the caster left (teleports)
 */
const spell = (cast, parts = {}) => ({cast, ...parts});
const flight = (name, impactName = name) => ({fly: P + name + '-flight', hit: P + impactName + '-impact'});
export const SPELLS = {
  // fire
  'fire bolt': spell('fire', flight('fireball')),
  'produce flame': spell('fire', {fly: P + 'fireball-flight', hit: 'fire/fireball-impact'}),
  fireball: spell('fire', {fly: P + 'fireball-flight', area: ['explosions/big-explosion', 'fire/flame-ring']}),
  'delayed blast fireball': spell('fire', {fly: P + 'fireball-flight', area: ['explosions/big-explosion', 'explosions/fire-nova']}),
  'burning hands': spell('fire', {cone: ['fire/fire-breath']}),
  'fire breath': spell('fire', {cone: ['fire/fire-breath']}),
  'aganazzars scorcher': spell('fire', {cone: ['fire/flamethrower']}),
  'wall of fire': spell('fire', {area: ['fire/fire-wall']}),
  'meteor swarm': spell('fire', {area: ['telegraphs/meteor-shadow', 'fire/meteor-strike']}),
  'melfs minute meteors': spell('fire', {at: ['fire/meteor-strike']}),
  'flaming sphere': spell('fire', {at: ['fire/fire-tornado']}),
  'scorching ray': spell('fire', {fly: P + 'fireball-flight', hit: 'fire/incinerate'}),
  'flame strike': spell('fire', {area: ['fire/fire-pillar', 'holy/divine-beam']}),
  'fire storm': spell('fire', {area: ['fire/fire-pillar', 'explosions/fire-nova']}),
  'create bonfire': spell('fire', {at: ['fire/ground-flames']}),
  immolation: spell('fire', {at: ['fire/incinerate']}),
  'hellish rebuke': spell('fire', {at: ['fire/fire-pillar']}),
  'heat metal': spell('fire', {at: ['fire/incinerate']}),
  'green flame blade': spell('fire', {at: ['melee/blade-beam-slash@ember']}),
  'flame blade': spell('fire', {self: ['melee/weapon-charge-glint']}),
  'flame arrows': spell('fire', {self: ['melee/weapon-charge-glint']}),
  'searing smite': spell('fire', {self: ['melee/weapon-charge-glint'], at: ['holy/holy-smite']}),
  'fire shield': spell('fire', {self: ['fire/flame-ring']}),
  'sickening radiance': spell('holy', {area: ['explosions/fire-nova']}),
  // ice
  'ray of frost': spell('ice', {fly: P + 'ice-shard-flight', hit: 'ice/glacial-lance-burst'}),
  frostbite: spell('ice', {at: ['ice/ice-spike']}),
  'ice knife': spell('ice', {fly: P + 'ice-shard', hit: P + 'ice-shard-impact'}),
  'cone of cold': spell('ice', {cone: ['ice/frost-breath'], area: ['ice/cryo-crystal-ring']}),
  'cold breath': spell('ice', {cone: ['ice/frost-breath']}),
  'wall of ice': spell('ice', {area: ['ice/ice-wall']}),
  'ice storm': spell('ice', {area: ['ice/icicle-rain', 'explosions/frost-explosion']}),
  'sleet storm': spell('ice', {area: ['ice/blizzard']}),
  'armor of agathys': spell('ice', {self: ['ice/cryo-crystal-ring']}),
  'snillocs snowball swarm': spell('ice', {area: ['ice/snowball-impact', 'ice/frost-nova']}),
  'otilukes freezing sphere': spell('ice', {area: ['ice/frost-nova', 'explosions/frost-explosion']}),
  // lightning and thunder
  'lightning bolt': spell('lightning', {beam: 'lightning/chain-lightning', ...flight('lightning-bolt')}),
  'chain lightning': spell('lightning', {beam: 'lightning/chain-lightning', at: ['lightning/arc-discharge']}),
  'call lightning': spell('lightning', {area: ['lightning/lightning-strike']}),
  'lightning arrow': spell('lightning', {fly: P + 'lightning-bolt-flight', hit: 'explosions/lightning-explosion'}),
  'shocking grasp': spell('lightning', {beam: 'lightning/lightning-whip'}),
  'lightning lure': spell('lightning', {beam: 'lightning/lightning-whip'}),
  'witch bolt': spell('lightning', {beam: 'lightning/chain-lightning', at: ['lightning/arc-discharge']}),
  'storm sphere': spell('lightning', {fly: 'lightning/ball-lightning', area: ['lightning/storm-field']}),
  'storm of vengeance': spell('lightning', {area: ['lightning/storm-field']}),
  thunderwave: spell('lightning', {cone: ['wind/shock-cone'], self: ['lightning/thunderclap']}),
  thunderclap: spell('lightning', {self: ['lightning/thunderclap']}),
  shatter: spell('lightning', {area: ['wind/sonic-boom', 'impacts/shockwave-ring']}),
  'thunder step': spell('lightning', {from: ['lightning/thunderclap'], self: ['lightning/lightning-dash', 'lightning/volt-step-trail']}),
  'thunderous smite': spell('lightning', {self: ['melee/weapon-charge-glint'], at: ['lightning/thunderclap']}),
  'destructive wave': spell('lightning', {self: ['impacts/shockwave-ring@solar', 'wind/sonic-boom']}),
  // healing and holy
  'cure wounds': spell('holy', {at: ['holy/holy-heal']}),
  'healing word': spell('holy', {at: ['holy/light-orb-heal']}),
  'mass cure wounds': spell('holy', {area: ['holy/healing-rain']}),
  'mass healing word': spell('holy', {at: ['holy/light-orb-heal'], area: ['holy/healing-circle']}),
  'prayer of healing': spell('holy', {at: ['holy/prayer-motes'], area: ['holy/healing-circle@mana']}),
  heal: spell('holy', {at: ['holy/holy-heal', 'ui/hp-restore-flash']}),
  'mass heal': spell('holy', {area: ['holy/healing-rain'], at: ['holy/holy-heal']}),
  'power word heal': spell('holy', {at: ['holy/holy-heal', 'ui/respawn-shimmer']}),
  'healing spirit': spell('holy', {at: ['holy/spirit-mend']}),
  'aura of life': spell('holy', {self: ['holy/healing-circle@rose']}),
  aid: spell('holy', {at: ['holy/angelic-wings', 'ui/shield-gain']}),
  revivify: spell('holy', {at: ['holy/revive-pillar']}),
  'raise dead': spell('holy', {at: ['holy/resurrect']}),
  resurrection: spell('holy', {at: ['holy/resurrect', 'holy/angelic-wings']}),
  'true resurrection': spell('holy', {at: ['holy/revive-pillar@spirit', 'holy/resurrect']}),
  'spare the dying': spell('holy', {at: ['holy/angel-feathers']}),
  'lesser restoration': spell('holy', {at: ['holy/purify', 'ui/debuff-cleanse']}),
  'greater restoration': spell('holy', {at: ['holy/cleanse-wave', 'ui/debuff-cleanse']}),
  'protection from poison': spell('holy', {at: ['holy/purify']}),
  bless: spell('holy', {at: ['holy/blessing-beam', 'ui/buff-arrow']}),
  'shield of faith': spell('holy', {at: ['ui/shield-gain']}),
  sanctuary: spell('holy', {at: ['holy/sanctuary']}),
  'spirit guardians': spell('holy', {self: ['holy/holy-nova']}),
  'guiding bolt': spell('holy', flight('holy-lance')),
  'sacred flame': spell('holy', {at: ['holy/divine-beam']}),
  'toll the dead': spell('shadow', {at: ['holy/sacred-bell-ring', 'shadow/shadow-burst']}),
  'word of radiance': spell('holy', {self: ['holy/radiant-burst@emerald']}),
  dawn: spell('holy', {area: ['holy/holy-nova']}),
  moonbeam: spell('holy', {area: ['holy/holy-nova']}),
  sunbeam: spell('holy', {beam: 'arcane/arcane-beam', at: ['holy/radiant-burst']}),
  sunburst: spell('holy', {area: ['explosions/holy-explosion', 'holy/holy-nova']}),
  daylight: spell('holy', {area: ['holy/radiant-burst']}),
  light: spell('holy', {at: ['holy/radiant-burst@cyan']}),
  'protection from evil and good': spell('holy', {at: ['holy/aegis-ward']}),
  'protection from energy': spell('holy', {at: ['holy/aegis-ward@emerald']}),
  'death ward': spell('holy', {at: ['holy/halo-crown']}),
  'holy aura': spell('holy', {self: ['holy/aegis-ward@arcane']}),
  'holy weapon': spell('holy', {at: ['melee/weapon-charge-glint']}),
  'divine favor': spell('holy', {self: ['ui/buff-arrow']}),
  'divine word': spell('holy', {self: ['holy/sacred-bell-ring', 'holy/holy-nova']}),
  'crusaders mantle': spell('holy', {self: ['holy/paladin-aura@crimson']}),
  'circle of power': spell('holy', {self: ['holy/paladin-aura@arcane']}),
  'warding bond': spell('holy', {at: ['holy/aegis-ward@crimson']}),
  guidance: spell('holy', {at: ['ui/buff-arrow']}),
  heroism: spell('holy', {at: ['ui/heart-pickup']}),
  'heroes feast': spell('holy', {area: ['holy/healing-circle@rose'], at: ['ui/heart-pickup']}),
  'wrathful smite': spell('shadow', {self: ['melee/weapon-charge-glint'], at: ['holy/holy-smite']}),
  'blinding smite': spell('holy', {self: ['melee/weapon-charge-glint']}),
  'staggering smite': spell('shadow', {self: ['melee/weapon-charge-glint']}),
  'banishing smite': spell('holy', {self: ['melee/weapon-charge-glint']}),
  'divine smite': spell('holy', {at: ['holy/holy-sword-fall']}),
  // arcane and force
  'eldritch blast': spell('arcane', {beam: 'arcane/arcane-beam', hit: P + 'arcane-bolt-impact'}),
  disintegrate: spell('arcane', {beam: 'arcane/arcane-beam', at: ['shadow/void-implosion']}),
  'magic missile': spell('arcane', {fly: P + 'magic-missile', hit: 'impacts/magic-hit'}),
  'chromatic orb': spell('arcane', {fly: 'arcane/arcane-orb-projectile', hit: 'explosions/arcane-burst'}),
  'chaos bolt': spell('arcane', {fly: 'arcane/arcane-orb-projectile', hit: 'explosions/arcane-burst'}),
  'prismatic spray': spell('arcane', {area: ['arcane/arcane-rain']}),
  'arcane hand': spell('arcane', {at: ['impacts/heavy-punch-ring']}),
  'bigbys hand': spell('arcane', {at: ['impacts/heavy-punch-ring']}),
  'mordenkainens sword': spell('arcane', {at: ['melee/blade-beam-slash']}),
  'spiritual weapon': spell('holy', {at: ['melee/blade-beam-slash@holy']}),
  'sword burst': spell('arcane', {self: ['melee/spin-slash@void']}),
  'steel wind strike': spell('arcane', {at: ['melee/x-slash@void', 'wind/wind-slash-wave']}),
  'booming blade': spell('lightning', {at: ['melee/blade-beam-slash@emerald', 'lightning/thunderclap']}),
  'cloud of daggers': spell('arcane', {area: ['melee/spin-slash']}),
  'blade barrier': spell('arcane', {area: ['melee/spin-slash@holy']}),
  'shadow blade': spell('shadow', {self: ['melee/greatsword-sweep@void']}),
  'dispel magic': spell('arcane', {at: ['arcane/dispel', 'scifi/emp-pulse']}),
  counterspell: spell('arcane', {at: ['arcane/shield-shatter', 'lightning/emp-shock-ring']}),
  'antimagic field': spell('arcane', {self: ['scifi/emp-pulse', 'lightning/emp-shock-ring']}),
  'detect magic': spell('arcane', {self: ['scifi/scanner-sweep']}),
  'true seeing': spell('arcane', {at: ['scifi/scanner-sweep']}),
  'see invisibility': spell('arcane', {self: ['scifi/scanner-sweep']}),
  'mage armor': spell('arcane', {at: ['ui/shield-gain']}),
  shield: spell('arcane', {self: ['scifi/shield-hit']}),
  'globe of invulnerability': spell('arcane', {self: ['arcane/magic-circle@solar']}),
  'antilife shell': spell('nature', {self: ['arcane/magic-circle@venom']}),
  'wall of force': spell('arcane', {area: ['holy/barrier-block']}),
  forcecage: spell('arcane', {at: ['arcane/mana-shield']}),
  'otilukes resilient sphere': spell('arcane', {at: ['arcane/mana-shield']}),
  'misty step': spell('arcane', {from: ['arcane/blink-out'], self: ['arcane/teleport-in', 'arcane/blink-dash']}),
  'far step': spell('arcane', {from: ['arcane/blink-out'], self: ['arcane/blink-dash']}),
  'dimension door': spell('arcane', {from: ['scifi/teleport-beam'], self: ['arcane/teleport-in@spirit']}),
  teleport: spell('arcane', {from: ['scifi/warp-jump'], self: ['arcane/teleport-in@solar']}),
  'vortex warp': spell('arcane', {from: ['wind/vacuum-pull'], self: ['arcane/teleport-in@frost']}),
  'bounding step': spell('arcane', {self: ['movement/double-jump-ring']}),
  'time stop': spell('arcane', {self: ['arcane/time-stop']}),
  'gravity sinkhole': spell('arcane', {area: ['explosions/implosion']}),
  maelstrom: spell('water', {area: ['water/whirlpool', 'arcane/gravity-well']}),
  polymorph: spell('arcane', {at: ['arcane/polymorph-poof']}),
  'tensers transformation': spell('arcane', {self: ['status/power-up-aura@void']}),
  'mirror image': spell('arcane', {self: ['scifi/hologram-glitch']}),
  blur: spell('arcane', {self: ['scifi/hologram-glitch']}),
  'silvery barbs': spell('arcane', {at: ['ui/debuff-arrow']}),
  'glyph of warding': spell('arcane', {area: ['arcane/rune-trap']}),
  symbol: spell('arcane', {area: ['arcane/rune-trap', 'hazards/cursed-floor-rune@gold']}),
  'magic circle': spell('arcane', {area: ['arcane/magic-circle']}),
  'mind blank': spell('arcane', {at: ['holy/aegis-ward@frost']}),
  foresight: spell('arcane', {at: ['emotes/lightbulb-idea']}),
  wish: spell('arcane', {self: ['explosions/firework-burst', 'arcane/time-stop']}),
  'conjure animals': spell('nature', {area: ['arcane/portal-summon@venom']}),
  'summon beast': spell('nature', {area: ['arcane/portal-summon@venom']}),
  'find familiar': spell('arcane', {area: ['arcane/portal-summon@spirit']}),
  'artificer servant': spell('arcane', {area: ['arcane/portal-summon@ember']}),
  // shadow
  'inflict wounds': spell('shadow', {at: ['shadow/shadow-burst']}),
  'chill touch': spell('shadow', {fly: P + 'shadow-bolt-flight', hit: 'shadow/soul-drain'}),
  'vampiric touch': spell('shadow', {beam: 'shadow/soul-drain', self: ['status/lifesteal-orb']}),
  'life transference': spell('shadow', {beam: 'shadow/soul-drain', self: ['shadow/blood-nova']}),
  enervation: spell('shadow', {beam: 'shadow/soul-drain', self: ['status/lifesteal-orb']}),
  harm: spell('shadow', {at: ['shadow/blood-nova']}),
  'ray of sickness': spell('nature', flight('shadow-bolt')),
  'finger of death': spell('shadow', {fly: 'shadow/shadow-bolt', hit: 'shadow/soul-harvest'}),
  'circle of death': spell('shadow', {area: ['explosions/shadow-explosion']}),
  'negative energy flood': spell('shadow', {at: ['shadow/soul-harvest']}),
  'power word kill': spell('shadow', {at: ['shadow/soul-harvest', 'telegraphs/unblockable-flash']}),
  'power word stun': spell('arcane', {at: ['telegraphs/unblockable-flash']}),
  blight: spell('shadow', {at: ['shadow/shadow-burst']}),
  hex: spell('shadow', {at: ['shadow/hex-sigil']}),
  'bestow curse': spell('shadow', {at: ['shadow/curse']}),
  bane: spell('shadow', {at: ['ui/debuff-arrow', 'shadow/curse']}),
  darkness: spell('shadow', {area: ['shadow/dark-mist']}),
  'maddening darkness': spell('shadow', {area: ['shadow/dark-mist', 'shadow/void-rift']}),
  'animate dead': spell('shadow', {area: ['shadow/necro-summon-circle', 'shadow/grave-rise']}),
  'create undead': spell('shadow', {area: ['shadow/necro-summon-circle', 'shadow/grave-rise']}),
  'hunger of hadar': spell('shadow', {area: ['shadow/void-rift', 'shadow/shadow-tendrils']}),
  'evards black tentacles': spell('shadow', {area: ['shadow/shadow-tendrils']}),
  'arms of hadar': spell('shadow', {self: ['shadow/shadow-spikes']}),
  'shadow of moil': spell('shadow', {self: ['shadow/dark-mist']}),
  'spirit shroud': spell('shadow', {self: ['shadow/ghost-wisp']}),
  'mind sliver': spell('shadow', {at: ['emotes/shock-lines']}),
  'mind spike': spell('shadow', {at: ['emotes/shock-lines']}),
  'tashas mind whip': spell('shadow', {beam: 'lightning/lightning-whip', at: ['emotes/shock-lines']}),
  'dissonant whispers': spell('shadow', {at: ['emotes/shock-lines', 'emotes/gloom-cloud']}),
  'vicious mockery': spell('shadow', {at: ['emotes/anger-vein']}),
  'synaptic static': spell('shadow', {area: ['explosions/shadow-explosion'], at: ['emotes/shock-lines']}),
  'psychic scream': spell('shadow', {at: ['emotes/shock-lines']}),
  'phantasmal killer': spell('shadow', {at: ['shadow/ghost-wisp', 'emotes/gloom-cloud']}),
  'phantasmal force': spell('shadow', {at: ['scifi/hologram-glitch']}),
  weird: spell('shadow', {area: ['shadow/void-implosion']}),
  'feeblemind': spell('shadow', {at: ['emotes/question-mark']}),
  fear: spell('shadow', {cone: ['wind/shock-cone'], at: ['emotes/gloom-cloud']}),
  'cause fear': spell('shadow', {at: ['emotes/gloom-cloud']}),
  'cone of fear': spell('shadow', {cone: ['wind/shock-cone']}),
  banishment: spell('arcane', {at: ['arcane/blink-dash@void', 'arcane/dispel']}),
  // minds
  'charm person': spell('arcane', {at: ['emotes/heart-pop']}),
  'charm monster': spell('arcane', {at: ['emotes/heart-pop']}),
  'dominate beast': spell('arcane', {at: ['emotes/heart-pop', 'shadow/hex-sigil']}),
  'dominate person': spell('arcane', {at: ['emotes/heart-pop', 'shadow/hex-sigil']}),
  'dominate monster': spell('arcane', {at: ['emotes/heart-pop', 'shadow/hex-sigil']}),
  suggestion: spell('arcane', {at: ['emotes/thinking-dots']}),
  command: spell('arcane', {at: ['emotes/alert-exclaim']}),
  'command flee': spell('arcane', {at: ['emotes/alert-exclaim']}),
  'command grovel': spell('arcane', {at: ['impacts/floor-bounce-shock']}),
  'compelled duel': spell('holy', {at: ['emotes/anger-vein']}),
  confusion: spell('arcane', {at: ['emotes/question-mark']}),
  'enemies abound': spell('shadow', {at: ['emotes/anger-vein']}),
  'hypnotic pattern': spell('arcane', {area: ['nature/pollen-drift']}),
  'tashas hideous laughter': spell('arcane', {at: ['emotes/happy-sparkles']}),
  'ottos irresistible dance': spell('arcane', {at: ['emotes/music-notes']}),
  'mental prison': spell('shadow', {at: ['status/reflect-barrier@violet']}),
  maze: spell('arcane', {at: ['arcane/blink-dash@solar']}),
  sleep: spell('arcane', {area: ['nature/pollen-drift']}),
  'hold person': spell('arcane', {at: ['shadow/spectral-chains']}),
  'hold monster': spell('arcane', {at: ['shadow/spectral-chains']}),
  'id insinuation': spell('shadow', {at: ['emotes/anger-vein']}),
  silence: spell('arcane', {area: ['arcane/magic-circle@frost']}),
  'blindness deafness': spell('shadow', {at: ['ui/debuff-arrow']}),
  slow: spell('arcane', {at: ['ui/debuff-arrow']}),
  haste: spell('arcane', {at: ['ui/buff-arrow', 'movement/air-dash-burst@holy']}),
  longstrider: spell('nature', {at: ['movement/air-dash-burst@emerald']}),
  jump: spell('nature', {at: ['movement/double-jump-ring@emerald']}),
  fly: spell('arcane', {at: ['wind/updraft']}),
  'feather fall': spell('arcane', {at: ['wind/updraft', 'holy/angel-feathers']}),
  'gaseous form': spell('arcane', {at: ['smoke/steam-burst']}),
  invisibility: spell('arcane', {at: ['smoke/dust-puff', 'scifi/cloak-shimmer']}),
  'greater invisibility': spell('arcane', {at: ['scifi/cloak-shimmer']}),
  'pass without trace': spell('nature', {self: ['smoke/smoke-screen']}),
  'enhance ability': spell('nature', {at: ['ui/buff-arrow']}),
  'elemental bane': spell('arcane', {at: ['ui/debuff-arrow']}),
  'elemental weapon': spell('arcane', {at: ['melee/weapon-charge-glint']}),
  'absorb elements': spell('arcane', {self: ['status/reflect-barrier@emerald']}),
  resistance: spell('holy', {at: ['holy/aegis-ward@frost']}),
  stoneskin: spell('nature', {at: ['impacts/rock-shatter']}),
  invulnerability: spell('arcane', {at: ['arcane/mana-shield']}),
  'leomunds tiny hut': spell('arcane', {area: ['arcane/magic-circle@spirit']}),
  'tiny hut': spell('arcane', {area: ['arcane/magic-circle@spirit']}),
  // nature, earth, water, wind
  entangle: spell('nature', {area: ['nature/vine-snare']}),
  'ensnaring strike': spell('nature', {self: ['melee/weapon-charge-glint'], at: ['nature/vine-snare']}),
  'spike growth': spell('nature', {area: ['nature/earth-spike']}),
  'erupting earth': spell('nature', {area: ['nature/earth-spike', 'crafting/dig-dirt-clods']}),
  'maximilians earthen grasp': spell('nature', {at: ['crafting/dig-dirt-clods', 'nature/earth-spike']}),
  'earth tremor': spell('nature', {area: ['nature/fissure', 'nature/rockfall']}),
  earthquake: spell('nature', {area: ['nature/fissure', 'impacts/ground-slam']}),
  earthbind: spell('nature', {at: ['nature/vine-snare']}),
  catapult: spell('arcane', {fly: 'nature/boulder-toss', hit: 'impacts/crater-impact'}),
  'wall of thorns': spell('nature', {area: ['nature/thorn-wall']}),
  'thorn whip': spell('nature', {beam: 'water/water-whip', hit: P + 'thorn-shot-impact'}),
  'hail of thorns': spell('nature', {fly: P + 'thorn-shot-flight', hit: P + 'thorn-shot-impact'}),
  'verdant shot': spell('nature', {self: ['melee/weapon-charge-glint'], at: ['nature/sprout-burst']}),
  'springs momentum': spell('nature', {at: ['wind/petal-gust', 'nature/lotus-bloom']}),
  'arrow of renewal': spell('nature', {fly: P + 'arrow-flight', hit: 'nature/bloom-heal'}),
  barkskin: spell('nature', {at: ['nature/sprout-burst']}),
  goodberry: spell('nature', {self: ['nature/sprout-burst', 'crafting/crop-harvest-pop', 'nature/bloom-heal']}),
  'plant growth': spell('nature', {area: ['nature/sprout-burst', 'nature/leaf-storm']}),
  regenerate: spell('nature', {at: ['nature/lotus-bloom', 'nature/rejuvenation-vines']}),
  'guardian of nature': spell('nature', {self: ['nature/leaf-storm']}),
  'insect plague': spell('nature', {area: ['nature/spore-burst']}),
  infestation: spell('nature', {at: ['nature/spore-burst']}),
  grease: spell('nature', {area: ['nature/mud-splash']}),
  web: spell('nature', {area: ['nature/vine-snare']}),
  'stinking cloud': spell('nature', {area: ['nature/poison-cloud']}),
  cloudkill: spell('nature', {area: ['explosions/toxic-explosion', 'nature/poison-cloud']}),
  'poison spray': spell('nature', {cone: ['nature/acid-spit'], at: ['hazards/poison-dart-puff']}),
  'primal savagery': spell('nature', {at: ['melee/dual-claw-rend']}),
  'acid splash': spell('nature', flight('acid-glob')),
  'melfs acid arrow': spell('nature', flight('acid-glob')),
  'tashas caustic brew': spell('nature', {cone: ['nature/acid-spit'], at: ['nature/acid-splash']}),
  'vitriolic sphere': spell('nature', {fly: P + 'acid-glob-flight', area: ['explosions/toxic-explosion', 'nature/acid-splash']}),
  'incendiary cloud': spell('fire', {area: ['smoke/ash-drift', 'explosions/fire-nova']}),
  'fog cloud': spell('water', {area: ['ambient/fog-bank']}),
  'create or destroy water': spell('water', {area: ['water/water-splash', 'crafting/watering-splash']}),
  'shape water': spell('water', {beam: 'water/water-jet'}),
  'water breathing': spell('water', {at: ['water/bubble-shield']}),
  'water walk': spell('water', {at: ['water/ripple']}),
  'tidal wave': spell('water', {area: ['water/tidal-wave', 'water/water-geyser']}),
  'watery sphere': spell('water', {area: ['water/water-prison-bubble']}),
  'gust of wind': spell('water', {cone: ['wind/wind-gust', 'wind/gale-tunnel']}),
  'warding wind': spell('arcane', {self: ['wind/whirlwind']}),
  'wind wall': spell('arcane', {area: ['wind/wind-slash-wave', 'wind/tornado']}),
  whirlwind: spell('arcane', {area: ['wind/tornado']}),
  'dust devil': spell('arcane', {area: ['wind/whirlwind', 'smoke/dust-puff']}),
  'zephyr strike': spell('nature', {self: ['wind/air-burst']}),
  'wind blade': spell('arcane', {fly: 'wind/wind-blade', hit: 'wind/air-burst'}),
  'hunters mark': spell('nature', {at: ['telegraphs/lock-on-reticle']}),
  'faerie fire': spell('nature', {area: ['nature/fairy-motes']}),
  'dancing lights': spell('nature', {area: ['nature/fairy-motes']}),
  druidcraft: spell('nature', {at: ['wind/petal-gust']}),
  prestidigitation: spell('arcane', {at: ['ui/star-burst-pickup']}),
  thaumaturgy: spell('holy', {self: ['holy/sacred-bell-ring']}),
  'mage hand': spell('arcane', {at: ['ui/star-burst-pickup@spirit']}),
  mending: spell('arcane', {at: ['crafting/craft-complete']}),
  identify: spell('arcane', {at: ['crafting/craft-complete']}),
  knock: spell('arcane', {at: ['ui/lock-unlock']}),
  'false life': spell('shadow', {self: ['ui/shield-gain']}),
};

/**
 * Spells whose video clip says it better than anything in the pack: the clip plays even on a pixel board.
 * Judged clip beside effect. Add a spell's name to give it back its clip; take it out to use the table.
 */
export const KEEP_CLIP = new Set([
  // an icon standing in for the spell
  'vicious mockery', 'mind sliver', 'mind spike', 'psychic scream', 'dissonant whispers', 'compelled duel', 'id insinuation',
  'enemies abound', 'command', 'command flee', 'command grovel', 'suggestion', 'tashas hideous laughter', 'confusion',
  'feeblemind', 'foresight', 'guidance', 'divine favor', 'enhance ability', 'slow', 'blindness deafness', 'silvery barbs',
  'elemental bane', 'haste', 'shield of faith', 'mage armor', 'false life', 'heroism', 'heroes feast',
  // only a glint on the weapon
  'flame blade', 'holy weapon', 'blinding smite', 'staggering smite', 'banishing smite', 'elemental weapon',
  // domes, auras and wide areas drawn as one small piece
  'silence', 'globe of invulnerability', 'leomunds tiny hut', 'tiny hut', 'wall of force', 'forcecage', 'spirit guardians',
  'holy aura', 'faerie fire', 'web', 'grease', 'darkness', 'maddening darkness', 'fog cloud', 'gaseous form',
  'cloud of daggers', 'blade barrier', 'insect plague', 'evards black tentacles', 'arms of hadar', 'incendiary cloud',
  'sleep', 'hypnotic pattern',
  // the wrong picture
  'flaming sphere', 'sunbeam', 'stoneskin', 'barkskin', 'ray of sickness', 'banishment', 'maze', 'blur', 'mirror image',
  'phantasmal force',
]);
/** The same for the loop an area leaves on the floor, by the area's name. */
export const KEEP_CLIP_ZONES = new Set([
  'web', 'entangle', 'grease', 'spike growth', 'spirit guardians', 'silence', 'antimagic field', 'globe of invulnerability',
  'circle of power', 'flaming sphere', 'darkness', 'maddening darkness', 'hunger of hadar', 'fog', 'fog cloud', 'wind wall',
]);

/** When a spell is not in the table: by what it does (damage type) and how it is aimed. */
export const SPELL_FALLBACK = {
  acid: {ray: flight('acid-glob'), cone: {cone: ['nature/acid-spit']}, area: {area: ['explosions/toxic-explosion']}},
  bludgeoning: {ray: flight('water-bolt'), cone: {cone: ['wind/shock-cone']}, area: {area: ['impacts/ground-slam']}},
  cold: {ray: flight('ice-shard'), cone: {cone: ['water/frost-mist-spray', 'ice/frost-breath']}, area: {area: ['explosions/frost-explosion']}},
  fire: {ray: flight('fireball'), cone: {cone: ['fire/fire-breath']}, area: {area: ['explosions/big-explosion@venom', 'fire/flame-ring']}},
  force: {ray: flight('arcane-bolt'), cone: {cone: ['wind/air-burst']}, area: {area: ['explosions/arcane-burst']}},
  lightning: {ray: flight('lightning-bolt'), cone: {cone: ['lightning/lightning-dash']}, area: {area: ['explosions/lightning-explosion']}},
  necrotic: {ray: flight('shadow-bolt'), cone: {cone: ['shadow/shadow-bolt']}, area: {area: ['explosions/shadow-explosion']}},
  piercing: {ray: flight('thorn-shot'), cone: {cone: ['wind/wind-blade']}, area: {area: ['explosions/shrapnel-blast']}},
  poison: {ray: flight('acid-glob'), cone: {cone: ['nature/acid-spit']}, area: {area: ['explosions/toxic-explosion']}},
  psychic: {ray: flight('arcane-bolt'), cone: {cone: ['wind/shock-cone']}, area: {area: ['explosions/shadow-explosion']}},
  radiant: {ray: flight('holy-lance'), cone: {cone: ['wind/wind-slash-wave']}, area: {area: ['explosions/holy-explosion']}},
  slashing: {ray: flight('water-bolt'), cone: {cone: ['wind/wind-blade']}, area: {area: ['melee/spin-slash']}},
  thunder: {ray: flight('arcane-bolt'), cone: {cone: ['wind/shock-cone']}, area: {area: ['wind/sonic-boom']}},
  heal: {ray: {at: ['holy/holy-heal']}, cone: {at: ['water/healing-wave']}, area: {area: ['holy/healing-circle@druid'], at: ['water/healing-wave']}},
  none: {ray: {at: ['impacts/magic-hit']}, cone: {cone: ['wind/air-burst']}, area: {area: ['explosions/arcane-burst']}},
};
/** Areas with a flight first: the bead before the blast. */
export const AREA_DIAMETER_FALLBACK = 2;

/** F. Zones that stay on the floor, by the name of what made them. `loop` ids tile over the area. */
export const ZONES = [
  [/wall of fire|burning|bonfire|ground flames|lit oil|oil fire|flames/, ['fire/ground-flames', 'fire/fire-wall']],
  [/flaming sphere/, ['fire/fire-tornado']],
  [/wall of ice/, ['ice/ice-wall']],
  [/ice|frost|frozen/, ['ice/frozen-ground', 'hazards/ice-slick-shimmer']],
  [/sleet|blizzard/, ['ice/blizzard']],
  [/call lightning|thunder cloud/, ['lightning/thunder-cloud']],
  [/storm/, ['lightning/storm-field', 'lightning/thunder-cloud']],
  [/cloudkill|stinking|poison|gas|spore|stench/, ['nature/poison-cloud']],
  [/fog|mist|obscur/, ['ambient/fog-bank']],
  [/smoke|ash/, ['smoke/ash-drift', 'smoke/oil-smoke']],
  [/oil|tar|grease|mud/, ['hazards/tar-pit-bubble']],
  [/darkness|hadar/, ['shadow/dark-mist', 'shadow/void-rift']],
  [/blood|crimson/, ['shadow/crimson-mist']],
  [/spirit guardians|consecrat|hallow/, ['holy/consecrated-ground']],
  [/sanctuary/, ['holy/sanctuary']],
  [/healing|life|spring/, ['holy/healing-circle', 'nature/healing-spring']],
  [/quicksand|sand/, ['nature/quicksand']],
  [/whirlpool|maelstrom|watery|water/, ['water/whirlpool', 'movement/water-surface-ripples']],
  [/gravity/, ['arcane/gravity-well']],
  [/circle|globe|hut|shell|silence|antimagic/, ['arcane/magic-circle']],
  [/thorn/, ['nature/thorn-wall']],
  [/spike growth|erupting/, ['nature/earth-spike']],
  [/tornado|whirlwind|dust devil/, ['wind/tornado']],
  [/updraft|levitat/, ['wind/updraft']],
  [/gust|gale|wind/, ['wind/gale-tunnel']],
  [/web|entangle|root/, ['hazards/tar-pit-bubble']],
  [/rune|glyph|symbol|curse/, ['hazards/cursed-floor-rune']],
  [/acid/, ['hazards/acid-pool-bubble']],
  [/lava|slag|magma/, ['ambient/lava-bubbles']],
  [/electric|lightning/, ['hazards/electric-floor-pad']],
  [/pollen|sleep|hypnotic/, ['nature/pollen-drift']],
];
/**
 * Through a character's eyes every area has to stand as loops: these are for the ones the board shows as clips,
 * or whose loop lies too flat to read from eye height. `sustain` holds a one-shot on its standing frames.
 */
export const EYES_ZONES = [
  [/arrow of renewal/, ['nature/sprout-burst'], {sustain: [10, 17], scale: .65}],
  [/moonbeam/, ['holy/divine-beam'], {sustain: [5, 9], tint: '#bcd4ff'}],
  [/sunbeam/, ['holy/divine-beam'], {sustain: [5, 9]}],
  [/black tentacles|arms of hadar/, ['shadow/shadow-tendrils']],
  [/darkness|hunger of hadar/, ['ambient/cloud-drift'], {tint: '#3a2a55'}],
  [/incendiary/, ['ambient/cloud-drift'], {tint: '#ff8a3c'}],
  [/fog|mist|obscur|sleet/, ['ambient/cloud-drift']],
  [/insect plague/, ['ambient/spores-drift']],
  [/daggers|blade barrier/, ['melee/spin-slash']],
];
/** Areas that hang in the air: through a character's eyes they stand on square after square. */
export const EYES_CLOUDS = /fog|mist|cloud|sleet|darkness|hadar/;
/** The rim of any long-lasting area. */
export const ZONE_EDGE = 'telegraphs/aoe-circle-loop';
/** Walls and fires stand on every square they hold; other areas are only dotted with their loops. */
export const ZONE_FILLED = /wall of (fire|ice|thorns)|burning|bonfire|ground flames|lit oil|oil fire|flames/;
/** The wash over those squares, by what stands on them. Other areas keep the pale one. */
export const ZONE_SHADE = [
  [/wall of fire|burning|bonfire|ground flames|lit oil|oil fire|flames/, '#ff6a1a38'],
  [/wall of ice/, '#8fd4ff4a'],
  [/wall of thorns/, '#4f7a2e4a'],
];

// ---------- E. statuses on tokens ----------
/** `aura` loops while it lasts, `gain` plays once when it starts. Lower `rank` wins the two places. */
const status = (rank, aura, gain, good = false) => ({rank, aura, gain, good});
export const STATUSES = {
  dying: status(0, 'status/bleeding', 'impacts/blood-splat'),
  petrified: status(1, 'status/petrified', 'impacts/rock-shatter'),
  paralyzed: status(2, 'status/electrified', 'shadow/spectral-chains'),
  stunned: status(3, 'status/stun-stars', 'melee/pommel-stun'),
  unconscious: status(4, 'status/sleep', 'impacts/knockout-blast'),
  asleep: status(4, 'status/sleep', 'nature/pollen-drift'),
  stable: status(5, 'status/sleep', 'holy/angel-feathers'),
  restrained: status(6, null, 'nature/vine-snare'),
  grappled: status(7, null, 'movement/grapple-snap'),
  incapacitated: status(8, 'status/stun-stars', 'ui/debuff-arrow'),
  frightened: status(9, 'emotes/gloom-cloud', 'emotes/shock-lines'),
  confused: status(10, 'status/confused', 'emotes/question-mark'),
  charmed: status(11, 'status/charm-hearts', 'emotes/heart-pop'),
  poisoned: status(12, 'status/poisoned', 'ui/debuff-arrow'),
  burning: status(13, 'status/burning-aura', 'smoke/soot-burst'),
  blinded: status(14, 'shadow/dark-mist', 'ui/debuff-arrow'),
  deafened: status(30, 'status/silenced', null),
  silenced: status(15, 'status/silenced', null),
  slowed: status(16, 'status/slowed', 'ui/debuff-arrow'),
  frozen: status(17, 'status/frozen-chill', 'ice/freeze-encase'),
  soaked: status(31, 'status/soaked', 'water/water-splash'),
  cursed: status(18, 'shadow/doom-mark', 'shadow/curse'),
  hex: status(19, 'shadow/doom-mark', 'shadow/hex-sigil'),
  'faerie fire': status(20, 'status/target-mark', 'nature/fairy-motes'),
  'hunters mark': status(20, 'status/target-mark', 'telegraphs/lock-on-reticle'),
  marked: status(20, 'status/target-mark', 'telegraphs/lock-on-reticle'),
  banished: status(3, null, 'arcane/blink-dash@void'),
  surprised: status(21, null, 'emotes/alert-exclaim'),
  turned: status(9, 'emotes/gloom-cloud', 'holy/sacred-bell-ring'),
  // strengths
  rage: status(5, 'status/berserk', 'telegraphs/enrage-flare', true),
  'reckless attack': status(22, null, 'telegraphs/unblockable-flash', true),
  invisible: status(12, 'status/stealth-cloak', 'scifi/cloak-shimmer', true),
  hidden: status(23, 'status/stealth-cloak', 'smoke/dust-puff', true),
  hasted: status(14, 'status/haste', 'ui/buff-arrow', true),
  haste: status(14, 'status/haste', 'ui/buff-arrow', true),
  bless: status(24, 'status/blessed', 'holy/blessing-beam', true),
  blessed: status(24, 'status/blessed', 'holy/blessing-beam', true),
  shield: status(10, 'status/shielded-orbit', 'scifi/shield-hit', true),
  'shield of faith': status(20, 'holy/shield-bubble', 'ui/shield-gain', true),
  sanctuary: status(20, 'holy/sanctuary', 'holy/aegis-ward', true),
  'death ward': status(19, 'holy/halo-crown', 'holy/halo-crown', true),
  'armor of agathys': status(18, 'ice/frost-armor', 'ice/cryo-crystal-ring', true),
  'mage armor': status(33, null, 'status/fortify-armor', true),
  barkskin: status(26, 'nature/barkskin-ward', 'nature/sprout-burst', true),
  'temporary hit points': status(27, null, 'status/fortify-armor', true),
  dodging: status(11, 'status/invincible-shimmer', 'movement/dodge-roll-whoosh', true),
  disengaged: status(32, null, 'smoke/smoke-bomb', true),
  inspiration: status(28, 'status/power-up-aura', 'emotes/lightbulb-idea', true),
  'bardic inspiration': status(28, 'status/power-up-aura@spirit', 'emotes/music-notes', true),
  enlarged: status(29, 'status/power-up-aura@venom', 'ui/buff-arrow', true),
  reduced: status(29, null, 'ui/debuff-arrow'),
  'absorb elements': status(19, 'status/reflect-barrier', 'status/reflect-barrier@holy', true),
  'spirit guardians': status(21, 'holy/paladin-aura', 'holy/holy-nova', true),
  'minute meteors': status(19, 'status/shielded-orbit@holy', null, true),
  'aura of protection': status(34, 'holy/paladin-aura@frost', null, true),
  regenerating: status(17, 'holy/regen-aura', null, true),
  'mirror image': status(22, 'scifi/energy-shield', 'scifi/hologram-glitch', true),
  'gaseous form': status(8, 'smoke/steam-vent', 'smoke/steam-burst', true),
  'dragons breath': status(25, 'lightning/overcharge-aura', 'telegraphs/attack-glint', true),
  overcharged: status(25, 'lightning/overcharge-aura', 'lightning/static-burst', true),
  bladesong: status(20, 'status/haste', 'wind/air-burst', true),
  taunting: status(26, 'status/taunt-aura', 'telegraphs/boss-roar-wave', true),
  'water breathing': status(35, 'water/bubble-shield', null, true),
  'weapon stuck': status(30, null, 'impacts/metal-clang'),
  // The penalties for a natural 1: one bead of sweat as it happens, and nothing hanging over them after.
  fumbled: status(5, null, 'emotes/sweat-drop'),
  // The fall itself is shown as the blow lands (HIT.prone), so nothing more is played or looped.
  prone: status(36, null, null),
};
/** Condition names from the rules that are one of the above by another name. */
export const STATUS_ALIASES = [
  [/^(overextended|lost aim|arcane backlash|off balance)$/, 'fumbled'],
  [/rage/, 'rage'], [/hunters mark/, 'hunters mark'], [/hex/, 'hex'], [/curse|mummy rot|life drained|strength drained/, 'cursed'],
  [/faerie fire/, 'faerie fire'], [/frost|chill|frozen|ray of frost/, 'frozen'], [/burn|alight|on fire|ignite/, 'burning'],
  [/wet|soaked|drench|oiled/, 'soaked'], [/corroded/, 'poisoned'], [/snared|entangle|web/, 'restrained'], [/turned/, 'turned'], [/exhaust|drain|halaster/, 'cursed'],
  [/infection|disease|spore|venom|poison/, 'poisoned'], [/stasis/, 'paralyzed'], [/dragons breath/, 'dragons breath'],
  [/storm|thunder|lightning/, 'overcharged'], [/duel|taunt/, 'taunting'], [/inspir/, 'bardic inspiration'], [/enlarge/, 'enlarged'],
  [/sleep/, 'asleep'], [/mirror image/, 'mirror image'], [/darkmantle/, 'blinded'], [/hypnotic/, 'charmed'], [/fear|whisper/, 'frightened'],
];
export const MAX_AURAS_PER_TOKEN = 2, MAX_LOOPS = 24, MAX_SHOTS = 10;

// ---------- abilities, items and other named actions ----------
/** First match on an action's name. `self` plays on the actor, `target` on whoever it was used on. */
export const ACTIONS = [
  [/turn undead|abjure/, {self: ['holy/sacred-bell-ring', 'holy/holy-nova']}],
  [/channel divinity/, {self: ['holy/radiant-burst']}],
  [/divine sense/, {self: ['scifi/scanner-sweep']}],
  [/divine smite/, {target: ['holy/smite-chain']}],
  [/lay on hands/, {target: ['holy/holy-heal', 'ui/heal-plus']}],
  [/second wind/, {self: ['holy/light-orb-heal', 'ui/hp-restore-flash']}],
  [/action surge/, {self: ['status/power-up-aura', 'telegraphs/super-flash-ring']}],
  [/end rage/, {self: ['smoke/steam-burst']}],
  [/^rage|relentless rage/, {self: ['telegraphs/enrage-flare', 'telegraphs/boss-roar-wave']}],
  [/reckless/, {self: ['telegraphs/unblockable-flash']}],
  [/flurry/, {target: ['melee/flurry-strikes'], self: ['telegraphs/attack-glint']}],
  [/patient defense/, {self: ['movement/dodge-roll-whoosh', 'status/invincible-shimmer']}],
  [/step of the wind/, {self: ['movement/wall-jump-kick', 'movement/air-dash-burst']}],
  [/wholeness of body/, {self: ['holy/holy-heal', 'ui/hp-restore-flash']}],
  [/stillness of mind/, {self: ['holy/purify']}],
  [/ki fueled|martial arts/, {target: ['melee/palm-strike-burst']}],
  [/quickened healing/, {self: ['ui/heal-plus', 'ui/hp-restore-flash']}],
  [/cunning action.*dash|^dash/, {self: ['movement/air-dash-burst', 'smoke/dash-dust']}],
  [/cunning action.*disengage|^disengage/, {self: ['smoke/smoke-bomb']}],
  [/cunning action.*hide|^hide/, {self: ['smoke/smoke-screen']}],
  [/^dodge/, {self: ['movement/dodge-roll-whoosh']}],
  [/steady aim/, {self: ['telegraphs/laser-sightline', 'telegraphs/lock-on-reticle']}],
  [/uncanny dodge|evasion|nimble dodge/, {self: ['movement/dodge-roll-whoosh']}],
  [/deflect/, {self: ['impacts/perfect-parry-flash']}],
  [/parry|riposte/, {self: ['impacts/parry']}],
  [/protection|interpose/, {target: ['impacts/block-guard']}],
  [/bardic inspiration|countercharm/, {self: ['emotes/music-notes'], target: ['ui/buff-arrow']}],
  [/cutting words/, {target: ['emotes/anger-vein', 'ui/debuff-arrow']}],
  [/bladesong/, {self: ['wind/air-burst', 'ui/buff-arrow']}],
  [/wild shape|wild companion|revert to normal/, {self: ['arcane/polymorph-poof', 'nature/leaf-storm']}],
  [/heal wild shape/, {self: ['nature/rejuvenation-vines']}],
  [/natural recovery|arcane recovery|choose restored/, {self: ['status/mana-regen', 'ui/mp-restore-flash']}],
  [/font of magic|pact magic|mystic arcanum|harness divine/, {self: ['ui/mana-pickup', 'status/mana-regen']}],
  [/careful|distant|empowered|extended|heightened|quickened|seeking|subtle|transmuted|twinned/, {self: ['melee/weapon-charge-glint']}],
  [/spirit totem|command healer/, {self: ['shadow/ghost-wisp', 'holy/spirit-mend']}],
  [/hour of reaping/, {self: ['shadow/void-rift', 'shadow/soul-harvest']}],
  [/touch of the long death/, {target: ['shadow/soul-drain']}],
  [/chronal|momentary stasis/, {self: ['arcane/time-stop']}],
  [/history|lessons of the past|war echoes/, {self: ['emotes/lightbulb-idea', 'holy/angelic-wings@arcane']}],
  [/flash of genius|master of tactics/, {self: ['emotes/lightbulb-idea'], target: ['ui/buff-arrow']}],
  [/summon astral|manifest astral|awaken astral/, {self: ['arcane/portal-summon', 'holy/angelic-wings@arcane']}],
  [/command (ancient|homunculus)|bond ancient/, {self: ['emotes/alert-exclaim']}],
  [/infuse|mend homunculus|transmute magic|spell refueling|refuel/, {self: ['crafting/craft-complete', 'crafting/forge-sparks']}],
  [/end infusion|drain magic/, {self: ['crafting/craft-fail-puff']}],
  [/brew|rest elixir|restorative reagents/, {self: ['crafting/alchemy-bubbles@gold']}],
  [/throw .*(potion|healing)/, {self: ['telegraphs/attack-glint'], target: ['ui/potion-drink@elixir', 'ui/heal-plus']}],
  [/drink or administer|elixir|potion|use item/, {self: ['ui/potion-drink'], target: ['ui/heal-plus']}],
  [/rations|meal/, {self: ['ui/heart-pickup']}],
  [/scroll/, {self: ['arcane/arcane-cast']}],
  [/staff of frost/, {self: ['ice/frost-nova']}],
  [/wand of fear/, {self: ['wind/shock-cone', 'emotes/gloom-cloud']}],
  [/winding path/, {self: ['arcane/blink-out', 'lightning/volt-step-trail']}],
  [/radiant weapon|dazzling/, {self: ['melee/weapon-charge-glint', 'holy/radiant-burst@violet']}],
  [/help up/, {target: ['ui/revive-heart', 'smoke/dust-puff']}],
  [/medicine|stabiliz|healers kit|first aid/, {target: ['nature/herbal-poultice']}],
  [/death saving throw/, {self: ['ui/heart-pickup']}],
  [/^wake/, {target: ['emotes/alert-exclaim']}],
  [/shove prone/, {target: ['impacts/floor-bounce-shock', 'movement/ground-slide-trail']}],
  [/^shove/, {target: ['melee/shield-bash', 'movement/skid-dust'], dir: true}],
  [/grapple/, {target: ['movement/grapple-snap']}],
  [/break free/, {self: ['impacts/armor-break-shards']}],
  [/^ready/, {self: ['telegraphs/attack-glint']}],
  [/stood up/, {self: ['smoke/dust-puff']}],
  [/initiative/, {self: ['telegraphs/attack-glint']}],
  [/listen|search|investigat|perception|check/, {self: ['emotes/thinking-dots']}],
  [/talked down/, {target: ['emotes/happy-sparkles']}],
  [/talk to/, {target: ['emotes/question-mark']}],
  [/calm|soothe|bond/, {target: ['emotes/happy-sparkles', 'ui/heart-pickup']}],
  [/morale/, {self: ['emotes/sweat-drop']}],
  [/camp ambush|outside camp|rest interrupted/, {self: ['telegraphs/danger-exclamation', 'hazards/alarm-beacon']}],
  [/long rest|short rest|encounter checks/, {self: ['crafting/campfire-sparks', 'ui/checkpoint-lit']}],
  [/hit die/, {self: ['ui/heal-plus', 'ui/heart-pickup']}],
  [/lockpick|thieves|pick the lock/, {self: ['crafting/craft-fail-puff']}],
  [/altitude|levitate|fly /, {self: ['wind/updraft']}],
  [/sustain witch bolt/, {target: ['lightning/arc-discharge']}],
  [/beam/, {target: ['holy/divine-beam']}],
  [/\bram$|move$/, {target: ['impacts/shockwave-ring@ember']}],
  [/illusion/, {target: ['scifi/hologram-glitch']}],
  [/total control|command /, {target: ['shadow/hex-sigil', 'emotes/heart-pop']}],
  [/light brazier/, {self: ['explosions/small-explosion@venom']}],
  [/kick over/, {self: ['melee/kick-arc', 'smoke/oil-smoke']}],
  [/repeats|saving throw|concentration/, {self: []}],
];
/** A save that fails or holds, and a concentration that breaks. */
export const OUTCOMES = [
  [/broken/, ['arcane/shield-shatter', 'ui/debuff-arrow']],
  [/maintained/, ['ui/star-burst-pickup@frost']],
  [/stays at 1/, ['ui/heart-pickup', 'telegraphs/enrage-flare']],
  [/cured/, ['holy/cleanse-wave']],
  [/freed/, ['emotes/happy-sparkles', 'impacts/armor-break-shards']],
  [/bonded/, ['emotes/heart-pop', 'emotes/happy-sparkles']],
  [/hostile/, ['emotes/anger-vein']],
];

// ---------- monsters ----------
export const MONSTER_ACTIONS = [
  [/fire breath|breath.*fire/, {cone: ['fire/fire-breath', 'fire/flamethrower']}],
  [/cold breath|frost breath/, {cone: ['ice/frost-breath']}],
  [/lightning breath/, {cone: ['lightning/lightning-dash'], beam: 'lightning/chain-lightning'}],
  [/acid breath/, {cone: ['nature/acid-spit', 'water/water-jet']}],
  [/poison breath|breath/, {cone: ['nature/acid-spit'], area: ['nature/poison-cloud']}],
  [/blinding spittle|spit/, {cone: ['nature/acid-spit']}],
  [/frightful|roar|howl|bellow|gibber|wail|shriek|screech/, {self: ['telegraphs/boss-roar-wave', 'wind/sonic-boom']}],
  [/lair action/, {self: ['telegraphs/boss-roar-wave', 'telegraphs/super-flash-ring']}],
  [/legendary|villain/, {self: ['telegraphs/super-flash-ring', 'telegraphs/unblockable-flash']}],
  [/multiattack|frenzy/, {self: ['telegraphs/attack-glint']}],
  [/confusing gaze|confus/, {self: ['emotes/question-mark'], area: ['status/confused']}],
  [/glare|gaze|stare/, {self: ['telegraphs/laser-sightline'], area: ['emotes/gloom-cloud']}],
  [/spore/, {area: ['nature/spore-burst']}],
  [/stench/, {area: ['nature/poison-cloud']}],
  [/smoke/, {area: ['smoke/smoke-screen']}],
  [/darkness/, {area: ['shadow/dark-mist']}],
  [/aberrant ground|burrow|eruption/, {area: ['nature/mud-splash', 'crafting/dig-dirt-clods']}],
  [/web/, {area: ['nature/vine-snare', 'hazards/tar-pit-bubble']}],
  [/reel|pull|drag/, {beam: 'water/water-whip', area: ['wind/vacuum-pull']}],
  [/tendril|tentacle/, {area: ['shadow/shadow-tendrils']}],
  [/charge|trample|rampage/, {self: ['impacts/ground-slam', 'smoke/dash-dust']}],
  [/leap|pounce/, {self: ['movement/super-jump-launch']}],
  [/summon|call|swarm/, {area: ['arcane/portal-summon@void']}],
  [/raise|reassemble|rise/, {area: ['shadow/bone-spike-erupt', 'shadow/grave-rise']}],
  [/explode|death burst|detonat/, {area: ['explosions/shrapnel-blast', 'fire/lava-burst']}],
  [/slam|quake|stomp/, {area: ['impacts/ground-slam', 'impacts/crater-impact']}],
  [/invisib|vanish/, {self: ['scifi/cloak-shimmer']}],
  [/teleport|blink|shadow step|misty/, {self: ['shadow/shadow-step']}],
  [/drain|siphon/, {self: ['status/lifesteal-orb', 'shadow/soul-drain']}],
  [/rally/, {self: ['hazards/alarm-beacon', 'telegraphs/danger-exclamation']}],
  [/spirit strike/, {area: ['shadow/ghost-wisp']}],
];

// ---------- G. traps, hazards and surges ----------
export const HAZARDS = [
  [/pressure plate|spike/, ['hazards/pressure-plate-click', 'hazards/spike-trap-pop']],
  [/bear|snare|jaw/, ['hazards/bear-trap-snap']],
  [/briar|thorn|bramble|root/, ['hazards/thorny-briar-snap']],
  [/dart|needle/, ['hazards/arrow-slit-fire', 'hazards/poison-dart-puff']],
  [/arrow|slit|bolt trap/, ['hazards/arrow-slit-fire']],
  [/pendulum|swinging|blade|scythe/, ['hazards/pendulum-whoosh']],
  [/saw/, ['hazards/sawblade-sparks']],
  [/tripwire|wire|alarm/, ['hazards/laser-tripwire@amber', 'hazards/alarm-beacon']],
  [/curse|necrotic/, ['hazards/cursed-floor-rune@crimson']],
  [/rune|glyph|symbol|ward/, ['hazards/cursed-floor-rune', 'arcane/rune-trap']],
  [/electric|lightning|shock/, ['hazards/electric-floor-pad']],
  [/frost|cold|ice|freez/, ['hazards/frost-jet-vent', 'hazards/ice-slick-shimmer']],
  [/lava|slag|magma/, ['fire/lava-burst', 'hazards/lava-geyser']],
  [/flame|fire|burn|forge/, ['hazards/flame-jet-vent', 'fire/fire-pillar']],
  [/gas|poison|spore|stench|fume/, ['hazards/poison-gas-vent']],
  [/acid/, ['hazards/acid-pool-bubble', 'nature/acid-splash']],
  [/tar|web|sticky|mud/, ['hazards/tar-pit-bubble']],
  [/steam|boiler|pipe/, ['hazards/steam-pipe-leak', 'smoke/steam-burst']],
  [/stalactite|ceiling/, ['hazards/falling-stalactite-dust', 'nature/rockfall']],
  [/boulder|rolling/, ['hazards/boulder-roll-dust', 'impacts/crater-impact']],
  [/rockfall|rock|cave in|collapse|rubble/, ['nature/rockfall']],
  [/crumbl|flagstone|floor|pit/, ['hazards/crumbling-tile-dust', 'impacts/floor-bounce-shock']],
  [/keg|powder|explos|bomb/, ['hazards/explosive-fuse', 'explosions/barrel-explosion']],
  [/flood|water|wave/, ['water/tidal-wave', 'water/water-geyser']],
];
export const HAZARD_DEFAULT = ['impacts/shockwave-ring'];

/** H. What a delayed hazard shows before it lands, by the shape of its squares, and when it does. */
export const WARN = {
  circle: 'telegraphs/aoe-circle-warn', line: 'telegraphs/aoe-line-warn', cross: 'telegraphs/aoe-cross-warn',
  cone: 'telegraphs/aoe-cone-warn', ring: 'telegraphs/aoe-ring-donut', patch: 'telegraphs/ground-crack-warn',
};
export const WARN_TINT = {fire: 'amber', acid: 'acid', poison: 'acid', cold: 'cyan', lightning: 'cyan', necrotic: 'violet', psychic: 'violet', force: 'violet'};
export const LANDING = {
  fire: ['fire/lava-burst', 'fire/fire-pillar', 'fire/ground-flames'], cold: ['ice/frost-nova'], poison: ['nature/spore-burst', 'explosions/toxic-explosion'],
  bludgeoning: ['hazards/crumbling-tile-dust', 'nature/rockfall'], lightning: ['lightning/lightning-strike'], necrotic: ['shadow/shadow-spikes'],
  radiant: ['holy/divine-beam'], acid: ['nature/acid-splash'], thunder: ['impacts/shockwave-ring'], force: ['explosions/arcane-burst'],
  piercing: ['shadow/bone-spike-erupt'], psychic: ['shadow/void-implosion'], slashing: ['melee/spin-slash'],
};

// ---------- J. loot, progress and interface ----------
export const UI = {
  chestOpen: 'ui/chest-open', unlock: 'ui/lock-unlock', glint: 'ui/treasure-glint', beam: 'ui/loot-beam', drop: 'ui/star-burst-pickup',
  coin: 'ui/coin-pickup', gem: 'ui/gem-pickup', key: 'ui/key-pickup', item: 'ui/star-burst-pickup@spirit',
  potion: 'ui/potion-drink', heal: 'ui/heal-plus', hpFull: 'ui/hp-restore-flash', mp: 'ui/mp-restore-flash', mana: 'ui/mana-pickup',
  heart: 'ui/heart-pickup', shield: 'ui/shield-gain', shieldGone: 'ui/guard-break', cleanse: 'ui/debuff-cleanse',
  revive: 'ui/revive-heart', respawn: 'ui/respawn-shimmer', levelUp: 'ui/level-up', xp: 'ui/xp-orb-absorb', quest: 'ui/quest-complete',
  rest: 'ui/checkpoint-lit', click: 'ui/click-ripple', prompt: 'ui/interact-prompt-pulse', card: 'ui/card-reveal-flash',
  buff: 'ui/buff-arrow', debuff: 'ui/debuff-arrow', waypoint: 'ui/waypoint-beacon', fireworks: 'explosions/firework-burst', crit: 'ui/combo-flash',
};
/** Coloured by rarity: the loot beam and the card flash come in these. */
export const RARITY = {common: '@common', uncommon: '@uncommon', rare: '', 'very rare': '@epic', legendary: '@legendary', artifact: '@mythic'};
export const CARD_FLASH = {win: 'ui/card-reveal-flash@emerald', blackjack: 'ui/card-reveal-flash@mythic', lose: 'ui/card-reveal-flash@epic', draw: 'ui/card-reveal-flash@rare', plain: 'ui/card-reveal-flash'};

// ---------- M. broken things ----------
export const MATERIAL_FX = {
  wood: {hit: 'impacts/wood-splinter', broke: ['impacts/wood-splinter', 'crafting/tree-chop-chips']},
  roots: {hit: 'crafting/sickle-grass-cut', broke: ['nature/leaf-storm', 'crafting/sickle-grass-cut']},
  iron: {hit: 'impacts/metal-clang', broke: ['impacts/armor-break-shards', 'impacts/metal-clang']},
  stone: {hit: 'crafting/mining-chip', broke: ['impacts/rock-shatter', 'hazards/crumbling-tile-dust']},
  glass: {hit: 'arcane/shield-shatter', broke: ['ice/ice-shatter', 'arcane/shield-shatter']},
};
/** Delve scenery, by its kind. */
export const PROP_FX = [
  [/keg|powder/, ['explosions/barrel-explosion', 'smoke/gunpowder-smoke', 'explosions/shrapnel-blast']],
  [/barrel|crate|table|bench|chair|rack|cart/, ['impacts/wood-splinter', 'smoke/dust-puff']],
  [/pot|urn|vase|jar/, ['impacts/rock-shatter', 'smoke/dust-puff']],
  [/egg|sac|cocoon|web/, ['impacts/slime-splat', 'nature/mud-splash']],
  [/coffin|bone|skull/, ['shadow/bone-shatter', 'smoke/dust-puff']],
  [/book|shelf|desk/, ['impacts/wood-splinter', 'smoke/ash-drift']],
  [/crystal|glass|mirror/, ['crafting/mining-chip', 'arcane/shield-shatter']],
  [/mushroom|gas|spore/, ['nature/spore-burst']],
  [/column|pillar|stalag|statue|anvil|ingot|brazier/, ['impacts/rock-shatter', 'nature/rockfall']],
];
export const PROP_DEFAULT = ['impacts/wood-splinter', 'smoke/dust-puff'];
export const TOPPLE = ['smoke/dust-puff', 'impacts/ground-slam', 'hazards/boulder-roll-dust'];

// ---------- K. movement ----------
export const MOVES = {
  step: 'movement/footstep-puff', run: 'smoke/dash-dust', speed: 'movement/speed-lines', launch: 'movement/super-jump-launch',
  hop: 'movement/double-jump-ring', land: 'smoke/landing-dust', knock: 'movement/knockback-trail', skid: 'movement/skid-dust',
  slide: 'movement/ground-slide-trail', ledge: 'movement/ledge-grab-puff', kick: 'movement/wall-jump-kick', scrape: 'movement/wall-slide-sparks',
  swim: 'movement/swim-kick-bubbles', dive: 'movement/water-dive-splash', ripple: 'movement/water-surface-ripples', drip: 'water/drip-splash',
  fireDash: 'fire/fire-dash', stormDash: 'lightning/volt-step-trail', fall: 'impacts/ground-slam', crater: 'impacts/crater-impact',
};

// ---------- L. emotes and speech ----------
/** What a player can pick from the emote wheel. */
export const EMOTES = [
  ['wave', 'Cheer', 'emotes/happy-sparkles'], ['alert', 'Look out!', 'emotes/alert-exclaim'], ['ask', 'What?', 'emotes/question-mark'],
  ['think', 'Thinking', 'emotes/thinking-dots'], ['idea', 'Idea!', 'emotes/lightbulb-idea'], ['angry', 'Angry', 'emotes/anger-vein'],
  ['sweat', 'Uh oh', 'emotes/sweat-drop'], ['love', 'Love it', 'emotes/heart-pop'], ['sad', 'Oh no', 'emotes/heart-break'],
  ['gloom', 'Gloom', 'emotes/gloom-cloud'], ['music', 'La la', 'emotes/music-notes'], ['shock', 'Shocked', 'emotes/shock-lines'],
];
export const MOOD = {
  plead: ['emotes/sweat-drop', 'emotes/heart-break'], gibber: ['emotes/question-mark', 'emotes/anger-vein'], screech: ['emotes/alert-exclaim', 'emotes/shock-lines'],
  talkWon: 'emotes/happy-sparkles', talkLost: 'emotes/anger-vein', notice: 'emotes/alert-exclaim', wait: 'emotes/thinking-dots', idea: 'emotes/lightbulb-idea',
  alarm: ['hazards/alarm-beacon', 'telegraphs/danger-exclamation'], enrage: 'telegraphs/enrage-flare', ready: 'telegraphs/attack-glint',
  summon: 'arcane/portal-summon', arrive: 'arcane/teleport-in', undeadRise: 'shadow/grave-rise', spiritArrive: 'shadow/ghost-wisp',
};

// ---------- I. atmosphere ----------
/** Scenery that gives something off. The board draws its own fires, lamps and water, so the list is short. */
export const PROP_AIR = [
  [/shrine|altar|idol/, {id: 'ambient/magic-motes'}],
  [/brazier/, {id: 'ambient/rising-embers'}],
  [/vent/, {id: 'smoke/steam-vent'}],
];
/** What a restless floor breathes while it waits. */
/** Weather for painted maps (a Map Studio and table option). */
export const WEATHER = {
  rain: ['Rain', 'ambient/rain'], snow: ['Snow', 'ambient/snowfall'], leaves: ['Falling leaves', 'ambient/falling-leaves'],
  petals: ['Cherry petals', 'ambient/cherry-petals'], sand: ['Sandstorm', 'ambient/sandstorm'], clouds: ['Drifting cloud', 'ambient/cloud-drift'],
  night: ['Starry night', 'ambient/starfield-twinkle'], fireflies: ['Fireflies', 'ambient/fireflies'], fog: ['Fog', 'ambient/fog-bank'],
  falls: ['Waterfall spray', 'ambient/waterfall'], sun: ['Sunbeams', 'ambient/sunbeams'],
};

// ---------- P. held back ----------
export const HELD_BACK = {
  'scifi/bullet-impact': 'firearm', 'scifi/bullet-tracer': 'firearm', 'scifi/drone-thruster': 'sci-fi machine', 'scifi/laser-beam': 'sci-fi weapon',
  'scifi/laser-impact': 'sci-fi weapon', 'scifi/laser-sword-slash': 'sci-fi weapon', 'scifi/mech-explosion': 'sci-fi machine', 'scifi/muzzle-flash': 'firearm',
  'scifi/plasma-bolt-flight': 'sci-fi weapon', 'scifi/plasma-impact': 'sci-fi weapon', 'scifi/railgun-shot': 'sci-fi weapon',
  'scifi/rocket-exhaust': 'sci-fi machine', 'scifi/shotgun-blast': 'firearm',
  'crafting/fishing-bobber-splash': 'there is no fishing in the game',
};
