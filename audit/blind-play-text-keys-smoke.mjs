// CI-only native browser fixture. Route fulfils every document without external IO.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {gameTextKey, installGameTextKeys, onlineTextKeyAuthority, pressGameTextKey} from './blind-play-text-keys.mjs';

const origin = 'http://127.0.0.1:33001';
const binding = 'syntheticGameTextKeys';
const match = 'exact-match';
const accounts = new Map([[1, 'starter']]);
const authority = onlineTextKeyAuthority([1, 2], accounts);
const starter = {user_id: 'starter', player_index: 1, kind: 'human', active: true};
const guest = {user_id: 'guest', player_index: 0, kind: 'human', active: true};
const waiting = {id: match, owner_user_id: 'starter', target_player_count: 2, status: 'waiting_for_players',
  players: [starter], move_count: 0, turn_of_player_indices: null};
assert.equal(authority.allows(match, 1), false);
authority.observe(waiting, match, 1, 1);
assert.equal(authority.allows(match, 1), false);
accounts.set(2, 'guest');
const opened = {...waiting, players: [guest, starter], status: 'ongoing', turn_of_player_indices: [0]};
authority.observe(opened, match, 2, 2);
assert(authority.allows(match, 2));
assert.equal(authority.allows(match, 1), false);
const handoff = {...opened, move_count: 1, turn_of_player_indices: [1]};
authority.observe(handoff, match, 2, 3);
assert(authority.allows(match, 1));
assert.equal(authority.allows(match, 2), false);
assert.equal(authority.allows('other-match', 1), false);
assert.equal(authority.allows(match, 3), false);
authority.observe({...opened, id: 'other-match'}, match, 2, 4);
authority.observe({...opened, id: 'other-match'}, 'other-match', 2, 4);
authority.observe({...opened, move_count: 2}, match, 3, 4);
authority.observe(opened, match, 2, 2);
assert(authority.allows(match, 1));
assert.equal(authority.allows(match, 2), false);
authority.observe({...handoff, players: [guest, {...starter, active: false}]}, match, 2, 5);
assert.equal(authority.allows(match, 1), false);
assert.equal(authority.allows(match, 2), false);
authority.observe(handoff, match, 2, 6);
assert(authority.allows(match, 1));
authority.observe({...handoff, owner_user_id: 'guest'}, match, 2, 7);
assert.equal(authority.allows(match, 1), false);
authority.observe({...handoff, status: 'over'}, match, 2, 8);
assert.equal(authority.allows(match, 1), false);
const markup = `<input id="unrelated">
  <section data-testid="game-stage">
    <input id="game" type="text" autocomplete="on">
    <input id="auth" type="password">
    <input id="url" type="url">
    <input id="credential" autocomplete="username">
    <input id="readonly" readonly>
    <span aria-hidden="true"><input id="inert"></span>
    <div id="rich" contenteditable="true"></div>
  </section>
  <iframe src="/frame"></iframe>
  <script>history.replaceState({buildPlayMatchId: 'exact-match'}, '', location.href)</script>`;

const browser = await chromium.launch({args: ['--no-sandbox']});
try {
  const context = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true});
  await context.route('**/*', route => {
    const {origin: actual, pathname} = new URL(route.request().url());
    if (actual !== origin) return route.abort();
    return route.fulfill({contentType: 'text/html', body: pathname === '/frame' ? '<input id="frame">' : markup});
  });
  const page = await context.newPage();
  await page.addInitScript(installGameTextKeys, binding);
  await page.goto(origin + '/portal#match=' + match);
  const target = page.locator('#game');
  const identity = async () => ({
    frame: page.mainFrame(), url: page.url(), match,
    documentEpoch: await page.evaluate(() => performance.timeOrigin),
  });
  const press = async (key, pageIdentity = null) =>
    pressGameTextKey(page, binding, key, pageIdentity ?? await identity());

  assert(gameTextKey('A') && gameTextKey('Z') && gameTextKey('Backspace'));
  for (const key of ['a', 'AA', 'A\n', 'Control+A', 'F12', 'é', 'https://x', ['A'], null]) assert(!gameTextKey(key));
  await target.tap();
  assert(await press('A'));
  assert(await press('Z'));
  assert(await press('Backspace'));
  assert(await press('B'));
  assert.equal(await target.inputValue(), 'AB');
  for (const selector of ['#unrelated', '#auth', '#url', '#credential', '#readonly', '#inert']) {
    const field = page.locator(selector);
    await field.focus();
    assert.equal(await press('C'), false);
    assert.equal(await field.inputValue(), '');
  }
  await page.locator('#rich').focus();
  assert.equal(await press('C'), false);
  assert.equal(await page.locator('#rich').textContent(), '');
  await page.frameLocator('iframe').locator('#frame').focus();
  assert.equal(await press('C'), false);
  await target.focus();
  assert.equal(await press('C', {...await identity(), match: 'different-match'}), false);
  await page.evaluate(() => {
    // The painted field is still focused, but a real overlay owns its hit area.
    const field = document.querySelector('#game');
    const bounds = field.getBoundingClientRect();
    const cover = document.createElement('div');
    cover.id = 'cover';
    Object.assign(cover.style, {position:'fixed', left:`${bounds.x}px`, top:`${bounds.y}px`,
      width:`${bounds.width}px`, height:`${bounds.height}px`});
    document.body.append(cover);
  });
  assert.equal(await press('C'), false);
  await page.locator('#cover').evaluate(cover => cover.remove());
  await target.evaluate(field => { field.disabled = true; });
  assert.equal(await press('C'), false);
  await target.evaluate(field => { field.disabled = false; });
  await target.focus();

  // Race between host authorization and physical delivery in the same document.
  const actualPress = page.keyboard.press.bind(page.keyboard);
  page.keyboard.press = async key => {
    await page.locator('#auth').focus();
    await actualPress(key);
  };
  assert.equal(await press('C'), false);
  assert.equal(await page.locator('#auth').inputValue(), '');
  await target.focus();
  page.keyboard.press = async key => {
    await page.frameLocator('iframe').locator('#frame').focus();
    await actualPress(key);
  };
  assert.equal(await press('C'), false);
  assert.equal(await page.frameLocator('iframe').locator('#frame').inputValue(), '');
  await target.focus();

  // New document has a clean default-deny guard, even with the same route.
  const stale = await identity();
  page.keyboard.press = async key => {
    await page.reload();
    await page.locator('#unrelated').focus();
    await actualPress(key);
  };
  assert.equal(await press('C', stale), false);
  assert.equal(await page.locator('#unrelated').inputValue(), '');
  page.keyboard.press = actualPress;
  await target.focus();
  assert.equal(await press('C', stale), false);
  assert.equal(await target.inputValue(), '');
  assert(await press('C'));
  assert.equal(await target.inputValue(), 'C');
} finally {
  await browser.close();
}
