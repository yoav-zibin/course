import React, {useEffect, useState} from 'react';
import {Image, Pressable, StyleSheet, View} from 'react-native';
import {Button, Card, Copy, Notice, Row, Title, colors} from './components';
import {useApp} from './context';
import {copyText} from '../platform/i18n';
import type {AvatarPanelData} from '../core/feature-bundle';

// Keep the number of mounted images bounded when browsing the full catalog.
const PAGE_SIZE = 48;

// The avatar picker: GET /me/avatar lists the catalog with ownership and the
// current choice; POST /me/avatar persists an owned choice on the account.
export function AvatarPicker() {
  const {p, run} = useApp();
  const [panel, setPanel] = useState<AvatarPanelData | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [page, setPage] = useState(0);
  const accountId = p.account?.id;

  const load = async () => {
    const result: AvatarPanelData = await p.actions.request('GET', '/me/avatar');
    setPanel(result);
  };

  useEffect(() => {
    let current = true;
    setPanel(null);
    setError('');
    setNote('');
    setPage(0);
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

  const catalog = panel?.catalog ?? [];
  const avatars = [
    ...catalog.filter(entry => entry.selected),
    ...catalog.filter(entry => !entry.selected && entry.owned),
    ...catalog.filter(entry => !entry.selected && !entry.owned),
  ];
  const lastPage = Math.max(0, Math.ceil(avatars.length / PAGE_SIZE) - 1);
  const currentPage = Math.min(page, lastPage);
  const visibleAvatars = avatars.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  return <Card testID="avatar-picker" style={s.card}>
    <Title small>{copyText('Profile picture')}</Title>
    <Copy small muted>{copyText('Choose a picture you own. Buy more pictures in the store.')}</Copy>
    {error ? <Notice error>{error}</Notice> : null}
    {note ? <Copy small muted>{note}</Copy> : null}
    {!panel && !error ? <Copy muted>{copyText('Loading…')}</Copy> : null}
    {panel ? <View style={s.grid}>
      {visibleAvatars.map(entry => <Pressable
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
    {lastPage > 0 ? <Row>
      <Button secondary compact disabled={currentPage === 0} onPress={() => setPage(currentPage - 1)}>
        {copyText('Previous page')}
      </Button>
      <Button secondary compact disabled={currentPage === lastPage} onPress={() => setPage(currentPage + 1)}>
        {copyText('Next page')}
      </Button>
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
