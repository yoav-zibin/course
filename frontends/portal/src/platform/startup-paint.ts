export function afterPaint(callback: () => void) {
  let frame=requestAnimationFrame(()=>{
    frame=requestAnimationFrame(callback);
  });
  return ()=>cancelAnimationFrame(frame);
}

let releaseStartup: (()=>void)|undefined;
let startup: Promise<void>|undefined;

// Deep links and hidden tabs can bypass the login and catalog screens.
export function waitForWebStartupPaint() {
  return startup??=new Promise<void>(resolve=>{
    const timeout=setTimeout(finish,1500);
    function finish() {
      clearTimeout(timeout);
      releaseStartup=undefined;
      resolve();
    }
    releaseStartup=finish;
  });
}

export function markWebStartupPaint(screen:'login'|'catalog') {
  const name='buildplay-'+screen+'-ready';
  if(!performance.getEntriesByName(name).length)performance.mark(name);
  releaseStartup?.();
}
