// Put this computer's download first.
const mark=system=>document.querySelector('[data-system="'+system+'"]')?.classList.add('yours');
const agent=navigator.userAgent;
if(/Windows/.test(agent))mark('windows');
else if(/Macintosh/.test(agent)){
  // Only Chrome-based browsers say which processor a Mac has. Otherwise assume a newer one.
  const hints=await navigator.userAgentData?.getHighEntropyValues(['architecture']).catch(()=>null);
  mark(hints?.architecture==='x86'?'mac-x64':'mac-arm64');
}else if(/Linux/.test(agent)&&!/Android/.test(agent))mark('linux');
