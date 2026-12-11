import React, {useEffect, useState} from 'react';
import {Image, ScrollView, StyleSheet, View} from 'react-native';
import {Button, Card, Choices, Copy, Notice, Row, Title} from './components';
import {useApp} from './context';
import {copyText} from '../platform/i18n';
import type {LeaderboardData, LeaderboardEntry} from '../core/feature-bundle';

// The leaderboard screen: global rankings, or the friends board (players the
// caller has played with or invited). Data comes from GET /leaderboard only.
export function Leaderboard() {
  const {p, openAccount} = useApp();
  const [scope, setScope] = useState<'global' | 'friends'>('global');
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    setData(null);
    setError('');
    (async () => {
      try {
        const result: LeaderboardData = await p.actions.request('GET', `/leaderboard?scope=${scope}`);
        if (current) setData(result);
      } catch (failure) {
        if (current) setError(failure instanceof Error ? failure.message : String(failure));
      }
    })();
    return () => {
      current = false;
    };
  }, [scope, p.baseUrl, p.account?.id]);

  const renderEntry = (entry: LeaderboardEntry, index: number) => {
    let picture = '';
    try {
      picture = entry.picture_url ? new URL(entry.picture_url, p.baseUrl).href : '';
    } catch {
      picture = '';
    }
    return <Card key={entry.user_id} testID={`leaderboard-entry-${entry.user_id}`} style={s.entry}>
      <Row>
        <Copy style={s.rank}>{index + 1}</Copy>
        {picture ? <Image source={{uri: picture}} accessibilityLabel={entry.display_name} style={s.picture}/> : <View style={s.picture}/>}
        <View style={{flex: 1, gap: 2}}>
          <Copy style={{fontWeight: '700'}}>{entry.display_name}</Copy>
          <Copy small muted>{copyText('{wins} wins · {losses} losses · {draws} draws', {wins: entry.wins, losses: entry.losses, draws: entry.draws})}</Copy>
        </View>
        <Copy small muted>{copyText('{tokens} tokens earned', {tokens: entry.tokens_earned})}</Copy>
      </Row>
    </Card>;
  };

  return <ScrollView contentContainerStyle={s.page}>
    <Title>{copyText('Leaderboard')}</Title>
    <Choices
      label={copyText('Leaderboard')}
      value={scope}
      options={[
        {value: 'global' as const, label: copyText('Global')},
        {value: 'friends' as const, label: copyText('Friends')},
      ]}
      onChange={value => setScope(value)}
    />
    {scope === 'friends' && !p.account
      ? <Card style={s.note}>
          <Copy muted>{copyText('Sign in to see the friends leaderboard.')}</Copy>
          <Button secondary onPress={openAccount}>{copyText('Log in')}</Button>
        </Card>
      : error
        ? <Notice error>{error}</Notice>
        : !data
          ? <Copy muted>{copyText('Loading…')}</Copy>
          : data.entries.length === 0
            ? <Copy muted>{copyText('No players yet. Play a match to appear here.')}</Copy>
            : data.entries.map(renderEntry)}
  </ScrollView>;
}

const s = StyleSheet.create({
  page: {padding: 16, gap: 14, width: '100%', maxWidth: 960, alignSelf: 'center'},
  note: {gap: 12},
  entry: {padding: 14},
  rank: {fontWeight: '800', minWidth: 28},
  picture: {width: 40, height: 40, borderRadius: 20, backgroundColor: '#26321c'},
});
