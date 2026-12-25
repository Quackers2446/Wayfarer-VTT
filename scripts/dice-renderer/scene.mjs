import {diceTable,diceCamera} from '../../dist/dice-layout.mjs';
import {diceFinish,diceMaterial} from '../../dist/dice-styles.mjs';
import {
  WebGLRenderer,Scene,OrthographicCamera,Vector3,Group,Mesh,BufferGeometry,Float32BufferAttribute,CanvasTexture,
  MeshStandardMaterial,MeshPhysicalMaterial,PlaneGeometry,ShadowMaterial,HemisphereLight,DirectionalLight,
  Quaternion,PCFShadowMap,SRGBColorSpace,ACESFilmicToneMapping,PerspectiveCamera,BoxGeometry,MeshBasicMaterial,
} from 'three';
import {stoneFor,stoneMaterial,studioEnvironment,glowUnder} from './gem.mjs';
import {diceModel,faceFrame,restingFrame,rotateVector,multiplyQuaternion,dot,sub,cross,unit,mean} from '../../dist/dice-geometry.mjs';

import {prepareThrow} from './dice-physics.mjs';
export {simulateThrow} from './dice-physics.mjs';
const tileSize=192;
const cacheFaceBudget=128;

function atlasLayout(model) {
  const columns=Math.ceil(Math.sqrt(model.faces.length));
  return {columns,rows:Math.ceil(model.faces.length/columns)};
}

function facePoint(face,frame,span,p) {
  const delta=sub(p,face.center);
  return [.5+dot(delta,frame.u)/span,.5+dot(delta,frame.v)/span];
}

function paintSurface(ctx,pattern,colors,size) {
  const gradient=ctx.createLinearGradient(0,0,size,size);
  gradient.addColorStop(0,colors.highlight);
  gradient.addColorStop(1,colors.shade);
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,size,size);

  const gleam=colors.edge;
  ctx.strokeStyle=gleam+'50';
  ctx.fillStyle=gleam+'35';
  ctx.lineWidth=3;
  if (pattern==='crystal') {
    const sheen=ctx.createLinearGradient(size*.05,size*.15,size*.85,size*.85);
    for (const [stop,opacity] of [[0,'00'],[.32,'00'],[.34,'65'],[.51,'0c'],[.56,'28'],[.78,'00'],[1,'00']]) {
      sheen.addColorStop(stop,gleam+opacity);
    }
    ctx.fillStyle=sheen;
    ctx.fillRect(0,0,size,size);
  } else if (pattern==='gem') {
    for (const facet of [[[.08,.27],[.58,.04],[.32,.45]],[[.56,.89],[.9,.52],[.93,.79]],[[.15,.68],[.37,.89],[.10,.91]]]) {
      ctx.beginPath();
      facet.forEach(([x,y],i)=>i ? ctx.lineTo(x*size,y*size) : ctx.moveTo(x*size,y*size));
      ctx.closePath();ctx.fill();
    }
  } else if (pattern==='wood') {
    for(let offset=0;offset<9;offset++) {
      const y=offset*62;
      ctx.beginPath();ctx.moveTo(0,y);
      ctx.bezierCurveTo(145,y-98,255,y+48,512,y-58);
      ctx.stroke();
    }
  } else if (pattern==='rune' || pattern==='sun') {
    const middle=size/2,radius=size*.29;
    ctx.beginPath();ctx.arc(middle,middle,radius,0,2*Math.PI);ctx.stroke();
    const rays=pattern==='sun'?12:8;
    for(let i=0;i<rays;i++) {
      const angle=2*Math.PI*i/rays,x=Math.cos(angle),y=Math.sin(angle);
      ctx.beginPath();ctx.moveTo(middle+x*(radius+6),middle+y*(radius+6));
      ctx.lineTo(middle+x*(radius+18),middle+y*(radius+18));ctx.stroke();
    }
  } else if (pattern==='steel') {
    ctx.lineWidth=1;
    for(let offset=-size;offset<size;offset+=16) {
      ctx.beginPath();ctx.moveTo(offset,size);ctx.lineTo(offset+size,0);ctx.stroke();
    }
  }
}

