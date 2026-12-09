const SUITS = '♣♦♥♠';
const RANKS = ['9', '10', 'J', 'Q', 'K', 'A'];
const suitOf = card => Math.floor(card / RANKS.length);
const face = card => RANKS[card % RANKS.length] + SUITS[suitOf(card)];
const effectiveSuit = (card, trump) => card % RANKS.length === 2 && suitOf(card) === (trump ^ 3)
  ? trump : suitOf(card);

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const scene = {pieces: [], labels: []};
    if (!Array.isArray(view.tricks_won)) return {scene};

    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = (seat, limit = 14) => {
      const full = state.players?.[seat]?.name || text('table_player', {n: seat + 1});
      const chars = Array.from(full);
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : full;
    };
    const label = (id, value, x, y, font_size = 18, color = '#fff5df') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const piece = (id, type, x, y, props = {}) =>
      scene.pieces.push({id, board: 'table', type, position: {x, y}, actions: [], ...props});
    const actions = new Map();
    const actionProps = (id, move) => {
      if (move) actions.set(id, move);
      return {actions: move ? ['tap'] : []};
    };
    const gold = '#ffdc91', mint = '#d3ede0';
    const actor = state.turn_of_player_indices?.[0];
    const over = view.over || state.status === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay &&
      Number.isInteger(actor) && actor === state.acting_for_player_index;
    const bidding = view.phase === 'bid';
    const choices = active ? view.choices || [] : [];
    const bidLabel = bid => bid.bid + SUITS[bid.trump];
    const teamTricks = [0, 1].map(team => view.tricks_won[team] + view.tricks_won[team + 2]);
    const winner = over && Number.isInteger(view.winner) ? view.winner : null;
    const status = winner !== null ? text('table_team_wins', {names: [winner, winner + 2].map(seat => name(seat, 10)).join(' · ')}) :
      over ? text('board_finished') : active ? text('board_turn') :
        Number.isInteger(actor) ? text('board_wait', {name: name(actor)}) : text('title');
    label('status', status, 14, 10, 23, gold);

    teamTricks.forEach((won, team) => {
      const x = 14 + team * 196;
      label('team_' + team, text(bidding ? 'be_team' : 'be_team_tricks', {n: team + 1, won}), x, 49, 17, mint);
      for (const seat of [team, team + 2]) {
        const y = 80 + (seat >= 2 ? 38 : 0);
        const focused = over ? team === winner : seat === actor;
        piece('seat_panel_' + seat, focused ? 'active_panel' : 'panel', x + 87, y + 13);
        const player = seat === view.your_seat ? text('be_you', {name: name(seat, 10)}) : name(seat, 12);
        label('seat_' + seat, player, x + 6, y + 3, 15, focused ? gold : undefined);
        const bid = view.bids_log.find(entry => entry.seat === seat);
        if (bidding && bid) {
          const value = bid.pass ? text('table_pass') : bidLabel(bid);
          piece('seat_bid_' + seat, 'bid_badge', x + 150, y + 13, {text: value});
        }
      }
    });

    const card = (value, x, y, {move, winning, dimmed} = {}) => {
      const id = 'card_' + value;
      if (winning || move) piece('halo_' + value, 'halo', x, y);
      piece(id, [1, 2].includes(suitOf(value)) ? 'red_card' : 'black_card', x, y, {
        text: face(value),
        aria_label: move ? text('table_play', {card: face(value)}) : face(value),
        opacity: dimmed ? 0.6 : 1,
        ...actionProps(id, move),
      });
    };

    const contract = view.contract;
    if (bidding) {
      label('auction', contract ? text('be_standing', {name: name(contract.seat, 12), bid: bidLabel(contract)}) :
        text('be_auction'), 14, 156, 19);
      if (active) {
        const pass = choices.find(move => move.pass);
        label('prompt', text(pass ? 'be_raise' : 'be_forced'), 14, 186, 16, mint);
        for (const move of choices) {
          if (move.pass) {
            piece('pass', 'pass_button', 200, 427, {text: text('table_pass'), ...actionProps('pass', move)});
          } else {
            const id = 'bid_' + move.bid + '_' + move.trump;
            piece(id, [1, 2].includes(move.trump) ? 'red_bid' : 'black_bid',
              45 + (move.bid - 1) * 62, 226 + move.trump * 49, {
                text: bidLabel(move),
                aria_label: text('table_bid', {n: bidLabel(move)}),
                ...actionProps(id, move),
              });
          }
        }
      }
    } else if (contract) {
      const trump = view.trump;
      const completed = teamTricks[0] + teamTricks[1];
      const current = view.trick;
      const previous = view.last_trick;
      // The last winner leads the new trick, or is the next turn when the table is clear.
      const lastWinner = previous.length ? current[0]?.seat ?? view.seat : null;
      const lead = current.length ? effectiveSuit(current[0].card, trump) : null;
      const follows = lead !== null && view.your_hand.some(value => effectiveSuit(value, trump) === lead);
      const shown = current.length ? current : previous;
      label('contract', text('be_contract', {n: contract.seat % 2 + 1, bid: contract.bid, suit: SUITS[trump]}), 14, 156, 19);
      const prompt = over ? text(teamTricks[contract.seat % 2] >= contract.bid ? 'be_made' : 'be_set',
        {won: teamTricks[contract.seat % 2], bid: contract.bid}) :
        active ? text(lead === null ? 'be_lead' : follows ? 'be_follow' : 'be_void', {suit: SUITS[lead]}) : '';
      if (prompt) label('prompt', prompt, 14, 186, 17, mint);
      label('trick', text(current.length || !previous.length ? 'be_trick' : 'be_previous',
        {n: completed + Number(current.length > 0 || !previous.length)}), 14, 222, 18, mint);
      shown.forEach(({card: value, seat}, index) => {
        const x = 54 + index * 97;
        card(value, x, 293, {winning: !current.length && seat === lastWinner});
        label('played_' + seat, name(seat, 9), x - 37, 335, 15);
      });
      if (lastWinner !== null) label('last_winner', text('be_won_trick',
        {name: name(lastWinner), n: completed}), 14, 366, 18, gold);
      if (over) {
        label('points', text('be_points', {n: contract.bid}), 14, 397, 17, mint);
      } else {
        label('bower', text('be_bower', {jack: 'J' + SUITS[trump ^ 3], suit: SUITS[trump]}), 14, 397, 16, mint);
      }
    }

    if (view.your_hand.length) {
      label('hand', text('table_hand'), 14, 456, 18, mint);
      const playable = new Map(choices.filter(move => move.card !== undefined).map(move => [move.card, move]));
      view.your_hand.forEach((value, index) => {
        const move = playable.get(value);
        card(value, 45 + index * 62, 520, {move, dimmed: active && !bidding && !move});
      });
    }
    const move = message.event?.type === 'tap' ? actions.get(message.event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
