// Turn the published app into a few minified files. Only dist/client changes: the source modules
// stay unbundled for the dev server and are still published for the pages that import them.
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as esbuild from 'esbuild';

// The app starts these as module workers, so each is bundled on its own under its own name.
const WORKERS=['dice-physics-worker','enemy-turn-worker','wdmm-wall-trace-worker'];

// A ?v= on an import only busts the browser cache, which hashed file names do instead.
const stripVersion={name:'strip-version',setup(build){
  build.onResolve({filter:/\?v=/},args=>({path:path.resolve(args.resolveDir,args.path.split('?')[0])}));
}};

export async function bundleClient(source,client){
  const root=fileURLToPath(source),out=fileURLToPath(client);
  const shared={bundle:true,format:'esm',target:'es2022',minify:true,plugins:[stripVersion],absWorkingDir:root,logLevel:'warning'};
  // Everything lands at the top of the site, because modules find their assets relative to their own URL.
  const {metafile}=await esbuild.build({...shared,entryPoints:['app.mjs'],splitting:true,outdir:out,
    entryNames:'bundle-[name]-[hash]',chunkNames:'bundle-[hash]',outExtension:{'.js':'.mjs'},metafile:true});
  for(const name of WORKERS)await esbuild.build({...shared,entryPoints:[name+'.mjs'],outfile:path.join(out,name+'.mjs'),allowOverwrite:true});

  const outputs=metafile.outputs;
  const nameOf=file=>path.basename(file);
  const entry=Object.keys(outputs).find(file=>outputs[file].entryPoint==='app.mjs');
  // Ask for the chunks the first screen needs straight away, not one import at a time.
  const needed=new Set();
  const follow=file=>{
    for(const item of outputs[file].imports){
      if(item.kind!=='import-statement'||needed.has(item.path))continue;
      needed.add(item.path);follow(item.path);
    }
  };
  follow(entry);
  const page=path.join(out,'index.html');
  const html=await readFile(page,'utf8');
  const script=/<script type="module" src="\.\/app\.mjs[^"]*"><\/script>/;
  if(!script.test(html))throw Error('index.html no longer loads app.mjs the way the bundler expects.');
  await writeFile(page,html.replace(script,[
    ...[...needed].map(file=>'<link rel="modulepreload" href="./'+nameOf(file)+'">'),
    '<script type="module" src="./'+nameOf(entry)+'"></script>',
  ].join('\n  ')));
  return {entry:nameOf(entry),initial:[entry,...needed].map(nameOf)};
}
