import {PresenceDot} from './Presence';
import {NavigationGlyph} from './NavigationGlyph';
import React, {useEffect, useState} from 'react';
import {Image, View} from 'react-native';
import type {Match} from '../core/types';
import {copyText} from '../platform/i18n';
import {Button, Copy, Notice, Row, Title} from './components';
import {useApp} from './context';

type Opponent = {
  user_id: string;
  display_name: string;
  picture_url: string;
  rating: number;
  invited: boolean;
  is_friend: boolean;
};

export function PreviousOpponents({match}: {match: Match}) {
  const {p, run} = useApp();
  const [opponents, setOpponents] = useState<Opponent[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [sending, setSending] = useState(false);
  const actions = p.actions;
  const matchId = match.id;
  useEffect(() => {
    if (!p.network) {setRetrying(false);return;}
    let active = true;
    void actions.listPreviousOpponents(matchId).then(
      items => {if (active) {setOpponents(items);setFailed(false);}},
      () => {if (active) setFailed(true);},
    ).finally(()=>{if (active) setRetrying(false);});
    return () => {active = false;};
  }, [actions, matchId, p.network, attempt]);

  const autoAccept = !match.bet_per_player && match.turn_seconds == null;
  const seated = new Set(match.players.map(player => player.user_id));
  const available = opponents.filter(opponent => !seated.has(opponent.user_id));
  const invite = (id: string) => run(async () => {
    setSending(true);
    try {
      await actions.matchAction('invite-opponent', {user_id: id});
      setAttempt(attempt => attempt + 1);
    } finally {
      setSending(false);
    }
  });

  if (failed) return <Row>
    <Notice error>{copyText('Could not load previous opponents.')}</Notice>
    <Button icon={<NavigationGlyph kind="earlier"/>} compact secondary busy={retrying} disabled={!p.network} onPress={() => {setRetrying(true);setAttempt(attempt => attempt + 1);}}>{copyText('Retry')}</Button>
  </Row>;
  if (!available.length) return null;
  return <View style={{gap: 8}}>
    {[true, false].map(isFriend => {
      const group = available.filter(opponent => opponent.is_friend === isFriend);
      return group.length > 0 && <View key={String(isFriend)} style={{gap: 8}}>
        <Title small>{copyText(isFriend ? 'Friends' : 'Random opponents')}</Title>
        {group.map(opponent => <Row key={opponent.user_id}>
            {!!opponent.picture_url && <Image source={{uri: new URL(opponent.picture_url, p.baseUrl).href}}
              style={{width: 32, height: 32, borderRadius: 16}} />}
            <View style={{flex: 1, minWidth: 100}}>
              <Row><PresenceDot id={opponent.user_id}/><Copy>{opponent.display_name}</Copy></Row>
              <Copy small muted>{copyText('{v0} Elo', {v0: opponent.rating})}</Copy>
            </View>
            {opponent.invited ? <Copy small muted>{copyText('Invited')}</Copy>
              : <Button icon={<NavigationGlyph kind="plus"/>} compact secondary disabled={sending || !p.network || p.loading} onPress={() => invite(opponent.user_id)}>
                {autoAccept ? copyText('Add to match') : copyText('Send invite')}
              </Button>}
          </Row>)}
      </View>;
    })}
  </View>;
}
