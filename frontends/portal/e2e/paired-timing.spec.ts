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
  let postAt=0,ackAt=0;
  await page.route('**/matches/'+id+'/moves',async route=>{
   if(route.request().method()!=='POST')return route.continue();
   postAt=Date.now();await new Promise(ok=>setTimeout(ok,765));
   const result=await route.fetch();ackAt=Date.now();await route.fulfill({response:result});
  });
  const start=Date.now();
  await button.click();
  await expect(page.getByTestId('sending-move')).toBeVisible();
  const feedback=Date.now()-start;
  await expect(second.getByRole('button',{name:'Cell 2',exact:true})).toBeEnabled();
  expect(ackAt).toBeGreaterThan(0);
  console.log(JSON.stringify({tapToFeedback:feedback,tapToPost:postAt-start,postToAck:ackAt-postAt,ackToOpponent:Date.now()-ackAt}));
 }finally{await peer.close();}
});
