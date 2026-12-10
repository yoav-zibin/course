import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import copy from '../src/platform/ui-copy.json';
import {ratingLabel, shouldAskForVote, voteComment, type GameVote} from '../src/core/game-vote';

const notVoted: GameVote = {game_id: 'g', my_vote: null, my_comment: '', ratings: null, percent_up: null};
const finished = {id: 'm1', status: 'over', end_reason: 'finished', owner_user_id: 'ann',
  players: [{kind: 'human', user_id: 'ann'}, {kind: 'computer', user_id: null}]};
const format = (source: string, params: Record<string, any> = {}) => source.replace(/\{(\w+)\}/g, (_, name) => String(params[name]));

test('the end-of-match card asks only after a finished match I played, before I rate the game', () => {
  assert.equal(shouldAskForVote(finished, ['ann'], notVoted), true);
  // A player who isn't the owner, e.g. the second player of an online match.
  assert.equal(shouldAskForVote({...finished, owner_user_id: 'bob', players: [{kind: 'human', user_id: 'bob'}, {kind: 'human', user_id: 'ann'}]}, ['ann'], notVoted), true);
  // Already rated: not again (the vote can be changed on the details page).
  assert.equal(shouldAskForVote(finished, ['ann'], {...notVoted, my_vote: 'up'}), false);
  assert.equal(shouldAskForVote(finished, ['ann'], {...notVoted, my_vote: 'down'}), false);
  // Not before the vote has loaded, nor for a match that was left, resigned or isn't over.
  assert.equal(shouldAskForVote(finished, ['ann'], null), false);
  assert.equal(shouldAskForVote({...finished, end_reason: 'player_left'}, ['ann'], notVoted), false);
  assert.equal(shouldAskForVote({...finished, status: 'ongoing', end_reason: null}, ['ann'], notVoted), false);
  // Waiting to sync to the server: a first vote has to name a saved match.
  assert.equal(shouldAskForVote({...finished, cloud_pending: true}, ['ann'], notVoted), false);
  // Watching someone else's match, or not logged in.
  assert.equal(shouldAskForVote({...finished, owner_user_id: 'bob', players: [{kind: 'human', user_id: 'bob'}]}, ['ann'], notVoted), false);
  assert.equal(shouldAskForVote(finished, [undefined, null], notVoted), false);
});

test('the rating shows from 5 votes as "92% 👍 · 25 ratings"', () => {
  assert.equal(ratingLabel({ratings: 25, percent_up: 92}, format), '92% 👍 · 25 ratings');
  assert.equal(ratingLabel({ratings: null, percent_up: null}, format), null);
  assert.equal(ratingLabel(null, format), null);
});

test('a comment is trimmed and at most 500 characters', () => {
  assert.equal(voteComment('  Too slow  '), 'Too slow');
  assert.equal(voteComment('x'.repeat(600)).length, 500);
});

test('every rating text is translated into all seven languages with the same placeholders', () => {
  const sources = readFileSync(join(__dirname, '../src/ui/GameVote.tsx'), 'utf8').match(/copyText\('([^']+)'/g)!
    .map(call => call.slice("copyText('".length, -1));
  sources.push('{percent}% 👍 · {count} ratings');
  const table = copy as Record<string, Record<string, string>>;
  for (const source of new Set(sources)) {
    const entry = table[source];
    assert.ok(entry, `missing translations for "${source}"`);
    assert.deepEqual(Object.keys(entry).sort(), ['ar', 'de', 'es', 'fr', 'hi', 'pt', 'zh']);
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) || []).sort();
    for (const translated of Object.values(entry)) assert.deepEqual(placeholders(translated), placeholders(source), source);
  }
  assert.ok(readdirSync(join(__dirname, '../src/ui')).includes('GameVote.tsx'));
});
