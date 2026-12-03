// Only the viewer's hand and server-authorized plays can become card targets.
const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const actor = state.turn_of_player_indices?.[0];
    const finished = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(actor) && actor === state.acting_for_player_index;
    const legal = new Set(active ? view.legal || [] : []);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = (seat, limit = 10) => {
      const letters = Array.from(state.players?.[seat]?.name || text('table_player', {n: seat + 1}));
      return letters.length > limit ? letters.slice(0, limit - 1).join('') + '…' : letters.join('');
    };
    const symbols = ['♣', '♦', '♥', '♠'];
    const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
    const suitOf = card => Math.floor(card / 13);
    const face = card => ranks[card % 13] + symbols[suitOf(card)];
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const label = (id, content, x, y, font_size = 18, color = '#f8f2e4') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const card = (value, position, marked, muted = false) => {
      if (marked) scene.pieces.push({id: 'halo_' + value, board: 'table', type: 'halo', position, actions: []});
      const type = [1, 2].includes(suitOf(value)) ? 'red_card' : 'black_card';
      scene.pieces.push({id: 'card_' + value, board: 'table', type, position,
        text: face(value), opacity: muted ? 0.55 : 1, actions: []});
    };

    const current = view.trick || [];
    const previous = view.last_trick;
    const completed = previous?.number || 0;
    const led = current.length ? suitOf(current[0].card) : null;
    const winners = view.winners || [];
    const gold = '#f4ce76';

    if (finished) {
      const outcome = winners.length > 1 ? text('board_draw') :
        winners.length === 1 ? text('board_wins', {name: name(winners[0], 16)}) : text('board_finished');
      label('status', outcome, 16, 12, 24, gold);
    } else if (state.replay) {
      label('status', text('polignac_replay'), 16, 12, 24);
    } else if (Number.isInteger(actor)) {
      label('status', active ? text('board_turn') : text('board_wait', {name: name(actor, 16)}), 16, 12, 24);
    }

    label('score_title', text('polignac_penalties'), 16, 51, 17, gold);
    (view.scores || []).forEach((score, seat) => {
      const highlighted = finished ? winners.includes(seat) : seat === actor;
      const marker = highlighted ? (finished ? '✓ ' : '▸ ') : '';
      label('score_' + seat, marker + name(seat) + ' · ' + score,
        16 + (seat % 2) * 178, 77 + Math.floor(seat / 2) * 26, 16, highlighted ? gold : '#f8f2e4');
    });

    const isPrevious = !current.length && !!previous;
    const table = isPrevious ? previous.cards : current;
    const tableKey = isPrevious ? (completed === 8 ? 'polignac_final' : 'polignac_previous') :
      led === null ? 'polignac_next' : 'polignac_led';
    label('table', text(tableKey, {n: isPrevious ? completed : completed + 1, suit: symbols[led]}), 16, 148, 18);
    table.forEach((play, index) => {
      const x = 57 + index * 90;
      card(play.card, {x, y: 213}, isPrevious && play.seat === previous.winner);
      label('played_' + index, name(play.seat, 8), x - 34, 249, 13);
    });

    if (previous) {
      label('last_result', text('polignac_taken', {name: name(previous.winner, 11), points: previous.points}),
        16, 288, 17, gold);
    } else {
      label('goal', text('polignac_goal'), 16, 282, 17, gold);
      label('jacks', text('polignac_jacks'), 16, 306, 16);
    }

    const hand = [...(view.hand || [])].sort((a, b) => a - b);
    if (active) {
      const hint = led === null ? 'polignac_lead' :
        hand.some(value => suitOf(value) === led) ? 'polignac_follow' : 'polignac_any';
      label('hand', text(hint, {suit: symbols[led]}), 16, 330, 18);
    } else if (hand.length) {
      label('hand', text('table_hand'), 16, 330, 18);
    } else if (completed === 8) {
      label('goal', text('polignac_goal'), 16, 330, 17);
      label('jacks', text('polignac_jacks'), 16, 354, 16);
    }
    hand.forEach((value, index) => {
      const position = {x: 57 + (index % 4) * 90, y: 389 + Math.floor(index / 4) * 72};
      const allowed = legal.has(value);
      card(value, position, allowed, active && !allowed);
      if (allowed) scene.targets.push({
        id: 'play_' + value, board: 'table', position, color: '#00000000',
        hit_area: {x: -42, y: -33, width: 84, height: 66},
        aria_label: text('table_play', {card: face(value)})
      });
    });
    const event = message.event;
    const target = event?.type === 'tap' && scene.targets.find(target => target.id === event.id);
    return {scene, ...(target ? {make_move: {card: Number(target.id.slice(5))}} : {})};
  }
};
