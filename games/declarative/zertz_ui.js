const COLORS = ['white', 'grey', 'black'];

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const scene = {labels: [], pieces: [], targets: [], controls: [], paths: []};
    if (!Array.isArray(view?.rings)) return {scene};

    const words = {...WORDS, ...state.strings};
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, field) => args[field] ?? '');
    const name = (seat) => {
      const full = state.players?.[seat]?.name || t('seat_name', {n: seat + 1});
      const chars = Array.from(full);
      return chars.length > 14 ? chars.slice(0, 13).join('') + '…' : full;
    };
    const label = (id, text, x, y, font_size = 18, color = '#f6f4e8') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, board, position, extra = {}) =>
      scene.pieces.push({id, type, board, position, actions: [], ...extra});
    const actions = new Map();
    const target = (id, board, position, aria_label, action, marker = '#ffdc92a0') => {
      scene.targets.push({id, board, position, aria_label, color: marker,
        hit_area: {x: -24, y: -24, width: 48, height: 48}});
      actions.set(id, action);
    };
    const cell = i => ({cell: String(i)});
    const seat = view.to_move;
    const over = view.winner != null || view.draw || state.status === 'over';
    const active = !over && state.status === 'ongoing' && !state.replay &&
      seat === state.acting_for_player_index;
    const key = state.move_count + ':' + seat;
    const saved = active && previous?.key === key ? previous : {};
    let color = saved.color ?? null;
    let at = saved.at ?? null;
    let from = view.chain >= 0 ? view.chain : saved.from ?? null;
    const event = message.event?.type === 'tap' ? message.event.id : null;
    const jumping = view.jumps.length > 0;
    const poolEmpty = !view.pool.some(Boolean);
    const supply = poolEmpty ? view.captured[seat] : view.pool;
    let move;

    if (active && event === 'cancel') {
      color = at = from = null;
    }
    if (active && jumping && view.chain < 0 && view.jumps.some(([i]) => event === 'from_' + i)) {
      const source = Number(event.slice(5));
      from = from === source ? null : source;
    }
    if (active && !jumping) {
      const nextColor = COLORS.find((c, i) => event === 'color_' + c && supply[i] > 0);
      if (nextColor) {
        color = nextColor;
        at = null;
      }
      if (color && at === null) {
        const drop = view.drops.find(({at: i}) => event === 'place_' + i);
        if (drop?.remove.length) at = drop.at;
        else if (drop) move = {place: color, at: drop.at};
      }
    }

    const last = view.last_action;
    const status = view.winner != null ? t('wins', {name: name(view.winner)}) :
      view.draw ? t('board_draw') : over ? t('over') :
      state.replay ? t('zertz_replay', {n: state.replay.index}) :
      active ? t('your_move', {name: name(seat)}) : t('waiting_for', {names: name(seat)});
    label('status', status, 16, 12, 22, '#ffe1a4');

    const prompt = view.draw ? 'zertz_limit' : last?.reason === 'filled' ? 'zertz_filled' :
      last?.reason === 'blocked' ? 'zertz_blocked' : !active ? null :
      jumping ? (from === null ? 'zertz_choose_jump' : view.chain >= 0 ? 'zertz_chain' : 'zertz_land') :
      at !== null ? 'zertz_remove' : color ? 'zertz_place' : 'zertz_colour';
    if (prompt) label('prompt', t(prompt), 16, 45, 17, '#c4e3d7');

    if (!over) {
      label('supply', t(poolEmpty ? 'zertz_reserve' : 'zertz_pool'), 16, 99, 17);
      COLORS.forEach((c, index) => {
        const position = {x: 245 + 63 * index, y: 110};
        const legal = active && !jumping && supply[index] > 0;
        const aria = t('play_colour', {colour: t('colour_' + c), count: supply[index]});
        if (legal || color === c) {
          piece('supply_frame_' + c, color === c ? 'selected_ring' : 'legal_ring', 'background', position);
        }
        piece('supply_' + c, 'supply_' + c, 'background', position, {
          text: String(supply[index]), aria_label: aria, opacity: supply[index] > 0 ? 1 : 0.55,
        });
        if (legal) target('color_' + c, 'background', position, aria, null, '#00000000');
      });
    }

    view.rings.forEach((ring, i) => {
      const position = cell(i);
      if (!ring) {
        if (i === last?.move.remove) piece('last_removed', 'removed', 'main', position, {text: '×'});
        return;
      }
      const selected = i === at || i === from;
      const recent = i === last?.move.at || i === last?.move.to || i === last?.move.from;
      piece('ring_' + i, selected ? 'selected_ring' : recent ? 'recent_ring' : 'ring', 'main', position);
      const value = i === at && color ? COLORS.indexOf(color) + 1 : view.board[i];
      if (value) {
        piece('marble_' + i, 'marble_' + value, 'main', position, {
          aria_label: t('marble_here', {colour: t('colour_' + COLORS[value - 1]), ring: i + 1}),
        });
      }
    });

    if (active && jumping) {
      const origins = [...new Set(view.jumps.map(([i]) => i))];
      if (view.chain < 0) {
        for (const i of origins) {
          if (i === from) continue;
          piece('can_jump_' + i, 'legal_ring', 'main', cell(i));
          target('from_' + i, 'main', cell(i), t('jump_from', {ring: i + 1}), null, '#00000000');
        }
      }
      for (const [i, to] of view.jumps) {
        if (i !== from) continue;
        target('to_' + to, 'main', cell(to), t('jump_to', {ring: to + 1}), {from: i, to});
      }
    } else if (active && color && at === null) {
      for (const drop of view.drops) {
        target('place_' + drop.at, 'main', cell(drop.at), t('place_here', {ring: drop.at + 1}), null);
      }
    } else if (active && color) {
      const placement = view.drops.find(drop => drop.at === at);
      for (const remove of placement?.remove ?? []) {
        target('remove_' + remove, 'main', cell(remove), t('remove_this', {ring: remove + 1}),
          {place: color, at, remove});
        piece('remove_mark_' + remove, 'remove_mark', 'main', cell(remove), {text: '×'});
      }
    }

    if (active && (color || (from !== null && view.chain < 0))) {
      scene.controls.push({id: 'cancel', label: t('clear_selection'), kind: 'button'});
    }
    if (last) {
      const args = {name: name(last.seat), n: last.captures};
      const key = last.captures > 0 ? 'zertz_capture' :
        last.move.remove === undefined ? 'zertz_placed' : 'zertz_shrank';
      label('last_action', t(key, args), 16, 516, 17, '#b5ddd7');
    }
    label('captured', t('zertz_captured'), 16, 549, 16, '#c4e3d7');
    view.captured.forEach((taken, i) => {
      const x = 16 + i * 208;
      label('captured_by_' + i, name(i), x, 572, 17,
        i === (over ? view.winner : seat) ? '#ffe1a4' : '#f6f4e8');
      taken.forEach((count, j) => {
        const c = COLORS[j];
        piece('captured_' + i + '_' + c, 'supply_' + c, 'background', {x: x + 21 + j * 56, y: 615}, {
          text: String(count), aria_label: t('zertz_count', {colour: t('colour_' + c), n: count}),
        });
      });
    });
    label('goal', t('zertz_goal'), 16, 646, 15, '#c4e3d7');

    move = active ? move ?? actions.get(event) : null;
    return {scene, local_state: {key, color, at, from}, ...(move ? {make_move: move} : {})};
  },
};
