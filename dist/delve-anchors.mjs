// The things a final boss leans on: coffins, thrall stones, egg sacs, warding anvils. Each is a target the party
// can break. Original drawings, made here from simple shapes in the same form as a player's drawn token.

const SIZE=32;

/** A drawing from a list of shapes, painted in order, with a dark outline round the whole of it. */
export function draw(shapes){
  const palette=['#171320'],dots=Array(SIZE*SIZE).fill(null);
  const ink=hex=>{const at=palette.indexOf(hex);return at<0?palette.push(hex)-1:at;};
  const put=(x,y,color)=>{if(x>=0&&y>=0&&x<SIZE&&y<SIZE)dots[y*SIZE+x]=color;};
  for(const [kind,color,a,b,c,d] of shapes){
    const at=ink(color);
    for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
      // box: left, top, width, height. oval: centre x, centre y, radius x, radius y.
      const inside=kind==='box'?x>=a&&x<a+c&&y>=b&&y<b+d:((x-a)/c)**2+((y-b)/d)**2<=1;
      if(inside)put(x,y,at);
    }
  }
  const edge=[];
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
    if(dots[y*SIZE+x]!==null)continue;
    if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>x+dx>=0&&x+dx<SIZE&&y+dy>=0&&y+dy<SIZE&&dots[(y+dy)*SIZE+x+dx]>0))edge.push(y*SIZE+x);
  }
  for(const i of edge)dots[i]=0;
  const chars='0123456789abcdefghijklmnopqrstuv';
  return {v:1,palette,pixels:dots.map(at=>at===null?'.':chars[at]).join(''),
    // All one still part, so nothing about it breathes or bobs.
    parts:dots.map(at=>at===null?'.':'f').join(''),hand:[16,20],belt:[16,24]};
}

export const ANCHORS={
  coffin:{name:'Grave Coffin',art:draw([
    ['box','#4a2a1c',11,6,10,4],['box','#4a2a1c',9,10,14,6],['box','#4a2a1c',10,16,12,7],['box','#4a2a1c',11,23,10,7],
    ['box','#6e3f28',12,8,8,2],['box','#6e3f28',11,10,10,6],['box','#6e3f28',12,16,8,12],
    ['box','#c9a24a',15,11,2,13],['box','#c9a24a',12,14,8,2],['box','#c2382c',15,14,2,2],
  ])},
  thrallstone:{name:'Thrall Stone',art:draw([
    ['oval','#2e2438',16,28,11,3],
    ['box','#57397d',13,8,7,20],['box','#57397d',14,5,5,3],['box','#57397d',15,3,3,2],
    ['box','#8d63b8',13,8,3,19],['box','#c3a0e0',14,10,1,12],
    ['box','#57397d',6,17,5,11],['box','#8d63b8',6,17,2,11],['box','#57397d',7,15,3,2],
    ['box','#57397d',22,20,4,8],['box','#8d63b8',22,20,2,8],['box','#57397d',23,18,2,2],
    ['box','#f0d8ff',17,13,2,3],
  ])},
  eggsac:{name:'Egg Sac',art:draw([
    ['oval','#8f8a7c',16,29,12,2.5],
    ['oval','#d9d3bf',16,18,9,11],['oval','#efeada',13,14,4,5],
    ['oval','#8fae5a',19,20,3,4],['oval','#b9d477',18,19,1.5,2],['oval','#8fae5a',12,23,2.5,2.5],
    ['box','#8f8a7c',6,8,2,2],['box','#8f8a7c',8,10,2,2],['box','#8f8a7c',24,6,2,2],['box','#8f8a7c',22,8,2,2],['box','#8f8a7c',15,2,2,6],
  ])},
  anvil:{name:'Warding Anvil',art:draw([
    ['box','#4a3a32',9,27,14,4],['box','#3b3f4a',12,19,8,8],['box','#3b3f4a',9,25,14,3],
    ['box','#5a606e',7,12,18,7],['box','#5a606e',3,13,4,4],['box','#8a93a6',7,12,18,2],['box','#8a93a6',3,13,4,1],
    ['box','#ff9a3a',11,15,2,3],['box','#ffd27a',15,15,2,3],['box','#ff9a3a',19,15,2,3],['box','#ff9a3a',15,21,2,4],
  ])},
};
