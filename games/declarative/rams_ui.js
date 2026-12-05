// The authored package supplies WORDS with the localized string keys.
const SUITS = ['♣', '♦', '♥', '♠'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const suitOf = card => Math.floor(card / RANKS.length);

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state;
    const scene = {pieces: [], labels: [], targets: [], controls: []};
    if (!view) return {scene};

    const text = (key, args = {}) => (state.strings?.[key] || WORDS[key])
      .replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = seat => {
      const player = state.players?.[seat]?.name?.trim();
      const chars = Array.from(player || text('table_player', {n: seat + 1}));
      return chars.length > 13 ? chars.slice(0, 12).join('') + '…' : chars.join('');
    };
    const ink = '#f7f4e9', muted = '#c5ddd1', gold = '#ffe1a0', mint = '#a9f5c9';
    const label = (id, content, x, y, size, color = ink) => {
      scene.labels.push({id, text: content, x, y, font_size: size, color});
    };
    const actions = new Map();
    const button = (id, key, move) => {
      actions.set(id, move);
      scene.controls.push({id, label: text(key), kind: 'button'});
    };
    const cardFace = value => RANKS[value % RANKS.length] + SUITS[suitOf(value)];
    const card = (value, x, y, {legal = false, dim = false, won = false} = {}) => {
      const position = {x, y};
      const id = 'card_' + value;
      const face = cardFace(value);
      const type = [1, 2].includes(suitOf(value)) ? 'red_card' : 'black_card';
      if (legal || won) {
        scene.pieces.push({id: 'halo_' + value, board: 'table', type: won ? 'won_halo' : 'halo', position,
          actions: []});
      }
      scene.pieces.push({id, board: 'table', type, position, text: face,
        opacity: dim ? 0.58 : 1, actions: []});
      if (legal) {
        const target = 'play_' + value;
        actions.set(target, {card: value});
        scene.targets.push({id: target, board: 'table', position,
          hit_area: {x: -28, y: -33, width: 56, height: 66},
          color: '#00000000', aria_label: text('table_play', {card: face})});
      }
    };

    const acting = state.turn_of_player_indices?.[0];
    const over = state.status === 'over' || view.winners.length > 0;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      Number.isInteger(acting) && state.acting_for_player_index === acting;
    const choosing = view.phase === 0;
    const completed = view.scores.reduce((sum, count) => sum + count, 0);
    const trump = SUITS[view.trump];
    const heading = view.winners.length === 1 ? text('board_wins', {name: name(view.winners[0])}) :
      view.winners.length > 1 ? text('board_draw') : over ? text('board_finished') :
      state.replay ? text('rams_replay', state.replay) :
      active ? text('board_turn') : Number.isInteger(acting) ? text('board_wait', {name: name(acting)}) :
      text('rams_goal');
    label('status', heading, 16, 10, 22, gold);
    label('phase', choosing ? text('rams_choice') :
      over ? text('rams_goal') : text('rams_trick', {n: completed + 1}), 16, 43, 16, muted);
    label('trump', text('table_trump', {suit: trump}), 226, 43, 16, gold);

    view.scores.forEach((score, seat) => {
      const x = 16 + (seat % 2) * 162;
      const y = 70 + Math.floor(seat / 2) * 20;
      const highlighted = over ? view.winners.includes(seat) : acting === seat;
      label('seat_' + seat, (seat + 1) + ' · ' + name(seat), x, y, 14, highlighted ? gold : muted);
      label('score_' + seat, String(score), x + 137, y, 15, highlighted ? gold : ink);
    });

    const current = view.trick;
    const last = view.lastTrick;
    const choice = view.lastChoice;
    if (choice) {
      label('choice_feedback', text(choice.swapped ? 'rams_swapped' : 'rams_kept',
        {name: name(choice.seat)}), 16, 182, 16, muted);
    }
    if (choosing) {
      label('table_status', text(view.canSwap ? 'rams_spare_ready' : 'rams_spare_taken'), 16, 151, 17);
    } else {
      if (last) label('feedback', text('rams_last', {name: name(last.winner), n: completed}), 16, 141, 16, gold);
      const shown = current.length ? current : last?.cards || [];
      shown.forEach(({seat, card: value}, index) => {
        const x = 172 + (index - (shown.length - 1) / 2) * 62;
        card(value, x, 205, {won: !current.length && seat === last?.winner});
        label('played_' + seat, String(seat + 1), x - 4, 238, 14, muted);
      });
    }

    if (choosing && active) {
      button('keep_hand', 'rams_keep', {discard: []});
      if (view.canSwap) button('swap_hand', 'rams_swap', {discard: view.hand});
    }
    const cards = [...view.hand].sort((a, b) => a - b);
    if (cards.length) {
      let hint = text('table_hand');
      if (active && !choosing) {
        if (!current.length) hint = text('rams_lead');
        else {
          const lead = suitOf(current[0].card);
          hint = cards.some(value => suitOf(value) === lead) ? text('rams_follow', {suit: SUITS[lead]}) :
            cards.some(value => suitOf(value) === view.trump) ? text('rams_trump', {suit: trump}) :
            text('rams_any');
        }
      }
      label('hand', hint, 16, 268, 18, active ? mint : muted);
      cards.forEach((value, index) => {
        const legal = active && !choosing && view.legal.includes(value);
        card(value, 172 + (index - (cards.length - 1) / 2) * 62, 328,
          {legal, dim: active && !choosing && !legal});
      });
    }

    const event = message.event;
    const move = event?.type === 'tap' && actions.get(event.id);
    return move ? {scene, make_move: move} : {scene};
  }
};
