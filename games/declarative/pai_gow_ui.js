const DICE = '⚀⚁⚂⚃⚄⚅';
const CREAM = '#fff0d7';
const GOLD = '#efce8b';

const highTiles = (hand, low) => [...hand].filter(tile => !low.includes(tile)).join('');
const face = tile => BOARD.faces[tile].join('·');
const faces = hand => [...hand].map(face).join('  ');

function drawHand(scene, id, tiles, low, x, y) {
  const ordered = low ? low + highTiles(tiles, low) : tiles;
  [...ordered].forEach((tile, index) => {
    const gap = low && index >= 2 ? 8 : 0;
    scene.pieces.push({
      id: id + '_' + index,
      type: low.includes(tile) ? 'low' : 'domino',
      text: face(tile),
      board: 'main',
      position: {x: x + 20 + index * 43 + gap, y},
      actions: [],
    });
  });
}

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const over = v.phase === 'over';
    const active = state.status === 'ongoing' && !state.replay && state.acting_for_player_index === v.seat;
    const words = {...WORDS, ...state.strings};
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => Array.from(player.name).slice(0, 13).join(''));
    const scene = {pieces: [], labels: [], controls: []};
    const label = (id, text, x, y, font_size, color = CREAM) =>
      scene.labels.push({id, text, x, y, font_size, color});
    const phase = t('p_' + v.phase);
    const heading = over ? phase : t('status', {player: active ? t('your_turn') : names[v.seat], phase});
    label('title', t('title'), 14, 10, 29);
    label('status', heading, 14, 46, 17, GOLD);
    label('context', over ? t('house') : t('goal'), 14, 71, 15);

    const result = v.results[v.mine];
    if (over) {
      label('bank_low', t('low'), 14, 96, 14);
      label('bank_high', t('high'), 108, 96, 14);
      drawHand(scene, 'bank', v.bank, v.bankLow, 14, 143);
    }

    if (result && result.outcome !== 'conceded') {
      label('player_hand', t('hand'), 207, 71, 15);
      label('player_low', t('low'), 207, 96, 14);
      label('player_high', t('high'), 301, 96, 14);
      drawHand(scene, 'own', v.ownHand, v.ownLow, 207, 143);
      label('comparisons', t('comparisons', {
        low: t(result.lowWin ? 'yes' : 'no'),
        high: t(result.highWin ? 'yes' : 'no'),
      }), 14, 177, 15, GOLD);
    } else if (!over && v.ownHand && v.conceded[v.mine] !== '1') {
      if (v.ownLow) {
        label('own_low', t('low'), 14, 96, 14);
        label('own_high', t('high'), 108, 96, 14);
      } else {
        label('player_hand', t('hand'), 14, 96, 14);
      }
      drawHand(scene, 'own', v.ownHand, v.ownLow, 14, 143);
    }

    if (result) {
      const net = result.net > 0 ? '+' + result.net : result.net;
      label('settlement', t('settlement', {net, fee: result.commission}), 14, 199, 15, GOLD);
    } else if (v.dice.length) {
      label('dice', t('deal', {
        dice: v.dice.map(value => DICE[value - 1]).join(' '),
        box: v.firstBox + 1,
        n: v.retrievedCount,
      }), 14, 199, 14);
    }

    const ledgerTop = over || v.phase === 'set' ? 224 : 103;
    const rowHeight = over ? 56 : 49;
    for (const [i, wager] of v.wagers.entries()) {
      const x = 14 + (i % 2) * 193;
      const y = ledgerTop + Math.floor(i / 2) * rowHeight;
      const settled = v.results[i];
      const conceded = v.conceded[i] === '1';
      const isActor = !over && i === v.seat;
      label('name_' + i, names[i], x, y, 16, isActor || i === v.mine ? GOLD : CREAM);
      if (settled) {
        const net = settled.net > 0 ? '+' + settled.net : settled.net;
        label('ledger_' + i, t(settled.outcome) + ' · ' + net, x, y + 17, 13);
        label('balance_' + i, t('bankroll', {n: settled.balance, wager}), x, y + 31, 12);
        if (v.visibleHands[i]) {
          const low = v.visibleLows[i];
          label('reveal_' + i, t('set_action', {
            low: faces(low), high: faces(highTiles(v.visibleHands[i], low)),
          }), x, y + 44, 11);
        }
      } else if (v.phase === 'set' && v.committed[i] === '1') {
        label('ledger_' + i, t(conceded ? 'conceded' : 'committed'), x, y + 20, 13);
      } else {
        label('ledger_' + i, wager ? t('wager', {n: wager}) : '—', x, y + 20, 13);
      }
    }

    if (!over && !active && v.mine < 0) {
      label('watching', t('watching'), 14, 423, 13);
    } else if (!over && !active && v.phase !== 'set') {
      label('waiting', t('waiting'), 14, 423, 13);
    }

    let make_move;
    if (active && v.legal) {
      for (const action of v.legal.split('|')) {
        const [kind, value] = action.split(':');
        const id = value === undefined ? kind : kind + '_' + value;
        let caption;
        if (kind === 'wager') caption = t(kind, {n: value});
        else if (kind === 'laja') caption = t(value === '1' ? 'laja_yes' : 'laja_no');
        else if (kind === 'set') caption = t('set_action', {
          low: faces(value), high: faces(highTiles(v.ownHand, value)),
        });
        else caption = t(kind);
        scene.controls.push({id, kind: 'button', label: caption});
        if (event?.type === 'tap' && event.id === id) make_move = {action};
      }
    }
    return {scene, ...(make_move ? {make_move} : {})};
  },
};
