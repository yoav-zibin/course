import {test,expect} from '@playwright/test';
import {E2E_ADMIN_HEADERS,loginAdmin,uniqueName} from './helpers';

test.beforeEach(async({baseURL,page})=>{
  if(!baseURL||!['127.0.0.1','localhost'].includes(new URL(baseURL).hostname))throw new Error('Administrator acceptance tests require a disposable loopback server.');
  await page.setExtraHTTPHeaders(E2E_ADMIN_HEADERS);
  await loginAdmin(page);
});

for(const name of ['admin','browse','invites','stats']){
  test(`${name}.html loads without JavaScript errors`,async({page})=>{
    const errors:string[]=[];
    page.on('pageerror',error=>errors.push(error.message));
    const response=await page.goto(`/static/${name}.html`);
    expect(response?.status()).toBe(200);
    await expect(page.locator('body')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('referrals show the course roster including zero invites and unmatched students', async ({page}) => {
  const rows = [
    {name: 'Instructor', total: 4, direct: 1},
    ...Array.from({length: 11}, (_, i) => ({name: `Student ${i + 1}`, total: 0, direct: 0})),
    {name: 'Unmatched student', total: null, direct: null},
  ];
  const globalRequests: string[] = [];
  page.on('request', request => {
    if (/\/(admin\/invites|v2\/admin\/referrals)\b/.test(request.url())) globalRequests.push(request.url());
  });
  await page.route('**/admin/referrals/course', route =>
    route.fulfill({json: {rows, generated_at: '2026-09-30T12:00:00Z'}}));
  await page.goto('/admin/referrals');
  const entries = page.locator('#leaderboard tr');
  await expect(entries).toHaveCount(13);
  await expect(entries.first().locator('td')).toHaveText(['4', '1']);
  await expect(entries.nth(1).locator('td')).toHaveText(['0', '0']);
  await expect(entries.last()).toContainText('No platform account matches');
  expect(globalRequests).toEqual([]);
});

test('campaign dashboard explains creation and supports deleting campaign variants',async({page,request})=>{
  const name=uniqueName('Temporary campaign');
  const key=uniqueName('temporary-campaign').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,50);
  const created=await request.post('/admin/experiments/campaign-links',{headers:E2E_ADMIN_HEADERS,data:{name,key}});
  expect(created.status()).toBe(201);
  const campaign=await created.json();
  try{
    await page.goto('/static/stats.html');
    const panel=page.locator('.experiment-panel').filter({hasText:'Advertisement campaigns'});
    await expect(panel).toContainText(name);
    await expect(panel).not.toContainText(/actual spend|cost/i);
    await page.getByText('Step-by-step: create and use a campaign link').click();
    await expect(page.getByText(/Copy the generated link/)).toBeVisible();
    page.once('dialog',dialog=>dialog.accept());
    await panel.getByRole('button',{name:`Delete ${name}`}).click();
    await expect(panel.getByText(name)).toHaveCount(0);
  }finally{
    // Also clean up if a browser assertion fails before the UI deletion.
    await request.delete(`/admin/experiments/ad-campaigns/variants/${campaign.variant_id}`,{headers:E2E_ADMIN_HEADERS});
  }
});
