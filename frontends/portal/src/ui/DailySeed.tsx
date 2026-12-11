import React, {useEffect, useState} from 'react';
import {View} from 'react-native';
import {Button, Card, Choices, Copy, Dialog, Row, Title, colors} from './components';
import {useApp} from './context';
import {GameCover} from './GameCover';
import {copyText} from '../platform/i18n';
import type {Game, LocalMatch, Match} from '../core/types';

// Daily Seed: one game and one seed for everyone each day (midnight ET).
// The card reads GET /daily-seed/today; Play goes through
// actions.startDailySeedChallenge, which reserves the ranked attempt on
// the server and starts the local computer match under the reserved id
// and the day's seed. Results are recorded by the server only after the
// finished match syncs back and its play is replayed and verified.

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

  if (!p.account) {
    return <Card testID="daily-seed-card">
      <Copy small style={{fontWeight: '800', color: colors.accent}}>{copyText('DAILY SEED')}</Copy>
      <Title small>{copyText("Today's seeded challenge")}</Title>
      <Copy muted>{copyText('One game, one seed, everyone plays the same match against the computer. Log in to play your ranked attempt.')}</Copy>
      <Row><Button compact secondary onPress={openAccount}>{copyText('Log in')}</Button></Row>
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
  const game = findGame(p, today.game_id);
  const statusLine = today.status === 'ranked' && today.result
    ? copyText('You finished: {v0} · Rank #{v1}', {v0: resultLabel(today.result.kind), v1: today.result.rank ?? '—'})
    : today.status === 'started'
      ? copyText('Your ranked attempt is in progress — finish it today to make it count.')
      : copyText('Your first play today is ranked. Later plays are practice.');
  return <Card testID="daily-seed-card">
    <Row style={{justifyContent: 'space-between'}}>
      <Copy small style={{fontWeight: '800', color: colors.accent}}>{copyText('DAILY SEED')}</Copy>
      <Copy small muted>{today.date}</Copy>
    </Row>
    <Title small>{today.game_name}</Title>
    {game && <GameCover uri={game.cover_url ? new URL(game.cover_url, p.baseUrl).href : undefined} label={today.game_name}/>}
    <Copy muted>{copyText('Seed {v0} · Same setup for everyone today, against the computer.', {v0: today.seed})}</Copy>
    <Copy>{statusLine}</Copy>
    <Copy small muted>{copyText('Streak: {v0} day(s) · Best {v1} · Prizes: {v2} tokens split 30/20/10 to the top 3, paid at midnight ET.', {v0: today.streak.current, v1: today.streak.best, v2: today.prize_pool_tokens})}</Copy>
    <Row>
      <Button testID="daily-seed-play" disabled={!game} onPress={() => game && run(() => p.actions.startDailySeedChallenge(game))}>
        {today.status === 'ranked' ? copyText('Play again (practice)') : copyText('Play today’s challenge')}
      </Button>
      <Button secondary onPress={() => setBoardOpen(true)}>{copyText('Leaderboard')}</Button>
    </Row>
    {!game && <Copy small muted>{copyText('Loading the game…')}</Copy>}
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
