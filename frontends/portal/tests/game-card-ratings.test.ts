import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CARD_RATINGS_MAX_IDS, createRatingsBatcher, type CardRating} from '../src/core/game-card-ratings';

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

test('cards asking at the same time share one request, and answers are remembered', async () => {
  const calls: string[][] = [];
  const batcher = createRatingsBatcher(async ids => {
    calls.push(ids);
    return {a: {ratings: 25, percent_up: 92}};
  }, 5);
  let updates = 0;
  batcher.subscribe(() => { updates++; });
  for (const id of ['a', 'b', 'a', 'c']) batcher.request(id);
  assert.equal(batcher.get('a'), undefined);  // not known yet
  await wait(20);
  assert.deepEqual(calls, [['a', 'b', 'c']]);
  assert.deepEqual(batcher.get('a'), {ratings: 25, percent_up: 92});
  assert.equal(batcher.get('b'), null);  // fewer than 5 votes: no rating shown
  assert.equal(updates, 1);
  // Asking again (scrolling back to a card) doesn't fetch again.
  batcher.request('a');
  batcher.request('b');
  await wait(20);
  assert.equal(calls.length, 1);
});

test('more than 100 cards go out in requests of at most 100 ids', async () => {
  const sizes: number[] = [];
  const batcher = createRatingsBatcher(async ids => { sizes.push(ids.length); return {}; }, 5);
  for (let i = 0; i < 230; i++) batcher.request(`g${i}`);
  await wait(20);
  assert.deepEqual(sizes, [CARD_RATINGS_MAX_IDS, CARD_RATINGS_MAX_IDS, 30]);
});

test('a failed request stays quiet and can be retried later', async () => {
  let fail = true;
  const batcher = createRatingsBatcher(async () => {
    if (fail) throw new Error('offline');
    return {a: {ratings: 5, percent_up: 60}};
  }, 5);
  batcher.request('a');
  await wait(20);
  assert.equal(batcher.get('a'), undefined);
  fail = false;
  batcher.request('a');
  await wait(20);
  assert.deepEqual(batcher.get('a'), {ratings: 5, percent_up: 60});
});

test('a vote updates the card right away', () => {
  const batcher = createRatingsBatcher(async () => ({}), 5);
  let updates = 0;
  batcher.subscribe(() => { updates++; });
  const rating: CardRating = {ratings: 6, percent_up: 50};
  batcher.set('a', rating);
  assert.deepEqual(batcher.get('a'), rating);
  batcher.set('a', null);
  assert.equal(batcher.get('a'), null);
  assert.equal(updates, 2);
});
