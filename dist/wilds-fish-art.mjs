// What comes out of Glasswater, drawn a dot at a time: each kind has its own shape and colours, so a
// catch can be told apart at a glance.

export const ART_W=48,ART_H=24;

/** Length and depth in dots, and what marks the kind. */
const SHAPES={
  minnow:{long:22,deep:6},
  perch:{long:34,deep:14,stripes:'#3f5222'},
  roach:{long:30,deep:13},
  trout:{long:38,deep:12,spots:'#7a3b2a'},
  char:{long:34,deep:12,spots:'#ffe3c2',belly:'#ffb199'},
  carp:{long:38,deep:18,spots:'#7a5320'},
  eel:{long:44,deep:5,wave:3},
  pike:{long:44,deep:11,stripes:'#d8e59a'},
  moonfish:{long:22,deep:20},
};

export function drawCatch(ink,id,colour='#c9d4e0'){
  ink.clearRect(0,0,ART_W,ART_H);
  const dot=(x,y,fill,w=1,h=1)=>{ink.fillStyle=fill;ink.fillRect(Math.round(x),Math.round(y),w,h);};
  const line='#10141f';
  if(id==='boot'){
    dot(16,3,line,11,15);dot(17,4,'#8a5a34',9,13);dot(16,13,line,20,8);dot(17,14,'#8a5a34',18,5);dot(17,19,'#4a2f1c',18,1);
    dot(17,5,'#5f3d24',9,2);for(const y of [8,11])dot(22,y,'#d9c39a',4,1);
    return;
  }
  if(id==='bottle'){
    dot(10,7,line,22,11);dot(11,8,'#5fae8a',20,9);dot(31,9,line,9,7);dot(31,10,'#5fae8a',8,5);dot(39,10,line,4,5);dot(39,11,'#b98a3a',3,3);
    dot(13,9,'#c9f0de',12,2);
    return;
  }
  if(id==='weed'){
    for(let strand=0;strand<5;strand++)for(let y=0;y<18;y++){
      const x=14+strand*5+Math.sin(y*.6+strand*2)*2.4;
      dot(x,4+y,strand%2?'#4f7a3a':'#6f9a48',3,1);
    }
    return;
  }
  if(id==='crayfish'){
    for(let y=0;y<9;y++)dot(16,8+y,y===0||y===8?line:colour,16,1);
    for(const x of [19,23,27])dot(x,9,'#8a2f22',1,7);
    for(const up of [-1,1]){
      const y=12+up*7;
      dot(31,12+up*3,colour,4,2);dot(33,12+up*5,colour,4,2);dot(35,y-2,line,9,6);dot(36,y-1,colour,7,4);dot(40,y,line,4,1);
      for(const x of [19,24,29])dot(x,12+up*6,'#8a2f22',2,2);
    }
    dot(11,9,colour,5,7);dot(8,8,line,3,2);dot(8,15,line,3,2);dot(29,9,line,2,2);dot(29,14,line,2,2);
    return;
  }
  const {long,deep,stripes,spots,belly='#eef2e6',wave=0}=SHAPES[id]??SHAPES.roach;
  const tail=Math.max(4,Math.round(long*.2)),body=long-tail,left=(ART_W-long)/2,mid=ART_H/2;
  // Fins first, so the body lies over them.
  if(!wave){
    for(let i=0;i<7;i++){dot(left+tail+body*.35+i,mid-deep/2-3+Math.abs(i-2)*.5,line,1,4);dot(left+tail+body*.4+i*.6,mid+deep/2-2,line,1,3);}
  }
  const rows=[];
  for(let x=0;x<long;x++){
    let half;
    if(x<tail){
      // The tail flares out behind the narrowest part.
      half=wave?deep*.3:1.5+(1-x/tail)*deep*.45;
    }else{
      const u=(x-tail)/body;
      half=wave?deep/2*(u>.9?.7:1):Math.max(1.5,Math.sin(Math.min(.96,.12+u*.84)*Math.PI)*deep/2);
    }
    rows.push({x:left+x,half,y:mid+(wave?Math.sin(x*.22)*wave*(1-x/long):0)});
  }
  for(const {x,half,y} of rows)dot(x-1,y-half-1,line,3,Math.round(half*2)+2);
  for(const [i,{x,half,y}] of rows.entries()){
    dot(x,y-half,colour,1,Math.round(half*2));
    if(i>=tail){
      dot(x,y+half*.35,belly,1,Math.max(1,Math.round(half*.6)));
      if(stripes&&(i-tail)%6<2&&i<long-9)dot(x,y-half,stripes,1,Math.round(half*1.2));
      if(spots&&(i*7)%11<2&&i<long-7)dot(x,y-half*.5+(i*5)%Math.max(2,Math.round(half)),spots);
    }else if(!wave&&i<tail-1&&Math.abs(half)>2)dot(x,y,line,1,1);
  }
  const eye=rows[long-6]??rows[rows.length-1];
  dot(eye.x,eye.y-eye.half*.45,'#fff',2,2);dot(eye.x+1,eye.y-eye.half*.45+1,line);
  // Gill and mouth.
  const gill=rows[long-10];
  if(gill&&!wave)dot(gill.x,gill.y-gill.half*.6,line,1,Math.round(gill.half*1.1));
  const nose=rows[long-1];
  dot(nose.x-2,nose.y+1,line,3,1);
  if(id==='moonfish')for(const [x,y] of [[-6,-9],[9,-7],[13,4],[-12,6]])dot(ART_W/2+x,mid+y,'#fff');
}
