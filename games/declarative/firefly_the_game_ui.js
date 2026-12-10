const SPOTS = ['wood', 'stone', 'gold', 'build', 'trade', 'rest'];
const INK = '#f6f2e6';
const MUTED = '#cbdfda';
const GOLD = '#ffe0a0';

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...SOURCE_STRINGS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => String(values[arg]));
    const scene = {pieces: [], targets: [], labels: [], paths: [], controls: []};

    // Use a smaller type size for long translations and account display names.
    function label(id, text, x, y, size, width, color = INK) {
      let units = 0;
      for (const char of text) {
        if (/\p{Mark}/u.test(char)) continue;
        units += /[\p{Script=Han}\p{Extended_Pictographic}]/u.test(char) ? 1 :
          /[MW@%]/u.test(char) ? 0.92 : /[ilI., ']/u.test(char) ? 0.31 : 0.65;
      }
      const fitted = Math.min(size, width / Math.max(1, units));
      scene.labels.push({id, text, x, y: y + (size - fitted) / 2, font_size: fitted, color});
    }

    if (!view) {
      label('status', t('waiting_platform'), 14, 22, 20, 342);
      return {scene};
    }

    const name = seat => state.players[seat]?.name ?? t('seat_name', {seat: seat + 1});
    const turns = state.turn_of_player_indices || [];
    const done = view.over || state.status === 'over';
    const active = !done && !state.replay && state.status === 'ongoing' &&
      state.acting_for_player_index === view.cur && turns.includes(view.cur);
    const legal = new Map(active ? view.legal.map(entry => [entry.move.spot, entry.move]) : []);
    const spots = view.panels.find(panel => panel.id === 'spots').items;
    const stocks = view.panels.find(panel => panel.id === 'res').items;
    const winners = view.winners.map(name).join(', ');

    const header = state.replay ? t('replay', state.replay) :
      view.status ? t(view.status.k, view.status.p) : t(done ? 'results' : 'spots_title');
    label('round', header, 14, 11, 15, 342, MUTED);

    let status = t('waiting_platform');
    if (done) {
      status = view.winners.length === 1 ? t('over_wins', {name: winners}) :
        view.winners.length > 1 ? t('over_draw', {names: winners}) : t('over_none');
    } else if (turns.length) {
      status = active ? t('choose_spot') : t('waiting_for', {names: turns.map(name).join(', ')});
    }
    label('status', status, 14, 31, 21, 342, active || done ? GOLD : INK);

    if (view.last) {
      const {seat, spot} = view.last;
      label('last', t('last_action', {name: name(seat), action: t('spot_' + SPOTS[spot])}),
        14, 61, 15, 342, MUTED);
    } else if (!done) {
      label('start', t('spot_limit'), 14, 61, 15, 342, MUTED);
    }

    if (!done) {
      SPOTS.forEach((spot, index) => {
        const id = 'spot_' + index;
        const left = 14 + (index % 2) * 175;
        const top = 86 + Math.floor(index / 2) * 74;
        const available = legal.has(index);
        // The existing filtered view marks occupied spots with color index 6.
        const occupied = spots[index].c === 6;
        const reason = occupied ? t('occupied') : active && !available ? t('need_resources') :
          index === 5 ? t('always_open') : '';
        const title = t('action_' + spot);
        const effect = t('effect_' + spot);
        const aria = t('spot_' + spot);
        scene.pieces.push({
          id, type: available ? 'available' : occupied ? 'occupied' : 'idle',
          board: 'table', position: {x: left + 83, y: top + 33},
          actions: available ? ['tap'] : [], aria_label: reason ? aria + '. ' + reason : aria,
        });
        const text = available ? '#211c16' : INK;
        label(id + '_title', title, left + 10, top + 6, 18, 146, text);
        label(id + '_effect', effect, left + 10, top + 28, 14, 146, text);
        if (reason) label(id + '_reason', reason, left + 10, top + 46, 14, 146, available ? '#4a3520' : MUTED);
      });
    }

    const tableY = done ? 106 : 317;
    if (view.over) label('bonus_rule', t('bonus_rule'), 14, tableY - 23, 15, 342, MUTED);
    const columns = [
      ['stock_wood', 158, 43], ['stock_stone', 202, 43], ['stock_gold', 246, 40],
      [view.over ? 'final_points' : 'stock_points', 288, 68],
    ];
    label('players_header', t('players_header'), 14, tableY, 14, 130, MUTED);
    columns.forEach(([key, x, width]) => label(key, t(key), x, tableY, 14, width, MUTED));
    stocks.forEach(({p}, seat) => {
      const y = tableY + 20 + seat * 26;
      const winner = view.over && view.winners.includes(seat);
      const current = !done && turns.includes(seat);
      const color = winner || current ? GOLD : INK;
      const displayName = seat === state.my_player_index ? t('player_you', {name: name(seat)}) : name(seat);
      const score = view.scores[seat];
      const points = view.over ? t('score_equation', {earned: p.vp, bonus: score - p.vp, total: score}) : String(p.vp);
      label('player_' + seat, displayName, 14, y, 17, 136, color);
      [p.w, p.s, p.g, points].forEach((value, index) => {
        const [, x, width] = columns[index];
        label('stock_' + seat + '_' + index, String(value), x, y, 16, width, color);
      });
    });

    const move = event?.type === 'tap' ? legal.get(SPOTS.findIndex((_, index) => event.id === 'spot_' + index)) : null;
    return move ? {scene, make_move: move} : {scene};
  },
};
