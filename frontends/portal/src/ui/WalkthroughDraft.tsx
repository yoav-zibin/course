import React, {useEffect, useRef, useState} from 'react';
import {Platform, View, useWindowDimensions} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type {Game} from '../core/types';
import {executeGame} from '../game/runtime';
import {GameRenderer} from '../game/GameRenderer';
import type {Json} from '../game/types';
import {
  WalkthroughMachine, walkthroughMessage, walkthroughPlayers,
  type WalkthroughCall, type WalkthroughCurrent,
} from '../game/walkthrough';
import {
  replayWalkthroughDraft, suggestWalkthroughs, validateWalkthroughDraft, walkthroughDraftJson,
} from '../game/walkthroughSuggestion';
import {copyText, gameTexts, getDirection, getLocale, getLocales} from '../platform/i18n';
import {Button, Card, Copy, Field, Notice, Row, Title, colors} from './components';
import {text, useApp} from './context';
import {
  MAX_DRAFT_STEPS, WALKTHROUGH_DRAFT_COPY as C, addDraftNote, assembleWalkthroughDraft,
  copyDraftText, deleteDraftNote, draftMoveCountThrough, draftMoves, draftPrefixMoves,
  draftValidationCopy, publishableDraftSteps, regenerationCandidates, trimWalkthroughDraft,
  updateDraftStepText, walkthroughAgentHandoff, walkthroughDraftLayout,
  type WalkthroughDraft as Draft,
} from './walkthroughDraftExport';

/* Suggest a walkthrough: a local, read-only draft built from real moves the
 * game's own engine played on this device. Anyone can use it for any game
 * whose full package is downloaded — no account, ownership, or secret —
 * because nothing here can change the published game. The result leaves as
 * copied JSON or an agent handoff, and the server's replay gate remains the
 * authority if someone with the game's update credential publishes it.
 *
 * The board is the published walkthrough's board: the same machine, seats,
 * seed, and frozen clock (a little duplication of Walkthrough.tsx on
 * purpose, so the stable player is never destabilized by the draft tool).
 * A draft is only ever shown after its whole line has replayed cleanly
 * through that machine, so a suggestion that does not survive the real
 * board is left out quietly rather than surfacing a raw engine error. */
const WALKTHROUGH_SEED = 0;
const WALKTHROUGH_NOW = 0;

function draftCall(game: Game, players: ReturnType<typeof walkthroughPlayers>): WalkthroughCall {
  return (name, args, moveCount) => executeGame(
    {server_code: game.server_code!, game_schemas: game.game_schemas},
    name, args,
    {
      players: players.map((player) => ({
        id: player.id, kind: player.kind, active: true,
        display_name: player.name, picture_url: '', max_loss: 0,
      })),
      pot: 0, move_count: moveCount,
    },
    WALKTHROUGH_SEED, WALKTHROUGH_NOW);
}

interface DraftEntry {
  draft: Draft;
  /* As first suggested, so Reset always has somewhere honest to go and
   * edits to one draft survive a trip through the others. */
  initial: Draft;
}

type Busy = '' | 'simulating' | 'checking';

