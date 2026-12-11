import React, {useContext, useEffect, useState} from 'react';
import {View} from 'react-native';
import {Button, Card, Choices, Copy, Dialog, Row, Title, colors} from './components';
import {CoversContext, GameCover} from './GameCover';
import {useApp} from './context';
import {copyText} from '../platform/i18n';
import type {Game, LocalMatch, Match} from '../core/types';

// Daily Seed: one game and one seed for everyone each day (midnight ET).
// The card reads GET /daily-seed/today; Play goes through
// actions.startDailySeedChallenge, which reserves the ranked attempt on
// the server and starts the local computer match under the reserved id
// and the day's seed. Results are recorded by the server only after the
// finished match syncs back and its play is replayed and verified.
//
// The card is deliberately compact, like DailyPanel: the catalog's game
// rows lazy-load within a small margin of the first screen, so a tall
// card on top would push the first row out of that margin on phones.
// The game's cover therefore appears as a small side thumbnail (the
// catalog cover art at 104x59), never as a full-width cover.

export interface DailySeedResult {
  kind: string; margin: number | null; moves: number;
  rank: number | null; prize_tokens: number;
}

export interface DailySeedToday {
  date: string; game_id: string; game_version: number; game_name: string;
  seed: number; prize_pool_tokens: number; prizes: number[];
  status: 'not_played' | 'started' | 'ranked';
  attempt_match_id: string | null;
  result: DailySeedResult | null;
  streak: {current: number; best: number};
}

export interface DailySeedBoard {
  date: string; game_id: string | null; game_name: string | null;
  finalized: boolean;
  entries: {
    rank: number; user_id: string; display_name: string; kind: string;
    margin: number | null; moves: number; prize_tokens: number;
    is_caller: boolean;
  }[];
}

function resultLabel(kind: string): string {
  if (kind === 'win') return copyText('Win');
  if (kind === 'draw') return copyText('Draw');
  return copyText('Loss');
}

function findGame(p: any, gameId: string): Game | undefined {
  return [p.games, p.popularGames, p.recentGames, p.savedGames, ...Object.values(p.categoryGames)]
    .map((games: Game[]) => games?.find(item => item.id === gameId))
    .find(Boolean);
}

export function DailySeedCard() {
  const {p, run, openAccount} = useApp();
  const covers = useContext(CoversContext);
  const [today, setToday] = useState<DailySeedToday | null>(null);
  const [error, setError] = useState('');
  const [boardOpen, setBoardOpen] = useState(false);
  const accountId = p.account?.id;

  useEffect(() => {
    let current = true;
    setToday(null);
    setError('');
    if (!accountId) return () => { current = false; };
    (async () => {
      try {
        const result: DailySeedToday = await p.actions.dailySeedToday();
        if (current) setToday(result);
      } catch (failure) {
        if (current) setError(failure instanceof Error ? failure.message : String(failure));
      }
    })();
    return () => { current = false; };
  }, [accountId, p.baseUrl, p.network]);

  // The game's cover art comes from the catalog data the portal already
  // holds (the today payload carries the game id, not image fields). Like
  // the catalog rows, the load is registered with the shared cover queue;
  // the card is at the top of the catalog, so its cover counts as visible.
  const todayGame = today ? findGame(p, today.game_id) : undefined;
  const coverUri = todayGame?.cover_url ? new URL(todayGame.cover_url, p.baseUrl).href : undefined;
  useEffect(() => {
    if (!covers || !coverUri) return undefined;
    const uri = coverUri;
    return covers.row('daily-seed', () => [{key: uri, visible: true,
      load: (signal: AbortSignal) => covers.load(uri, signal)}]);
  }, [covers, coverUri]);

  if (!p.account) {
    // A slim strip, not a full card: for signed-out visitors the catalog's
    // first game row must stay within its lazy-load margin (see the note
    // at the top of this file).
    return <Card testID="daily-seed-card" style={{padding: 14, gap: 8}}>
      <Row style={{justifyContent: 'space-between', flexWrap: 'nowrap'}}>
        <View style={{flex: 1, gap: 2}}>
          <Copy small style={{fontWeight: '800', color: colors.accent}}>{copyText('DAILY SEED')}</Copy>
          <Title small>{copyText("Today's seeded challenge")}</Title>
        </View>
        <Button compact secondary onPress={openAccount}>{copyText('Log in to play')}</Button>
      </Row>
    </Card>;
  }
  if (error && !today) {
    return <Card testID="daily-seed-card">
      <Copy small style={{fontWeight: '800', color: colors.accent}}>{copyText('DAILY SEED')}</Copy>
      <Copy style={{color: colors.error}}>{error}</Copy>
    </Card>;
  }
  if (!today) {
    return <Card testID="daily-seed-card">
      <Copy small style={{fontWeight: '800', color: colors.accent}}>{copyText('DAILY SEED')}</Copy>
      <Copy muted>{copyText('Loading today’s challenge…')}</Copy>
    </Card>;
  }
  const game = todayGame;
  const statusLine = today.status === 'ranked' && today.result
    ? copyText('You finished: {v0} · Rank #{v1} · Streak {v2}', {v0: resultLabel(today.result.kind), v1: today.result.rank ?? '—', v2: today.streak.current})
    : today.status === 'started'
      ? copyText('Ranked attempt in progress · Streak {v0} · Best {v1}', {v0: today.streak.current, v1: today.streak.best})
      : copyText('First play today is ranked · Streak {v0} · Best {v1}', {v0: today.streak.current, v1: today.streak.best});
  return <Card testID="daily-seed-card">
    <Row style={{justifyContent: 'space-between'}}>
      <Copy small style={{fontWeight: '800', color: colors.accent}}>{copyText('DAILY SEED')}</Copy>
      <Copy small muted>{today.date} · {copyText('Seed {v0}', {v0: today.seed})}</Copy>
    </Row>
    <Row style={{flexWrap: 'nowrap', gap: 12}}>
      <View style={{width: 104}}>
        {game
          ? <GameCover uri={coverUri} label={today.game_name} height={59}/>
          : <View style={{height: 59, borderRadius: 8, backgroundColor: colors.raised}}/>}
      </View>
      <View style={{flex: 1, gap: 2}}>
        <Title small>{today.game_name}</Title>
        <Copy small>{statusLine}</Copy>
        <Copy small muted>{copyText('{v0} tokens · 30/20/10', {v0: today.prize_pool_tokens})}</Copy>
      </View>
    </Row>
    <Row>
      <Button compact testID="daily-seed-play" disabled={!game} onPress={() => game && run(() => p.actions.startDailySeedChallenge(game))}>
        {today.status === 'ranked' ? copyText('Play again (practice)') : copyText('Play today’s challenge')}
      </Button>
      <Button compact secondary onPress={() => setBoardOpen(true)}>{copyText('Leaderboard')}</Button>
      {!game && <Copy small muted>{copyText('Loading the game…')}</Copy>}
    </Row>
    <DailySeedLeaderboardDialog visible={boardOpen} onClose={() => setBoardOpen(false)}/>
  </Card>;
}

