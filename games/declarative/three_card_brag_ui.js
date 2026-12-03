const FACES = {11: 'J', 12: 'Q', 13: 'K', 14: 'A'};
const SUITS = ['♠', '♥', '♦', '♣'];
const HAND_RANKS = ['cat_high', 'cat_pair', 'cat_flush', 'cat_run', 'cat_running_flush', 'cat_prial'];
const ACTIONS = ['call', 'fold'];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: [], paths: [], controls: []};
    const over = state.status === 'over' || view.winner != null || view.draw;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !over && !state.replay &&
      turn != null && state.acting_for_player_index === turn;
    const you = view.you;
    const name = seat => {
      const text = Array.from(state.players?.[seat]?.name || '');
      return text.length > 18 ? text.slice(0, 17).join('') + '…' : text.join('');
    };

    function label(id, text, y, size, color = '#fff3dc') {
      // Labels are single-line in the shared renderer. Fit long translated
      // strings and player names within the table before the host scales it.
      const units = Array.from(text).reduce((sum, char) => sum +
        (/\s/.test(char) ? 0.33 : /[MW@%]|[^\u0000-\u052f]/.test(char) ? 1 : 0.66), 0);
      scene.labels.push({id, text, x: 24, y, font_size: Math.min(size, 332 / Math.max(units, 1)), color});
    }

    let heading = t('waiting_platform');
    let detail = '';
    if (over) {
      heading = view.winner != null ? t('winner', {name: name(view.winner)}) : t(view.draw ? 'draw' : 'over');
      if (view.showdown) detail = t(view.draw ? 'equal_hands' : 'showdown');
      else if (view.folded != null) detail = t('fold_end');
    } else if (turn != null) {
      heading = active ? t('your_turn') : t('waiting_for', {names: name(turn)});
      if (active) detail = t(view.called?.[1 - turn] ? 'call_showdown' : 'call_stay');
      else if (view.lastAction?.action === 'call') detail = t('called', {name: name(view.lastAction.seat)});
    }
    label('status', heading, 12, 27);
    const secondary = state.replay ? t('replay', state.replay) : detail;
    if (secondary) label('detail', secondary, 45, 19, '#ffe0a4');

    // Keep the viewer's hand at the bottom in either seat. The same card IDs
    // survive the showdown reveal, and covered cards carry no face text.
    (you === 0 ? [1, 0] : [0, 1]).forEach((seat, row) => {
      if (!state.players?.[seat]) return;
      const y = 83 + row * 150;
      const toAct = !over && turn === seat;
      const highlighted = toAct || view.winner === seat;
      const gold = '#ffe0a4';
      if (highlighted) {
        scene.paths.push({id: 'highlight_' + seat, points: [{x: 15, y}, {x: 15, y: y + 131}],
          color: gold, width: 4});
      }
      label('player_' + seat, t(you === seat ? 'player_line_you' : 'player_line', {name: name(seat)}),
        y, 23, highlighted ? gold : '#fff3dc');

      const hand = view.hands?.[seat];
      const category = HAND_RANKS[view.handRanks?.[seat]];
      const badge = view.folded === seat ? 'folded' : category ||
        (toAct ? 'to_act' : view.called?.[seat] ? 'called_badge' : !hand ? 'hidden_hand' : null);
      if (badge) label('hand_status_' + seat, t(badge), y + 28, 18, '#f4d8a6');

      (hand || [null, null, null]).forEach((card, index) => {
        const text = card ? (FACES[card.rank] || String(card.rank)) + SUITS[card.suit] : '';
        scene.pieces.push({
          id: 'card_' + seat + '_' + index,
          board: 'table',
          position: {x: 86 + index * 104, y: y + 94},
          type: card && (card.suit === 1 || card.suit === 2) ? 'red' : 'dark',
          ...(card ? {text} : {face: 'back'}),
        });
      });
    });

    if (active) {
      scene.controls = ACTIONS.map(action => ({id: action, kind: 'button', label: t(action + '_button')}));
      if (message.event?.type === 'tap' && ACTIONS.includes(message.event.id)) {
        return {scene, make_move: {action: message.event.id}};
      }
    }
    return {scene};
  },
};
