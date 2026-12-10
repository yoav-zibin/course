const DECK_POSITIONS = [{x: 90, y: 162}, {x: 270, y: 162}];
const LAST_CARD_POSITION = {x: 180, y: 290};
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['♣', '♦', '♥', '♠'];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view;
    const drawingSeat = view.seat;
    const winner = view.winner;
    const capped = view.moves === 500 && winner == null;
    const over = state.status === 'over' || winner != null || capped;
    const viewer = state.acting_for_player_index ?? state.my_player_index;
    const active = state.status === 'ongoing' && !over && !state.replay &&
      viewer === drawingSeat && view.counts[drawingSeat] > 0 &&
      (state.turn_of_player_indices ?? [drawingSeat]).includes(drawingSeat);
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => {
      const chars = Array.from(player.name);
      return chars.length > 12 ? chars.slice(0, 11).join('') + '…' : player.name;
    });
    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, text, x, y, font_size = 18, color = '#f8efdb') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, position, attrs = {}) =>
      scene.pieces.push({id, type, board: 'table', position, actions: [], ...attrs});

    const status = winner != null ? t('board_wins', {name: names[winner]}) :
      capped ? t('cap_draw') : over ? t('board_finished') :
      state.status !== 'ongoing' ? t('ready') : t('turn', {name: names[drawingSeat]});
    label('status', status, 18, 14, 23, '#ffe0a0');
    if (winner != null) {
      label('phase', t('out_of_cards', {name: names[1 - winner]}), 18, 48);
    } else if (state.status === 'ongoing' && !over) {
      label('phase', view.debt > 0 ? t('owe', {n: view.debt}) : t('ordinary_turn'), 18, 48);
    }

    view.counts.forEach((count, seat) => {
      const left = seat * 180;
      const hasTurn = state.status === 'ongoing' && seat === drawingSeat && !over;
      const ink = hasTurn ? '#ffe0a0' : '#f8efdb';
      label('seat_' + seat, names[seat], left + 18, 83, 17, ink);
      label('count_' + seat, t('cards', {cards: count}), left + 18, 108, 16, '#b9dcd2');
      piece('deck_' + seat, count === 0 ? 'empty' : hasTurn ? 'active_deck' : 'deck',
        DECK_POSITIONS[seat], {
          text: count ? '✦' : '–',
          ...(active && hasTurn ? {actions: ['tap'], aria_label: t('flip')} : {}),
        });
    });

    const last = view.lastFlip;
    if (last) {
      const suit = Math.floor(last.card / 13);
      piece('card_' + last.card, suit === 1 || suit === 2 ? 'red' : 'face',
        LAST_CARD_POSITION, {text: RANKS[last.card % 13] + SUITS[suit]});
      label('last', t('flipped', {name: names[last.actor]}), 18, 212);
      if (last.collected) {
        label('collection', t('collected', {name: names[1 - last.actor], n: last.collected}), 18, 344);
      }
    } else {
      label('last', t('opening'), 18, 212);
    }
    label('pile', t('pile', {cards: view.pileCount}), 18, 372, 16, '#b9dcd2');

    if (active) scene.controls.push({id: 'flip', kind: 'button', label: t('flip')});
    const event = message.event;
    const tappedFlip = event?.type === 'tap' && (event.id === 'flip' || event.id === 'deck_' + drawingSeat);
    return active && tappedFlip ? {scene, make_move: {flip: true}} : {scene};
  },

  getLastMoveAnimations(view) {
    if (!view.lastFlip) return [];
    const {card, actor} = view.lastFlip;
    return [{
      piece_id: 'card_' + card,
      path: [
        {board: 'table', position: DECK_POSITIONS[actor]},
        {board: 'table', position: LAST_CARD_POSITION},
      ],
    }];
  },
};
