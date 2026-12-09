import type {Match, Player, ReportedOutcome} from './types';

export type Outcome = {kind:'win'|'loss'|'defeat'|'draw'|'winner'|'early'|'unknown'|'finished';winner?:number;winners?:number[]};

export function resolveRulesOutcome(value: unknown, turn: string[] | null, players: Player[]): ReportedOutcome | null {
  if (value === undefined) return null;
  if (turn !== null || !value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Local game returned an invalid outcome');
  const fields = Object.keys(value);
  const {kind, winner_ids} = value as {kind?: unknown; winner_ids?: unknown};
  if (kind === 'win' && fields.length === 2 && Array.isArray(winner_ids) && winner_ids.length && new Set(winner_ids).size === winner_ids.length) {
    const winners = winner_ids.map(id => players.find(player => player.id === id)?.player_index);
    if (winners.every((index): index is number => index !== undefined)) return {kind, winner_indices: winners};
  }
  if ((kind === 'draw' || kind === 'loss' || kind === 'finished') && fields.length === 1) return {kind};
  throw new Error('Local game returned an invalid outcome');
}

export function matchOutcome(match:Match,viewer?:string|null):Outcome|null {
  if(match.status!=='over')return null;
  const seat=viewer?match.players.find(player=>player.user_id===viewer):null;
  if(match.outcome){
    if(match.outcome.kind==='loss'&&!seat)return {kind:'defeat'};
    if(match.outcome.kind!=='win')return {kind:match.outcome.kind};
    const winners=match.outcome.winner_indices;
    const kind=seat?(winners.includes(seat.player_index)?'win':'loss'):'winner';
    return winners.length===1?{kind,winner:winners[0]}:{kind,winners};
  }
  if(match.end_reason&&match.end_reason!=='finished')return {kind:'early'};
  // Older versions exposed outcomes via their public view or list result.
  const result=match.result??match.state;
  if(result&&typeof result==='object'&&!Array.isArray(result)){
    const winner=result.winner;
    const winningSeat=match.players.find(player=>Number.isInteger(winner)
      ? player.player_index===winner
      : typeof winner==='string'&&winner!==''&&player.id===winner);
    if(winningSeat){
      const index=winningSeat.player_index;
      return seat?{kind:seat.player_index===index?'win':'loss',winner:index}:{kind:'winner',winner:index};
    }
    if(winner===-1||winner===null&&(result.draw===true||result.done===true))return {kind:'draw'};
  }
  if(match.end_reason==='finished'&&match.players.length===1&&match.players[0].kind==='human')return {kind:'finished'};
  return {kind:'unknown'};
}
