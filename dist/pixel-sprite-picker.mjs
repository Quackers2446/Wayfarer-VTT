import {escape} from './format.mjs';
import {PIXEL_SPRITES,STOCK_PIXEL_SPRITES,PIXEL_COLOR_PRESETS,classPixelSprite,cleanPixelPalette,
  partyPixelSprite,pixelSpriteLabel,raisedPortrait,stockPixelPalette} from './character-sprites.mjs';
import {cleanPixelArt} from './pixel-art-schema.mjs';
import {TOKEN_WALK_LIFT} from './pixel-art.mjs';
import {characterTokenArtwork} from './character-token.mjs';
import {paintTokenFace} from './token-face.mjs';
import * as art from './pixel/art.mjs';
import {choiceFeedback,choiceToolbar} from './choice-picker.mjs';

// What a hero stands on the board as: 'portrait' is the raised token.
const boardLook=actor=>raisedPortrait({...actor,side:'party'}) ? 'portrait' : partyPixelSprite({...actor,side:'party'}) ?? 'class';
const spriteBase=(actor,id)=>id==='class'||id==='portrait'?classPixelSprite(actor):id==='custom'?art.registerDrawing(cleanPixelArt(actor.pixelArt)):id;

// A raised token is the character's own picture on a disc, or their initial until they upload one.
function drawPortrait(canvas,actor,done) {
  canvas.width=canvas.height=128;
  const picture=actor.tokenImage&&characterTokenArtwork(actor.tokenImage,actor.tokenSession,done);
  const c=canvas.getContext('2d');
  c.save();c.translate(3,3);paintTokenFace(c,122,picture||null,actor.name);c.restore();
  c.strokeStyle='#3d6f9f';c.lineWidth=6;c.beginPath();c.arc(64,64,61,0,Math.PI*2);c.stroke();
}

/** Show on a character sheet what will stand on the board for them. */
export function paintBoardPreviews(scope,actor) {
  const canvas=scope.querySelector('[data-board-preview]');
  if(!canvas)return;
  const look=boardLook(actor),label=scope.querySelector('[data-board-label]');
  if(look==='portrait'){
    label.textContent=actor.tokenImage?'Your picture on a raised token':'Raised token. Upload a picture to put your face on it.';
    canvas.style.imageRendering='auto';
    const paint=()=>canvas.isConnected&&drawPortrait(canvas,actor,paint);
    drawPortrait(canvas,actor,paint);
    return;
  }
  label.textContent=look==='class'?'Class sprite':pixelSpriteLabel(look);
  art.load().then(()=>{
    if(!canvas.isConnected)return;
    const base=spriteBase(actor,look),name=art.frame(base,false,0);
    const {w,h}=art.size(name);
    canvas.width=canvas.height=Math.max(w,h);canvas.style.imageRendering='pixelated';
    drawFrame(canvas,name,stockPixelPalette(base,cleanPixelPalette(actor.pixelPalette)));
  }).catch(()=>{label.textContent+=' (preview unavailable)';});
}

export function pixelSpritePickerMarkup(actor) {
  const selected=boardLook(actor);
  const drawn=Boolean(cleanPixelArt(actor.pixelArt));
  const choices=['portrait','class',...(drawn?['custom']:[]),...Object.keys(STOCK_PIXEL_SPRITES),...Object.keys(PIXEL_SPRITES)];
  return `<form class="pixel-sprite-picker">
    <div class="sprite-draw">
      <button type="button" class="button primary small" data-draw>${drawn?'Edit my drawing':'Draw your own'}</button>
      <span>Make your token dot by dot, mark its legs and arm, and it walks and carries your weapons.</span>
    </div>
    <fieldset class="sprite-picker-group" data-choice-picker="board-sprites"><legend>Sprite</legend>
      ${choiceToolbar('Sprites')}
      ${choiceFeedback}
      <div class="sprite-gallery" data-choice-list>
      ${choices.map(id=>`<label class="sprite-option" data-choice-name="${escape(id==='class'?'Class default':pixelSpriteLabel(id))}">
        <input type="radio" name="sprite" value="${id}" ${selected===id?'checked':''}>
        <canvas width="32" height="32" aria-hidden="true"></canvas>
        <span>${escape(id==='class'?'Class default':pixelSpriteLabel(id))}</span>
        ${id==='portrait'&&!actor.tokenImage?'<small>Shows your initial until you upload a picture</small>':''}
      </label>`).join('')}</div>
    </fieldset>
    <div class="sprite-workbench">
      <div class="sprite-preview">
        <div class="sprite-preview-stage"><canvas width="32" height="32" aria-label="Sprite preview"></canvas></div>
        <label><input type="checkbox" name="walking"> Preview walking</label>
      </div>
      <fieldset class="sprite-palette">
        <legend>Palette</legend>
        <div class="sprite-presets">
          <button type="button" class="button outline small" data-palette="original">Original</button>
          ${Object.entries(PIXEL_COLOR_PRESETS).map(([name,colors])=>`<button type="button" class="button outline small" data-palette="${name}">
            <span class="sprite-swatch" aria-hidden="true" style="--main:${colors.main};--accent:${colors.accent}"></span>${name}
          </button>`).join('')}
        </div>
        <div class="sprite-colors">
          <label>Main color <input type="color" name="main"></label>
          <label>Accent color <input type="color" name="accent"></label>
        </div>
      </fieldset>
      <p class="sprite-original-note" hidden>This character uses its original artwork palette.</p>
    </div>
    <p class="sprite-status" role="status"></p>
    <div class="sprite-footer"><button type="button" data-action="close" class="button outline">Cancel</button>
      <button type="submit" class="button primary" disabled>Save sprite</button></div>
  </form>`;
}

