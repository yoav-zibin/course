const RANKS = 'A23456789'.split('').concat(['10', 'J', 'Q', 'K']);
const SUITS = '♣♦♥♠';
const PRIZES = [[21, 1], [9, 2], [49, 3], [37, 4], [18, 5]];
const rank = card => (card % 13 + 1) % 13;
const face = card => RANKS[rank(card)] + SUITS[Math.floor(card / 13)];

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => {
      const characters = Array.from(player.name);
      return characters.length > 13 ? characters.slice(0, 12).join('') + '…' : player.name;
    });
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && seat != null && turn === seat;
    const choices = active ? view.choices : [];
    const playable = new Map(choices.filter(move => move.card != null).map(move => [move.card, move]));
    const pass = choices.find(move => move.pass);
    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const moves = new Map();

    function label(id, text, x, y, font_size, color = '#f7e8d9') {
      scene.labels.push({id, text, x, y, font_size, color});
    }
    function piece(id, type, text, x, y) {
      scene.pieces.push({id, type, text, board: 'main', position: {x, y}, actions: []});
    }
    function cardPiece(card, x, y, playable) {
      const red = /[♦♥]$/.test(face(card));
      const type = playable ? (red ? 'playable_red' : 'playable_black') : (red ? 'red' : 'cool');
      piece('card_' + card, type, face(card), x, y);
    }
    function action(id, aria_label, x, y, width, height, move) {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
      moves.set(id, move);
    }

    const winner = view.winners[0];
    let status = turn == null ? t('table_waiting') : t('table_wait', {name: names[turn]});
    if (over) status = winner == null ? t('table_ended') : t('table_wins', {name: names[winner]});
    if (active) status = t('table_turn');
    label('title', t('title'), 22, 12, 32);
    label('status', status, 22, 50, 24, '#f4d58b');

    view.counts.forEach((count, index) => {
      const x = 22 + index % 4 * 149;
      const y = 90 + Math.floor(index / 4) * 49;
      label('seat_' + index, names[index], x, y, 18, index === turn || index === winner ? '#f4d58b' : '#f7e8d9');
      label('total_' + index, t('table_totals', {cards: count, bonus: view.bonuses[index]}),
        x, y + 22, 16, '#c0dcd6');
    });

    const nextRank = RANKS[view.need];
    const lastWasPass = view.last >= 0 && (view.seat !== view.leader || (view.need < 0 && rank(view.last) !== 12));
    if (!over) {
      const prompt = pass ? t('table_blocked', {rank: nextRank}) :
        nextRank == null ? t('table_lead') : t('table_need', {rank: nextRank});
      label('next', prompt, 126, 196, 23, '#f4d58b');
    }
    if (pass) {
      const text = t('pass');
      piece('pass_button', 'pass_button', text, 519, 225);
      action('pass', text, 519, 225, 154, 64, pass);
    }
    if (view.last >= 0) {
      cardPiece(view.last, 65, 244, false);
      if (lastWasPass) {
        const passer = (view.seat + names.length - 1) % names.length;
        label('last_pass', t('table_passed', {name: names[passer]}), 126, 228, 20);
      }
      const points = PRIZES.find(([card]) => card === view.last)?.[1];
      const lastPlay = points ?
        t('table_claim', {name: names[view.leader], card: face(view.last), bonus: points * names.length}) :
        t('table_played', {name: names[view.leader], card: face(view.last)});
      label('last_play', lastPlay, 126, 261, 19);
    }

    label('prizes', t('table_prizes'), 22, 293, 19, '#c0dcd6');
    PRIZES.forEach(([card, value], index) => {
      const x = 70 + 120 * index;
      piece('prize_' + card, card === 18 ? 'yellow_prize' : 'prize',
        face(card) + '  +' + value * names.length, x, 336);
    });

    if (view.hand.length) {
      label('hand', t(playable.size ? 'table_play_hint' : 'table_hand'), 22, 371, 21, '#c0dcd6');
      const hand = view.hand.slice().sort((a, b) => rank(a) - rank(b) || a - b);
      hand.forEach((card, index) => {
        const x = 70 + index % 5 * 120;
        const y = 436 + Math.floor(index / 5) * 78;
        const move = playable.get(card);
        cardPiece(card, x, y, !!move);
        if (move) action('play_' + card, face(card), x, y, 96, 72, move);
      });
    }

    const move = event?.type === 'tap' ? moves.get(event.id) : null;
    return move ? {scene, make_move: move} : {scene};
  },
};
