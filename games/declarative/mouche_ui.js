const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state;
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    if (!view || !state.players?.length) return {scene};

    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, field) => args[field] ?? token);
    const player = i => state.players[i]?.name || t('table_player', {n: i + 1});
    const name = i => {
      const letters = Array.from(player(i));
      return letters.length > 12 ? letters.slice(0, 11).join('') + '…' : letters.join('');
    };
    const face = code => code.slice(0, -1) + SUITS[code.slice(-1)];
    const over = state.status === 'over';
    const acting = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === acting;
    const exchanging = view.phase === 'exchange';
    const selection = active && exchanging ? view.selection : null;
    const legal = new Map((active ? view.choices : []).map(move => [move.card, move]));
    const moves = new Map();
    const hand = view.hand || [];
    const key = [state.move_count, seat, view.deal_number, view.phase].join(':');
    let picked = selection && previous?.key === key ? previous.picked : [];
    const tap = message.event?.type === 'tap' ? message.event.id : null;

    const label = (id, text, x, y, font_size = 20, color = '#fff5df') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const gold = '#f4d28c';
    const mint = '#cfecdc';
    const card = (zone, code, x, y, mark, actionId, aria) => {
      const id = zone + '_' + code;
      const position = {x, y};
      if (mark) scene.pieces.push({id: 'mark_' + id, board: 'table', type: mark, actions: [], position});
      scene.pieces.push({id, board: 'table', type: /[HD]$/.test(code) ? 'red_card' : 'black_card',
        position, actions: [], text: face(code)});
      if (actionId) scene.targets.push({id: actionId, board: 'table', position,
        hit_area: {x: -38, y: -46, width: 76, height: 92}, color: '#00000000', aria_label: aria});
    };
    const control = (id, key, move, args) => {
      scene.controls.push({id, kind: 'button', label: t(key, args)});
      moves.set(id, move);
    };

    if (over) {
      label('status', view.winner === -1 ? t('match_draw') : t('board_wins', {name: name(view.winner)}), 18, 12, 29, gold);
    } else if (state.replay) {
      label('status', t('replay_short', {index: state.replay.index, total: state.replay.total}), 18, 12, 25);
    } else if (Number.isInteger(acting)) {
      label('status', active ? t('board_turn') : t('board_wait', {name: name(acting)}), 18, 12, 26);
    }
    label('deal', t('deal_info', {number: view.deal_number, dealer: name(view.dealer)}), 18, 48, 20, mint);

    if (over) {
      label('prompt', t('final_score'), 18, 75, 20);
    } else if (exchanging) {
      label('prompt', t(active ? view.mouche ? 'keep_mouche' : 'choose_exchange' : 'exchange_phase'), 18, 75, 20, gold);
    } else if (active) {
      const led = view.trick.cards[0]?.card.slice(-1);
      const mustFollow = led && hand.some(code => code.endsWith(led));
      const mustTrump = led && !mustFollow && hand.some(code => code.endsWith(view.trump));
      const hint = !led ? 'lead_card' : mustFollow ? 'follow_suit' : mustTrump ? 'play_trump' : 'any_card';
      label('prompt', t(hint, {suit: SUITS[mustFollow ? led : view.trump]}), 18, 75, 20, gold);
    } else {
      label('prompt', t('table_trick', {n: view.trick_number + 1}), 18, 75, 20, gold);
    }

    for (const i of [0, 1]) {
      const x = 18 + i * 248;
      label('score_' + i, t('named_points', {name: name(i), points: view.scores[i]}), x, 107, 19);
      if (view.exchanged[i] !== null && (exchanging || view.phase === 'over' && view.trick_number === 0)) {
        const action = !view.active[i] ? 'passed_line' : view.exchanged[i] === 0 ? 'kept_hand' : 'exchanged_line';
        label('exchange_' + i, t(action, {name: name(i), count: view.exchanged[i]}), x, 134, 16, mint);
      } else if (!exchanging && view.trick_number > 0) {
        label('tricks_' + i, t('trick_count', {count: view.tricks[i]}), x, 134, 16, mint);
      }
    }
    const lastDeal = view.last_deal;
    if (lastDeal) {
      const [a, b] = lastDeal.points.map(points => points > 0 ? '+' + points : String(points));
      label('deal_points', t('last_deal_points', {a, b}), 18, 158, 16, mint);
      const winner = lastDeal.reason === 'alone' ? (lastDeal.points[1] > 0 ? 1 : 0) : lastDeal.mouche_winner;
      label('deal_result', t('deal_result_' + lastDeal.reason, {name: name(winner)}), 18, 180, 17, gold);
    }

    label('trump', t('table_trump', {suit: SUITS[view.trump]}), 25, 209, 17, gold);
    card('upcard', view.trump_card, 68, 278);
    if (exchanging) label('talon', t('talon_count', {count: view.talon_count}), 25, 325, 16, mint);
    const lastTrick = view.last_trick;
    const current = !over && view.trick.cards.length > 0;
    const cards = current ? view.trick.cards : lastTrick?.cards || [];
    if (current || lastTrick) {
      label('table_caption', current ? t('table_trick', {n: view.trick_number + 1}) :
        t('last_trick_winner', {name: name(lastTrick.winner)}), 185, 209, 17, gold);
      if (current && lastTrick) {
        label('previous_trick', t('previous_winner', {name: name(lastTrick.winner)}), 312, 210, 15, mint);
      }
      cards.forEach(({card: code, player: i}) => {
        const x = 234 + i * 140;
        card('trick', code, x, 278, !current && lastTrick.winner === i ? 'halo' : null);
        label('played_by_' + i, name(i), x - 33, 325, 15, mint);
      });
    }

    if (!over && hand.length) {
      label('hand', t('hand_label'), 18, 354, 19, mint);
      hand.forEach((code, i) => {
        const target = 'play_hand_' + i;
        if (selection && tap === target) {
          picked = picked.includes(code) ? picked.filter(value => value !== code) : [...picked, code];
        }
        const selected = picked.includes(code);
        const playable = legal.has(code);
        const canTap = selection || playable;
        const mark = selected || playable ? 'halo' : selection ? 'exchange_halo' : null;
        card('hand', code, 250 + (i - (hand.length - 1) / 2) * 89, selected ? 412 : 423,
          mark, canTap ? target : null,
          canTap ? t(selection ? selected ? 'unselect_card' : 'table_select_card' : 'table_play', {card: face(code)}) : null);
        if (playable) moves.set(target, legal.get(code));
      });
    }
    if (selection) {
      if (picked.length) {
        control('stage_submit', 'exchange_button', {discards: hand.filter(code => picked.includes(code))}, {count: picked.length});
        control('stick', 'keep_cards', {discards: []});
      } else {
        control('stage_submit', 'keep_cards', {discards: []});
      }
      const pass = view.choices.find(move => move.action === 'pass');
      if (pass) control('pass', 'leave_deal', pass);
    }

    const move = moves.get(tap);
    return {scene, local_state: {key, picked, page: 0}, ...(move ? {make_move: move} : {})};
  }
};
