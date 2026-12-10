const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['♣', '♦', '♥', '♠'];
const CATEGORIES = ['high_card', 'pair', null, 'flush', 'run', 'running_flush', 'prial'];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const players = state.players || [];
    const turn = state.turn_of_player_indices?.[0];
    const viewer = state.acting_for_player_index ?? state.my_player_index;
    const ongoing = state.status === 'ongoing';
    const active = ongoing && !state.replay && turn != null && state.acting_for_player_index === turn;
    const settled = state.status === 'over' && view.seat === players.length && players.length > 0;
    const stayed = view.stayed || [];
    const winners = view.winners || [];
    const showdown = view.showdown || [];
    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g,
      (token, name) => args[name] ?? token);
    const label = (id, text, x, y, font_size, color = '#fff3db') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const name = (seat, limit) => {
      const text = players[seat]?.name || String((seat ?? 0) + 1);
      const chars = Array.from(text);
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : text;
    };
    const hand = (cards, seat, x, y, spacing, large = false) => {
      cards.forEach((card, index) => {
        const suit = Math.floor(card / 13);
        const color = suit === 1 || suit === 2 ? 'red' : 'dark';
        scene.pieces.push({
          id: 'card_' + seat + '_' + index,
          type: large ? color + '_large' : color,
          board: 'table',
          position: {x: x + index * spacing, y},
          text: RANKS[card % 13] + SUITS[suit],
          actions: [],
        });
      });
    };

    let status = 'waiting_table';
    let detail;
    if (settled) {
      status = winners.length === 1 ? 'board_wins' : 'board_draw';
      detail = stayed.length === 0 ? 'all_folded' : stayed.length === 1 ? 'only_stayed' :
        winners.length > 1 ? 'tied_hands' : 'best_hand';
    } else if (state.status === 'over') {
      status = 'board_finished';
    } else if (ongoing && turn != null) {
      status = active ? 'board_turn' : 'board_wait';
      detail = view.decision == null ? 'progress' : view.decision ? 'you_stayed' : 'you_folded';
    }

    label('status', t(status, {name: name(settled ? winners[0] : turn, 12)}), 14, 16, 24);
    if (detail) label('detail', t(detail, {step: view.seat + 1, total: players.length}), 14, 48, 19, '#ffd88f');

    if (settled && showdown.length > 0) {
      for (const [index, entry] of showdown.entries()) {
        const x = 14 + 188 * (index % 2);
        const y = 83 + 125 * Math.floor(index / 2);
        const winner = winners.includes(entry.seat);
        const color = winner ? '#ffd88f' : '#fff3db';
        label('seat_' + entry.seat, (winner ? '★ ' : '') + name(entry.seat, 11), x, y, 19, color);
        label('category_' + entry.seat, t(CATEGORIES[entry.category]), x, y + 23, 17, color);
        hand(entry.cards, entry.seat, x + 25, y + 79, 54);
      }
    } else if (view.hand?.length) {
      label('private_hand', t('your_hand'), 14, 112, 22);
      hand(view.hand, viewer, 77, 215, 113, true);
      if (active) {
        label('help_stay', t('stay_help'), 14, 299, 19);
        label('help_fold', t('fold_help'), 14, 329, 19);
      }
    }

    if (active) {
      for (const id of ['stay', 'fold']) scene.controls.push({id, label: t(id), kind: 'button'});
      const event = message.event;
      if (event?.type === 'tap' && (event.id === 'stay' || event.id === 'fold')) {
        return {scene, make_move: {stay: event.id === 'stay'}};
      }
    }
    return {scene};
  }
};
