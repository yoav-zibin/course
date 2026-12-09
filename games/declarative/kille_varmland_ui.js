// Use the ranks from the Kille deck, including the three distinct 0-point cards.
const rankOf = card => Math.floor(card / 2);
const cardPoints = rank => rank === 20 ? 50 : Math.max(0, rank - 2);
const isCard = card => Number.isInteger(card) && card >= 0 && card < 42;

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view || {};
    const strings = {...WORDS, ...state.strings};
    const text = (key, args = {}) => (strings[key] || '').replace(/\{(\w+)\}/g,
      (token, name) => args[name] ?? token);
    const scene = {pieces: [], labels: [], targets: [], controls: []};
    const tap = message.event?.type === 'tap' ? message.event.id : '';
    const actor = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && actor === seat && Number.isInteger(seat);
    const roster = state.players || [];
    const cards = view.handCards || [];
    const selection = active ? view.selection : null;
    const selectionKey = [view.hand, state.move_count, seat, cards.join(',')].join(':');
    let selected = selection && previous?.selectionKey === selectionKey ? previous.selected : [];
    let move;
    const cream = '#fff3d7';
    const muted = '#aecac0';
    const gold = '#ffdc84';
    const label = (id, value, x, y, size, color = cream, width = 500) => {
      if (!value) return;
      const length = Array.from(value).length;
      scene.labels.push({id, text: value, x, y, color,
        font_size: Math.min(size, width / Math.max(1, length * 0.64))});
    };
    const name = index => roster[index]?.name || text('table_player', {n: index + 1});
    const shortName = index => {
      const letters = Array.from(name(index));
      return letters.length <= 12 ? letters.join('') : letters.slice(0, 11).join('') + '…';
    };
    const face = card => {
      const rank = rankOf(card);
      return strings['rank' + rank] || String(cardPoints(rank));
    };
    const description = card => text('kille_card', {card: face(card),
      rank: rankOf(card) + 1, points: cardPoints(rankOf(card))});
    const control = (id, caption, action) => {
      scene.controls.push({id, kind: 'button', label: caption});
      if (id === tap && action) move = action;
    };

    const winners = view.winners || [];
    const stage = view.stage;
    const stageNames = {swap: 'kille_exchange', lead: 'kille_lead_trick', guess: 'kille_decide',
      between: 'final_cards', over: 'final_cards'};
    const title = stageNames[stage] ? text(stageNames[stage], {n: (view.trick || 0) + 1}) : text('title');
    let status = '';
    if (over) {
      status = winners.length === 1 ? text('board_wins', {name: name(winners[0])})
        : winners.length > 1 ? text('board_draw') : text('board_finished');
    } else if (active) {
      status = text('your_turn', {player: name(seat)});
    } else if (Number.isInteger(actor)) {
      status = text('board_wait', {name: name(actor)});
    }
    label('phase', title, 18, 12, 27);
    label('turn', status, 18, 46, 22, gold);
    if (Number.isInteger(view.dealer)) {
      label('deal', text('deal_meta', {hand: view.hand, dealer: shortName(view.dealer)}) +
        '  ·  ' + text('threshold'), 18, 74, 17, muted);
    }

    const step = 420 / Math.max(roster.length, 1);
    const column = index => 108 + step * index;
    roster.forEach((_, index) => {
      const x = column(index);
      const emphasis = index === actor && !over ? gold : cream;
      label('seat_' + index, shortName(index), x, 110, 18, emphasis, step - 5);
      if (Number.isInteger(view.scores?.[index])) {
        label('score_' + index, view.alive[index] ? String(view.scores[index])
          : text('kille_out_score', {n: view.scores[index]}), x, 134, 17, emphasis, step - 5);
      }
    });

    // Four public rows keep the evidence for the final-card decision on screen.
    for (let trick = 0; trick < 4; trick++) {
      const y = 166 + trick * 27;
      label('trick_' + trick, text('table_trick', {n: trick + 1}), 18, y, 16, muted, 85);
      roster.forEach((_, index) => {
        const card = view.played?.[index]?.[trick];
        if (isCard(card)) {
          const won = view.leaders?.[trick] === index;
          label('played_' + trick + '_' + index, (won ? '★ ' : '') + face(card),
            column(index), y, 18, won ? gold : cream, step - 5);
        }
      });
    }

    if (stage === 'between' || stage === 'over') {
      label('reveal', text('kille_reveal'), 18, 282, 17, muted, 86);
      label('penalty', text('kille_penalty'), 18, 310, 17, muted, 86);
      roster.forEach((_, index) => {
        const card = view.finals?.[index];
        if (!isCard(card)) return;
        label('final_' + index, face(card), column(index), 282, 18, cream, step - 5);
        label('delta_' + index, text('delta', {n: view.delta[index]}), column(index), 310, 18, gold, step - 5);
      });
      const outcome = {right: 'kille_right', wrong: 'kille_wrong', chicken: 'kille_all_passed', void: 'kille_void'}[view.outcome];
      const lowest = view.delta?.findIndex(points => points === 10);
      if (outcome) label('scoring', text(outcome, {name: shortName(view.outcome === 'chicken' ? lowest : view.declarer)}),
        18, 353, 22, gold);
    } else {
      const prompt = {swap: 'kille_swap_hint', lead: 'kille_lead_hint', guess: 'kille_guess_hint'}[stage];
      const waiting = stage === 'guess' && view.passes > 0 ? text('kille_passes', {n: view.passes}) : '';
      if (prompt && active) label('prompt', text(prompt), 18, 283, 20, gold);
      if (waiting) label('passes', waiting, 18, active ? 311 : 283, 18, muted);
      if (cards.length) label('hand', text('your_hand'), 18, 340, 18, muted);

      const legal = new Map((active ? view.choices || [] : [])
        .filter(action => action.type === 'lead').map(action => [action.card, action]));
      if (selection && tap === 'clear_swap') selected = [];
      if (selection) {
        const chosen = cards.find(card => tap === 'hand_' + card);
        if (chosen !== undefined) {
          if (selected.includes(chosen)) selected = selected.filter(card => card !== chosen);
          else if (selected.length < selection.max) selected = [...selected, chosen];
        }
        label('selected_count', text('selected', {n: selected.length}), 332, 340, 18, muted, 190);
      }
      cards.forEach((card, index) => {
        const position = {x: 270 + (index - (cards.length - 1) / 2) * 103, y: 407};
        const picked = selected.includes(card);
        const canTap = selection ? picked || selected.length < selection.max : legal.has(card);
        if (canTap) {
          scene.pieces.push({id: 'outline_' + card, board: 'table', type: 'outline', position});
        }
        scene.pieces.push({id: 'card_' + card, board: 'table', type: picked ? 'selected' : 'card',
          position, text: face(card), aria_label: description(card)});
        if (!canTap) return;
        const id = 'hand_' + card;
        const action = selection ? (picked ? 'kille_unselect' : 'table_select_card') : 'lead';
        scene.targets.push({id, board: 'table', position, color: '#00000000',
          hit_area: {x: -46, y: -40, width: 92, height: 80},
          aria_label: text(action, {card: description(card)})});
        if (!selection && tap === id) move = legal.get(card);
      });
      if (selection) {
        control('swap_cards', selected.length ? text('exchange', {n: selected.length}) : text('keep_all'),
          {type: 'swap', cards: selected});
        if (selected.length) control('clear_swap', text('clear'));
      }
    }

    const actionLabels = {declare: 'kille_declare', pass: 'table_pass', next: 'next_deal'};
    for (const action of active ? view.choices || [] : []) {
      if (actionLabels[action.type]) control(action.type, text(actionLabels[action.type]), action);
    }
    return {scene, local_state: {selectionKey, selected}, ...(move ? {make_move: move} : {})};
  }
};
