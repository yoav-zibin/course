const EC_CELL = 80;
const EC_COLORS = ['#76ead6', '#e9a7ff'];
const EC_DIRECTION_ASSETS = {'-4': 'up', '4': 'down', '-1': 'left', '1': 'right'};

function ecFill(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));
}

function ecPosition(tile, at) {
  const [width, height] = EC_SHAPES[tile];
  return {x: (at % 4 + width / 2) * EC_CELL, y: (Math.floor(at / 4) + height / 2) * EC_CELL};
}

function ecSquare(at) {
  return 'ABCD'[at % 4] + (Math.floor(at / 4) + 1);
}

const gameUI = {
  reduce(message) {
    const m = message.type === 'ui_event' ? message.state_changed : message;
    const event = message.type === 'ui_event' ? message.event : null;
    const view = m.view;
    const strings = {...SOURCE_STRINGS, ...m.strings};
    const {turn, winner, boards, last, round} = view;
    const ongoing = m.status === 'ongoing' && !m.replay && winner === null;
    const acting = ongoing && m.acting_for_player_index === turn;
    const legal = acting ? ecSlides(boards[turn]) : [];
    const tileId = (seat, tile) => `block-${seat}-${tile}`;
    const targetId = ({tile, to}) => `slide-${tile}-to-${to}`;
    const tileName = tile => strings[tile === 0 ? 'core' : tile < 6 ? 'bar' : 'chip'];
    const player = seat => {
      const fallback = ecFill(strings.runner, {number: seat + 1});
      const name = Array.from(m.players?.[seat]?.name || fallback);
      return name.length > 14 ? name.slice(0, 13).join('') + '…' : name.join('');
    };
    const make_move = event?.type === 'drop'
      ? legal.find(move => tileId(turn, move.tile) === event.piece_id && targetId(move) === event.target_id)
      : undefined;

    const pieces = [];
    const targets = [];
    const labels = [];
    const bothEscaped = boards.every(board => board[0] === EC_EXIT);
    let status = strings.waiting;
    let instruction = strings.goal;
    if (winner === -1) {
      status = strings.draw;
      instruction = bothEscaped ? strings.both_escaped : ecFill(strings.round_limit, {total: EC_LIMIT});
    } else if (winner !== null) {
      status = ecFill(strings.wins, {player: player(winner)});
      instruction = strings.core_escaped;
    } else if (m.replay) {
      status = strings.replay;
      instruction = null;
    } else if (ongoing) {
      status = ecFill(strings.turn, {player: player(turn)});
      if (boards[0][0] === EC_EXIT) instruction = strings.final_slide;
      else if (acting) instruction = strings.choose;
    } else if (m.status === 'over') {
      status = strings.ended;
      instruction = null;
    }
    labels.push({id: 'status', text: status, x: 18, y: 15,
      color: ongoing ? EC_COLORS[turn] : '#ffeacd',
      font_size: Math.min(29, Math.floor(540 / Array.from(status).length))});
    labels.push({id: 'round', text: ecFill(strings.round, {round, total: EC_LIMIT}),
      x: 506, y: 20, color: '#e6d9eb', font_size: 23});
    if (instruction) labels.push({id: 'instruction', text: instruction,
      x: 18, y: 49, color: '#eee1ef', font_size: 24});

    for (let seat = 0; seat < boards.length; seat++) {
      const board = `tray-${seat}`;
      const x = seat * 344 + 18;
      const color = EC_COLORS[seat];
      const escaped = boards[seat][0] === EC_EXIT;
      const name = m.my_player_index === seat ? ecFill(strings.you, {player: player(seat)}) : player(seat);
      if (ongoing && seat === turn) labels.push({id: 'active-tray', text: '▶', x, y: 82, color, font_size: 24});
      labels.push({id: `runner-${seat}`, text: name, x: x + 28, y: 82, color, font_size: 26});
      labels.push({id: `exit-${seat}`, text: escaped ? strings.escaped : strings.exit,
        x: x + 89, y: 534, color: escaped ? '#ffca82' : color, font_size: 25});
      pieces.push({id: `gate-${seat}`, board, type: 'gate', position: {x: 160, y: 406},
        asset: escaped ? 'gate_open' : 'gate', z: 0, actions: []});

      boards[seat].forEach((at, tile) => {
        const moves = seat === turn ? legal.filter(move => move.tile === tile) : [];
        const position = ecPosition(tile, at);
        const id = tileId(seat, tile);
        const type = tile === 0 ? 'core' : tile < 3 ? 'wide' : tile < 6 ? 'tall' : 'chip';
        const piece = {id, board, position, type,
          aria_label: ecFill(strings.tile_at, {tile: tileName(tile), square: ecSquare(at)}),
          z: 1, actions: moves.length ? ['move'] : [],
        };
        if (moves.length) {
          piece.move_targets = moves.map(targetId);
          for (const move of moves) {
            const area = {x: -34, y: -34, width: 68, height: 68};
            targets.push({id: targetId(move), board, position: ecPosition(tile, move.to), hit_area: area,
              asset: EC_DIRECTION_ASSETS[move.to - at],
              aria_label: ecFill(strings.slide_to, {tile: tileName(tile), square: ecSquare(move.to)})});
          }
        }
        if (last?.seat === seat && last.tile === tile) piece.asset = `${type}_last`;
        pieces.push(piece);
      });
    }
    return {scene: {pieces, targets, labels}, ...(make_move && {make_move})};
  },

  getLastMoveAnimations(view) {
    const last = view.last;
    if (!last) return [];
    return [{piece_id: `block-${last.seat}-${last.tile}`, duration_ms: 480,
      path: [last.from, last.to].map(at => ({board: `tray-${last.seat}`, position: ecPosition(last.tile, at)}))}];
  },
};
