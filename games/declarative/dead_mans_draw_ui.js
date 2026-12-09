const SUIT_ICONS = {AN:'⚓', CA:'✸', CH:'▣', KE:'⚿', SW:'⚔', HO:'↪', OR:'◉', MA:'✥', ME:'♒', KR:'✳'};
const suit = card => card.slice(0, 2);
const value = card => card.slice(2);
const shortName = name => Array.from(name ?? '').slice(0, 14).join('');

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const v = state.view;
    const actor = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay && actor != null && actor === turn;
    const names = state.players.map(p => shortName(p.name));
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const scene = {pieces: [], labels: [], controls: [], targets: []};
    const moves = new Map();
    const label = (id, text, x, y, font_size = 22, color = '#fff2dd') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const piece = (id, type, x, y, text, aria_label) =>
      scene.pieces.push({id, type, board:'main', position:{x, y}, text, aria_label, actions:[]});
    const button = (id, key, action) => {
      scene.controls.push({id, kind:'button', label:t(key)});
      moves.set(id, {action});
    };
    const cardTitle = card => t('card_label', {suit:t('suit_' + suit(card)), value:value(card)});
    const showCard = (id, type, card, x, y) =>
      piece(id, type, x, y, SUIT_ICONS[suit(card)] + ' ' + value(card), cardTitle(card));
    const inPlay = new Set(v.row.map(suit));

    let status;
    if (v.phase === 'over') {
      status = v.winner === -1 ? t('drawn') : t('wins', {name:names[v.winner]});
    } else if (state.replay) {
      status = t('replay', {index:state.replay.index, total:state.replay.total});
    } else if (state.status === 'over') {
      status = t('over');
    } else {
      status = active ? t('your_move', {name:names[actor]}) : t('waiting_for', {names:names[turn ?? v.current]});
    }
    label('title', t('title'), 24, 16, 33);
    label('status', status, 24, 57, 25, '#ffd98b');
    label('stock', t('deck_count', {count:v.deck_count}), 24, 97);
    label('discard', t('discard_count', {count:v.discard_count}), 353, 97);

    const choosing = active && v.phase === 'choose';
    const krakenBlocksBank = v.kraken_owed > 0 && v.deck_count > 0;
    if (choosing) {
      label('choice', t('choice_' + v.choice_kind, {name:names[1 - actor]}), 24, 130, 20, '#ffd98b');
      v.offers.forEach((card, i) => {
        const x = 84 + i % 5 * 128;
        const y = 192 + Math.floor(i / 5) * 86;
        const id = 'choose_' + card;
        const bust = v.choice_kind !== 'cannon' && inPlay.has(suit(card));
        const title = cardTitle(card);
        const text = bust ? t('bust_option', {card:title}) : title;
        piece('card_' + id, bust ? 'bust_choice' : 'legal_choice', x, y, title, text);
        if (bust) label(id + '_bust', t('bust_tag'), x - 51, y + 24, 15, '#ffcbac');
        scene.targets.push({id, board:'main', position:{x, y}, aria_label:text,
          color:'#00000000', hit_area:{x:-60, y:-40, width:120, height:80}});
        moves.set(id, {action:'choose', card});
      });
    } else {
      if (active) {
        if (v.deck_count) button('flip', 'flip_button', 'flip');
        if (v.row.length && !krakenBlocksBank) button('bank', 'bank_button', 'bank');
        if (v.row.length === 0) label('opening', t('opening_hint'), 24, 131, 20);
      }
      if (krakenBlocksBank) label('kraken', t('kraken_note', {count:v.kraken_owed}), 24, 160, 21, '#ffd98b');
      if (v.peek) {
        const key = inPlay.has(suit(v.peek)) ? 'peek_bust' : 'peek_note';
        label('peek', t(key, {card:cardTitle(v.peek)}), 24, 195, 20, '#ffd98b');
      }
    }

    const rowY = choosing ? 327 : 241;
    label('row', t('row_label'), 24, rowY, 22);
    if (v.row.length) v.row.forEach((card, i) => showCard('row_' + i, 'parchment', card, 54 + i * 63, rowY + 65));
    else label('row_empty', t('row_empty'), 24, rowY + 42, 19, '#e2c8a7');

    const banks = Number.isInteger(state.my_player_index)
      ? [1 - state.my_player_index, state.my_player_index] : [0, 1];
    banks.forEach((seat, i) => {
      const bank = v.banks[seat];
      const name = state.my_player_index === seat ? t('opp_bank', {name:names[seat]}) + ' · ' + t('you_tag') : t('opp_bank', {name:names[seat]});
      const y = rowY + 116 + i * 98;
      label('bank_' + seat, t('bank_total', {name, score:v.scores[seat], count:bank.length}), 24, y, 21);
      const tops = Object.keys(SUIT_ICONS).map(kind =>
        bank.reduce((best, card) => suit(card) === kind && (!best || value(card) > value(best)) ? card : best, null));
      tops.forEach((card, j) => {
        if (card) showCard('bank_' + seat + '_' + suit(card), 'bank_card', card, 54 + j * 63, y + 58);
      });
      if (!bank.length) label('empty_bank_' + seat, t('no_cards'), 24, y + 40, 19, '#e2c8a7');
    });

    if (v.last) {
      const {kind, player, count, kept, bonus} = v.last;
      const args = {name:names[player], count, kept, bonus, lost:count - kept};
      const key = kind === 'bank' ? (bonus ? 'last_bank_bonus' : 'last_bank') : (kept ? 'last_bust_kept' : 'last_bust');
      label('result', t(key, args), 24, rowY + 319, 19, kind === 'bust' ? '#ffcbac' : '#fff2dd');
    }
    if (v.phase === 'over' && v.winner >= 0 && v.scores[0] === v.scores[1]) {
      label('tiebreak', t('tiebreak'), 24, rowY + 354, 20, '#ffd98b');
    }

    const move = active && event?.type === 'tap' ? moves.get(event.id) : null;
    return {scene, ...(move ? {make_move:move} : {})};
  }
};
