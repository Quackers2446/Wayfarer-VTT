import {prepareThrow} from './dice-physics.mjs';

self.addEventListener('message', ({data:{id,dice,options}})=>{
  try {
    const solution=prepareThrow(dice,options);
    self.postMessage({id,solution},[solution.samples.buffer]);
  } catch {
    self.postMessage({id,solution:null});
  }
});
