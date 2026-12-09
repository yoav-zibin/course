const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const view = state.view;
    const seat = view.to_move;
    const over = state.status === 'over' || view.winner != null || view.draw;
    const active = state.status === 'ongoing' && !over && !state.replay &&
      state.acting_for_player_index === seat;
    const key = state.move_count + ':' + seat;
    let selected = active && previous?.key === key ? previous.selected : [];
    let guessing = active && previous?.key === key && previous.guessing;
    if (active && event === 'guess_mode') guessing = true;
    if (active && event === 'cancel_guess') {
      guessing = false;
      selected = [];
    }
    const pick = /^guess_cell_(\d{1,2})$/.exec(event);
    if (guessing && pick && Number(pick[1]) < 64) {
      const cell = Number(pick[1]);
      if (selected.includes(cell)) selected = selected.filter(index => index !== cell);
      else if (selected.length < 4) selected = [...selected, cell];
    }

    const strings = {...WORDS, ...state.strings};
    const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const name = index => {
      const player = state.players.find(player => player.player_index === index) ?? state.players[index];
      const chars = Array.from(player?.name || '');
      return chars.length > 18 ? chars.slice(0, 17).join('') + '…' : chars.join('');
    };
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const moves = new Map();
    const label = (id, text, y, font_size = 16, color = '#bdd0e0') =>
      scene.labels.push({id, text, x: 14, y, font_size, color});
    const piece = (id, type, x, y, text, aria_label) => scene.pieces.push({
      id, type, board: 'main', position: {x, y}, text, actions: [],
      ...(aria_label ? {aria_label} : {}),
    });
    const target = (id, x, y, aria_label, move) => {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label, color: '#ffffff16',
        hit_area: {x: -20, y: -20, width: 40, height: 40}});
      if (move) moves.set(id, move);
    };
    const control = (id, text, move, disabled = false) => {
      scene.controls.push({id, kind: 'button', label: text, disabled});
      if (move && !disabled) moves.set(id, move);
    };

    const status = view.winner != null ? t('wins', {name: name(view.winner)}) :
      view.draw ? t('draw') : over ? t('over') :
      state.replay ? t('replay_board') : state.status === 'waiting_for_players' ? t('waiting_platform') :
      active ? t('your_move', {name: name(seat)}) : t('waiting_for', {names: name(seat)});
    label('status', status, 12, 23, '#f5f8ff');
    if (view.winner != null && view.moves > view.history.length) {
      label('prompt', t(view.winner === seat ? 'correct_guess' : 'wrong_guess', {name: name(seat)}),
        44, 17, '#ffdf9d');
    } else if (view.draw) {
      label('prompt', t('no_rays'), 44, 17, '#ffdf9d');
    } else if (active) {
      label('prompt', t(guessing ? 'pick_prompt' : 'shoot_prompt'), 44, 17, '#ffdf9d');
    }

    const files = 'ABCDEFGH';
    for (let i = 0; i < 8; i++) {
      piece('file_' + i, 'axis', 72 + i * 40, 162, files[i]);
      piece('rank_' + i, 'axis', 48, 187 + i * 40, String(8 - i));
    }
    for (let cell = 0; cell < 64; cell++) {
      const col = cell % 8;
      const row = Math.floor(cell / 8);
      const x = 72 + col * 40;
      const y = 187 + row * 40;
      const coordinate = files[col] + (8 - row);
      const atom = view.atoms?.includes(cell);
      const picked = selected.includes(cell);
      piece('square_' + cell, atom ? 'atom' : picked ? 'mark' :
        (row + col) % 2 ? 'slot_a' : 'slot_b', x, y, atom ? '✦' : picked ? '×' : '',
        t(atom ? 'atom_revealed' : 'square', {name: coordinate}));
      if (guessing && (picked || selected.length < 4)) {
        target('guess_cell_' + cell, x, y, t(picked ? 'unpick_square' : 'guess_pick', {name: coordinate}));
      }
    }

    const marked = new Map();
    const fired = new Map();
    const pairs = new Map();
    for (const shot of view.history) {
      const {entry, outcome} = shot;
      let marker = outcome.kind === 'hit' ? 'H' : 'R';
      if (outcome.kind === 'exit') {
        const link = [entry, outcome.exit].sort((a, b) => a - b).join(':');
        if (!pairs.has(link)) pairs.set(link, pairs.size + 1);
        marker = '=' + pairs.get(link);
        marked.set(outcome.exit, {marker, shot});
      }
      fired.set(entry, {marker, shot});
    }
    const last = view.history[view.history.length - 1];
    const describe = shot => {
      const args = {entry: '#' + (shot.entry + 1), exit: '#' + (shot.outcome.exit + 1)};
      return t('ray_' + shot.outcome.kind, args);
    };
    if (last) label('last_ray', describe(last), 93, 18, '#8ff0e4');
    label('ray_count', t('rays_count', {count: view.history.length}), 67);
    label('legend', t('ray_legend'), 522);
    if (guessing) label('warning', t('guess_warning'), 547, 16, '#ffdf9d');

    for (let port = 0; port < 32; port++) {
      const offset = (port % 8) * 40;
      const [x, y] = [[72 + offset, 134], [402, 187 + offset],
        [72 + offset, 499], [22, 187 + offset]][Math.floor(port / 8)];
      const clue = fired.get(port) ?? marked.get(port);
      const latest = last && (last.entry === port || last.outcome.exit === port);
      const available = active && !guessing && !fired.has(port);
      const style = latest ? (available ? 'latest_open' : 'latest') :
        available ? 'port_open' : clue ? 'port_used' : 'port_idle';
      piece('edge_' + port, style, x, y, clue?.marker ?? String(port + 1),
        clue ? describe(clue.shot) : t('fire_entry', {entry: port + 1}));
      if (available) target('fire_' + port, x, y, t('fire_entry', {entry: port + 1}), {fire: port});
    }
    if (active && !guessing) control('guess_mode', t('guess_button'));
    if (guessing) {
      control('confirm_guess', t('confirm_guess', {count: selected.length}), {guess: selected}, selected.length !== 4);
      control('cancel_guess', t('cancel'));
    }

    const move = moves.get(event);
    return {scene, local_state: {key, selected, guessing}, ...(move ? {make_move: move} : {})};
  },
};
