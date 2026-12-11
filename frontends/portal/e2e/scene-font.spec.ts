import {test, expect, type Page, type APIRequestContext} from '@playwright/test';

/* Shared-platform fixture, not any one game: one scene carrying every kind
 * of text the renderer draws, mounted with and without the font opt-in. */
const code = `const gameUI={reduce(){return {scene:{
  pieces:[
    {id:'word',type:'word',board:'board',position:{x:80,y:60},text:'Headline',actions:[]},
    {id:'card',type:'card',board:'board',position:{x:180,y:70},text:'7',actions:[]},
    {id:'counter',type:'counter',board:'board',position:{x:260,y:70},text:'12',actions:[]}],
  labels:[{id:'caption',text:'A quiet caption',x:10,y:160}],
  controls:[
    {id:'next',kind:'button',label:'Next',local_only:true},
    {id:'mode',kind:'choice',label:'Mode',value:'a',local_only:true,
     options:[{value:'a',label:'Cosy'},{value:'b',label:'Spicy'}]}]}}}};`;
const spec = (extra: Record<string, unknown> = {}) => ({format: 'buildplay-ui', version: 1,
  viewport: {width: 340, height: 220},
  boards: [{id: 'board', kind: 'zone', x: 0, y: 0, width: 340, height: 220}],
  piece_types: {word: {shape: 'text', width: 140, height: 40, font_size: 24},
    card: {shape: 'card', width: 56, height: 78}, counter: {shape: 'counter', width: 52, height: 52}},
  motion: {move_ms: 0}, ui_code: code, ...extra});

async function mount(page: Page, request: APIRequestContext, extra: Record<string, unknown>) {
  const response = await request.post('/games/declarative/client', {data: spec(extra)});
  expect(response.ok(), await response.text()).toBeTruthy();
  const document = (await response.json()).client_code;
  await page.addInitScript(() => {
    (window as any).__ready = false;
    window.addEventListener('message', event => {
      if (event.data?.type === 'game_ready') (window as any).__ready = true;
    });
  });
  await page.route('**/scene-font-fixture', route =>
    route.fulfill({contentType: 'text/html', body: document}));
  await page.goto('/scene-font-fixture');
  await page.waitForFunction(() => (window as any).__ready);
  await page.evaluate(() => window.postMessage({type: 'state_changed', status: 'ongoing',
    move_count: 0, my_player_index: 0, acting_for_player_index: null, view: {}}, '*'));
  await expect(page.getByText('Headline')).toBeVisible();
}
/** The font-family actually in force on the element drawing this text. */
const familyOf = (page: Page, text: string) => page.evaluate(wanted => {
  const found = [...document.querySelectorAll('text, div, span, input')]
    .filter(node => node.textContent?.trim() === wanted)
    .sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length)[0];
  return found ? getComputedStyle(found).fontFamily : null;
}, text);

test('a rounded game draws labels, pieces and controls in the rounded stack', async ({page, request}) => {
  await mount(page, request, {font: {family: 'rounded'}});
  for (const text of ['Headline', '7', '12', 'A quiet caption', 'Next', 'Mode', '✓ Cosy'])
    expect(await familyOf(page, text), text).toContain('ui-rounded');
});

test('a game that does not opt in keeps the default face exactly', async ({page, request}) => {
  await mount(page, request, {});
  for (const text of ['Headline', '7', '12', 'A quiet caption', 'Next'])
    expect(await familyOf(page, text), text).not.toContain('ui-rounded');
  // No font-family is set on the scene text at all, as before the feature.
  const styled = await page.evaluate(() => [...document.querySelectorAll('svg text')]
    .filter(node => (node as SVGElement).style.fontFamily).length);
  expect(styled).toBe(0);
});
