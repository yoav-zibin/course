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
    const label = (id, value, x, y, font_size, color = '#f8edda') =>
      scene.labels.push({id, text: value, x, y, font_size, color});
    const name = index => state.players?.[index]?.name;
    label('title', text('title'), 25, 17, 31);
    const winner = name(view.winner);
    const status = state.status === 'over' ? winner ? text('winner', {name: winner}) : text('draw') :
      active ? text('your_turn') : turn !== undefined ? text('waiting_turn', {name: name(turn)}) : '';
    if (status) label('status', status, 25, 61, 21);
    if (view.round) label('round', text('round', {n: Math.min(15, view.round)}), 25, 93, 17, '#efcc8e');
    if (view.last?.length) label('reveal', text('last'), 25, 141, 19);
    for (const [index, score] of (view.scores || []).entries()) {
      const x = 151 + index * 282;
      const gesture = view.last?.[index];
      const revealed = gesture != null;
      if (revealed) scene.pieces.push({id: 'gesture_' + index, type: index ? 'jade' : 'cream', board: 'table',
        position: {x, y: 232}, text: GLYPHS[gesture]});
      label('score_' + index, text('score', {name: name(index), n: score}), x - 110, 308, 21);
      if (revealed) label('gesture_name_' + index, text(GESTURES[gesture]), x - 110, 341, 18);
    }
    if (view.pending) label('sealed', text('sealed'), 25, 377, 19, '#d4c0e6');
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
