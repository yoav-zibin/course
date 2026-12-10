// Game votes: finish a match against the computer, rate it 👍 on the end-of-match card,
// change to 👎 with a comment on the game's details page, and find the rating and the
// comment in the admin Ratings tab.
import fs from 'node:fs';
import path from 'node:path';
import {test, expect, type APIRequestContext, type Page} from '@playwright/test';
import {createGame, createUser, loginAdmin, loginAs} from './helpers';

const EVIDENCE = process.env.GAME_VOTES_EVIDENCE_DIR;
// Optional extra viewport for screenshots (e.g. "844x390" for an iPhone held sideways).
const VIEWPORT = /^\d+x\d+$/.test(process.env.GAME_VOTES_VIEWPORT || '')
  ? process.env.GAME_VOTES_VIEWPORT!.split('x').map(Number) : undefined;
const headers = (user: any) => ({'X-User-Id': user.id, 'X-User-Password': user.password});

async function shot(page: Page, name: string, project: string) {
  if (!EVIDENCE) return;
  fs.mkdirSync(EVIDENCE, {recursive: true});
  const size = VIEWPORT ? `-${VIEWPORT.join('x')}` : '';
  await page.screenshot({path: path.join(EVIDENCE, `votes-${name}-${project}${size}.png`)});
}

/** Two seeded players finish a tic-tac-toe match through the API (cells in order:
 * the first player completes the 2-4-6 diagonal), so both may vote. */
async function finishOnline(request: APIRequestContext, gameId: string, first: any, second: any): Promise<string> {
  const created = await request.post('/matches', {headers: headers(first), data: {game_id: gameId, target_player_count: 2}});
  expect(created.status(), await created.text()).toBe(201);
  const match = (await created.json()).id;
  const joined = await request.post(`/matches/${match}/join`, {headers: headers(second)});
  expect(joined.ok(), await joined.text()).toBeTruthy();
  for (let cell = 0; cell < 9; cell++) {
    const state = await (await request.get(`/matches/${match}`, {headers: headers(first)})).json();
    if (state.status === 'over') break;
    const mover = state.players.find((player: any) => player.player_index === state.turn_of_player_indices[0]);
    const who = mover.user_id === first.id ? first : second;
    const moved = await request.post(`/matches/${match}/moves`, {headers: headers(who), data: {move: {cell}, expected_move_count: state.move_count}});
    expect(moved.ok(), await moved.text()).toBeTruthy();
  }
  const ended = await (await request.get(`/matches/${match}`, {headers: headers(first)})).json();
  expect([ended.status, ended.end_reason]).toEqual(['over', 'finished']);
  return match;
}

test('rate a game after a match, change the vote on its details page, and see it in admin Ratings', async ({page, request}, info) => {
  test.setTimeout(240000);
  if (VIEWPORT) await page.setViewportSize({width: VIEWPORT[0], height: VIEWPORT[1]});
  // Readable names, as players would see them (the rows are found by id, so they
  // needn't be unique); one per project, since both projects share the test server.
  const phone = info.project.name === 'mobile';
  const name = phone ? 'Pocket Tic-Tac-Toe' : 'Sunset Tic-Tac-Toe';
  const gameId = await createGame(request, name);
  const player = await createUser(request, phone ? 'Leo' : 'Maya');
  await loginAs(page, player);
  await page.goto(`/portal#game=${gameId}`);

  // Play the computer until the match ends, always taking the first free cell.
  await page.getByTestId('play-computer').getByRole('button', {name: 'Play against the computer', exact: true}).click();
  const card = page.getByTestId('game-vote-card');
  const cells = page.getByTestId('game-stage').getByRole('button', {name: /^Cell \d$/});
  for (let turn = 0; turn < 9 && !(await card.isVisible()); turn++) {
    await expect.poll(async () => (await card.isVisible()) || (await cells.count()) > 0, {timeout: 30000}).toBe(true);
    if (await card.isVisible()) break;
    const before = await cells.count();
    await cells.first().click();
    await expect.poll(async () => (await card.isVisible()) || (await cells.count()) < before, {timeout: 30000}).toBe(true);
  }
  // The card asks once the finished match is saved; it leaves the result and Play again in view.
  await expect(card).toBeVisible({timeout: 30000});
  await expect(card).toContainText(`Did you enjoy ${name}?`);
  const playAgain = page.getByRole('button', {name: 'Play again', exact: true}).first();
  await expect(playAgain).toBeInViewport();
  const [cardBox, buttonBox] = [await card.boundingBox(), await playAgain.boundingBox()];
  expect(cardBox && buttonBox && (cardBox.y >= buttonBox.y + buttonBox.height - 1 || cardBox.y + cardBox.height <= buttonBox.y + 1)).toBeTruthy();
  await shot(page, 'end-card', info.project.name);
  await card.getByTestId('game-vote-up').click();
  await expect(card).toContainText(`Thanks for rating ${name}!`);
  await expect(card).toHaveCount(0, {timeout: 10000});
  const mine = async () => (await request.get(`/games/${gameId}/vote`, {headers: headers(player)})).json();
  expect((await mine()).my_vote).toBe('up');

  // Change the vote on the game's details page: 👎 with a comment.
  await page.goto(`/portal#game=${gameId}`);
  const rating = page.getByTestId('game-rating');
  await expect(rating).toContainText('You rated this 👍');
  await shot(page, 'details-change', info.project.name);
  await rating.getByTestId('game-vote-change').click();
  await rating.getByTestId('game-vote-down').click();
  const comment = rating.getByTestId('game-vote-comment');
  await expect(comment).toBeVisible();
  await comment.fill('The computer is too easy to beat.');
  await shot(page, 'comment-box', info.project.name);
  await rating.getByRole('button', {name: 'Send', exact: true}).click();
  await expect(rating).toContainText('You rated this 👎');
  expect(await mine()).toMatchObject({my_vote: 'down', my_comment: 'The computer is too easy to beat.'});

  // Four more players (two finished online matches) bring the game to 5 votes: 2 👍, 3 👎.
  const others = await Promise.all(['Ana', 'Ben', 'Chloe', 'Dev'].map(n => createUser(request, n)));
  const pairs = [[others[0], others[1]], [others[2], others[3]]];
  for (const [first, second] of pairs) {
    const match = await finishOnline(request, gameId, first, second);
    for (const [who, vote] of [[first, 'up'], [second, 'down']] as const) {
      const sent = await request.put(`/games/${gameId}/vote`, {headers: headers(who), data: {vote, match_id: match}});
      expect(sent.ok(), await sent.text()).toBeTruthy();
    }
  }
  // Players now see the rating on the details page.
  await page.reload();
  await expect(page.getByTestId('game-rating-label')).toHaveText('40% 👍 · 5 ratings');
  await shot(page, 'details-rating', info.project.name);

  // Admin Ratings: the game is listed with its counts, and its row opens the 👎 comments.
  await loginAdmin(page);
  await page.goto('/admin/ratings');
  const row = page.locator(`tr[data-game-id="${gameId}"]`);
  await expect(row).toContainText(name);
  await expect(row).toContainText('40%');
  await expect(row).toContainText('👍 2 · 👎 3');
  await row.getByRole('button', {name: '👎 comments'}).click();
  const comments = page.locator('tr.comments');
  await expect(comments).toContainText('The computer is too easy to beat.');
  await expect(comments).toContainText(player.display_name || 'Voter');
  await shot(page, 'admin-ratings', info.project.name);
});
