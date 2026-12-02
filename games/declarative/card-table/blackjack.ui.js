const SOURCE_STRINGS = {"title": "Blackjack", "review_handoff": "Pass the device to {player}", "review_ready": "I’m ready", "review_round_for": "Round result for {player}", "review_pass": "Pass the device", "review_next": "Next round", "seat": "Player {n}", "choose": "{name} chooses the deck", "one": "Start · 1 deck", "six": "Start · 6 decks", "goal": "Beat the dealer without going over 21.", "limit": "Up to 10 rounds · Most chips wins", "round": "Round {n} / 10", "betting": "{name} to bet", "bet": "Bet {n}", "stacks": "Players · Chips", "playing": "{name} to play", "winner": "{name} wins", "tie": "Tie · {n} chips", "finish": "Final standings", "hit": "Hit · draw one", "stand": "Stand · keep hand", "double": "Double down", "split": "Split pair", "upcard": "Dealer shows {n}", "dealer": "Dealer · {n}", "hidden": "Dealer’s hidden card", "hand": "{name} · Hand {n}/{count}", "value": "Total {n} · Bet {bet} · Chips {chips}", "out": "No chips left", "detail": "{n}.   {total}   ·   {result}", "splitrow": "Hand {n} · Total {total} · Bet {bet}", "result_15": "Bust · −{p1}", "result_16": "Blackjack · +{p1}", "result_17": "Dealer blackjack · −{p1}", "result_18": "Both blackjack · bet returned", "result_19": "Dealer busts · +{p1}", "result_20": "Win {p1}–{p2} · +{p3}", "result_21": "Tie on {p1} · bet returned", "result_22": "Loss {p1}–{p2} · −{p3}"};

function total(cards) {
  let sum = 0, aces = 0;
  for (const card of cards) {
    sum += card.r === 1 ? 11 : Math.min(10, card.r);
    if (card.r === 1) aces++;
  }
  while (sum > 21 && aces > 0) { sum -= 10; aces--; }
  return sum;
}

