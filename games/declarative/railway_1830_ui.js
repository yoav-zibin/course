const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const over = v.over || state.status === 'over';
    const turn = state.turn_of_player_indices?.[0];
    const actor = state.acting_for_player_index;
    const active = state.status === 'ongoing' && !over && !state.replay && actor != null && actor === turn;
    const names = state.players.map(player => {
      const chars = Array.from(player.name);
      return chars.length > 12 ? chars.slice(0, 11).join('') + '…' : player.name;
    });
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, arg) => args[arg] ?? '');
    const companies = BOARD.companies.map(key => t(key));
    const cities = BOARD.nodes.map(key => t(key));
    const company = v.opQueue[0];
    const options = active ? v.board_options : [];
    const scene = {pieces: [], labels: [], paths: [], controls: []};
    const moves = new Map();
    const gold = '#F7D382';
    const paper = '#FFF4DF';

    function label(id, text, x, y, font_size = 17, color = paper) {
      scene.labels.push({id, text, x, y, font_size, color});
    }
    function piece(id, type, x, y, text, aria_label, move) {
      scene.pieces.push({id, type, text, aria_label, board: 'main', position: {x, y},
        actions: move ? ['tap'] : []});
      if (move) moves.set(id, move);
    }
    function control(id, key, args, move) {
      scene.controls.push({id, kind: 'button', label: t(key, args)});
      moves.set(id, move);
    }
    function linkName(index) {
      const [a, b] = BOARD.edges[index];
      return t('link_label', {cityA: cities[a], cityB: cities[b]});
    }

    const status = over
      ? v.winners.length === 1 ? t('wins', {name: names[v.winners[0]]}) : t('tie')
      : active ? t('your_move', {name: names[turn]}) : t('waiting_for', {names: names[turn]});
    label('status', status, 16, 13, 25, gold);
    label('phase', over ? t('final_caption') :
      t(v.phase === 'stock' ? 'phase_stock' : 'phase_operate',
        {round: v.round, company: companies[company]}), 16, 46, 17);

    const last = v.lastMove;
    if (last) {
      const args = {name: names[last.seat], company: companies[last.company], price: v.prices[last.company]};
      if (last.action === 'lay') args.link = linkName(last.link);
      label('feedback', t(last.founded ? 'last_found' : 'last_' + last.action, args), 16, 74);
      if (last.dividend != null) {
        label('dividend_feedback', t('dividend_caption', {amount: last.dividend}), 16, 96, 16);
      }
    }

    const legalLinks = new Map(options.filter(move => move.action === 'lay').map(move => [move.link, move]));
    if (active && v.phase === 'operate') {
      label('operating_help', t(legalLinks.size ? 'build_help' : 'run_help',
        {amount: v.dividends[company]}), 16, 127, 17, gold);
    } else {
      label('map_heading', t('map_label'), 16, 127, 17, gold);
    }

    BOARD.edges.forEach(([a, b], link) => {
      const [x1, y1] = BOARD.coords[a], [x2, y2] = BOARD.coords[b];
      const owner = v.links[link], move = legalLinks.get(link);
      const points = [{x: x1, y: y1}, {x: x2, y: y2}];
      if (last?.action === 'lay' && last.link === link) {
        scene.paths.push({id: 'latest_route', points, color: paper, width: 13});
      }
      scene.paths.push({id: 'route_' + link, points, color: owner >= 0 ? BOARD.colors[owner] :
        move ? gold : '#839590', width: owner >= 0 ? 7 : move ? 5 : 3});
      if (move) {
        piece('lay_' + link, 'build', (x1 + x2) / 2, (y1 + y2) / 2, '+',
          t('lay_button', {link: linkName(link), cost: BOARD.linkCost}), move);
      } else if (owner >= 0) {
        piece('owner_' + link, 'rail_' + owner, (x1 + x2) / 2, (y1 + y2) / 2,
          companies[owner], t('link_owned', {link: linkName(link), company: companies[owner]}));
      }
    });
    BOARD.coords.forEach(([x, y], city) => {
      const [labelX, labelY] = BOARD.cityLabels[city];
      piece('city_' + city, 'station', x, y);
      label('city_name_' + city, cities[city], labelX, labelY, 16);
    });

    label('market', t('companies_label'), 16, 441, 18, gold);
    label('price', t('price_caption'), 100, 443, 15);
    label('treasury', t('treasury_caption'), 169, 443, 15);
    label('yield', t('yield_caption'), 260, 443, 15);
    label('president', t('president_caption'), 349, 443, 15);
    companies.forEach((companyName, index) => {
      const y = 475 + 25 * index;
      const founded = v.treasury[index] >= 0;
      piece('company_' + index, 'rail_' + index, 42, y + 7, companyName);
      label('price_' + index, '$' + v.prices[index], 101, y, 17);
      label('treasury_' + index, founded ? '$' + v.treasury[index] : '–', 175, y, 17);
      label('yield_' + index, founded ? '$' + v.dividends[index] : '–', 267, y, 17);
      label('president_' + index, founded ? '#' + (v.presidents[index] + 1) : '–', 359, y, 17);
    });

    label('players', t('players_label'), 16, 583, 18, gold);
    label('cash', t('cash_caption'), 160, 585, 15);
    label('wealth', t('wealth_caption'), 225, 585, 15);
    companies.forEach((name, index) => label('holding_' + index, name, 297 + index * 36, 585, 15, BOARD.colors[index]));
    names.forEach((name, seat) => {
      const y = 611 + seat * 24;
      const color = (over ? v.winners.includes(seat) : seat === turn) ? gold : paper;
      label('player_' + seat, '#' + (seat + 1) + ' ' + name, 16, y, 17, color);
      label('cash_' + seat, '$' + v.cash[seat], 159, y, 17, color);
      label('wealth_' + seat, '$' + v.wealth[seat], 223, y, 17, color);
      v.shares[seat].forEach((count, index) => label('holding_' + seat + '_' + index,
        String(count), 306 + index * 36, y, 17, color));
    });

    for (const move of options) {
      if (move.action === 'buy') {
        control('buy_' + move.company, 'buy_button',
          {company: companies[move.company], price: v.prices[move.company]}, move);
      } else if (move.action !== 'lay') {
        control(move.action, move.action + '_button', {}, move);
      }
    }
    const move = event?.type === 'tap' ? moves.get(event.id) : null;
    return move ? {scene, make_move: move} : {scene};
  },
};
