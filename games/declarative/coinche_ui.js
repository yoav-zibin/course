const SUITS = ['♣', '♦', '♥', '♠'];
const RANKS = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const suitOf = card => SUITS[Math.floor(card / 13)];
const faceOf = card => RANKS[card % 13 - 5] + suitOf(card);

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const acting = state.turn_of_player_indices?.[0];
    const viewer = state.acting_for_player_index ?? state.my_player_index;
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(acting) && acting === state.acting_for_player_index;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const nameOf = (seat, limit = 15) => {
      const name = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const letters = Array.from(name);
      return letters.length > limit ? letters.slice(0, limit - 1).join('') + '…' : name;
    };
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const label = (id, content, x, y, font_size = 19, color = '#f5eedc') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const card = (id, value, position) => {
      const type = ['♥', '♦'].includes(suitOf(value)) ? 'red_card' : 'black_card';
      scene.pieces.push({id, board: 'table', type, position, text: faceOf(value), actions: []});
    };
    const playable = new Map();
    const control = (id, content, move) => {
      scene.controls.push({id, label: content, kind: 'button'});
      playable.set(id, move);
    };

    const phase = view.phase;
    const winningSeat = view.winners?.[0];
    if (over) {
      label('status', Number.isInteger(winningSeat) ? text('team_wins', {n: winningSeat % 2 + 1}) : text('board_finished'), 14, 12, 24);
    } else if (Number.isInteger(acting)) {
      const key = active ? phase === 0 ? 'your_bid' : phase === 1 ? 'choose_trump' : 'board_turn' : 'board_wait';
      label('status', text(key, {name: nameOf(acting)}), 14, 12, 24);
    }

    for (const side of [0, 1]) {
      const x = 14 + side * 200;
      const own = Number.isInteger(viewer) && viewer % 2 === side;
      const color = own ? '#a9efd1' : '#f5eedc';
      const key = own ? 'your_team' : 'team';
      label('team_' + side, text(key, {n: side + 1, points: view.points?.[side] ?? 0}), x, 48, 18, color);
      label('names_' + side, text('partnership', {first: nameOf(side, 8), second: nameOf(side + 2, 8)}), x, 73, 17, color);
    }

    if (phase === 0) {
      const content = view.bid ? text('high_bid', {n: view.bid, name: nameOf(view.solo)}) : text('bid_range');
      label('contract', content, 14, 106, 20, '#f3d183');
      label('auction_seat', text('bid_turn', {n: (view.steps ?? 0) + 1}), 14, 135, 17);
    } else if (view.bid) {
      const args = {team: view.solo % 2 + 1, n: view.bid};
      label('contract', text('contract', args), 14, 106, 20, '#f3d183');
      if (over) {
        const made = view.points[view.solo % 2] >= view.bid;
        label('contract_result', text(made ? 'contract_made' : 'contract_missed',
          {points: view.points[view.solo % 2], n: view.bid}), 14, 136, 18);
      } else if (phase === 1 && view.passes === 4) {
        label('auction_result', text('all_pass'), 14, 136, 17);
      }
      if (SUITS[view.trump]) {
        const trump = text('table_trump', {suit: SUITS[view.trump]});
        label('trump', trump, 275, 106, 18, '#f3d183');
      }
    }

    if (phase === 2) {
      const current = view.table || [];
      const previous = view.last_trick;
      const shown = current.length ? current : previous?.cards || [];
      const completed = (view.tricks?.[0] ?? 0) + (view.tricks?.[1] ?? 0);
      if (!over) {
        const key = current.length ? 'trick_led' : 'trick_lead';
        label('trick', text(key, {n: completed + 1, suit: current.length ? suitOf(current[0].card) : ''}), 14, 136, 18);
      }
      shown.forEach(({seat, card: value}, i) => {
        const x = 52 + i * 98;
        card('trick_' + value, value, {x, y: 196});
        label('played_' + i, nameOf(seat, 8), x - 36, 236, 16);
      });
      if (previous) {
        label('trick_result', text('trick_result', {name: nameOf(previous.winner), points: previous.points}), 14, 261, 18, '#f3d183');
      }
    }

    const options = active ? view.options || [] : [];
    const permitted = new Set(options.filter(move => move.card !== undefined).map(move => move.card));
    const hand = [...(view.hand || [])].sort((a, b) => a - b);
    if (hand.length && !over) {
      const heading = phase === 2 && active ? 'play_prompt' : 'table_hand';
      label('hand', text(heading), 14, phase === 2 ? 289 : 162, 19);
      const firstRow = phase === 2 ? 344 : 235;
      hand.forEach((value, i) => {
        const position = {x: 52 + (i % 4) * 98, y: firstRow + 79 * Math.floor(i / 4)};
        const id = 'play_' + value;
        if (permitted.has(value)) {
          scene.pieces.push({id: 'halo_' + value, board: 'table', type: 'halo', position, actions: []});
          scene.targets.push({id, board: 'table', position,
            hit_area: {x: -38, y: -36, width: 76, height: 72}, color: '#00000000',
            aria_label: text('table_play', {card: faceOf(value)})});
          playable.set(id, {card: value});
        }
        card('hand_' + value, value, position);
      });
    }
    for (const move of options) {
      if (move.pass) control('pass', text('table_pass'), move);
      if (move.bid !== undefined) control('bid_' + move.bid, text('table_bid', {n: move.bid}), move);
      if (move.trump !== undefined) control('trump_' + move.trump, text('table_trump', {suit: SUITS[move.trump]}), move);
    }
    const move = message.event?.type === 'tap' ? playable.get(message.event.id) : undefined;
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
