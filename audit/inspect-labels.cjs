const {chromium}=require('playwright');
const fs=require('node:fs');
(async()=>{
 const {id,version}=require('../diagnostic-input/package.json');
 const current=await fetch('https://buildplay.fun/games/'+id+'/versions/'+version).then(r=>r.json());
 const message=require('../diagnostic-input/frame.json');
 const browser=await chromium.launch();
 try {
  for(const name of ['baseline','candidate']){
   const pkg=name==='baseline'?current.declarative_ui:require('../diagnostic-input/ui.json');
   const response=await fetch('https://buildplay.fun/games/declarative/client',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pkg)});
   if(!response.ok)throw Error('client '+response.status);
   const page=await browser.newPage();
   await page.route('**/fixture',r=>r.fulfill({contentType:'text/html',body:undefined,...{body:global.documentText}}));
   global.documentText=(await response.json()).client_code;
   await page.addInitScript(()=>{window.addEventListener('message',e=>{if(e.source===window&&e.data?.type==='game_ready')window.gameReady=true;});});
   await page.goto('https://buildplay.fun/fixture');
   await page.waitForFunction(()=>window.gameReady);
   await page.evaluate(m=>window.postMessage(m,'*'),message);
   await page.locator('svg text').first().waitFor();
   const collisions=await page.locator('svg text').evaluateAll(nodes=>{
    const rows=nodes.map(n=>({r:n.getBoundingClientRect(),text:n.textContent})).filter(n=>n.r.width&&n.r.height&&n.text);
    return rows.flatMap((a,i)=>rows.slice(i+1).filter(b=>a.r.left===b.r.left&&a.r.top===b.r.top).map(b=>[a.text,b.text]));
   });
   console.log(name,JSON.stringify(collisions));
   if(Boolean(collisions.length)!==(name==='baseline'))throw Error('Unexpected text overlap result for '+name);
   await page.close();
  }
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
