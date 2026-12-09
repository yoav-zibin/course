import {checkDrawer,createGame,uniqueName} from './helpers';
import {test,expect} from '@playwright/test';

test('all three match kinds require choosing an account before creation',async({page,request,baseURL})=>{
  if(!baseURL||!['127.0.0.1','localhost'].includes(new URL(baseURL).hostname))throw new Error('Account checks require a disposable loopback server.');
  const game=await createGame(request,uniqueName('Account-required game'));
  await page.goto(`/portal#game=${game}`);
  for(const mode of ['play-computer','play-online','play-pass']){
    await page.getByTestId(mode).getByRole('button',{name:mode==='play-computer'?'Play against the computer':mode==='play-online'?'Invite your friends to play':'Pass and play',exact:true}).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/game/${game}$`));
    await expect(page.getByTestId('game-stage')).toHaveCount(0);
    await page.getByRole('button',{name:'Close dialog',exact:true}).click();
  }
  await page.getByTestId('play-pass').getByRole('button').click();
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('button',{name:'Continue with: Guest',exact:true}).click();
  await dialog.getByRole('textbox').fill('Guest player');
  await dialog.getByRole('button',{name:'Continue as guest',exact:true}).click();
  await expect(dialog).toBeHidden();
  await checkDrawer(page,()=>expect(page.getByRole('button',{name:'Account menu',exact:true})).toBeVisible());
  await page.getByTestId('play-pass').getByRole('button').click();
  await expect(page.getByTestId('game-stage')).toBeVisible();
});

test('the legacy single-player route still requires an account in normal web launches',async({page,baseURL})=>{
  if(!baseURL||!['127.0.0.1','localhost'].includes(new URL(baseURL).hostname))throw new Error('Account checks require a disposable loopback server.');
  await page.goto('/portal#local');
  for(const mode of ['Pass and play','Practice with a computer']){
    await page.getByRole('button',{name:mode,exact:true}).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page).toHaveURL(/#local$/);
    await expect(page.getByTestId('game-stage')).toHaveCount(0);
    expect(await page.evaluate(()=>Object.keys(localStorage).some(key=>key.startsWith('buildplay.shared.v1.')&&JSON.parse(localStorage.getItem(key)||'{}').selectedId))).toBe(false);
    await page.getByRole('button',{name:'Close dialog',exact:true}).click();
  }
});
