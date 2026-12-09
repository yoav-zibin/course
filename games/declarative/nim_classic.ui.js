const gameUI = {
  reduce(message, previous) {
    const tapped = message.type === 'ui_event' && message.event?.type === 'tap';
    const state = message.type === 'ui_event' ? message.state_changed : message;
    const view = state.view || state.state;
    const strings = {...SOURCE_STRINGS, ...state.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, field) => String(values[field]));
    const playing = state.status === 'ongoing' && view.winner === null;
    const active = playing && !state.replay && state.acting_for_player_index === view.seat
      && state.turn_of_player_indices?.includes(view.seat);
    const name = seat => {
      const player = state.players?.[seat];
      const chars = Array.from(player?.name || player?.display_name || String(seat + 1));
      return chars.length > 20 ? chars.slice(0, 19).join('') + '…' : chars.join('');
    };

    let selected = null;
    if (active && previous?.moveCount === state.move_count && previous?.seat === view.seat
        && view.piles[previous.selected] > 0) {
      selected = previous.selected;
    }
    const click = tapped ? message.event.id : '';
    if (active && /^pile_[0-2]$/.test(click)) {
      const pile = Number(click.slice(5));
      if (view.piles[pile] > 0) selected = pile;
    }

    const scene = {pieces: []};
    const piece = (id, type, x, y, extra = {}) => {
      scene.pieces.push({id, type, board: 'surface', position: {x, y}, actions: [], ...extra});
    };
    const status = view.winner !== null
      ? t('winner', {name: name(view.winner)})
      : playing ? t('turn', {name: name(view.seat)}) : t('finished');
    piece('status', playing ? 'turn_banner' : 'result_banner', 200, 29, {text: status});
    const last = view.last;
    piece('feedback', 'feedback_text', 200, 68, {
      text: last ? t('last_move', {name: name(last.seat), pile: last.pile + 1, n: last.take}) : t('hint')
    });

    view.piles.forEach((count, pile) => {
      const y = 120 + pile * 65;
      const available = active && count > 0;
      const chosen = selected === pile;
      const lastPile = last?.pile === pile;
      const type = chosen ? 'pile_selected' : available ? 'pile_available' : 'pile_idle';
      piece('pile_' + pile, type, 200, y, {
        actions: available ? ['tap'] : [],
        selected: chosen,
        aria_label: t('pile_count', {pile: pile + 1, n: count})
      });
      piece('pile_name_' + pile, 'pile_text', 70, y - 11, {text: t('pile', {pile: pile + 1})});
      piece('pile_total_' + pile, 'count_text', 70, y + 12, {text: String(count)});
      for (let stone = 0; stone < count; stone++) {
        piece('stone_' + pile + '_' + stone, 'nim_gem', 136 + stone * 36, y);
      }
      if (lastPile) {
        for (let stone = count; stone < count + last.take; stone++) {
          piece('removed_' + pile + '_' + stone, 'removed_stone', 136 + stone * 36, y);
        }
      }
    });

    if (active) {
      piece('prompt', 'prompt_text', 200, 289, {
        text: selected === null ? t('choose_pile') : t('choose_amount', {pile: selected + 1})
      });
    }
    if (selected !== null) {
      const count = view.piles[selected];
      for (let take = 1; take <= count; take++) {
        const row = Math.floor((take - 1) / 4);
        const columns = Math.min(4, count - row * 4);
        const x = 200 + (((take - 1) % 4) - (columns - 1) / 2) * 94;
        piece('take_' + take, 'take_button', x, 333 + row * 59, {
          text: String(take),
          aria_label: t('take_from', {n: take, pile: selected + 1}),
          actions: ['tap']
        });
      }
    }

    const result = {scene, local_state: {moveCount: state.move_count, seat: view.seat, selected}};
    if (selected !== null && /^take_[1-7]$/.test(click)) {
      const take = Number(click.slice(5));
      if (take <= view.piles[selected]) result.make_move = {pile: selected, take};
    }
    return result;
  }
};
