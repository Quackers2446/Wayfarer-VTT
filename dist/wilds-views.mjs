// The field journal of Glasswater Vale: a sheet over the board. Everything else out there happens on the board.
const CSS=`
.vale-view{position:fixed;inset:0;z-index:140;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;
  padding:12px;background:#05070cee;color:#f3efe6;font:15px/1.4 system-ui,sans-serif}
.vale-bar{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.vale-bar button{min-height:44px;min-width:110px;padding:8px 16px;border-radius:10px;border:1px solid #ffffff33;background:#1c2334;
  color:inherit;font:600 15px system-ui,sans-serif;cursor:pointer}
.vale-bar button:hover{background:#27304a}
.vale-journal{width:min(96vw,760px);max-height:calc(100vh - 110px);overflow:auto;padding:18px 22px;border-radius:14px;background:#141a28;
  border:1px solid #ffffff22}
.vale-journal h2{margin:0 0 4px;font-size:22px}
.vale-journal h3{margin:16px 0 6px;font-size:15px;color:#f2cf55}
.vale-journal ul{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:4px 14px;margin:0;padding:0;list-style:none}
.vale-journal li{padding:3px 0;border-bottom:1px solid #ffffff14;display:flex;justify-content:space-between;gap:8px}
.vale-journal li.unknown{opacity:.45}
.vale-journal p{margin:0;opacity:.85}
.world-map{width:min(96vw,860px);height:calc(100vh - 130px);border-radius:14px;background:#e3d4ab;touch-action:none;cursor:grab}
`;
let styled=false;
function frameOf(label){
  if(!styled){const style=document.createElement('style');style.textContent=CSS;document.head.append(style);styled=true;}
  const root=document.createElement('div');root.className='vale-view';root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');
  root.setAttribute('aria-label',label);
  document.body.append(root);
  return root;
}
const make=(parent,tag,className='',text='')=>{const node=document.createElement(tag);node.className=className;node.textContent=text;parent.append(node);return node;};
let openView=null;
export function closeValeView(){openView?.close();}

/** Keys belong to the journal while it is up, so nobody walks off behind it. */
function holdKeys(){
  const down=event=>{
    event.stopPropagation();
    if(event.key==='Escape'){event.preventDefault();openView?.close();}
    else if(event.key===' '||event.key.startsWith('Arrow'))event.preventDefault();
  };
  const up=event=>event.stopPropagation();
  window.addEventListener('keydown',down,true);window.addEventListener('keyup',up,true);
  return ()=>{window.removeEventListener('keydown',down,true);window.removeEventListener('keyup',up,true);};
}

// ---------- the world map ----------
/** The map as a sheet over the board: scroll to zoom, drag to move about. `view` is from world-map-view.mjs. */
export function openWorldMap(view){
  openView?.close();
  const root=frameOf('World map');
  make(root,'p','',view.line);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('class','world-map');svg.setAttribute('font-family','Georgia, serif');svg.setAttribute('role','img');
  svg.setAttribute('aria-label',view.line);
  // Our own drawing from world-map-art.js; every name in it is escaped there.
  svg.innerHTML=view.markup;
  root.append(svg);
  let box={...view.box};
  const show=()=>svg.setAttribute('viewBox',`${box.x} ${box.y} ${box.w} ${box.h}`);
  show();
  const at=event=>new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  svg.addEventListener('wheel',event=>{
    event.preventDefault();
    const point=at(event),k=Math.min(Math.max(Math.exp(event.deltaY*.0015),300/box.w),view.box.w*1.2/box.w);
    box={x:point.x-(point.x-box.x)*k,y:point.y-(point.y-box.y)*k,w:box.w*k,h:box.h*k};show();
  },{passive:false});
  let drag=null;
  svg.addEventListener('pointerdown',event=>{drag={x:event.clientX,y:event.clientY,box:{...box},scale:svg.getScreenCTM().a};svg.setPointerCapture(event.pointerId);});
  svg.addEventListener('pointermove',event=>{
    if(!drag)return;
    box={...drag.box,x:drag.box.x-(event.clientX-drag.x)/drag.scale,y:drag.box.y-(event.clientY-drag.y)/drag.scale};show();
  });
  for(const type of ['pointerup','pointercancel'])svg.addEventListener(type,()=>{drag=null;});
  const bar=make(root,'div','vale-bar');
  const back=make(bar,'button','','Close');back.type='button';back.addEventListener('click',()=>close());
  const unhook=holdKeys();
  function close(){if(openView!==sheet)return;unhook();root.remove();openView=null;}
  const sheet={close};
  openView=sheet;
  back.focus();
  return sheet;
}

// ---------- the field journal ----------
/**
 * `sections` are [{title, note, items:[{name, detail, known}]}]; `actions` are [{label, press}], shown
 * beside Close. The words are set as text, never as markup.
 */
export function openJournal({title='Field journal',intro='',sections=[],actions=[],onClose}={}){
  openView?.close();
  const root=frameOf(title);
  const sheet=make(root,'div','vale-journal');
  make(sheet,'h2','',title);
  if(intro)make(sheet,'p','',intro);
  for(const section of sections){
    make(sheet,'h3','',section.title);
    if(section.note)make(sheet,'p','',section.note);
    const list=make(sheet,'ul');
    for(const item of section.items){
      const row=make(list,'li',item.known===false?'unknown':'');
      make(row,'span','',item.name);
      if(item.detail)make(row,'span','',item.detail);
    }
  }
  const bar=make(root,'div','vale-bar');
  const button=(label,press)=>{const node=make(bar,'button','',label);node.type='button';node.addEventListener('click',press);return node;};
  for(const action of actions)button(action.label,()=>{close();action.press();});
  const back=button('Close',()=>close());
  const unhook=holdKeys();
  function close(){if(openView!==view)return;unhook();root.remove();openView=null;onClose?.();}
  const view={close};
  openView=view;
  back.focus();
  return view;
}
