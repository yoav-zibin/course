// The archived package builder prepends the localized string table.
// Only the viewer's hand and server-authorized choices can produce moves.
const SUITS = {D: '♦', S: '♠', H: '♥', C: '♣'};
const BID_VALUE = {D: 0, S: 1, H: 2, C: 3};
const GOLD = '#f8d78a';

function face(card) {
  return card.slice(0, -1) + SUITS[card.slice(-1)];
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || state.state || {};
    const players = state.players || [];
    const hand = view.hand || [];
    const acting = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      Number.isInteger(acting) && acting === state.acting_for_player_index;
    const bidding = view.phase === 'bid';
    const stage = active && bidding && view.selection;
    const key = state.move_count + ':' + acting;
    const tap = message.event?.type === 'tap' ? message.event.id : '';
    const handTap = /^play_hand_(\d+)$/.exec(tap);
    const tapped = handTap && hand[Number(handTap[1])];
    let picked = stage && previous?.key === key ? previous.picked : [];
    if (stage && tapped) {
      if (picked.includes(tapped)) picked = picked.filter(card => card !== tapped);
      else if (picked.length < stage.max) picked = [...picked, tapped];
    }

    const strings = {...WORDS, ...state.strings};
    const text = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (token, name) => args[name] ?? token);
    const name = seat => players[seat]?.name || text('table_player', {n: seat + 1});
    const shortName = seat => {
      const chars = Array.from(name(seat));
      return chars.length > 12 ? chars.slice(0, 11).join('') + '…' : chars.join('');
    };
    const scene = {pieces: [], targets: [], controls: [], labels: []};
    const label = (id, content, x, y, font_size = 21, color = '#faf4e6') =>
      scene.labels.push({id, text: content, x, y, font_size, color});
    const piece = (id, type, x, y, letter) =>
      scene.pieces.push({id, board: 'table', type, position: {x, y}, actions: [], ...(letter ? {text: letter} : {})});
    const card = (value, x, y) => {
      const red = 'HD'.includes(value.slice(-1));
      piece('card_' + value, red ? 'red_card' : 'black_card', x, y, face(value));
    };

    if (!view.phase) return {scene};
    label('deal', text('deal_label', {deal: view.deal}), 20, 14, 24);
    label('trump', view.trump ? text('trump', {suit: SUITS[view.trump]}) : text('no_trump'), 330, 14, 24, GOLD);

    let status = '';
    if (view.phase === 'over') {
      const best = Math.max(...view.scores);
      const winners = players.flatMap((_, i) => view.scores[i] === best ? [shortName(i)] : []);
      status = winners.length === 1 ? text('board_wins', {name: winners[0]}) :
        text('table_team_wins', {names: winners.join(' · ')});
    } else if (state.status === 'over') {
      status = text('board_finished');
    } else if (active) {
      status = text('board_turn');
    } else if (Number.isInteger(acting)) {
      status = text(bidding ? 'bid_pending' : 'board_wait', {name: shortName(acting)});
    }
    if (status) label('status', status, 20, 47, 25, GOLD);

    players.forEach((_, i) => {
      const y = 85 + i * 27;
      label('score_' + i, text('player_line', {
        name: shortName(i), score: view.scores[i], tricks: view.tricks[i],
      }), 20, y, 20, state.status !== 'over' && i === acting ? GOLD : undefined);
      if (bidding && view.bids_placed[i]) label('ready_' + i, '✓', 518, y, 20, GOLD);
    });

    const legal = new Set(active ? (view.choices || []).map(move => move.card) : []);
    const led = view.trick.cards[0]?.card.slice(-1);
    if (bidding) {
      if (stage) {
        const bid = picked.reduce((sum, value) => sum + BID_VALUE[value.slice(-1)], 0);
        label('bid_prompt', text('nn_bid_prompt'), 20, 187, 24);
        label('bid_code', text('bid_code'), 20, 220, 22);
        label('draft', text('nn_draft', {count: picked.length, bid}), 20, 250, 24, GOLD);
      } else if (view.bid != null) {
        label('bid', text('your_bid', {bid: view.bid}), 20, 187, 24, GOLD);
      }
    } else if (view.phase === 'play') {
      label('trick', text('table_trick', {n: view.trick_number + 1}), 20, 174, 22);
      if (view.bid != null) label('bid', text('your_bid', {bid: view.bid}), 330, 174, 22, GOLD);
      if (active) {
        const hint = !led ? text('nn_lead') : hand.some(value => value.endsWith(led)) ?
          text('nn_follow', {suit: SUITS[led]}) : text('nn_void');
        label('play_prompt', hint, 20, 202, 20);
      }
      view.trick.cards.forEach(({player, card: value}, i) => {
        const x = 102 + i * 170;
        card(value, x, 274);
        label('played_' + i, shortName(player), x - 34, 319, 17);
      });
    }

    const last = view.last_trick;
    if (last) {
      label('last_winner', text('nn_last_winner', {name: shortName(last.winner)}), 20, 350, 22, GOLD);
      label('last_cards', last.cards.map(entry => face(entry.card)).join('   ·   '), 366, 350, 22);
    }
    const result = view.last_deal;
    if (result) {
      const deal = view.phase === 'over' ? view.deal : view.deal - 1;
      label('result', text('nn_deal_result', {deal}), 20, 382, 21, GOLD);
      players.forEach((_, i) => label('result_' + i, text(result.made[i] ? 'made_bid' : 'missed_bid', {
        name: shortName(i), bid: result.bids[i], points: result.points[i],
      }), 20, 411 + i * 25, 20));
    }

    if (hand.length) label('hand', text('hand_label'), 20, 492, 22);
    hand.forEach((value, i) => {
      const x = 280 + ((i % 6) - (Math.min(6, hand.length - 6 * Math.floor(i / 6)) - 1) / 2) * 88;
      const y = 565 + Math.floor(i / 6) * 98;
      const selected = picked.includes(value);
      const playable = legal.has(value);
      if (selected || playable) piece('halo_' + value, 'halo', x, y);
      card(value, x, y);
      if (stage && (selected || picked.length < stage.max) || playable) {
        scene.targets.push({id: 'play_hand_' + i, board: 'table', position: {x, y},
          hit_area: {x: -42, y: -46, width: 84, height: 92}, color: '#00000000',
          aria_label: text(selected ? 'nn_remove' : stage ? 'choose_card' : 'play_card', {card: face(value)})});
      }
    });

    const ready = stage && picked.length === stage.max;
    if (stage) scene.controls.push({id: 'stage_submit', kind: 'button', label: text('confirm_bid'), disabled: !ready});
    const move = ready && tap === 'stage_submit' ? {bid: picked} : legal.has(tapped) ? {card: tapped} : null;
    return {scene, local_state: {key, picked, page: 0}, ...(move ? {make_move: move} : {})};
  }
};
