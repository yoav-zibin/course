const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = {1: 'A', 11: 'J', 12: 'Q', 13: 'K'};
const GROUP_COLORS = ['group_0', 'group_1', 'group_2', 'group_3'];

function rankFace(rank) {
  return RANKS[rank] || String(rank);
}

function cardFace(card) {
  return card.s === 4 ? '★' : rankFace(card.r) + SUITS[card.s];
}

function sameCard(a, b) {
  return a != null && b != null && cardKey(a) === cardKey(b);
}

function physicalId(card) {
  return 'physical_' + cardKey(card).replace(/\|/g, '_');
}

function draftFor(key) {
  return {key, picked: [], groups: [], finish: null, arranging: false, noSolution: false};
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const v = state.view;
    const actor = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = actor != null && actor === turn && state.status === 'ongoing' && !state.replay;
    const names = state.players.map(p => Array.from(p.name).slice(0, 18).join(''));
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, k) => args[k] ?? '');
    const tap = active && message.event?.type === 'tap' ? message.event.id : '';
    const key = [state.move_count, actor, state.my_player_index, active].join(':');
    let draft = previous?.key === key ? {...previous} : draftFor(key);
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const moves = new Map();
    const label = (id, text, x, y, font_size = 23, color = '#fff2df') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const lines = (id, text, y, fontSize, color) => {
      const limit = Math.floor(510 / (fontSize * 0.58));
      const rows = [];
      let line = '';
      let width = 0;
      for (const word of text.split(/\s+/)) {
        const wordWidth = [...word].reduce((sum, char) => sum + (/\p{Script=Han}/u.test(char) ? 1.7 : 1), 0);
        if (line && width + wordWidth + 1 > limit) {
          rows.push(line);
          line = '';
          width = 0;
        }
        line += (line ? ' ' : '') + word;
        width += wordWidth + 1;
      }
      if (line) rows.push(line);
      rows.forEach((row, index) => label(id + '_' + index, row, 20, y + index * (fontSize + 4), fontSize, color));
    };
    const piece = (id, type, x, y, text) =>
      scene.pieces.push({id, type, text, position: {x, y}, board: 'main', actions: []});
    const hit = (id, x, y, aria_label, move) => {
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label, color: '#00000000',
        hit_area: {x: -36, y: -36, width: 72, height: 72}});
      if (move) moves.set(id, move);
    };
    const button = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      if (move) moves.set(id, move);
    };
    const display = card => card.s === 4 ? t('joker_card') : cardFace(card);
    const card = (id, value, x, y, border) => {
      if (border) piece('border_' + id, border, x, y);
      const face = value ? cardFace(value) : '';
      const style = !value ? 'back' : value.s === 1 || value.s === 2 ? 'red' : 'plain';
      piece(id, style, x, y, face);
    };
    const hand = v.hand;
    const firstTurn = active && v.phase === 'draw' && v.turns_taken[actor] === 0;
    const canDiscard = active && v.phase === 'discard';
    if (tap === 'project_cancel') draft = draftFor(key);
    if (tap === 'arrange_hand' && !draft.arranging && (firstTurn || canDiscard)) {
      draft = {...draftFor(key), arranging: true};
    }
    const indexOf = wanted => hand.findIndex(held => sameCard(held, wanted));
    const eligibleFinish = index => hand[index] && !sameCard(hand[index], v.no_discard);
    let used = new Set(draft.groups.flat());
    const pick = /^meld_project_card_(\d+)$/.exec(tap);
    if (pick) {
      const index = Number(pick[1]);
      if (hand[index] && (draft.arranging || (canDiscard && eligibleFinish(index))) &&
          !used.has(index) && draft.finish !== index) {
        draft.picked = draft.picked.includes(index) ? draft.picked.filter(i => i !== index)
          : draft.arranging ? [...draft.picked, index] : [index];
        draft.noSolution = false;
      }
    }

    if (draft.arranging) {
      const [selected] = draft.picked;
      if (tap === 'project_finish' && canDiscard && draft.finish == null &&
          draft.picked.length === 1 && eligibleFinish(selected)) {
        draft.finish = selected;
        draft.picked = [];
      }
      if (tap === 'project_group' && draft.picked.length >= 3 && draft.groups.length < 4) {
        draft.groups = [...draft.groups, draft.picked];
        draft.picked = [];
      }
      if (tap === 'undo_group') {
        if (draft.groups.length) draft.groups = draft.groups.slice(0, -1);
        else draft.finish = null;
        draft.picked = [];
      }
      if (tap === 'auto_arrange') {
        const arrangement = canDiscard ? tryDeclare14(hand, v.wild_rank, v.no_discard ? cardKey(v.no_discard) : null)
          : {groups: findDeclaration(hand, v.wild_rank)};
        draft.noSolution = !arrangement?.groups;
        if (arrangement?.groups) {
          draft.finish = canDiscard ? indexOf(arrangement.finish) : null;
          draft.groups = arrangement.groups.map(group => group.map(indexOf));
          draft.picked = [];
        }
      }
      used = new Set(draft.groups.flat());
    }

    if (v.final_hands && v.result) {
      const {winner, reason, points} = v.result;
      const loser = names[1 - winner];
      label('outcome', winner < 0 ? t('tie') : t('wins', {name: names[winner]}), 20, 15, 30, '#ffdc92');
      lines('reason', t('result_' + reason, {name: names[winner], winner: names[winner], loser}), 55, 20);
      lines('points', t('points_line_spectator', {first: names[0], second: names[1], p0: points[0], p1: points[1]}),
        103, 19);
      const shown = new Set();
      v.final_hands.forEach((cards, seat) => {
        const y = 154 + seat * 225;
        label('final_hand_' + seat, t('player_hand', {name: names[seat]}), 20, y);
        cards.forEach((value, i) => {
          const id = physicalId(value);
          card(shown.has(id) ? id + '_reveal_' + seat + '_' + i : id, value,
            46 + i % 7 * 78, y + 64 + Math.floor(i / 7) * 82, isWild(value, v.wild_rank) ? 'wild' : null);
          shown.add(id);
        });
      });
      return {scene, local_state: draft};
    }

    const history = state.presentation_history || [];
    const prior = history.find(item => item.move_count === state.move_count - 1)?.view;
    const sameViewer = prior?.hand.length && prior.hand.length === hand.length - 1;
    const draw = v.phase === 'discard';
    const drewFromStock = prior && draw && v.stock_count < prior.stock_count;
    const newCard = draw && sameViewer && hand.find(held => !prior.hand.some(old => sameCard(held, old)));
    const who = {name: names[turn], names: names[turn]};
    const status = active ? t(draw ? 'choose_discard' : 'choose_draw')
      : turn != null ? t(draw ? 'their_discard' : 'their_draw', who) : t('waiting_platform');
    lines('status', state.replay ? t('replay_board') : status, 13, 26, '#ffdc92');

    const openDraw = active && !draw && !draft.arranging;
    const stockMove = openDraw && v.stock_count ? {type: 'draw', from: 'stock'} : null;
    const pileMove = openDraw && v.pile_top ? {type: 'draw', from: 'pile'} : null;
    label('stock_count', t('stock_count', {count: v.stock_count}), 20, 86, 20);
    label('pile_title', t('discard_pile'), 195, 86, 20);
    label('joker_title', t('wild_indicator'), 374, 86, 20);
    card('stock', null, 64, 151, stockMove ? 'available' : null);
    if (v.pile_top) card(physicalId(v.pile_top), v.pile_top, 240, 151,
      pileMove ? 'available' : isWild(v.pile_top, v.wild_rank) ? 'wild' : null);
    else label('empty_pile', '—', 232, 140, 23);
    card('indicator', v.joker_card, 420, 151, 'wild');
    if (stockMove) {
      hit('table_stock', 64, 151, t('draw_stock'), stockMove);
      button('project_stock', t('draw_stock'), stockMove);
    }
    if (pileMove) {
      hit('table_pile', 240, 151, t('draw_pile'), pileMove);
      button('project_pile', t('draw_pile'), pileMove);
    }
    lines('wild_rule', t(v.wild_rank ? 'joker_line_rank' : 'joker_line_printed',
      {card: display(v.joker_card), rank: rankFace(v.wild_rank)}), 202, 18);

    const viewer = state.my_player_index ?? actor;
    if (!draft.arranging) {
      if (v.no_discard) lines('feedback', t('no_discard_note', {card: display(v.no_discard)}), 250, 20, '#ffdc92');
      else if (newCard) lines('feedback', t('drew_card', {card: display(newCard)}), 250, 20, '#ffdc92');
      else if (prior && draw) lines('feedback', t(drewFromStock ? 'took_stock' : 'took_discard', who), 250, 20);
      else if (prior?.phase === 'discard' && v.pile_top) {
        lines('feedback', t('last_discard', {name: names[1 - turn], card: display(v.pile_top)}), 250, 20);
      }
    }

    if (viewer != null) {
      label('opponent_count', t('opponent_cards', {count: v.hand_counts[1 - viewer]}), 20, 304, 18);
      label('hand_title', t('hand_label') + ' · ' + hand.length, 20, 332, 23);
    } else {
      names.forEach((name, seat) => label('count_' + seat, name + ' · ' + v.hand_counts[seat], 20, 304 + 31 * seat));
      label('spectating', t('spectating'), 20, 369);
    }
    hand.forEach((value, i) => {
      const x = 46 + i % 7 * 78;
      const y = 398 + Math.floor(i / 7) * 87;
      const group = draft.groups.findIndex(indices => indices.includes(i));
      const finishing = draft.finish === i;
      const chosen = draft.picked.includes(i);
      const locked = sameCard(value, v.no_discard);
      const selectable = active && !finishing && group < 0 && (draft.arranging || (canDiscard && !locked));
      const style = finishing ? 'finish' : chosen ? 'selected' : group >= 0 ? GROUP_COLORS[group]
        : locked ? 'locked' : sameCard(value, newCard) ? 'selected'
        : isWild(value, v.wild_rank) ? 'wild' : selectable ? 'available' : null;
      card(physicalId(value), value, x, y, style);
      if (group >= 0 || finishing || locked || isWild(value, v.wild_rank)) {
        label('mark_' + i, finishing ? '◆' : group >= 0 ? String(group + 1) : locked ? '×' : '★',
          x + 20, y + 11, 15, '#482939');
      }
      if (selectable) hit('meld_project_card_' + i, x, y, display(value));
    });

    if (active && draft.arranging) {
      const [selected] = draft.picked;
      const groups = draft.groups.map(indices => indices.map(i => hand[i]));
      const complete = used.size === 13 && (!canDiscard || draft.finish != null);
      if (complete) {
        const valid = judgeDeclaration(groups, v.wild_rank).valid;
        lines('arrangement', t(valid ? 'ready_to_declare' : 'wrong_declaration'), 250, 20,
          valid ? '#bde7bf' : '#ffd092');
        const move = canDiscard ? {type: 'declare', finish: hand[draft.finish], groups} : {type: 'declare_hand', groups};
        button('project_submit', t('confirm_groups'), move);
      } else {
        const prompt = draft.noSolution ? 'no_arrangement' : canDiscard && draft.finish == null
          ? 'choose_finish' : 'select_group';
        lines('arrangement', t(prompt, {count: 13 - used.size}), 250, 20, '#ffdc92');
        if (canDiscard && draft.finish == null && draft.picked.length === 1 && eligibleFinish(selected)) {
          button('project_finish', t('finish_card', {card: display(hand[selected])}));
        }
        if (draft.picked.length >= 3 && draft.groups.length < 4) button('project_group', t('save_group'));
        button('auto_arrange', t('auto_arrange'));
      }
      if (groups.length || draft.finish != null) button('undo_group', t(groups.length ? 'undo_group' : 'undo_finish'));
      button('project_cancel', t('cancel_arrangement'));
    } else if (active) {
      const [selected] = draft.picked;
      if (canDiscard && eligibleFinish(selected)) {
        button('project_discard', t('discard_card', {card: display(hand[selected])}), {type: 'discard', card: hand[selected]});
      }
      if (firstTurn || canDiscard) button('arrange_hand', t(firstTurn ? 'declare_hand_button' : 'declare_button'));
      if (draft.picked.length) button('project_cancel', t('clear'));
    }
    const move = moves.get(tap);
    return {scene, local_state: draft, ...(move ? {make_move: move} : {})};
  },
};
