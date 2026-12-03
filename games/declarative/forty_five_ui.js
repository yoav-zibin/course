const SUITS = '♣♦♥♠';
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const suitOf = card => Math.floor(card / RANKS.length);
const face = card => RANKS[card % RANKS.length] + SUITS[suitOf(card)];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const scene = {pieces: [], labels: []};
    if (!Array.isArray(view.scores)) return {scene};

    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = (seat, limit = 14) => {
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
    const actions = new Map();
    const actor = state.turn_of_player_indices?.[0];
    const viewer = state.acting_for_player_index ?? state.my_player_index;
    const over = state.status === 'over' || view.winners.length > 0;
    const active = state.status === 'ongoing' && !over && !state.replay &&
      Number.isInteger(actor) && actor === state.acting_for_player_index;
    const choices = active ? view.options : [];
    const exchanging = view.robber >= 0;
    const trump = SUITS[view.trump];
    const status = over ? (view.winners.length === 4 ? text('board_draw') :
      view.winners.length ? text('ff_team_wins', {n: view.winners[0] % 2 + 1}) : text('board_finished')) :
      Number.isInteger(actor) ? (active ? text('board_turn') : text('board_wait', {name: name(actor)})) : text('title');
    label('status', status, 16, 12, 25, gold);

    for (const [team, score] of view.scores.entries()) {
      const x = 16 + team * 194;
      const won = over && view.winners.length === 2 && view.winners.includes(team);
      label('score_' + team, text('ff_team_score', {n: team + 1, score}), x, 55, 21, won ? gold : mint);
      for (const [index, seat] of [team, team + 2].entries()) {
        const current = !over && actor === seat;
        const own = viewer === seat;
        if (current) piece('seat_focus', 'seat_focus', x + 85, 94 + index * 26);
        label('seat_' + seat, own ? text('ff_you', {name: name(seat, 10)}) : name(seat, 13),
          x + 5, 83 + index * 26, 17, current ? gold : undefined);
      }
    }

    label('deal', text('ff_deal', {n: view.round + 1}), 16, 147, 20, mint);
    label('trump', text('table_trump', {suit: trump}), 143, 147, 20, gold);
    if (view.up >= 0) label('turned', text('ff_turned', {card: face(view.up)}), 268, 147, 19, gold);
    else label('turned', text('ff_taken'), 268, 147, 18, mint);

    if (active) {
      const lead = view.trick[0]?.card;
      const led = lead === 38 ? view.trump : suitOf(lead);
      const prompt = exchanging ? text('ff_exchange') : lead === undefined ? text('ff_lead') :
        text(led === view.trump ? 'ff_follow_trump' : 'ff_follow_suit', {suit: SUITS[led]});
      label('prompt', prompt, 16, 181, 17, mint);
    } else if (!over && exchanging) {
      label('prompt', text('ff_deciding', {name: name(view.robber)}), 16, 181, 17, mint);
    }

    const drawCard = (prefix, value, x, y, {move, winner, dimmed} = {}) => {
      const id = prefix + '_' + value;
      if (move || winner) piece('halo_' + id, 'halo', x, y);
      if (move) actions.set(id, move);
      piece(id, [1, 2].includes(suitOf(value)) ? 'red_card' : 'black_card', x, y, {
        text: face(value),
        aria_label: move ? text(exchanging ? 'table_swap' : 'table_play', {card: face(value)}) : face(value),
        opacity: dimmed ? 0.55 : 1,
        actions: move ? ['tap'] : [],
      });
    };

    const previous = view.lastTrick;
    const current = view.trick.length > 0;
    const showingPrevious = !current && previous !== null;
    const trickNumber = showingPrevious ? previous.number :
      previous && previous.deal === view.round ? previous.number + 1 : 1;
    const shown = showingPrevious ? previous.cards : view.trick;
    label('trick', text(showingPrevious ? 'ff_last_trick' : 'table_trick', {n: trickNumber}), 16, 220, 19, mint);
    shown.forEach(({card, seat}, index) => {
      const x = 53 + index * 98;
      drawCard('played', card, x, 287, {winner: showingPrevious && seat === previous.winner});
      label('played_by_' + seat, name(seat, 9), x - 34, 333, 16);
    });
    if (previous) {
      label('result', text('ff_won_trick', {name: name(previous.winner), n: previous.number}), 16, 365, 20, gold);
      if (previous.bonus >= 0) {
        label('bonus', text('ff_bonus', {n: previous.bonus % 2 + 1}), 16, 393, 18, mint);
      }
    }

    if (view.hand.length) {
      label('hand', text('table_hand'), 16, 425, 19, mint);
      const playable = new Map(choices.filter(move => !move.pass).map(move => [move.card ?? move.swap, move]));
      view.hand.forEach((card, index) => {
        const move = playable.get(card);
        drawCard('hand', card, 200 + (index - (view.hand.length - 1) / 2) * 73, 492,
          {move, dimmed: active && !move});
      });
    }
    if (choices.some(move => move.pass)) {
      actions.set('keep_hand', {pass: true});
      piece('keep_hand', 'button', 200, 557, {text: text('ff_keep'), actions: ['tap']});
    }
    const move = message.event?.type === 'tap' ? actions.get(message.event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