export function WalkthroughDraft({game, onExit}: {game: Game; onExit: () => void}) {
  const {p} = useApp();
  const t = (key: string, fallback: string, params: Record<string, unknown> = {}) =>
    text(p, key, fallback, params);
  const localize = (source: string, params?: Record<string, unknown>) => copyText(source, params);
  /* The language the blurbs were drafted in. The detail screen keys this
   * component by locale as well as game and version, so changing language
   * starts a fresh draft rather than mixing two. */
  const [draftLocale] = useState(getLocale);
  const [players] = useState(() =>
    walkthroughPlayers(Math.max(1, Math.min(...(game.allowed_player_counts?.length
      ? game.allowed_player_counts : [1])))));
  const [entries, setEntries] = useState<DraftEntry[]>([]);
  const [draftIndex, setDraftIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [board, setBoard] = useState<WalkthroughCurrent | null>(null);
  const [boardFailed, setBoardFailed] = useState(false);
  const [busy, setBusy] = useState<Busy>('simulating');
  const [checkProgress, setCheckProgress] = useState<{n: number; total: number} | null>(null);
  const dimensions = useWindowDimensions();
  const layout = walkthroughDraftLayout(dimensions.width, dimensions.height);
  const [unavailable, setUnavailable] = useState(false);
  const [notice, setNotice] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [exported, setExported] = useState<{text: string; shown: boolean} | null>(null);
  const alive = useRef(true);
  const working = useRef(false);
  const attempt = useRef(0);
  /* Replay-checked machines by exact move line. Notes and words never
   * change a line, so editing them never replays the game; a regenerated
   * or trimmed line is a different key and earns its own check. */
  const machines = useRef(new Map<string, WalkthroughMachine>());
  /* Checks already in flight, so a background prefetch and a tap on
   * "Try another draft" never replay the same line twice. */
  const checking = useRef(new Map<string, Promise<WalkthroughMachine | null>>());

  const entry = entries[draftIndex] ?? null;
  const draft = entry?.draft ?? null;
  const step = draft?.steps[Math.min(stepIndex, draft.steps.length - 1)] ?? null;
  const shownStep = draft ? Math.min(stepIndex, draft.steps.length - 1) : 0;

  /* Step a candidate line all the way through the real machine before it is
   * shown. replayWalkthroughDraft keeps every call a fresh isolated one,
   * exactly as the machine and the server gate make them, and only lets
   * each position's view run beside the applies after it; snapshots are
   * kept, so the checked machine is also the preview machine and stepping
   * around it costs no further engine calls. */
  const verifiedMachine = (
    moves: Record<string, Json>[], reportProgress = true,
  ): Promise<WalkthroughMachine | null> => {
    const key = JSON.stringify(moves);
    const cached = machines.current.get(key);
    if (cached) return Promise.resolve(cached);
    const inFlight = checking.current.get(key);
    if (inFlight) return inFlight;
    const check = (async (): Promise<WalkthroughMachine | null> => {
      let machine: WalkthroughMachine;
      try {
        machine = await replayWalkthroughDraft(moves, players, draftCall(game, players),
          reportProgress
            ? (n, total) => { if (alive.current) setCheckProgress({n, total}); }
            : undefined);
      } catch {
        return null;
      } finally {
        if (reportProgress && alive.current) setCheckProgress(null);
        checking.current.delete(key);
      }
      machines.current.set(key, machine);
      /* Every prefix replayed cleanly on the way through, so trimming the
       * line or regenerating back to a kept prefix never replays it again.
       * Seeking stays inside the draft's own moves either way. */
      for (let length = 0; length < moves.length; length += 1) {
        const prefix = JSON.stringify(moves.slice(0, length));
        if (!machines.current.has(prefix)) machines.current.set(prefix, machine);
      }
      return machine;
    })();
    checking.current.set(key, check);
    return check;
  };

  const generate = async (options: {prefixMoves?: Record<string, Json>[]} = {}) => {
    attempt.current += 1;
    return suggestWalkthroughs(
      {server_code: game.server_code!, game_schemas: game.game_schemas,
        allowed_player_counts: game.allowed_player_counts},
      {...options, seedBase: attempt.current * 7919 + 13});
  };

  const load = async () => {
    if (working.current) return;
    working.current = true;
    setBusy('simulating');
    setUnavailable(false);
    setNotice('');
    setErrors([]);
    setExported(null);
    try {
      const batch = await generate().catch(() => null);
      if (!alive.current) return;
      const suggested = (batch?.suggestions ?? []).filter((suggestion) => suggestion.moves.length);
      setBusy('checking');
      const drafts = suggested.map((suggestion) =>
        assembleWalkthroughDraft(suggestion, game.name, localize));
      /* Show the first draft that replays cleanly; the rest earn the same
       * check when they are first asked for, so opening the tool never
       * replays three games to display one. */
      let dropped = false;
      for (let index = 0; index < drafts.length; index += 1) {
        if (await verifiedMachine(draftMoves(drafts[index]))) {
          if (!alive.current) return;
          setEntries(drafts.slice(index).map((value) => ({draft: value, initial: value})));
          setDraftIndex(0);
          setStepIndex(0);
          if (dropped) setNotice(copyText(C.draftDropped));
          /* Check the other drafts quietly, one at a time, once this one
           * is on screen: "Try another draft" should be a tap, not another
           * multi-second wait. Same fresh calls, same cache, no progress
           * text, and a draft that fails here is still left out by the
           * tap that asks for it. */
          const rest = drafts.slice(index + 1);
          setTimeout(() => {
            void (async () => {
              for (const other of rest) {
                if (!alive.current) return;
                await verifiedMachine(draftMoves(other), false);
              }
            })();
          }, 600);
          return;
        }
        dropped = true;
        if (!alive.current) return;
      }
      setEntries([]);
      setUnavailable(true);
    } finally {
      working.current = false;
      if (alive.current) setBusy('');
    }
  };

  useEffect(() => {
    alive.current = true;
    void load();
    return () => { alive.current = false; };
    // One generation per mounted draft tool; the detail screen remounts it
    // for a new game, version, or language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Keep the board on the position the current step shows. Only the move
   * line and how much of it has been played matter, so typing a blurb never
   * redraws the game. */
  const boardKey = draft
    ? `${JSON.stringify(draftMoves(draft))}:${draftMoveCountThrough(draft, shownStep)}` : '';
  useEffect(() => {
    if (!draft) { setBoard(null); return; }
    let current = true;
    setBoardFailed(false);
    void (async () => {
      const machine = await verifiedMachine(draftMoves(draft));
      if (!current) return;
      if (!machine) { setBoard(null); setBoardFailed(true); return; }
      const target = draftMoveCountThrough(draft, shownStep);
      let position = machine.current() ?? await machine.start();
      while (position.index < target) position = await machine.next();
      while (position.index > target) position = await machine.back();
      if (current) setBoard(position);
    })().catch(() => { if (current) setBoardFailed(true); });
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardKey]);

  const replace = (value: Draft, index = shownStep) => {
    setEntries((all) => all.map((item, at) => at === draftIndex ? {...item, draft: value} : item));
    setStepIndex(Math.max(0, Math.min(index, value.steps.length - 1)));
    setErrors([]);
    setExported(null);
  };

  const another = async () => {
    if (working.current || entries.length < 2) return;
    working.current = true;
    setBusy('checking');
    setNotice('');
    try {
      const remaining = [...entries];
      let dropped = false;
      /* Walk the other drafts in order, leaving out any that does not
       * replay cleanly; edits ride along in their entries either way. */
      for (let hop = 1; hop < entries.length; hop += 1) {
        const candidate = entries[(draftIndex + hop) % entries.length];
        if (await verifiedMachine(draftMoves(candidate.draft))) {
          if (!alive.current) return;
          setEntries(remaining);
          setDraftIndex(remaining.indexOf(candidate));
          setStepIndex(0);
          setErrors([]);
          setExported(null);
          if (dropped) setNotice(copyText(C.draftDropped));
          return;
        }
        dropped = true;
        remaining.splice(remaining.indexOf(candidate), 1);
        if (!alive.current) return;
      }
      setEntries(remaining);
      setDraftIndex(Math.max(0, remaining.indexOf(entries[draftIndex])));
      if (dropped) setNotice(copyText(C.draftDropped));
    } finally {
      working.current = false;
      if (alive.current) setBusy('');
    }
  };

  const regenerate = async () => {
    if (working.current || !draft || !step?.move) return;
    working.current = true;
    setBusy('simulating');
    setNotice('');
    try {
      const batch = await generate({prefixMoves: draftPrefixMoves(draft, shownStep)})
        .catch(() => null);
      if (!alive.current) return;
      setBusy('checking');
      for (const candidate of regenerationCandidates(draft, shownStep, batch?.suggestions ?? [], localize)) {
        if (await verifiedMachine(draftMoves(candidate))) {
          if (alive.current) replace(candidate, shownStep);
          return;
        }
        if (!alive.current) return;
      }
      /* No clean new line: the draft on screen, edits and all, stays. */
      setNotice(copyText(C.regenerateFailed));
    } finally {
      working.current = false;
      if (alive.current) setBusy('');
    }
  };

  const languageName = getLocales().find((locale) => locale.code === draftLocale)?.name ?? draftLocale;
  const copyExport = async (kind: 'json' | 'handoff') => {
    if (!draft) return;
    const steps = publishableDraftSteps(draft);
    const problems = validateWalkthroughDraft(steps);
    if (problems.length) {
      setErrors([...new Set(problems)].map((problem) => copyText(draftValidationCopy(problem))));
      setExported(null);
      return;
    }
    setErrors([]);
    const json = walkthroughDraftJson(steps);
    const source = game._sourceText ?? {};
    const value = kind === 'json' ? json : walkthroughAgentHandoff({
      game: {
        id: game.id,
        name: source.name ?? game.name,
        version: game.version,
        rules: source.game_logic_rules ?? game.game_logic_rules ?? game.rules,
        interfaceRules: source.game_ui_rules ?? game.game_ui_rules ?? game.ui_instructions,
        playerCount: players.length,
      },
      draft,
      json,
      draftLocale,
      draftLanguageName: languageName,
      requiredLocales: getLocales().map((locale) => locale.code).filter(Boolean),
    });
    /* Confirmed or not at all. On web the async clipboard resolves only
     * when the copy happened, and the legacy route must answer with
     * execCommand's own boolean — expo-clipboard's web legacy path ignores
     * that false and reports success for a denied copy, which the browser
     * pass caught the UI repeating. Native keeps expo-clipboard, whose
     * boolean is the platform's answer. No route confirming means the
     * text is shown, selectable, instead of a "copied" that never was. */
    const copied = await copyDraftText(Platform.OS === 'web' ? [
      async () => {
        if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return false;
        await navigator.clipboard.writeText(value);
        return true;
      },
      () => {
        const field = document.createElement('textarea');
        field.value = value;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.appendChild(field);
        field.select();
        try {
          return document.execCommand('copy') === true;
        } finally {
          field.remove();
        }
      },
    ] : [async () => Clipboard.setStringAsync(value)]);
    if (copied) {
      setExported({text: value, shown: false});
      setNotice(copyText(kind === 'json' ? C.copiedJson : C.copiedHandoff));
    } else {
      setExported({text: value, shown: true});
      setNotice(copyText(C.copyFailed));
    }
  };

  const message = board && draft
    ? walkthroughMessage(players, board,
        gameTexts(game)?.strings || game.declarative_ui?.strings || {}, getLocale(), getDirection())
    : null;
  const moves = draft ? draftMoves(draft).length : 0;
  const workingNow = Boolean(busy);

  return <View testID="walkthrough-draft" style={{gap: 16, minWidth: 0}}>
    <Row>
      <Title small>{copyText(C.suggest)}</Title>
      <View style={{flex: 1}}/>
      <Button compact secondary testID="walkthrough-draft-exit" onPress={onExit}>
        {copyText(C.close)}
      </Button>
    </Row>
    {/* The intro explains the tool while it works; once a draft is on
        screen it would only push the board and its words apart. */}
    {draft ? null : <Copy muted>{copyText(C.intro)}</Copy>}
    {notice ? <Notice>{notice}</Notice> : null}
    {busy ? <Notice busy>{busy === 'checking' && checkProgress
      ? copyText(C.checkingMove, checkProgress)
      : copyText(busy === 'simulating' ? C.simulating : C.checking)}</Notice> : null}
    {unavailable && !busy
      ? <Card testID="walkthrough-draft-unavailable">
          <Title small>{copyText(C.unavailableTitle)}</Title>
          <Copy muted>{copyText(C.unavailable)}</Copy>
          <Row>
            <Button compact testID="walkthrough-draft-retry" onPress={() => void load()}>
              {copyText(C.tryAgain)}
            </Button>
            <Button compact secondary testID="walkthrough-draft-unavailable-exit" onPress={onExit}>
              {copyText(C.close)}
            </Button>
          </Row>
        </Card>
      : null}
    {draft && step ? <>
      <Row>
        <Copy small muted testID="walkthrough-draft-position" accessibilityLiveRegion="polite">
          {copyText(C.draftPosition, {n: draftIndex + 1, total: entries.length})}
          {' · '}{moves === 1 ? copyText(C.oneRealMove) : copyText(C.realMoves, {count: moves})}
          {draft.ended ? ` · ${copyText(C.reachesEnd)}` : ''}
        </Copy>
      </Row>
      {draft.basic ? <Notice>{copyText(C.basic)}</Notice> : null}
      {boardFailed ? <Notice error>{copyText(C.boardFailed)}</Notice> : null}
      {/* Board and words together, always: the stage is capped through the
          renderer's framed mode (see walkthroughDraftLayout), beside the
          editor on wide screens and above it on narrow ones, so a step can
          be read, edited, and stepped past without scrolling. Draft-only —
          the published walkthrough and match stages keep their sizing. */}
      <View testID="walkthrough-draft-board-and-words"
          style={{flexDirection: layout.wide ? 'row' : 'column', gap: 16,
            alignItems: layout.wide ? 'flex-start' : 'stretch', minWidth: 0}}>
      {message
        ? <View testID="walkthrough-draft-stage"
            style={{backgroundColor: colors.surface, minWidth: 0,
              ...(layout.wide ? {flex: 2} : {width: '100%' as const})}}>
            <GameRenderer spec={game.declarative_ui} message={message} showToolbar={false}
              frameHeight={layout.stageHeight}
              contextKey={`walkthrough-draft:${game.id}:${game.version}`}
              onMove={() => { /* a draft is watched and edited, not played */ }}
              onError={() => setBoardFailed(true)}/>
          </View>
        : <Copy muted>{t('ui.state.loading', 'Loading…')}</Copy>}
      <Card style={layout.wide ? {flex: 1, minWidth: 320, maxWidth: 440} : undefined}>
        <Row>
          <Copy small testID="walkthrough-draft-step-kind" style={{color: colors.blue, fontWeight: '700'}}>
            {copyText(step.move ? C.moveStep : C.noteStep)}
          </Copy>
          <View style={{flex: 1}}/>
          <Copy small muted testID="walkthrough-draft-step" accessibilityLiveRegion="polite">
            {t('ui.walkthrough.step', 'Step {n} of {total}', {n: shownStep + 1, total: draft.steps.length})}
          </Copy>
        </Row>
        {/* Read-only while a batch or a replay check is in flight: those
            finish by replacing the draft they started from, so words typed
            meanwhile would be silently lost. */}
        <Field label={copyText(C.editLabel)} hint={copyText(C.editHint)} multiline
          editable={!workingNow}
          style={{minHeight: 76}}
          testID="walkthrough-draft-text" value={step.text}
          onChangeText={(value) => replace(updateDraftStepText(draft, shownStep, value))}/>
        <Row>
          <Button secondary testID="walkthrough-draft-back"
            disabled={workingNow || shownStep === 0}
            onPress={() => setStepIndex(shownStep - 1)}>
            {t('ui.walkthrough.back', '← Back')}
          </Button>
          <View style={{flex: 1}}/>
          <Button testID="walkthrough-draft-next"
            disabled={workingNow || shownStep >= draft.steps.length - 1}
            onPress={() => setStepIndex(shownStep + 1)}>
            {t('ui.walkthrough.next', 'Next →')}
          </Button>
        </Row>
      </Card>
      </View>
      <Card>
        <Row>
          <Button compact secondary testID="walkthrough-draft-another"
            disabled={workingNow || entries.length < 2} onPress={() => void another()}>
            {copyText(C.another)}
          </Button>
          <Button compact secondary testID="walkthrough-draft-regenerate"
            disabled={workingNow || !step.move} onPress={() => void regenerate()}>
            {copyText(C.regenerate)}
          </Button>
          <Button compact secondary testID="walkthrough-draft-add-note"
            disabled={workingNow || draft.steps.length >= MAX_DRAFT_STEPS}
            onPress={() => {
              const added = addDraftNote(draft, shownStep, localize);
              if (added) replace(added.draft, added.index);
            }}>
            {copyText(C.addNote)}
          </Button>
          <Button compact secondary testID="walkthrough-draft-delete-note"
            disabled={workingNow || Boolean(step.move) || draft.steps.length <= 1}
            onPress={() => {
              const removed = deleteDraftNote(draft, shownStep);
              if (removed) replace(removed.draft, removed.index);
            }}>
            {copyText(C.deleteNote)}
          </Button>
          <Button compact secondary testID="walkthrough-draft-end-here"
            disabled={workingNow || shownStep >= draft.steps.length - 1 ||
              draftMoveCountThrough(draft, shownStep) === 0}
            onPress={() => replace(trimWalkthroughDraft(draft, shownStep, localize))}>
            {copyText(C.endHere)}
          </Button>
          <Button compact secondary testID="walkthrough-draft-reset"
            disabled={workingNow || JSON.stringify(draft) === JSON.stringify(entry!.initial)}
            onPress={() => replace(entry!.initial, 0)}>
            {copyText(C.reset)}
          </Button>
        </Row>
        <Copy small muted>{copyText(step.move ? C.regenerateHint : C.regenerateNeedsMove)}</Copy>
      </Card>
      <Card>
        <Title small>{copyText(C.exportTitle)}</Title>
        <Copy muted>{copyText(C.exportHint)}</Copy>
        <Copy small muted>{copyText(C.draftLanguage, {name: languageName})}</Copy>
        {errors.map((error) => <Notice key={error} error>{error}</Notice>)}
        <Row>
          <Button compact testID="walkthrough-draft-copy-json" disabled={workingNow}
            onPress={() => void copyExport('json')}>
            {copyText(C.copyJson)}
          </Button>
          <Button compact secondary testID="walkthrough-draft-copy-handoff" disabled={workingNow}
            onPress={() => void copyExport('handoff')}>
            {copyText(C.copyHandoff)}
          </Button>
          {exported
            ? <Button compact secondary testID="walkthrough-draft-toggle-export"
                expanded={exported.shown}
                onPress={() => setExported({...exported, shown: !exported.shown})}>
                {copyText(exported.shown ? C.hideText : C.showText)}
              </Button>
            : null}
        </Row>
        {exported?.shown
          ? <View testID="walkthrough-draft-export" style={{gap: 8, minWidth: 0}}>
              <Copy small style={{fontWeight: '600'}}>{copyText(C.exportText)}</Copy>
              {/* Selectable and left-to-right: JSON and the handoff keep their
                  shape in every language, and this is the copy route when a
                  device refuses the clipboard. */}
              <Copy selectable small testID="walkthrough-draft-export-text"
                style={{direction: 'ltr', textAlign: 'left', minWidth: 0}}>
                {exported.text}
              </Copy>
            </View>
          : null}
      </Card>
    </> : null}
  </View>;
}
