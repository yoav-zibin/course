import {expect, test} from '@playwright/test';

test.use({serviceWorkers: 'block'});

for (const scenario of ['updated', 'still stale', 'current bundle failed'] as const) {
  test(`Portal startup recovery when the document is ${scenario}`, async ({page, request}) => {
    const manifestResponse = await request.get('/portal-entry.json');
    expect(manifestResponse.ok()).toBe(true);
    expect(manifestResponse.headers()['cache-control']).toBe('no-store');
    const {scripts} = await manifestResponse.json();
    const current = scripts[0];
    const stale = '/static/app/_expo/static/js/web/index-0000000000000000.js';
    const failed = scenario === 'current bundle failed' ? current : stale;
    const shell = await (await request.get('/portal')).text();
    const staleShell = shell.replace(current, failed);
    let documents = 0;
    let checks = 0;
    let failures = 0;
    await page.route(url => url.pathname === '/portal', route => {
      documents++;
      return route.fulfill({
        contentType: 'text/html',
        body: scenario === 'updated' && documents > 1 ? shell : staleShell,
      });
    });
    await page.route(url => url.pathname === '/portal-entry.json', route => {
      checks++;
      return route.continue();
    });
    await page.route(url => url.pathname === failed, route => {
      failures++;
      return route.fulfill({status: 404, body: ''});
    });
    const checked = page.waitForResponse(url => new URL(url.url()).pathname === '/portal-entry.json');
    await page.goto('/portal?source=startup-test#browse', {waitUntil: 'commit'});
    await checked;
    if (scenario === 'updated') {
      await expect(page.locator('#root > *').first()).toBeVisible();
      expect(documents).toBe(2);
      expect(failures).toBe(1);
    } else if (scenario === 'still stale') {
      await expect.poll(() => failures).toBe(2);
      await page.waitForLoadState();
      expect(documents).toBe(2);
      expect(await page.evaluate(() => sessionStorage.getItem('buildplay.portal-startup-retried'))).toBe('1');
    } else {
      await page.waitForLoadState();
      expect(documents).toBe(1);
      expect(failures).toBe(1);
    }
    expect(checks).toBe(1);
    await expect(page).toHaveURL(/\/portal\?source=startup-test#browse$/);
  });
}
