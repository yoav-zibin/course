// In-match reactions: quick emoji a player sends during a match. The server
// keeps each reaction for a few seconds and the match poll delivers it; the
// client shows it once and drops it. Nothing is stored in match history.

export const REACTION_EMOJIS = ['👍', '👏', '😂', '🎉', '😮', '❤️'] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

/** How long the picker stays disabled after a send, so one player cannot
 * flood the match. The server enforces the same cooldown. */
export const REACTION_COOLDOWN_MS = 3000;
/** How long an incoming reaction stays on screen. */
export const REACTION_DISPLAY_MS = 4000;

export interface MatchReaction {
  id: string;
  sender_user_id: string;
  sender_name: string;
  emoji: string;
  created_at: string;
}

export const isReactionEmoji = (value: string): value is ReactionEmoji =>
  (REACTION_EMOJIS as readonly string[]).includes(value);

export const canSendReaction = (lastSentAt: number | null, now: number = Date.now()): boolean =>
  lastSentAt === null || now - lastSentAt >= REACTION_COOLDOWN_MS;

export const cooldownRemainingMs = (lastSentAt: number | null, now: number = Date.now()): number =>
  lastSentAt === null ? 0 : Math.max(0, REACTION_COOLDOWN_MS - (now - lastSentAt));

/** Reactions the client has not shown yet, in arrival order. */
export const unseenReactions = (
  reactions: readonly MatchReaction[],
  seenIds: ReadonlySet<string>,
): MatchReaction[] => reactions.filter(reaction => !seenIds.has(reaction.id));

export const reactionSenderLabel = (reaction: MatchReaction, ownUserId: string | null): string =>
  reaction.sender_user_id === ownUserId ? 'You' : reaction.sender_name;
