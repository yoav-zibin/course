const MARGIN = 24;
const WIDTH = 620;
const BODY_WIDTH = WIDTH - 2 * MARGIN;
const START = 150;
const SEAT_COLORS = ['#f3cd8e', '#a9ded3', '#b5ccff', '#efd0fc', '#ffaeb1', '#d2e4a8'];

function words(text, width) {
  const lines = [];
  let line = '';
  for (const word of text.trim().split(/\s+/u)) {
    if (line && line.length + 1 + word.length > width) {
      lines.push(line);
      line = '';
    }
    const chunks = Array.from(word);
    while (chunks.length > width) lines.push(chunks.splice(0, width).join(''));
    const tail = chunks.join('');
    if (tail) line = line ? line + ' ' + tail : tail;
  }
  if (line) lines.push(line);
  return lines;
}

function plan(panels, text) {
  const pages = [[]];
  let y = START;
  const add = row => {
    const height = row.height;
    if (y + height > BOARD.height - 25) {
      pages.push([]);
      y = START;
    }
    pages[pages.length - 1].push({...row, y});
    y += height;
  };
  for (const panel of panels) {
    if (!panel.items.length) continue;
    if (panel.title) add({title: text(panel.title), height: 36});
    const list = panel.kind === 'list' || panel.kind === 'text';
    const longest = Math.max(...panel.items.map(item => text(item).length));
    const columns = longest > 72 ? 1 : longest > 42 ? 2 : 4;
    const cols = list ? 1 : panel.kind === 'grid' ? panel.cols || 4 : Math.min(columns, panel.items.length);
    for (let i = 0; i < panel.items.length; i += cols) {
      const items = panel.items.slice(i, i + cols);
      const height = list ? Math.max(30, Math.min(5, words(text(items[0]), 55).length) * 20 + 10) : 77;
      add({items, first: i, panel: panel.id, height, list, cols});
    }
    y += 14;
  }
  return pages;
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, values = {}) =>
      (strings[key] ?? key).replace(/\{(\w+)\}/g, (token, arg) => String(values[arg] ?? token));
    const itemText = item => item.h ? '?' : item.k ? t(item.k, item.p) : String(item.t ?? '');
    const names = state.players.map(player => {
      const name = Array.from(player.name);
      return name.length > 16 ? name.slice(0, 15).join('') + '…' : name.join('');
    });
    const turn = state.turn_of_player_indices || [];
    const active = !view.over && state.status === 'ongoing' && !state.replay &&
      state.acting_for_player_index === view.cur && turn.includes(view.cur);
    const legal = active ? view.legal : [];
    const pages = plan(view.panels, itemText);
    const key = String(state.move_count ?? 0) + ':' + view.cur;
    let page = Math.min(previous?.key === key ? previous.page : 0, pages.length - 1);
    if (event?.type === 'tap') {
      if (event.id === 'panel_previous') page = Math.max(0, page - 1);
      if (event.id === 'panel_next') page = Math.min(pages.length - 1, page + 1);
    }

    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const moves = new Map();
    const control = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      if (move) moves.set(id, move);
    };
    const label = (id, text, x, y, font_size, color = '#f2f1f6') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const lines = (id, text, x, y, size, width, limit, color) => {
      const wrapped = words(text, width);
      if (wrapped.length > limit) wrapped[limit - 1] = wrapped[limit - 1].slice(0, width - 1) + '…';
      wrapped.slice(0, limit).forEach((line, index) => label(id + '_' + index, line, x,
        y + index * (size + 3), size, color));
    };

    lines('title', t('title'), MARGIN, 15, 25, 45, 2, '#fff3d9');
    const done = view.over || state.status === 'over';
    const winners = view.winners.map(seat => names[seat]).join(', ');
    const status = state.replay ? t('replay', state.replay) :
      done ? view.winners.length === 1 ? t('over_wins', {name: winners})
        : view.winners.length > 1 && BOARD.team ? t('panel_team_wins', {names: winners})
        : view.winners.length > 1 ? t('over_draw', {names: winners})
        : t('over_none') :
      active ? view.status ? itemText(view.status) : t('your_turn') :
      t('waiting_for', {names: turn.map(seat => names[seat]).join(', ')});
    lines('status', status, MARGIN, 74, 17, 57, 2, '#c7dfdc');
    const slots = Math.min(3, view.n);
    names.slice(0, view.n).forEach((name, seat) => {
      const score = view.scores?.[seat];
      const you = state.my_player_index === seat;
      const content = score == null ? t(you ? 'player_you' : 'player_plain', {name}) :
        t(you ? 'player_you_score' : 'player_score', {name, score});
      lines('player_' + seat, content, MARGIN + (seat % slots) * BODY_WIDTH / slots,
        115 + Math.floor(seat / slots) * 21, 14, slots === 3 ? 22 : 30, 1, SEAT_COLORS[seat % SEAT_COLORS.length]);
    });
    scene.paths.push({id: 'separator', points: [{x: MARGIN, y: START - 4}, {x: WIDTH - MARGIN, y: START - 4}],
      width: 2, color: '#686a88'});

    const attached = new Map();
    legal.forEach((entry, index) => {
      const location = entry.at?.join(':');
      const name = itemText(entry);
      if (location && !attached.has(location)) {
        attached.set(location, {entry, index, name});
      } else {
        control('panel_action_' + index, name || t('panel_select'), entry.move);
      }
    });
    pages[page].forEach((row, rowIndex) => {
      if (row.title !== undefined) {
        lines('section_' + rowIndex, row.title, MARGIN, row.y + 4, 19, 54, 1, '#f3cd8e');
        return;
      }
      const width = BODY_WIDTH / row.cols;
      row.items.forEach((item, offset) => {
        const index = row.first + offset;
        const id = 'item_' + rowIndex + '_' + offset;
        const content = itemText(item);
        const left = MARGIN + offset * width;
        const position = {x: left + width / 2, y: row.y + row.height / 2};
        const treatment = item.h ? 8 : Math.max(0, Math.min(7, item.c ?? 0));
        if (row.list) {
          lines(id, content, left + 8, row.y + 5, 17, 55, 5, '#dae6e9');
        } else {
          scene.pieces.push({id, type: 'tile_' + row.cols + '_' + treatment,
            board: 'table', position, aria_label: content || undefined, actions: []});
          const columns = Math.max(7, Math.floor((width - 16) / 8.7));
          lines(id, content, left + 9, row.y + 12, 16, columns, 3, treatment === 7 ? '#fff3d9' : '#182231');
        }
        const action = attached.get(row.panel + ':' + index);
        if (action) {
          const target = 'panel_action_' + action.index;
          const aria_label = action.name || content || t('panel_select');
          scene.targets.push({id: target, board: 'table', position, aria_label,
            color: '#f3cd8e', hit_area: {x: -(width - 8) / 2, y: -(row.height - 10) / 2,
              width: width - 8, height: row.height - 10}});
          moves.set(target, action.entry.move);
        }
      });
    });
    if (page > 0) control('panel_previous', t('panel_previous'));
    if (page + 1 < pages.length) control('panel_next', t('panel_next'));

    const move = active && event?.type === 'tap' ? moves.get(event.id) : null;
    return {scene, local_state: {key, page}, ...(move ? {make_move: move} : {})};
  },
};
