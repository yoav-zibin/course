const SUITS = ['♣', '♦', '♥', '♠'];
const SUIT_NAMES = ['clubs', 'diamonds', 'hearts', 'spades'];
const RANKS = ['two', 'three', 'four', 'five', 'six', 'queen', 'jack', 'king', 'seven', 'ace'];
const VALUES = [0, 0, 0, 0, 0, 2, 3, 4, 10, 11];
const GOLD = '#f5d48a';

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: [], controls: []};
    if (!view.phase) return {scene};

    const acting = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && seat >= 0 && seat === acting && seat === view.seat;
    const choices = active ? view.choices : [];
    const players = state.players || [];
    const teamGame = view.counts.length === 4;
    const playing = view.phase === 'play';
    const settled = view.phase === 'between' || view.phase === 'over';
    const name = index => players[index]?.name || text('player', {n: index + 1});
    const short = (index, length = 13) => {
      const chars = Array.from(name(index));
      return chars.length > length ? chars.slice(0, length - 1).join('') + '…' : chars.join('');
    };
    const side = index => teamGame ? text('team', {n: index + 1}) : short(index, 20);
    const label = (id, content, x, y, font_size = 20, color = '#fff5df') =>
      scene.labels.push({id, text: content, x, y, font_size, color});

    const moves = new Map();
    const card = (id, value, x, y, scale = 1, highlight = false, move) => {
      const suit = Math.floor(value / 10);
      const rank = RANKS[value % 10];
      const position = {x, y};
      if (highlight) scene.pieces.push({id: id + '_rim', board: 'table', type: 'halo', position, scale, actions: []});
      const cardName = text('card_name', {rank: text(rank), suit: text(SUIT_NAMES[suit])});
      scene.pieces.push({
        id, board: 'table', type: suit === 1 || suit === 2 ? 'red_card' : 'black_card',
        position, scale, text: text('rank_' + rank) + SUITS[suit],
        aria_label: text('card_label', {card: cardName, points: VALUES[value % 10]}),
        actions: move ? ['tap'] : [],
      });
      if (move) moves.set(id, move);
    };

    if (view.phase === 'over') {
      label('status', text('match_winner', {team: side(view.winner_team)}), 16, 13, 25, GOLD);
    } else if (state.replay) {
      label('status', text('replay', {index: state.replay.index, total: state.replay.total}), 16, 13, 22);
    } else if (!playing && !settled) {
      label('status', text(view.phase === 'setup' ? 'setup' : 'deal_cards'), 16, 13, 25);
      if (!active && Number.isInteger(acting)) label('waiting', text('waiting_for', {name: short(acting, 20)}), 16, 47);
    } else if (settled) {
      label('status', text('deal_done'), 16, 13, 25, GOLD);
      if (!active && Number.isInteger(acting)) label('waiting', text('waiting_for', {name: short(acting, 20)}), 16, 46);
    } else if (Number.isInteger(acting)) {
      label('status', active ? text('your_move') : text(view.trick.length ? 'waiting_for' : 'lead_prompt',
        {name: short(acting, 20)}), 16, 13, 24, active ? GOLD : '#fff5df');
    }

    label('target', text('target'), 16, 76, 17, '#c7ded6');
    view.games.forEach((score, index) => {
      const x = 16 + index * 244;
      const seats = teamGame ? [index, index + 2] : [index];
      label('side_' + index, teamGame
        ? text('bisca_partners', {team: side(index), names: seats.map(i => short(i, 9)).join(' · ')})
        : side(index), x, 103, 17, seats.includes(acting) ? GOLD : '#fff5df');
      label('games_' + index, text('bisca_games', {n: score}), x, 127, 19);
      if (settled) label('points_' + index, text('bisca_deal_score',
        {points: view.points[index], tricks: view.tricks[index], award: view.award[index]}), x, 153, 16);
      else if (playing) label('tricks_' + index, text('tricks_hidden', {n: view.tricks[index]}), x, 153, 16);
    });

    const playChoices = new Map(choices.filter(move => move.type === 'play').map(move => [move.card, move]));
    if (playing) {
      label('trump', text('table_trump', {suit: SUITS[view.trump]}), 16, 187, 20, GOLD);
      label('stock', text('deal_stock', {deal: view.round, cards: view.stock}), 251, 187, 19);
      if (view.trumpAvailable) card('trump_card', view.trumpCard, 190, 201, 0.48);
      if (view.hand.length) {
        view.hand.forEach((value, i) => {
          const move = playChoices.get(value);
          card('hand_' + value, value, 250 + (i - (view.hand.length - 1) / 2) * 116, 270, 1, !!move, move);
        });
      } else if (view.seat < 0) {
        label('spectator', text('spectator'), 16, 250, 19);
      }
      label('current', text('current_trick'), 16, 328, 19, '#c7ded6');
    }

    const showTrick = (id, entries, y, winner) => entries.forEach(({seat: player, card: value}, i) => {
      const x = 16 + i * 120;
      card(id + '_' + player, value, x + 24, y, 0.60, player === winner);
      label(id + '_player_' + player, short(player, 11), x, y + 28, 15, player === winner ? GOLD : '#fff5df');
    });
    if (playing) showTrick('current_card', view.trick, 381);
    if (playing || settled) {
      const y = playing ? 435 : 221;
      const summary = view.lastWinner >= 0 ? text('last_winner', {name: short(view.lastWinner, 20)}) : text('no_last');
      label('last', summary, 16, y, 19, view.lastWinner >= 0 ? GOLD : '#c7ded6');
      showTrick('last_card', view.lastTrick, y + 53, view.lastWinner);
    }
    if (settled && !view.award.some(Boolean)) label('tie', text('tied_deal'), 16, 189, 19);

    for (const move of choices) {
      if (move.type === 'play') continue;
      const key = move.type === 'ready' ? 'ready' : view.phase === 'deal' ? 'deal_cards' : 'next_deal';
      scene.controls.push({id: key, label: text(key), kind: 'button'});
      moves.set(key, move);
    }
    const move = message.event?.type === 'tap' ? moves.get(message.event.id) : undefined;
    return move ? {scene, make_move: move} : {scene};
  },
};
