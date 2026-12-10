// Game votes (👍 / 👎 after a match): what the server answers, when to ask, and the
// rating line players see. Kept free of React so it can be tested directly.

export type GameVoteValue = 'up' | 'down';

/** GET/PUT /games/{id}/vote. [ratings] and [percent_up] are null until 5 votes. */
export interface GameVote {
  game_id: string;
  my_vote: GameVoteValue | null;
  my_comment: string;
  ratings: number | null;
  percent_up: number | null;
}

export const GAME_VOTE_COMMENT_MAX = 500;

export interface VoteMatch {
  id: string;
  status: string;
  end_reason?: string | null;
  cloud_pending?: boolean;
  owner_user_id?: string;
  players: {kind?: string; user_id?: string | null; active?: boolean}[];
}

/** Whether to ask "Did you enjoy …?" at the end of [match]: a match the account
 * played that finished normally (not left or resigned) and is saved on the server
 * (a first vote names it), when the account hasn't rated the game yet. */
export function shouldAskForVote(match: VoteMatch, accountIds: (string | null | undefined)[], vote: GameVote | null): boolean {
  const ids = new Set(accountIds.filter(Boolean));
  if (!ids.size || match.status !== 'over' || match.end_reason !== 'finished' || match.cloud_pending) return false;
  const played = ids.has(match.owner_user_id) || match.players.some(player => player.kind === 'human' && ids.has(player.user_id));
  return played && vote !== null && vote.my_vote === null;
}

/** "92% 👍 · 25 ratings", or null before the game has 5 votes. [format] is copyText. */
export function ratingLabel(vote: Pick<GameVote, 'ratings' | 'percent_up'> | null | undefined,
  format: (source: string, params?: Record<string, any>) => string): string | null {
  if (!vote || vote.ratings == null || vote.percent_up == null) return null;
  return format('{percent}% 👍 · {count} ratings', {percent: vote.percent_up, count: vote.ratings});
}

/** The comment to send: trimmed and at most 500 characters. */
export function voteComment(text: string): string {
  return text.trim().slice(0, GAME_VOTE_COMMENT_MAX);
}
