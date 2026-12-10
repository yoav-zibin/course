const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const names = state.players.map(player => player.name);
    const shortName = index => {
      const letters = Array.from(names[index] ?? '');
      return letters.length > 16 ? letters.slice(0, 15).join('') + '…' : letters.join('');
    };
    const over = state.status === 'over' || view.over;
    const active = !over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.seat;
    const scene = {labels: [], pieces: [], controls: []};
    const moves = new Map();
    const label = (id, text, x, y, font_size = 19, color = '#edf2f6') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, details = {}) => scene.pieces.push({
      id, type, board: 'main', position: {x, y}, actions: [], ...details,
    });

    if (over) {
      label('status', t(view.draw ? 'board_draw' : view.spy_won ? 'spy_victory' : 'resistance_victory'), 20, 15, 29);
      if (view.spy != null) label('reveal', t('spy_reveal', {name: shortName(view.spy)}), 20, 53, 22, '#ffcf8d');
    } else {
      label('phase', t('phase_' + view.phase), 20, 15, 29);
      label('status', active ? t('your_turn') : t('turn_name', {name: shortName(view.seat)}), 20, 52, 23);
      if (view.your_seat >= 0) {
        label('role', t(view.you_are_spy ? 'role_spy' : 'role_resistance'), 20, 81, 20, '#ffcf8d');
      }
    }

    label('mission', t('mission_round', {n: view.mission + 1}), 20, 116, 20);
    for (let index = 0; index < 5; index++) {
      const result = view.results[index];
      const type = result === true ? 'passed' : result === false ? 'failed' :
        index === view.mission ? 'current' : 'pending';
      const mark = result === true ? '✓' : result === false ? '×' : '–';
      piece('mission_' + index, type, 54 + index * 88, 161, {
        text: (index + 1) + ' ' + mark,
        aria_label: t('mission_' + type, {n: index + 1}),
      });
    }

    if (!over) {
      const hint = view.phase === 'propose' ? (active ? 'pick_progress' : 'team_progress') :
        view.phase === 'vote' ? 'ballot_hint' : 'card_progress';
      label('hint', t(hint, {
        picked: view.team.length, size: view.mission_size, played: view.mission_played,
      }), 20, 191, 20);
      label('rejections', t('rejected_count', {count: view.proposals_failed}), 20, 219, 18, '#bfdbd6');
    }

    const picks = new Map();
    for (const move of active ? view.options : []) {
      if (move.pick !== undefined) {
        picks.set(move.pick, move);
      } else {
        const id = move.approve !== undefined ? (move.approve ? 'approve' : 'reject') : move.card;
        const key = move.approve !== undefined ? id : id + '_card';
        scene.controls.push({id, label: t(key), kind: 'button'});
        moves.set(id, move);
      }
    }

    const showBallots = view.votes.length === names.length && (view.phase === 'mission' ||
      view.proposals_failed > 0 || view.last_mission?.rejected);
    for (let index = 0; index < names.length; index++) {
      const x = 121 + (index % 2) * 218;
      const y = 273 + Math.floor(index / 2) * 57;
      const id = 'pick_' + index;
      const onTeam = view.team.includes(index);
      const pick = picks.get(index);
      if (pick) moves.set(id, pick);
      piece(id, onTeam ? 'team' : pick ? 'eligible' : 'seat', x, y, pick ? {
        actions: ['tap'], aria_label: t('pick_player', {name: names[index]}),
      } : {aria_label: names[index]});
      label('name_' + index, shortName(index), x - 89, y - 21, 18);
      const tags = [];
      if (index === view.leader && !over) tags.push(t('leader'));
      if (onTeam) tags.push(t('on_team'));
      if (showBallots) {
        const ballot = view.votes.find(vote => vote.seat === index);
        tags.push(t(ballot.approve ? 'approved' : 'rejected'));
      }
      if (tags.length) label('tags_' + index, tags.join(' · '), x - 89, y + 1, 14, '#bfdbd6');
    }

    if (showBallots) {
      const approved = view.phase === 'mission';
      const yes = view.votes.filter(vote => vote.approve).length;
      label('ballot_result', t(approved ? 'team_approved' : 'team_rejected', {yes}), 20, 362, 19);
    }
    if (view.last_mission) {
      const result = view.results[view.results.length - 1];
      const key = view.last_mission.rejected ? 'mission_rejected' :
        result ? 'mission_success' : 'mission_failure';
      label('last_mission', t(key, {n: view.results.length, count: view.last_mission.fails}), 20, 393, 19, '#ffcf8d');
    }

    const move = message.event?.type === 'tap' ? moves.get(message.event.id) : null;
    return move ? {scene, make_move: move} : {scene};
  },
};
