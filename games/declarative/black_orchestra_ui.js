const ACTIONS = ['attack', 'defend', 'repair'];
const INK = '#f6f1e5';
const MUTED = '#b6c8ca';
const GOLD = '#f8d895';

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = seat => {
      const full = state.players?.[seat]?.name || text('seat_name', {seat: seat + 1});
      const letters = Array.from(full);
      return letters.length > 14 ? letters.slice(0, 13).join('') + '…' : full;
    };
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const label = (id, value, x, y, size, color = INK, width = 368 - x) => {
      const units = Array.from(value).reduce((sum, char) =>
        sum + (/\p{Script=Han}|\p{Extended_Pictographic}/u.test(char) ? 1.1 : 0.6), 0);
      const font_size = Math.min(size, Math.floor(width / Math.max(1, units)));
      scene.labels.push({id, text: value, x, y, font_size, color});
    };
    const piece = (id, type, x, y) =>
      scene.pieces.push({id, board: 'table', type, position: {x, y}, actions: []});
    const track = (id, x, y, value, max, color) => {
      const line = (suffix, width, tone) => scene.paths.push({
        id: id + suffix, points: [{x, y}, {x: x + width, y}], color: tone, width: 5,
      });
      line('_track', 147, '#41565d');
      if (value > 0) line('_fill', 147 * Math.min(value / max, 1), color);
    };

    const stats = Object.fromEntries(view.panels.find(panel => panel.id === 'team').items.map(item => [item.k, item.p]));
    const {now, goal} = stats.progress_of;
    const {hp} = stats.team_hp;
    const active = state.status === 'ongoing' && !state.replay && !view.over &&
      view.cur === state.acting_for_player_index && state.turn_of_player_indices?.includes(view.cur);
    const legal = new Map((active ? view.legal : []).map(entry => [Object.keys(entry.move)[0], entry.move]));

    label('round', text('round_of', stats.round_of), 16, 11, 16, MUTED, 174);
    label('shield', text('shield_now', stats.shield_now), 206, 11, 16, MUTED);
    label('progress', text('progress_of', {now, goal}), 16, 38, 16, INK, 174);
    label('health', text('team_hp', {hp}), 206, 38, 16);
    track('progress', 17, 68, now, goal, GOLD);
    track('health', 207, 68, hp, 5, hp <= 2 ? '#f6a29a' : '#91d5be');

    const status = view.over ? view.winners.length ? 'team_win' : hp === 0 ? 'team_loss_health' : 'team_loss_rounds' :
      state.status === 'over' ? 'over_none' : state.replay ? 'replay' :
      !Number.isInteger(view.cur) ? 'waiting_platform' : active ? 'choose_turn' : 'waiting_for';
    const statusArgs = status === 'replay' ? state.replay :
      Number.isInteger(view.cur) ? {name: name(view.cur), names: name(view.cur)} : {};
    label('status', text(status, statusArgs), 16, 87, 19, GOLD);

    const last = view.last;
    if (last?.action) {
      const key = last.action === 'repair' && last.amount === 0 ? 'last_full' : 'last_' + last.action;
      label('last_action', text(key, {name: name(last.seat), amount: last.amount}), 16, 119, 15);
    } else if (!view.over && state.status !== 'over') {
      label('objective', text('team_goal', {goal}), 16, 119, 15);
    }
    const strike = view.panels.find(panel => panel.id === 'info')?.items[0];
    if (strike) {
      const damage = strike.p.damage;
      label('strike', text(damage ? 'strike_damage' : 'strike_blocked', {r: strike.p.r, damage}), 16, 141, 15, MUTED);
    }

    if (!view.over && state.status !== 'over') {
      ACTIONS.forEach((action, index) => {
        const y = 166 + 55 * index;
        const position = {x: 192, y: y + 25};
        const available = legal.has(action);
        const effect = action === 'repair' && hp === 5 ? 'effect_full' : 'effect_' + action;
        const title = text('act_' + action);
        const detail = text(effect);
        piece('option_' + action, available ? 'ready' : 'idle', position.x, position.y);
        label('action_' + action, title, 28, y + 2, 17, available ? INK : MUTED);
        label('effect_' + action, detail, 28, y + 23, 14, MUTED);
        if (available) {
          scene.targets.push({id: action, board: 'table', position, color: '#00000000',
            hit_area: {x: -176, y: -25, width: 352, height: 50},
            aria_label: title + '. ' + detail});
        }
      });
    }

    const event = message.event;
    const move = event?.type === 'tap' ? legal.get(event.id) : null;
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
