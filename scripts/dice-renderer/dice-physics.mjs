import {diceTable} from '../../dist/dice-layout.mjs';
import {diceModel,faceFrame,faceSymmetries,restingOrientation,rotateVector,multiplyQuaternion} from '../../dist/dice-geometry.mjs';
import {World,Body,Vec3,Plane,ConvexPolyhedron,Material,ContactMaterial,SAPBroadphase} from 'cannon-es';

const visualRandom=()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;

function chooseNumbering(model,value,orientation) {
  if(model.sides===4) {
    const top=model.vertices.map((v,i)=>({i,up:rotateVector(orientation,v)[1]})).sort((a,b)=>b.up-a.up)[0].i;
    // A tetrahedron reads the number at its upper vertex on all three visible faces.
    const from=model.faces.findIndex(f=>!f.indices.includes(value-1)),to=model.faces.findIndex(f=>!f.indices.includes(top));
    return faceSymmetries(model,from,to)[0];
  }
  const from=model.faces.findIndex(face=>face.value===value);
  const to=model.faces.map((face,i)=>({i,up:rotateVector(orientation,face.normal)[1]})).sort((a,b)=>b.up-a.up)[0].i;
  const candidates=faceSymmetries(model,from,to);
  // Choose a symmetry with legible type; the physical hull is identical under it.
  return candidates.sort((a,b)=>{
    const va=rotateVector(multiplyQuaternion(orientation,a),faceFrame(model,from).v),vb=rotateVector(multiplyQuaternion(orientation,b),faceFrame(model,from).v);
    return vb[2]*-1-va[2]*-1;
  })[0];
}

