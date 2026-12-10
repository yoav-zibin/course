const FLOWERS = ['❋', '✾', '❀', '❧', '✿', '❁', '◇', '✦', '✽', '❉', '☂', '✵'];
const KINDS = {B: 'bright', A: 'animal', R: 'ribbon', P: 'junk'};
const MARKS = {bright: '●', animal: '◆', ribbon: '▬', junk: '○'};
const PAGE_SIZE = 18;

const monthOf = card => parseInt(card, 10);
const kindOf = card => KINDS[card.replace(/^\d+/, '')[0]];
const cardId = card => 'card_' + card;

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const {view, acting_for_player_index: actor, replay} = state;
    const scene = {pieces: [], labels: [], controls: [], targets: []};
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const name = seat => Array.from(state.players[seat]?.name ?? '').slice(0, 16).join('');
    const month = number => t('month_' + number);
    const describe = card => month(monthOf(card)) + ' · ' + t('kind_' + kindOf(card));
    const label = (id, text, y, size = 17, x = 14, color = '#fff3e5') => {
      scene.labels.push({id, text, x, y, font_size: size, color});
    };
    const line = (id, text, y, size = 17, color) => {
      const units = Array.from(text).reduce((width, char) => width + (char.codePointAt(0) >= 0x2e80 ? 1 : 0.6), 0);
      label(id, text, y, Math.min(size, 392 / Math.max(1, units)), 14, color);
    };
    if (!view) {
      label('status', t('waiting_platform'), 12);
      return {scene};
    }

    const tap = event?.type === 'tap' ? event.id : '';
    const ended = state.status === 'over' || view.phase === 'over';
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !ended && !replay && actor != null && actor === turn;
    const moves = active ? view.board_choices : [];
    const key = state.move_count + ':' + actor + ':' + view.phase + ':' + Boolean(replay);
    const local = previous?.key === key ? {...previous} : {key, selected: null, page: 0};
    const handOptions = card => moves.filter(move => move.card === card);
    if (!active || handOptions(local.selected).length < 2) local.selected = null;
    const picked = view.hand.find(card => cardId(card) === tap);
    if (picked && handOptions(picked).length > 1) {
      local.selected = local.selected === picked ? null : picked;
      local.page = 0;
    }

    const choices = new Map();
    const button = (id, caption, move) => {
      scene.controls.push({id, label: caption, kind: 'button'});
      if (move) choices.set(id, move);
    };
    const piece = (id, type, x, y, props = {}) => {
      scene.pieces.push({id, type, board: 'main', position: {x, y}, actions: [], ...props});
    };
    const depict = (card, x, y, options = {}) => {
      const {action, move, selected, stack, take, last} = options;
      const id = cardId(card);
      if (selected || action || last) {
        piece('mark_' + card, selected ? 'selected' : action ? 'available' : 'recent', x, y);
      }
      const n = monthOf(card);
      const kind = kindOf(card);
      const doubled = card === '11P1' || card === '12P0';
      const text = FLOWERS[n - 1] + ' ' + n + ' ' + MARKS[kind] + (doubled ? '²' : '');
      const caption = describe(card) + (stack ? ' · ×3' : '') + (doubled ? ' · ×2' : '');
      piece(id, kind, x, y, {text, aria_label: action ? t(take ? 'take_card' : 'play_card', {card: caption}) : caption,
        actions: action ? ['tap'] : [], selected: Boolean(selected)});
      if (stack) piece('stack_' + card, 'stack', x + 21, y - 21, {text: '×3'});
      if (move) choices.set(id, move);
    };

    const status = ended
      ? view.winner >= 0 && view.winner != null ? t('wins', {name: name(view.winner)})
        : t(view.winner === -1 ? 'drawn' : 'over')
      : active ? t('your_move', {name: name(turn)})
      : turn != null ? t('waiting_for', {names: name(turn)}) : t('spectating');
    line('status', status, 9, 23, '#ffd08b');
    for (let seat = 0; seat < 2; seat++) {
      const pile = view.captured[seat];
      const counts = Object.values(KINDS).map(kind =>
        MARKS[kind] + ' ' + pile.filter(card => kindOf(card) === kind).length).join('   ');
      line('player_' + seat, t('pile_line', {name: name(seat), n: pile.length, pts: view.scores[seat]}) + '    ' + counts,
        39 + seat * 21, 16);
    }
    if (replay) line('replay', t('replay', {index: replay.index, total: replay.total}), 82, 16);
    else {
      label('goes', t('goes_line', {mine: view.go_count[0], theirs: view.go_count[1]}), 83, 15);
      label('stock', t('stock', {count: view.stock_count}), 83, 15, 319);
    }

    const takeMoves = local.selected ? handOptions(local.selected) : moves.filter(move => move.action === 'resolve' && move.take);
    const takes = new Map(takeMoves.map(move => [move.take, move]));
    // Bring required choices onto the visible page even when a month was on a later page.
    const floor = [...view.floor].sort((a, b) => Number(takes.has(b)) - Number(takes.has(a)) || monthOf(a) - monthOf(b));
    const last = view.last_turn;
    label('floor', t('floor_label'), 108, 17);
    if (view.flipped) {
      label('flipped_label', t('flipped_label'), 108, 14, 117);
      depict(view.flipped, 374, 127, {action: moves.some(move => move.action === 'resolve' && !move.take),
        move: moves.find(move => move.action === 'resolve' && !move.take), take: true});
    }
    if (!floor.length) label('floor_empty', t('floor_empty'), 161, 16, 24);
    const maxPage = Math.max(0, Math.ceil(floor.length / PAGE_SIZE) - 1);
    if (tap === 'flower_previous') local.page -= 1;
    if (tap === 'flower_next') local.page += 1;
    local.page = Math.max(0, Math.min(maxPage, local.page));
    if (local.page > 0) button('flower_previous', t('previous_floor'));
    if (local.page < maxPage) button('flower_next', t('next_floor'));
    floor.slice(local.page * PAGE_SIZE, (local.page + 1) * PAGE_SIZE).forEach((card, i) => {
      const move = takes.get(card);
      depict(card, 42 + (i % 6) * 68, 181 + Math.floor(i / 6) * 60,
        {move, action: Boolean(move), take: true, stack: view.stacks.includes(monthOf(card)),
          last: last?.flipped === card || last?.played.includes(card)});
    });

    if (ended && view.score_detail) {
      const detail = view.score_detail;
      const reason = detail.reason === 'cards' && view.winner === -1 ? 'drawn' : 'reason_' + detail.reason;
      line('reason', t(reason, {name: name(view.winner)}), 337, 19, '#ffd08b');
      for (let seat = 0; seat < 2; seat++) {
        line('result_' + seat, t('final_line', {name: name(seat), total: detail.base[seat],
          bright: detail.bright_points[seat], animal: detail.animal_points[seat],
          ribbon: detail.ribbon_points[seat], junk: detail.junk_points[seat]}), 367 + seat * 23);
      }
      if (view.settled != null) {
        line('settled', t(view.score_detail.reason === 'quad' ? 'quad_points' : 'settled_line',
          {name: name(view.winner), points: view.settled}), 418, 19, '#ffd08b');
      }
    } else if (!ended) {
      if (active) {
        const hint = local.selected ? t('pair_hint', {month: month(monthOf(local.selected))})
          : view.phase === 'play' ? t(view.hand.length ? 'play_hint' : 'skip_hint')
          : view.phase === 'flip' ? t(takes.size ? 'flip_hint' : 'resolve_hint')
          : view.phase === 'decide' ? t('go_stop_hint', {score: view.scores[actor]})
          : t('quad_hint');
        line('instruction', hint, 330, 17, '#ffd08b');
      }
      if (view.hand.length) {
        label('hand', t('hand_label'), 358);
        view.hand.forEach((card, i) => {
          const options = handOptions(card);
          depict(card, 42 + (i % 6) * 68, 409 + Math.floor(i / 6) * 60,
            {action: options.length > 0, move: options.length === 1 ? options[0] : null,
              selected: local.selected === card});
        });
      }
      if (active && view.credits[actor]) {
        label('credits', t('credits_line', {count: view.credits[actor]}), 358, 15, 271);
      }
    }

    if (last) {
      line('last_capture', t(last.took.length ? 'last_capture' : 'last_none',
        {name: name(last.player), count: last.took.length}), 503, 17);
      const details = last.events.map(ev => t('ev_' + ev));
      if (last.stole) details.push(t('last_stole', {name: name(last.player), count: last.stole}));
      if (details.length) line('last_events', details.join(' · '), 527, 15);
    }
    for (const move of moves) {
      if (move.card != null || move.take != null) continue;
      const id = move.month == null ? move.action : move.action + '_' + move.month;
      const caption = move.action === 'resolve' ? 'continue_button' : move.action + '_button';
      button(id, t(caption, {month: move.month == null ? '' : month(move.month)}), move);
    }
    const move = choices.get(tap);
    return {scene, local_state: local, ...(move ? {make_move: move} : {})};
  },
};
