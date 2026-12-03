const PITCH_COLORS = ['#ffcf86', '#9cddff'];
const DIRECTIONS = ['north', 'northeast', 'east', 'southeast',
  'south', 'southwest', 'west', 'northwest'];

function pitchPosition(node) {
  return {x: 44 + (node % 9) * 42, y: 177 + Math.floor(node / 9) * 42};
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view;
    const scene = {labels: [], pieces: [], targets: [], paths: [], controls: []};
    const strings = {...WORDS, ...state.strings};
    const text = (key, values = {}) =>
      strings[key].replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
    const label = (id, text, x, y, font_size, color = '#fff4e2') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const path = (id, nodes, color, width) =>
      scene.paths.push({id, points: nodes.map(pitchPosition), color, width});
    const piece = (id, node, type) =>
      scene.pieces.push({id, board: 'main', position: pitchPosition(node), type,
        actions: []});

    if (!view) {
      label('status', text('waiting_platform'), 20, 24, 24);
      return {scene};
    }

    const shorten = (name, limit) => {
      const letters = Array.from(name);
      return letters.length > limit ? letters.slice(0, limit - 1).join('') + '…' : name;
    };
    const names = state.players.map(player => shorten(player.name, 12));
    const seat = view.active;
    const ended = state.status === 'over' || view.phase === 'over';
    const canAct = !ended && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === seat;
    const between = view.phase === 'between';
    const status = ended ? view.winner < 0 ? text('match_ended') :
      text('winner', {name: names[view.winner]}) :
      between ? text('point_winner', {name: names[view.pointWinner]}) :
      text('turn_of', {name: names[seat]});
    const statusColor = ended ? PITCH_COLORS[view.winner] :
      PITCH_COLORS[between ? view.pointWinner : seat];
    label('status', status, 20, 73, 26, statusColor);

    view.scores.forEach((score, i) => {
      const x = 20 + i * 202;
      const scoreName = shorten(names[i], /[^\u0000-\u024f]|[MW]/u.test(names[i]) ? 7 : 12);
      label('score_' + i, text('score', {name: scoreName, score, n: score}), x, 12, 19, PITCH_COLORS[i]);
      label('attack_' + i, text(i === 0 ? 'attacks_north' : 'attacks_south'), x, 38, 19);
    });
    scene.paths.push({id: 'score_divider', points: [{x: 20, y: 64}, {x: 404, y: 64}],
      color: '#5a7c70', width: 2});

    let feedback;
    if (view.reason === 'goal') {
      feedback = view.last[2] === view.pointWinner ? 'point_goal' : 'point_own_goal';
    } else if (view.reason === 'block') {
      feedback = 'point_block';
    } else if (!ended) {
      feedback = view.bounce ? 'rebound' : canAct ? 'tap_dot' :
        view.last.length ? 'fresh_dot' : null;
    }
    if (feedback) label('feedback', text(feedback), 20, 105, 21);

    if (state.replay) {
      label('phase', text('replay', state.replay), 20, 135, 18);
    } else if (between && !ended) {
      label('phase', text('next_kickoff', {name: names[seat]}), 20, 135, 20, PITCH_COLORS[seat]);
    } else {
      label('phase', text('pitch', {round: view.round}), 20, 135, 18);
    }

    path('rim', [12, 9, 99, 102], '#9cbbae', 3);
    path('rim_far', [14, 17, 107, 104], '#9cbbae', 3);
    path('north_net', [12, 3, 5, 14], PITCH_COLORS[0], 4);
    path('south_net', [102, 111, 113, 104], PITCH_COLORS[1], 4);
    path('center', [54, 62], '#648c7f', 2);
    for (let row = 1; row <= 11; row++) {
      for (let col = 0; col < 9; col++) {
        const node = row * 9 + col;
        piece('dot_' + node, node, 'dot');
      }
    }
    for (const node of [3, 4, 5, 111, 112, 113]) piece('dot_' + node, node, 'dot');

    for (let i = 0; i < view.lines.length; i++) {
      const value = view.lines[i];
      if (value === '.') continue;
      const [a, b] = BOARD.edges[i].map(pitchPosition);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const orientation = dx && dy ? 'diagonal' : 'straight';
      scene.pieces.push({id: 'trail_' + i, board: 'main', type: orientation + '_' + value,
        position: {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2},
        rotation: Math.atan2(dy, dx) * 180 / Math.PI, actions: []});
    }
    if (view.last.length === 3) {
      const [from, to, kicker] = view.last;
      path('last_kick_outline', [from, to], '#fff4e2', 9);
      path('last_kick', [from, to], PITCH_COLORS[kicker], 5);
    }
    piece('ball', view.ball, 'ball');

    const event = message.event?.type === 'tap' ? message.event.id : null;
    if (canAct && between) {
      scene.controls.push({id: 'next_pitch', kind: 'button', label: text('next')});
      if (event === 'next_pitch') return {scene, make_move: {type: 'next'}};
    } else if (canAct) {
      for (const direction of view.legal) {
        scene.targets.push({id: 'kick_' + direction, board: 'main',
          position: pitchPosition(view.destinations[direction]),
          aria_label: text('kick', {direction: text(DIRECTIONS[direction])}),
          color: '#ffe49b', hit_area: {x: -20, y: -20, width: 40, height: 40}});
      }
      const direction = view.legal.find(index => event === 'kick_' + index);
      if (direction !== undefined) return {scene, make_move: {type: 'kick', direction}};
    }
    return {scene};
  },
};
