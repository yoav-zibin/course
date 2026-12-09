const gameUI = {
  reduce(message) {
    const state = message.state_changed ?? message;
    const view = state.view;
    const night = view.phase.startsWith('night');
    const finished = state.status === 'over' || view.over;
    const turn = state.turn_of_player_indices?.[0] ?? (view.seat >= 0 ? view.seat : null);
    const playing = state.status === 'ongoing' && !finished;
    const active = playing && !state.replay && view.your_seat >= 0 &&
      state.acting_for_player_index === view.your_seat && turn === view.your_seat;
    const ready = night && view.your_role === 'villager';
    const choices = new Map((active ? view.options : []).map(move => [move.pick, move]));
    const verb = !night ? 'vote' : view.your_role === 'detective' ? 'investigate' : 'target';
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const fullName = seat => state.players[seat]?.name || t('player_number', {n: seat + 1});
    const name = seat => {
      const letters = Array.from(fullName(seat));
      return letters.length > 16 ? letters.slice(0, 15).join('') + '…' : letters.join('');
    };
    const role = value => t('name_' + value);
    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const accent = '#ffda93';
    const muted = '#b5c5d5';
    const label = (id, value, x, y, size, width, color = '#f3f6fb') => {
      const units = Array.from(value).reduce((sum, char) => sum + (/^[\x00-\x7F]$/.test(char) ? .75 : 1.06), 0);
      scene.labels.push({id, text: value, x, y, font_size: Math.min(size, width / Math.max(1, units)), color});
    };
    const line = (id, value, y, size = 21, color) => label(id, value, 22, y, size, 376, color);
    const moves = new Map();

    if (view.over) {
      line('phase', t(view.draw ? 'board_draw' : view.mafia_won ? 'mafia_victory' : 'village_victory'), 14, 30);
      if (!view.draw) {
        line('status', t(view.mafia_won ? 'parity' : 'mafia_out'), 55, 22, accent);
      }
    } else if (!playing) {
      line('phase', t('title'), 14, 30);
      line('status', t(finished ? 'match_ended' : 'waiting_start'), 55, 22, accent);
    } else {
      line('phase', t(night ? 'night_heading' : 'day_heading'), 14, 30);
      const status = !active ? t(turn === null ? 'waiting_start' : 'waiting', {name: turn === null ? '' : name(turn)}) :
        t(ready ? 'ready_prompt' : verb + '_prompt');
      line('status', status, 55, 22, accent);
    }
    if (view.your_role) {
      const out = !view.alive[view.your_seat];
      line('role', t(out && !finished ? 'your_role_out' : 'your_role', {role: role(view.your_role)}), 85, 20, muted);
    }

    state.players.forEach((_, seat) => {
      const y = 138 + seat * 54;
      const legal = choices.has(seat) && !(ready && seat === view.your_seat);
      const current = playing && turn === seat;
      const out = !view.alive[seat];
      const type = legal ? 'eligible' : current ? 'current' : out ? 'out' : 'seat';
      const investigation = view.investigations.find(result => result.seat === seat);
      const revealedRole = view.roles?.[seat] ?? (seat === view.last_day?.eliminated ? view.last_day.role : null);
      const knowledge = revealedRole ? role(revealedRole) :
        investigation ? t(investigation.is_mafia ? 'result_mafia' : 'result_not_mafia') : '';
      const voteCount = playing && !night ? view.votes.filter(vote => vote.pick === seat).length : 0;
      const detail = [knowledge, voteCount ? t('vote_count', {n: voteCount}) : ''].filter(Boolean).join(' · ');
      scene.pieces.push({id: 'seat_' + seat, type, board: 'main', position: {x: 210, y}, actions: []});
      label('name_' + seat, (current ? '▶ ' : '') + (seat + 1) + ' · ' + name(seat),
        28, y - (detail ? 21 : 12), 21, 244, out ? muted : '#f3f6fb');
      if (detail) label('detail_' + seat, detail, 28, y + 1, 17, 230, accent);

      const marker = out ? t('eliminated') : legal ? t(verb) : '';
      if (marker) label('marker_' + seat, marker, 285, y - 11, 19, 104, legal ? accent : muted);
      if (legal) {
        const id = 'pick_' + seat;
        scene.targets.push({id, board: 'main', position: {x: 210, y},
          aria_label: t(verb + '_name', {name: fullName(seat)}),
          color: '#00000000', hit_area: {x: -194, y: -24, width: 388, height: 48}});
        moves.set(id, choices.get(seat));
      }
    });

    if (active && ready && choices.has(view.your_seat)) {
      scene.controls.push({id: 'ready', kind: 'button', label: t('night_ready')});
      moves.set('ready', choices.get(view.your_seat));
    }
    const updates = [];
    const vote = night ? null : view.votes[view.votes.length - 1];
    if (vote && !finished) {
      updates.push(['last_vote', t('last_vote', {name: name(vote.seat), target: name(vote.pick)})]);
    }
    const day = view.last_day;
    const dayResult = day && ['day_result', day.eliminated === null ? t('day_result_tie') :
      t('day_result_eliminated', {name: name(day.eliminated), role: role(day.role)})];
    const dawn = view.last_night_victim === null ? null :
      ['night_result', t('night_result', {name: name(view.last_night_victim)})];
    const latestAtVote = night !== view.over;
    updates.push(...(latestAtVote ? [dayResult, dawn] : [dawn, dayResult]));
    updates.filter(Boolean).forEach(([id, value], i) => line(id, value, 329 + 25 * i, 20, i === 0 ? '#f3f6fb' : muted));

    const event = message.event;
    const move = event?.type === 'tap' ? moves.get(event.id) : undefined;
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
