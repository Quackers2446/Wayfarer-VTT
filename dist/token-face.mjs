// Draw a creature's picture. On its own so the sprite picker can do it without the encounter data.
export function drawMonsterArtwork(context, artwork, centerX,centerY,size,{contain=false}={}) {
  const {image,type}=artwork;
  const bound=!contain && type==="illustration" ? Math.min(image.naturalWidth,image.naturalHeight) :
    Math.max(image.naturalWidth,image.naturalHeight);
  const ratio=size/bound;
  const width=image.naturalWidth*ratio, height=image.naturalHeight*ratio;
  context.drawImage(image,centerX-width/2,centerY-height/2,width,height);
}

/** The face of a raised token: the creature's picture, or its initial until it has one. */
export function paintTokenFace(context,size,artwork,name) {
  context.clearRect(0,0,size,size);
  context.save();
  context.beginPath();
  context.arc(size/2,size/2,size/2,0,Math.PI*2);
  context.clip();
  context.fillStyle=artwork?"#d9d2c0":"#2f4a63";
  context.fillRect(0,0,size,size);
  if(artwork)drawMonsterArtwork(context,artwork,size/2,size/2,size);
  else{
    context.fillStyle="#f6ecd2";
    context.font=`bold ${size*.6}px Georgia,serif`;
    context.textAlign="center";
    context.textBaseline="middle";
    context.fillText(String(name??"").trim().charAt(0).toUpperCase()||"?",size/2,size*.54);
  }
  context.restore();
}
