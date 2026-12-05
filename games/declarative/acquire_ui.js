const CHAINS = ['tower', 'luxor', 'worldwide', 'festival'];
const MARKS = ['●', '◆', '▲', '■'];
const coord = tile => 'ABCDEF'[tile % 6] + (Math.floor(tile / 6) + 1);
const boardPoint = tile => ({x: 72 + tile % 6 * 48, y: 103 + Math.floor(tile / 6) * 48});

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    if (!view) return {scene};

    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const name = seat => {
      const player = state.players[seat]?.name || t('player_label', {seat: seat + 1});
      const letters = Array.from(player);
      return letters.length > 16 ? letters.slice(0, 15).join('') + '…' : player;
    };
    const chainName = chain => t('chain_' + CHAINS[chain]);
    const label = (id, text, x, y, font_size, color = '#f6ead6') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    const piece = (id, type, position, text, aria_label, selected = false) => {
      scene.pieces.push({id, type, board: 'main', position, text, aria_label, selected, actions: []});
    };
    const target = (id, position, aria_label, color) => {
      scene.targets.push({id, board: 'main', position, aria_label, color,
        hit_area: {x: -22, y: -22, width: 44, height: 44}});
    };
    const control = (id, text) => scene.controls.push({id, label: text, kind: 'button'});

    const won = view.winners.length > 0;
    const over = state.status === 'over' || view.over;
    const active = state.status === 'ongoing' && !over && !state.replay &&
      state.acting_for_player_index === view.seat && view.choices.length > 0;
    const placing = active && view.phase === 'place';
    const buying = active && view.phase === 'buy';
    const event = message.event?.type === 'tap' ? message.event.id : '';
    const key = state.move_count + ':' + view.seat;
    const destinations = new Map();
    if (placing) {
      for (const choice of view.choices) {
        if (!destinations.has(choice.tile)) destinations.set(choice.tile, []);
        destinations.get(choice.tile).push(choice);
      }
    }

    let pending = placing && key === previous?.key && destinations.has(previous.pending)
      ? previous.pending : null;
    let makeMove;
    if (placing) {
      if (event === 'clear') pending = null;
      const selected = /^(?:board|hand)_(\d+)$/.exec(event);
      if (selected && destinations.has(Number(selected[1]))) {
        const tile = Number(selected[1]);
        const choices = destinations.get(tile);
        if (choices[0].chain === null) makeMove = choices[0];
        else pending = tile;
      } else if (pending !== null) {
        makeMove = destinations.get(pending).find(choice => event === 'found_' + choice.chain);
      }
    } else if (buying) {
      makeMove = view.choices.find(choice => event === (choice.action === 'pass' ? 'pass' : 'buy_' + choice.chain));
    }

    const status = over
      ? view.winners.length === 1 ? t('wins', {name: name(view.winners[0])}) : t(won ? 'tie' : 'over')
      : state.replay ? t('review_turn', {name: name(view.seat)})
      : t(active ? 'your_move' : 'waiting_for', {name: name(view.seat)});
    label('status', status, 16, 8, 23, '#ffe5a6');

    let hint = '';
    if (over && view.over) {
      hint = t(view.sizes.some(size => size >= 11) ? 'end_size' : 'end_bag');
    } else if (placing) {
      hint = pending === null ? t('place_direct') : t('choose_chain', {tile: coord(pending)});
    } else if (buying) {
      hint = view.choices.length > 1 ? t('buy_remaining', {count: 3 - view.bought}) : t('buy_unavailable');
    } else if (!over) {
      hint = t(view.phase === 'place' ? 'place_phase' : 'buy_phase');
    }
    if (hint) label('phase', hint, 16, 37, 16);

    const last = view.lastMove;
    if (last && state.last_move_player_index != null) {
      const args = {name: name(state.last_move_player_index)};
      if (last.tile != null) args.tile = coord(last.tile);
      if (last.chain != null) args.chain = chainName(last.chain);
      label('last_move', t('last_' + last.kind, args), 16, 59, 14, '#d8e7df');
    }

    view.board.forEach((chain, tile) => {
      const position = boardPoint(tile);
      const legal = destinations.has(tile);
      const selected = pending === tile || last?.tile === tile;
      const aria = chain === -1 ? t('cell_empty', {cell: coord(tile)})
        : chain === -2 ? t('cell_lone', {cell: coord(tile)})
        : t('cell_chain', {chain: chainName(chain), cell: coord(tile)});
      const type = chain >= 0 ? 'chain_' + chain : chain === -2 ? 'lone' : legal ? 'legal' : 'field';
      piece(chain === -1 ? 'cell_' + tile : 'tile_' + tile, type, position,
        chain >= 0 ? MARKS[chain] : coord(tile), aria, selected);
      if (legal) target('board_' + tile, position, t('place_tile', {tile: coord(tile)}), '#ffdd7760');
    });

    if (!over && view.hand?.length) {
      label('hand', t('hand_label'), 16, 369, 15);
      [...view.hand].sort((a, b) => a - b).forEach((tile, index) => {
        const pos = {x: 47 + index * 57, y: 412};
        const legal = destinations.has(tile);
        piece('tile_' + tile, legal ? 'hand_legal' : 'lone', pos, coord(tile),
          t('tile_label', {tile: coord(tile)}), pending === tile);
        if (legal) target('hand_' + tile, pos, t('place_tile', {tile: coord(tile)}), '#ffdd7760');
      });
    }
    label('bag', t('bag_line', {count: view.bagCount}), 196, 369, 15, '#d8e7df');

    label('market', t('market_header'), 16, 443, 15, '#ffe5a6');
    CHAINS.forEach((_, chain) => {
      const x = 16 + chain * 91;
      const tint = ['#f0c584', '#95d5d6', '#f0aeb7', '#d0bef2'][chain];
      label('chain_' + chain, MARKS[chain] + ' ' + chainName(chain), x, 467, 14, tint);
      label('quote_' + chain, view.sizes[chain] ?
        t('chain_quote', {size: view.sizes[chain], price: view.prices[chain], left: 25 - view.issued[chain]}) : '—',
        x, 488, 13);
    });

    label('funds', t(over ? 'final_header' : 'funds_header'), 16, 515, 15, '#ffe5a6');
    view.cash.forEach((cash, seat) => {
      const x = 16 + seat % 2 * 188;
      const y = 538 + Math.floor(seat / 2) * 40;
      const mark = view.winners.includes(seat) || !over && view.seat === seat;
      label('player_' + seat, (mark ? '› ' : '') + name(seat), x, y, 15, mark ? '#ffe5a6' : '#f6ead6');
      label('funds_' + seat, t(over ? 'final_amount' : 'funds_amount', {cash, wealth: view.wealth[seat]}),
        x, y + 18, 13);
      if (!over) {
        const holdings = view.shares[seat].flatMap((count, chain) => count ? [MARKS[chain] + count] : []);
        label('shares_' + seat, holdings.join('  ') || '—', x + 88, y + 18, 12, '#d8e7df');
      }
    });

    if (pending !== null) {
      for (const choice of destinations.get(pending)) {
        control('found_' + choice.chain, t('found_button', {chain: chainName(choice.chain)}));
      }
      control('clear', t('clear'));
    }
    if (buying) {
      for (const choice of view.choices) {
        if (choice.action === 'pass') control('pass', t('end_turn'));
        else control('buy_' + choice.chain, t('buy_button', {
          chain: chainName(choice.chain), price: view.prices[choice.chain],
        }));
      }
    }
    return {scene, local_state: {key, pending}, ...(makeMove ? {make_move: makeMove} : {})};
  },
};
