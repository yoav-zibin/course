import {expect, test} from '@playwright/test';
import {createGame, createUser, loginAs, uniqueName} from './helpers';

test('Random opponent plays and rematches in unshareable matches', async ({page, request}) => {
  const first = await createUser(request, uniqueName('First player'));
  const second = await createUser(request, uniqueName('Second player'));
  const gameId = await createGame(request, uniqueName('Random opponent game'));
  await loginAs(page, first);
  await page.goto(`/portal#game=${gameId}`);
  const waiting = page.waitForResponse(response =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/matches/random-opponent');
  await page.getByTestId('play-random').getByRole('button', {name: 'Random opponent', exact: true}).click();
  const queued = await waiting;
  expect(queued.ok(), await queued.text()).toBeTruthy();
  const lobby = await queued.json();
  await expect(page.getByText('Waiting for opponents', {exact: true})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Share link', exact: true})).toHaveCount(0);
  await expect(page.getByRole('button', {name: 'Start match', exact: true})).toHaveCount(0);
  await expect(page).toHaveURL(/\/portal#matches$/);

  const started = await request.post('/matches/random-opponent', {
    headers: {'X-User-Id': second.id, 'X-User-Password': second.password},
    data: {game_id: gameId, target_player_count: 2},
  });
  expect(started.ok(), await started.text()).toBeTruthy();
  expect(await started.json()).toMatchObject({id: lobby.id, status: 'ongoing', invite_code: null});
  await expect(page.getByText('Waiting for opponents', {exact: true})).toHaveCount(0);
  await expect(page.getByTestId('match-menu-button')).toBeVisible();
  await expect(page).toHaveURL(/\/portal#matches$/);

  for (const [index, cell] of [0, 3, 1, 4, 2].entries()) {
    const player = index % 2 ? first : second;
    const moved = await request.post(`/matches/${lobby.id}/moves`, {
      headers: {'X-User-Id': player.id, 'X-User-Password': player.password},
      data: {move: {cell}, expected_move_count: index},
    });
    expect(moved.ok(), await moved.text()).toBeTruthy();
  }
  const rematched = page.waitForResponse(response => response.request().method() === 'POST'
    && new URL(response.url()).pathname === `/matches/${lobby.id}/rematch`);
  const playAgain = page.getByTestId('finished-match-actions').getByRole('button', {name: 'Play again', exact: true});
  await playAgain.click();
  const response = await rematched;
  expect(response.ok(), await response.text()).toBeTruthy();
  const next = await response.json();
  expect(next).toMatchObject({status: 'ongoing', invite_code: null, random_opponent: true});
  expect(next.id).not.toBe(lobby.id);
  await expect(playAgain).toHaveCount(0);
  await expect(page).toHaveURL(/\/portal#matches$/);
  expect((await request.get(`/matches/${next.id}`)).status()).toBe(404);
});
