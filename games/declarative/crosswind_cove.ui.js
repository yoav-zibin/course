const ccIsland = at => ({x: CC_MAP[at][0], y: CC_MAP[at][1]});
const ccShip = (seat, at) => {
  const {x, y} = ccIsland(at);
  return {x: x + (seat % 2 ? 34 : -34), y: y + (seat < 2 ? 32 : -32)};
};
const ccMoveId = move => Object.entries(move).map(([key, value]) => key + '_' + value).join('_');
const CC_RESOURCES = ['timber', 'canvas', 'spice'];

const gameUI = {
  reduce(message) {
    const m = message.type === 'ui_event' ? message.state_changed : message;
    const event = message.type === 'ui_event' ? message.event : null;
    const state = m.view ?? m.state;
    const strings = {...SOURCE_STRINGS, ...m.strings};
    const t = (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
    const seat = state.ply % state.positions.length;
    const ongoing = m.status === 'ongoing' && !state.winners;
    const active = ongoing && !m.replay && m.acting_for_player_index === seat;
    const legal = active ? ccLegal(state) : [];
    const sails = legal.filter(move => move.action === 'sail');
    const fullName = i => m.players?.[i]?.name || t('crew', {n: i + 1});
    const name = i => {
      const chars = Array.from(fullName(i));
      return chars.length <= 12 ? fullName(i) : chars.slice(0, 11).join('') + '…';
    };
    const island = at => at === CC_HARBOR ? t('harbor') :
      t('island', {n: at + 1, cargo: t(CC_RESOURCES[CC_SUPPLY[at]])});
    const shipId = i => 'ship_' + i;
    const status = state.winners?.length > 1 ? t('tie') :
      state.winners ? t('winner', {name: name(state.winners[0])}) :
      m.status === 'over' ? t('ended') :
      m.replay ? t('history') :
      t('waiting', {name: name(seat)});
    const last = state.last;
    let feedback = active ? t('choose_action') : '';
    if (last?.move) {
      const {move} = last;
      const actor = name(last.seat);
      if (move.action === 'sail') {
        feedback = move.target === CC_HARBOR ? t('last_harbor', {name: actor}) : t('last_sail', {
          name: actor, n: move.target + 1, cargo: t(CC_RESOURCES[CC_SUPPLY[move.target]]),
        });
      } else if (move.action === 'trade') {
        feedback = t('last_trade', {name: actor, give: t(CC_RESOURCES[move.give]), take: t(CC_RESOURCES[move.take])});
      } else {
        feedback = t('last_' + move.action, {name: actor});
      }
    }
    const labels = [
      {id: 'status', text: status, x: 22, y: 18, color: ongoing && !m.replay ? CC_COLORS[seat] : '#f9edd5', font_size: 29},
      {id: 'round', text: t('round', {n: Math.min(CC_ROUNDS, Math.floor(state.ply / state.positions.length) + 1)}),
        x: 22, y: 55, color: '#b6d5d0', font_size: 23},
    ];
    if (feedback) labels.push({id: 'last_action', text: feedback, x: 22, y: 452, color: '#f9edd5',
      font_size: Math.min(23, 730 / Math.max(1, Array.from(feedback).length))});
    const pieces = [];
    const targets = sails.map(move => ({
      id: ccMoveId(move), board: 'chart', position: ccIsland(move.target), asset: 'destination',
      hit_area: {x: -37, y: -37, width: 74, height: 74},
      aria_label: t('sail_to', {island: island(move.target)}),
    }));
    const controls = legal.filter(move => move.action !== 'sail').map(move => ({
      id: ccMoveId(move), kind: 'button',
      label: move.action === 'trade' ? t('trade', {
        give: t(CC_RESOURCES[move.give]), take: t(CC_RESOURCES[move.take]),
      }) : t(move.action),
    }));
    state.hideouts.forEach((owner, at) => {
      if (owner < 0) return;
      const {x, y} = ccIsland(at);
      pieces.push({id: 'hideout_' + at, board: 'chart', type: 'hideout_' + owner, actions: [],
        position: {x, y: y - 32}, aria_label: t('hideout_at', {name: fullName(owner), island: island(at)})});
    });
    state.positions.forEach((at, i) => {
      const canSail = i === seat && sails.length > 0;
      const onTurn = ongoing && !m.replay && i === seat;
      const position = ccShip(i, at);
      if (onTurn) pieces.push({id: 'active_ship', board: 'chart', type: 'active_ship', position, actions: []});
      pieces.push({id: shipId(i), board: 'chart', type: 'ship_' + i, position,
        aria_label: t('ship_at', {name: fullName(i), island: island(at)}),
        actions: canSail ? ['move'] : [], ...(canSail && {move_targets: sails.map(ccMoveId)})});
      const x = 22 + i % 2 * 240;
      const y = 492 + Math.floor(i / 2) * 68;
      const color = CC_COLORS[i];
      const winning = state.winners?.includes(i);
      labels.push({
        id: 'crew_' + i, text: (winning ? '★ ' : onTurn ? '▸ ' : '') + name(i), x, y, color, font_size: 21,
      }, {
        id: 'points_' + i, text: t('points', {n: ccScore(state, i)}) + (state.rigged[i] ? ' ⛵' : ''),
        x: x + 157, y, color, font_size: 20,
      });
      state.cargo[i].forEach((amount, j) => {
        const resource = CC_RESOURCES[j];
        pieces.push({id: resource + '_' + i, type: resource, board: 'chart',
          position: {x: x + 16 + j * 70, y: y + 42}, actions: [],
          aria_label: t('cargo_count', {name: fullName(i), cargo: t(resource), n: amount})});
        labels.push({id: 'amount_' + i + '_' + j, text: String(amount),
          x: x + 34 + j * 70, y: y + 30, color: '#f9edd5', font_size: 24});
      });
    });
    const tapped = event?.type === 'tap' ? legal : [];
    const dropped = event?.type === 'drop' && event.piece_id === shipId(seat) ? sails : [];
    const make_move = tapped.concat(dropped).find(move =>
      ccMoveId(move) === (event.type === 'tap' ? event.id : event.target_id));
    return {scene: {pieces, targets, labels, controls}, ...(make_move && {make_move})};
  },

  getLastMoveAnimations(state) {
    if (state.last?.move?.action !== 'sail') return [];
    const {seat, from} = state.last;
    return [{piece_id: 'ship_' + seat, duration_ms: 450,
      path: [from, state.positions[seat]].map(at => ({board: 'chart', position: ccShip(seat, at)}))}];
  },
};