export function DailySeedLeaderboardDialog({visible, onClose}: {visible: boolean; onClose: () => void}) {
  const {p} = useApp();
  const [day, setDay] = useState<'today' | 'yesterday'>('today');
  const [board, setBoard] = useState<DailySeedBoard | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    let current = true;
    setBoard(null);
    setError('');
    (async () => {
      try {
        const result: DailySeedBoard = await p.actions.dailySeedLeaderboard(day);
        if (current) setBoard(result);
      } catch (failure) {
        if (current) setError(failure instanceof Error ? failure.message : String(failure));
      }
    })();
    return () => { current = false; };
  }, [visible, day, p.account?.id]);

  return <Dialog visible={visible} title={copyText('Daily Seed leaderboard')} onClose={onClose}>
    <Choices label={copyText('Day')} value={day} options={[
      {value: 'today' as const, label: copyText('Today')},
      {value: 'yesterday' as const, label: copyText('Yesterday')},
    ]} onChange={value => setDay(value)}/>
    {error && <Copy style={{color: colors.error}}>{error}</Copy>}
    {!board && !error && <Copy muted>{copyText('Loading…')}</Copy>}
    {board && <>
      <Copy muted>{board.game_name
        ? copyText('{v0} · {v1}', {v0: board.game_name, v1: board.date})
        : board.date}
        {board.finalized ? copyText(' · Final — prizes paid') : ''}</Copy>
      <Copy small muted>{copyText('Ranked by result, then the game’s score, then fewest moves. The 60-token pool pays 30/20/10 to the top 3 at midnight ET; ties split.')}</Copy>
      {board.entries.length === 0 && <Copy muted>{copyText('No ranked results yet. Be the first to play today’s challenge.')}</Copy>}
      {board.entries.map(entry => (
        <View key={entry.user_id} style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
          <Copy style={{fontWeight: '800', minWidth: 34}}>#{entry.rank}</Copy>
          <Copy style={{flex: 1, fontWeight: entry.is_caller ? '800' : '400'}}>
            {entry.display_name}{entry.is_caller ? copyText(' (you)') : ''}
          </Copy>
          <Copy muted>{resultLabel(entry.kind)}</Copy>
          <Copy muted>{entry.margin === null ? '—' : entry.margin}</Copy>
          <Copy muted>{copyText('{v0} moves', {v0: entry.moves})}</Copy>
          {entry.prize_tokens > 0 && <Copy style={{color: colors.accent}}>+{entry.prize_tokens}</Copy>}
        </View>
      ))}
    </>}
  </Dialog>;
}

// The end-of-match line for a Daily Seed match: shown under the usual
// outcome on the match screen. A ranked result appears here once the
// finished match has synced and the server has verified the play.
export function DailySeedBanner({match}: {match: Match}) {
  const {p} = useApp();
  const marker = (match as LocalMatch).dailySeed;
  const [today, setToday] = useState<DailySeedToday | null>(null);

  useEffect(() => {
    if (!marker?.ranked || !p.account || match.status !== 'over') return;
    let current = true;
    p.actions.dailySeedToday()
      .then((value: DailySeedToday) => { if (current) setToday(value); })
      .catch(() => {});
    return () => { current = false; };
  }, [marker?.date, match.id, match.status, (match as any).pending]);

  if (!marker || match.status !== 'over') return null;
  if (!marker.ranked) {
    return <Copy testID="daily-seed-banner" small muted>{copyText('Daily Seed · practice attempt — today’s ranked play is already recorded.')}</Copy>;
  }
  const result = today && today.date === marker.date ? today.result : null;
  if (result) {
    return <Copy testID="daily-seed-banner" small style={{fontWeight: '700', color: colors.accent}}>
      {copyText('Daily Seed · {v0} · Rank #{v1}', {v0: resultLabel(result.kind), v1: result.rank ?? '—'})}
      {result.prize_tokens > 0 ? copyText(' · +{v0} tokens', {v0: result.prize_tokens}) : ''}
    </Copy>;
  }
  return <Copy testID="daily-seed-banner" small muted>{copyText('Daily Seed · your result counts once this match syncs and is verified.')}</Copy>;
}
