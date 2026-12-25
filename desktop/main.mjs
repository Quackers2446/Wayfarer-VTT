import {app,BrowserWindow,dialog,ipcMain,session,shell} from 'electron';
import {randomBytes} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createDesktopServer,HOSTNAME} from './server.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
// Fixed, because the page's saved characters are filed under this address.
const PORT=47615;
// The two environment variables are for testing against a copy of the site in a throwaway folder.
const LIVE=process.env.WAYFARER_URL??'https://wayfarer-vtt.pages.dev';
if(process.env.WAYFARER_DATA)app.setPath('userData',process.env.WAYFARER_DATA);

let window=null;
if(!app.requestSingleInstanceLock())app.quit();
else{
  app.on('second-instance',()=>{if(window){if(window.isMinimized())window.restore();window.focus();}});
  app.on('window-all-closed',()=>app.quit());
  app.whenReady().then(start).catch(error=>{dialog.showErrorBox('Wayfarer could not start',String(error.message??error));app.quit();});
}

async function start(){
  const secret=randomBytes(32).toString('hex');
  const server=await createDesktopServer({
    bundle:app.isPackaged?path.join(process.resourcesPath,'site'):path.join(here,'..','dist','client'),
    data:app.getPath('userData'),live:LIVE,port:PORT,secret,
    onSignedIn:()=>{window?.reload();app.focus({steal:true});},
    log:message=>console.log('[wayfarer] '+message),
  });
  session.defaultSession.webRequest.onBeforeSendHeaders({urls:['http://'+HOSTNAME+':'+PORT+'/*','ws://'+HOSTNAME+':'+PORT+'/*']},
    (details,done)=>done({requestHeaders:{...details.requestHeaders,'x-wayfarer-app':secret}}));

  window=new BrowserWindow({width:1440,height:900,minWidth:380,minHeight:560,title:'Wayfarer',backgroundColor:'#192720',
    show:!process.env.WAYFARER_HIDDEN,
    webPreferences:{preload:path.join(here,'preload.cjs'),contextIsolation:true,sandbox:true,backgroundThrottling:!process.env.WAYFARER_HIDDEN}});
  const ours=url=>{try{return new URL(url).origin===server.origin;}catch{return false;}};
  const outside=url=>{if(/^https?:/i.test(url))void shell.openExternal(url);};
  window.webContents.setWindowOpenHandler(({url})=>{if(ours(url))return {action:'allow'};outside(url);return {action:'deny'};});
  window.webContents.on('will-navigate',(event,url)=>{if(!ours(url)){event.preventDefault();outside(url);}});
  window.on('closed',()=>{window=null;});
  ipcMain.handle('sign-in',event=>{if(ours(event.senderFrame.url))return shell.openExternal(server.signInURL());});

  await window.loadURL(server.origin+'/');
  // The page offers a reload once a newer copy is in place.
  void server.checkForUpdate();
  setInterval(()=>void server.checkForUpdate(),10*60*1000);
}
