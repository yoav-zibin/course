// The generator prefixes the board geometry and source-language strings.
const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view;
    const words = {...WORDS, ...state.strings};
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0, 16).join(''));
    const colors = [t('star_black'), t('star_white')];
    const seat = view.to_move;
    const over = state.status === 'over' || view.winner != null || view.draw;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === seat;
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const moves = new Map();
    const label = (id, text, y, size, color) => {
      const length = Array.from(text).length;
      scene.labels.push({id, text, x: 18, y, font_size: Math.min(size, 500 / (length * 0.63)), color});
    };

    let status;
    if (view.winner != null) status = t('wins', {name: names[view.winner]});
    else if (view.draw) status = t('draw');
    else if (over) status = t('over');
    else if (state.status !== 'ongoing') status = t('waiting_platform');
    else status = t(active ? 'star_your_turn' : 'star_turn', {name: names[seat], color: colors[seat]});
    label('status', status, 12, 29, '#f5f2de');

    if (active) {
      const hint = view.can_swap ? 'star_opening_choice' : view.last_pass ? 'star_last_pass_hint' : 'star_place';
      label('hint', t(hint), 49, 22, '#b8e8d9');
    }
    label('black', t('star_score', {color: colors[0], name: names[0], points: view.score_b}), 78, 23, '#e3eceb');
    label('white', t('star_score', {color: colors[1], name: names[1], points: view.score_w}), 108, 23, '#fff2c6');
    if (view.last_pass) {
      label('feedback', over && (view.draw || view.winner != null) ? t('star_two_passes') :
        t('star_passed', {color: colors[1 - seat]}), 138, 21, '#b8e8d9');
    } else if (view.last != null) {
      const swapped = view.swapped && view.moves === 2;
      const color = colors[Number(view.board[view.last]) - 1];
      label('feedback', t(swapped ? 'star_swapped' : 'star_placed', {color, cell: CELLS[view.last].name}), 138, 21, '#b8e8d9');
    }

    for (const [index, stone] of Array.from(view.board).entries()) {
      const {name, edge, x, y} = CELLS[index];
      const position = {x, y};
      if (stone !== '0') {
        scene.pieces.push({
          id: 'stone_' + index, type: 'stone_' + stone, board: 'main', position,
          actions: [],
          aria_label: t(stone === '1' ? 'black_on_cell' : 'white_on_cell', {cell: name}),
        });
        if (view.last === index) {
          scene.pieces.push({id: 'latest_' + index, type: 'last_ring', board: 'main', position, actions: [], z: 1});
        }
      } else if (active) {
        const id = 'cell_' + index;
        scene.targets.push({
          id, board: 'main', position, color: '#c6f0b326',
          hit_shape: {kind: 'polygon', points: HIT_HEX},
          aria_label: t(edge ? 'place_on_edge_cell' : 'place_on_cell', {cell: name}),
        });
        moves.set(id, {at: index});
      }
    }

    if (active) {
      scene.controls.push({id: 'pass', kind: 'button', label: t('pass_button')});
      moves.set('pass', {pass: true});
      if (view.can_swap) {
        scene.controls.push({id: 'swap', kind: 'button', label: t('swap_button')});
        moves.set('swap', {swap: true});
      }
    }
    label('scoring', t('star_scoring'), 622, 22, '#f4d68c');

    const move = message.event?.type === 'tap' ? moves.get(message.event.id) : undefined;
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
