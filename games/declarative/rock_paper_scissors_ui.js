const GESTURES = ['rock', 'paper', 'scissors'];
const GLYPHS = ['✊', '✋', '✌'];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const scene = {labels: [], pieces: [], controls: []};
    const label = (id, value, x, y, fontSize, color = '#f8edda', width = 576) => {
      const fitted = Math.min(fontSize, width / (Math.max(1, Array.from(value).length) * 0.76));
      scene.labels.push({id, text: value, x, y, font_size: fitted, color});
    };
    const name = index => {
      const full = state.players?.[index]?.name || text('player', {n: index + 1});
      const characters = Array.from(full);
      return characters.length <= 18 ? full : characters.slice(0, 17).join('') + '…';
    };

    const over = view.done || state.status === 'over';
    const status = view.done
      ? view.winner == null ? text('draw') : text('winner', {name: name(view.winner)})
      : state.replay ? text('replay')
      : over ? ''
      : active ? text('your_turn')
      : turn !== undefined ? text('waiting_turn', {name: name(turn)})
      : text('waiting');
    if (view.round && !over) label('round', text('round', {n: view.round}), 22, 14, 26, '#efcc8e', 244);
    label('target', text('target'), 320, 14, 26, '#efcc8e', 278);
    if (status) label('status', status, 22, 53, 34);
    if (!over) {
      if (view.pending) label('sealed', text('sealed'), 22, 96, 25, '#d4c0e6');
      else if (!view.last?.length) label('intro', text('intro'), 22, 96, 25, '#d4c0e6');
    }

    const [first, second] = view.last || [];
    if (second != null) {
      const winningGesture = (first - second + 3) % 3 === 1 ? first : second;
      const losingGesture = winningGesture === first ? second : first;
      const result = first === second
        ? text('round_tie')
        : text('round_win', {winner: text(GESTURES[winningGesture]), loser: text(GESTURES[losingGesture])});
      label('reveal', text('last', {n: view.round - 1}), 22, 138, 24, '#efcc8e');
      label('round_result', result, 22, 173, 30);
    }

    for (const [index, score] of (view.scores || []).entries()) {
      const x = 22 + index * 298;
      const gesture = view.last?.[index];
      if (gesture != null) {
        scene.pieces.push({id: 'gesture_' + index, type: index ? 'jade' : 'cream', board: 'table',
          position: {x: x + 53, y: 256}, text: GLYPHS[gesture], actions: []});
        label('gesture_name_' + index, text(GESTURES[gesture]), x + 118, 238, 26, '#f8edda', 160);
      }
      label('player_' + index, name(index), x, 322, 28, '#f8edda', 272);
      label('score_' + index, text('score', {n: score}), x, 358, 32, '#efcc8e', 272);
    }

    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    let makeMove;
    for (const move of active ? view.actions || [] : []) {
      const id = move.a;
      const index = GESTURES.indexOf(id);
      scene.controls.push({id, kind: 'button', label: GLYPHS[index] + ' ' + text(id)});
      if (event === id) makeMove = move;
    }
    return {scene, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