function paintFace(ctx,model,index,finish,colors,cut) {
  const face=model.faces[index],frame=faceFrame(model,index),size=512,points=face.indices.map(i=>model.vertices[i]);
  const span=Math.max(...points.map(p=>Math.hypot(...sub(p,face.center))))*2.12;
  const uv=p=>facePoint(face,frame,span,p);
  if(!cut) {
    paintSurface(ctx,finish.pattern,colors,size);
    ctx.beginPath();points.forEach((p,i)=>{const [u,v]=uv(p.map((x,k)=>face.center[k]+(x-face.center[k])*.84));i ? ctx.lineTo(u*size,(1-v)*size) : ctx.moveTo(u*size,(1-v)*size);});ctx.closePath();
    ctx.strokeStyle=colors.edge+'70';ctx.lineWidth=3;ctx.stroke();
  }
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=cut?cut.ink:colors.ink;
  ctx.shadowColor='#170b14';ctx.shadowBlur=2;ctx.shadowOffsetY=3;
  // Over clear stone the numbers need their own dark edge: whatever shows through may be bright.
  const write=(text,x,y)=>{
    if(cut){ctx.strokeStyle=cut.outline;ctx.lineWidth=22;ctx.lineJoin='round';ctx.strokeText(text,x,y);}
    ctx.fillText(text,x,y);
  };
  if(model.sides===4) {
    for(const i of face.indices) {
      const p=model.vertices[i].map((x,k)=>face.center[k]+(x-face.center[k])*.56),[u,v]=uv(p);
      ctx.save();ctx.translate(u*size,(1-v)*size);ctx.rotate(Math.atan2(dot(sub(model.vertices[i],face.center),frame.u),dot(sub(model.vertices[i],face.center),frame.v)));
      ctx.font='700 114px Georgia,serif';write(String(i+1),0,0);ctx.restore();
    }
  } else {
    ctx.font=`600 ${face.indices.length===3 ? 166 : 190}px Georgia,serif`;
    write(String(face.value),size/2,size*.5);
    if(face.value===6 || face.value===9) {ctx.shadowBlur=0;if(cut){ctx.fillStyle=cut.outline;ctx.fillRect(size*.425,size*.675,size*.15,22);ctx.fillStyle=cut.ink;}ctx.fillRect(size*.44,size*.69,size*.12,cut?8:5);}
  }
}

// One static texture and one draw call cover the numbered faces of each die.
function faceAtlas(model,finish,colors,cut) {
  const {columns,rows}=atlasLayout(model);
  const canvas=document.createElement('canvas');
  canvas.width=columns*tileSize;canvas.height=rows*tileSize;
  const ctx=canvas.getContext('2d');
  for(let index=0;index<model.faces.length;index++) {
    ctx.save();
    ctx.translate(index%columns*tileSize,Math.floor(index/columns)*tileSize);
    ctx.scale(tileSize/512,tileSize/512);
    ctx.beginPath();ctx.rect(0,0,512,512);ctx.clip();
    paintFace(ctx,model,index,finish,colors,cut);
    ctx.restore();
  }
  const texture=new CanvasTexture(canvas);texture.colorSpace=SRGBColorSpace;
  return texture;
}

