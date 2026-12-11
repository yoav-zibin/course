import React, {useEffect, useState} from 'react';
import {Image, ScrollView, StyleSheet, Text, View} from 'react-native';
import {Button, Card, Copy, Notice, Title, colors, usePendingAction} from './components';
import {useApp} from './context';
import {copyText,t} from '../platform/i18n';
import {CosmeticFrame} from './CosmeticFrame';
import {ApiError} from '../core/api';
import {reportClientIssue} from '../core/reporting';
import {requestId} from '../core/random-id';
import {storePurchaseBody, type StoreCatalogData, type StoreCatalogItem} from '../core/feature-bundle';

// The token store: spend tokens on frames, name colors and profile pictures, then
// wear them. The server decides what is bought and worn; this screen shows the answers.
type Kind = 'frame' | 'name_color' | 'avatar';
type Cosmetic = {id: string; kind: Kind; name: string; price: number; color: string; picture: string};
type Wallet = {token_balance: number; owned_cosmetic_ids: string[]; equipped_cosmetic_ids: string[]};
type Profile = {display_name: string; picture_url: string; frame: string; name_color: string};

const SECTIONS: [Kind, string, string][] = [
  ['frame', 'ui.store.kind_frame', 'Frames'],
  ['name_color', 'ui.store.kind_name_color', 'Name colors'],
  ['avatar', 'ui.store.kind_avatar', 'Profile pictures'],
];

function absolute(path: string, base: string): string {
  try {
    return path ? new URL(path, base).href : '';
  } catch {
    return '';
  }
}

