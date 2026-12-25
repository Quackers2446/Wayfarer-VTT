// Installing Wayfarer as an app, and telling an open window that a new version is out.
const page=document.documentElement;
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const apple=/iPad|iPhone|iPod/.test(navigator.userAgent)||/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1;
const handheld=apple||/Android|CrOS/.test(navigator.userAgent);
let prompt=null,build=null,banner=null;

// There is a desktop app for computers. Phones and tablets add the site to the home screen instead: Android
// offers a real install prompt, and on Apple devices the button explains the menu.
if(!window.wayfarerDesktop&&!handheld)page.classList.add('can-download');
if(!standalone&&apple)page.classList.add('can-install');
addEventListener('beforeinstallprompt',event=>{if(!handheld)return;event.preventDefault();prompt=event;page.classList.add('can-install');});
addEventListener('appinstalled',()=>{prompt=null;page.classList.remove('can-install');});

export async function installApp(notice){
  if(prompt){
    const offer=prompt;
    prompt=null;
    page.classList.remove('can-install');
    await offer.prompt();
    return;
  }
  notice('To install, tap Share, then Add to Home Screen.');
}

async function latestBuild(){
  try{
    const response=await fetch('version.json',{cache:'no-store'});
    return response.ok?(await response.json()).build:null;
  }catch{return null;}
}

function announceUpdate(){
  if(banner)return;
  banner=document.createElement('div');
  banner.className='update-banner';
  banner.setAttribute('role','status');
  banner.innerHTML='<span>A new version of Wayfarer is ready.</span><button type="button" data-update="reload">Reload</button><button type="button" data-update="later">Later</button>';
  banner.addEventListener('click',event=>{
    const choice=event.target.closest('[data-update]')?.dataset.update;
    if(choice==='reload')location.reload();
    if(choice==='later')banner.hidden=true;
  });
  document.body.append(banner);
}

async function checkForUpdate(){
  const latest=await latestBuild();
  if(!latest)return;
  if(!build)build=latest;
  else if(latest!==build){
    build=latest;
    if(banner)banner.hidden=false;
    else announceUpdate();
  }
}

if('serviceWorker' in navigator){
  navigator.serviceWorker.register('sw.mjs').catch(()=>{});
  // An installed app should not have its saved art cleared when the disk gets tight.
  if(standalone)navigator.storage?.persist?.().catch(()=>{});
}
void checkForUpdate();
setInterval(checkForUpdate,15*60*1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkForUpdate();});