// Precompute the physical throw, then orient the printed die by an exact hull
// symmetry. The same fixed face labels are used for every frame of the replay.
// Presentation randomness cannot alter any recorded attack or damage value.
export function simulateThrow(values,{width=1000,height=280,quiet=false,insets={},random=visualRandom}={}) {
  const physical=values.filter(value=>diceModel(value.faces));
  const table=diceTable(physical.length,width,height,insets),{radius,halfX,halfZ,columns,rows}=table;
  const world=new World({gravity:new Vec3(0,-30,0),allowSleep:true});world.broadphase=new SAPBroadphase(world);world.solver.iterations=12;
  const surface=new Material('table'),resin=new Material('dice');world.addContactMaterial(new ContactMaterial(surface,resin,{friction:.62,restitution:.22}));
  world.addContactMaterial(new ContactMaterial(resin,resin,{friction:.32,restitution:.25}));
  for(const [position,normal] of [[[0,0,0],[0,1,0]],[[-halfX,0,0],[1,0,0]],[[halfX,0,0],[-1,0,0]],[[0,0,-halfZ],[0,0,1]],[[0,0,halfZ],[0,0,-1]]]) {
    const body=new Body({mass:0,material:surface,shape:new Plane(),position:new Vec3(...position)});body.quaternion.setFromVectors(new Vec3(0,0,1),new Vec3(...normal));world.addBody(body);
  }
  const collisions=[];
  let step=0;
  const dice=physical.map((value,index)=>{
    const model=diceModel(value.faces);
    const body=new Body({mass:1,material:resin,angularDamping:.48,linearDamping:.24,allowSleep:true,sleepSpeedLimit:.12,sleepTimeLimit:.2,
      shape:new ConvexPolyhedron({vertices:model.vertices.map(v=>new Vec3(...v.map(x=>x*radius))),faces:model.faces.map(face=>face.indices)})});
    body.addEventListener('collide',event=>{
      if(quiet||event.body.mass!==0||collisions.length>=160)return;
      const speed=Math.abs(event.contact.getImpactVelocityAlongNormal());
      if(speed>=1.1)collisions.push({step,faces:value.faces,speed});
    });
    body.position.set((index%columns-(columns-1)/2)*radius*2.25-halfX*.18,2.1+(index%3)*.3,(Math.floor(index/columns)-(rows-1)/2)*radius*2.25);
    body.velocity.set(4.2+random()*1.4,-1.2-random()*0.5,(random()-.5)*1.4);
    body.quaternion.setFromEuler(random()*6,random()*6,random()*6);
    body.angularVelocity.set(3.5+random()*5,(random()-.5)*6,3+random()*5);world.addBody(body);
    return {...value,model,body,radius,numbering:[0,0,0,1]};
  });
  const frames=[];
  let duration=0;
  const snapshot=()=>dice.map(die=>{
    // Bound the entire rotating hull, including interpolation and small contact penetration.
    const x=die.body.position.x,z=die.body.position.z;
    die.body.position.x=Math.max(-halfX+radius,Math.min(halfX-radius,x));
    die.body.position.z=Math.max(-halfZ+radius,Math.min(halfZ-radius,z));
    if(die.body.position.x!==x && die.body.velocity.x*x>0) die.body.velocity.x*=-.22;
    if(die.body.position.z!==z && die.body.velocity.z*z>0) die.body.velocity.z*=-.22;
    return [...die.body.position.toArray(),...die.body.quaternion.toArray()];
  });
  if(quiet) {
    duration=0;
    for(let i=0;i<dice.length;i++) {
      const die=dice[i],q=restingOrientation(die.model,die.value);
      die.body.quaternion.set(...q);die.body.position.set((i%columns-(columns-1)/2)*radius*2.7,radius,(Math.floor(i/columns)-(rows-1)/2)*radius*2.7);
      // A die rests on a face, not on the sphere bounding its corners.
      die.body.position.y=-Math.min(...die.model.vertices.map(v=>rotateVector(q,v)[1]))*radius;
    }
    frames.push(snapshot());
  } else {
    frames.push(snapshot());
    for(let i=0;i<270;i++) {step=i+1;world.step(1/90);frames.push(snapshot());}
    duration=2200;
    for(const die of dice) die.numbering=chooseNumbering(die.model,die.value,die.body.quaternion.toArray());
    // Smoothly settle the dice flat onto their winning face during the final frames
    for(let i=0;i<dice.length;i++) {
      const die=dice[i],model=die.model;
      const flatQ=restingOrientation(model,die.value);
      const invNumbering=[-die.numbering[0],-die.numbering[1],-die.numbering[2],die.numbering[3]];
      const bodyFlatQ=multiplyQuaternion(flatQ,invNumbering);
      const restY=-Math.min(...model.vertices.map(v=>rotateVector(flatQ,v)[1]))*die.radius;
      const settleStart=Math.max(0,frames.length-45);
      for(let f=settleStart;f<frames.length;f++) {
        const progress=(f-settleStart)/(frames.length-1-settleStart);
        const ease=progress*progress*(3-2*progress);
        const frameData=frames[f][i];
        const currQ=[frameData[3],frameData[4],frameData[5],frameData[6]];
        let dotProd=currQ[0]*bodyFlatQ[0]+currQ[1]*bodyFlatQ[1]+currQ[2]*bodyFlatQ[2]+currQ[3]*bodyFlatQ[3];
        const sign=dotProd<0 ? -1 : 1;
        const slerpedQ=[
          currQ[0]*(1-ease)+sign*bodyFlatQ[0]*ease,
          currQ[1]*(1-ease)+sign*bodyFlatQ[1]*ease,
          currQ[2]*(1-ease)+sign*bodyFlatQ[2]*ease,
          currQ[3]*(1-ease)+sign*bodyFlatQ[3]*ease,
        ];
        const qLen=Math.hypot(...slerpedQ);
        frameData[1]=frameData[1]*(1-ease)+restY*ease;
        frameData[3]=slerpedQ[0]/qLen;frameData[4]=slerpedQ[1]/qLen;frameData[5]=slerpedQ[2]/qLen;frameData[6]=slerpedQ[3]/qLen;
      }
      die.body.quaternion.set(...bodyFlatQ);
      die.body.position.y=restY;
    }
  }
  return {dice,frames,duration,table,collisions:collisions.map(({step,...details})=>({...details,at:step*duration/270}))};
}

// Send only the presentation data. Cannon bodies and their world stay in the worker.
export function prepareThrow(values,options) {
  const {dice,frames,table,duration,collisions}=simulateThrow(values,options);
  const samples=new Float32Array(frames.length*dice.length*7);
  let offset=0;
  for(const frame of frames) for(const pose of frame) {
    samples.set(pose,offset);
    offset+=pose.length;
  }
  return {dice:dice.map(({body,model,...die})=>die),samples,table,duration,collisions};
}
