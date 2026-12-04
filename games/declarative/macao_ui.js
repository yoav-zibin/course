// WORDS is supplied by the declarative dice package builder.
const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const scene = {pieces: [], labels: [], controls: []};
    const ink = '#faf5e8', muted = '#c2ded6', gold = '#ffdc98', red = '#ffc3b4';
    const label = (id, content, x, y, font_size, color = ink) =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const player = i => {
      const name = state.players?.[i]?.name;
      if (!name) return text('seat_name', {n: i + 1});
      const chars = Array.from(name);
      let width = 0;
      const end = chars.findIndex(char => (width += /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Extended_Pictographic}MW]/u.test(char) ? 2 : 1) > 14);
      return end === -1 ? name : chars.slice(0, end).join('') + '…';
    };

    if (!view.scores) {
      label('status', text('waiting'), 18, 18, 23);
      return {scene, local_state: {}};
    }

    const over = view.done || state.status === 'over';
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === turn && state.turn_of_player_indices?.includes(turn);
    const status = view.done
      ? Number.isInteger(view.winner) ? text('winner', {name: player(view.winner)}) : text('draw')
      : over ? text('match_ended')
      : active ? text('your_turn') : text('seat_turn', {name: player(turn)});
    label('status', status, 18, 14, 25, over ? gold : ink);

    const stopped = view.data?.stopped || [];
    for (const [i, score] of view.scores.entries()) {
      const y = 63 + i * 40;
      const color = stopped[i] && score === 0 ? red : !over && i === turn ? gold : ink;
      let result = text('macao_pending');
      if (stopped[i]) result = score === 0 ? text('macao_busted') : text('macao_kept', {n: score});
      else if (!over && i === turn) result = text('macao_total', {n: view.bank});
      label('player_' + i, player(i), 20, y, 20, color);
      label('score_' + i, result, 204, y, 20, color);
    }

    const face = view.roll?.[0];
    if (face) {
      // A completed turn advances the seat and clears its running total.
      const roller = view.bank > 0 ? view.seat : 1 - view.seat;
      scene.pieces.push({id: 'last_die', type: 'die', board: 'table', position: {x: 53, y: 191},
        die_value: face, aria_label: text('macao_face', {n: face}), actions: []});
      label('roll_heading', text('macao_last_roll'), 100, 151, 17, muted);
      label('roller', player(roller), 100, 173, 21);
      const result = !stopped[roller] ? text('macao_face', {n: face})
        : view.scores[roller] === 0 ? text('macao_bust_result')
        : view.scores[roller] === 9 ? text('macao_exact')
        : text('macao_kept', {n: view.scores[roller]});
      label('roll_result', result, 100, 200, 19, view.scores[roller] === 0 && stopped[roller] ? red : gold);
    } else {
      label('roll_heading', text('macao_no_roll'), 20, 170, 22);
    }
    label('goal', text('macao_goal'), 18, 245, 19, muted);

    let makeMove;
    for (const move of active ? view.actions || [] : []) {
      const id = move.a;
      const content = id === 'bank' ? text('macao_keep', {n: view.bank}) : text('roll');
      scene.controls.push({id, kind: 'button', label: content});
      if (message.event?.type === 'tap' && message.event.id === id) makeMove = move;
    }
    return {scene, local_state: {}, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
