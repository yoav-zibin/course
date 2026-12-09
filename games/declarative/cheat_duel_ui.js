// The hand keeps server indices so selections remain valid across pages.
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = '♠♥♦♣';
const PAGE_SIZE = 14;
const rankName = rank => RANKS[rank === 14 ? 0 : rank - 1];

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const strings = { ...WORDS, ...state.strings };
    const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const scene = { pieces: [], labels: [], targets: [], controls: [] };
    const label = (id, text, x, y, font_size, color = '#f6ead6') =>
      scene.labels.push({ id, text, x, y, font_size, color });
    if (!v) return { scene };

    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === turn;
    const names = state.players.map(player => Array.from(player.name).slice(0, 14).join(''));
    const hand = v.hand ?? [];
    const claim = v.pending;
    const finalClaim = claim && v.counts[claim.seat] === 0;
    const rank = rankName(v.claimRank);
    const key = state.move_count + ':' + seat;
    let { page, selected } = previous?.key === key ? previous : { page: 0, selected: [] };
    if (!active) selected = [];
    const tap = event?.type === 'tap' ? event.id : '';
    const pages = Math.max(1, Math.ceil(hand.length / PAGE_SIZE));
    page = Math.min(page, pages - 1);
    if (tap === 'bluff_back') page = Math.max(0, page - 1);
    if (tap === 'bluff_more') page = Math.min(pages - 1, page + 1);
    if (tap === 'bluff_clear') selected = [];
    const first = page * PAGE_SIZE;
    const hit = /^bluff_card_(\d+)$/.exec(tap);
    if (active && hit) {
      const index = Number(hit[1]);
      if (index >= first && index < Math.min(first + PAGE_SIZE, hand.length)) {
        if (selected.includes(index)) selected = selected.filter(value => value !== index);
        else if (selected.length < 4) selected = [...selected, index];
      }
    }

    const commands = new Map();
    const button = (id, text, move, disabled = false) => {
      scene.controls.push({ id, label: text, kind: 'button', disabled });
      if (move && !disabled) commands.set(id, move);
    };
    const paint = (id, type, text, x, y) => scene.pieces.push({
      id, type, text, board: 'main', position: { x, y }, actions: [],
    });
    const card = (id, value, x, y, chosen = false, selectable = false) => {
      const text = value ? rankName(value.rank) + SUITS[value.suit] : '◇';
      if (chosen) paint('edge_' + id, 'chosen', '', x, y);
      paint('body_' + id, !value ? 'back' : value.suit === 1 || value.suit === 2 ? 'red' : 'dark', text, x, y);
      if (selectable) {
        scene.targets.push({ id, board: 'main', position: { x, y }, aria_label: text,
          color: '#00000000', hit_area: { x: -40, y: -43, width: 80, height: 86 } });
      }
    };

    let status = t('bluff_wait');
    if (state.replay) status = t('replay', state.replay);
    else if (over) {
      status = v.winner != null ? t('wins', { name: names[v.winner] }) : t(v.draw ? 'bluff_draw' : 'over');
    } else if (active) status = t('bluff_turn');
    else if (turn != null) status = t('waiting_for', { names: names[turn] });
    label('status', status, 20, 12, 30, '#f7ce87');

    let instruction = '';
    if (over && v.capped) instruction = t(v.draw ? 'duel_limit_draw' : 'duel_limit_win');
    else if (over && v.lastEvent?.type === 'survived') instruction = t('duel_claim_stood');
    else if (!over && finalClaim) instruction = t('duel_final_claim');
    else if (active) instruction = t('duel_select');
    if (instruction) label('instruction', instruction, 20, 53, 22);

    v.counts.forEach((count, index) => {
      const name = index === v.you ? t('player_line_you', { name: names[index] }) : names[index];
      label('seat_' + index, name, 20 + index * 302, 93, 23, turn === index ? '#f7ce87' : '#f6ead6');
      label('count_' + index, t('cards', { count }), 20 + index * 302, 123, 21, '#bedbd5');
    });

    label('pile', t('bluff_pile', { n: v.pile }), 20, 166, 23);
    if (!over && rank) label('rank', t('bluff_rank', { rank }), 322, 166, 24, '#f7ce87');
    if (claim) {
      label('claim', t('bluff_claim', { name: names[claim.seat], count: claim.count, rank: rankName(claim.rank) }),
        20, 203, 23);
      for (let i = 0; i < claim.count; i++) card('claim_' + i, null, 278 + 84 * i, 273);
    } else {
      label('no_claim', t('no_claim'), 20, 203, 23, '#bedbd5');
    }

    const reveal = v.revealed_claim;
    if (reveal?.length && v.lastEvent?.type === 'challenge') {
      label('reveal', t(v.lastEvent.truthful ? 'bluff_true' : 'bluff_lie'), 20, 324, 22, '#f7ce87');
      label('taker', t('duel_taker', { name: names[v.lastEvent.taker] }), 20, 354, 18);
      reveal.forEach((value, index) => card('reveal_' + index, value, 327 + 77 * index, 356));
    }

    if (hand.length) {
      label('hand', t('bluff_hand'), 20, 413, 23, '#bedbd5');
      if (pages > 1) label('page', t('duel_page', { page: page + 1, total: pages }), 236, 413, 22);
      if (selected.length) label('selection', t('selected_count', { count: selected.length }), 441, 413, 22, '#f7ce87');
      hand.slice(first, first + PAGE_SIZE).forEach((value, index) => {
        const id = first + index;
        const chosen = selected.includes(id);
        card('bluff_card_' + id, value, 52 + index % 7 * 86, 489 + Math.floor(index / 7) * 89, chosen,
          active && (chosen || selected.length < 4));
      });
    }
    if (active) {
      const play = { cards: selected };
      if (finalClaim) {
        button('bluff_challenge', t('bluff_challenge'), { challenge: true, play: null });
        button('bluff_pass', t('duel_accept', { name: names[claim.seat] }), { challenge: false, play: null });
      } else {
        button('bluff_play', t('bluff_play', { count: selected.length, rank }), { challenge: false, play }, !selected.length);
        if (claim) button('bluff_challenge', t('bluff_challenge'), { challenge: true, play: null });
      }
      if (claim && selected.length) {
        button('bluff_challenge_play', t('bluff_challenge_play'), { challenge: true, play });
      }
      if (selected.length) button('bluff_clear', t('bluff_clear'));
    }
    if (page > 0) button('bluff_back', t('bluff_back'));
    if (page + 1 < pages) button('bluff_more', t('bluff_more'));
    const move = active ? commands.get(tap) : null;
    return { scene, local_state: { key, page, selected }, ...(move ? { make_move: move } : {}) };
  },
};
