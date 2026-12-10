// The table shows public plays and the viewer's hand. Only rules-supplied options are interactive.
const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const acting = state.turn_of_player_indices?.[0];
    const finished = state.status === 'over' || view.phase === 'over';
    const active = !finished && state.status === 'ongoing' && !state.replay &&
      Number.isInteger(seat) && seat === acting;
    const legal = new Map((active ? view.options || [] : []).map(move => [move.card, move]));
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = index => {
      const full = state.players?.[index]?.name || text('table_player', {n: index + 1});
      const letters = Array.from(full);
      return letters.length > 13 ? letters.slice(0, 12).join('') + '…' : full;
    };
    const glyphs = {S: '♠', H: '♥', D: '♦', C: '♣'};
    const suitOf = card => card.slice(-1);
    const face = card => card.slice(0, -1) + glyphs[suitOf(card)];
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const label = (id, content, x, y, font_size = 18, color = '#f8f1df') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const card = (id, value, position, marked = false, muted = false) => {
      if (marked) scene.pieces.push({id: 'halo_' + id, board: 'table', type: 'halo', position, actions: []});
      const red = ['H', 'D'].includes(suitOf(value));
      scene.pieces.push({id: 'card_' + id, board: 'table', type: red ? 'red_card' : 'black_card',
        position, text: face(value), opacity: muted ? 0.62 : 1, actions: []});
    };

    const current = view.trick?.cards || [];
    const previous = view.last_trick;
    const showingPrevious = !current.length && !!previous;
    const played = showingPrevious ? previous.cards : current;
    const ledSuit = current.length ? suitOf(current[0].card) : null;
    const trick = Math.min((view.trick_number ?? 0) + 1, 6);
    const hasWinner = Number.isInteger(view.winner);

    label('trick', text('agram_progress', {n: trick}), 16, 14, 20, '#dfebdf');
    label('goal', text('agram_goal'), 16, 40, 18, '#f2d693');
    if (finished) {
      label('status', hasWinner ? text('board_wins', {name: name(view.winner)}) : text('board_finished'), 16, 72, 24);
    } else if (state.replay) {
      label('status', text('agram_replay'), 16, 72, 24);
    } else if (active) {
      label('status', text('board_turn'), 16, 72, 24);
      const key = !ledSuit ? 'agram_lead' :
        [...legal.keys()].some(value => suitOf(value) === ledSuit) ? 'agram_follow' : 'agram_void';
      label('hint', text(key, {suit: glyphs[ledSuit]}), 16, 102, 18);
    } else if (Number.isInteger(acting)) {
      label('status', text('board_wait', {name: name(acting)}), 16, 72, 24);
    }

    const tableKey = showingPrevious ? (hasWinner ? 'agram_final' : 'agram_previous') :
      ledSuit ? 'agram_led_suit' : 'agram_empty';
    label('table', text(tableKey, {suit: glyphs[ledSuit]}), 24, 137, 16, '#dfebdf');
    played.forEach((play, index) => {
      const position = {x: 104 + index * 172, y: 188};
      card('table_' + play.card, play.card, position, showingPrevious && play.player === previous.winner);
      label('played_' + index, name(play.player), position.x - 50, 224, 16);
    });
    if (previous && !hasWinner) {
      const winningCard = previous.cards.find(play => play.player === previous.winner).card;
      label('previous_result', text('agram_result', {name: name(previous.winner), card: face(winningCard)}),
        16, 260, 16, '#f2d693');
    }

    const hand = view.hand || [];
    if (hand.length) label('hand', text('table_hand'), 16, 290, 18, '#dfebdf');
    hand.forEach((value, index) => {
      const position = {x: 69 + (index % 3) * 123, y: 339 + Math.floor(index / 3) * 72};
      const playable = legal.has(value);
      card('hand_' + value, value, position, playable, active && !playable);
      if (playable) scene.targets.push({
        id: 'play_' + value, board: 'table', position, color: '#00000000',
        hit_area: {x: -54, y: -33, width: 108, height: 66},
        aria_label: text('table_play', {card: face(value)})
      });
    });

    const event = message.event;
    const move = event?.type === 'tap' && event.id.startsWith('play_') ? legal.get(event.id.slice(5)) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
