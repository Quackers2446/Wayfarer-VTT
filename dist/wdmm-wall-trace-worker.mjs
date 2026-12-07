import {traceWdmmWalls} from './wdmm-wall-trace.mjs';

self.onmessage = ({data}) => {
  try { self.postMessage(traceWdmmWalls(data)); }
  catch (error) { self.postMessage({error:error.message}); }
};
