const FACES = {11: 'J', 12: 'Q', 13: 'K', 14: 'A'};
const SUITS = ['♠', '♥', '♦', '♣'];
const CATEGORIES = [
  'high_card', 'one_pair', 'two_pair', 'three_of_a_kind', 'straight',
  'flush', 'full_house', 'four_of_a_kind', 'straight_flush',
];
const PHASES = {
  betting1: 'phase_betting_first',
  draw: 'phase_draw',
  betting2: 'phase_betting_second',
  showdown: 'phase_showdown',
};

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const replay = state.replay;
    const complete = view.folded != null || Boolean(view.showdown);
    const active = state.status === 'ongoing' && !replay && !complete
      && Number.isInteger(seat) && seat === turn;
    const choosing = active && view.phase === 'draw' && Array.isArray(view.hand);
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const key = state.move_count + ':' + seat;
    let picked = choosing && previous?.key === key ? previous.picked : [];
    const cardTap = choosing && /^discard_([0-4])$/.exec(event);
    if (cardTap) {
      const index = Number(cardTap[1]);
      picked = picked.includes(index) ? picked.filter(i => i !== index)
        : [...picked, index].sort((a, b) => a - b);
    }

    const strings = {...WORDS, ...state.strings};
    const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, arg) => args[arg]);
    const name = i => state.players?.[i]?.name || '#' + (i + 1);
    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, text, y, size, color = '#f8ebd7') => {
      const font_size = Math.min(size, 580 / Math.max(1, [...text].length));
      scene.labels.push({id, text, x: 14, y, font_size, color});
    };
    let makeMove;
    const control = (id, text, move) => {
      scene.controls.push({id, label: text, kind: 'button'});
      if (event === id) makeMove = move;
    };

    if (!PHASES[view.phase]) {
      label('status', t('waiting_platform'), 16, 20);
      return {scene};
    }

    const over = complete || state.status === 'over';
    const phase = view.folded != null ? 'hand_finished'
      : view.phase === 'draw' && choosing ? 'phase_draw_pick' : PHASES[view.phase];
    label('phase', t(phase), 9, 19, '#f3d394');

    let status = t('waiting_platform');
    if (replay) status = t('replay', replay);
    else if (view.folded != null) status = t('folded_win', {name: name(view.winner)});
    else if (view.winner != null) status = t('wins', {name: name(view.winner)});
    else if (view.tie) status = t('tie');
    else if (over) status = t('over');
    else if (active) status = t('your_move', {name: name(turn)});
    else if (Number.isInteger(turn)) status = t('waiting_for', {names: name(turn)});
    label('status', status, 35, 24);

    const last = view.lastAction;
    if (last) {
      let action = last.type + '_line';
      if (last.type === 'draw') {
        action = last.count === 0 ? 'draw_line_none' : last.count === 1 ? 'draw_line_one' : 'draw_line_many';
      }
      label('last_action', t(action, {name: name(last.seat), count: last.count}), 66, 17, '#f3d394');
    }

    // Keep the viewer's private hand in the near row. A spectator sees seat order.
    const order = view.you === 0 ? [1, 0] : [0, 1];
    order.forEach((player, row) => {
      const own = view.you === player;
      const hand = view.showdown?.hands[player] || (own ? view.hand : null);
      const offset = row * 125;
      label('player_' + player, t(own ? 'player_line_you' : 'player_line', {name: name(player)}),
        97 + offset, 20);
      const discarded = view.discards?.[player];
      const category = view.showdown?.cats[player];
      if (category != null) {
        label('hand_rank_' + player, t('cat_' + CATEGORIES[category]), 122 + offset, 18, '#f3d394');
      } else if (discarded != null) {
        label('draw_count_' + player, t('discarded_count', {count: discarded}), 122 + offset, 18, '#f3d394');
      }

      const values = hand || Array(view.counts?.[player] ?? 5).fill(null);
      values.forEach((card, i) => {
        const x = 42 + 69 * i;
        const y = 178 + offset;
        const selectable = own && choosing;
        const marked = selectable && picked.includes(i);
        const text = card ? (FACES[card.rank] || card.rank) + SUITS[card.suit] : '◆';
        const type = card ? (card.suit === 1 || card.suit === 2 ? 'red' : 'dark') : 'back';
        const id = 'card_' + player + '_' + i;
        if (marked) {
          scene.pieces.push({id: 'mark_' + i, type: 'halo', board: 'table', position: {x, y: y - 6}});
        }
        scene.pieces.push({id, type, text, board: 'table', position: {x, y: marked ? y - 6 : y}});
        if (selectable) {
          scene.targets.push({
            id: 'discard_' + i, board: 'table', position: {x, y: y - 3}, color: '#00000000',
            aria_label: t(marked ? 'keep_card' : 'draw_card', {card: text}),
            hit_area: {x: 0, y: 0, width: 66, height: 84},
          });
        }
      });
    });

    if (choosing) {
      control('draw', picked.length ? t('replace_cards', {count: picked.length}) : t('keep_hand'),
        {discard: picked.slice()});
    } else if (active && view.phase !== 'draw') {
      const actions = view.bet ? ['call', 'fold'] : ['check', 'bet', 'fold'];
      for (const action of actions) control(action, t(action + '_button'), {action});
    }
    return {scene, ...(choosing ? {local_state: {key, picked}} : {}), ...(makeMove ? {make_move: makeMove} : {})};
  },
};
