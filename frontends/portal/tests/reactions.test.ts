import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canSendReaction, cooldownRemainingMs, isReactionEmote, REACTION_COOLDOWN_MS, REACTION_DISPLAY_MS, REACTION_EMOTE_LABELS, REACTION_EMOTES, reactionSenderLabel, unseenReactions, type MatchReaction} from '../src/core/reactions';

test('only the character emote set is sendable, with a short cooldown between sends', () => {
  assert.deepEqual([...REACTION_EMOTES], ['laugh', 'cheer', 'wow', 'love', 'cool', 'gg']);
  assert.equal(isReactionEmote('laugh'), true);
  assert.equal(isReactionEmote('gg'), true);
  assert.equal(isReactionEmote('dance'), false);
  assert.equal(isReactionEmote('👍'), false);
  assert.equal(isReactionEmote(''), false);
  // Every emote has a short picker label, and no label is shared.
  assert.deepEqual(Object.keys(REACTION_EMOTE_LABELS).sort(), [...REACTION_EMOTES].sort());
  assert.equal(new Set(Object.values(REACTION_EMOTE_LABELS)).size, REACTION_EMOTES.length);
  assert.equal(Object.values(REACTION_EMOTE_LABELS).every(label => label.length > 0), true);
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
  const alice = {id: 'r1', sender_user_id: 'alice', sender_name: 'Alice', emote: 'cheer', created_at: '2026-12-11T14:00:00Z'} as MatchReaction;
  const bob = {...alice, id: 'r2', sender_user_id: 'bob', sender_name: 'Bob', emote: 'laugh'};
  const seen = new Set<string>();
  assert.deepEqual(unseenReactions([alice, bob], seen), [alice, bob]);
  seen.add('r1');
  assert.deepEqual(unseenReactions([alice, bob], seen), [bob]);
  assert.deepEqual(unseenReactions([alice, bob], new Set(['r1', 'r2'])), []);
  assert.equal(reactionSenderLabel(alice, 'alice'), 'You');
  assert.equal(reactionSenderLabel(alice, 'bob'), 'Alice');
  assert.equal(reactionSenderLabel(alice, null), 'Alice');
});
