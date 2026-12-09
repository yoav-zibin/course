const SUITS = {S: '♠', H: '♥', D: '♦', C: '♣'};

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, field) => args[field] ?? '');
    const player = seat => {
      const name = state.players[seat]?.name || t('table_player', {n: seat + 1});
      const letters = Array.from(name);
      return letters.length > 14 ? letters.slice(0, 13).join('') + '…' : name;
    };
    const face = value => value[0] + SUITS[value[1]];
    const turn = state.turn_of_player_indices?.[0] ?? view.to_move;
    const seat = state.acting_for_player_index;
    const over = state.status === 'over' || view.phase === 'over';
    const active = state.status === 'ongoing' && !over && !state.replay && turn === seat;
    const selection = active ? view.selection : null;
    const key = [state.move_count, view.deal, view.phase, seat].join(':');
    let picked = selection && previous?.key === key ? previous.picked : [];
    const tapped = event?.type === 'tap' ? event.id : null;
    const choices = active ? view.choices : [];
    const legal = new Set(choices.map(move => move.card));
    const actions = new Map();
    const scene = {pieces: [], targets: [], labels: [], controls: []};
    const gold = '#ffd788';
    const pale = '#fff1dd';
    const quiet = '#e2c8bc';
    const label = (id, text, x, y, size = 19, color = pale, width = 404) => {
      const length = Array.from(text).reduce((sum, char) =>
        sum + (/\p{Script=Han}/u.test(char) ? 1 : 0.62), 0);
      scene.labels.push({id, text, x, y, font_size: Math.min(size, Math.floor(width / Math.max(1, length))), color});
    };
    const control = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      actions.set(id, move);
    };
    const card = (id, value, x, y, {marked = false, muted = false, action = null, scale = 1} = {}) => {
      const position = {x, y};
      const board = 'table';
      if (marked) scene.pieces.push({id: 'halo_' + id, board, type: 'halo', position, actions: []});
      const color = value[1] === 'H' || value[1] === 'D' ? 'red' : 'black';
      const type = (muted ? 'muted_' : '') + color + '_card';
      scene.pieces.push({id, board, type, position, scale, text: face(value), actions: []});
      if (action) {
        const target = 'play_hand_' + view.hand.indexOf(value);
        scene.targets.push({id: target, board, position, color: '#00000000',
          hit_area: {x: -32, y: -40, width: 64, height: 80},
          aria_label: t(action, {card: face(value)})});
      }
    };

    const liveTurn = !over && Number.isInteger(turn);
    const status = over ? (view.winner === -1 ? t('board_draw') : Number.isInteger(view.winner)
      ? t('board_wins', {name: player(view.winner)}) : t('board_finished'))
      : state.replay ? t('julepe_replay')
      : active ? t('your_move', {name: player(seat)})
      : liveTurn ? t('board_wait', {name: player(turn)}) : t('waiting_platform');
    label('status', status, 14, 9, 25, gold);
    label('deal', t('deal_label', {deal: view.deal, deals: view.deals}), 14, 44, 19, pale, 185);
    label('trump', t('julepe_trump', {card: face(view.trump_card), count: view.stock_count}), 210, 44, 19, gold, 208);

    view.scores.forEach((score, i) => {
      const x = 14 + i * 137;
      const current = liveTurn && turn === i;
      label('player_' + i, (current ? '▶ ' : '') + player(i), x, 79, 19, current ? gold : pale, 130);
      label('score_' + i, t('julepe_score', {score}), x, 103, 17, quiet, 130);
      const role = view.defender === i ? 'status_defends' : view.forced[i] ? 'status_forced'
        : view.decisions[i] === 'pass' ? 'status_passed'
        : view.decisions[i] === 'play' ? 'status_plays' : 'status_deciding';
      label('role_' + i, t(role), x, 126, 16, pale, 130);
      if (view.targets[i]) label('progress_' + i,
        t('julepe_progress', {won: view.tricks_won[i], target: view.targets[i]}), x, 148, 16, quiet, 130);
      if (view.dealer === i) label('dealer_' + i, t('dealer_tag'), x, 170, 16, gold, 130);
    });

    if (view.phase === 'play') {
      label('trick_number', t('julepe_trick', {number: view.trick_number + 1}), 14, 203, 19, gold, 125);
      label('lead', t('julepe_leader', {name: player(view.trick.leader)}), 151, 203, 19, pale, 264);
      view.trick.cards.forEach(({card: value, player: playedBy}, i) => {
        const x = 75 + i * 137;
        card('face_' + value, value, x, 260, {scale: 0.83});
        label('played_' + i, player(playedBy), x - 61, 297, 16, pale, 130);
      });
    }
    if (view.last_trick) {
      const last = view.last_trick;
      const y = view.phase === 'play' ? 326 : 203;
      label('last_trick', t('last_trick', {name: player(last.winner)}), 14, y, 18, gold, 280);
      label('last_cards', last.cards.map(play => face(play.card)).join(' · '), 302, y, 18, pale, 114);
    }

    const result = view.last_deal;
    if (result && view.phase !== 'play') {
      label('result', t('deal_result_title', {deal: result.deal}), 14, 233, 19, gold);
      if (result.void) label('void', t('deal_void'), 14, 262, 17, quiet);
      else result.deltas.forEach((delta, i) => {
        const x = 14 + i * 137;
        label('deal_tricks_' + i, t('julepe_taken', {tricks: result.tricks_won[i]}), x, 258, 16, quiet, 130);
        label('deal_cards_' + i, t('julepe_card_points', {points: result.captured_points[i]}), x, 279, 16, quiet, 130);
        label('deal_delta_' + i, t('julepe_delta', {delta: delta > 0 ? '+' + delta : delta}), x, 300, 17, pale, 130);
      });
    }

    const handTap = tapped && /^play_hand_(\d+)$/.exec(tapped);
    if (selection && handTap) {
      const value = view.hand[Number(handTap[1])];
      if (view.hand.includes(value)) {
        if (picked.includes(value)) picked = picked.filter(card => card !== value);
        else if (picked.length < selection.max) picked = [...picked, value];
      }
    }
    if (active) {
      if (view.phase === 'decide') {
        const forced = seat === view.dealer && view.decisions.filter(decision => decision === 'play').length === 1;
        const goal = seat === view.dealer && !forced && view.trump_card[0] === 'A' ? 3 : 2;
        label('prompt', t(forced ? 'julepe_forced_prompt' : 'julepe_decide'), 14, 356, 21, gold);
        label('goal', t('julepe_goal', {count: goal}), 14, 384, 18, quiet);
        for (const move of choices) {
          if (move.play) control('play', t('play_button'), move);
          if (move.pass && !forced) control('pass', t('pass_button'), move);
        }
      } else if (selection) {
        const defending = view.defender === seat;
        const dealing = view.dealer === seat;
        const count = picked.length;
        const draws = defending ? 0 : dealing ? Math.max(0, count - 1) : count;
        const prompt = defending ? 'julepe_defend' : dealing ? 'julepe_dealer_discard' : 'julepe_exchange';
        label('prompt', t(prompt), 14, 356, 21, gold);
        label('selection', t('julepe_selected', {count, draws}), 14, 384, 18, quiet);
        if (count >= selection.min) {
          const action = draws ? 'julepe_draw' : count ? 'julepe_discard' : 'julepe_keep';
          control('stage_submit', t(action, {count: draws}), {discard: picked});
        }
      } else if (view.phase === 'play') {
        const lead = view.trick.cards[0]?.card[1];
        const trumps = view.hand.filter(value => value[1] === view.trump);
        const followers = view.hand.filter(value => value[1] === lead);
        const eligible = followers.length ? followers : trumps;
        const mustBeat = eligible.some(value => !legal.has(value));
        const prompt = !lead ? 'julepe_lead' : followers.length ? (mustBeat ? 'julepe_beat' : 'julepe_follow')
          : trumps.length ? (mustBeat ? 'julepe_overtrump' : 'julepe_use_trump') : 'julepe_any';
        label('prompt', t(prompt, {suit: SUITS[lead]}), 14, 371, 20, gold);
      }
    }
    if (view.hand.length && !over) {
      label('hand', t('hand_label'), 14, 415, 17, quiet);
      view.hand.forEach((value, i) => {
        const canPlay = legal.has(value);
        const selected = picked.includes(value);
        const canSelect = selection && (selected || picked.length < selection.max);
        const id = 'face_' + value;
        const action = canPlay ? 'play_card' : canSelect ? (selected ? 'julepe_unselect' : 'table_select_card') : null;
        card(id, value, 216 + (i - (view.hand.length - 1) / 2) * 68, selected ? 478 : 490, {
          marked: canPlay || selected,
          muted: active && ((view.phase === 'play' && !canPlay) || (selection && !canSelect)),
          action
        });
        if (canPlay) actions.set('play_hand_' + i, {card: value});
      });
    }
    const move = actions.get(tapped);
    return {scene, local_state: {key, picked, page: 0}, ...(move ? {make_move: move} : {})};
  }
};
