import React, {useEffect, useRef, useState} from 'react';
import {View} from 'react-native';
import {usesPublicRulesState} from '../core/public-game-state';
import type {Game} from '../core/types';
import {reportClientIssue} from '../core/reporting';
import {executeGame} from '../game/runtime';
import {GameRenderer} from '../game/GameRenderer';
import {
  WalkthroughMachine, walkthroughMessage, walkthroughPlayers,
  type WalkthroughCall, type WalkthroughCurrent, type WalkthroughData,
} from '../game/walkthrough';
import {gameTexts, getDirection, getLocale} from '../platform/i18n';
import {Button, Card, Copy, Notice, Row, Title, colors} from './components';
import {text, useApp} from './context';

/* A guided walkthrough plays the game's declared script on its real board:
 * the same seeds and frozen clock the publication gate replayed with,
 * so every device steps through the exact line that was validated. The
 * board is watched, never played — the machine's message keeps the acting
 * seat null. */
const WALKTHROUGH_SEED = 0;
const WALKTHROUGH_NOW = 0;

function walkthroughCall(game: Game, players: ReturnType<typeof walkthroughPlayers>): WalkthroughCall {
  const seed = game.walkthrough?.seed ?? WALKTHROUGH_SEED;
  return async (name, args, moveCount) => {
    if (name === 'viewFor' && usesPublicRulesState(game)) return args[0];
    const moveSeed = name === 'applyMove' && game.walkthrough?.vary_seed
      ? (seed + moveCount + 1) >>> 0 : seed;
    return executeGame({server_code: game.server_code!, game_schemas: game.game_schemas}, name, args, {
      players: players.map((player) => ({
        id: player.id, kind: player.kind, active: true,
        display_name: player.name, picture_url: '', max_loss: 0,
      })),
      pot: 0, move_count: moveCount,
    }, moveSeed, WALKTHROUGH_NOW);
  };
}

export function Walkthrough({game, data, onExit}: {game: Game; data: WalkthroughData; onExit: () => void}) {
  const {p} = useApp();
  const t = (key: string, fallback: string, params: Record<string, unknown> = {}) => text(p, key, fallback, params);
  const sessionRef = useRef<{machine: WalkthroughMachine; players: ReturnType<typeof walkthroughPlayers>} | null>(null);
  if (!sessionRef.current) {
    const players = walkthroughPlayers(Math.min(...game.allowed_player_counts));
    sessionRef.current = {
      players,
      machine: new WalkthroughMachine(
        data.steps, players, walkthroughCall(game, players),
        (source) => game.translations?.[getLocale()]?.tutorial_strings?.[source] ?? source),
    };
  }
  const session = sessionRef.current;
  const [current, setCurrent] = useState<WalkthroughCurrent | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    session.machine.start()
      .then((step) => { if (alive) { setCurrent(step); setBusy(false); } })
      .catch((reason) => {
        if (alive) { setError(reason instanceof Error ? reason.message : String(reason)); setBusy(false); }
      });
    return () => { alive = false; };
  }, [session]);
  const machine = session.machine;
  const players = session.players;
  const stepTo = async (go: () => Promise<WalkthroughCurrent>) => {
    setBusy(true);
    setError('');
    try { setCurrent(await go()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  };
  const message = current
    ? walkthroughMessage(players, current,
        gameTexts(game)?.strings || game.declarative_ui?.strings || {}, getLocale(), getDirection())
    : null;
  return <View testID="walkthrough" style={{gap: 16, minWidth: 0}}>
    <Row>
      <Title small>{t('ui.portal.walkthrough', 'Walkthrough')}</Title>
      <View style={{flex: 1}}/>
      <Button compact secondary testID="walkthrough-exit" onPress={onExit}>{t('ui.walkthrough.exit', 'Exit walkthrough')}</Button>
    </Row>
    {error ? <Notice error>{error}</Notice> : null}
    {message
      ? <View testID="walkthrough-stage" style={{backgroundColor: colors.surface, width: '100%', minWidth: 0}}>
          <GameRenderer spec={game.declarative_ui} message={message} showToolbar={false} suppressAutoAdvance
            contextKey={`walkthrough:${game.id}:${game.version}`}
            onMove={() => { /* a walkthrough is watched, not played */ }}
            onError={(failure) => { setError(failure.message); reportClientIssue('game_error', failure); }}/>
        </View>
      : <Copy muted>{t('ui.state.loading', 'Loading…')}</Copy>}
    <Card>
      <Copy accessibilityLiveRegion="polite" testID="walkthrough-text">
        {current ? current.text : t('ui.state.loading', 'Loading…')}
      </Copy>
      <Row>
        <Button compact secondary testID="walkthrough-back"
          disabled={busy || !current || current.isFirst}
          onPress={() => stepTo(() => machine.back())}>
          {t('ui.walkthrough.back', '← Back')}
        </Button>
        <Copy small muted testID="walkthrough-position">
          {current ? t('ui.walkthrough.step', 'Step {n} of {total}', {n: current.index + 1, total: current.total}) : ''}
        </Copy>
        <View style={{flex: 1}}/>
        <Button compact testID="walkthrough-next"
          disabled={busy || !current || current.isLast}
          onPress={() => stepTo(() => machine.next())}>
          {t('ui.walkthrough.next', 'Next →')}
        </Button>
      </Row>
    </Card>
  </View>;
}
