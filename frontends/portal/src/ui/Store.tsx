import React, {useEffect, useRef, useState} from 'react';
import {Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions} from 'react-native';
import {Button, Card, Copy, Notice, Title, colors, usePendingAction} from './components';
import {useApp} from './context';
import {copyText, t} from '../platform/i18n';
import {CosmeticFrame} from './CosmeticFrame';
import {CosmeticName} from './CosmeticName';
import {ApiError} from '../core/api';
import {reportClientIssue} from '../core/reporting';

type Kind = 'frame' | 'name_color' | 'name_effect' | 'avatar';
type Cosmetic = {id: string; kind: Kind; name: string; price: number; color: string; picture: string; rarity?: string};
type Wallet = {token_balance: number; owned_cosmetic_ids: string[]; equipped_cosmetic_ids: string[]};
type Profile = {display_name: string; picture_url: string; frame: string; name_color: string; name_effect?: string};
type Category = 'avatar' | 'frame' | 'names' | 'owned';
const RARITIES = ['Common', 'Uncommon', 'Rare', 'Super Rare', 'Legendary'];
const TINTS: Record<string, string> = {Common: '#b8c2d5', Uncommon: '#78ddbe', Rare: '#81c9ff', 'Super Rare': '#c2a5ff', Legendary: '#f5cf7b'};

function absolute(path: string, base: string): string {
  try {return path ? new URL(path, base).href : '';} catch {return '';}
}

