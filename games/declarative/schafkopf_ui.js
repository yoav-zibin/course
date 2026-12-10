const SUITS = ['♣', '♠', '♥', '♦'];
const TRUMP = '#f4ce79';
const MUTED = '#b7d5cb';

function readCard(value) {
  const suit = Math.floor(value / 8);
  const rank = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'][value % 8];
  return {
    face: rank + SUITS[suit],
    red: suit >= 2,
    trump: suit === 2 || rank === 'Q' || rank === 'J',
    suit: SUITS[suit],
  };
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state;
    const scene = {pieces: [], labels: []};
    if (!view) return {scene};
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && seat === turn && seat === view.seat;
    const label = (id, content, x, y, font_size = 17, color = '#fff5df') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const playerName = index => {
      const name = state.players?.[index]?.name || text('table_player', {n: index + 1});
      const letters = Array.from(name);
      return letters.length > 12 ? letters.slice(0, 11).join('') + '…' : name;
    };
    const legal = new Map(active ? view.options.map(move => [move.card, move]) : []);
    const hand = view.your_hand;
    const tapMoves = new Map();

    function showCard(id, value, position, move) {
      const {face, red, trump} = readCard(value);
      if (move) {
        scene.pieces.push({id: 'halo_' + id, board: 'table', type: 'halo', position, actions: []});
        tapMoves.set(id, move);
      }
      scene.pieces.push({
        id, board: 'table', position, type: red ? 'red_card' : 'black_card',
        text: trump ? face + ' ★' : face,
        actions: move ? ['tap'] : [],
        ...(move ? {aria_label: text(trump ? 'play_trump' : 'table_play', {card: face})} : {}),
      });
    }

    const teamNames = [text('team_a'), text('team_b')];
    const finished = state.status === 'over' && view.over;
    let status;
    if (finished && view.draw) status = text('board_draw');
    else if (finished && view.winner != null) status = text('team_wins', {team: teamNames[view.winner % 2]});
    else if (state.status === 'over') status = text('board_finished');
    else if (active) status = text('board_turn');
    else if (Number.isInteger(turn)) status = text('board_wait', {name: playerName(turn)});
    if (status) label('status', status, 14, 10, 23, TRUMP);

    for (const team of [0, 1]) {
      const x = 14 + 190 * team;
      const points = view.scores[team] + view.scores[team + 2];
      label('team_' + team, text('team_score', {team: teamNames[team], points}), x, 44, 19);
      for (const index of [team, team + 2]) {
        label('player_' + index, `${index + 1} · ${playerName(index)}`,
          x, index < 2 ? 71 : 93, 16, index === turn ? TRUMP : MUTED);
      }
    }

    const completed = view.tricks.reduce((total, count) => total + count, 0);
    const last = view.last_trick || [];
    const current = view.trick;
    const trick = current.length ? current : last;
    if (last.length) {
      label('last_trick', text('last_winner', {name: playerName(view.leader)}), 14, 121, 17, TRUMP);
    } else {
      label('trump', text('trump_legend'), 14, 121, 17, TRUMP);
    }

    if (trick.length) {
      label('trick', text(current.length ? 'current_trick' : 'completed_trick',
        {n: current.length ? completed + 1 : completed}), 14, 157);
      trick.forEach(({p, c}, index) => {
        const x = 51 + index * 94;
        showCard('trick_' + c, c, {x, y: 225});
        label('played_' + p, String(p + 1), x - 5, 268, 16, MUTED);
      });
    } else {
      label('trick', text('current_trick', {n: 1}), 14, 157);
    }

    if (hand.length) {
      let prompt = text('table_hand');
      if (active && !current.length) prompt = text('opening_lead');
      if (active && current.length) {
        const led = readCard(current[0].c);
        const follows = hand.some(value => {
          const card = readCard(value);
          return led.trump ? card.trump : !card.trump && card.suit === led.suit;
        });
        prompt = !follows ? text('any_card')
          : led.trump ? text('follow_trump') : text('follow_suit', {suit: led.suit});
      }
      label('hand', prompt, 14, 298, 18);
      hand.forEach((value, index) => {
        const position = {x: 51 + (index % 4) * 94, y: 358 + Math.floor(index / 4) * 88};
        showCard('hand_' + value, value, position, legal.get(value));
      });
    }

    const move = message.event?.type === 'tap' ? tapMoves.get(message.event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
