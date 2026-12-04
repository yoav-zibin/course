const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['♣', '♦', '♥', '♠'];
const rank = card => RANKS[card % 13];
const face = card => rank(card) + SUITS[Math.floor(card / 13)];
const teamColor = ['#f8d994', '#a6eadf'];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay &&
      state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = (index, limit = 16) => {
      const chars = Array.from(state.players?.[index]?.name || text('table_player', {n: index + 1}));
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : chars.join('');
    };
    const team = index => text(index % 2 === 0 ? 'team_a' : 'team_b');
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const label = (id, value, x, y, font_size = 20, color = '#f7efdc') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, position, value) => {
      scene.pieces.push({id, board: 'table', type, position, ...(value ? {text: value} : {})});
    };
    const drawCard = (card, position, highlight) => {
      if (highlight) piece('halo_' + card, 'halo', position);
      const suit = Math.floor(card / 13);
      piece('card_' + card, suit === 1 || suit === 2 ? 'red_card' : 'black_card', position, face(card));
    };

    const turn = state.turn_of_player_indices?.[0];
    const winners = view.winners || [];
    const over = state.status === 'over';
    const status = over ? (
      winners.length === 4 ? text('board_draw') :
      winners.length === 2 ? text('team_wins', {team: team(winners[0])}) : text('board_finished')
    ) : active ? text('board_turn') :
      Number.isInteger(turn) ? text('board_wait', {name: name(turn)}) : text('board_finished');
    label('status', status, 12, 12, 25);
    for (const index of [0, 1]) {
      const x = 12 + index * 208;
      const color = teamColor[index];
      label('score_' + index, text('team_score', {team: team(index), n: view.scores?.[index] ?? 0}), x, 57, 20, color);
      label('roster_' + index, name(index, 9) + ' / ' + name(index + 2, 9), x, 86, 16);
    }

    const current = view.trick || [];
    const last = view.lastTrick;
    const trick = current.length ? current : last?.cards || [];
    const lead = trick[0]?.card;
    const winning = current.length ? current.reduce((winner, entry) => rank(entry.card) === rank(lead) ? entry.seat : winner, current[0].seat) : last?.winner;
    const heading = current.length ? text('lead_rank', {rank: rank(lead)}) :
      text(last ? 'last_trick' : 'opening_trick');
    label('trick_heading', heading, 12, 126, 22);
    if (current.length) {
      label('trick_leader', text('trick_leader', {name: name(winning)}), 12, 156, 18, teamColor[winning % 2]);
    }
    trick.forEach((entry, index) => {
      const x = 57 + index * 102;
      drawCard(entry.card, {x, y: 221}, entry.seat === winning);
      label('played_' + index, name(entry.seat, 8), x - 39, 260, 15, teamColor[entry.seat % 2]);
    });
    if (last) {
      label('trick_result', text('trick_result', {name: name(last.winner, 12), n: last.points}),
        12, 287, 19, teamColor[last.winner % 2]);
    }

    label('stock', text('stock_count', {n: view.remaining ?? 0}), 12, 323, 18);
    const viewer = seat ?? state.my_player_index;
    const cards = view.hand || [];
    if (cards.length && Number.isInteger(viewer)) {
      label('hand', text('team_hand', {team: team(viewer)}), 12, 355, 21, teamColor[viewer % 2]);
    }

    const options = active ? view.options || [] : [];
    const moves = new Map();
    const playable = new Set(options.map(move => move.card));
    const sortedCards = [...cards].sort((a, b) => (a % 13) - (b % 13) || a - b);
    sortedCards.forEach((card, index) => {
      const position = {x: 210 + (index - (cards.length - 1) / 2) * 68, y: 431};
      const legal = playable.has(card);
      drawCard(card, position, legal);
      if (!legal) return;
      const id = 'play_' + card;
      scene.targets.push({id, board: 'table', position,
        hit_area: {x: -32, y: -41, width: 64, height: 82}, color: '#00000000',
        aria_label: text('table_play', {card: face(card)})});
      moves.set(id, {card});
    });
    if (options.some(move => move.dark)) {
      scene.controls.push({id: 'play_stock', label: text('table_dark'), kind: 'button'});
      moves.set('play_stock', {dark: true});
    } else if (active && !current.length && view.repeat >= 3 &&
        (view.remaining > 0 || cards.length !== playable.size)) {
      label('lead_rule', text('lead_rule'), 12, 479, 17);
    }
    const move = message.event?.type === 'tap' ? moves.get(message.event.id) : null;
    return move ? {scene, make_move: move} : {scene};
  }
};
