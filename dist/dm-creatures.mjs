// The DM's own creatures, written the way the books are so they are read by the same rules. They are offered
// by name in the DM's creature box; their sprites come from the name (pixel/beast-art.mjs).

// Kaira is Fizban's Young Amethyst Dragon (FTD p. 161), under her own name.
const kaira={
  name:'Kaira',source:'HB',size:['L'],type:{type:'dragon',tags:['gem']},ac:[{ac:18,from:['natural armor']}],
  hp:{average:168,formula:'16d10 + 80'},speed:{walk:40,fly:{number:80,condition:'(hover)'},swim:40,canHover:true},
  str:21,dex:12,con:21,int:18,wis:15,cha:19,save:{dex:'+5',con:'+9',wis:'+6',cha:'+8'},
  skill:{arcana:'+12',perception:'+10',persuasion:'+8',stealth:'+5'},senses:['blindsight 30 ft.','darkvision 120 ft.'],passive:20,
  resist:['force','psychic'],conditionImmune:['frightened','prone'],languages:['Common','Draconic','telepathy 120 ft.'],cr:'9',
  spellcasting:[{name:'Spellcasting (Psionics)',type:'spellcasting',ability:'int',displayAs:'action',
    headerEntries:['The dragon casts one of the following spells, requiring no spell components and using Intelligence as the spellcasting ability (spell save {@dc 16}):'],
    daily:{'1e':['{@spell blink}','{@spell dispel magic}','{@spell protection from evil and good}','{@spell sending}']}}],
  trait:[{name:'Amphibious',entries:['The dragon can breathe both air and water.']}],
  action:[
    {name:'Multiattack',entries:['The dragon makes one Bite attack and two Claw attacks.']},
    {name:'Bite',entries:['{@atk mw} {@hit 9} to hit, reach 10 ft., one target. {@h}16 ({@damage 2d10 + 5}) piercing damage plus 4 ({@damage 1d8}) force damage.']},
    {name:'Claw',entries:['{@atk mw} {@hit 9} to hit, reach 5 ft., one target. {@h}9 ({@damage 1d8 + 5}) slashing damage.']},
    {name:'Singularity Breath {@recharge 5}',entries:['The dragon creates a shining bead of gravitational force in its mouth, then releases the energy in a 30-foot cone. Each creature in that area must make a {@dc 17} Strength saving throw. On a failed save, the creature takes 36 ({@damage 8d8}) force damage, and its speed becomes 0 until the start of the dragon\'s next turn. On a successful save, the creature takes half as much damage, and its speed isn\'t reduced.']},
  ],
};

// Holifer is homebrew: a CR 11 frost phoenix.
const holifer={
  name:'Holifer',source:'HB',size:['L'],type:'elemental',ac:[{ac:17,from:['natural armor']}],
  hp:{average:189,formula:'18d10 + 90'},speed:{walk:20,fly:{number:90,condition:'(hover)'},canHover:true},
  str:18,dex:20,con:20,int:12,wis:18,cha:18,save:{dex:'+9',con:'+9',wis:'+8'},skill:{perception:'+8'},
  senses:['darkvision 120 ft.'],passive:18,resist:[{resist:['bludgeoning','piercing','slashing'],note:'from nonmagical attacks',cond:true}],immune:['cold'],vulnerable:['fire'],
  conditionImmune:['exhaustion','frightened','prone'],languages:['Common','Primordial'],cr:'11',
  trait:[
    {name:'Flyby',entries:['Holifer doesn\'t provoke opportunity attacks when she flies out of an enemy\'s reach.']},
    {name:'Legendary Resistance (2/Day)',entries:['If Holifer fails a saving throw, she can choose to succeed instead.']},
    {name:'Freezing Aura',entries:['A creature that starts its turn within 5 feet of Holifer, or hits her with a melee attack from within 5 feet, takes 5 ({@damage 1d10}) cold damage.']},
    {name:'Rebirth in Ice (1/Day)',entries:['When Holifer drops to 0 hit points without having taken fire damage that turn, she freezes into an egg of ice. At the start of her next turn she bursts out with 60 hit points.']},
  ],
  action:[
    {name:'Multiattack',entries:['Holifer makes one Beak attack and two Talons attacks.']},
    {name:'Beak',entries:['{@atk mw} {@hit 9} to hit, reach 10 ft., one target. {@h}14 ({@damage 2d8 + 5}) piercing damage plus 9 ({@damage 2d8}) cold damage.']},
    {name:'Talons',entries:['{@atk mw} {@hit 9} to hit, reach 5 ft., one target. {@h}12 ({@damage 2d6 + 5}) slashing damage plus 4 ({@damage 1d8}) cold damage.']},
    {name:'Glacial Wingstorm {@recharge 5}',entries:['Holifer beats her wings and a gale of ice fills a 30-foot cone. Each creature in that area must make a {@dc 17} Constitution saving throw, taking 54 ({@damage 12d8}) cold damage on a failed save, or half as much damage on a successful one.']},
  ],
};

// Akoya is Fizban's Amethyst Dragon Wyrmling (CR 4) with her phoenix parent's cold in her.
const akoya={
  name:'Akoya',source:'HB',size:['M'],type:{type:'dragon',tags:['gem']},ac:[{ac:17,from:['natural armor']}],
  hp:{average:75,formula:'10d8 + 30'},speed:{walk:30,fly:{number:60,condition:'(hover)'},swim:30,canHover:true},
  str:19,dex:10,con:17,int:16,wis:13,cha:17,save:{dex:'+2',con:'+5',wis:'+3',cha:'+5'},
  skill:{arcana:'+5',perception:'+5',persuasion:'+5',stealth:'+2'},senses:['blindsight 10 ft.','darkvision 120 ft.'],passive:15,
  resist:['cold','force','psychic'],conditionImmune:['frightened','prone'],languages:['Common','Draconic','telepathy 120 ft.'],cr:'4',
  trait:[{name:'Amphibious',entries:['Akoya can breathe both air and water.']}],
  action:[
    {name:'Bite',entries:['{@atk mw} {@hit 6} to hit, reach 5 ft., one target. {@h}9 ({@damage 1d10 + 4}) piercing damage plus 4 ({@damage 1d8}) cold damage.']},
    {name:'Prism Frost Breath {@recharge 5}',entries:['Akoya breathes a glittering frost in a 15-foot cone. Each creature in that area must make a {@dc 13} Constitution saving throw, taking 22 ({@damage 5d8}) cold damage on a failed save, or half as much damage on a successful one.']},
  ],
};

export const DM_CREATURES=Object.freeze([kaira,holifer,akoya]);
