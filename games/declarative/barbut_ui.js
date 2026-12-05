// WORDS is supplied by the declarative dice package builder.
const WINNING_PAIRS = ['3–3', '5–5', '5–6', '6–6'];
const LOSING_PAIRS = ['1–1', '1–2', '2–2', '4–4'];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
    const scene = {pieces: [], labels: [], controls: []};
    const ink = '#faf5e8', muted = '#c2ded6', gold = '#ffdc98';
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
      label('status', text('waiting'), 18, 15, 22);
      return {scene, local_state: {}};
    }

    const over = view.done || state.status === 'over';
    const turn = state.turn_of_player_indices?.[0] ?? view.seat;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === turn && state.turn_of_player_indices?.includes(turn);
    const status = over
      ? Number.isInteger(view.winner) ? text('winner', {name: player(view.winner)}) : text('match_ended')
      : active ? text('your_turn') : text('seat_turn', {name: player(turn)});
    label('status', status, 18, 12, 23, over ? gold : ink);

    for (const [i, score] of view.scores.entries()) {
      const y = 54 + i * 38;
      const color = (over ? i === view.winner : i === turn) ? gold : ink;
      label('player_' + i, player(i), 20, y, 19, color);
      label('score_' + i, text('rounds_won', {n: score}), 201, y, 18, color);
    }

    const roll = view.roll || [];
    if (roll.length === 2) {
      const {vari, roller, result} = view.data || {};
      roll.forEach((face, i) => scene.pieces.push({
        id: 'die_' + i, type: 'die', board: 'table', position: {x: 48 + i * 58, y: 168},
        die_value: face, aria_label: text('die_face', {n: i + 1, value: face}), actions: [],
      }));
      label('roll_mode', text(vari ? 'last_vari' : 'last_roll'), 146, 132, 16, muted);
      if (Number.isInteger(roller)) {
        label('roller', player(roller), 146, 154, 19);
        const resultKey = {win: 'roller_won', loss: 'opponent_won', pass: 'dice_pass'}[result];
        if (resultKey) label('roll_result', text(resultKey), 146, 179, 16, gold);
      }
    } else {
      label('opening', text('no_roll'), 20, 155, 20, muted);
    }

    label('win_pairs', text('win_pairs', {pairs: WINNING_PAIRS.join('  ')}), 18, 219, 17, ink);
    label('lose_pairs', text('lose_pairs', {pairs: LOSING_PAIRS.join('  ')}), 18, 242, 17, ink);
    label('vari_hint', text('vari_hint'), 18, 267, 16, muted);

    let makeMove;
    for (const move of active ? view.actions || [] : []) {
      if (move.a !== 'roll' || (move.n !== 0 && move.n !== 1)) continue;
      const id = move.n === 1 ? 'vari' : 'roll';
      scene.controls.push({id, kind: 'button', label: text(id)});
      if (message.event?.type === 'tap' && message.event.id === id) makeMove = move;
    }
    return {scene, local_state: {}, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
