import {test,expect} from '@playwright/test';
import {createGame,createUser,loginAs,uniqueName} from './helpers';
test('compare destinations while a board is visible',async({page,request})=>{
  const owner=await createUser(request,uniqueName('Navigation owner'));
  const id=await createGame(request,uniqueName('Navigation board'));
  await page.setViewportSize({width:1440,height:900});
  await loginAs(page,owner);
  await page.goto('/portal#game='+id);
  await page.getByTestId('play-pass').getByRole('button',{name:'Pass and play',exact:true}).click();
  await expect(page.getByRole('button',{name:'Cell 1',exact:true})).toBeVisible();
  for(const id of ['header-games','header-matches'])await expect(page.getByTestId(id)).toHaveCount(Number(process.env.EXPECT_LINKS));
  await page.setViewportSize({width:390,height:844});
  for(const id of ['header-games','header-matches'])await expect(page.getByTestId(id)).toHaveCount(0);
});