function drawFrame(canvas,name,look,lift=0) {
  const c=canvas.getContext('2d',{willReadFrequently:true});
  const {w,h}=art.size(name);
  c.clearRect(0,0,canvas.width,canvas.height);
  art.tile(c,name,Math.floor((canvas.width-w)/2),canvas.height-h-lift);
  if(look)art.dress(c,look,canvas.width,canvas.height);
}

export async function mountPixelSpritePicker(form,actor,onSave,onDraw) {
  form.querySelector('[data-draw]').addEventListener('click',()=>onDraw());
  const gallery=form.querySelector('.sprite-picker-group');
  const palettePanel=form.querySelector('.sprite-palette');
  const original=form.querySelector('.sprite-original-note');
  const preview=form.querySelector('.sprite-preview canvas');
  const message=form.querySelector('.sprite-status');
  const submit=form.querySelector('[type="submit"]');
  const host=form.closest('dialog');
  const active=()=>form.isConnected&&host.open;
  const baseFor=id=>spriteBase(actor,id);
  const selected=()=>form.elements.sprite.value;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let palette=cleanPixelPalette(actor.pixelPalette),look,lastFrame='',busy=false;

  function redraw(force=false) {
    if(selected()==='portrait'){
      if(force||lastFrame!=='portrait'){lastFrame='portrait';drawPortrait(preview,actor,()=>active()&&redraw(true));}
      return;
    }
    const base=baseFor(selected());
    const frame=art.frame(base,form.elements.walking.checked,reduced?0:performance.now()/1000);
    if(!force&&lastFrame===frame)return;
    lastFrame=frame;
    const size=Math.max(32+(art.isDrawing(base) ? TOKEN_WALK_LIFT : 0),art.size(frame).w,art.size(frame).h);
    if(preview.width!==size)preview.width=preview.height=size;
    drawFrame(preview,frame,look,art.anchorsFor(base,frame).lift);
  }

  function refresh() {
    const base=baseFor(selected()),stock=STOCK_PIXEL_SPRITES[base];
    const portrait=selected()==='portrait';
    palettePanel.hidden=portrait||!stock;
    form.elements.walking.closest('label').hidden=portrait;
    original.hidden=portrait||Boolean(stock);
    preview.style.imageRendering=portrait?'auto':'';
    look=stockPixelPalette(base,palette);
    if(stock)for(const channel of ['main','accent']){
      form.elements[channel].value=palette?.[channel]??'#'+stock[channel].at(-1);
    }
    for(const button of palettePanel.querySelectorAll('[data-palette]')){
      const preset=PIXEL_COLOR_PRESETS[button.dataset.palette];
      button.setAttribute('aria-pressed',String(preset?palette?.main===preset.main&&palette?.accent===preset.accent:!palette));
    }
    redraw(true);
  }

  try {
    await art.load();
    if(!active())return;
    for(const card of gallery.querySelectorAll('label')){
      const input=card.querySelector('input'),base=baseFor(input.value);
      if(input.value==='portrait'){
        const canvas=card.querySelector('canvas');
        canvas.style.imageRendering='auto';
        const paint=()=>drawPortrait(canvas,actor,paint);
        paint();
        continue;
      }
      if(!art.availableSprite(base)){
        card.hidden=true;
        input.disabled=true;
        delete card.dataset.choiceName;
      }else{
        const canvas=card.querySelector('canvas'),name=art.frame(base,false,0),{w,h}=art.size(name);
        // Most sprites are small; the DM's creatures are whole pictures, shrunk smoothly into the same box.
        if(Math.max(w,h)>canvas.width){canvas.width=canvas.height=Math.max(w,h);canvas.style.imageRendering='auto';}
        drawFrame(canvas,name);
      }
    }
    if(!art.availableSprite(baseFor(selected())))form.elements.sprite.value='portrait';
    refresh();
  } catch {
    message.textContent='Could not load the sprites. Close and reopen the picker to try again.';
    return;
  }
  submit.disabled=false;
  form.addEventListener('input',event=>{
    const name=event.target.name;
    if(name==='main'||name==='accent')palette={...palette,[name]:event.target.value};
    if(name)refresh();
  });
  form.addEventListener('click',event=>{
    const button=event.target.closest('[data-palette]');
    if(!button)return;
    palette=PIXEL_COLOR_PRESETS[button.dataset.palette];
    refresh();
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(busy)return;
    busy=true;
    gallery.disabled=palettePanel.disabled=submit.disabled=true;
    message.textContent='Saving sprite…';
    try {
      await onSave(selected(),selected()!=='portrait'&&Object.hasOwn(STOCK_PIXEL_SPRITES,baseFor(selected()))?palette:undefined);
    } catch(error) {
      message.textContent=error.message;
    } finally {
      busy=false;
      gallery.disabled=palettePanel.disabled=submit.disabled=false;
    }
  });
  if(!reduced){
    const timer=setInterval(()=>active()?redraw():clearInterval(timer),80);
  }
}
