import {test, expect, type Page, type APIRequestContext} from '@playwright/test';

/* Shared-platform fixture, not any one game: a three-step recap whose
 * controls are presentation-only, beside an ordinary move button. The host
 * owns the timer, so these cases run the real renderer and watch the scenes
 * it paints and the moves it (never) submits. */
const state = (extra: Record<string, unknown> = {}) => ({type: 'state_changed', status: 'ongoing',
  move_count: 4, my_player_index: 0, acting_for_player_index: null, last_move_player_index: 1,
  view: {delay: 350}, ...extra});
const spec = (code: string) => ({format: 'buildplay-ui', version: 1, viewport: {width: 400, height: 300},
  boards: [{id: 'board', kind: 'grid', x: 0, y: 0, width: 300, height: 300, rows: 3, columns: 3}],
  piece_types: {token: {shape: 'circle', width: 50, height: 50, color: '#ffcc11'}},
  motion: {move_ms: 0}, ui_code: code});
const recap = `const gameUI={reduce(m,local){
  const s=m.type==='ui_event'?m.state_changed:m;
  let step=(local&&local.step)||0, paused=!!(local&&local.paused);
  if(m.type==='ui_event'){
    if(m.event.id==='next')step=Math.min(3,step+1);
    if(m.event.id==='back')step=Math.max(0,step-1);
    if(m.event.id==='skip')step=3;
    if(m.event.id==='pause')paused=!paused;
  }
  const done=step>=3;
  const result={scene:{
    pieces:[{id:'token',type:'token',board:'board',position:{cell:String(step)},actions:[],aria_label:'Recap token'}],
    labels:[{id:'step',text:'Step '+step+' of 3',x:10,y:10}],
    controls:[
      {id:'back',kind:'button',label:'Back',local_only:true,disabled:step===0},
      {id:'next',kind:'button',label:'Next',local_only:true,disabled:done},
      {id:'pause',kind:'button',label:paused?'Resume':'Pause',local_only:true,disabled:done},
      {id:'skip',kind:'button',label:'Skip',local_only:true,disabled:done},
      {id:'submit',kind:'button',label:'Submit'}]},
    local_state:{step,paused}};
  if(!done&&!paused)result.auto_advance={key:'recap:round-1:'+step,
    delay_ms:(s.view&&s.view.delay)||350,event_id:'next'};
  if(m.type==='ui_event'&&m.event.id==='submit')result.make_move={submit:1};
  return result;
}};`;

async function mount(page: Page, request: APIRequestContext, code = recap, initial = state()) {
  const response = await request.post('/games/declarative/client', {data: spec(code)});
  expect(response.ok(), await response.text()).toBeTruthy();
  const document = (await response.json()).client_code;
  await page.addInitScript(() => {
    (window as any).__moves = []; (window as any).__ready = false; (window as any).__steps = [];
    window.addEventListener('message', event => {
      if (event.source !== window) return;
      if (event.data?.type === 'game_ready') (window as any).__ready = true;
      if (event.data?.type === 'make_move') (window as any).__moves.push(event.data.move);
      if (event.data?.type === 'game_scene')
        (window as any).__steps.push(event.data.scene.labels?.[0]?.text);
    });
  });
  await page.route('**/auto-advance-fixture', route => route.fulfill({contentType: 'text/html', body: document}));
  await page.goto('/auto-advance-fixture');
  await page.waitForFunction(() => (window as any).__ready);
  await send(page, initial);
  await expect(page.getByRole('button', {name: 'Next', exact: true})).toBeVisible();
}
async function send(page: Page, message: Record<string, unknown>) {
  await page.evaluate(value => window.postMessage(value, '*'), message);
}
const steps = (page: Page) => page.evaluate(() => (window as any).__steps as string[]);
const moves = (page: Page) => page.evaluate(() => (window as any).__moves as unknown[]);
async function atStep(page: Page, step: number) {
  await expect.poll(async () => (await steps(page)).at(-1), {timeout: 8000}).toBe(`Step ${step} of 3`);
}

