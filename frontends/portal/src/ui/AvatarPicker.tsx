import React, {useEffect, useState} from 'react';
import {Image, Pressable, StyleSheet, View} from 'react-native';
import {Button, Card, Copy, Notice, Row, Title, colors} from './components';
import {useApp} from './context';
import {copyText} from '../platform/i18n';
import type {AvatarPanelData} from '../core/feature-bundle';

// The avatar picker: GET /me/avatar lists the catalog with ownership and the
// current choice; POST /me/avatar persists an owned choice on the account.
// The catalog holds every generated avatar (about a thousand entries), so the
// grid renders one page at a time: mounting a thousand images inside the
// account dialog makes the whole dialog sluggish and breaks page capture.
// The current picture always leads the first page, and Show more reveals the
// rest, so every catalog entry stays reachable.
const AVATAR_PAGE_SIZE = 48;

export function AvatarPicker() {
  const {p, run} = useApp();
  const [panel, setPanel] = useState<AvatarPanelData | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [expanded, setExpanded] = useState(false);
  const accountId = p.account?.id;

  const load = async () => {
    const result: AvatarPanelData = await p.actions.request('GET', '/me/avatar');
    setPanel(result);
  };

  useEffect(() => {
    let current = true;
    setPanel(null);
    setError('');
    setExpanded(false);
    if (!accountId) return () => {
      current = false;
    };
    (async () => {
      try {
        const result: AvatarPanelData = await p.actions.request('GET', '/me/avatar');
        if (current) setPanel(result);
      } catch (failure) {
        if (current) setError(failure instanceof Error ? failure.message : String(failure));
      }
    })();
    return () => {
      current = false;
    };
  }, [accountId, p.baseUrl]);

  if (!p.account) return null;

  const choose = (pictureUrl: string, owned: boolean) => {
    if (!owned) {
      setNote(copyText('Locked. Buy it in the store first.'));
      return;
    }
    setNote('');
    void run(async () => {
      await p.actions.request('POST', '/me/avatar', {picture_url: pictureUrl});
      await load();
      await p.actions.refreshProfile();
    });
  };

  const absolute = (path: string): string => {
    try {
      return path ? new URL(path, p.baseUrl).href : '';
    } catch {
      return '';
    }
  };

  const entries = panel
    ? [...panel.catalog.filter(entry => entry.selected), ...panel.catalog.filter(entry => !entry.selected)]
    : [];
  const visibleEntries = expanded ? entries : entries.slice(0, AVATAR_PAGE_SIZE);

  return <Card testID="avatar-picker" style={s.card}>
    <Title small>{copyText('Profile picture')}</Title>
    <Copy small muted>{copyText('Choose a picture you own. Buy more pictures in the store.')}</Copy>
    {error ? <Notice error>{error}</Notice> : null}
    {note ? <Copy small muted>{note}</Copy> : null}
    {!panel && !error ? <Copy muted>{copyText('Loading…')}</Copy> : null}
    {panel ? <View style={s.grid}>
      {visibleEntries.map(entry => <Pressable
        key={entry.picture_url}
        testID={`avatar-choice-${entry.picture_url}`}
        accessibilityRole="button"
        accessibilityLabel={entry.selected ? copyText('Current picture') : copyText('Profile picture')}
        accessibilityState={{selected: entry.selected, disabled: !entry.owned}}
        onPress={() => choose(entry.picture_url, entry.owned)}
        style={[s.choice, entry.selected && s.selected, !entry.owned && s.locked]}>
        <Image source={{uri: absolute(entry.picture_url)}} style={s.picture}/>
      </Pressable>)}
    </View> : null}
    {panel && entries.length > AVATAR_PAGE_SIZE ? <Row>
      <Button compact secondary onPress={() => setExpanded(!expanded)}>{expanded ? copyText('Show less') : copyText('Show more')}</Button>
    </Row> : null}
  </Card>;
}

const s = StyleSheet.create({
  card: {gap: 12},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  choice: {width: 60, height: 60, borderRadius: 30, borderWidth: 3, borderColor: 'transparent', overflow: 'hidden'},
  selected: {borderColor: colors.accent},
  locked: {opacity: 0.35},
  picture: {width: '100%', height: '100%', backgroundColor: '#26321c'},
});
