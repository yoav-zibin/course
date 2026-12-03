const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const face = card => card.slice(0, -1) + SUITS[card.slice(-1)];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const scene = {pieces: [], labels: [], controls: []};
    if (!view.trick) return {scene};

    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = (seat, limit = 13) => {
      const full = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const chars = Array.from(full);
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : full;
    };
    const gold = '#ffdc91';
    const mint = '#d3ede0';
    const label = (id, value, x, y, font_size = 18, color = '#fff5df') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, x, y, props = {}) =>
      scene.pieces.push({id, board: 'table', type, position: {x, y}, actions: [], ...props});
    const actor = state.turn_of_player_indices?.[0];
    const viewer = state.acting_for_player_index ?? state.my_player_index;
    const over = state.status === 'over' || view.phase === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay &&
      Number.isInteger(actor) && actor === state.acting_for_player_index;
    const ruff = view.phase === 'ruff';
    const selecting = active && ruff && view.selection?.key === 'discard';
    const count = view.selection?.max ?? 4;
    const key = `${state.move_count}:${viewer}:${view.phase}`;
    let picked = selecting && previous?.key === key ? previous.picked : [];
    const tap = message.event?.type === 'tap' ? message.event.id : '';
    const tapped = view.hand.find(card => tap === 'card_' + card);
    if (selecting && tapped) {
      if (picked.includes(tapped)) picked = picked.filter(card => card !== tapped);
      else if (picked.length < count) picked = [...picked, tapped];
    }
    const legal = new Set(active && !ruff ? view.choices.map(move => move.card) : []);

    const status = state.replay && !over ? text('rh_replay', state.replay) : over ? view.winner < 0 ? text('board_draw') : Number.isInteger(view.winner) ?
      text('rh_team_wins', {n: view.winner + 1}) : text('board_finished') :
      Number.isInteger(actor) ? active ? text('board_turn') : text('board_wait', {name: name(actor)}) : text('title');
    label('status', status, 12, 10, 23, gold);

    for (const team of [0, 1]) {
      const x = 12 + team * 190;
      const tricks = view.tricks[team];
      const honours = view.honours[team];
      const points = honours === 4 ? 4 : honours === 3 ? 2 : 0;
      const won = over && view.winner === team;
      label('team_' + team, text('rh_team', {n: team + 1}), x, 44, 19, won ? gold : mint);
      for (const [index, seat] of [team, team + 2].entries()) {
        const player = viewer === seat ? text('rh_you', {name: name(seat, 9)}) : name(seat, 12);
        const current = !over && !state.replay && actor === seat;
        const y = 73 + index * 23;
        if (current) piece('seat_focus', 'seat_focus', x + 86, y + 10);
        label('seat_' + seat, text('player_line', {name: player, count: view.hand_counts[seat]}),
          x + 4, y, 16, current ? gold : undefined);
      }
      label('tricks_' + team, text(over ? 'rh_trick_points' : 'rh_tricks',
        {n: tricks, points: Math.max(0, tricks - 6)}), x, 123, 16);
      if (!ruff) label('honours_' + team, text('rh_honours', {n: honours, points}), x, 146, 16);
      if (over) label('total_' + team, text('rh_total', {points: view.scores[team]}), x, 169, 20, won ? gold : mint);
    }

    label('trump', text('trump', {suit: SUITS[view.trump]}), 12, 204, 19, gold);
    if (ruff) {
      label('turned', text('rh_turned', {card: face(view.trump_card)}), 202, 204, 18, mint);
      label('stock', text(selecting ? 'rh_stock_you' : 'rh_stock_other', {name: name(view.ruffer)}),
        12, 234, 18, mint);
    }

    const draw = (card, x, y, {highlight, selected, action, dimmed} = {}) => {
      if (highlight) piece('halo_' + card, selected ? 'selected' : 'halo', x, y);
      piece('card_' + card, /[HD]$/.test(card) ? 'red_card' : 'black_card', x, y, {
        text: face(card), aria_label: action ? text(action, {card: face(card)}) : face(card),
        opacity: dimmed ? 0.53 : 1, actions: action ? ['tap'] : [],
      });
    };
    const current = view.trick.cards;
    const last = view.last_trick;
    if (!ruff) {
      const showingLast = current.length === 0 && last !== null;
      const number = view.trick_number + (showingLast ? 0 : 1);
      label('trick', text(showingLast ? 'rh_last_trick' : 'table_trick', {n: number}), 12, 234, 19, mint);
      const shown = showingLast ? last.cards : current;
      shown.forEach(({card, player}, index) => {
        const x = 51 + index * 96;
        draw(card, x, 301, {highlight: showingLast && player === last.winner});
        label('played_' + player, name(player, 9), x - 34, 341, 15);
      });
      if (last) label('result', text('last_trick', {winner: name(last.winner)}), 12, 366, 18, gold);
    }

    if (selecting) {
      label('discard_count', text('rh_discard_count', {n: picked.length, total: count}), 12, 264, 23, gold);
      label('selection_hint', text(picked.length === count ? 'rh_discard_ready' : 'rh_discard_pick'),
        12, 301, 17, mint);
      if (picked.length === count) scene.controls.push({id: 'stage_submit', kind: 'button', label: text('rh_confirm')});
    } else if (active && !ruff) {
      const led = current[0]?.card.slice(-1);
      const key = !led ? 'rh_lead' : view.hand.some(card => card.endsWith(led)) ? 'rh_follow' : 'rh_void';
      label('prompt', text(key, {suit: SUITS[led]}), 12, 392, 18, mint);
    }

    if (view.hand.length) {
      label('hand', text('hand_label'), 12, ruff ? 342 : 422, 18, mint);
      view.hand.forEach((card, index) => {
        const selected = picked.includes(card);
        const canPick = selecting && (selected || picked.length < count);
        const playable = legal.has(card);
        draw(card, 37 + (index % 6) * 63, (ruff ? 404 : 484) + Math.floor(index / 6) * 75 - (selected ? 6 : 0), {
          highlight: canPick || playable, selected,
          action: canPick ? selected ? 'rh_unselect' : 'select_card' : playable ? 'play_card' : null,
          dimmed: active && !canPick && !playable,
        });
      });
    }

    const move = selecting && tap === 'stage_submit' && picked.length === count ? {discard: picked} :
      legal.has(tapped) ? {card: tapped} : null;
    return {scene, local_state: {key, picked}, ...(move ? {make_move: move} : {})};
  }
};
