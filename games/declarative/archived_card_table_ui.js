const FACES = {11: 'J', 12: 'Q', 13: 'K', 14: 'A'};
const SUITS = ['♠', '♥', '♦', '♣'];
const rankText = rank => FACES[rank] || String(rank);

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && state.turn_of_player_indices?.includes(seat);
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const kind = TABLE.kind;
    const indexed = kind === 'indexed';
    const staying = kind === 'stay';
    const draw = kind === 'five_card_draw' && view.phase === 'draw';
    const event = active && message.event?.type === 'tap' ? message.event.id : '';
    const key = state.move_count + ':' + seat;
    let picked = active && draw && previous?.key === key ? previous.picked : [];
    const cardTap = /^discard_(\d+)$/.exec(event);
    if (draw && cardTap) {
      const i = Number(cardTap[1]);
      if (view.hand?.[i] !== undefined && picked.includes(i)) picked = picked.filter(j => i !== j);
      else if (view.hand?.[i] !== undefined) picked = [...picked, i].sort((a,b) => a - b);
    }
    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const label = (id, text, x, y, font_size, color = '#f8ebd7') => scene.labels.push({id,text,x,y,font_size,color});
    const piece = (id, type, position, text) => scene.pieces.push({id, type, position, board: 'table',
      ...(text === undefined ? {} : {text})});
    const name = i => state.players?.[i]?.name;
    let makeMove;
    const control = (id, key, move, args) => {
      scene.controls.push({id, label: t(key, args), kind: 'button'});
      if (event === id) makeMove = move;
    };
    const displayCard = value => {
      if (value == null) return '';
      if (typeof value === 'string') {
        return value.slice(0,-1) + ({S:'♠', H:'♥', D:'♦', C:'♣'}[value.slice(-1)] || value.slice(-1));
      }
      if (typeof value === 'object') return rankText(value.rank) + SUITS[value.suit];
      if (indexed) {
        const rank = value % 20 + 1;
        return (rank === 1 ? 'A' : rankText(rank)) + ['♣','♦','♥','♠'][Math.floor(value / 20)];
      }
      if (kind === 'faro') return rankText(value % 13 + 2) + SUITS[Math.floor(value / 13)];
      if (staying) return rankText(value % 13 + 2) + ['♣','♦','♥','♠'][Math.floor(value / 13)];
      return rankText(value);
    };
    const row = (id, values, y, selectable = false) => {
      const spacing = Math.min(70, 531 / Math.max(1, values.length - 1));
      values.forEach((value, i) => {
        const position = {x: 310 + (i - (values.length - 1) / 2) * spacing, y};
        const face = displayCard(value);
        if (selectable && picked.includes(i)) piece('halo_' + i, 'halo', position);
        const style = !face ? 'back' : /[♥♦]/.test(face) ? 'red' : 'dark';
        piece(`card_${id}_${i}`, style, position, face || '◆');
        if (selectable) scene.targets.push({id: 'discard_' + i, position, board: 'table', color: '#00000000',
          aria_label: t('draw_card', {card: face}), hit_area: {x: 0, y: 0, width: 65, height: 81}});
      });
    };
    const winners = view.winners || (view.winner != null ? [view.winner] : []);
    const winner = winners.length === 1 ? name(winners[0]) : null;
    const customStatus = staying || indexed;
    let status = active ? t(customStatus ? 'board_turn' : 'your_move', {name: name(turn)}) :
      turn !== undefined ? t(customStatus ? 'board_wait' : 'waiting_for', {name: name(turn), names: name(turn)}) : '';
    if (state.status === 'over') {
      if (kind === 'baccarat') {
        const {playerTotal: ptotal, bankerTotal: btotal} = view;
        const key = view.outcome === 'player' ? 'player_wins_coup' : view.outcome === 'banker' ? 'banker_wins_coup' : 'tie_coup';
        status = t(key, {ptotal, btotal, total: ptotal});
      } else if (kind === 'three_card_brag') {
        const hand = view.handRanks?.[winners[0]];
        const category = ['high','pair','flush','run','running_flush','prial'][hand];
        status = winner ? view.folded != null ? t('fold_win',{name: winner, loser: name(view.folded)}) :
          t('showdown_win', {name: winner, hand: category ? t('cat_' + category) : ''}) : t('draw');
      } else if (customStatus) status = winner ? t('board_wins', {name: winner}) :
        winners.length ? t('winners', {names: winners.map(name).join(' · ')}) : t('board_draw');
      else status = winner ? t('wins', {name: winner}) : t(
        kind === 'war' ? 'draw' : kind === 'blackjack' ? 'push_result' :
          kind === 'sette' || kind === 'oicho' ? 'drawn' : 'tie');
    }
    label('title', t('title'), 24, 15, 32);
    if (status) label('status', status, 25, 60, 21);
    if (kind === 'war') {
      const last = view.lastResult;
      if (last) label('last', last === 'war' ? t('war_declared') : t('collects', {name: name(last === 'p0' ? 0 : 1)}),
        25, 102, 18, '#edce93');
      (view.counts || []).forEach((count, i) => {
        label('player_' + i, name(i), 25 + i * 282, 152, 21);
        label('deck_' + i, t('cards', {count}), 25 + i * 282, 187, 18);
        label('won_' + i, t('won_cards', {count: view.wonCounts?.[i]}), 25 + i * 282, 218, 17);
      });
      row('battle', view.battle || [null, null], 328);
      label('spoils', t('pile', {count: view.spoils || 0}), 25, 420, 21, '#e9cf9c');
      if (active) control('flip', 'flip', {type: 'flip'});
    } else if (kind === 'faro') {
      if (view.round != null) label('round', t('round_label', {round: Math.min(view.round + 1, 13), total: 13}), 25, 103, 18);
      (view.chips || []).forEach((score, i) => label('score_' + i, t('score', {name: name(i), count: score}),
        25 + 285 * (i % 2), 146 + 29 * Math.floor(i / 2), 18));
      label('revealed', t('revealed_label'), 25, 231, 20, '#e9cf9c');
      row('revealed', (view.revealed || []).slice(-8), 324);
      if (active) for (let i = 0; i < 13; i++) control('rank_' + i, 'rank_button', {rank: i}, {rank: rankText(i + 2)});
    } else if (kind === 'baccarat') {
      (view.bets || []).forEach((bet, i) => label('bet_' + i, t(bet ? 'placed_bet' : 'no_bet_yet',
        {name: name(i), side: bet ? t('side_' + bet) : ''}), 25, 106 + 29 * i, 18, '#e8cf9e'));
      for (const [i, [role, hand, total]] of [
        ['player',view.playerHand,view.playerTotal], ['banker',view.bankerHand,view.bankerTotal],
      ].entries()) {
        label(role, t(role + '_hand_label') + (total == null ? '' : ' · ' + total), 25, 168 + 157 * i, 20);
        row(role, hand || [null,null], 250 + 157 * i);
      }
      if (active) for (const role of ['player','banker','tie']) control('bet_' + role, 'bet_on_' + role, {bet: role});
    } else if (kind === 'three_card_brag') {
      (view.hands || [null,null]).forEach((hand, i) => {
        if (name(i)) label('player_' + i, name(i), 25, 125 + 167 * i, 22);
        if (view.called?.[i]) label('called_' + i, t('called_badge'), 455, 125 + 167 * i, 18, '#e3cf9e');
        row('hand_' + i, hand || [null,null,null], 215 + 167 * i);
      });
      if (active) {
        control('call', 'call_button', {action: 'call'});
        control('fold', 'fold_button', {action: 'fold'});
      }
    } else if (kind === 'blackjack') {
      for (const [i, [hand, total]] of [
        [view.playerHand || [], view.playerTotal],
        [view.dealerHand || [view.dealerUp, null], view.dealerTotal],
      ].entries()) {
        label('player_' + i, name(i), 25, 127 + i * 169, 21);
        if (total != null) label('total_' + i, t('total_line', {total}), 451, 130 + i * 169, 18);
        row('hand_' + i, hand, 211 + i * 169);
      }
      if (active && view.phase === 'dealer') control('stand', 'dealer_confirm', {stand: true});
      else if (active) {
        control('hit', 'hit_button', {hit: true});
        control('stand', 'stand_button', {stand: true});
      }
    } else if (kind === 'oicho') {
      const dealer = view.dealer;
      if (dealer != null) {
        label('round_note', t('round_info', {round: view.round, dealer: name(dealer)}), 25, 105, 18, '#ebcb94');
        label('role_a', t('player_role', {name: name(1-dealer)}), 25, 151, 20);
        label('role_b', t('dealer_role', {name: name(dealer)}), 25, 303, 20);
        row('player', view.player_cards || [], 225);
        row('dealer', view.dealer_value == null ? Array(view.dealer_card_count || 1).fill(null) : view.dealer_cards || [], 374);
        label('value_a', t('hand_value',{value: view.player_value}), 445, 151, 19);
        if (view.dealer_value != null) label('value_b', t('hand_value',{value: view.dealer_value}), 445, 303, 19);
        const score = view.round_wins || [0,0];
        label('rounds_won', t('rounds_score', {mine: score[0], theirs: score[1]}), 24, 439, 18);
      }
      if (active) {
        const value = view.player_value;
        const playerTurn = view.phase === 'player';
        if (!playerTurn || (value !== 7 && value !== 8)) control('draw', 'draw_button', {action:'draw'});
        if (!playerTurn || value > 3) control('stand', 'stand_button', {action:'stand'});
      }
    } else if (kind === 'sette') {
      if (view.banker != null) label('round_note', t('round_info', {number: view.round, total: view.rounds_total,
        banker: name(view.banker)}), 25, 105, 18, '#ebcb94');
      (view.hands || []).forEach((hand, i) => {
        label('role_' + i, t(i === view.banker ? 'player_banker' : 'player_plain', {name: name(i)}), 25, 154 + i * 151, 20);
        row('hand_' + i, hand, 225 + i * 151);
        const total = i === seat ? view.my_total : view.totals?.[i];
        if (total != null) label('total_' + i, t('your_total', {total}), 430, 154 + i * 151, 18);
      });
      const score = view.rounds_won || [0,0];
      label('rounds_won', t('rounds_score', {mine: score[0], theirs: score[1]}), 25, 439, 19);
      if (active) {
        if (view.deck_count > 0) control('hit', 'hit_button', {action:'hit'});
        if (!view.matta_options) control('stand', 'stand_button', {action:'stand'});
        else view.matta_options.forEach(({value,total},i) =>
          control('wild_' + i, 'matta_option', {action:'stand',matta:value}, {value,total}));
      }
    } else if (staying) {
      if (view.hand?.length) row('hand', view.hand, 267);
      if (seat != null) label('you', name(seat), 25, 151, 21);
      if (view.stayed?.length) label('stayed', view.stayed.map(name).join(' · '), 25, 382, 17);
      if (active) for (const stay of [true,false]) control(stay ? 'stay' : 'fold', stay ? 'stay' : 'fold', {stay});
    } else if (indexed) {
      for (const [i, score] of (view.scores || []).entries()) {
        label('score_' + i, `${name(i)} · ${score}`, 25 + 192 * (i % 3), 107 + 25 * Math.floor(i / 3), 16);
      }
      if (view.hand?.length) {
        label('hand', t('hand'), 25, 166, 20);
        row('hand', view.hand, 263);
      }
      if (TABLE.game === 'trente_et_quarante') {
        for (const [i, cards] of (view.layout || []).slice(0,2).entries()) {
          if (!cards.length) continue;
          label('row_' + i, String(view.totals?.[i] ?? ''), 25, 171 + i * 135, 19);
          row('table_' + i, cards, 239 + 135 * i);
        }
      } else if (TABLE.game === 'red_dog' && view.last_reveal?.length) {
        label('revealed_cards', t('red_dog_revealed'), 25, 168, 20);
        row('reveal', view.last_reveal, 246);
        if (!view.over && view.table?.length) {
          label('table_cards', t('table'), 25, 331, 20);
          row('table', view.table, 410);
        }
      } else if (view.table?.length) {
        label('table_cards', t('table'), 25, 331, 20);
        row('table', view.table, 410);
      }
      if (active) for (const move of view.legal || []) {
        const label = TABLE.game === 'trente_et_quarante' ?
          ['bet_red','bet_black','bet_colour','bet_inverse'][move.value] : move.action;
        const id = move.action + (move.value == null ? '' : '_' + move.value);
        control(id, label, move, {amount: move.value});
      }
    } else {
      label('phase', t(draw ? 'phase_draw' : view.phase === 'showdown' ? 'phase_showdown' : 'phase_betting'),
        25, 104, 18, '#edd196');
      if (view.showdown) {
        view.showdown.hands.forEach((hand, i) => {
          label('player_' + i, name(i), 25, 153 + 164 * i, 20);
          row('showdown_' + i, hand, 236 + 164 * i);
        });
      } else if (view.hand) {
        if (view.you != null) label('you', name(view.you), 25, 191, 21);
        row('hand', view.hand, 283, active && draw);
      }
      if (active && draw) {
        label('selection', t('selected_count', {count: picked.length}), 25, 401, 20);
        control('draw', 'draw_button', {discard: picked.slice()});
      } else if (active) {
        for (const action of view.bet ? ['call','fold'] : ['check','bet']) control(action, action + '_button', {action});
      }
    }
    return {scene, ...(draw ? {local_state: {key, picked}} : {}), ...(makeMove ? {make_move: makeMove} : {})};
  }
};