// Inset the real faces, join each edge with a bevel, and cap each vertex.
// The twenty large d20 faces remain equilateral triangles.
export function dieGeometry(model) {
  const main=new BufferGeometry(),trim=new BufferGeometry(),positions=[],uvs=[],bevel=[],edges=new Map(),corners=model.vertices.map(()=>[]);
  const {columns,rows}=atlasLayout(model);
  const triangle=(list,a,b,c)=>dot(cross(sub(b,a),sub(c,a)),mean([a,b,c]))>=0 ? list.push(...a,...b,...c) : list.push(...a,...c,...b);
  for(const [index,face] of model.faces.entries()) {
    const frame=faceFrame(model,index),span=Math.max(...face.indices.map(i=>Math.hypot(...sub(model.vertices[i],face.center))))*2.12;
    const points=face.indices.map(i=>model.vertices[i].map((x,k)=>face.center[k]+(x-face.center[k])*.94));
    for(let i=1;i<points.length-1;i++) for(const p of [points[0],points[i],points[i+1]]) {
      const [u,v]=facePoint(face,frame,span,p);
      positions.push(...p);
      uvs.push((index%columns+u)/columns,1-(Math.floor(index/columns)+1-v)/rows);
    }
    for(let i=0;i<points.length;i++) {
      const a=face.indices[i],b=face.indices[(i+1)%points.length],p=points[i],q=points[(i+1)%points.length],key=[a,b].sort((a,b)=>a-b).join(':');
      corners[a].push(p);
      const other=edges.get(key);
      if(other) {triangle(bevel,p,other.q,other.p);triangle(bevel,p,other.p,q);}
      else edges.set(key,{p,q});
    }
  }
  for(let i=0;i<corners.length;i++) {
    const points=corners[i],center=mean(points),n=unit(model.vertices[i]),u=unit(sub(points[0],center)),v=cross(n,u);
    points.sort((a,b)=>Math.atan2(dot(sub(a,center),v),dot(sub(a,center),u))-Math.atan2(dot(sub(b,center),v),dot(sub(b,center),u)));
    for(let j=1;j<points.length-1;j++) triangle(bevel,points[0],points[j],points[j+1]);
  }
  main.setAttribute('position',new Float32BufferAttribute(positions,3));main.setAttribute('uv',new Float32BufferAttribute(uvs,2));main.computeVertexNormals();
  trim.setAttribute('position',new Float32BufferAttribute(bevel,3));trim.computeVertexNormals();
  return {main,trim};
}

