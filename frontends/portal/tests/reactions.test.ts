import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canSendReaction, cooldownRemainingMs, isReactionEmoji, REACTION_COOLDOWN_MS, REACTION_DISPLAY_MS, REACTION_EMOJIS, reactionSenderLabel, unseenReactions, type MatchReaction} from '../src/core/reactions';

test('only the reaction set is sendable, with a short cooldown between sends', () => {
  assert.deepEqual([...REACTION_EMOJIS], ['👍', '👏', '😂', '🎉', '😮', '❤️']);
  assert.equal(isReactionEmoji('👍'), true);
  assert.equal(isReactionEmoji('💩'), false);
  assert.equal(isReactionEmoji(''), false);
  // A reaction stays on screen briefly; the cooldown is shorter than that
  // window, so a player can react again once the last one has faded.
  assert.equal(REACTION_DISPLAY_MS > REACTION_COOLDOWN_MS, true);
  assert.equal(canSendReaction(null), true);
  assert.equal(canSendReaction(1000, 1000 + REACTION_COOLDOWN_MS), true);
  assert.equal(canSendReaction(1000, 1000 + REACTION_COOLDOWN_MS - 1), false);
  assert.equal(cooldownRemainingMs(1000, 1000), REACTION_COOLDOWN_MS);
  assert.equal(cooldownRemainingMs(1000, 1000 + REACTION_COOLDOWN_MS), 0);
  assert.equal(cooldownRemainingMs(null), 0);
});

test('each incoming reaction is shown once, under the sender’s name', () => {
  const alice = {id: 'r1', sender_user_id: 'alice', sender_name: 'Alice', emoji: '👏', created_at: '2026-12-11T14:00:00Z'} as MatchReaction;
  const bob = {...alice, id: 'r2', sender_user_id: 'bob', sender_name: 'Bob', emoji: '😂'};
  const seen = new Set<string>();
  assert.deepEqual(unseenReactions([alice, bob], seen), [alice, bob]);
  seen.add('r1');
  assert.deepEqual(unseenReactions([alice, bob], seen), [bob]);
  assert.deepEqual(unseenReactions([alice, bob], new Set(['r1', 'r2'])), []);
  assert.equal(reactionSenderLabel(alice, 'alice'), 'You');
  assert.equal(reactionSenderLabel(alice, 'bob'), 'Alice');
  assert.equal(reactionSenderLabel(alice, null), 'Alice');
});
