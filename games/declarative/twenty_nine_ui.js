// Render only the viewer's hand and the moves supplied by the rules.
const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const viewer = state.acting_for_player_index ?? state.my_player_index;
    const acting = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && Number.isInteger(acting) &&
      acting === state.acting_for_player_index;
    const over = view.phase === 'over' || state.status === 'over';
    const moves = active ? view.choices || [] : [];
    const cardMoves = new Map(moves.filter(move => move.card).map(move => [move.card, move]));
    const scene = {pieces: [], labels: [], controls: []};
    const actions = new Map();
    const ivory = '#fff3dc';
    const gold = '#ffdb8a';
    const mint = '#b2dfcf';
    const glyphs = {S: '♠', H: '♥', D: '♦', C: '♣'};
    const face = value => value.slice(0, -1) + glyphs[value.slice(-1)];
    const suitName = suit => `${glyphs[suit]} ${text('suit_' + suit)}`;
    const name = (seat, limit = 15) => {
      const letters = Array.from(state.players?.[seat]?.name || text('table_player', {n: seat + 1}));
      return letters.length > limit ? letters.slice(0, limit - 1).join('') + '…' : letters.join('');
    };
    const label = (id, content, x, y, size = 21, color = ivory, width = 412) => {
      // The canvas does not wrap captions. Reserve more space for wide scripts.
      const units = Array.from(content).reduce((sum, char) => sum +
        (/[\u2e80-\uffef]/.test(char) ? 1 : /[ il.:·]/.test(char) ? 0.31 : 0.61), 0);
      scene.labels.push({id, text: content, x, y, color, font_size: Math.min(size, width / Math.max(1, units))});
    };
    const piece = (id, type, x, y, display, move, ariaLabel = display) => {
      scene.pieces.push({
        id, type, board: 'table', position: {x, y}, text: display,
        ...(ariaLabel ? {aria_label: ariaLabel} : {}), actions: move ? ['tap'] : [],
      });
      if (move) actions.set(id, move);
    };
    const card = (value, x, y, move, won = false, inHand = false) => {
      const id = 'card_' + value;
      const red = value.endsWith('H') || value.endsWith('D');
      const idle = inHand && active && view.phase === 'play' && !move;
      if (move || won) piece('rim_' + value, won ? 'winner' : 'legal', x, y, '');
      piece(id, (red ? 'red' : 'black') + (idle ? '_idle' : ''), x, y, face(value), move,
        move ? text(move.ask ? 'table_reveal_play' : 'play_card', {card: face(value)}) : face(value));
    };
    const control = (id, key, move, args) => {
      scene.controls.push({id, kind: 'button', label: text(key, args)});
      actions.set(id, move);
    };

    const winner = view.winner_team;
    const bidder = view.bidder;
    const bidTeam = Number.isInteger(bidder) ? bidder % 2 : null;
    const sides = [0, 1].map(team => [name(team, 12), name(team + 2, 12)].join(' · '));
    const auction = view.phase === 'bid';
    const choosingTrump = view.phase === 'trump';
    const phaseKey = auction ? 'auction' : choosingTrump ? 'choose_trump' :
      view.phase === 'pair' ? 'pair_button' : 'play_phase';
    const current = view.trick?.cards || [];
    const last = view.last_trick;
    const led = current[0]?.card.slice(-1);
    const canFollow = led && view.hand?.some(value => value.endsWith(led));
    const forced = auction && moves.length === 1 && moves[0].bid === 15;

    if (over) {
      label('status', Number.isInteger(winner) ? text('table_team_wins', {names: sides[winner]}) :
        text('board_finished'), 14, 11, 28, gold);
      if (bidTeam !== null) label('instruction', text(winner === bidTeam ? 'made' : 'missed',
        {points: view.points[bidTeam], goal: view.requirement}), 14, 47, 22);
    } else if (view.phase) {
      label('status', Number.isInteger(acting) ?
        text(active ? 'turn_now' : 'turn_wait', {name: name(acting)}) : text('waiting_platform'),
        14, 11, 28, active ? gold : ivory);
      let hint = phaseKey;
      if (active) {
        if (auction) hint = forced ? 'forced_bid' : 'bid_hint';
        else if (view.phase === 'pair') hint = 'pair_hint';
        else if (view.phase === 'play') hint = cardMoves.size && moves[0].ask ? 'reveal_hint' :
          canFollow ? 'follow_hint' : led ? 'any_hint' : 'lead_hint';
      }
      label('instruction', text(hint, {suit: led ? suitName(led) : ''}), 14, 47, 22, mint);
    }

    if (view.points) sides.forEach((names, team) => {
      const color = viewer % 2 === team && Number.isInteger(viewer) ? mint : ivory;
      label('team_' + team, names, 14, 88 + team * 28, 20, color, 235);
      label('score_' + team, text('team_score', {points: view.points[team], tricks: view.tricks_won[team]}),
        255, 88 + team * 28, 20, color, 171);
    });
    if (view.phase) {
      const contract = bidTeam !== null && view.requirement !== null ? text('target', {
        name: name(bidder), goal: view.requirement,
      }) : view.high_bid ? text('contract_bid', {bid: view.high_bid, name: name(view.high_bidder)}) : text('no_bid');
      label('contract', contract, 14, 151, 21, gold);
      if (!auction && !choosingTrump) {
        const trump = view.trump ? text(view.trump_revealed || over ? 'trump_is' : 'private_trump',
          {suit: suitName(view.trump)}) : text('trump_hidden');
        label('trump', trump, 14, 178, 20, mint);
        if (Number.isInteger(view.pair_declared_by)) label('pair', text('pair_by', {name: name(view.pair_declared_by, 11)}),
          247, 178, 19, gold, 179);
      }
    }

    if (auction) {
      const bids = moves.filter(move => move.bid);
      bids.forEach((move, index) => {
        const row = Math.floor(index / 5);
        const columns = Math.min(5, bids.length - row * 5);
        piece('bid_' + move.bid, 'bid', 220 + (index % 5 - (columns - 1) / 2) * 81,
          231 + row * 42, String(move.bid), move, text('bid_button', {bid: move.bid}));
      });
      const pass = moves.find(move => move.pass);
      if (pass) control('pass', 'pass_button', pass);
    } else if (choosingTrump) {
      moves.forEach(move => control('trump_' + move.trump, 'trump_is', move, {suit: suitName(move.trump)}));
    } else if (view.phase) {
      const showingLast = !current.length && last;
      const trick = showingLast ? last.cards : current;
      const trickNumber = (view.trick_number || 0) + (showingLast ? 0 : 1);
      label('trick', text(showingLast ? 'completed_trick' : 'trick_progress', {n: Math.min(8, trickNumber)}),
        14, 211, 21, gold);
      trick.forEach(({card: value, player}, i) => {
        const x = 220 + (i - (trick.length - 1) / 2) * 99;
        const won = showingLast && player === last.winner;
        card(value, x, 269, null, won);
        label('played_' + i, name(player, 10), x - 43, 306, 19, won ? gold : ivory, 86);
      });
      if (last) {
        const values = {J: 3, '9': 2, A: 1, '10': 1};
        const points = last.cards.reduce((sum, entry) => sum + (values[entry.card.slice(0, -1)] || 0),
          over && view.trick_number === 8 ? 1 : 0);
        label('feedback', text('trick_won', {name: name(last.winner), points}), 14, 330, 21, gold);
      }
      if (view.phase === 'pair') moves.forEach(move =>
        control(move.pair ? 'declare_pair' : 'skip_pair', move.pair ? 'pair_button' : 'no_pair_button', move));
    }

    if (view.hand?.length) {
      label('hand', text('hand_label'), 14, 363, 21, mint);
      view.hand.forEach((value, index) => {
        const row = Math.floor(index / 4);
        const columns = Math.min(4, view.hand.length - row * 4);
        card(value, 220 + (index % 4 - (columns - 1) / 2) * 99, 421 + row * 68, cardMoves.get(value), false, true);
      });
    }
    const move = active && message.event?.type === 'tap' ? actions.get(message.event.id) : null;
    return move ? {scene, make_move: move} : {scene};
  },
};
