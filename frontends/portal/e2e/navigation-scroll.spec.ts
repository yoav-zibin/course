import {test,expect} from '@playwright/test';
import {createGame,createUser,loginAs,uniqueName} from './helpers';

test('destination navigation resets scrolling after a long saved-game list without a footer',async({page,request,baseURL})=>{
  if(!baseURL||!['127.0.0.1','localhost'].includes(new URL(baseURL).hostname))throw new Error('Navigation checks require a disposable loopback server.');
  await loginAs(page,await createUser(request,uniqueName('Navigation owner')));
  await page.goto('/portal');
  for(let i=0;i<3;i++){
    await page.goto('/portal#local');
    await page.getByRole('button',{name:'Pass and play',exact:true}).click();
    await expect(page.getByRole('button',{name:'Cell 1',exact:true})).toBeVisible();
  }
  await page.goto('/portal#local');
  await expect(page.getByRole('button',{name:'Open match',exact:true})).toHaveCount(3);
  await expect(page.getByRole('button',{name:'Preferences',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Privacy',exact:true})).toHaveCount(0);
  await expect(page.getByText('● Online',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Matches',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Matches',exact:true})).toBeInViewport({ratio:1});
  // Opening a dialog retains the page underneath; switching destinations does not.
  await page.getByTestId('header-account').click();
  await page.getByRole('button',{name:'Close dialog',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Matches',exact:true})).toBeInViewport({ratio:1});
  await page.goto('/portal#local');
  await expect(page.getByRole('button',{name:'Open match',exact:true})).toHaveCount(3);
  await page.goto('/portal#settings');
  await expect(page.getByRole('combobox',{name:'Search games',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Preferences',exact:true})).toHaveCount(0);
});

for(const width of [669,820])test('game details keep all play options reachable at tablet width '+width,async({page,request,baseURL})=>{
  if(!baseURL||!['127.0.0.1','localhost'].includes(new URL(baseURL).hostname))throw new Error('Navigation checks require a disposable loopback server.');
  const game=await createGame(request,uniqueName('Tablet scroll fixture'));
  await loginAs(page,await createUser(request,uniqueName('Tablet scroll player')));
  await page.setViewportSize({width,height:width===820?1180:951});
  await page.goto(`/portal#game=${game}`);
  const scroll=page.getByTestId('game-detail-scroll');
  const pass=page.getByTestId('play-pass').getByRole('button');
  const random=page.getByTestId('play-random').getByRole('button');
  await expect(pass).toBeInViewport({ratio:.995});
  await expect(random).toBeInViewport({ratio:.995});
  const first=await page.getByTestId('play-computer').boundingBox();
  const second=await page.getByTestId('play-pass').boundingBox();
  expect(second!.y-first!.y).toBeLessThan(285);

  // A shorter viewport still has to scroll all the way past the second row.
  await page.setViewportSize({width,height:390});
  await expect(random).not.toBeInViewport({ratio:.995});
  console.log('frame before scroll',await scroll.evaluate(node=>[node.tagName,node.clientHeight,node.scrollHeight,node.scrollTop,window.innerHeight,document.documentElement.scrollHeight]));
  await random.scrollIntoViewIfNeeded();
  console.log('frame after scroll',await scroll.evaluate(node=>[node.clientHeight,node.scrollHeight,node.scrollTop,window.scrollY]));

  await expect(pass).toBeInViewport({ratio:.995});
  await expect(random).toBeInViewport({ratio:.995});
  await expect(random).toBeEnabled();
});
