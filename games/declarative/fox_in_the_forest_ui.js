const SUITS = {B: 'suit_bells', K: 'suit_keys', M: 'suit_moons'};

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const player = seat => {
      const name = state.players[seat]?.name || t('table_player', {n: seat + 1});
      const letters = Array.from(name);
      return letters.length > 14 ? letters.slice(0, 13).join('') + '…' : name;
    };
    const suit = value => t(SUITS[value.slice(-1)]);
    const cardName = value => t('fox_card_name', {rank: value.slice(0, -1), suit: suit(value)});
    const turn = state.turn_of_player_indices?.[0] ?? view.to_move;
    const over = state.status === 'over' || view.phase === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay &&
      state.acting_for_player_index === turn;
    const choices = active ? view.choices || [] : [];
    const legal = new Map(choices.filter(move => move.fox_swap !== null)
      .map(move => [move.card ?? move.fox_swap ?? move.discard, move]));
    const actions = new Map();
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const label = (id, text, x, y, size = 19, color = '#ecf0df', width = 410) => {
      const units = Array.from(text).reduce((sum, char) => sum + (/\p{Script=Han}/u.test(char) ? 1 : 0.63), 0);
      scene.labels.push({id, text, x, y, font_size: Math.min(size, Math.floor(width / Math.max(1, units))), color});
    };
    const card = (id, value, x, y, move) => {
      const position = {x, y};
      const board = 'table';
      if (move) {
        scene.pieces.push({id: 'ring_' + id, board, type: 'available', position, actions: []});
        const key = view.phase === 'fox' ? 'swap_card' : view.phase === 'wood' ? 'discard_card' : 'play_card';
        scene.targets.push({id, board, position, color: '#00000000',
          hit_area: {x: -28, y: -33, width: 56, height: 66},
          aria_label: t(key, {card: cardName(value)})});
        actions.set(id, move);
      }
      const type = (id.startsWith('hand_') && active && !move ? 'muted_' : '') + value.slice(-1);
      scene.pieces.push({id: 'face_' + value, board, type, position, text: value, actions: []});
    };

    const gold = '#ffd788';
    const quiet = '#c6dacd';
    const status = over ? view.winner === -1 ? t('board_draw')
      : Number.isInteger(view.winner) ? t('board_wins', {name: player(view.winner)}) : t('board_finished')
      : active ? t('board_turn') : t('board_wait', {name: player(turn)});
    label('status', status, 14, 10, 27, gold);
    label('round', t('round', {round: view.round}), 14, 49, 19, quiet, 188);
    if (!over) label('trick_number', t('fox_trick_progress', {n: view.trick_number + 1}), 230, 49, 19, quiet, 195);
    view.scores.forEach((points, seat) => {
      const x = 14 + seat * 216;
      label('player_' + seat, (!over && turn === seat ? '▶ ' : '') + player(seat), x, 80, 22,
        !over && turn === seat ? gold : '#ecf0df', 195);
      label('score_' + seat, t('fox_scores', {points, tricks: view.tricks[seat]}), x, 110, 17, quiet, 195);
    });

    label('trump', t('trump', {suit: suit(view.decree)}), 14, 151, 19, gold, 200);
    label('current', t('fox_current'), 230, 151, 19, gold, 195);
    card('decree', view.decree, 43, 213);
    label('decree', t('decree', {card: view.decree}), 80, 193, 17, quiet, 133);
    label('deck', t('deck_count', {count: view.deck_count}), 80, 220, 16, quiet, 133);
    const current = view.trick.cards;
    current.forEach(({card: value, player: seat}, index) => {
      const x = 258 + index * 106;
      card('current_' + index, value, x, 213);
      label('played_' + index, player(seat), x - 27, 248, 15, quiet, 100);
    });
    if (!current.length && !over) label('no_lead', t('fox_no_lead'), 230, 198, 17, quiet, 195);

    if (view.last_trick) {
      const last = view.last_trick;
      const cards = last.cards.map(play => play.card);
      label('last_trick', t('last_trick', {winner: player(last.winner), first: cards[0], second: cards[1]}),
        14, 279, 18, quiet);
    }
    if (view.trick_number === 0 && view.round_result) {
      const [first, second] = view.round_result;
      label('round_result', t('fox_round_result', {first, second}), 14, 306, 18, gold);
    }
    if (over && Number.isInteger(view.winner) && view.winner >= 0 && view.scores[0] === view.scores[1]) {
      label('tie_break', t('fox_tiebreak'), 14, 306, 18, gold);
    }

    const [lead] = current;
    if (active) {
      let prompt = 'fox_lead';
      let args;
      if (view.phase === 'fox') prompt = 'fox_swap_prompt';
      else if (view.phase === 'wood') prompt = 'fox_wood_prompt';
      else if (lead) {
        const canFollow = view.hand.some(value => value.slice(-1) === lead.card.slice(-1));
        prompt = !canFollow ? 'fox_void' : lead.card.slice(0, -1) === '11' ? 'fox_monarch' : 'fox_follow';
        args = {suit: suit(lead.card)};
      }
      label('prompt', t(prompt, args), 14, 336, 21, gold);
    }
    if (view.hand.length) label('hand', t('hand_label') + ' · ' + view.hand.length, 14, 368, 18, quiet);
    const other = 1 - state.my_player_index;
    if (state.my_player_index != null) {
      label('opponent', t('opponent_cards', {count: view.hand_counts[other]}), 230, 368, 17, quiet, 195);
    }
    view.hand.forEach((value, index) => {
      card('hand_' + value, value, 42 + index % 7 * 59, 434 + Math.floor(index / 7) * 71, legal.get(value));
    });
    const keep = choices.find(move => move.fox_swap === null);
    if (keep) {
      scene.controls.push({id: 'keep_decree', label: t('keep_decree'), kind: 'button'});
      actions.set('keep_decree', keep);
    }

    const move = event?.type === 'tap' ? actions.get(event.id) : undefined;
    return {scene, ...(move ? {make_move: move} : {})};
  }
};