const gameUI = {reduce(message, localState) {
  const m = message.type === 'ui_event' ? message.state_changed : message;
  const tap = message.event?.type === 'tap' ? message.event.id : null;
  const v = m.view || m.state || {};
  const strings = {...SOURCE_STRINGS, ...m.strings};
  const t = (id, args = {}) => strings[id].replace(/\{(\w+)\}/g, (_, key) => String(args[key]));
  const labels = [], pieces = [], controls = [], animations = [];
  const out = {scene: {pieces, labels, controls, targets: []}, local_state: {}};
  const gold = '#ffe39a', light = '#fff8e6', muted = '#d2e8df';
  const label = (id, text, y, size = 21, color = light, x = 17) =>
    labels.push({id, text, x, y, font_size: size, color});
  const players = m.players || [];
  const actor = m.turn_of_player_indices?.[0] ?? m.acting_for_player_index ?? v.curP ?? 0;
  const active = m.status === 'ongoing' && !m.replay && Number.isInteger(m.acting_for_player_index);
  const chips = v.chips || [];
  const name = i => {
    const full = v.customNames?.[i] || players[i]?.name || players[i]?.display_name || t('seat', {n: i + 1});
    const chars = Array.from(full);
    return chars.length > 17 ? chars.slice(0, 16).join('') + '…' : full;
  };
  const round = v.round || 1;
  let seat = active ? m.acting_for_player_index : m.my_player_index;
  if (!Number.isInteger(seat)) seat = v.curP ?? 0;
  const options = [];
  function option(id, text, move) {
    if (active) options.push({id, text, move});
  }
  function buttons() {
    options.forEach(({id, text, move}, index) => {
      const x = options.length === 1 ? 220 : 113 + 214 * (index % 2);
      pieces.push({id, text, aria_label: text, type: 'table-action', board: 'table',
        position: {x, y: 100 + 62 * Math.floor(index / 2)}, actions: ['tap'], z: 5});
      if (tap === id && move) out.make_move = move;
    });
  }
  function standings(y, ranked = false) {
    const seats = chips.map((_, i) => i);
    if (ranked) seats.sort((a, b) => chips[b] - chips[a] || a - b);
    label('standings', t('stacks'), y, 19, muted);
    seats.forEach((i, row) => {
      const top = ranked && chips[i] === chips[seats[0]];
      const color = top || (!ranked && actor === i) ? gold : light;
      const wager = v.pendingBets?.[i] || 0;
      label('name-' + i, name(i), y + 34 + 39 * row, 21, color);
      label('stack-' + i, String(chips[i]), y + 34 + 39 * row, 21, color, 244);
      if (!ranked && wager) label('wager-' + i, t('bet', {n: wager}), y + 34 + 39 * row, 17, muted, 315);
    });
  }
  function fan(id, cards, hidden, y) {
    const count = cards.length + Number(hidden);
    const compact = count > 6;
    const columns = compact ? 8 : 6;
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / columns);
      const rowCount = Math.min(columns, count - row * columns);
      const step = Math.min(compact ? 49 : 70, 355 / Math.max(1, rowCount - 1));
      const c = cards[i];
      const mark = c && (['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][c.r] +
        ({C:'♣',D:'♦',H:'♥',S:'♠'}[c.s]));
      const color = c && (c.s === 'H' || c.s === 'D') ? 'red' : 'black';
      const piece = {id: id + '-' + i, board: 'table', type: c ? color + (compact ? '-small' : '-card') : 'back',
        position: {x: 220 + (i % columns - (rowCount - 1) / 2) * step, y: y + (compact ? row * 40 - 20 : 0)},
        face: c ? 'front' : 'back', aria_label: c ? mark : t('hidden'), actions: []};
      if (c) {
        piece.text = mark;
        if (message.type === 'state_changed' && !m.replay) {
          animations.push({piece_id: piece.id, key: 'deal-' + round + '-' + piece.id + '-' + c.r + c.s,
            from: {position: {x: 400, y: 215}, rotation: 10}, duration_ms: 275, delay_ms: Math.min(i, 4) * 35});
        }
      }
      pieces.push(piece);
    }
  }

  const phase = v.phase;
  const terminal = phase === 'gameOver';
  label('round', phase === 'setup' ? t('title') : t('round', {n: round}), 10, 20, muted);
  if (phase === 'setup') {
    label('turn', t('choose', {name: name(actor)}), 40, 23, gold);
    option('start', t('one'), {kind:'start', names:[], six:false});
    option('start-six', t('six'), {kind:'start', names:[], six:true});
    buttons();
    label('goal', t('goal'), 165, 21);
    label('limit', t('limit'), 200, 18, muted);
    standings(255);
    return out;
  }
  if (phase === 'betting') {
    label('turn', t('betting', {name: name(actor)}), 40, 23, gold);
    if (active && chips[seat] > 0) {
      const min = Math.min(10, chips[seat]);
      for (const n of [min, 25, 50, 100].filter(n => n <= chips[seat]))
        option('bet-' + n, t('bet', {n}), {kind:'bet', amount:n});
    }
    buttons();
    standings(211);
    return out;
  }
  if (terminal) {
    const best = Math.max(...chips);
    const leaders = chips.map((value, i) => i).filter(i => chips[i] === best);
    label('outcome', leaders.length === 1 ? t('winner', {name:name(leaders[0])}) : t('tie', {n:best}), 48, 26, gold);
    standings(124, true);
    return out;
  }

  const review = phase === 'roundOver';
  const reviewSeats = players.filter(p => p.kind === 'human').map(p => p.player_index);
  let more = false;
  if (review && active && m.local_play_mode === 'pass' && reviewSeats.length > 1 && reviewSeats.includes(seat)) {
    const start = reviewSeats.indexOf(seat);
    const order = reviewSeats.slice(start).concat(reviewSeats.slice(0, start));
    const saved = localState?.roundReview;
    const state = saved?.moveCount === m.move_count && Number.isInteger(saved.index) && saved.index >= 0 && saved.index < order.length
      ? {...saved} : {moveCount:m.move_count, index:0, ready:true};
    if (state.ready && tap === 'review-pass' && state.index < order.length - 1) {
      state.index++;
      state.ready = false;
    } else if (tap === 'review-ready') state.ready = true;
    out.local_state.roundReview = state;
    seat = order[state.index];
    if (!state.ready) {
      label('handoff', t('review_handoff', {player:name(seat)}), 44, 21, gold);
      option('review-ready', t('review_ready'));
      buttons();
      return out;
    }
    more = state.index < order.length - 1;
  }
  const hands = v.hands?.[seat] || [];
  const hi = phase === 'play' && seat === v.curP ? v.curH || 0 : 0;
  const hand = hands[hi], cards = hand?.cards || [];
  const dealer = v.dealer || [];
  label('turn', review ? t('review_round_for', {player:name(seat)}) : t('playing', {name:name(actor)}), 40, 22, gold);
  if (review) {
    if (more) option('review-pass', t('review_pass'));
    else option('next', t(round >= 10 || chips.filter(n => n > 0).length <= 1 ? 'finish' : 'review_next'), {kind:'next'});
  } else if (phase === 'play' && seat === v.curP && hand && !hand.done) {
    option('hit', t('hit'), {kind:'hit'});
    option('stand', t('stand'), {kind:'stand'});
    if (cards.length === 2 && chips[seat] >= hand.bet) {
      option('double', t('double'), {kind:'double'});
      if (hands.length < 4 && cards[0].r === cards[1].r) option('split', t('split'), {kind:'split'});
    }
  }
  buttons();
  label('dealer', t(v.holeHidden ? 'upcard' : 'dealer', {n: total(dealer)}), 207, 21);
  if (v.deckCount > 0) pieces.push({id:'shoe', type:'shoe', board:'table', position:{x:403,y:216},
    face:'back', count:v.deckCount, actions:[]});
  fan('dealer', dealer, !!v.holeHidden, 285);
  label('hand', hand ? t('hand', {name:name(seat), n:hi + 1, count:hands.length}) : name(seat), 348, 21);
  if (hand) {
    label('value', t('value', {n:total(cards), bet:hand.bet, chips:chips[seat]}), 380, 19, gold);
    fan('player-' + seat + '-' + hi, cards, false, 451);
  } else label('out', t('out'), 386, 22, gold);
  if (review) {
    const results = (v.results?.[seat] || '').split(' | ');
    hands.forEach((h, i) => {
      const msg = results[i] || '';
      const result = translateResult(msg, strings);
      label('result-' + i, t('detail', {n:i + 1, total:total(h.cards), result}), 513 + i * 26, 18, gold);
    });
  } else if (hands.length > 1) {
    hands.forEach((h, i) => label('split-' + i, t('splitrow', {n:i + 1, total:total(h.cards), bet:h.bet}),
      513 + i * 26, 18, i === hi ? gold : muted));
  }
  if (animations.length) out.animations = animations;
  return out;
}};

function translateResult(raw, strings) {
  const patterns = [/^Bust\(-([0-9]+)\)$/, /^BLACKJACK! \+([0-9]+)$/, /^Dealer BJ \(-([0-9]+)\)$/,
    /^Push BJ$/, /^Dealer bust Win \+([0-9]+)$/, /^Win ([0-9]+)v([0-9]+) \+([0-9]+)$/,
    /^Push ([0-9]+)$/, /^Lose ([0-9]+)v([0-9]+) \(-([0-9]+)\)$/];
  for (let i = 0; i < patterns.length; i++) {
    const match = raw.match(patterns[i]);
    if (match) return strings['result_' + (15 + i)].replace(/\{p(\d)\}/g, (_, n) => match[Number(n)]);
  }
  return raw;
}
