const SUIT = {c: '♣', d: '♦', h: '♥', s: '♠'};
const POINTS = {A: 11, '7': 10, K: 4, J: 3, Q: 2};
const face = card => card[0] + SUIT[card[1]];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state;
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    if (!view?.game_points) return {scene};

    const words = {...WORDS, ...state.strings};
    const text = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const gold = '#ffda91';
    const mint = '#bfeedd';
    const label = (id, value, x, y, font_size = 20, color = '#fff4df') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const shortName = (seat, limit = 16) => {
      const player = state.players?.find(player => player.player_index === seat);
      const name = player?.name || text('table_player', {n: seat + 1});
      const chars = Array.from(name);
      return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : name;
    };
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, type, board: 'table', position, actions: [], ...extra});
    const card = (value, position, deal = view.deal_number, opacity = 1) =>
      piece('card_' + deal + '_' + value, ['h', 'd'].includes(value[1]) ? 'red_card' : 'black_card',
        position, {text: face(value), opacity});

    const turn = view.to_play;
    const active = state.status === 'ongoing' && !state.replay && Number.isInteger(turn) &&
      view.my_seat === turn && state.acting_for_player_index === turn &&
      state.turn_of_player_indices?.includes(turn);
    const legal = new Set(active ? view.playable : []);
    const ownTeam = Number.isInteger(view.my_seat) ? view.my_seat % 2 : null;
    const winner = view.winner_team;
    let status = '';
    if (Number.isInteger(winner)) status = text('team_wins', {n: winner + 1});
    else if (state.status === 'over') status = text('board_finished');
    else if (state.replay) status = text('history');
    else if (active) status = text('board_turn');
    else if (Number.isInteger(turn)) status = text('board_wait', {name: shortName(turn)});
    label('status', status, 16, 12, 27, active || Number.isInteger(winner) ? gold : '#fff4df');
    label('deal', text('deal_number', {n: view.deal_number}), 16, 48, 19, mint);

    for (let team = 0; team < 2; team++) {
      const x = team === 0 ? 16 : 251;
      const color = winner === team ? gold : ownTeam === team ? mint : '#fff4df';
      label('team_' + team, text(ownTeam === team ? 'your_team' : 'team', {n: team + 1}), x, 77, 20, color);
      label('partners_' + team, shortName(team, 9) + ' / ' + shortName(team + 2, 9), x, 104, 16, color);
      label('match_' + team, text('match_points', {score: view.game_points[team], target: view.target}), x, 126, 18, color);
      label('deal_score_' + team, text('card_points', {score: view.deal_points[team]}), x, 151, 17, color);
    }

    const trump = SUIT[view.trump_suit];
    label('trump', view.trump_shown
      ? text('trump_shown', {suit: trump, card: face(view.trump_card)})
      : text('table_trump', {suit: trump}), 16, 181, 20, gold);
    const current = view.trick;
    const last = view.last_trick;
    const completed = view.tricks_won[0] + view.tricks_won[1];
    const previous = current.length === 0 && last;
    const table = previous ? last.cards : current;
    const led = current.length ? SUIT[current[0].card[1]] : null;
    const trickNumber = previous ? completed || 10 : completed + 1;
    const trickKey = previous ? 'previous_trick' : led ? 'trick_led' : 'table_trick';
    label('trick', text(trickKey, {n: trickNumber, suit: led}), 16, 215, 21);
    table.forEach(({seat, card: value}, i) => {
      const position = {x: 66 + i * 116, y: 278};
      const won = previous && seat === last.winner;
      if (won) piece('winning_card', 'halo', position);
      card(value, position, previous && completed === 0 ? view.deal_number - 1 : view.deal_number);
      label('played_' + seat, shortName(seat, 10), position.x - 40, 322, 16, won ? gold : '#fff4df');
    });
    if (last) {
      const points = last.cards.reduce((total, entry) => total + (POINTS[entry.card[0]] || 0), 0);
      label('last_trick', text('trick_result', {name: shortName(last.winner), points}), 16, 351, 19, gold);
    }
    if (view.last_deal) {
      const {points, awarded} = view.last_deal;
      label('last_deal', text('deal_result', {a: points[0], b: points[1], x: awarded[0], y: awarded[1]}),
        16, 378, 18, mint);
    }

    if (view.hand.length) {
      const hint = active
        ? (led ? (view.hand.some(value => value[1] === current[0].card[1]) ? 'follow_suit' : 'any_card') : 'lead_card')
        : 'table_hand';
      label('hand', text(hint, {suit: led}), 16, 413, 22, active ? gold : '#fff4df');
    }
    view.hand.forEach((value, i) => {
      const col = i % 5;
      const count = Math.min(5, view.hand.length - (i - col));
      const position = {x: 240 + (col - (count - 1) / 2) * 90, y: 479 + Math.floor(i / 5) * 86};
      const allowed = legal.has(value);
      if (allowed) piece('halo_' + value, 'halo', position);
      card(value, position, view.deal_number, active && !allowed ? 0.48 : 1);
      if (allowed) scene.targets.push({id: 'play_' + value, board: 'table', position,
        hit_area: {x: -41, y: -42, width: 82, height: 84}, color: '#00000000',
        aria_label: text('table_play', {card: face(value)})});
    });

    const event = message.event;
    const chosen = event?.type === 'tap' && event.id.startsWith('play_') ? event.id.slice(5) : null;
    return legal.has(chosen) ? {scene, make_move: {card: chosen}} : {scene};
  },
};
