const WORDS = {"board_draw": "Draw", "board_finished": "Game over", "board_turn": "Your move", "board_wait": "Waiting for {name}", "board_wins": "{name} wins", "empty_table": "Table is clear", "gather_action": "Play a card. Higher rank takes the pair.", "hand_counts": "Cards in hand: {mine} – {theirs}", "hand_label": "Your hand", "hand_page": "Page {page} / {total}", "last_pickup": "{name} picked up the card.", "last_player": "{name} is the skitgubbe.", "last_trick_beaten": "{winner} beat the last card, so the trick is set aside.", "last_trick_beaten_short": "{winner} beat the card. Both were set aside.", "last_trick_bounce": "The last pair bounced — the cards stay on the table.", "last_trick_won": "{winner} took the last trick.", "must_beat": "Beat the top card or pick it up.", "out_count": "Set aside: {count}", "over": "The match is over.", "phase_one": "Phase 1 · Gathering", "phase_two": "Phase 2 · Shedding", "pickup_button": "Pick up the card", "pickup_only": "No card beats it. Pick it up.", "play_card": "Play {card}", "pool_counts": "Won cards: {mine} – {theirs}", "previous_trick": "Previous trick", "replay": "Viewing move {index} of {total} · read only", "seat_cards": "{name} · {count} in hand", "seat_won": "Won: {count}", "server_it_is_not_your_turn": "it is not your turn", "server_playing_from_the_stock_is_not_allowed_now": "playing from the stock is not allowed now", "server_send_a_card_or_an_action": "send a card or an action", "server_that_card_does_not_beat_the_card_on_the_table": "that card does not beat the card on the table", "server_that_card_is_not_in_your_hand": "that card is not in your hand", "server_that_is_not_a_valid_card": "that is not a valid card", "server_the_game_is_over": "the game is over", "server_there_is_no_card_to_pick_up": "there is no card to pick up", "server_you_cannot_pick_up_in_the_first_phase": "you cannot pick up in the first phase", "shed_lead": "Lead with any card.", "skitgubbe_line": "{name} is left holding cards — the skitgubbe.", "spectating": "You are spectating.", "stock_button": "Play the stock card", "stock_count": "Stock: {count}", "table_accept": "Accept trump", "table_bid": "Bid {n}", "table_cards_after": "More cards", "table_cards_before": "Previous cards", "table_count": "On the table · {count} cards", "table_hand": "Your hand", "table_label": "On the table", "table_pass": "Pass", "table_play": "Play {card}", "table_player": "Player {n}", "table_reveal_play": "Reveal trump and play {card}", "table_swap": "Exchange {card}", "table_team_wins": "{names} win", "table_trick": "Trick {n}", "table_trump": "Trump {suit}", "title": "Skitgubbe", "trump_holder": "{name} holds the face-down trump card", "trump_is": "Trump: {suit}", "trump_unknown": "Trump: hidden until phase 2", "waiting_for": "Waiting for {names}.", "waiting_platform": "Waiting for the platform…", "wins": "{name} wins!", "your_move": "Your move, {name}."};

