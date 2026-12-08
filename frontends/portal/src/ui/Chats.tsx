import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Linking,Platform,Pressable,StyleSheet,TextInput,View,useWindowDimensions} from 'react-native';
import {randomUUID} from 'expo-crypto';
import {getItem,setItem} from '../platform/storage';
import {readContacts,type PhoneContact} from '../platform/contact-book';
import GoogleContactsButton from './GoogleContactsButton';
import {shareInvite} from '../platform/share';
import {Button,Copy,Field,Notice,Row,Title,colors,usePendingAction} from './components';
import {NavigationGlyph} from './NavigationGlyph';
import {copyText} from '../platform/i18n';
import {useApp} from './context';
import type {Call} from './CallOverlay';
import type {Match} from '../core/types';
import {matchGameName} from './match-game';
import {isSinglePlayerMatch} from './match-kind';

type Room={id:string;title:string;members:Record<string,string>};
type Item={id:string;stamp:number;room:Room;sender:string;kind:'text'|'match'|'audio'|'video';text:string};
type Person={id:string;name:string;blocked?:boolean};
type Page={items:Item[];older:number|null;room?:Room};
const summary=(i:Item)=>i.kind==='text'?i.text:i.kind==='match'?'Game invitation':i.kind==='video'?'Video call':'Audio call';
const name=(room:Room,me:string)=>room.title||Object.entries(room.members).filter(([id])=>id!==me).map(([,n])=>n).join(', ');
const recent=(items:Item[])=>Array.from(new Map(items.map(i=>[i.room.id,i])).values()).sort((a,b)=>a.stamp-b.stamp);

