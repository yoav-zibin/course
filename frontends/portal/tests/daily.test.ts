import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canBuyFreeze, canRevive, missionLabel, standing, type DailyStatus, type Leaderboard} from '../src/core/daily';

const format = (source: string, params: Record<string, any> = {}) => source.replace(/\{(\w+)\}/g, (all, name) => String(params[name] ?? all));
const daily: DailyStatus = {day: '2026-12-10', streak: 0, best_streak: 0, counted_today: false, freezes: 0, max_freezes: 2,
  freeze_price: 10, lost_streak: 0, revive_until: null, revive_price: 30, missions: [], token_balance: 10, rewards_eligible: true};

test('streak purchases need the tokens, room for a freeze and a streak to revive', () => {
  assert.equal(canBuyFreeze(daily), true);
  assert.equal(canBuyFreeze({...daily, token_balance: 9}), false);
  assert.equal(canBuyFreeze({...daily, freezes: 2}), false);
  assert.equal(canRevive({...daily, token_balance: 100}), false);
  assert.equal(canRevive({...daily, lost_streak: 4, token_balance: 30}), true);
  assert.equal(canRevive({...daily, lost_streak: 4}), false);
});

test('missions and leaderboard standing are worded from the server answer', () => {
  assert.equal(missionLabel({id: 'moves', target: 5}, format), 'Make 5 moves');
  const board: Leaderboard = {game_id: 'g', placement_matches: 5, entries: [], you: {rank: null, rating: 1516, matches: 3}};
  assert.equal(standing(board, format), 'Play 2 more rated matches to be ranked.');
  assert.equal(standing({...board, you: {rank: 4, rating: 1600, matches: 9}}, format), 'You are ranked #4.');
  assert.equal(standing({...board, you: null}, format), null);
});
