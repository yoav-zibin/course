const SIZE = 6;
const CELL = 64;
const LEFT = 12;
const TOP = 156;
const SEAT_COLORS = ['#95dfd2', '#e9b5ff'];

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
    const over = state.status === 'over' || view.winner != null;
    const turn = state.turn_of_player_indices?.[0];
    const active = !over && state.status === 'ongoing' && !state.replay &&
      turn != null && state.acting_for_player_index === turn;
    const tap = active && event?.type === 'tap' ? event.id : null;
    const moveCount = state.move_count ?? view.board.filter(Boolean).length;
    let letter = previous?.moveCount === moveCount && previous.seat === turn ? previous.letter : 'S';
    if (tap === 'letter_s' || tap === 'letter_o') letter = tap === 'letter_s' ? 'S' : 'O';

    const scene = {pieces: [], targets: [], labels: [], paths: []};
    const label = (id, text, x, y, font_size, color = '#f8f2e9') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const name = seat => {
      const chars = Array.from(state.players[seat]?.name || t('sos_player', {seat: seat + 1}));
      return chars.length > 12 ? chars.slice(0, 11).join('') + '…' : chars.join('');
    };
    const locate = cell => ({x: (cell % SIZE + .5) * CELL, y: (Math.floor(cell / SIZE) + .5) * CELL});
    const coords = cell => ({row: Math.floor(cell / SIZE) + 1, col: cell % SIZE + 1});
    const last = view.lastMove;

    label('status', view.winner === -1 ? t('board_draw') :
      view.winner != null ? t('board_wins', {name: name(view.winner)}) :
      over ? t('board_finished') : state.replay ? t('sos_replay') :
      turn == null ? t('sos_waiting') : t('sos_turn', {name: name(turn)}), 12, 26, 23);
    view.scores.forEach((score, seat) => {
      const x = 12 + seat * 198;
      const hot = !over && !state.replay && seat === turn;
      label('score_' + seat, (hot ? '▸ ' : '') + name(seat) + ' · ' + score, x, 60, 19, SEAT_COLORS[seat]);
    });

    // Any completed line through the most recent square was created by that placement.
    let points = 0;
    for (const [i, line] of view.lines.entries()) {
      const fresh = line.includes(last);
      if (fresh) points++;
      scene.paths.push({id: 'line_' + i, points: line.map(cell => {
        const p = locate(cell);
        return {x: LEFT + p.x, y: TOP + p.y};
      }), width: fresh ? 7 : 4, color: fresh ? '#ffce70' : '#99815e'});
    }
    if (points) {
      label('feedback', t(over || state.replay ? 'sos_scored' : 'sos_again', {points}), 12, 90, 19, '#ffce70');
    } else if (last >= 0) {
      label('feedback', t('sos_last', {letter: view.board[last], ...coords(last)}), 12, 90, 18, '#c6d3d9');
    }

    if (active) {
      label('placement_hint', t('sos_place'), 12, 124, 19);
      for (const [i, option] of ['S', 'O'].entries()) {
        const selected = letter === option;
        scene.pieces.push({id: 'letter_' + option.toLowerCase(), board: 'background',
          type: selected ? 'picked' : 'picker', position: {x: 293 + 72 * i, y: 116},
          text: option, aria_label: t(selected ? 'sos_selected' : 'sos_pick', {letter: option}),
          selected, actions: ['tap']});
      }
    }
    view.board.forEach((mark, cell) => {
      const position = locate(cell);
      if (mark) {
        scene.pieces.push({id: 'tile_' + cell, type: cell === last ? 'latest' : 'mark',
          board: 'play', position, text: mark, actions: []});
      } else if (active) {
        scene.targets.push({id: 'cell_' + cell, board: 'play', position, asset: 'legal_cell',
          hit_area: {x: -31, y: -31, width: 62, height: 62},
          aria_label: t('sos_cell', {letter, ...coords(cell)})});
      }
    });
    const result = {scene, local_state: {moveCount, seat: turn ?? null, letter}};
    const cellTap = /^cell_(\d+)$/.exec(tap || '');
    if (cellTap && view.board[Number(cellTap[1])] === '') {
      result.make_move = {idx: Number(cellTap[1]), letter};
    }
    return result;
  },
};
