import {test,expect,devices} from '@playwright/test';
import {createGame,createUser,loginAs,uniqueName} from './helpers';
test('time the sending indicator and the acknowledged peer move',async({page,request,browser,baseURL})=>{
 const alice=await createUser(request,uniqueName('Timing first'));
 const bob=await createUser(request,uniqueName('Timing second'));
 const headers=(user:any)=>({'X-User-Id':user.id,'X-User-Password':user.password});
 const created=await request.post('/matches',{headers:headers(bob),data:{game_id:await createGame(request,uniqueName('Timing game'))}});
 const {id}=await created.json();
 const joined=await request.post('/matches/'+id+'/join',{headers:headers(alice),data:{}});
 expect(joined.ok()).toBeTruthy();
 const peer=await browser.newContext({...devices['iPhone 13'],baseURL});
 try{
  const second=await peer.newPage();
  await Promise.all([loginAs(page,alice),loginAs(second,bob)]);
  await Promise.all([page.goto('/portal#match='+id),second.goto('/portal#match='+id)]);
  await expect(second.getByTestId('game-stage')).toBeVisible();
  const button=page.getByRole('button',{name:'Cell 1',exact:true});
  await expect(button).toBeEnabled();
  await page.evaluate(id=>{
   const w=window as any, disk=w.BuildPlayStorage;
   const get=disk.getItem.bind(disk), put=disk.setItem.bind(disk);
   let queued=false;w.__turnReads=0;w.__readsAtSend=-1;
   disk.setItem=async(key:string,value:string)=>{
     await put(key,value);
     if(key.startsWith('buildplay.shared.v1.')&&JSON.parse(value).queues?.[id]?.length)queued=true;
   };
   disk.getItem=async(key:string)=>{
     if(queued&&key.startsWith('buildplay.shared.v1.')){
       w.__turnReads++;
       await new Promise(resolve=>setTimeout(resolve,150));
     }
     return get(key);
   };
   w.__stopReadCount=()=>{queued=false;w.__readsAtSend=w.__turnReads;};
  },id);
  await second.evaluate(()=>{
   const w=window as any;
   new MutationObserver(()=>{
     const target=document.querySelector('[role="button"][aria-label="Cell 2"]');
     if(target&&target.getAttribute('aria-disabled')!=='true'&&!target.hasAttribute('disabled'))w.__turnReady??=Date.now();
   }).observe(document.body,{subtree:true,childList:true,attributes:true});
  });
  await page.evaluate(()=>{
   const w=window as any;
   document.addEventListener('click',()=>{w.__tap??=Date.now();},true);
   new MutationObserver(()=>{
     if(w.__tap&&document.querySelector('[data-testid="sending-move"]'))w.__sending??=Date.now();
   }).observe(document.body,{subtree:true,childList:true,attributes:true});
  });
  let postAt=0,ackAt=0;
  await page.route('**/matches/'+id+'/moves',async route=>{
   if(route.request().method()!=='POST')return route.continue();
   postAt=Date.now();await page.evaluate(()=>(window as any).__stopReadCount());await new Promise(ok=>setTimeout(ok,765));
   const result=await route.fetch();ackAt=Date.now();await route.fulfill({response:result});
  });
  const start=Date.now();
  await button.click();
  await expect(page.getByTestId('sending-move')).toBeVisible();
  const feedback=Date.now()-start;
  await expect(second.getByRole('button',{name:'Cell 2',exact:true})).toBeEnabled();
  expect(ackAt).toBeGreaterThan(0);
  console.log(JSON.stringify({tapToFeedback:feedback,tapToPost:postAt-start,postToAck:ackAt-postAt,ackToOpponent:Date.now()-ackAt}));
  const reads=await page.evaluate(()=>(window as any).__readsAtSend);
  const event=await page.evaluate(()=>({tap:(window as any).__tap,sending:(window as any).__sending}));
  const peerReady=await second.evaluate(()=>(window as any).__turnReady);
  console.log('DOM timing',JSON.stringify({clickToSending:event.sending-event.tap,clickToPost:postAt-event.tap,ackToPeerDOM:peerReady-ackAt}));
  console.log('Account snapshot reads between queued write and POST',reads);
  expect(reads).toBeGreaterThanOrEqual(1);
  expect(reads).toBeLessThanOrEqual(2);
 }finally{await peer.close();}
});
