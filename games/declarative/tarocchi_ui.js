// Card IDs follow the authoritative 78-card deck. Only the viewer's hand is shown.
const SUITS = ['♠', '♥', '♦', '♣', '◆'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'C', 'Q', 'K'];
const TRUMPS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI',
  'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];
const FOOL = 77;
const TRUMP_SUIT = 4;
const HAND_COLUMNS = 7;

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const seat = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(seat) && state.acting_for_player_index === seat;
    const allowed = new Set(active ? (view.options || []).map(move => move.card) : []);
    const shortName = (index, limit = 16) => {
      const name = state.players?.[index]?.name || text('table_player', {n: index + 1});
      const letters = Array.from(name);
      return letters.length > limit ? letters.slice(0, limit - 1).join('') + '…' : name;
    };
    const board = 'table';
    const scene = {pieces: [], targets: [], labels: []};
    const label = (id, content, x, y, font_size, color = '#f5eedc') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const suitOf = card => Math.floor(card / 14);
    const showCard = (id, card, x, y, canPlay = false) => {
      const suit = suitOf(card);
      const face = card === FOOL ? '★' : suit === TRUMP_SUIT ?
        TRUMPS[card - 56] + SUITS[suit] : RANKS[card % 14] + SUITS[suit];
      const name = card === FOOL ? text('fool') :
        suit === TRUMP_SUIT ? text('table_trump', {suit: TRUMPS[card - 56]}) : face;
      const position = {x, y};
      if (canPlay) scene.pieces.push({id: 'halo_' + card, board, type: 'halo', position, actions: []});
      const type = suit === 1 || suit === 2 ? 'red_card' :
        suit === TRUMP_SUIT || card === FOOL ? 'trump_card' : 'black_card';
      scene.pieces.push({id, board, type, position, text: face,
        aria_label: canPlay ? text('table_play', {card: name}) : name,
        actions: canPlay ? ['tap'] : []});
    };
    const trick = view.trick || [];
    const lastTrick = view.last_trick || [];
    const completed = (view.tricks || []).reduce((total, count) => total + count, 0);
    const over = state.status === 'over' || view.over;
    const teamNames = team => [team, team + 2].map(index => shortName(index)).join(' · ');
    const score = team => {
      const doubled = view.scores[team] + view.scores[team + 2];
      return Math.floor(doubled / 2) + (doubled % 2 ? '½' : '');
    };

    label('title', text('title'), 20, 12, 30);
    if (over) {
      const result = view.draw ? text('board_draw') : Number.isInteger(view.winner) ?
        text('table_team_wins', {names: teamNames(view.winner)}) : text('board_finished');
      label('status', result, 20, 49, 23, '#f3d183');
    } else if (Number.isInteger(seat)) {
      label('status', active ? text('board_turn') : text('board_wait', {name: shortName(seat)}),
        20, 49, 23, '#f3d183');
    }
    if (view.scores?.length === 4) {
      for (const team of [0, 1]) {
        const ownTeam = view.your_seat >= 0 && view.your_seat % 2 === team;
        label('team_' + team, text(ownTeam ? 'your_team_score' : 'team_score',
          {names: teamNames(team), points: score(team)}), 20, 82 + team * 25, 18,
          ownTeam ? '#f3d183' : '#d8e8df');
      }
    }
    label('trick_number', text('deal_trick', {n: completed + (over ? 0 : 1)}), 20, 143, 20);
    if (lastTrick.length) {
      label('last_result', text(completed === 1 ? 'stock_winner' : 'trick_winner',
        {name: shortName(view.leader)}), 20, 173, 17, '#f3d183');
    } else if (!trick.length) {
      label('opening', text('opening'), 20, 173, 17, '#d8e8df');
    }

    const ledCard = trick.find(entry => entry.c !== FOOL);
    const ledSuit = ledCard ? suitOf(ledCard.c) : null;
    const displayed = trick.length ? trick : lastTrick;
    displayed.forEach(({p, c}, index) => {
      const x = 88 + index * 148;
      showCard('trick_' + index, c, x, 251);
      label('played_by_' + index, shortName(p, 12), x - 52, 296, 16,
        !trick.length && p === view.leader ? '#f3d183' : '#f5eedc');
    });

    if (view.your_hand?.length) {
      let prompt = text('table_hand');
      if (active) {
        prompt = !trick.length ? text('lead') :
          ledSuit === null || allowed.size === view.your_hand.length ? text('highlighted') :
            text('follow', {suit: SUITS[ledSuit]});
      }
      label('hand', prompt, 20, 329, 20, '#d8e8df');
      view.your_hand.forEach((card, index) => {
        showCard('hand_' + card, card, 58 + index % HAND_COLUMNS * 84,
          395 + Math.floor(index / HAND_COLUMNS) * 84, allowed.has(card));
      });
    }

    const tapped = message.event?.type === 'tap' && /^hand_(\d+)$/.exec(message.event.id);
    const card = tapped ? Number(tapped[1]) : null;
    return allowed.has(card) && view.your_hand?.includes(card) ?
      {scene, make_move: {card}} : {scene};
  }
};
