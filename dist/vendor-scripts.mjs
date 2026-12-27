// The spreadsheet and ZIP readers are large, so each loads the first time a file needs it.
const loading=new Map();
export async function vendorScript(file,name){
  if(globalThis.window?.[name]) return window[name];
  if(!loading.has(file)) loading.set(file,new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='assets/'+file;
    script.onload=()=>resolve();
    script.onerror=()=>{loading.delete(file);script.remove();reject(new Error('Could not load the file reader. Check your connection and try again.'));};
    document.head.append(script);
  }));
  await loading.get(file);
  return window[name];
}