const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const PAGE_SIZE = 12;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state;
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const label = (id, content, x, y, font_size = 24, color = '#fff5df', width = 572) => {
      const characters = Math.max(1, Array.from(content).length);
      const size = Math.min(font_size, Math.floor(width / (characters * 0.7)));
      scene.labels.push({id, text: content, x, y, font_size: size, color});
    };
    if (!view || !Array.isArray(view.hand_counts)) {
      label('waiting', text('waiting_platform'), 24, 20);
      return {scene};
    }

    const name = seat => {
      const chars = Array.from(state.players?.[seat]?.name || text('table_player', {n: seat + 1}));
      return chars.length > 15 ? chars.slice(0, 14).join('') + '…' : chars.join('');
    };
    const gathering = view.phase === 1;
    const hasWinner = view.winner === 0 || view.winner === 1;
    const done = hasWinner || state.status === 'over';
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = !done && !state.replay && state.status === 'ongoing' && Number.isInteger(seat) && seat === turn;
    const choices = active ? view.choices || [] : [];
    const moves = new Map(choices.filter(choice => choice.card).map(choice => [choice.card, choice]));
    const stock = choices.find(choice => choice.stock);
    const pickup = choices.find(choice => choice.pickup);
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const key = [state.move_count, state.my_player_index, seat, view.phase, !!state.replay].join(':');
    const hand = [...view.hand.filter(card => moves.has(card)), ...view.hand.filter(card => !moves.has(card))];
    const pages = Math.max(1, Math.ceil(hand.length / PAGE_SIZE));
    let page = key === previous?.key ? previous.page : 0;
    if (event === 'earlier') page--;
    if (event === 'later') page++;
    page = Math.max(0, Math.min(page, pages - 1));
    const actions = new Map();
    const control = (id, key, move) => {
      scene.controls.push({id, label: text(key), kind: 'button'});
      if (move) actions.set(id, move);
    };

    const face = card => card.slice(0, -1) + SUITS[card.slice(-1)];
    const cardPiece = (id, card, position, move) => {
      const red = /[HD]$/.test(card);
      if (move) scene.pieces.push({id: 'halo_' + id, board: 'table', type: 'halo', position});
      scene.pieces.push({id, board: 'table', type: red ? 'red_card' : 'black_card',
        position, text: face(card)});
      if (!move) return;
      const target = 'play_' + card;
      scene.targets.push({id: target, board: 'table', position,
        hit_area: {x: -44, y: -45.5, width: 88, height: 91}, color: '#00000000',
        aria_label: text('play_card', {card: face(card)})});
      actions.set(target, move);
    };

    label('phase', text(gathering ? 'phase_one' : 'phase_two'), 24, 15, 30, '#f4c76e');
    if (hasWinner) {
      label('status', text('board_wins', {name: name(view.winner)}), 24, 54, 28);
    } else if (done) {
      label('status', text('board_finished'), 24, 54, 28);
    } else if (Number.isInteger(turn)) {
      label('status', active ? text('board_turn') : text('board_wait', {name: name(turn)}), 24, 54, 28);
    }
    const perspective = state.replay
      ? text('replay', state.replay) : !Number.isInteger(state.my_player_index) ? text('spectating') : null;
    if (perspective) label('perspective', perspective, 24, 88, 20);
    const trump = gathering
      ? view.trump_holder == null ? text('trump_unknown') : text('trump_holder', {name: name(view.trump_holder)})
      : text('trump_is', {suit: SUITS[view.trump]});
    label('trump', trump, 24, 114, 24, '#f4c76e');
    label('count', text(gathering ? 'stock_count' : 'out_count',
      {count: gathering ? view.stock_count : view.out_count}), 420, 146, 21, '#c6e4d5', 176);
    view.hand_counts.forEach((count, player) => {
      label('seat_' + player, text('seat_cards', {name: name(player), count}), 24, 146 + 26 * player, 21, '#c6e4d5', gathering ? 240 : 380);
      if (gathering) label('pool_' + player, text('seat_won', {count: view.pool_counts[player]}),
        280, 146 + 26 * player, 21, '#c6e4d5', 130);
    });

    const previousTrick = view.last_trick;
    const last = gathering || view.out_count > 0 || previousTrick?.cards.length === 1 ? previousTrick : null;
    const table = view.table;
    const shown = table.length ? table : last?.cards || [];
    const visible = shown.slice(-6);
    const heading = table.length ? (table.length > visible.length ? 'table_count' : 'table_label') : visible.length ? 'previous_trick' : 'empty_table';
    label('table_heading', text(heading, {count: shown.length}), 24, 206, 23);
    visible.forEach(({card, player}, i) => {
      const x = 310 + (i - (visible.length - 1) / 2) * 96;
      cardPiece('table_' + card, card, {x, y: 278});
      label('played_' + i, name(player), x - 42, 325, 17, '#c6e4d5', 89);
    });
    if (last) {
      const feedback = !gathering && last.cards.length === 1
        ? text('last_pickup', {name: name(1 - last.cards[0].player)})
        : last.winner === -1 ? text('last_trick_bounce')
          : text(gathering ? 'last_trick_won' : 'last_trick_beaten_short',
            {winner: name(last.winner)});
      label('feedback', feedback, 24, 349, 22, '#f4c76e');
    }

    if (hasWinner) {
      label('instruction', text('last_player', {name: name(1 - view.winner)}), 24, 384, 23);
    } else if (active) {
      const instruction = gathering ? 'gather_action'
        : pickup ? moves.size ? 'must_beat' : 'pickup_only' : 'shed_lead';
      label('instruction', text(instruction), 24, 384, 24);
    }
    if (hand.length) {
      label('hand', text('hand_label'), 24, 418, 23, '#c6e4d5', 310);
      if (pages > 1) label('page', text('hand_page', {page: page + 1, total: pages}), 420, 418, 22, '#c6e4d5', 176);
    }
    const visibleHand = hand.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    visibleHand.forEach((card, i) => {
      const row = Math.floor(i / 6);
      const count = Math.min(6, visibleHand.length - row * 6);
      const x = 310 + ((i % 6) - (count - 1) / 2) * 96;
      cardPiece('hand_' + card, card, {x, y: 488 + row * 98}, moves.get(card));
    });
    if (stock) control('stock', 'stock_button', stock);
    if (pickup) control('pickup', 'pickup_button', pickup);
    if (page > 0) control('earlier', 'table_cards_before');
    if (page + 1 < pages) control('later', 'table_cards_after');
    const move = actions.get(event);
    return {scene, local_state: {key, page}, ...(move ? {make_move: move} : {})};
  }
};
