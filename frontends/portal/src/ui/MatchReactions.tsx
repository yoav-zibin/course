// In-match reactions: a collapsed button on the board opens a small row of
// emoji; tapping one sends it to the other players, and incoming reactions
// float over the board with the sender's name for a few seconds, then fade.
// The picker stays hidden until opened, and the display is one lightweight
// row, so the board stays the focus. Vs-computer matches get no picker:
// a reaction would go nowhere.
import {canSendReaction, isReactionEmoji, REACTION_DISPLAY_MS, REACTION_EMOJIS, reactionSenderLabel, unseenReactions, type MatchReaction} from '../core/reactions';
import {matchPlayerLabel} from '../core/player-label';
import type {Match} from '../core/types';
import {copyText} from '../platform/i18n';
import {matchKind} from './match-kind';
import {Button, Copy, colors} from './components';
import {useApp} from './context';
import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import Animated, {FadeIn, FadeOut} from 'react-native-reanimated';

export function MatchReactions({match}: {match: Match}) {
  const {p, run} = useApp();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const [shown, setShown] = useState<MatchReaction[]>([]);
  const seenIds = useRef(new Set<string>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const kind = matchKind(match);
  const local = kind === 'pass_and_play';
  const ownId = p.account?.id ?? null;

  // A new match starts with a clean slate.
  useEffect(() => {
    seenIds.current = new Set();
    setShown([]);
    timers.current.forEach(clearTimeout);
    timers.current.clear();
  }, [match.id]);

  // Incoming reactions arrive with the match poll; show each one once, then
  // drop it after a few seconds.
  useEffect(() => {
    const fresh = unseenReactions(match.recent_reactions ?? [], seenIds.current);
    if (!fresh.length) return;
    fresh.forEach(reaction => seenIds.current.add(reaction.id));
    setShown(current => [...current, ...fresh]);
    fresh.forEach(reaction => {
      timers.current.set(reaction.id, setTimeout(() => {
        setShown(current => current.filter(row => row.id !== reaction.id));
        timers.current.delete(reaction.id);
      }, REACTION_DISPLAY_MS));
    });
  }, [match.recent_reactions]);

  useEffect(() => () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
  }, []);

  if (kind === 'computer' || match.status === 'over') return null;

  const coolingDown = !canSendReaction(lastSentAt);
  const showLocal = (reaction: MatchReaction) => {
    seenIds.current.add(reaction.id);
    setShown(current => [...current, reaction]);
    timers.current.set(reaction.id, setTimeout(() => {
      setShown(current => current.filter(row => row.id !== reaction.id));
      timers.current.delete(reaction.id);
    }, REACTION_DISPLAY_MS));
  };
  const send = (emoji: string) => {
    if (!isReactionEmoji(emoji) || coolingDown) return;
    setPickerOpen(false);
    setLastSentAt(Date.now());
    if (local) {
      // Pass-and-play shares one device, so the reaction is shown locally:
      // the player whose turn it is just reacted for everyone at the table.
      const turnPlayer = match.players.find(player => match.turn_of_player_indices?.includes(player.player_index));
      showLocal({
        id: `local-${Date.now()}`,
        sender_user_id: turnPlayer?.user_id ?? 'local',
        sender_name: turnPlayer ? matchPlayerLabel(turnPlayer, p) : copyText('Player'),
        emoji,
        created_at: new Date().toISOString(),
      });
      return;
    }
    void run(() => p.actions.sendMatchReaction(match.id, emoji));
  };

  return <View testID="match-reactions" pointerEvents="box-none" style={styles.overlay}>
    <View pointerEvents="none" style={styles.chips}>
      {shown.map(reaction => (
        <Animated.View key={reaction.id} entering={FadeIn.duration(200)} exiting={FadeOut.duration(500)} style={styles.chip}>
          <Copy>{reaction.emoji} {reactionSenderLabel(reaction, ownId)}</Copy>
        </Animated.View>
      ))}
    </View>
    <View style={styles.picker}>
      {pickerOpen && <View testID="reaction-picker" style={styles.emojiRow}>
        {REACTION_EMOJIS.map(emoji => (
          <Button key={emoji} compact secondary disabled={coolingDown} onPress={() => send(emoji)}>{emoji}</Button>
        ))}
      </View>}
      <Button testID="reaction-button" compact secondary disabled={coolingDown} onPress={() => setPickerOpen(open => !open)}>
        {pickerOpen ? copyText('Close') : '😀'}
      </Button>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  overlay: {position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 2, justifyContent: 'space-between', padding: 8},
  chips: {alignItems: 'center', gap: 6},
  chip: {backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 4},
  picker: {alignItems: 'flex-end', gap: 8},
  emojiRow: {flexDirection: 'row', gap: 6, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: 6},
});