export function createDiceScene(canvas) {
  const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setClearColor(0,0);renderer.outputColorSpace=SRGBColorSpace;renderer.toneMapping=ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=PCFShadowMap;
  const scene=new Scene(),camera=new OrthographicCamera(-10,10,6,-6,.1,100);
  camera.up.set(0,0,-1);camera.position.set(0,20,0);camera.lookAt(0,0,0);
  scene.add(new HemisphereLight(0xffe8d1,0x1a303b,2.1));
  const key=new DirectionalLight(0xffecd1,3.4);key.position.set(-4,9,5);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-14;key.shadow.camera.right=14;key.shadow.camera.top=8;key.shadow.camera.bottom=-8;key.shadow.normalBias=.035;key.shadow.bias=-.0001;key.shadow.radius=3;scene.add(key);
  scene.add(key.target);
  const studio=studioEnvironment(renderer);scene.environment=studio.texture;scene.environmentIntensity=.55;
  const rim=new DirectionalLight(0xc3dfff,2.2);rim.position.set(5,5,-5);scene.add(rim);
  // Everything that lands somewhere: moved to the roller's square when the dice are thrown on a board.
  const ground=new Group();scene.add(ground);
  const floor=new Mesh(new PlaneGeometry(400,400),new ShadowMaterial({opacity:.26}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;ground.add(floor);
  // A board's own camera, copied each frame so the dice stay put on its floor as the view moves.
  const lens={true:new OrthographicCamera(),false:new PerspectiveCamera()};
  for(const eye of Object.values(lens))eye.matrixAutoUpdate=eye.matrixWorldAutoUpdate=false;
  const hollow=new MeshBasicMaterial({colorWrite:false}),block=new BoxGeometry(1,1,1);
  let stage=null,seat=null;
  const geometryCache=new Map(), materialCache=new Map();
  let dice=[],samples=null,duration=0,lastElapsed=0,lost=false,width=1,height=1,table=diceTable(1,1000,700),insets={};
  const qa=new Quaternion(),qb=new Quaternion(),numbering=new Quaternion();
  canvas.dataset.renderer='webgl';
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;});

  function resources(model,style,group) {
    const finish=diceFinish(style),id=model.sides+':'+finish.id+':'+Number(group>0);
    let result=materialCache.get(id);
    if(result) materialCache.delete(id);
    else if(stoneFor(finish,diceMaterial(finish.id,group),group)) {
      const colors=diceMaterial(finish.id,group),cut=stoneFor(finish,colors,group),ink=faceAtlas(model,finish,colors,cut);
      const face=stoneMaterial(model,cut,ink),trim=stoneMaterial(model,cut,null);
      face.userData.ink=ink;
      result={face,trim,faces:model.faces.length,tint:cut.tint};
    } else {
      const colors=diceMaterial(finish.id,group);
      const face=new MeshPhysicalMaterial({
        map:faceAtlas(model,finish,colors),metalness:.14,roughness:finish.roughness,clearcoat:.65,clearcoatRoughness:.24,flatShading:true,
      });
      const trim=new MeshStandardMaterial({color:colors.highlight,metalness:.42,roughness:finish.roughness,flatShading:true});
      result={face,trim,faces:model.faces.length};
    }
    materialCache.set(id,result);
    return result;
  }

  function disposeMaterials({face,trim}) {
    (face.map??face.userData.ink).dispose();face.dispose();trim.dispose();
  }

  function trimMaterials(used) {
    let faces=[...materialCache.values()].reduce((count,entry)=>count+entry.faces,0);
    for(const [id,entry] of materialCache) {
      if(faces<=cacheFaceBudget) break;
      if(used.has(entry)) continue;
      disposeMaterials(entry);
      materialCache.delete(id);
      faces-=entry.faces;
    }
  }

  function resize(w,h,safeInsets={}) {
    const nextWidth=Math.max(1,w),nextHeight=Math.max(1,h),ratio=Math.min(2,devicePixelRatio || 1);
    const bufferChanged=canvas.width!==Math.floor(nextWidth*ratio)||canvas.height!==Math.floor(nextHeight*ratio)||renderer.getPixelRatio()!==ratio;
    if(!bufferChanged && width===nextWidth && height===nextHeight && ['top','bottom','left','right'].every(edge=>insets[edge]===safeInsets[edge])) return;
    if(bufferChanged) {
      renderer.setDrawingBufferSize(nextWidth,nextHeight,ratio);
    }
    width=nextWidth;height=nextHeight;insets=safeInsets;
    placeCamera();
    if(dice.length) draw(lastElapsed,true);
  }

  // Seen from far off, a die true to the floor's size is a speck. The whole cluster is then drawn larger about
  // the spot it lands on, so the dice keep a readable size on screen and still do not run into each other.
  function enlargement() {
    if(!stage||!seat?.unit||!dice.length) return 1;
    const wanted=(dice.length<=2?48:dice.length<=4?43:dice.length<=9?34:26)*Math.min(1.15,Math.max(.7,seat.h/760));
    return Math.max(1,wanted/(dice[0].radius*seat.unit));
  }

  /** The camera to draw with now, with the part of this canvas it covers. */
  function aim() {
    if(!stage) return camera;
    const view=stage.view();
    if(view) {
      const eye=lens[Boolean(view.ortho)],own=canvas.getBoundingClientRect();
      eye.projectionMatrix.fromArray(view.projection);eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
      eye.matrixWorld.fromArray(view.world);eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
      seat={eye,x:view.rect.left-own.left,y:view.rect.top-own.top,w:view.rect.width,h:view.rect.height,unit:view.ortho?view.unit:0};
    }
    return seat?.eye??camera;
  }

  function placeCamera() {
    const view=diceCamera(width,height,table,insets);
    Object.assign(camera,{left:view.left,right:view.right,top:view.top,bottom:view.bottom});
    camera.position.set(view.x,20,view.z);camera.lookAt(view.x,0,view.z);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    const extent=Math.max(table.halfX,table.halfZ)+4;
    Object.assign(key.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent});key.shadow.camera.updateProjectionMatrix();
    canvas.dataset.projection='orthographic-overhead';
  }

  function clear() {
    for(const die of dice) {
      ground.remove(die.group);
      for(const material of die.discardMaterials ?? []) {material.uniforms?.uInk?.value?.dispose();material.dispose();}
      if(die.pool) {ground.remove(die.pool);die.pool.geometry.dispose();die.pool.material.dispose();}
    }
    const drew=dice.length>0;
    dice=[];samples=null;lastElapsed=0;delete canvas.dataset.facing;delete canvas.dataset.bounds;delete canvas.dataset.stage;
    for(const wall of ground.children.filter(child=>child.material===hollow)) ground.remove(wall);
    stage=seat=null;
    renderer.setScissorTest(false);renderer.setViewport(0,0,width,height);
    if(drew) renderer.clear();
  }

  /** Put the floor, the lamp and the walls that can hide a die where this throw happens. */
  function settleStage(next) {
    stage=next??null;
    const [x,y,z]=stage?.origin??[0,0,0];
    ground.position.set(x,y,z);key.target.position.set(x,y,z);key.position.set(x-4,y+9,z+5);
    key.target.updateMatrixWorld();
    floor.material.opacity=stage?.42:.26;
    floor.scale.setScalar(stage?.015:1);
    if(!stage) return;
    canvas.dataset.stage='board';
    for(const [dx,dz] of stage.room.walls) {
      const wall=new Mesh(block,hollow);
      wall.scale.set(1,stage.wallHeight,1);wall.position.set(dx,stage.wallHeight/2,dz);wall.renderOrder=-2;ground.add(wall);
    }
    Object.assign(key.shadow.camera,{left:-4,right:4,top:4,bottom:-4});key.shadow.camera.updateProjectionMatrix();
  }

  let contacts=[],contactIndex=0,onCollision;
  function prepare(values,quiet=false,collision,solution,next) {
    onCollision=collision;contactIndex=0;
    clear();
    ({dice,samples,duration,table,collisions:contacts}=solution ?? prepareThrow(values,{width,height,quiet,insets,room:next?.room}));
    placeCamera();
    settleStage(next);
    const used=new Set();
    for(const die of dice) {
      die.model=diceModel(die.faces);
      const res=resources(die.model,die.style,die.group),group=new Group();
      used.add(res);
      if(!geometryCache.has(die.faces)) geometryCache.set(die.faces,dieGeometry(die.model));
      const geometry=geometryCache.get(die.faces);
      group.scale.setScalar(die.radius);
      const main=new Mesh(geometry.main,res.face),trim=new Mesh(geometry.trim,res.trim);
      main.castShadow=trim.castShadow=true;main.receiveShadow=trim.receiveShadow=true;group.add(main,trim);ground.add(group);
      die.group=group;die.discardMaterials=[];die.pool=null;
      if(res.tint) ground.add(die.pool=glowUnder(res.tint));
    }
    trimMaterials(used);
    for(const die of dice) if(die.discarded) {
      for(const mesh of die.group.children) {
        const copy=mesh.material.clone();
        if(copy.color) copy.userData.baseColor=copy.color.clone();
        die.discardMaterials.push(copy);
        mesh.material=copy;
      }
    }
    canvas.dataset.results=JSON.stringify(dice.map((die,index)=>{
      const offset=samples.length-(dice.length-index)*7;
      const orientation=multiplyQuaternion(samples.subarray(offset+3,offset+7),die.numbering);
      const upper=die.model.sides===4 ? die.model.vertices.map((v,i)=>({value:i+1,up:rotateVector(orientation,v)[1]})) : die.model.faces.map(face=>({value:face.value,up:rotateVector(orientation,face.normal)[1]}));
      const top=upper.sort((a,b)=>b.up-a.up)[0];return {faces:die.faces,value:die.value,upper:top.value,alignment:top.up};
    }));
    draw(0,true);return duration;
  }

  function draw(elapsed,updateBounds=false) {
    while(contactIndex<contacts.length&&contacts[contactIndex].at<=elapsed) {
      const hit=contacts[contactIndex++];
      onCollision?.(hit);
    }
    lastElapsed=elapsed;
    if(lost || !samples?.length) return;
    const stride=dice.length*7,last=samples.length/stride-1;
    const t=duration ? Math.min(1,Math.max(0,elapsed/duration))*last : 0,index=Math.floor(t),blend=t-index;
    const settled=elapsed>=duration;
    const eye=aim(),grow=enlargement();
    // Where the dice come to rest, as one spot: what an enlarged throw is measured from.
    let midX=0,midZ=0;
    for(let i=0;i<dice.length;i++) {midX+=samples[last*stride+i*7]/dice.length;midZ+=samples[last*stride+i*7+2]/dice.length;}
    const facing=settled?[]:null,bounds=!stage&&(settled||updateBounds)?[]:null,vertex=bounds&&new Vector3();
    for(let i=0;i<dice.length;i++) {
      const die=dice[i],a=index*stride+i*7,b=Math.min(last,index+1)*stride+i*7;
      die.group.position.set(samples[a]+(samples[b]-samples[a])*blend,samples[a+1]+(samples[b+1]-samples[a+1])*blend,samples[a+2]+(samples[b+2]-samples[a+2])*blend);
      if(stage) {
        const at=die.group.position;
        at.set(midX+(at.x-midX)*grow,at.y*grow,midZ+(at.z-midZ)*grow);
        die.group.scale.setScalar(die.radius*grow);
      }
      qa.fromArray(samples,a+3);qb.fromArray(samples,b+3);numbering.fromArray(die.numbering);die.group.quaternion.slerpQuaternions(qa,qb,blend).multiply(numbering);
      if(die.pool) {
        // The coloured pool gathers as the die comes down to the floor.
        const size=die.radius*grow,height=die.group.position.y/size;
        die.pool.position.set(die.group.position.x+size*.35,.012,die.group.position.z-size*.3);
        die.pool.scale.setScalar(size*(3+height*.5));
        die.pool.material.opacity=.55*Math.max(0,1-(height-1)*.35)*(die.discarded&&settled?.3:1);
      }
      const q=(bounds||facing)&&die.group.quaternion.toArray();
      if(facing) {
        const frame=restingFrame(die.model,die.value);
        facing.push({faces:die.faces,value:die.value,cameraAlignment:dot(rotateVector(q,frame.n),[0,1,0]),uprightAlignment:dot(rotateVector(q,frame.v),[0,0,-1])});
      }
      if(bounds) {
        const points=die.model.vertices.map(point=>{
          vertex.fromArray(rotateVector(q,point)).multiplyScalar(die.radius).add(die.group.position).project(camera);
          return [(vertex.x+1)*width/2,(1-vertex.y)*height/2];
        });
        bounds.push({faces:die.faces,value:die.value,left:Math.min(...points.map(p=>p[0])),right:Math.max(...points.map(p=>p[0])),top:Math.min(...points.map(p=>p[1])),bottom:Math.max(...points.map(p=>p[1]))});
      }
      if(settled) for(const material of die.discardMaterials) {
        if(material.uniforms?.uDim) material.uniforms.uDim.value=.45;
        else material.color.copy(material.userData.baseColor).multiplyScalar(.55);
      }
    }
    if(bounds) canvas.dataset.bounds=JSON.stringify(bounds);
    if(facing) canvas.dataset.facing=JSON.stringify(facing);
    renderer.setScissorTest(false);renderer.setViewport(0,0,width,height);
    if(stage&&seat) {
      renderer.clear();
      renderer.setViewport(seat.x,height-seat.y-seat.h,seat.w,seat.h);renderer.setScissor(seat.x,height-seat.y-seat.h,seat.w,seat.h);renderer.setScissorTest(true);
    }
    renderer.render(scene,eye);
  }
  /** Where each die is on this canvas, for a plain number beside it: dice on a board are small. */
  function spots() {
    if(!stage||!seat) return [];
    return dice.map(die=>{
      const at=die.group.getWorldPosition(new Vector3());at.y+=die.group.scale.y*.85;at.project(seat.eye);
      return {value:die.value,discarded:Boolean(die.discarded),x:seat.x+(at.x+1)/2*seat.w,y:seat.y+(1-at.y)/2*seat.h};
    });
  }
  function settle() {
    contactIndex=contacts.length;
    draw(duration);
  }
  function dispose() {
    clear();
    for(const {main,trim} of geometryCache.values()) {main.dispose();trim.dispose();}
    for(const res of materialCache.values()) disposeMaterials(res);
    floor.geometry.dispose();floor.material.dispose();studio.dispose();hollow.dispose();block.dispose();renderer.dispose();renderer.forceContextLoss();
  }
  return {prepare,draw,settle,resize,clear,dispose,spots};
}