function useFeed(path:string,scope:string,inbox=false){
  const {p}=useApp();
  const [page,setPage]=useState<Page>({items:[],older:null}),[error,setError]=useState('');
  const refresh=useRef<()=>Promise<void>>(async()=>{}), history=useRef<()=>Promise<void>>(async()=>{});
  useEffect(()=>{
    let alive=true,timer:ReturnType<typeof setTimeout>,busy:Promise<void>|undefined,cursor=0;
    const cache='buildplay.chat.'+JSON.stringify([scope,path]);
    let state:Page={items:[],older:null},initialized=false;
    setPage(state);setError('');
    const api=p.actions.messengerRequest;
    const merge=(items:Item[])=>{
      const sorted=Array.from(new Map(items.map(i=>[i.id,i])).values()).sort((a,b)=>a.stamp-b.stamp);
      return inbox?recent(sorted):sorted;
    };
    async function update(){
      do {
        const next=await api('GET',path+(initialized?'?after='+cursor:''));
        if(!alive)return;
        if(initialized && next.items.length===0){setError('');return;}
        const items=merge([...state.items,...next.items]);
        state={items,room:next.room,older:initialized?state.older:next.older};
        cursor=next.items.at(-1)?.stamp??cursor;initialized=true;
        setPage(state);setError('');
        // Keep the corresponding history boundary with the cached page.
        const saved=items.length<=120?state:{...state,items:items.slice(-120),older:next.older};
        await setItem(cache,JSON.stringify({state:saved,cursor})).catch(()=>{});
        if(!next.more)break;
      } while(alive);
    }
    const sync=()=>busy??(busy=update().catch(e=>{if(alive)setError(e.message);}).finally(()=>{busy=undefined;}));
    refresh.current=sync;
    history.current=async()=>{
      await sync();
      if(!alive||!state.older)return;
      const previous=await api('GET',path+'?before='+state.older);
      if(alive){state={...state,older:previous.older,items:merge([...previous.items,...state.items])};setPage(state);}
    };
    async function poll(){await sync();if(alive)timer=setTimeout(()=>void poll(),inbox?4000:2000);}
    void (async()=>{
      const raw=await getItem(cache).catch(()=>null);
      if(!alive)return;
      if(raw)try{const saved=JSON.parse(raw);state=saved.state;cursor=saved.cursor;initialized=true;setPage(state);}catch{}
      await poll();
    })();
    return ()=>{alive=false;clearTimeout(timer);};
  },[path,scope,p.actions,inbox]);
  return {page,error,refresh:()=>refresh.current(),older:()=>history.current()};
}
function playersOf(match:Match) {
  if(isSinglePlayerMatch(match))return [];
  return [...new Set(match.players.map(p=>p.user_id).filter((id):id is string=>!!id))].sort();
}
function Avatar({label,index=0}:{label:string;index?:number}){
  return <View style={[s.avatar,{backgroundColor:['#bacbff','#b3eddf','#efc5e9','#f5d4a1'][index%4]}]}>
    <Copy style={{color:'#192438',fontWeight:'800'}}>{label.trim().slice(0,1).toUpperCase()}</Copy></View>;
}
function Thread({room,me,scope,onCall,openInvite,back,onPeople,pickGame}:{pickGame:number;room:Room;me:string;scope:string;onCall:(v:Call)=>void;openInvite:(code:string)=>Promise<void>;back:()=>void;onPeople:()=>void}){
  const {p,run,openMatch}=useApp();
  const path='/messenger/rooms/'+room.id, feed=useFeed(path,scope);
  const [draft,setDraft]=useState(''),[games,setGames]=useState(false),[query,setQuery]=useState('');
  const [results,setResults]=useState<{id:string;name:string;allowed_player_counts?:number[]}[]>([]);
  useEffect(()=>{if(pickGame)setGames(true);},[pickGame]);
  const [settings,setSettings]=useState(false);
  const [gameError,setGameError]=useState('');
  useEffect(()=>{
    if(!games)return;
    let live=true;
    const timer=setTimeout(async()=>{
      try {
        const options=query.trim()?await p.actions.suggestGames(query):
          (await p.actions.messengerRequest('GET','/v2/games/popular?limit=12')).items;
        if(live){setResults(options);setGameError('');}
      } catch(error){if(live){setResults([]);setGameError(error instanceof Error?error.message:'Unable to load games');}}
    },180);
    return()=>{live=false;clearTimeout(timer);};
  },[query,games,p.actions]);
  const send=async(kind:Item['kind'],text='')=>{
    const id=randomUUID();await p.actions.messengerRequest('POST',path,{nonce:id,kind,text});
    if(kind==='audio'||kind==='video')onCall({room:room.id,id,video:kind==='video',members:room.members});
    await feed.refresh();
  };
  const heading=name(room,me);
  const membership=Object.keys(room.members).sort().join(',');
  const sharedCodes=new Set(feed.page.items.filter(i=>i.kind==='match').map(i=>i.text));
  const earlierMatches=p.myMatches.filter(m=>playersOf(m).join(',')===membership && !sharedCodes.has(m.invite_code||''));

  return <View style={s.panel}>
    <Row><Button compact secondary onPress={back}>Chats</Button><Avatar label={heading}/><View style={{flex:1}}><Title small>{heading}</Title><Copy small muted>{Object.keys(room.members).length} participants</Copy></View></Row>
    <Row><Button compact secondary onPress={()=>run(()=>send('audio'))}>Audio call</Button><Button compact secondary onPress={()=>run(()=>send('video'))}>Video call</Button>
      <Button compact secondary onPress={()=>setGames(!games)}>Play</Button><Button compact secondary onPress={()=>setSettings(!settings)}>People</Button></Row>
    {settings&&Object.entries(room.members).filter(([id])=>id!==me).map(([id,n])=><Row key={id}><Copy>{n}</Copy>
      <Button compact secondary onPress={()=>run(async()=>{await p.actions.messengerRequest('PUT','/messenger/blocks/'+encodeURIComponent(id));onPeople();})}>Block</Button></Row>)}
    {games&&<View style={s.section}><Field label="Find a game" value={query} onChangeText={setQuery}/>
      {gameError&&<Notice error>{gameError}</Notice>}
      {results.filter(g=>g.allowed_player_counts?.some(n=>n>=2)??true).map(game=><Button key={game.id} compact secondary onPress={()=>run(async()=>{
        const count=Object.keys(room.members).length;
        const allowed=game.allowed_player_counts||[2];
        const target=allowed.find(n=>n>=count)??Math.max(...allowed);
        const match=await p.actions.messengerRequest('POST','/matches',{game_id:game.id,target_player_count:target,client_match_id:randomUUID()});
        await send('match',match.id);await openMatch(match.id,match);
      })}>{game.name}</Button>)}
      {p.myMatches.filter(m=>m.match_kind==='multiplayer'&&!m.cloud_pending&&m.status!=='over').map(m=><Button key={m.id} secondary compact onPress={()=>run(()=>send('match',m.id))}>Share {matchGameName(m,p)||m.game_id} match</Button>)}</View>}
    {feed.error&&<Notice error>{feed.error}</Notice>}
    {feed.page.older!==null&&<Button compact secondary onPress={()=>run(feed.older)}>Earlier messages</Button>}
    <View style={s.timeline}>{earlierMatches.map(m=><View key={m.id} style={[s.bubble,s.theirs]}>
      <Copy small muted>{new Date(m.created_at).toLocaleDateString()}</Copy>
      <Button compact secondary onPress={()=>run(()=>openMatch(m.id,m))}>{matchGameName(m,p)||'Multiplayer game'} · Open match</Button></View>)}
      {!earlierMatches.length&&!feed.page.items.length&&<Copy muted>Send the first message or invite the group to a game.</Copy>}
      {feed.page.items.map(i=><View key={i.id} style={[s.bubble,i.sender===me?s.mine:s.theirs]}>
        <Copy small muted>{room.members[i.sender]} · {new Date(i.stamp).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</Copy>
        {i.kind==='text'?<Copy selectable>{i.text}</Copy>:i.kind==='match'?<Button compact onPress={()=>run(()=>openInvite(i.text))}>Open game invitation</Button>:
        <Button compact secondary onPress={()=>onCall({room:room.id,id:i.id,video:i.kind==='video',members:room.members})}>Join {summary(i).toLowerCase()}</Button>}
      </View>)}</View>
    <Row><TextInput accessibilityLabel="Message" placeholder="Message" placeholderTextColor={colors.muted} style={s.composer} value={draft} maxLength={2000} onChangeText={setDraft}/>
      <Button compact disabled={!draft.trim()} onPress={()=>run(async()=>{const value=draft;await send('text',value);setDraft(current=>current===value?'':current);})}>Send</Button></Row>
  </View>;
}

export function Chats({initialRoom,friend,onCall,openInvite,pickGame=0}:{pickGame?:number;initialRoom:string;friend:string;onCall:(v:Call)=>void;openInvite:(v:string)=>Promise<void>}){
  const {p,openAccount}=useApp();
  if(!p.account)return <View style={s.panel}><Title>Chats</Title><Copy>Message friends, make a call, or play a game together.</Copy><Button onPress={openAccount}>Continue to chats</Button></View>;
  return <Inbox key={JSON.stringify([p.baseUrl,p.account.id])} {...{initialRoom,friend,onCall,openInvite,pickGame}}/>;
}
export function Calls({onCall}:{onCall:(call:Call)=>void}){
  const {p,openAccount}=useApp();
  if(!p.account)return <View style={s.panel}><Title>{copyText('Calls')}</Title><Button secondary icon={<NavigationGlyph kind="account"/>} onPress={openAccount}>{copyText('Log in')}</Button></View>;
  return <CallList onCall={onCall}/>;
}
function CallList({onCall}:{onCall:(call:Call)=>void}){
  const {p,run}=useApp(),account=p.account!,me=account.canonical_user_id||account.id;
  // The Calls view needs every invitation, including several from the same room.
  const feed=useFeed('/messenger/inbox',JSON.stringify([p.baseUrl,account.id,'calls']));
  const calls=feed.page.items.filter(i=>i.kind==='audio'||i.kind==='video').reverse();
  const [compose,setCompose]=useState(false),[recipient,setRecipient]=useState('');
  const {pending,perform}=usePendingAction();
  const start=async(video:boolean,room?:Room)=>{
    const api=p.actions.messengerRequest;
    const target:Room=room??await api('POST','/messenger/rooms',{members:[recipient.trim()]});
    const id=randomUUID();
    await api('POST','/messenger/rooms/'+target.id,{nonce:id,kind:video?'video':'audio',text:''});
    setCompose(false);onCall({room:target.id,id,video,members:target.members});
    await feed.refresh();
  };
  return <View style={s.panel}>
    <Row><View style={{flex:1}}><Title>{copyText('Calls')}</Title></View><Button compact secondary icon={<NavigationGlyph kind={compose?'close':'plus'}/>} onPress={()=>setCompose(!compose)}>{copyText(compose?'Cancel':'New call')}</Button></Row>
    {compose&&<><Field label={copyText('Player ID')} value={recipient} onChangeText={setRecipient} autoCapitalize="none"/>
      <Row>{[false,true].map(video=><Button key={String(video)} secondary icon={<NavigationGlyph kind={video?'video':'calls'}/>} compact disabled={pending||!recipient.trim()||recipient.trim()===me} onPress={()=>perform(()=>run(()=>start(video)))}>{copyText(video?'Video call':'Audio call')}</Button>)}</Row></>}
    {feed.error&&<Notice error>{feed.error}</Notice>}
    {!calls.length&&<Copy muted>{copyText('No recent calls')}</Copy>}
    {calls.map(item=><View key={item.id} style={s.thread}><Avatar label={name(item.room,me)}/>
      <View style={{flex:1}}><Copy style={{fontWeight:'700'}}>{name(item.room,me)}</Copy>
        <Copy muted small>{copyText(item.sender===me?'Outgoing':'Incoming')} · {copyText(summary(item))} · {new Date(item.stamp).toLocaleString(p.locale)}</Copy></View>
      <Pressable style={s.callButton} accessibilityRole="button" accessibilityLabel={copyText('Call {name}',{name:name(item.room,me)})} disabled={pending} onPress={()=>perform(()=>run(()=>start(item.kind==='video',item.room)))}><NavigationGlyph kind="calls"/></Pressable>
    </View>)}
    {!!feed.page.older&&<Button compact secondary icon={<NavigationGlyph kind="earlier"/>} onPress={()=>run(feed.older)}>{copyText('Earlier activity')}</Button>}
  </View>;
}
function Inbox({initialRoom,friend,onCall,openInvite,pickGame=0}:Parameters<typeof Chats>[0]){
  const {p,run}=useApp(),scope=JSON.stringify([p.baseUrl,p.account!.id]);
  const me=p.account!.canonical_user_id||p.account!.id,wide=useWindowDimensions().width>=820;
  const inbox=useFeed('/messenger/inbox',scope,true);
  const [room,setRoom]=useState<Room|null>(null),[compose,setCompose]=useState(false),[ids,setIds]=useState(''),[title,setTitle]=useState('');
  const recipients=[...new Set(ids.split(',').map(id=>id.trim()))].filter(id=>id&&id!==me&&id!==p.account!.id);
  const [people,setPeople]=useState<Person[]>([]),[search,setSearch]=useState('');
  const phones=p.savedAddressBook?.unmatched ?? [], found=p.savedAddressBook?.found ?? [];
  const imported=phones.length>0 || found.length>0;
  const [inviteLimit,setInviteLimit]=useState(50);
  const [didImport,setDidImport]=useState(false);
  const api=p.actions.messengerRequest;
  const invite=p.baseUrl+'/portal#friend='+encodeURIComponent(me);
  const open=useCallback(async(members:string[],group='')=>{const r=await api('POST','/messenger/rooms',{members,title:group});setRoom(r);setCompose(false);},[api]);
  const loadPeople=useCallback(async()=>{setPeople(await api('GET','/messenger/people'));},[api]);
  useEffect(()=>{void loadPeople().catch(()=>{});},[loadPeople]);
  useEffect(()=>{let live=true;if(initialRoom)void api('GET','/messenger/rooms/'+initialRoom).then(r=>{if(live){setRoom(r.room);setCompose(false);}}).catch(()=>{});
    else if(friend&&friend!==me)void open([friend]).catch(()=>{});return()=>{live=false;};},[initialRoom,friend,me,open,api]);
  const [importing, setImporting] = useState(false);
  const importContacts = (read: () => Promise<PhoneContact[]>) => run(async () => {
    setImporting(true);
    try {
      await p.actions.importAddressBook(read);
      setDidImport(true);setInviteLimit(50);setCompose(true);
    } finally {setImporting(false);}
  });
  const select=(id:string)=>{const selected=new Set(ids.split(',').map(i=>i.trim()).filter(Boolean));if(selected.has(id))selected.delete(id);else selected.add(id);setIds([...selected].join(', '));};
  const peopleList:Person[]=[...new Map([...found,...people].map(person=>[person.id,person])).values()];
  const invitations=phones.filter(contact=>contact.name.toLowerCase().includes(search.toLowerCase()));
  const rosters=new Set(inbox.page.items.map(i=>Object.keys(i.room.members).sort().join(',')));
  const existing:{id:string;title:string;ids:string[];game:string}[]=[];
  for(const m of p.myMatches){
    const ids=playersOf(m),key=ids.join(',');
    if(ids.length<2||ids.length>8||!ids.includes(me)||rosters.has(key))continue;
    rosters.add(key);
    const title=m.players.filter(seat=>seat.user_id&&seat.user_id!==me).map(seat=>p.profiles[seat.user_id!]?.display_name||seat.name||'Player').join(', ');
    existing.push({id:key,ids:ids.filter(id=>id!==me),title,game:matchGameName(m,p)||'Multiplayer game'});
  }
  return <View style={[s.layout,wide&&{flexDirection:'row'}]}>
    {(wide||!room||compose)&&<View style={[s.panel,wide&&{width:330,flexGrow:0}]}>
      <Title>Chats</Title>
      <Copy small muted>Importing saves contact names, emails and phone numbers to your BuildPlay account. You’ll be notified when a contact is found on BuildPlay.</Copy>
      <Row><Button compact onPress={()=>{setCompose(!compose);setRoom(null);}}>{compose?'Inbox':'New chat'}</Button>
        {Platform.OS==='web'
          ? <GoogleContactsButton googleId={p.authConfig?.google_client_id} onImport={importContacts} busy={importing}/>
          : <Button compact secondary onPress={()=>importContacts(readContacts)}>Import contacts</Button>}
        <Button compact secondary onPress={()=>run(()=>shareInvite(invite))}>Invite friends</Button></Row>
      {compose?<><Field label="Player IDs" hint="Enter another player's ID. Separate IDs with commas for a group." value={ids} autoCapitalize="none" onChangeText={setIds}/>
        <Copy small muted selectable>Your player ID · {me}</Copy>
        {ids.includes(',')&&<Field label="Group name" value={title} onChangeText={setTitle}/>}
        <Button disabled={!recipients.length} onPress={()=>run(()=>open(recipients,title))}>Open conversation</Button>
        <Field label="Find a contact" value={search} onChangeText={value=>{setSearch(value);setInviteLimit(50);}}/>
        {peopleList.filter(x=>x.name.toLowerCase().includes(search.toLowerCase())).map(person=><Row key={person.id}><Copy>{person.name}</Copy>
          {!person.blocked&&<Button compact onPress={()=>run(()=>open([person.id]))}>Chat</Button>}
          {person.blocked?<Button compact secondary onPress={()=>run(async()=>{await api('PUT','/messenger/blocks/'+encodeURIComponent(person.id)+'?blocked=false');await loadPeople();})}>Unblock</Button>:
            <Button compact secondary onPress={()=>select(person.id)}>{ids.split(',').map(i=>i.trim()).includes(person.id)?'Remove':'Select'}</Button>}</Row>)}
        {(imported||didImport)&&<Copy muted>{found.length} on BuildPlay · {phones.length} to invite</Copy>}
        {invitations.slice(0,inviteLimit).map((c,i)=><Row key={i}><Copy>{c.name}</Copy><Button compact secondary onPress={()=>run(async()=>{
          const address=c.identifiers[0],body=encodeURIComponent('Chat and play with me on BuildPlay '+invite);
          await Linking.openURL(address.includes('@')?'mailto:'+encodeURIComponent(address)+'?body='+body:'sms:'+address+(Platform.OS==='ios'?'&':'?')+'body='+body);
        })}>Invite</Button></Row>)}
        {invitations.length>inviteLimit&&<Button compact secondary onPress={()=>setInviteLimit(n=>n+50)}>More contacts</Button>}</>:<>
        {inbox.error&&<Notice error>{inbox.error}</Notice>}
        {!existing.length&&!inbox.page.items.length&&<Copy muted>Your conversations will appear here.</Copy>}
        {[...inbox.page.items].reverse().map((i,j)=><Pressable key={i.room.id} accessibilityRole="button" onPress={()=>setRoom(i.room)} style={[s.thread,i.room.id===room?.id&&s.active]}>
          <Avatar label={name(i.room,me)} index={j}/><View style={{flex:1}}><Copy style={{fontWeight:'700'}}>{name(i.room,me)}</Copy><Copy muted small numberOfLines={1}>{summary(i)}</Copy></View></Pressable>)}
        {existing.map((r,j)=><Pressable key={r.id} accessibilityRole="button" onPress={()=>void run(()=>open(r.ids))} style={s.thread}>
          <Avatar label={r.title} index={j}/><View style={{flex:1}}><Copy style={{fontWeight:'700'}}>{r.title}</Copy><Copy muted small>{r.game}</Copy></View></Pressable>)}
        {!!inbox.page.older&&<Button compact secondary onPress={()=>run(inbox.older)}>Earlier conversations</Button>}</>}
    </View>}
    {room&&!compose?<Thread key={room.id} {...{room,me,scope,onCall,openInvite,pickGame}} back={()=>setRoom(null)} onPeople={()=>{setCompose(true);void loadPeople();}}/>:
     wide&&<View style={[s.panel,s.empty]}><Title small>Choose a conversation</Title><Copy muted>Messages, calls, and shared games appear here.</Copy></View>}
  </View>;
}
const s=StyleSheet.create({
  callButton:{width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:22,backgroundColor:colors.raised},
  layout:{gap:14,alignItems:'stretch'},panel:{flexGrow:1,flexShrink:1,minWidth:0,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:20,padding:16,gap:14},
  thread:{flexDirection:'row',alignItems:'center',padding:10,gap:12,borderRadius:12},active:{backgroundColor:colors.raised},
  avatar:{width:40,height:40,borderRadius:20,alignItems:'center',justifyContent:'center'},empty:{alignItems:'center',justifyContent:'center',minHeight:320},
  timeline:{minHeight:140,gap:10,justifyContent:'flex-end'},bubble:{maxWidth:'86%',borderRadius:16,paddingHorizontal:14,paddingVertical:10,gap:3},
  mine:{alignSelf:'flex-end',backgroundColor:'#294244'},theirs:{alignSelf:'flex-start',backgroundColor:colors.raised},
  composer:{flex:1,minWidth:120,borderRadius:20,backgroundColor:colors.raised,padding:12,color:colors.text},section:{gap:8},
});