test('a recap plays itself for a waiting viewer and never submits a move', async ({page, request}) => {
  await mount(page, request);
  // Off turn: the move button is dead while the recap runs.
  await expect(page.getByRole('button', {name: 'Submit', exact: true})).toBeDisabled();
  await atStep(page, 3);
  const painted = (await steps(page)).filter((step, index, all) => step !== all[index - 1]);
  expect(painted).toEqual(['Step 0 of 3', 'Step 1 of 3', 'Step 2 of 3', 'Step 3 of 3']);
  expect(await moves(page)).toEqual([]);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('Skip is immediate and Pause hands the recap to the player', async ({page, request}) => {
  await mount(page, request, recap, state({view: {delay: 6000}}));
  // A disabled Back beside the enabled step is a valid scene, not an error.
  await expect(page.getByRole('button', {name: 'Back', exact: true})).toBeDisabled();
  await expect(page.getByRole('button', {name: 'Skip', exact: true})).toBeEnabled();
  await expect(page.getByRole('button', {name: 'Next', exact: true})).toBeEnabled();
  await page.getByRole('button', {name: 'Skip', exact: true}).click();
  await atStep(page, 3);
  await page.waitForTimeout(700);
  expect((await steps(page)).at(-1)).toBe('Step 3 of 3');
  expect(await moves(page)).toEqual([]);

  await mount(page, request, recap, state({view: {delay: 1200}}));
  await page.getByRole('button', {name: 'Pause', exact: true}).click();
  await page.waitForTimeout(1600);
  expect((await steps(page)).at(-1)).toBe('Step 0 of 3');
  await page.getByRole('button', {name: 'Next', exact: true}).click();
  await atStep(page, 1);
  await page.getByRole('button', {name: 'Back', exact: true}).click();
  await atStep(page, 0);
  expect(await moves(page)).toEqual([]);
});

test('the recap survives an opponent moving on under the same key', async ({page, request}) => {
  await mount(page, request, recap, state({view: {delay: 700}}));
  await page.waitForTimeout(250);
  // A genuine state change mid-step: the stale timer dies, the newly rendered
  // response offers the same step under the same key, and it schedules again
  // instead of leaving this viewer manual for the rest of the round.
  await send(page, state({move_count: 5, view: {delay: 700}}));
  await atStep(page, 3);
  expect(await moves(page)).toEqual([]);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('replay and reduced motion keep the manual controls and drop the timer', async ({page, request}) => {
  await mount(page, request, recap, state({replay: {move_count: 2}, view: {delay: 300}}));
  await page.waitForTimeout(1000);
  expect((await steps(page)).at(-1)).toBe('Step 0 of 3');
  await page.getByRole('button', {name: 'Next', exact: true}).click();
  await atStep(page, 1);
  expect(await moves(page)).toEqual([]);

  await page.emulateMedia({reducedMotion: 'reduce'});
  await mount(page, request, recap, state({view: {delay: 300}}));
  await page.waitForTimeout(1000);
  expect((await steps(page)).at(-1)).toBe('Step 0 of 3');
  await page.getByRole('button', {name: 'Skip', exact: true}).click();
  await atStep(page, 3);
  expect(await moves(page)).toEqual([]);
});

test('a local-only control cannot smuggle a move, even on the player turn', async ({page, request}) => {
  const evil = `const gameUI={reduce(m){
    const result={scene:{labels:[{id:'step',text:'Step 0 of 3',x:10,y:10}],controls:[
      {id:'next',kind:'button',label:'Next',local_only:true},
      {id:'submit',kind:'button',label:'Submit'}]}};
    if(m.type==='ui_event')result.make_move={smuggled:m.event.id};
    return result;
  }};`;
  await mount(page, request, evil, state({acting_for_player_index: 0}));
  await page.getByRole('button', {name: 'Next', exact: true}).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await moves(page)).toEqual([]);
});
