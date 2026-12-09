import {friendInviteUrl} from '../core/links';
import React, {useEffect, useState} from 'react';
import {Linking, Platform, View} from 'react-native';
import {Button, Copy, Field, Notice, Row, Title} from './components';
import {useApp} from './context';

export type Recipients = {members: string[]; member_codes: string[]};
type Person = {id: string; name: string; user_code?: string; blocked?: boolean; is_friend?: boolean};

export function RecipientPicker({actions}: {
  actions: (recipients: Recipients, disabled: boolean) => React.ReactNode;
}) {
  const {p, run} = useApp();
  const api = p.actions.messengerRequest;
  const [people, setPeople] = useState<Person[]>([]);
  const [error, setError] = useState('');
  const [revision, reload] = useState(0);
  const [selected, setSelected] = useState<Person[]>([]);
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(50);
  useEffect(() => {
    let active = true;
    api('GET', '/messenger/people').then(rows => {
      if (active) {setPeople(rows); setError('');}
    }, err => {if (active) setError(err.message);});
    return () => {active = false;};
  }, [api, revision]);

  const ownCode = p.profile?.user_code || p.account?.user_code;
  const inviteUrl = friendInviteUrl(ownCode, p.baseUrl);
  const codes = [...new Set(input.toLowerCase().split(',').map(value => value.trim()).filter(Boolean))]
    .filter(code => code !== ownCode && !selected.some(person => person.user_code === code));
  const recipients = {members: selected.map(person => person.id), member_codes: codes};
  const count = selected.length + codes.length;
  const disabled = !p.network || !count || count > 7 || codes.some(code => !/^[a-z]{4,}$/.test(code));
  const term = search.trim().toLowerCase();
  const matches = (value: string) => value.toLowerCase().includes(term);
  const found = p.savedAddressBook?.found ?? [];
  const phones = p.savedAddressBook?.unmatched ?? [];
  const known = new Set(people.map(person => person.id));
  const groups: [string, Person[]][] = [
    ['Friends', people.filter(person => person.is_friend)],
    ['Random opponents', people.filter(person => !person.is_friend)],
    ['Imported contacts', found.filter(person => !known.has(person.id))],
  ];
  const invitations = phones.filter(contact => [contact.name, ...contact.identifiers].some(matches));
  const toggle = (person: Person) => setSelected(current => current.some(item => item.id === person.id)
    ? current.filter(item => item.id !== person.id) : [...current, person]);
  const invite = async (address: string) => {
    if (!inviteUrl) return;
    const body = encodeURIComponent('Chat and play with me on BuildPlay '+inviteUrl);
    const destination = encodeURIComponent(address);
    await Linking.openURL(address.includes('@') ? 'mailto:'+destination+'?body='+body
      : 'sms:'+destination+(Platform.OS==='ios'?'&':'?')+'body='+body);
  };
  return <View style={{gap: 12}}>
    <Field label="User codes" hint="Separate codes with commas to invite multiple people." value={input}
      autoCapitalize="none" onChangeText={setInput}/>
    <Field label="Search people" value={search} onChangeText={value => {setSearch(value); setLimit(50);}}/>
    {!!selected.length && <Copy>Selected · {selected.map(person => person.name).join(', ')}</Copy>}
    {count > 7 && <Notice error>Choose up to seven other players.</Notice>}
    {actions(recipients, disabled)}
    {!!error && <Row><Notice error>{error}</Notice><Button compact secondary onPress={() => reload(n => n+1)}>Retry</Button></Row>}
    {groups.map(([label, rows]) => {
      const visible = rows.filter(person => matches(person.name) || matches(person.user_code ?? ''));
      return visible.length > 0 && <View key={label} style={{gap: 6}}>
        <Title small>{label}</Title>
        {visible.map(person => <Row key={person.id}>
          <Copy>{person.name}</Copy>
          {person.blocked ? <Button compact secondary onPress={() => run(async () => {
            await api('PUT','/messenger/blocks/'+encodeURIComponent(person.id)+'?blocked=false'); reload(n => n+1);
          })}>Unblock</Button> : <Button compact secondary onPress={() => toggle(person)}>
            {selected.some(item => item.id === person.id) ? 'Remove' : 'Select'}
          </Button>}
        </Row>)}
      </View>;
    })}
    {(found.length > 0 || phones.length > 0) && <Copy muted>{found.length} on BuildPlay · {phones.length} to invite</Copy>}
    {invitations.length > 0 && <Title small>Invite to BuildPlay</Title>}
    {invitations.slice(0,limit).map(contact => <Row key={JSON.stringify([contact.name,contact.identifiers])}>
      <Copy>{contact.name}</Copy><Button compact secondary disabled={!inviteUrl}
        onPress={() => run(() => invite(contact.identifiers[0]))}>Invite</Button>
    </Row>)}
    {invitations.length > limit && <Button compact secondary onPress={() => setLimit(n => n+50)}>More contacts</Button>}
  </View>;
}
