// Take a private copy of the built site to package, and check it is whole. Another build rewriting
// dist/client while the installers are being made would otherwise leave files out of them.
import {createHash} from 'node:crypto';
import {cp,readFile,rm} from 'node:fs/promises';

const source=new URL('../dist/client/',import.meta.url),staged=new URL('site/',import.meta.url);
for(let attempt=1;;attempt++){
  try{
    await rm(staged,{recursive:true,force:true});
    await cp(source,staged,{recursive:true});
    const {code,assets}=JSON.parse(await readFile(new URL('version.json',staged),'utf8'));
    for(const [name,hash] of Object.entries({...code,...assets})){
      const bytes=await readFile(new URL(name.split('/').map(encodeURIComponent).join('/'),staged));
      if(createHash('sha256').update(bytes).digest('hex').slice(0,16)!==hash)throw Error(name+' does not match the build.');
    }
    if(!code['desktop-server.mjs']||!code['index.html'])throw Error('The build is incomplete.');
    console.log('Staged '+Object.keys({...code,...assets}).length+' files.');
    break;
  }catch(error){
    if(attempt===3)throw Error('Could not take a whole copy of dist/client. Is another build running? '+error.message);
    await new Promise(resolve=>setTimeout(resolve,15000));
  }
}
