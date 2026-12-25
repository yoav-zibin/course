import type {Match, MatchKind} from '../core/types';
import {copyText} from '../platform/i18n';

export function matchKind(match: Match): MatchKind {
  if (match.match_kind === 'computer' || match.match_kind === 'pass_and_play' || match.match_kind === 'multiplayer') return match.match_kind;
  if (match.localMode === 'pass') return 'pass_and_play';
  if (match.localMode === 'computer' || match.players.some(player => player.kind === 'computer')) return 'computer';
  return 'multiplayer';
}

export function isSinglePlayerMatch(match: Match): boolean { return matchKind(match) !== 'multiplayer'; }

export function practiceMatchLabel(match: Match): string | undefined {
  const kind = matchKind(match);
  if (kind === 'computer') return copyText('Against computers');
  if (kind !== 'pass_and_play') return undefined;
  const [player] = match.players;
  const solo = match.players.length === 1 && player?.kind === 'human' && !player.vacant
    && (match.target_player_count == null || match.target_player_count === 1);
  return solo ? copyText('Single player') : copyText('Pass and play');
}

export function singlePlayerMatches(cloud: Match[], device: Match[]): Match[] {
  const matches = new Map<string, Match>();
  for (const match of [...cloud, ...device]) if (isSinglePlayerMatch(match)) matches.set(match.id, match);
  return [...matches.values()].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
}

// Overlapping pages may include different snapshots of the same match.
// A lobby can start and a match can finish without changing the move count.
function preferSnapshot(next: Match, current: Match): boolean {
  if (next.status !== current.status) return next.status === 'over' || current.status === 'waiting_for_players';
  if (next.move_count !== current.move_count) return next.move_count > current.move_count;
  return (next.updated_at ?? '') >= (current.updated_at ?? '');
}

export function multiplayerMatches(cloud: Match[]): Match[] {
  const matches = new Map<string, Match>();
  for (const match of cloud) {
    if (isSinglePlayerMatch(match)) continue;
    const previous = matches.get(match.id);
    if (!previous || preferSnapshot(match, previous)) matches.set(match.id, match);
  }
  return [...matches.values()];
}

export type MatchSection = 'your-turn' | 'opponent-turn' | 'finished' | 'waiting';

export function matchSection(match: Match, identity: string): MatchSection {
  if (match.status === 'over') return 'finished';
  if (match.status === 'waiting_for_players') return 'waiting';
  const yourTurn = !match.matchmaking_paused && match.players.some(player => player.user_id === identity && player.active !== false &&
    match.turn_of_player_indices?.includes(player.player_index));
  return yourTurn ? 'your-turn' : 'opponent-turn';
}
