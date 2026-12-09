const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const {kind, height} = BOARD;
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay &&
      state.turn_of_player_indices?.includes(seat);
    const options = active ? view.actions || [] : [];
    const data = view.data || {};
    const roll = view.roll || [];
    const strings = {...WORDS, ...state.strings};
    const text = (key, parts = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => parts[name] ?? token);
    const prior = previous?.turn === state.move_count && previous?.seat === seat ? previous : null;
    const stakes = [...new Set(options.map(a => a.w).filter(Number.isInteger))].sort((a, b) => a - b);
    const local = {turn: state.move_count, seat, mask: prior?.mask ?? 31,
      stake: stakes.includes(prior?.stake) ? prior.stake : stakes[0] ?? 1,
      ticket: Array.isArray(prior?.ticket) ? prior.ticket.slice() : [],
      bet: Array.isArray(prior?.bet) ? prior.bet.slice() : [0, 0, 0, 0, 0, 0]};
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const pick = /^(stake|die|ticket)_(\d+)$/.exec(event);
    const isReroll = kind === 'poker_dice' && data.rolls > 0 && options.some(a => a.a === 'roll');
    if (pick) {
      const number = Number(pick[2]);
      if (pick[1] === 'stake' && stakes.includes(number)) local.stake = number;
      if (pick[1] === 'die' && isReroll && number < roll.length) local.mask ^= 1 << number;
      if (pick[1] === 'ticket' && kind === 'keno' && number > 0 && number <= 80) {
        if (local.ticket.includes(number)) local.ticket = local.ticket.filter(item => item !== number);
        else if (local.ticket.length < 3) local.ticket.push(number);
      }
    }

    const wager = /^wager_(add|remove)_(\d+)$/.exec(event);
    if (kind === 'bau_cua' && wager) {
      const face = Number(wager[2]);
      if (face < 6 && wager[1] === 'add' && local.bet[face] < 3 &&
          local.bet.reduce((sum, count) => sum + count, 0) < 6) local.bet[face]++;
      if (face < 6 && wager[1] === 'remove' && local.bet[face] > 0) local.bet[face]--;
    }

    const scene = {pieces: [], targets: [], paths: [], labels: [], controls: []};
    const label = (id, content, x, y, font_size = 19, color = '#f2ebdc') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const tile = (id, type, x, y, value, extra = {}) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, ...(value === undefined ? {} : {text: String(value)}), ...extra});
    const button = (id, label) => scene.controls.push({id, kind: 'button', label});
    const target = (id, x, y, width, label) =>
      scene.targets.push({id, board: 'table', position: {x, y}, hit_area: {x: 0, y: 0, width, height: width},
        color: '#00000000', aria_label: label});
    const symbol = n => kind === 'cosmic_wimpout' && n === 0 ? '☀' : (BOARD.faces || ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'])[n - 1] ?? String(n);
    label('title', text('title'), 22, 16, 32);
    const player = i => (state.players?.[i]?.name || '').slice(0, 20);
    const turnName = player(state.turn_of_player_indices?.[0]);
    if (state.status === 'over') {
      const winner = player(view.winner);
      label('status', winner ? text('winner', {name: winner}) : text('draw'), 22, 58, 22);
    } else if (active || turnName) {
      label('status', active ? text('your_turn') : text('waiting_turn', {name: turnName}), 22, 58, 22);
    }
    if (Number.isInteger(view.round)) label('round', text('round', {n: view.round}), 452, 60, 19, '#eed194');
    (view.scores || []).forEach((score, i) =>
      label(`score_${i}`, text('score', {name: player(i), n: score}), 22 + i * 296, 107, 20, '#cce1d0'));

    if (kind === 'keno') {
      const drawn = new Set(roll);
      const choice = new Set(view.choice || []);
      const selected = new Set(local.ticket);
      label('selection', text('custom_ticket'), 23, 153, 19, '#f2d695');
      for (let value = 1; value <= 80; value++) {
        const x = 50 + ((value - 1) % 10) * 57;
        const y = 215 + Math.floor((value - 1) / 10) * 46;
        const type = selected.has(value) ? 'selected_number' : drawn.has(value) ?
          (choice.has(value) ? 'selected_number' : 'drawn_number') : 'number';
        tile(`number_${value}`, type, x, y, value);
        if (active && (selected.size < 3 || selected.has(value))) {
          target(`ticket_${value}`, x, y, 44, text('number', {n: value}));
        }
      }
      if (active && selected.size === 3) button('submit_ticket', text('submit_ticket'));
    } else {
      if (roll.length && strings.roll_heading) label('roll_heading', text('roll_heading'), 23, 152, 18, '#f2d695');
      roll.forEach((value, i) => {
        const x = 310 + (i - (roll.length - 1) / 2) * 90, y = 230;
        const face = kind === 'pass_the_pigs' ? '🐖' : symbol(value);
        const marked = isReroll && Boolean(local.mask & (1 << i));
        tile(`roll_${i}`, marked ? 'picked' : 'die', x, y, face,
          kind === 'pass_the_pigs' ? {rotation: [0, 180, 180, 0, 45, 65][value]} : {});
        if (isReroll) target(`die_${i}`, x, y, 77, text('dice_value', {n: i + 1, value: face}));
        if (kind === 'pass_the_pigs') {
          const poses = ['pig_sides', 'pig_sides', 'pig_back', 'pig_stand', 'pig_snout', 'pig_lean'];
          if (poses[value]) label(`pose_${i}`, text(poses[value]), x - 32, 280, 16);
        }
      });
    }

    const detail = kind === 'hazard' ? ['hazard_target', {main: data.main, chance: data.chance}]
      : kind === 'dreidel' ? ['pool', {n: data.pool}]
      : kind === 'poker_dice' || kind === 'mexico' ? ['roll_count', {n: data.rolls, limit: data.limit}]
      : kind === 'cosmic_wimpout' ? ['cosmic_info', {n: data.remaining?.length, face: data.flash}]
      : kind === 'pass_the_pigs' ? ['contact', {n: data.contact}] : null;
    if (detail && Object.values(detail[1]).every(value => value !== undefined)) label('detail', text(...detail), 22, 306, 18, '#d3e7d6');
    if (isReroll) label('reroll_info', text('select_dice'), 22, 341, 18, '#ead095');
    if (Number.isInteger(view.bank) && view.bank > 0) label('bank', text('bank_value', {n: view.bank}), 22, 370);
    if (Number.isInteger(view.net) && roll.length) label('net', text('net', {n: view.net}), 22, height - 34);
    if (stakes.length > 1) for (const stake of stakes) {
      button(`stake_${stake}`, `${text('stake_filter')} ${stake === local.stake ? '🎯 ' : ''}${stake}`);
    }

    function insect(parts, seat) {
      const x = 160 + seat * 300;
      const limb = (id, from, to, color) =>
        scene.paths.push({id: `bug_${seat}_${id}`, points: [from, to], color, width: 5});
      for (let i = 0; i < parts[2]; i++) {
        const sign = i % 2 ? 1 : -1, y = 410 + Math.floor(i / 2) * 20;
        limb('leg_' + i, {x: x + sign * 29, y}, {x: x + sign * 75, y: y + 14}, '#e1ad6c');
      }
      for (let i = 0; i < parts[1]; i++) {
        const sign = i ? 1 : -1;
        limb('antenna_' + i, {x: x + sign * 11, y: 376}, {x: x + sign * 27, y: 350}, '#c6b8e8');
      }
      if (parts[5]) tile(`body_${seat}`, 'body', x, 438);
      if (parts[4]) tile(`head_${seat}`, 'head', x, 382);
      for (let i = 0; i < parts[3]; i++) tile(`wing_${seat}_${i}`, 'wing', x + (i ? 16 : -16), 440);
      for (let i = 0; i < parts[0]; i++) tile(`eye_${seat}_${i}`, 'eye', x + (i ? 8 : -8), 376);
    }
    if (kind === 'beetle') (data.parts || []).forEach(insect);
    if (kind === 'bau_cua' && active) {
      const total = local.bet.reduce((sum, count) => sum + count, 0);
      for (const [face, count] of local.bet.entries()) {
        const x = 70 + face * 96;
        tile('animal_' + face, 'die', x, 360, symbol(face + 1));
        tile('down_' + face, 'number', x - 25, 422, '−');
        tile('up_' + face, 'number', x + 25, 422, '+');
        label('stake_value_' + face, String(count), x - 5, 412, 16);
        if (count > 0) target('wager_remove_' + face, x - 25, 422, 41,
          text('dice_remove', {face: symbol(face + 1)}));
        if (count < 3 && total < 6) target('wager_add_' + face, x + 25, 422, 41,
          text('dice_add', {face: symbol(face + 1)}));
      }
      if (total) button('submit_wager', text('dice_confirm'));
    }

    function wagerLabel(move) {
      if (move.list) {
        return kind === 'keno' ? text('ticket', {numbers: move.list.join(', ')}) :
          text('spread', {numbers: move.list.map((n, i) => n ? `${symbol(i + 1)} × ${n}` : '').filter(Boolean).join(' · ')});
      }
      const n = move.n;
      if (kind === 'cho_han') return text(n ? 'odd' : 'even');
      if (kind === 'crown_and_anchor') return symbol(n + 1);
      if (kind === 'kitsune_bakuchi') return text('triple');
      if (kind === 'sic_bo') {
        return n < 5 ? text(['small', 'big', 'odd', 'even', 'triple'][n]) :
          n <= 10 ? text('number', {n: n - 4}) : n <= 16 ? text('double', {n: n - 10}) : text('total', {n: n - 14});
      }
      return text('number', {n: n + 1});
    }
    let makeMove;
    if (event === 'submit_ticket' && kind === 'keno' && local.ticket.length === 3) {
      makeMove = {a: 'bet', list: local.ticket.slice().sort((a, b) => a - b)};
    }
    if (event === 'submit_wager' && kind === 'bau_cua' && local.bet.some(Boolean)) {
      makeMove = {a: 'bet', list: local.bet.slice()};
    }
    for (const [i, move] of options.entries()) {
      if (move.w !== undefined && move.w !== local.stake) continue;
      if (kind === 'poker_dice' && move.a === 'roll' && move.n !== (data.rolls ? local.mask : 31)) continue;
      const id = 'option_' + i;
      const content = move.a === 'bet' ? wagerLabel(move) :
        move.a === 'bank' ? text('bank') : move.a === 'main' ? text('main', {n: move.n}) :
        kind === 'barbut' && move.n ? text('vari') : isReroll ? text('reroll') :
        kind === 'dreidel' ? text('dice_spin') : text('roll');
      button(id, content);
      if (event === id) makeMove = move;
    }
    return {scene, local_state: local, ...(makeMove ? {make_move: makeMove} : {})};
  }
};
