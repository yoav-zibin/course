const COLORS = ['red', 'blue', 'green', 'yellow', 'white'];
const columnX = index => 43 + 78 * index;
const cardId = ({c, v}) => 'card_' + c + '_' + v;
const routeScore = route => route.length ? route.reduce((sum, card) => sum + card.v, -20) : 0;

function lastAction(last, names, t) {
  if (!last) return null;
  const name = names[last.p];
  if (last.text.endsWith(' drew from deck')) return t('server_text_17', {p1: name});
  const match = / (played|discarded|drew) (10|[2-9]) (red|blue|green|yellow|white)(?: from discard)?$/.exec(last.text);
  if (!match) return null;
  const [, verb, rank, color] = match;
  const key = {played: 'server_text_15', discarded: 'server_text_16', drew: 'server_text_18'}[verb];
  return t(key, {p1: name, p2: rank, p3: t(color)});
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const turn = state.turn_of_player_indices?.[0];
    const actor = state.acting_for_player_index;
    const over = state.status === 'over' || v.phase === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay && actor != null && turn === actor;
    const choosing = active && v.phase === 'play';
    const drawing = active && v.phase === 'draw';
    const tap = active && event?.type === 'tap' ? event.id : '';
    const key = JSON.stringify([state.move_count, actor, v.phase]);
    let picked = choosing && previous?.key === key ? previous.picked : null;
    const selection = /^exp_hand_(\d+)$/.exec(tap);
    if (choosing && selection && v.hand[+selection[1]]) {
      const index = +selection[1];
      picked = picked === index ? null : index;
    }

    const selected = v.hand[picked];
    const route = selected && v.exps[actor][selected.c];
    const canPlay = selected && selected.v > (route[route.length - 1]?.v ?? 0);
    const names = state.players.map(({name}) => {
      const chars = Array.from(name);
      return chars.length > 16 ? chars.slice(0, 15).join('') + '…' : name;
    });
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const cardName = card => t('card_name', {color: t(card.c), rank: card.v});
    const scene = {pieces: [], labels: [], controls: [], targets: []};
    const moves = new Map();
    const label = (id, text, x, y, font_size = 19, color = '#fff3da', width = 450) => {
      const length = Array.from(text).length;
      scene.labels.push({id, text, x, y, color, font_size: Math.min(font_size, Math.floor(width / Math.max(1, length * 0.63)))});
    };
    const piece = (id, type, x, y, text) => {
      scene.pieces.push({id, type, text: text == null ? undefined : String(text), board: 'main', position: {x, y}, actions: []});
    };
    const target = (id, x, y, width, height, aria_label, move) => {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label, color: '#00000000',
        hit_area: {x: -width / 2, y: -height / 2, width, height}});
      if (move) moves.set(id, move);
    };
    const playMove = dest => ({kind: 'play', handIndex: picked, dest, color: selected.c});

    const status = over ? (v.phase !== 'over' ? t('round_ended') :
      v.winner >= 0 ? t('wins', {name: names[v.winner]}) : t('tie')) :
      state.replay ? t('replay_label') : t('turn_player', {name: names[turn ?? v.current]});
    label('status', status, 13, 7, 25, '#ffdb8e');
    if (over && v.phase === 'over') {
      label('phase', t(v.deckCount === 0 ? 'deck_ended' : 'turn_limit'), 13, 38);
    } else if (!over) {
      let hint = t(v.phase === 'draw' ? 'draw_phase' : 'play_phase');
      if (drawing) hint = t(v.lastDiscard ? 'draw_other' : 'choose_draw');
      if (choosing) hint = t(!selected ? 'select_hand' : canPlay ? 'select_destination' : 'too_low');
      label('phase', hint, 13, 38);
    }
    const last = lastAction(v.last, names, t);
    if (last) label('last_move', last, 13, 64, 17, '#e3eddf');

    const mySeat = state.my_player_index ?? actor ?? 0;
    const rows = state.my_player_index != null || actor != null ? [1 - mySeat, mySeat] : [0, 1];
    rows.forEach((seat, row) => {
      const y = row === 0 ? 137 : 320;
      const routes = v.exps[seat];
      const score = v.scores?.[seat] ?? COLORS.reduce((total, color) => total + routeScore(routes[color]), 0);
      label('name_' + seat, t('player_score', {name: names[seat], score}), 13, y - 48, 20,
        !over && seat === turn ? '#ffdb8e' : '#fff3da');
      COLORS.forEach((color, index) => {
        const x = columnX(index);
        const cards = routes[color];
        const legal = choosing && canPlay && seat === actor && color === selected.c;
        if (legal) piece('route_hint', 'route_hint', x, y);
        piece('route_' + seat + '_' + color, 'route_' + color, x, y);
        cards.forEach((card, i) => {
          piece(cardId(card), 'rank_' + color, x - 28 + (i % 5) * 14, y - 14 + Math.floor(i / 5) * 14, card.v);
        });
        label('points_' + seat + '_' + color, String(routeScore(cards)), x - 30, y + 9, 15, '#24332d', 60);
        if (legal) target('exp_play', x, y, 74, 56, t('play', {card: cardName(selected)}), playMove('exp'));
      });
    });

    label('discards', t('discards'), 13, 172, 20, '#fff3da', 365);
    COLORS.forEach((color, index) => {
      const x = columnX(index);
      const pile = v.discards[color];
      const top = pile[pile.length - 1];
      const canDiscard = choosing && selected?.c === color;
      const blocked = v.phase === 'draw' && v.lastDiscard === color;
      const canDraw = drawing && top && !blocked;
      label('suit_' + color, t(color), x - 30, 199, 15, '#fff3da', 69);
      if (canDraw || canDiscard) piece('pile_hint_' + color, 'card_hint', x, 237);
      piece(top ? cardId(top) : 'pile_' + color, top ? color : 'empty', x, 237, top?.v ?? '–');
      if (blocked) piece('blocked_' + color, 'blocked', x + 18, 219, '×');
      if (canDiscard) target('exp_discard', x, 237, 62, 54, t('discard', {card: cardName(selected)}), playMove('discard'));
      if (canDraw) target('exp_draw_' + index, x, 237, 62, 54,
        t('draw_discard', {card: cardName(top)}), {kind: 'draw', source: color});
    });
    const canDrawDeck = drawing && v.deckCount > 0;
    label('deck_label', t('deck_label'), 403, 199, 15, '#fff3da', 73);
    if (canDrawDeck) piece('deck_hint', 'card_hint', 438, 237);
    piece('deck', 'deck', 438, 237, v.deckCount);
    if (canDrawDeck) target('exp_draw_deck', 438, 237, 62, 54, t('draw_deck'), {kind: 'draw', source: 'deck'});

    if (v.hand.length) label('hand', t('hand'), 13, 356, 20);
    v.hand.forEach((card, i) => {
      const x = 30 + 60 * i;
      const y = 404;
      if (choosing) piece('hand_hint_' + i, i === picked ? 'selected' : 'hand_hint', x, y);
      piece(cardId(card), card.c, x, y, card.v);
      if (choosing) target('exp_hand_' + i, x, y, 56, 60, cardName(card));
    });
    const move = moves.get(tap);
    return {scene, local_state: {key, picked}, ...(move ? {make_move: move} : {})};
  },
};
