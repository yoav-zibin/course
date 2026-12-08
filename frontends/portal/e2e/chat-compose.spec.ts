import {expect,test} from '@playwright/test';
import {createUser,loginAs,uniqueName} from './helpers';

test('chat creation requires another player and sends each recipient once',async({page,request})=>{
  const account=await createUser(request,uniqueName('Chat player'));
  await loginAs(page,account);
  await page.route('**/messenger/inbox*',route=>route.fulfill({json:{items:[],older:null}}));
  await page.route('**/messenger/people',route=>route.fulfill({json:[]}));
  await page.route('**/messenger/rooms',route=>route.fulfill({json:{
    id:'test-room',title:'',members:{[account.id]:'Chat player','other-player':'Other player'},
  }}));
  await page.goto('/portal#chats');
  await page.getByRole('button',{name:'New chat',exact:true}).click();
  const ids=page.getByLabel('Player IDs',{exact:true});
  const open=page.getByRole('button',{name:'Open conversation',exact:true});
  for(const value of [', ,',account.id,`${account.id}, ${account.id}`]){
    await ids.fill(value);
    await expect(open).toBeDisabled();
  }
  await ids.fill(`${account.id}, other-player, other-player`);
  await expect(open).toBeEnabled();
  const [submitted]=await Promise.all([
    page.waitForRequest(request=>new URL(request.url()).pathname==='/messenger/rooms'&&request.method()==='POST'),
    open.click(),
  ]);
  expect(submitted.postDataJSON().members).toEqual(['other-player']);
});
