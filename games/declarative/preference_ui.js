const SUITS = '♣♦♥♠';
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const suitOf = card => Math.floor(card / 13);

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    if (!Array.isArray(view.tricks)) return {scene};

    const acting = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(acting) && acting === state.acting_for_player_index;
    const over = state.status === 'over';
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const player = seat => {
      const name = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const letters = Array.from(name);
      return letters.length > 12 ? letters.slice(0, 11).join('') + '…' : name;
    };

    const cream = '#fff5df', gold = '#ffd881', mint = '#c7e3d6';
    const label = (id, content, x, y, font_size, color = cream) =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const actions = new Map();
    const permitted = new Map();
    for (const move of active ? (view.options || []) : []) {
      if (move.card !== undefined || move.discard !== undefined) {
        permitted.set(move.card ?? move.discard, move);
        continue;
      }
      const id = move.pass ? 'pass' : move.bid !== undefined ? 'bid_' + move.bid : 'trump_' + move.trump;
      const content = move.pass ? text('table_pass') : move.bid !== undefined
        ? text('table_bid', {n: move.bid}) : text('table_trump', {suit: SUITS[move.trump]});
      scene.controls.push({id, label: content, kind: 'button'});
      actions.set(id, move);
    }

    const card = (value, x, y, move) => {
      const position = {x, y};
      const suit = suitOf(value);
      const face = RANKS[value % 13] + SUITS[suit];
      const red = suit === 1 || suit === 2;
      if (move) scene.pieces.push({id: 'halo_' + value, board: 'table', type: 'halo', position, actions: []});
      scene.pieces.push({id: 'card_' + value, board: 'table', type: red ? 'red_card' : 'black_card',
        position, text: face, actions: []});
      if (!move) return;
      const id = (move.card === undefined ? 'discard_' : 'play_') + value;
      scene.targets.push({id, board: 'table', position,
        hit_area: {x: -36, y: -41, width: 72, height: 82}, color: '#00000000',
        aria_label: text(move.card === undefined ? 'table_discard' : 'table_play', {card: face})});
      actions.set(id, move);
    };

    let status;
    if (over) {
      status = view.winners.length === 1 ? text('pref_made') :
        view.winners.length === 2 ? text('pref_defenders_win') : text('board_finished');
    } else {
      status = active ? text('board_turn') : Number.isInteger(acting)
        ? text('board_wait', {name: player(acting)}) : text('title');
    }
    label('status', status, 20, 14, 28, gold);
    const trickCount = view.tricks.reduce((sum, n) => sum + n, 0);
    const lead = view.table.length ? suitOf(view.table[0].card) : null;
    let prompt;
    if (over && view.winners.length) {
      prompt = text('pref_result', {name: player(view.solo), won: view.tricks[view.solo], target: view.bid});
    } else if (!over) {
      if (view.phase === 0) prompt = text(active ? 'pref_bid_prompt' : 'pref_bidding');
      if (view.phase === 1) prompt = text(active ? 'pref_trump_prompt' : 'pref_choosing_trump');
      if (view.phase === 3) prompt = active ? text('pref_discard_prompt', {n: view.hand.length - 10}) : text('pref_discarding');
      if (view.phase === 2) {
        if (!active) prompt = text('table_trick', {n: trickCount + 1});
        else if (lead === null) prompt = text('pref_lead');
        else if ([...permitted.keys()].every(value => suitOf(value) === lead)) prompt = text('pref_follow', {suit: SUITS[lead]});
        else if ([...permitted.keys()].every(value => suitOf(value) === view.trump)) prompt = text('pref_must_trump', {suit: SUITS[view.trump]});
        else prompt = text('pref_any_card');
      }
    }
    if (prompt) label('prompt', prompt, 20, 50, 22);

    view.tricks.forEach((count, seat) => {
      const x = 20 + seat * 151;
      label('seat_' + seat, player(seat), x, 92, 20, seat === acting ? gold : cream);
      label('tricks_' + seat, text('pref_tricks', {n: count}), x, 118, 16, mint);
    });

    if (view.phase === 0) {
      label('auction', view.bid
        ? text('pref_high_bid', {name: player(view.solo), n: view.bid}) : text('pref_opening'), 20, 160, 22);
      if (view.auction_action) {
        const {seat, bid} = view.auction_action;
        label('auction_action', text(bid ? 'pref_bid_action' : 'pref_pass_action', {name: player(seat), n: bid}),
          20, 207, 21, mint);
      }
    } else {
      label('contract', text('pref_contract', {name: player(view.solo), n: view.bid}), 20, 160, 21);
      if (view.trump < 4) label('trump', text('table_trump', {suit: SUITS[view.trump]}), 330, 160, 21, gold);
    }

    if (view.phase === 1) {
      label('talon', text('pref_talon'), 20, 207, 20, mint);
      if (view.passes === view.tricks.length) label('all_passed', text('pref_all_passed'), 20, 250, 20, mint);
    }
    if (view.phase === 3 && active) label('talon', text('pref_talon_added'), 20, 207, 21, mint);
    if (view.phase === 2) {
      const completed = view.last_trick;
      const current = view.table.length > 0;
      const shown = current ? view.table : completed?.cards || [];
      if (shown.length) {
        label('trick', text('table_trick', {n: trickCount + Number(current)}), 20, 203, 19, mint);
        shown.forEach(({card: value, seat}, index) => {
          const x = 240 + (index - (shown.length - 1) / 2) * 135;
          card(value, x, 272);
          label('played_' + seat, player(seat), x - 50, 317, 16,
            !current && completed.winner === seat ? gold : cream);
        });
      }
      if (completed) label('trick_result', text('pref_took', {name: player(completed.winner), n: trickCount}),
        20, 341, 19, gold);
    }

    const hand = [...view.hand].sort((a, b) => a - b);
    if (hand.length) label('hand', text('table_hand'), 20, 376, 20, mint);
    hand.forEach((value, index) => {
      const column = index % 6;
      const count = Math.min(hand.length - (index - column), 6);
      const x = 240 + (column - (count - 1) / 2) * 76;
      card(value, x, 441 + Math.floor(index / 6) * 90, permitted.get(value));
    });

    const move = active && message.event?.type === 'tap' ? actions.get(message.event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
