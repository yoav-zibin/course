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

test('Google contacts are saved on click and matched contacts are shown',async({page,request})=>{
  const account=await createUser(request,uniqueName('Contact importer'));
  await loginAs(page,account);
  await page.route('**/auth/config',route=>route.fulfill({json:{google_client_id:'fixture-client'}}));
  await page.addInitScript(()=>{
    (window as any).google={accounts:{oauth2:{
      initTokenClient:({callback,scope}:any)=>({requestAccessToken:()=>{
        if(scope!=='https://www.googleapis.com/auth/contacts.readonly')throw Error('Unexpected permission');
        callback({access_token:'fixture-token'});
      }}),
      hasGrantedAllScopes:()=>true,
    }}};
  });
  let reads=0, matches=0;
  await page.route('https://people.googleapis.com/**',route=>{
    reads++;
    return route.fulfill({json:{connections:[{names:[{displayName:'Private contact name'}],emailAddresses:[{value:'Friend@Example.org'}]}]}});
  });
  await page.route('**/messenger/contacts',route=>{
    matches++;
    expect(route.request().method()).toBe('PUT');
    expect(route.request().postDataJSON()).toEqual({contacts:[{name:'Private contact name',identifiers:['friend@example.org']}]});
    return route.fulfill({json:{saved:true}});
  });
  await page.route('**/messenger/contacts/refresh',route=>{
    return route.fulfill({json:{next:null,contacts:matches?[{name:'Private contact name',identifiers:['friend@example.org']}]:[],
      matches:matches?[{id:'friend',name:'BuildPlay friend',identifier:'friend@example.org'}]:[]}});
  });
  await page.goto('/portal#chats');
  const button=page.getByRole('button',{name:'Import Google contacts',exact:true});
  await expect(button).toBeEnabled();
  expect([reads,matches]).toEqual([0,0]);
  await button.click();
  await expect(page.getByText('BuildPlay friend',{exact:true})).toBeVisible();
  await expect(page.getByText('1 on BuildPlay · 0 to invite')).toBeVisible();
  expect([reads,matches]).toEqual([1,1]);
});
