const WIDTH = 480;
const MARGIN = 16;
const TILE_WIDTH = 218;
const TILE_HEIGHT = 84;
const SEAT_COLORS = ['#f3cd8e', '#a9ded3', '#b5ccff', '#efd0fc'];

function textWidth(value) {
  return Array.from(value).reduce((width, char) => width +
    (/[\u3000-\u9fff\uff00-\uffef]/u.test(char) ? 1 : /[\u0900-\u097f]/u.test(char) ? 0.62 : 0.57), 0);
}

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view;
    const scene = {labels: [], pieces: [], targets: [], paths: []};
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, arg) => args[arg] ?? token);
    const label = (id, value, x, y, size, color = '#f7f3e8', width = WIDTH - x - MARGIN) =>
      scene.labels.push({id, text: value, x, y, color, font_size: Math.max(8, Math.min(size, width / Math.max(1, textWidth(value))))});
    if (!view?.panels) {
      label('status', text('waiting_platform'), MARGIN, 18, 23);
      return {scene};
    }

    const name = seat => {
      const full = Array.from(state.players[seat]?.name || String(seat + 1));
      return full.length > 16 ? full.slice(0, 15).join('') + '…' : full.join('');
    };
    const turn = state.turn_of_player_indices || [];
    const playing = state.status === 'ongoing' && !view.over;
    const active = playing && !state.replay && turn.includes(view.cur) &&
      state.acting_for_player_index === view.cur;
    const spots = view.panels.find(panel => panel.id === 'spots').items;
    const resources = view.panels.find(panel => panel.id === 'res').items;
    const legal = new Map((active ? view.legal : []).map(entry => [entry.move.spot, entry.move]));
    const spotText = spot => {
      const description = text(spots[spot].k);
      const split = description.search(/[(（]/u);
      return split < 0 ? [description, ''] :
        [description.slice(0, split).trim(), description.slice(split + 1).replace(/[)）]$/u, '')];
    };

    const result = view.winners.length === 1 ? text('over_wins', {name: name(view.winners[0])}) :
      view.winners.length ? text('over_draw', {names: view.winners.map(name).join(', ')}) : text('over_none');
    const status = state.replay ? text('replay', state.replay) :
      view.over || state.status === 'over' ? result :
      active ? text('board_choose') :
      turn.length ? text('waiting_for', {names: turn.map(name).join(', ')}) : text('waiting_platform');
    const statusWords = status.split(' ');
    let line = statusWords.shift();
    const width = WIDTH - 2 * MARGIN;
    while (statusWords.length && textWidth(line + ' ' + statusWords[0]) * 24 <= width) {
      line += ' ' + statusWords.shift();
    }
    label('status', line, MARGIN, 10, 24, '#f7d696');
    if (statusWords.length) label('status_continued', statusWords.join(' '), MARGIN, 37, 22, '#f7d696');
    if (view.status) label('round', text(view.status.k, view.status.p), MARGIN, 63, 21);
    if (view.over) label('scoring', text('board_bonus'), MARGIN, 63, 20);
    if (view.last) {
      const [action] = spotText(view.last.spot);
      label('last', text('board_last', {name: name(view.last.seat), action}), MARGIN, 89, 20);
    } else if (playing) {
      label('scoring', text('board_bonus'), MARGIN, 89, 20);
    }

    spots.forEach((item, spot) => {
      const x = MARGIN + (spot % 2) * 230;
      const y = 117 + Math.floor(spot / 2) * 92;
      const position = {x: x + TILE_WIDTH / 2, y: y + TILE_HEIGHT / 2};
      const available = legal.has(spot);
      const taken = item.c === 6;
      const detail = taken ? text('board_taken') : active && !available ? text('board_need_resources') : '';
      const [title, effect] = spotText(spot);
      const tile = 'spot_' + spot;
      const ink = available ? '#142c25' : '#f5f2e8';
      scene.pieces.push({
        id: tile, type: available ? 'available' : taken || active ? 'blocked' : 'spot',
        board: 'table', position, actions: [],
      });
      label(tile + '_title', title, x + 10, y + 7, 22, ink, TILE_WIDTH - 20);
      label(tile + '_effect', effect, x + 10, y + 34, 18, ink, TILE_WIDTH - 20);
      if (detail) label(tile + '_detail', detail, x + 10, y + 58, 17, '#f7d696', TILE_WIDTH - 20);
      if (available) {
        scene.targets.push({
          id: 'place_' + spot, board: 'table', position, aria_label: text(item.k), color: '#00000000',
          hit_area: {x: -TILE_WIDTH / 2, y: -TILE_HEIGHT / 2, width: TILE_WIDTH, height: TILE_HEIGHT},
        });
      }
    });

    resources.forEach(({p}, seat) => {
      const y = 399 + 52 * seat;
      const player = state.my_player_index === seat ? text('player_you', {name: name(seat)}) : name(seat);
      const key = view.over ? 'board_final' : 'board_earned';
      const score = view.over ? view.scores[seat] : p.vp;
      const accent = SEAT_COLORS[seat];
      scene.paths.push({id: 'row_' + seat, points: [{x: MARGIN, y}, {x: WIDTH - MARGIN, y}], color: '#57746d', width: 1});
      label('score_' + seat, text(key, {name: player, score}), MARGIN, y + 4, 20, accent);
      label('resources_' + seat, text('board_resources', p), MARGIN, y + 27, 18);
    });

    const event = message.event;
    const target = event?.type === 'tap' && /^place_([0-5])$/.exec(event.id);
    const move = target ? legal.get(Number(target[1])) : undefined;
    return {scene, ...(move ? {make_move: move} : {})};
  },
};
