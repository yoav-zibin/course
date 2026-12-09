const SET_FEATURES = ['count', 'shape', 'color', 'fill'];

function setCardFeatures(card) {
  return [1, 3, 9, 27].map(divisor => Math.floor(card / divisor) % 3);
}

function mismatchedFeature(cards) {
  const features = cards.map(setCardFeatures);
  return SET_FEATURES.find((_, index) =>
    new Set(features.map(values => values[index])).size === 2);
}

function shortName(name, limit) {
  const characters = Array.from(name);
  return characters.length > limit ? characters.slice(0, limit - 1).join('') + '…' : name;
}

const gameUI = {
  reduce(message, previous) {
    const state = message.state_changed || message;
    const view = state.view;
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    if (!view) return {scene};

    const words = {...WORDS, ...state.strings};
    const t = (key, args = {}) => words[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const label = (id, text, x, y, font_size, color = '#eff7f4') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, extra = {}) =>
      scene.pieces.push({id, type, board: 'table', position: {x, y}, ...extra});
    const names = state.players.map(player => player.name);
    const winners = view.winners ?? [];
    const playing = state.status === 'ongoing' && !winners.length;
    const active = playing && !state.replay && state.acting_for_player_index === view.seat;
    const key = state.move_count + ':' + view.seat;
    const event = message.event?.type === 'tap' ? message.event.id : '';
    let selected = active && previous?.key === key ? previous.selected : [];
    const picked = /^set_card_(\d+)$/.exec(event);
    if (active && picked && view.table.includes(Number(picked[1]))) {
      const card = Number(picked[1]);
      if (selected.includes(card)) selected = selected.filter(id => id !== card);
      else if (selected.length < 3) selected = [...selected, card];
    }
    if (event === 'reset') selected = [];
    const mismatch = selected.length === 3 ? mismatchedFeature(selected) : undefined;
    const ready = selected.length === 3 && !mismatch;

    let status = t('waiting');
    if (winners.length > 1) status = t('draw', {score: view.scores[winners[0]]});
    else if (winners.length === 1) status = t('winner', {name: shortName(names[winners[0]], 22)});
    else if (state.status === 'over') status = t('finished');
    else if (playing) {
      status = t(active ? 'your_turn' : 'turn', {name: shortName(names[view.seat], 22)});
    }
    label('status', status, 13, 9, 24, '#ffdf91');
    label('stock', t('stock', {n: view.remaining}), 13, 43, 16, '#bcd7cc');

    view.scores.forEach((score, index) => {
      const x = 13 + (index % 3) * 128;
      const y = 67 + Math.floor(index / 3) * 26;
      const highlighted = playing ? index === view.seat : winners.includes(index);
      const text = shortName(names[index], 10) + ' · ' + score;
      if (highlighted) piece('score_highlight_' + index, 'score_highlight', x + 59, y + 10);
      label('score_' + index, text, x + 4, y, 16, highlighted ? '#ffdf91' : '#eff7f4');
    });

    function drawCard(prefix, card, x, y, scale, picked) {
      const [countIndex, shape, color, fill] = setCardFeatures(card);
      const count = countIndex + 1;
      const description = t('set_card', {
        n: count, shape: t('shape_' + shape), color: t('color_' + color), fill: t('fill_' + fill),
      });
      const asset = 'symbol_' + shape + '_' + color + '_' + fill;
      piece(prefix, picked ? 'selected_card' : 'card', x, y, {scale, aria_label: description});
      for (let index = 0; index < count; index++) {
        const offset = (index - (count - 1) / 2) * 25 * scale;
        piece(prefix + '_symbol_' + index, 'symbol', x + offset, y, {asset, scale, z: 1});
      }
      return description;
    }

    if (active) {
      const hint = mismatch ? t('mismatch', {feature: t('feature_' + mismatch)}) :
        ready ? t('ready') : t('select', {n: selected.length});
      label('selection', hint, 13, 117, 17, mismatch ? '#ffc6ab' : '#c6ece0');
      scene.controls.push({id: 'claim', kind: 'button', label: t('claim'), disabled: !ready});
      scene.controls.push({id: 'reset', kind: 'button', label: t('reset'), disabled: !selected.length});
    } else if (winners.length) {
      label('selection', t('no_sets'), 13, 117, 17, '#c6ece0');
    }

    if (view.lastClaim) {
      label('last_claim', t('last_claim', {name: shortName(names[view.lastClaim.seat], 16)}),
        13, 152, 16, '#bcd7cc');
      view.lastClaim.cards.forEach((card, index) =>
        drawCard('claimed_' + card, card, 240 + index * 56, 160, 0.56, false));
    }

    view.table.forEach((card, index) => {
      const x = 54 + (index % 4) * 98;
      const y = 219 + Math.floor(index / 4) * 66;
      const isSelected = selected.includes(card);
      const description = drawCard('card_' + card, card, x, y, 1, isSelected);
      if (active && (selected.length < 3 || isSelected)) {
        scene.targets.push({
          id: 'set_card_' + card, board: 'table', position: {x, y},
          aria_label: isSelected ? t('remove_card', {card: description}) : description,
          color: '#ffffff00', hit_area: {x: -45, y: -30, width: 90, height: 60},
        });
      }
    });

    return {
      scene,
      local_state: {key, selected},
      ...(active && ready && event === 'claim' ? {make_move: {cards: selected}} : {}),
    };
  },
};
