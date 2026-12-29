// Making a fuss of the animals. How near each will let a body come, and what happens when it is petted.

/** Tame ones stay put, timid ones hop off when crowded, wary ones only come to somebody carrying food. */
const TEMPER={cat:'tame',dog:'tame',chicken:'tame',duck:'tame',cub:'tame',rabbit:'timid',frog:'timid',raccoon:'timid',deer:'wary',fox:'wary',heron:'wary'};
/** How near somebody may come before it makes off, in squares. */
export const shyness=(kind,fed)=>({tame:0,timid:1.1,wary:fed?1.1:4}[TEMPER[kindOf(kind)]]??0);
/** How near, in squares, a hero has to stand to pet something. */
export const PET_REACH=2.3;
export const kindOf=kind=>String(kind).startsWith('chicken')?'chicken':kind;

const LINES={
  cat:['The cat allows it, for now.','It purrs like a small saw.','The cat headbutts your hand, then pretends it did not.'],
  dog:['The dog’s whole back end wags.','It flops over to have its belly done.','You have a friend. It is coming with you a while.'],
  chicken:['The chicken is surprised, then not displeased.','“Bwok,” she says, and settles.'],
  duck:['The duck inspects your fingers for bread.','It quacks once, with feeling.'],
  cub:['The cub chews your sleeve. Its mother is not about. Probably.'],
  rabbit:['Softer than anything has a right to be.','Its nose goes nineteen to the dozen.','The rabbit leans into your hand.'],
  frog:['Cool, damp, and unimpressed.','It blinks one eye, then the other.'],
  raccoon:['It takes your hand in both of its own and checks it for food.'],
  deer:['The deer breathes warm into your palm.'],
  fox:['The fox permits one scratch behind the ear.'],
  heron:['The heron bows its long neck, very formally.'],
};
export const petLine=(kind,random=Math.random)=>{
  const lines=LINES[kindOf(kind)]??['It seems to like that.'];
  return lines[Math.floor(random()*lines.length)];
};
export const animalName=kind=>({cat:'cat',dog:'dog',chicken:'chicken',duck:'duck',cub:'cub',rabbit:'rabbit',frog:'frog',raccoon:'raccoon',deer:'deer',fox:'fox',heron:'heron'}[kindOf(kind)]??'animal');
