const RANK = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUIT = '♠♥♦♣';
const PAGE_SIZE = 14;

function face(card) {
  return RANK[Math.floor(card / 4)] + SUIT[card % 4];
}

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const seat = state.acting_for_player_index;
    const actor = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === actor;
    const over = state.status === 'over';
    const playing = v.phase === 'play';
    const canSelect = active && playing;
    const hand = v.myHand;
    const names = state.players.map(p => {
      const chars = Array.from(p.name);
      return chars.length > 12 ? chars.slice(0, 11).join('') + '…' : p.name;
    });
    const key = state.move_count + ':' + seat;
    let {page, selected} = previous?.key === key ? previous : {page: 0, selected: []};
    const tap = event?.type === 'tap' ? event.id : '';
    const lastPage = Math.max(0, Math.ceil(hand.length / PAGE_SIZE) - 1);
    if (tap === 'bluff_back') page = Math.max(0, page - 1);
    if (tap === 'bluff_more') page = Math.min(lastPage, page + 1);
    if (tap === 'bluff_clear') selected = [];
    const hit = /^bluff_card_(\d+)$/.exec(tap);
    if (canSelect && hit) {
      const index = Number(hit[1]);
      if (index < hand.length && Math.floor(index / PAGE_SIZE) === page) {
        if (selected.includes(index)) selected = selected.filter(i => i !== index);
        else if (selected.length < 4) selected = [...selected, index];
      }
    }

    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const commands = new Map();
    const label = (id, text, x, y, font_size = 21, color = '#f6ead6') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const button = (id, text, move) => {
      scene.controls.push({id, label: text, kind: 'button'});
      if (move) commands.set(id, move);
    };
    const paint = (id, type, text, x, y) =>
      scene.pieces.push({id, type, text, board: 'main', position: {x, y}, actions: []});
    const card = (id, value, x, y, chosen = false, hit = false, revealed = false) => {
      const text = face(value);
      const ink = value % 4 === 1 || value % 4 === 2 ? 'red' : 'dark';
      if (chosen) paint('edge_' + id, 'chosen', '', x, y);
      paint('body_' + id, revealed ? 'reveal_' + ink : ink, text, x, y);
      if (hit) scene.targets.push({
        id, board: 'main', position: {x, y},
        aria_label: chosen ? t('bluff_selected', {cards: text}) : text,
        color: '#00000000', hit_area: {x: -39, y: -33, width: 78, height: 66},
      });
    };

    let status = t('bluff_wait');
    if (over) status = v.winner >= 0 && v.winner != null
      ? t('bluff_win', {name: names[v.winner]}) : t('bluff_draw');
    else if (active) status = t(playing ? 'bluff_turn' : 'bluff_respond');
    else if (actor != null) status = t(playing ? 'bluff_other_play' : 'bluff_other_respond', {name: names[actor]});
    label('status', status, 22, 13, 28, '#d2eae5');
    v.counts.forEach((count, i) => label(
      'count_' + i, names[i] + ' · ' + count, 22 + i % 3 * 198, 54 + Math.floor(i / 3) * 23,
      18, actor === i && !over ? '#f8ce81' : '#f6ead6',
    ));

    const rank = RANK[v.reqRank];
    const claim = v.pending;
    label('pile', t('bluff_pile', {n: v.pileCount}), 22, 110, 21, '#f8ce81');
    if (claim) {
      label('claim', t('bluff_claim', {name: names[claim.player], count: claim.count, rank}), 22, 139, 23);
    } else if (!over && playing) {
      label('rank', t('bluff_rank', {rank}), 22, 139, 23);
    }

    const result = v.lastResult;
    if (result) {
      label('reveal', t(result.bluff ? 'bluff_last_bluff' : 'bluff_last_true'), 22, 184, 21, '#f8ce81');
      label('penalty', t('bluff_pickup', {name: names[result.loser]}), 22, 212);
      result.cards.forEach((value, i) => card('reveal_' + i, value, 50 + i * 58, 262, false, false, true));
    }

    if (hand.length) {
      const handText = lastPage
        ? t('bluff_hand_page', {count: hand.length, page: page + 1, pages: lastPage + 1})
        : t('bluff_hand_count', {count: hand.length});
      label('hand', handText, 22, 299, 21, '#d2eae5');
    }
    if (canSelect) {
      const selection = selected.map(i => face(hand[i])).join(' ');
      label('selection', selection ? t('bluff_selected', {cards: selection}) : t('bluff_select_cards'), 22, 326);
    }
    hand.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).forEach((value, i) => {
      const index = page * PAGE_SIZE + i;
      const chosen = selected.includes(index);
      card('bluff_card_' + index, value, 64 + i % 7 * 82, 386 + Math.floor(i / 7) * 70,
        chosen, canSelect && (selected.length < 4 || chosen));
    });
    if (page > 0) button('bluff_back', t('bluff_back'));
    if (page < lastPage) button('bluff_more', t('bluff_more'));
    if (canSelect && selected.length) {
      button('bluff_play', t('bluff_play', {count: selected.length, rank}),
        {kind: 'play', cards: selected.map(i => hand[i])});
      button('bluff_clear', t('bluff_clear'));
    }
    if (active && !playing && claim) {
      button('bluff_challenge', t('bluff_challenge'), {kind: 'bs'});
      button('bluff_pass', t('bluff_pass'), {kind: 'pass'});
    }
    const move = commands.get(tap);
    return {scene, local_state: {key, page, selected}, ...(move ? {make_move: move} : {})};
  },
};