export function Store() {
  const {p, run, openAccount} = useApp();
  const account = p.account;
  const me = account?.canonical_user_id || account?.id;
  const scope = JSON.stringify([p.baseUrl, account?.id, me]);
  const [catalog, setCatalog] = useState<Cosmetic[]>([]);
  const [loadedWallet, setWallet] = useState<{scope: string; value: Wallet | null} | null>(null);
  const wallet = loadedWallet?.scope === scope ? loadedWallet.value : null;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const {pending, perform} = usePendingAction();
  const [loadedV1Catalog, setV1Catalog] = useState<{scope: string; value: StoreCatalogData | null} | null>(null);
  const v1Catalog = loadedV1Catalog?.scope === scope ? loadedV1Catalog.value : null;

  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const items: Cosmetic[] = await p.actions.request('GET', '/store/cosmetics');
        const [owned, record] = me
          ? await Promise.all([p.actions.request('GET', '/users/me/store'), p.actions.request('GET', `/users/${encodeURIComponent(me)}`)])
          : [null, null];
        if (!current) return;
        setCatalog(items);
        setWallet({scope, value: owned});
        setProfile(record);
        setError('');
        if (me) {
          try {
            const v1: StoreCatalogData = await p.actions.request('GET', '/store/catalog');
            if (current) setV1Catalog({scope, value: v1});
          } catch {
            if (current) setV1Catalog({scope, value: null});
          }
        }
      } catch (failure) {
        if (current) setError(failure instanceof Error ? failure.message : String(failure));
      }
    })();
    return () => {
      current = false;
    };
  }, [me, p.baseUrl, scope]);

  // Buy, wear or take off. The profile is reloaded too, so the preview shows the change.
  // The header's account picture follows the worn avatar, so the portal profile is refreshed.
  const change = (method: 'POST' | 'PUT' | 'DELETE', {id, price}: Cosmetic) => perform(() => run(async () => {
    if (!wallet || (method === 'POST' && (wallet.token_balance < price || wallet.owned_cosmetic_ids.includes(id)))) return;
    const path = method === 'POST' ? `/users/me/cosmetics/${id}` : `/users/me/equipped/${id}`;
    let next: Wallet;
    try {
      next = await p.actions.request(method, path);
    } catch (failure) {
      if (!(method === 'POST' && failure instanceof ApiError && failure.status === 409)) throw failure;
      try {
        const current: Wallet = await p.actions.request('GET', '/users/me/store');
        setWallet({scope, value: current});
        if (current.owned_cosmetic_ids.includes(id) || current.token_balance < price) return;
        throw failure;
      } catch (unresolved) {
        reportClientIssue('http_error', `HTTP 409 POST ${path} (could not reconcile the Store wallet)`);
        throw unresolved;
      }
    }
    setWallet({scope, value: next});
    if (me) setProfile(await p.actions.request('GET', `/users/${encodeURIComponent(me)}`));
    await p.actions.refreshProfile();
  }));

  // StoreOut has no avatar ownership field. Refresh the catalog after a
  // purchase or conflict so the button reflects current ownership.
  const buyV1 = (item: StoreCatalogItem) => perform(() => run(async () => {
    if (!wallet || item.owned || wallet.token_balance < item.price) return;
    const path = '/store/purchase';
    let conflict: ApiError | undefined;
    try {
      const next: Wallet = await p.actions.request('POST', path, storePurchaseBody(item.id, requestId()));
      setWallet({scope, value: next});
    } catch (failure) {
      if (!(failure instanceof ApiError && failure.status === 409)) throw failure;
      conflict = failure;
    }
    try {
      const catalog: StoreCatalogData = await p.actions.request('GET', '/store/catalog');
      setV1Catalog({scope, value: catalog});
      if (conflict) {
        const current: Wallet = await p.actions.request('GET', '/users/me/store');
        setWallet({scope, value: current});
        const currentItem = catalog.items.find(candidate => candidate.id === item.id);
        if (!currentItem || (!currentItem.owned && current.token_balance >= currentItem.price)) throw conflict;
      }
    } catch (failure) {
      if (conflict) reportClientIssue('http_error', 'HTTP 409 POST /store/purchase (could not reconcile the Store wallet)');
      throw failure;
    }
    await p.actions.refreshProfile();
  }));

  if (!account) {
    return <View style={s.panel}>
      <Title>{t('ui.nav.store', {}, 'Store')}</Title>
      <Copy muted>{t('ui.store.login_note', {}, 'Log in to spend your tokens.')}</Copy>
      <Button secondary onPress={openAccount}>{copyText('Log in')}</Button>
    </View>;
  }

  const owned = new Set(wallet?.owned_cosmetic_ids ?? []);
  const worn = new Set(wallet?.equipped_cosmetic_ids ?? []);
  const frame = catalog.find(item => item.kind === 'frame' && worn.has(item.id));
  const nameColor = catalog.find(item => item.kind === 'name_color' && worn.has(item.id));
  const picture = absolute(profile?.picture_url ?? account.picture_url ?? '', p.baseUrl);
  const balance = wallet?.token_balance;

  const renderSample = (item: Cosmetic) => {
    if (item.kind === 'frame') return <CosmeticFrame id={item.id} size={56}/>;
    if (item.kind === 'name_color') return <Text style={[s.colorSample, {color: item.color}]}>Aa</Text>;
    return <Image source={{uri: absolute(item.picture, p.baseUrl)}} accessibilityLabel={item.name} style={s.picture}/>;
  };

  const renderItem = (item: Cosmetic) => {
    const isOwned = owned.has(item.id);
    const isWorn = worn.has(item.id);
    const canAfford = balance !== undefined && balance >= item.price;
    const status = isWorn
      ? t('ui.store.worn', {}, 'Wearing')
      : isOwned
        ? t('ui.store.owned', {}, 'Owned')
        : balance === undefined || canAfford ? '' : t('ui.store.not_enough', {}, 'Not enough tokens yet');
    const action = !isOwned
      ? <Button disabled={!canAfford || pending} onPress={() => change('POST', item)}>
          {t('ui.store.buy_price', {price: item.price}, `Buy · ${item.price} tokens`)}
        </Button>
      : isWorn
        ? <Button secondary disabled={pending} onPress={() => change('DELETE', item)}>{t('ui.store.take_off', {}, 'Take off')}</Button>
        : <Button disabled={pending} onPress={() => change('PUT', item)}>{t('ui.store.wear', {}, 'Wear')}</Button>;
    return <Card key={item.id} testID={`store-item-${item.id}`} style={isWorn ? [s.item, s.worn] : s.item}>
      {renderSample(item)}
      <Text style={s.itemName}>{item.name}</Text>
      {status ? <Copy muted small>{status}</Copy> : null}
      {action}
    </Card>;
  };

  const renderV1Item = (item: StoreCatalogItem) => {
    const canAfford = balance !== undefined && balance >= item.price;
    const status = !item.owned && balance !== undefined && !canAfford ? t('ui.store.not_enough', {}, 'Not enough tokens yet') : '';
    return <Card key={item.id} testID={`store-v1-item-${item.id}`} style={s.item}>
      {item.kind === 'frame'
        ? <CosmeticFrame id={item.id} size={56}/>
        : <Image source={{uri: absolute(item.picture, p.baseUrl)}} accessibilityLabel={item.name} style={s.picture}/>}
      <Text style={s.itemName}>{item.name}</Text>
      {status ? <Copy muted small>{status}</Copy> : null}
      {item.owned
        ? <Copy muted small>{copyText('Owned')}</Copy>
        : <Button disabled={!canAfford || pending} onPress={() => buyV1(item)}>{copyText('Buy for {price} tokens', {price: item.price})}</Button>}
    </Card>;
  };

  return <ScrollView contentContainerStyle={s.page}>
    {error ? <Notice error>{error}</Notice> : null}
    <Card testID="store-token-balance" style={s.wallet}>
      <Title small>{t('ui.store.balance', {}, 'Your tokens')}</Title>
      <Text accessibilityLiveRegion="polite" style={s.balance}>
        {balance === undefined ? '—' : new Intl.NumberFormat(p.locale).format(balance)}
      </Text>
    </Card>
    <Card testID="store-preview" style={s.preview}>
      <Title small>{t('ui.store.your_look', {}, 'Your look')}</Title>
      <CosmeticFrame id={frame?.id} size={128} style={s.avatar}>
        {picture ? <Image source={{uri: picture}} accessibilityLabel={profile?.display_name ?? account.display_name} style={s.avatarImage}/> : null}
      </CosmeticFrame>
      <Text style={[s.name, nameColor && {color: nameColor.color}]}>{profile?.display_name ?? account.display_name}</Text>
    </Card>
    {v1Catalog && v1Catalog.items.length > 0 ? <View style={s.section}>
      <Title small>{copyText('Avatars and frames')}</Title>
      <View style={s.grid}>{v1Catalog.items.map(renderV1Item)}</View>
    </View> : null}
    {SECTIONS.map(([kind, key, fallback]) => <View key={kind} style={s.section}>
      <Title small>{t(key, {}, fallback)}</Title>
      <View style={s.grid}>{catalog.filter(item => item.kind === kind).map(renderItem)}</View>
    </View>)}
  </ScrollView>;
}

const s = StyleSheet.create({
  panel: {padding: 16, gap: 12},
  page: {padding: 16, gap: 20, width: '100%', maxWidth: 960, alignSelf: 'center'},
  wallet: {alignItems: 'flex-start', gap: 4},
  balance: {fontSize: 32, fontWeight: '800', color: colors.accent, fontVariant: ['tabular-nums']},
  preview: {alignItems: 'center', gap: 8},
  avatar: {marginVertical: 8},
  avatarImage: {width: '100%', height: '100%'},
  name: {fontSize: 18, fontWeight: '700', color: colors.text},
  section: {gap: 10},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 12},
  item: {flexBasis: 170, flexGrow: 1, minWidth: 150, alignItems: 'center', gap: 8, padding: 14},
  worn: {borderColor: colors.accent},
  itemName: {fontWeight: '700', color: colors.text, textAlign: 'center'},
  colorSample: {fontSize: 26, fontWeight: '800'},
  picture: {width: 72, height: 72, borderRadius: 36, backgroundColor: '#26321c'},
});
