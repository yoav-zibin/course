import {matchOutcome} from './results';
import type {Match} from './types';

// Finished multiplayer matches are the ones that built the caller's
// competitive record; single-player matches never accrue stats, so they
// stay out of the record page even though the Matches screen lists them.
export function finishedRecordMatches(matches: Match[]): Match[] {
  return matches
    .filter(match => match.status === 'over' && match.match_kind === 'multiplayer')
    .sort((a, b) => Date.parse(b.updated_at || b.created_at) - Date.parse(a.updated_at || a.created_at));
}

export type FormResult = 'win' | 'loss' | 'draw' | 'other';

// The caller's most recent finished multiplayer results, newest first.
// Anything that is not a clean win, loss or draw (an early end, a result
// the game did not report) still takes a slot, as a neutral mark.
export function recentForm(matches: Match[], viewerId: string | null | undefined, count = 5): FormResult[] {
  return finishedRecordMatches(matches).slice(0, count).map(match => {
    const outcome = matchOutcome(match, viewerId);
    if (outcome?.kind === 'win') return 'win';
    if (outcome?.kind === 'loss' || outcome?.kind === 'defeat') return 'loss';
    if (outcome?.kind === 'draw') return 'draw';
    return 'other';
  });
}