export function Store() {
  const {p, run, openAccount} = useApp();
  const {width} = useWindowDimensions();
  const wide = width >= 1000;
  const small = width < 600;
  const gap = small ? 10 : 16;
  const account = p.account, me = account?.canonical_user_id || account?.id;
  const scope = JSON.stringify([p.baseUrl, account?.id, me]);
  const currentScope = useRef(scope); currentScope.current = scope;
  const [catalog, setCatalog] = useState<Cosmetic[]>([]);
  const [loadedWallet, setWallet] = useState<{scope: string; value: Wallet | null} | null>(null);
  const wallet = loadedWallet?.scope === scope ? loadedWallet.value : null;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const [category, setCategory] = useState<Category>('avatar');
  const [rarity, setRarity] = useState('All');
  const [query, setQuery] = useState('');
  const [tryOn, setTryOn] = useState<Partial<Record<Kind, Cosmetic>>>({});
  const [gridWidth, setGridWidth] = useState(0);
  const [layoutWidth, setLayoutWidth] = useState(0);
  const {pending, perform} = usePendingAction();

  useEffect(() => {
    let current = true;
    setProfile(null); setTryOn({}); setCatalog([]); setError('');
    (async () => {
      try {
        const [items, owned, record] = await Promise.all([
          p.actions.request('GET', '/store/cosmetics'),
          me ? p.actions.request('GET', '/users/me/store') : null,
          me ? p.actions.request('GET', `/users/${encodeURIComponent(me)}`) : null,
        ]);
        if (!current) return;
        setCatalog(items);
        setWallet({scope, value: owned});
        setProfile(record);
        setError('');
      } catch (failure) {
        if (current) setError(failure instanceof Error ? failure.message : String(failure));
      }
    })();
    return () => {current = false;};
  }, [me, p.baseUrl, scope]);

  const change = (method: 'POST' | 'PUT' | 'DELETE', item: Cosmetic) => perform(() => run(async () => {
    if (!wallet || (method === 'POST' && (wallet.token_balance < item.price || wallet.owned_cosmetic_ids.includes(item.id)))) return;
    const path = method === 'POST' ? `/users/me/cosmetics/${item.id}` : `/users/me/equipped/${item.id}`;
    let next: Wallet;
    try {next = await p.actions.request(method, path);} catch (failure) {
      if (!(method === 'POST' && failure instanceof ApiError && failure.status === 409)) throw failure;
      try {
        const reconciled: Wallet = await p.actions.request('GET', '/users/me/store');
        if (currentScope.current !== scope) return;
        setWallet({scope, value: reconciled});
        if (reconciled.owned_cosmetic_ids.includes(item.id) || reconciled.token_balance < item.price) return;
        throw failure;
      } catch (unresolved) {
        reportClientIssue('http_error', `HTTP 409 POST ${path} (could not reconcile the Store wallet)`);
        throw unresolved;
      }
    }
    if (currentScope.current !== scope) return;
    setWallet({scope, value: next});
    if (method !== 'POST') setTryOn(old => {const copy = {...old}; delete copy[item.kind]; return copy;});
    if (me) {
      const nextProfile = await p.actions.request('GET', `/users/${encodeURIComponent(me)}`);
      if (currentScope.current !== scope) return;
      setProfile(nextProfile);
    }
    await p.actions.refreshProfile();
  }));

  if (!account) return <View style={s.panel}>
    <Title>{t('ui.nav.store', {}, 'Store')}</Title>
    <Copy muted>{t('ui.store.login_note', {}, 'Log in to spend your tokens.')}</Copy>
    <Button secondary onPress={openAccount}>{copyText('Log in')}</Button>
  </View>;

  const owned = new Set(wallet?.owned_cosmetic_ids ?? []), worn = new Set(wallet?.equipped_cosmetic_ids ?? []);
  const equipped = (kind: Kind) => catalog.find(item => item.kind === kind && worn.has(item.id));
  const frame = tryOn.frame?.id ?? equipped('frame')?.id ?? profile?.frame;
  const nameColor = tryOn.name_color?.color ?? equipped('name_color')?.color ?? profile?.name_color;
  const nameEffect = tryOn.name_effect?.id ?? equipped('name_effect')?.id ?? profile?.name_effect;
  const picture = absolute(tryOn.avatar?.picture ?? profile?.picture_url ?? account.picture_url ?? '', p.baseUrl);
  const name = profile?.display_name ?? account.display_name;
  const balance = wallet?.token_balance;
  const previewing = Object.keys(tryOn).length > 0;
  const lookDetails = [
    tryOn.avatar ?? catalog.find(item=>item.kind==='avatar'&&absolute(item.picture,p.baseUrl)===picture),
    catalog.find(item=>item.kind==='frame'&&item.id===frame),
    catalog.find(item=>item.kind==='name_color'&&item.color===nameColor),
    catalog.find(item=>item.kind==='name_effect'&&item.id===nameEffect),
  ].filter((item): item is Cosmetic=>Boolean(item));
  const sectionItems = catalog.filter(item => category === 'owned' ? owned.has(item.id) : category === 'names' ? ['name_color', 'name_effect'].includes(item.kind) : item.kind === category);
  const visible = catalog.filter(item => {
    if (category === 'owned' ? !owned.has(item.id)
      : category === 'names' ? !['name_color', 'name_effect'].includes(item.kind)
      : item.kind !== category) return false;
    return (rarity === 'All' || item.rarity === rarity)
      && item.name.toLocaleLowerCase(p.locale).includes(query.trim().toLocaleLowerCase(p.locale));
  });
  // Stable rarity grouping gives every desktop frame tier its own five-card row.
  visible.sort((a,b)=>RARITIES.indexOf(a.rarity||'Common')-RARITIES.indexOf(b.rarity||'Common'));
  const visibleRarities=['All',...RARITIES].filter(value=>value==='All'||sectionItems.some(item=>item.rarity===value));
  const columns = wide ? 5 : width >= 700 ? 3 : 2;
  // One preview column plus five equally sized product columns on desktop.
  const sidebarWidth = layoutWidth ? Math.floor((layoutWidth - 5 * gap) / 6) : 184;
  const cardWidth = gridWidth ? Math.floor((gridWidth - (columns - 1) * gap) / columns) : undefined;
  const filterWidth = small ? 136 : Math.max(120, Math.floor((gridWidth - (visibleRarities.length-1)*6) / visibleRarities.length));
  const sampleSize = Math.min(small ? 84 : 112, Math.max(64, (cardWidth || 172) - 28));

  const renderItem = (item: Cosmetic) => {
    const isOwned = owned.has(item.id), isWorn = worn.has(item.id), isPreview = tryOn[item.kind]?.id === item.id;
    const canAfford = balance !== undefined && balance >= item.price;
    const tint = TINTS[item.rarity || ''] || colors.muted;
    return <Card key={item.id} testID={`store-item-${item.id}`} style={[s.item, {width: cardWidth}, isWorn ? s.worn : isPreview ? s.trying : {}]}>
      <View style={s.itemTop}>
        <Copy small style={{color: tint, fontSize: 11, fontWeight: '700'}}>{item.rarity ? copyText(item.rarity) : item.kind === 'frame' ? copyText('Frame') : item.kind === 'name_color' ? copyText('Name color') : copyText('Name effect')}</Copy>
        {isWorn && <Copy small style={{color: colors.accent, fontSize: 11}}>{copyText('Wearing')}</Copy>}
      </View>
      <View style={[s.sample,{height:small?92:124}]}>
        {item.kind === 'avatar' ? <Image source={{uri: absolute(item.picture, p.baseUrl)}} accessibilityLabel={item.name} style={[s.picture,{width:sampleSize,height:sampleSize,borderRadius:sampleSize/2}]}/>
          : item.kind === 'frame' ? <CosmeticFrame shopPreview id={item.id} size={sampleSize}><Image source={{uri: picture}} accessibilityLabel={item.name} style={s.avatarImage}/></CosmeticFrame>
          : <CosmeticName effect={item.kind === 'name_effect' ? item.id : undefined} color={item.kind === 'name_color' ? item.color : nameColor} style={s.nameSample}>{copyText('Player')}</CosmeticName>}
      </View>
      <Text style={[s.itemName,small&&{fontSize:14,minHeight:34}]} numberOfLines={2}>{item.name}</Text>
      <View style={s.itemFoot}>
        <Copy small muted style={{textAlign:'center'}}>{isOwned ? copyText('Owned') : copyText('{price} tokens', {price: item.price})}</Copy>
        <Button compact secondary selected={isPreview} label={`${copyText('Preview')}: ${item.name}`} onPress={() => setTryOn(old => ({...old, [item.kind]: item}))}>{copyText('Preview')}</Button>
        {!isOwned ? <Button compact disabled={!canAfford || pending} onPress={() => change('POST', item)}>{copyText('Buy')}</Button>
          : isWorn ? <Button compact secondary disabled={pending} onPress={() => change('DELETE', item)}>{t('ui.store.take_off', {}, 'Take off')}</Button>
          : <Button compact disabled={pending} onPress={() => change('PUT', item)}>{t('ui.store.wear', {}, 'Wear')}</Button>}
        <Copy small muted numberOfLines={1} style={s.shortfall}>{!isOwned && balance !== undefined && !canAfford ? copyText('{price} more tokens', {price: item.price - balance}) : ' '}</Copy>
      </View>
    </Card>;
  };

  return <View style={[s.page,{gap:small?16:24}]}>
    <View testID="store-heading" style={s.heading}><View style={{gap: 10}}><Copy small style={s.eyebrow}>{copyText('MAKE IT YOURS')}</Copy><Title>{copyText('The shop')}</Title><Copy muted>{copyText('Find your animal. Add your finishing touch.')}</Copy></View></View>
    {error ? <Notice error>{error}</Notice> : null}
    <View testID="store-layout" onLayout={event=>setLayoutWidth(event.nativeEvent.layout.width)} style={[s.layout, {gap,flexDirection: wide ? 'row' : 'column'}]}>
      <View style={[s.sidebar, wide ? {width: sidebarWidth, ...(Platform.OS==='web'?{position:'sticky' as any,top:16}:{})} : {width: '100%'}]}>
        {wide ? <>
        <Card testID="store-preview" style={[s.preview,previewing?s.trying:{}]}>
          <View style={s.previewHeader}>
            <Copy small muted>{t('ui.store.your_look', {}, 'Your look')}</Copy>
            <Text style={[s.lookStatus,{color:previewing?colors.blue:colors.accent}]}>{copyText(previewing?'Preview':'Wearing')}</Text>
          </View>
          <View style={s.previewStage}>
            <View pointerEvents="none" style={s.previewHalo}/>
            <CosmeticFrame shopPreview id={frame} size={sampleSize}><Image source={{uri: picture}} accessibilityLabel={name} style={s.avatarImage}/></CosmeticFrame>
          </View>
          <CosmeticName effect={nameEffect} color={nameColor} style={s.name} testID="store-preview-name">{name}</CosmeticName>
          {lookDetails.length>0&&<View style={s.lookTags}>{lookDetails.map(item=><View key={item.id} style={s.lookTag}><Copy small numberOfLines={1} style={s.lookTagText}>{item.name}</Copy></View>)}</View>}
          {previewing&&<>
            <Copy small muted style={s.previewNote}>{copyText('Preview only · not equipped')}</Copy>
            <View style={{width:'100%'}}><Button secondary compact onPress={()=>setTryOn({})}>{copyText('Reset preview')}</Button></View>
          </>}
          <View testID="store-token-balance" style={s.previewWallet}>
            <Copy small muted>{t('ui.store.balance', {}, 'Your tokens')}</Copy>
            <Text accessibilityLiveRegion="polite" style={[s.balance,{fontSize:28}]}>{balance === undefined ? '—' : new Intl.NumberFormat(p.locale).format(balance)}</Text>
          </View>
        </Card>
        </> : <>
        <Card testID="store-preview" style={s.mobileSummary}>
          <View style={{flexDirection:'row',alignItems:'center',gap:16}}>
            <CosmeticFrame shopPreview id={frame} size={80}><Image source={{uri:picture}} accessibilityLabel={name} style={s.avatarImage}/></CosmeticFrame>
            <View style={{flex:1,minWidth:0,gap:7}}>
              <Copy small muted>{t('ui.store.your_look', {}, 'Your look')}</Copy>
              <CosmeticName effect={nameEffect} color={nameColor} style={{fontSize:17}} testID="store-preview-name">{name}</CosmeticName>
              <View testID="store-token-balance" style={{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'}}>
                <Copy small muted>{t('ui.store.balance', {}, 'Your tokens')}</Copy>
                <Text accessibilityLiveRegion="polite" style={[s.balance,{fontSize:22}]}>{balance===undefined?'—':new Intl.NumberFormat(p.locale).format(balance)}</Text>
              </View>
            </View>
          </View>
          {previewing&&<View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10}}><Copy small muted style={{flex:1,fontSize:11}}>{copyText('Preview only · not equipped')}</Copy><Button secondary compact onPress={()=>setTryOn({})}>{copyText('Reset preview')}</Button></View>}
        </Card>
        </>}
      </View>
      <View style={s.catalog}>
        <View style={s.tabs}>{([['avatar', 'Profile pictures'], ['frame', 'Frames'], ['names', 'Names'], ['owned', 'Owned']] as const).map(([value, label]) => <Button key={value} compact secondary selected={category === value} onPress={() => {setCategory(value); setQuery(''); setRarity('All');}}>{copyText(label)}</Button>)}</View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
          {visibleRarities.map(value=>{
            const count=value==='All'?sectionItems.length:sectionItems.filter(item=>item.rarity===value).length;
            const selected=rarity===value;
            return <Pressable key={value} testID={`store-rarity-${value.toLowerCase().replace(/ /g,'-')}`} accessibilityRole="button"
              accessibilityLabel={`${copyText(value)} (${count})`} accessibilityState={{selected}}
              {...(Platform.OS==='web'?{'aria-pressed':selected}:{})} onPress={()=>setRarity(value)}
              style={({pressed}:any)=>[s.rarityButton,{width:filterWidth},selected&&s.raritySelected,pressed&&{opacity:.8}]}>
              <Text numberOfLines={1} style={[s.rarityText,selected&&{color:colors.accent}]}>{copyText(value)}</Text>
              <Text style={[s.rarityCount,selected&&{color:colors.accent}]}>{count}</Text>
            </Pressable>;
          })}
        </ScrollView>
        <TextInput accessibilityLabel={copyText('Search the shop')} placeholder={copyText('Search the shop')} value={query} onChangeText={setQuery} placeholderTextColor={colors.muted} style={s.search} autoCorrect={false}/>
        <View style={[s.grid,{gap}]} onLayout={event => setGridWidth(event.nativeEvent.layout.width)}>{visible.map(renderItem)}</View>
        {wallet && !visible.length && <Copy muted>{copyText('No items found.')}</Copy>}
      </View>
    </View>
  </View>;
}
const s = StyleSheet.create({
  panel: {padding: 20, gap: 12}, page: {padding: 0, paddingBottom: 40, gap: 24, width: '100%', alignSelf: 'stretch'},
  heading: {padding:0}, eyebrow: {color: colors.accent, letterSpacing: 2, fontSize: 12, fontWeight: '700'},
  layout: {gap: 24, alignItems: 'flex-start'}, sidebar: {gap: 16, flexShrink: 0}, catalog: {flex: 1, gap: 14, minWidth: 0, width: '100%'},
  wallet: {gap: 8, padding: 14}, balance: {fontSize: 36, fontWeight: '800', color: colors.accent, fontVariant: ['tabular-nums']},
  mobileSummary:{padding:14,gap:12},
  preview: {alignItems: 'center', gap: 12, padding: 14, borderRadius:18},
  previewHeader:{width:'100%',flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},
  lookStatus:{fontSize:10,fontWeight:'700'},
  previewStage:{width:'100%',paddingVertical:14,alignItems:'center',justifyContent:'center',backgroundColor:'#111725',borderRadius:12,overflow:'hidden'},
  previewHalo:{position:'absolute',width:120,height:120,borderRadius:60,backgroundColor:'#232c40'},
  lookTags:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:5,width:'100%'},
  lookTag:{borderWidth:1,borderColor:colors.border,borderRadius:6,paddingHorizontal:6,paddingVertical:3,maxWidth:'100%',backgroundColor:'#1c2434'},
  lookTagText:{fontSize:10,lineHeight:15,color:colors.muted},
  previewNote:{fontSize:11,lineHeight:17,textAlign:'center'},
  previewWallet:{width:'100%',paddingTop:12,borderTopWidth:1,borderColor:colors.border,gap:4}, avatarImage: {width: '100%', height: '100%'},
  name: {fontSize: 17, textAlign: 'center'}, tabs: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  filters: {flexDirection: 'row', gap: 6, paddingBottom:2},
  rarityButton:{height:44,paddingHorizontal:10,borderWidth:1,borderColor:colors.border,borderRadius:10,backgroundColor:colors.surface,flexDirection:'row',gap:6,alignItems:'center',justifyContent:'center'},
  raritySelected:{borderColor:colors.accent,backgroundColor:'#283518'},
  rarityText:{fontSize:14,fontWeight:'700',color:colors.text,flexShrink:1},
  rarityCount:{fontSize:12,fontWeight:'700',color:colors.muted,fontVariant:['tabular-nums']},
  search: {borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 13, color: colors.text, fontSize: 15, backgroundColor: colors.surface},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 14, width: '100%'},
  item: {padding: 12, gap: 8, borderRadius: 18, minWidth: 0}, worn: {borderColor: colors.accent}, trying: {borderColor: colors.blue},
  itemTop: {flexDirection: 'row', justifyContent: 'space-between', gap: 3, minHeight: 18}, sample: {height: 112, justifyContent: 'center', alignItems: 'center'},
  picture: {width: 108, height: 108, borderRadius: 54, backgroundColor: '#f8f3e7'}, itemName: {color: colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center', minHeight: 40},
  itemFoot: {gap: 8, marginTop: 'auto', minHeight:140}, nameSample: {fontSize: 23}, shortfall: {fontSize: 11, lineHeight:16, minHeight:16, textAlign: 'center'},
});
