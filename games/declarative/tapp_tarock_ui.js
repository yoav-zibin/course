const CARDS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz01';
const SUITS = ['♣', '♦', '♥', '♠'];
const SUIT_NAMES = ['clubs', 'diamonds', 'hearts', 'spades', 'tarock'];
const CONTRACTS = ['', 'Dreier', 'Unterer', 'Oberer', 'Solo'];
const VALUES = [0, 3, 4, 5, 8];

function suit(card) {
  const index = CARDS.indexOf(card);
  return index < 22 ? 4 : Math.floor((index - 22) / 8);
}

function face(card) {
  const index = CARDS.indexOf(card);
  const color = suit(card);
  if (index === 21) return 'Sküs';
  if (color === 4) return '▲' + (index + 1);
  const pips = color === 0 || color === 3 ? ['7', '8', '9', '10'] : ['4', '3', '2', 'A'];
  return [...pips, 'J', 'C', 'Q', 'K'][(index - 22) % 8] + SUITS[color];
}

const order = cards => [...cards].sort((a, b) => CARDS.indexOf(a) - CARDS.indexOf(b));
const faces = cards => [...cards].map(face).join(' ');
const signed = number => number > 0 ? '+' + number : String(number);

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed ?? message;
    const view = state.view;
    const actor = state.acting_for_player_index;
    const over = view.phase === 'over';
    const active = !over && state.status === 'ongoing' && !state.replay && actor === view.seat;
    const legal = active && view.legal ? view.legal.split('|') : [];
    const words = {...WORDS, ...state.strings};
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    const names = state.players.map(player => {
      const chars = Array.from(player.name);
      return chars.length > 9 ? chars.slice(0, 8).join('') + '…' : player.name;
    });
    const scene = {pieces: [], labels: [], controls: [], targets: []};
    const commands = new Map();
    const tap = message.event?.type === 'tap' ? message.event.id : '';
    const key = state.move_count + ':' + actor;
    let picked = previous?.key === key ? previous.picked : '';
    const discard = view.phase === 'discard';
    const triples = discard ? legal.map(action => action.slice('discard:'.length)) : [];
    const canPick = card => picked.includes(card) ||
      triples.some(triple => [...picked, card].every(value => triple.includes(value)));
    const tappedCard = /^contract_hand_(.)$/.exec(tap)?.[1];
    if (discard && active && tappedCard && canPick(tappedCard)) {
      picked = picked.includes(tappedCard) ? picked.replace(tappedCard, '') : picked + tappedCard;
    }
    if (tap === 'clear') picked = '';

    const gold = '#ffd890';
    const muted = '#e1d7e8';
    function label(id, text, x, y, size = 19, color = '#fff4e0') {
      // A fixed SVG board also serves translated text and wide player names.
      const width = id.startsWith('seat_') ? 138 : 456 - x - 12;
      const fontSize = Math.min(size, width / Math.max(1, Array.from(text).length) / 0.62);
      scene.labels.push({id, text, x, y, color, font_size: fontSize});
    }
    function piece(id, type, x, y, text, opacity = 1) {
      scene.pieces.push({id, type, text, opacity, board: 'main', position: {x, y}, actions: []});
    }
    function card(id, value, x, y, actionLabel, move, selected = false, dim = false) {
      if (actionLabel) piece('border_' + id, selected ? 'selected' : 'available', x, y);
      const color = suit(value);
      const type = color === 4 ? 'trump' : color === 1 || color === 2 ? 'red' : 'dark';
      piece('card_' + id, type, x, y, face(value), dim ? 0.58 : 1);
      if (!actionLabel) return;
      scene.targets.push({id, board: 'main', position: {x, y}, aria_label: actionLabel,
        color: '#00000000', hit_area: {x: -39, y: -27, width: 78, height: 54}});
      if (move) commands.set(id, {action: move});
    }
    function button(id, text, action) {
      scene.controls.push({id, label: text, kind: 'button'});
      if (action) commands.set(id, {action});
    }

    const deal = Math.min(view.settled + 1, 3);
    const bid = view.bid ? CONTRACTS[view.bid] + ' (' + VALUES[view.bid] + ')' : '';
    const trickCount = view.wonCounts.reduce((sum, count) => sum + count, 0);
    const phase = view.phase;
    const status = over ? t(view.winners.length === 1 ? 'table_win' : 'table_tie',
      {players: view.winners.map(index => names[index]).join(' · ')}) :
      t(active ? 'table_your_turn' : 'table_turn', {player: names[view.seat]});
    label('turn', status, 16, 10, 27, gold);
    label('phase', t('table_deal', {deal}) + ' · ' +
      (phase === 'play' ? t('table_trick', {n: trickCount + 1}) : t('p_' + phase)), 16, 46);
    for (const [index, name] of names.entries()) {
      const x = 16 + index * 148;
      const highlight = over ? view.winners.includes(index) : view.seat === index;
      label('seat_' + index, name, x, 83, 20, highlight ? gold : muted);
      label('seat_total_' + index, signed(view.score[index]) +
        (phase === 'play' || phase === 'claim' || over ? ' · ' + t('table_taken', {n: view.wonCounts[index]}) : ''),
        x, 109, 17, muted);
    }

    if (view.bid) {
      const auction = phase === 'bid';
      label('contract', t(auction ? 'table_high_bid' : 'table_contract',
        {player: names[view.bidder], bid}), 16, 142, 21);
      if (!auction && (view.announced || view.mainFactor > 1)) {
        const main = t(view.announced & 2 ? 'main_valat' : 'table_main') + ' ×' + view.mainFactor;
        const pagat = view.announced & 1 ? ' · ' + t('table_pagat') + ' ×' + view.pagatFactor : '';
        label('features', main + pagat, 16, 171, 18, muted);
      }
    } else {
      label('dealer', t('dealer', {player: names[view.dealer], forehand: names[view.forehand]}), 16, 142);
      if (view.notice === 'passed_out') label('redealt', t('table_passed_out'), 16, 171, 18, gold);
    }

    if (phase === 'talon') {
      label('talon', t('talon'), 16, 200, 21, gold);
      [...view.visibleTalon].forEach((value, index) => {
        const half = Math.floor(index / 3);
        card('talon_' + index, value, 184 + index % 3 * 91, 251 + half * 58);
      });
      label('half_1', t('table_half', {n: 1}), 16, 240);
      label('half_2', t('table_half', {n: 2}), 16, 298);
    } else if (phase === 'play' || phase === 'claim' || over) {
      const current = view.trick || view.lastTrick;
      const leader = view.trick ? view.leader : view.lastLeader;
      const last = view.lastTrick ? t('last_trick', {player: names[view.lastWinner]}) : '';
      label('trick', view.trick || !last ? t('table') : last, 16, 200, 21, gold);
      [...current].forEach((value, index) => {
        const x = 75 + index * 150;
        card('trick_' + index, value, x, 255);
        label('played_' + index, names[(leader - index + 3) % 3], x - 36, 286, 17);
      });
      if (view.trick && last) label('previous_trick', last, 16, 309, 17, muted);
      if (phase === 'claim' || over) {
        label('points', t('table_points', {points: view.current.points}), 16, 323, 20, gold);
        label('settlement', t('table_payments', {main: signed(view.current.main),
          pagat: signed(view.current.pagat)}), 16, 350, 19);
        let row = 381;
        view.claimsProof.forEach((proof, index) => {
          if (!proof) return;
          label('proof_' + index, t('honour_proof', {player: names[index], cards: faces(proof)}),
            16, row, 17, muted);
          row += 24;
        });
        view.history.forEach((item, index) => {
          label('history_' + index, t('history_line', {n: index + 1, player: names[item.declarer],
            bid: CONTRACTS[item.bid], delta: item.delta.map(signed).join(' / ')}), 16, row, 18);
          row += 26;
        });
        if (view.visibleTalon) label('revealed_talon', t('talon') + ' · ' + faces(view.visibleTalon),
          16, row, 18, muted);
      }
    }

    const hand = order(view.ownHand);
    if (hand.length) {
      let prompt = t('hand');
      if (active && discard) prompt = t('table_pick', {n: picked.length});
      if (active && phase === 'play') {
        prompt = view.trick ? t('table_led', {suit: t(SUIT_NAMES[suit(view.trick[0])])}) : t('table_lead');
      }
      label('hand', prompt, 16, 337, 21, active ? gold : muted);
    }
    hand.forEach((value, index) => {
      const play = 'play:' + value;
      const playable = legal.includes(play);
      const selectable = discard && active && canPick(value);
      const aria = playable ? t('card_action', {card: face(value)}) :
        selectable ? t(picked.includes(value) ? 'table_unpick' : 'table_pick_card', {card: face(value)}) : null;
      card('contract_hand_' + value, value, 52 + index % 5 * 88, 387 + Math.floor(index / 5) * 57,
        aria, playable ? play : null, picked.includes(value), active && (discard || phase === 'play') && !aria);
    });
    if (view.openDiscard) label('open', t('open_discard', {cards: faces(view.openDiscard)}), 16, 585, 17);
    if (view.ownSkat && view.mine === view.bidder) label('skat', t('own_skat', {cards: faces(view.ownSkat)}), 16, 608, 17);
    if (picked) {
      button('clear', t('clear'));
      const choice = order(picked).join('');
      if (triples.includes(choice)) button('contract_discard', t('discard_submit'), 'discard:' + choice);
    }
    for (const action of legal) {
      const [kind, value] = action.split(':');
      if (kind === 'play' || kind === 'discard') continue;
      const feature = t(view.announced & 2 ? 'main_valat' : 'main_game');
      let caption;
      if (kind === 'bid') caption = t(kind, {bid: CONTRACTS[+value] + ' (' + VALUES[+value] + ')'});
      else if (kind === 'hold') caption = t(kind, {bid});
      else if (kind === 'take') caption = t(kind, {n: Number(value) + 1, cards: faces(view.exposed.slice(+value * 3, +value * 3 + 3))});
      else caption = t(value === undefined ? kind : kind + '_' + value, {feature});
      button(value === undefined ? kind : kind + '_' + value, caption, action);
    }
    const move = commands.get(tap);
    return {scene, local_state: {key, picked}, ...(move ? {make_move: move} : {})};
  }
};
