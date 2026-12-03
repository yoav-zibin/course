const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['♣', '♦', '♥', '♠'];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const viewer = state.acting_for_player_index ?? state.my_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const players = state.players || [];
    const active = state.status === 'ongoing' && !state.replay &&
      turn != null && state.acting_for_player_index === turn;
    const over = state.status === 'over';
    const settled = over && view.seat === players.length && players.length > 0;
    const stayed = view.stayed || [];
    const winners = view.winners || [];
    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g,
      (token, name) => args[name] ?? token);
    const label = (id, text, x, y, font_size, color = '#fff0dc') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const playerName = seat => {
      const chars = Array.from(players[seat]?.name || '');
      return chars.length > 16 ? chars.slice(0, 15).join('') + '…' : chars.join('');
    };

    let status = 'board_finished';
    let detail;
    if (!over) {
      status = active ? 'board_turn' : 'board_wait';
      if (turn == null) status = 'waiting_table';
      if (active) detail = 'secret_choice';
    } else if (settled) {
      status = winners.length === 1 ? 'board_wins' : 'board_draw';
      detail = stayed.length === 0 ? 'all_folded' :
        stayed.length === 1 ? 'only_stayed' :
        winners.length === 1 ? 'best_hand' : 'tied_hands';
    }
    label('status', t(status, {name: playerName(over ? winners[0] : turn)}), 14, 12, 27);
    if (detail) label('detail', t(detail), 14, 48, 20, '#f3cf8b');

    for (const [seat, player] of players.entries()) {
      const x = 14 + 232 * (seat % 2);
      const y = 86 + 119 * Math.floor(seat / 2);
      const isViewer = seat === viewer;
      const revealed = settled ? view.showdown?.[seat] : null;
      const cards = revealed ?? (isViewer ? view.hand : null);
      const count = view.counts?.[seat] ?? cards?.length ?? 0;
      let badge = 'waiting_seat';
      if (settled) {
        badge = !stayed.includes(seat) ? 'folded' : !winners.includes(seat) ? 'stayed' :
          winners.length === 1 ? 'winner' : 'tied';
      } else if (over) {
        badge = isViewer ? 'your_hand' : null;
      } else if (isViewer && view.decision != null) {
        badge = view.decision ? 'you_stayed' : 'you_folded';
      } else if (seat === turn) {
        badge = 'choosing';
      } else if (seat < view.seat) {
        badge = 'choice_locked';
      } else if (isViewer) {
        badge = 'your_hand';
      }
      const highlight = (seat === turn && !over) || (settled && winners.includes(seat));
      const marker = player.player_index ?? seat;
      const name = playerName(seat);
      const nameSize = Math.min(21, 212 / Math.max(1, Array.from(name).length));
      label('seat_' + marker, name, x, y, nameSize, highlight ? '#ffdb88' : '#fff0dc');
      if (badge) label('badge_' + marker, t(badge), x, y + 25, 18,
        highlight ? '#ffdb88' : '#e4eae4');

      for (let i = 0; i < count; i++) {
        const card = cards?.[i];
        const suit = Math.floor(card / 13);
        scene.pieces.push({id: 'card_' + marker + '_' + i, board: 'table',
          actions: [],
          type: card == null ? 'back' : suit === 1 || suit === 2 ? 'red' : 'dark',
          position: {x: x + 29 + 66 * i, y: y + 79},
          ...(card == null ? {} : {text: RANKS[card % 13] + SUITS[suit]})});
      }
    }

    if (active) {
      for (const id of ['stay', 'fold']) scene.controls.push({id, label: t(id), kind: 'button'});
      if (message.event?.type === 'tap' && ['stay', 'fold'].includes(message.event.id)) {
        return {scene, make_move: {stay: message.event.id === 'stay'}};
      }
    }
    return {scene};
  }
};
