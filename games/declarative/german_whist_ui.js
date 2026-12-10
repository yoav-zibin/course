const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};
const GOLD = '#f6d187';
const PLAIN = '#f8f1e0';
const MUTED = '#c7e3d6';
const cardText = card => card.slice(0, -1) + SUITS[card.slice(-1)];

const gameUI = {
  reduce(message) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const acting = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(acting) && acting === state.acting_for_player_index;
    const hand = view.hand || [];
    const current = view.trick?.cards || [];
    const last = view.last_trick;
    const drawing = view.stage === 1;
    const over = state.status === 'over' || Number.isInteger(view.winner);
    const legal = new Map((active && !over ? view.options || [] : []).map(move => ['play_' + move.card, move]));
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const name = seat => {
      const points = Array.from(state.players?.[seat]?.name || text('table_player', {n: seat + 1}));
      return points.length > 14 ? points.slice(0, 13).join('') + '…' : points.join('');
    };

    const scene = {labels: [], pieces: [], targets: []};
    const label = (id, content, x, y, font_size = 21, color = PLAIN) =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const piece = (id, type, position, extra = {}) =>
      scene.pieces.push({id, type, board: 'table', position, actions: [], ...extra});
    const card = (value, x, y, {playable = false, dimmed = false, aria_label} = {}) => {
      const position = {x, y};
      const face = cardText(value);
      const red = /[HD]$/.test(value);
      if (playable) piece('halo_' + value, 'halo', position);
      piece('card_' + value, red ? 'red_card' : 'black_card', position,
        {text: face, opacity: dimmed ? 0.62 : 1, ...(aria_label ? {aria_label} : {})});
      if (playable) scene.targets.push({
        id: 'play_' + value, board: 'table', position, color: '#00000000',
        hit_area: {x: -42, y: -42, width: 84, height: 84},
        aria_label: text('table_play', {card: face})
      });
    };

    const number = Math.min(13, (view.tricks_played || 0) + (drawing ? 1 : -12));
    if (view.stage) label('stage', text(over ? 'whist_final' : drawing ? 'whist_draw_stage' : 'whist_score_stage',
      {n: number}), 18, 14, 23);
    if (view.trump) label('trump', text('table_trump', {suit: SUITS[view.trump]}), 332, 16, 21, GOLD);
    if (over) {
      const winner = view.winner ?? state.outcome?.winner_indices?.[0];
      label('status', Number.isInteger(winner) ? text('board_wins', {name: name(winner)}) :
        text('board_finished'), 18, 47, 27, GOLD);
    } else if (Number.isInteger(acting)) {
      const lead = !current.length;
      const key = active ? (lead ? 'whist_you_lead' : 'whist_you_reply') :
        (lead ? 'whist_leads' : 'whist_replies');
      label('status', text(key, {name: name(acting)}), 18, 47, 27, GOLD);
    }
    if (drawing) {
      label('goal', text('whist_draw_goal'), 18, 85);
    } else if (view.tricks) {
      view.tricks.forEach((n, seat) => {
        const x = 18 + seat * 221;
        label('score_name_' + seat, name(seat), x, 85, 20, MUTED);
        label('score_' + seat, text('whist_score', {n}), x, 109, 22, seat === view.winner ? GOLD : PLAIN);
      });
    }

    if (last) {
      label('last_trick', text('whist_last', {name: name(last.winner)}), 18, 148, 21, GOLD);
      const cards = last.cards.map(entry => cardText(entry.card));
      label('last_cards', cards.join('  ·  '), 18, 177, 24);
      if (last.prize) label('last_prize', text('whist_took', {card: cardText(last.prize)}), 178, 179, 20, MUTED);
    }

    if (!over) {
      label('trick', text('whist_current'), 25, 220, 22);
      current.forEach((entry, index) => {
        const player = name(entry.player);
        card(entry.card, 71 + index * 122, 292, {aria_label: text('whist_played', {name: player, card: cardText(entry.card)})});
        label('played_' + index, player, 27 + index * 122, 331, 18, MUTED);
      });
      if (view.upcard) {
        label('prize', text('whist_prize'), 277, 220, 22, GOLD);
        card(view.upcard, 337, 292, {aria_label: text('whist_prize_card', {card: cardText(view.upcard)})});
        label('stock', text('whist_stock', {n: view.talon_count}), 277, 331, 18, MUTED);
      }
    }
    if (hand.length) {
      const led = current[0]?.card.slice(-1);
      const mustFollow = led && hand.some(value => value.endsWith(led));
      const key = !active ? 'table_hand' : !led ? 'whist_tap' : mustFollow ? 'whist_follow' : 'whist_void';
      label('hand', text(key, {suit: SUITS[led]}), 18, 374, 23, active ? GOLD : MUTED);
    }
    hand.forEach((value, index) => {
      const row = Math.floor(index / 5);
      const count = Math.min(5, hand.length - row * 5);
      const playable = legal.has('play_' + value);
      card(value, 230 + (index % 5 - (count - 1) / 2) * 88, 432 + row * 88,
        {playable, dimmed: active && !playable});
    });
    const move = !over && message.event?.type === 'tap' && legal.get(message.event.id);
    return move ? {scene, make_move: move} : {scene};
  }
};
