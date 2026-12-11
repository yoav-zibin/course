import React, {useEffect, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {Button, Copy, Row, Title, colors} from './components';
import {useApp} from './context';
import {copyText} from '../platform/i18n';
import type {DailyPanelData} from '../core/feature-bundle';

// The daily panel lives on the home catalog. It only reads GET
// /me/daily-panel: the endpoint reports the streak, the challenges and the
// grant state (can_claim). This panel never claims anything itself. The box
// has fixed geometry and is resident in every state: signed out, loading,
// error and loaded content all swap inside the same frame.
export const DAILY_PANEL_HEIGHT = 196;

export function DailyPanel() {
  const {p, openAccount} = useApp();
  const [panel, setPanel] = useState<DailyPanelData | null>(null);
  const [error, setError] = useState('');
  const accountId = p.account?.id;

  useEffect(() => {
    let current = true;
    setPanel(null);
    setError('');
    if (!accountId) return () => {
      current = false;
    };
    (async () => {
      try {
        const result: DailyPanelData = await p.actions.dailyPanel();
        if (current) setPanel(result);
      } catch (failure) {
        if (current) setError(failure instanceof Error ? failure.message : String(failure));
      }
    })();
    return () => {
      current = false;
    };
  }, [accountId, p.baseUrl, p.network]);

  let content: React.ReactNode;
  if (!p.account) {
    content = <>
      <Copy muted>{copyText('Log in to see your streak, daily challenges and token grant.')}</Copy>
      <Row><Button compact secondary onPress={openAccount}>{copyText('Log in')}</Button></Row>
    </>;
  } else if (error && !p.network) {
    content = <Copy muted>{copyText('Offline')}</Copy>;
  } else if (error) {
    content = <Copy style={{color: colors.error}}>{error}</Copy>;
  } else if (!panel) {
    content = <Copy muted>{copyText('Loading…')}</Copy>;
  } else {
    content = <>
      <Row>
        <Copy small>{copyText('Day streak: {count}', {count: panel.streak.count})}</Copy>
        <Copy small muted>{copyText('Best streak: {best}', {best: panel.streak.best})}</Copy>
        <Copy small muted>{copyText('{tokens} tokens', {tokens: panel.token_balance})}</Copy>
      </Row>
      <Copy small muted>{panel.daily_grant.can_claim
        ? copyText('Daily grant ready: {amount} tokens', {amount: panel.daily_grant.amount})
        : copyText('Daily grant of {amount} tokens is not available right now', {amount: panel.daily_grant.amount})}</Copy>
      <View style={s.challenges}>
        {panel.challenges.map(challenge => <View key={challenge.id} style={s.challenge}>
          <Copy small style={{fontWeight: '600'}}>{challenge.name}</Copy>
          <Copy small muted>{copyText('{progress} of {target}', {progress: challenge.progress, target: challenge.target})}</Copy>
          <Copy small muted>{challenge.completed ? copyText('Completed') : copyText('{reward} tokens', {reward: challenge.reward})}</Copy>
        </View>)}
      </View>
    </>;
  }

  return <View testID="daily-panel" style={s.panel}>
    <Title small>{copyText('Your day')}</Title>
    {content}
  </View>;
}

const s = StyleSheet.create({
  panel: {height: DAILY_PANEL_HEIGHT, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 16, gap: 8},
  challenges: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  challenge: {flexBasis: 150, flexGrow: 1, gap: 2},
});
