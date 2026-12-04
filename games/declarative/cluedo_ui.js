const ROOMS = [
  [94, 161], [270, 161], [446, 161], [446, 234], [446, 307],
  [270, 307], [94, 307], [94, 234], [270, 234],
];

const COLUMNS = [14, 190, 366];
const SEAT_COLORS = ['#eda8ab', '#b5c9f0', '#f6d68c', '#add6be'];

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const turn = state.turn_of_player_indices?.[0];
    const actor = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const over = state.status === 'over' || v.over;
    const tap = event?.type === 'tap' ? event.id : '';
    const names = state.players.map(p => Array.from(p.name).slice(0, 18).join(''));
    const cards = v.card_names;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => args[arg] ?? '');
    const scene = {pieces: [], targets: [], controls: [], labels: [], paths: []};
    const actions = new Map();
    const label = (id, value, x, y, size = 20, color = '#f7eddd', width = 510) => {
      const length = Array.from(value).length || 1;
      const font_size = Math.max(11, Math.min(size, Math.floor(width / (length * 0.64))));
      scene.labels.push({id, text: value, x, y, font_size, color});
    };
    const piece = (id, type, x, y, text) => scene.pieces.push({
      id, type, position: {x, y}, board: 'main', text, actions: [],
    });
    const target = (id, aria_label, x, y, move) => {
      scene.targets.push({
        id, board: 'main', position: {x, y}, aria_label, color: '#00000000',
        hit_area: {x: -78, y: -32, width: 156, height: 64},
      });
      if (move) actions.set(id, move);
    };
    const button = (id, text, move) => {
      scene.controls.push({id, kind: 'button', label: text});
      if (move) actions.set(id, move);
    };
    const actorKey = v.your_seat;
    const evidence = [...new Set(v.shown_to_you.map(record => record.card))];
    const lastShown = v.shown_to_you[v.shown_to_you.length - 1];
    const pages = Math.ceil(evidence.length / 9) + 1;
    let page = previous?.actorKey === actorKey ? previous.page : 0;
    if (tap === 'notebook_page' && pages > 1) page = (page + 1) % pages;
    if (page >= pages) page = 0;
    const key = state.move_count + ':' + actor;
    let roomPick = previous?.key === key ? previous.roomPick : null;

    const status = over ? v.winner != null ? t('wins', {name: names[v.winner]}) :
      t(v.draw ? 'cold_case' : 'case_closed') : active ?
      t('your_turn', {name: names[turn]}) : t('waiting', {name: names[turn]});
    label('status', status, 14, 12, 29, '#ffe2a4');
    names.forEach((name, i) => {
      const marker = over ? i === v.winner : i === turn;
      const text = (marker ? '▸ ' : '') + (i + 1) + ' · ' + name + (v.eliminated[i] ? ' ×' : '');
      label('seat_name_' + i, text, 14 + (i % 2) * 264, 49 + Math.floor(i / 2) * 24,
        marker ? 21 : 18, v.eliminated[i] ? '#c9bfc5' : SEAT_COLORS[i], 244);
    });

    const selecting = active && v.phase !== 'move';
    if (selecting) {
      const base = v.acc.suspect == null ? 0 : v.acc.weapon == null ? 6 : 12;
      const roomStage = base === 12;
      const accusation = v.phase === 'accuse';
      const heading = roomStage ? 'pick_accuse_room' : base === 0 ?
        (accusation ? 'pick_accuse_suspect' : 'pick_suggest_suspect') :
        (accusation ? 'pick_accuse_weapon' : 'pick_suggest_weapon');
      label('action', t(heading), 14, 101, 24);
      const picked = [
        v.acc.suspect,
        v.acc.weapon,
        accusation ? roomPick == null ? null : 12 + roomPick : v.positions[actor] + 12,
      ];
      if (roomStage && /^pick_[0-8]$/.test(tap)) {
        roomPick = Number(tap.slice(5));
        picked[2] = 12 + roomPick;
      }
      if (picked.some(card => card != null)) {
        picked.forEach((card, i) => {
          if (card != null) label('draft_' + i, cards[card], COLUMNS[i], 346, 21, '#ffe2a4', 160);
        });
      }
      for (let i = 0; i < (roomStage ? 9 : 6); i++) {
        const x = 94 + (i % 3) * 176;
        const y = 161 + Math.floor(i / 3) * 73;
        const name = cards[base + i];
        piece('choice_' + i, roomStage && roomPick === i ? 'selected' : 'legal', x, y);
        label('choice_name_' + i, name, x - 69, y - 11, 21, '#182923', 138);
        target('pick_' + i, name, x, y, roomStage ? null : {pick: i});
      }
      if (accusation) label('accusation_warning', t('accuse_warning'), 14, 372, 19, '#ffc1ae');
      if (roomStage && roomPick != null) button('confirm_accuse', t('confirm_accuse'), {pick: roomPick});
      if (!accusation && base === 0) button('skip', t('end_turn'), {skip: true});
    } else {
      if (active) {
        label('action', t('move_prompt', {roll: v.roll}), 14, 101, 24);
        button('accuse_start', t('accuse_button'), {accuse_start: true});
      } else if (!over && v.eliminated[v.your_seat]) {
        label('action', t('still_refutes'), 14, 101, 22);
      }
      const reachable = active ? v.reachable : [];
      for (const [i, [x, y]] of ROOMS.entries()) {
        const next = ROOMS[(i + 1) % ROOMS.length];
        scene.paths.push({id: 'link_' + i, points: [{x, y}, {x: next[0], y: next[1]}],
          color: '#ac9985', width: 4});
        const name = cards[i + 12];
        const legal = reachable.includes(i);
        const current = !over && i === v.positions[v.your_seat];
        piece('room_' + i, legal ? 'legal' : current ? 'selected' : 'room', x, y);
        label('room_name_' + i, name, x - 69, y - 24, 21, legal || current ? '#182923' : '#f7eddd', 138);
        const occupants = v.positions.map((position, j) => position === i && !v.eliminated[j] ? j : -1)
          .filter(j => j >= 0);
        occupants.forEach((j, k) => {
          piece('pawn_' + j, 'seat_' + j, x + (k - (occupants.length - 1) / 2) * 30, y + 13, String(j + 1));
        });
        if (legal) target('route_' + i, current ? t('stay_in', {room: name}) : name, x, y, {move_to: i});
      }
    }

    const suggestion = v.suggestions[v.suggestions.length - 1];
    if (over && v.solution) {
      label('feedback', t('solution'), 14, 397, 22, '#ffe2a4');
      v.solution.forEach((card, i) => label('fact_' + i, cards[card], COLUMNS[i], 424, 20, '#f7eddd', 160));
    } else if (suggestion) {
      const {seat, suspect, weapon, room, shown_by: refuter} = suggestion;
      label('feedback', t('latest_suggestion', {name: names[seat]}), 14, 397, 21, '#ffe2a4');
      [suspect, weapon, room].forEach((card, i) =>
        label('fact_' + i, cards[card], COLUMNS[i], 424, 20, '#f7eddd', 160));
      label('refutation', refuter == null ? t('shown_none') : t('shown_by', {by: names[refuter]}), 14, 449);
    }
    const accusation = v.last_accusation;
    if (accusation && !accusation.right) {
      label('wrong', t('eliminated_line', {name: names[accusation.seat]}), 14, 474, 20, '#ffc1ae');
    }
    if (v.your_seat >= 0) {
      if (lastShown) label('private_feedback', t('shown_line', {
        by: names[lastShown.by], card: cards[lastShown.card],
      }), 14, 502, 21, '#b7eed4');
      const list = page === 0 ? v.your_hand : evidence.slice((page - 1) * 9, page * 9);
      label('notebook', t(page === 0 ? 'your_hand' : 'shown_cards'), 14, 529, 23, '#ffe2a4');
      list.forEach((card, i) => label('known_' + card, cards[card], COLUMNS[i % 3],
        558 + Math.floor(i / 3) * 25, 21, '#f7eddd', 160));
      if (pages > 1) button('notebook_page', t(page === 0 ? 'shown_cards' :
        page + 1 === pages ? 'your_hand' : 'more_cards'));
    }
    const move = active ? actions.get(tap) : null;
    return {scene, local_state: {key, actorKey, roomPick, page}, ...(move ? {make_move: move} : {})};
  },
};
