// The only thing the page can ask of the app: open the browser to sign in.
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('wayfarerDesktop',{signIn:()=>ipcRenderer.invoke('sign-in')});
