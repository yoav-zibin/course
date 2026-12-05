const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    for (const version of ['baseline','candidate']) {
      const {ui,message} = require('../diagnostic-input/'+version+'.json');
      const response=await fetch('https://buildplay.fun/games/declarative/client',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(ui)});
      assert(response.ok,response.status);
      const html=(await response.json()).client_code;
      for(const [name,difficulty] of [['Easy','easy'],['Standard',undefined],['Hard','hard']]){
        const page=await browser.newPage({viewport:{width:390,height:844}});
        await page.route('**/fixture',r=>r.fulfill({contentType:'text/html',body:html}));
        await page.addInitScript(()=>window.addEventListener('message',e=>{
          if(e.source===window&&e.data?.type==='game_ready')window.ready=true;
          if(e.source===window&&e.data?.type==='make_move')window.move=e.data.move;
        }));
        await page.goto('https://buildplay.fun/fixture');
        await page.waitForFunction(()=>window.ready);
        await page.evaluate(m=>window.postMessage(m,'*'),message);
        await page.locator('svg text').first().waitFor();
        const option=page.getByRole('button',{name:'Roll · '+name,exact:false});
        if(version==='baseline'){
          assert.equal(await option.count(),0);
          await page.getByRole('button',{name:'Roll die',exact:false}).waitFor();
        } else {
          await option.click();await page.waitForFunction(()=>window.move);
          assert.deepEqual(await page.evaluate(()=>window.move),difficulty?{type:'roll',difficulty}:{type:'roll'});
        }
        await page.close();
      }
      console.log(version,'verified');
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
