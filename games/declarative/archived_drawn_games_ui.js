const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const view = state.view;
    const paper = BOARD.mode === 'paper';
    const hacking = BOARD.mode === 'hackenbush';
    const brussels = BOARD.mode === 'brussels';
    const seat = paper ? view.active : brussels ? view.seat : view.to_move;
    const over = state.status === 'over' || view.phase === 'over' || view.winners?.length > 0;
    const active = !over && state.status === 'ongoing' && !state.replay && state.acting_for_player_index === seat;
    const key = state.move_count + ':' + seat;
    let from = active && key === previous?.key ? previous.from : null;
    const first = /^start_(\d+)$/.exec(event);
    if (active && first) {
      const cell = Number(first[1]);
      from = from === cell ? null : cell;
    }
    const w = {...WORDS, ...state.strings};
    const t = (key, params = {}) => w[key].replace(/\{(\w+)\}/g, (_, name) => params[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0, 14).join(''));
    const scene = {labels: [], pieces: [], targets: [], paths: [], controls: []};
    const moves = new Map();
    const point = ([x, y]) => ({x, y});
    const ink = '#f3e9d8';
    const muted = '#b3cec1';
    const label = (id, text, x, y, font_size, color = ink) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const line = (id, points, color, width) =>
      scene.paths.push({id, points: points.map(point), color, width});
    const piece = (id, position, type, extra) =>
      scene.pieces.push({id, board: 'main', position: point(position), type, ...extra});
    const target = (id, position, aria_label, move, size = 35) => {
      scene.targets.push({id, board: 'main', position: point(position), aria_label, color: '#ffe49b',
        hit_area: {x: -size / 2, y: -size / 2, width: size, height: size}});
      if (move) moves.set(id, move);
    };
    const control = (id, name, move) => {
      scene.controls.push({id, kind: 'button', label: name});
      moves.set(id, move);
    };
    const winner = brussels ? view.winners[0] : view.winner;
    label('title', t('title'), 25, 15, 30);
    if (paper) {
      const colors = ['#e8be73', '#a1d9f2'];
      const keys = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
      const pos = cell => [91 + (cell % 9) * 59, 123 + Math.floor(cell / 9) * 44];
      const status = over ? t('winner', {name:names[winner]}) :
        view.phase === 'between' ? t('point_winner', {name:names[view.pointWinner]}) :
          view.bounce ? t('bounce_event', {name:names[seat]}) :
            active ? t('your_turn', {name:names[seat]}) : t('waiting', {name:names[seat]});
      label('status', status, 25, 51, 18, muted);
      view.scores.forEach((score, i) => label('score_' + i, t('score', {name:names[i], score, n:score}),
        26 + i * 315, 80, 17, colors[i]));
      const outline = [[0,0],[3,0],[3,-1],[5,-1],[5,0],[8,0],[8,10],[5,10],
        [5,11],[3,11],[3,10],[0,10],[0,0]];
      line('rim', outline.map(([x,y]) => pos((y + 1) * 9 + x)), '#aabfaf', 3);
      line('center', [pos(54), pos(62)], '#65887b', 2);
      for (let r = 0; r <= 10; r++) for (let c = 0; c < 9; c++) piece('dot_' + r + '_' + c, pos((r+1)*9+c), 'dot');
      for (const [i, value] of Array.from(view.lines).entries()) {
        if (value === '.') continue;
        const [a, b] = BOARD.edges[i].map(pos);
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const length = dx && dy ? 'diagonal' : dx ? 'horizontal' : 'vertical';
        piece('trail_' + i, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], length + '_' + value,
          {rotation: Math.atan2(dy, dx) * 180 / Math.PI});
      }
      piece('ball', pos(view.ball), 'ball', {text:'⚽', z:5});
      if (active && view.phase === 'between') control('next_pitch', t('next'), {type:'next'});
      if (active && view.phase === 'play') for (const direction of view.legal) {
        target('kick_' + direction, pos(view.destinations[direction]), t(keys[direction]), {type:'kick',direction}, 39);
      }
    } else if (hacking) {
      const status = over ? (winner == null ? t('draw') : t('wins', {name:names[winner]})) :
        active ? t('your_turn') : t('turn_of', {name:names[seat]});
      label('status', status, 25, 53, 18, muted);
      label('cut_hint', t('cut_hint'), 25, 79, 16, muted);
      label('branches', t('branches_left', {count:view.edges.filter(Boolean).length}), 25, 499, 17, muted);
      line('ground', [[16,462],[630,462]], '#c39467', 7);
      BOARD.points.forEach((position, i) => {
        if (position[1] === 462) piece('root_' + i, position, 'root');
      });
      for (const [i, alive] of view.edges.entries()) {
        if (!alive) continue;
        const [a, b] = BOARD.edges[i].map(node => BOARD.points[node]);
        line('branch_' + i, [a, b], '#8bd39e', 6);
        if (!active) continue;
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const trim = .33;
        const id = 'cut_' + i;
        scene.targets.push({id, board:'main', position:point([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]),
          aria_label:t('cut_branch', {branch:i+1}), color:'#d1ffbf58',
          hit_shape:{kind:'line',from:point([-dx*trim,-dy*trim]),to:point([dx*trim,dy*trim]),width:18}});
        moves.set(id,{edge:i});
      }
    } else {
      const options = active ? (brussels ? view.choices : view.options) : [];
      const status = over ? (winner == null ? t('board_draw') : t(brussels ? 'winners' : 'wins',
        {names:names[winner],name:names[winner]})) :
        brussels ? t('turn', {name:names[seat]}) :
          active ? t('your_move',{name:names[seat]}) : t('waiting_for',{names:names[seat]});
      const origins = new Set(options.flatMap(move => [move.a, move.b]));
      const viable = origins.has(from) ? from : null;
      const other = new Map(options.filter(move => move.a === viable || move.b === viable)
        .map(move => [move.a === viable ? move.b : move.a,move]));
      label('status', status, 25, 55, 18, muted);
      if (!brussels) {
        if (active) label('hint', t(viable === null ? 'select_first' : 'select_second'), 25, 84, 16, muted);
        const links = new Map();
        for (const [a,b] of view.halves) {
          const id = Math.min(a,b) + '_' + Math.max(a,b);
          const seen = links.get(id);
          links.set(id,{a,b,loop:!!seen});
        }
        for (const [id, edge] of links) {
          const a = BOARD.points[view.spots[edge.a]], b = BOARD.points[view.spots[edge.b]];
          if (!edge.loop) line('curve_' + id, [a,b], '#bbdec2', 3);
          else {
            const dx = b[0]-a[0], dy = b[1]-a[1], x = (a[0]+b[0])/2, y = (a[1]+b[1])/2;
            line('loop_' + id, [a,[x-dy*.26,y+dx*.26],b,[x+dy*.26,y-dx*.26],a], '#bbdec2', 3);
          }
        }
        for (const [i, cell] of view.spots.entries()) {
          const position = BOARD.points[cell];
          const lives = 3 - view.deg[i];
          const name = t(lives ? 'spot_aria' : 'spot_dead', {point:i+1,count:lives});
          piece('spot_' + cell, position, lives ? 'sprout' : 'dead', {text:String(lives),selected:viable===cell,aria_label:name});
          if (other.has(cell) && viable !== cell) target('join_' + cell, position, name, other.get(cell));
          else if (origins.has(cell)) target('start_' + cell, position, name, null);
        }
        if (other.has(viable)) control('loop', t('loop_button'), other.get(viable));
      } else {
        const heights = [];
        view.regions.forEach((region, r) => {
          const row = Math.floor(r/2);
          heights[row] = Math.max(heights[row] ?? 0, 55 + region.length * 38);
        });
        for (const [r, region] of view.regions.entries()) {
          const y = 116 + heights.slice(0,Math.floor(r/2)).reduce((a,b) => a+b,0);
          const left = 26 + (r % 2) * 315;
          label('region_' + r, t('region', {n:r+1}), left, y, 17, muted);
          for (const [row, cycle] of region.entries()) {
            const space = Math.min(35, 260 / Math.max(1, cycle.length - 1));
            for (const [i, arm] of cycle.entries()) {
              const position = [left + 13 + space*i, y+47+row*38];
              piece('arm_' + arm, position, 'arm', {text:String(arm+1),selected:viable===arm});
              const name = t('arm', {n:arm+1});
              if (other.has(arm)) target('join_' + arm, position, name, other.get(arm), 32);
              else if (origins.has(arm)) target('start_' + arm, position, name, null, 32);
            }
          }
        }
      }
    }
    const move = active ? moves.get(event) : null;
    return {scene, local_state:{key,from}, ...(move ? {make_move:move} : {})};
  },
};
