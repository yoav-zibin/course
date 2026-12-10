const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const {view} = state;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
    const playerName = seat => {
      const name = state.players.find(player => player.player_index === seat)?.name || t('seat', {seat: seat + 1});
      const letters = Array.from(name);
      return letters.length <= 18 ? name : letters.slice(0, 17).join('') + '…';
    };
    const ongoing = state.status === 'ongoing' && !view.over;
    const active = ongoing && !state.replay && state.acting_for_player_index === view.cur &&
      state.turn_of_player_indices?.includes(view.cur);
    const stats = Object.fromEntries(view.panels.find(panel => panel.id === 'team').items.map(item => [item.k, item.p]));
    const {now, goal} = stats.progress_of;
    const {hp} = stats.team_hp;
    const {r, total} = stats.round_of;
    const {shield} = stats.shield_now;
    const scene = {labels: [], pieces: [], paths: [], controls: []};
    const label = (id, text, y, size, color = '#f6eee2') => {
      scene.labels.push({id, text, x: 22, y, color,
        font_size: Math.min(size, Math.floor(435 / (Math.max(1, Array.from(text).length) * 0.62)))});
    };
    const line = (id, x, end, y, width, color) => {
      scene.paths.push({id, points: [{x, y}, {x: end, y}], width, color});
    };
    const meter = (id, value, max, y, color) => {
      const start = 24;
      const width = 432;
      scene.pieces.push({id: id + '_track', type: 'meter_track', board: 'table',
        position: {x: start + width / 2, y}, actions: []});
      if (value > 0) line(id + '_fill', start, start + width * Math.min(value, max) / max, y, 8, color);
    };

    const status = view.over ? (view.winners.length ? 'team_won' : hp <= 0 ? 'team_lost_health' : 'team_lost_time') :
      state.status === 'over' ? 'over_none' : ongoing ? (active ? 'choose_turn' : 'waiting_for') : 'waiting_platform';
    label('turn', t(status, {names: playerName(view.cur)}), 16, 28, '#a9e5d3');
    label('round', t('round_of', {r, total}), 52, 21);
    line('divider', 22, 458, 82, 2, '#435767');
    label('progress', t('progress_of', {now: Math.min(now, goal), goal}), 94, 22);
    meter('progress_bar', now, goal, 128, '#f5c77a');
    label('health', t('health_max', {hp, max: 6}), 143, 22);
    meter('health_bar', hp, 6, 177, hp <= 2 ? '#ffab99' : '#8bdabe');
    label('shield', t('shield_now', {shield}), 192, 21);

    const last = view.last;
    if (last?.action) {
      label('last_action', t('last_' + last.action, {name: playerName(last.seat), gain: last.gain}), 230, 21, '#f5d39f');
      if (last.strike !== undefined) {
        label('last_strike', t(last.damage ? 'strike_damage' : 'strike_blocked',
          {strike: last.strike, damage: last.damage}), 259, 20, '#ffc8b8');
      }
    } else if (ongoing) {
      label('goal', t('mission_goal', {goal}), 230, 21, '#f5d39f');
    }
    if (state.replay) label('replay_status', t('replay', state.replay), 290, 18);

    const choices = active ? view.legal : [];
    for (const {k} of choices) {
      scene.controls.push({id: k, label: t(k + '_effect', {gain: Math.min(1, 6 - hp)}), kind: 'button'});
    }
    const choice = event?.type === 'tap' && choices.find(({k}) => k === event.id);
    return {scene, ...(choice ? {make_move: choice.move} : {})};
  },
};
