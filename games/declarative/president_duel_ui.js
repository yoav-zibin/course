const SUITS = ['♠', '♥', '♦', '♣'];
const face = ({rank, suit}) => ({11:'J', 12:'Q', 13:'K', 14:'A'}[rank] ?? rank) + SUITS[suit];
const HAND_COLUMNS = 7;
const HAND_START = 41;
const HAND_STEP = 53;

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
    const names = state.players.map(player => {
      const characters = Array.from(player.name);
      return characters.length > 12 ? characters.slice(0, 11).join('') + '…' : player.name;
    });
    const seat = state.acting_for_player_index;
    const turn = state.turn_of_player_indices?.[0];
    const over = state.status === 'over';
    const active = state.status === 'ongoing' && !state.replay && seat != null && seat === turn;
    const options = active ? view.portable_options ?? [] : [];
    const plays = options.filter(option => Array.isArray(option.play));
    const pass = options.find(option => option.pass);
    const hand = view.hand ?? [];
    const key = state.move_count + ':' + seat + ':' + Boolean(state.replay);
    let picked = active && previous?.key === key ? previous.picked : [];
    const canAdd = index => plays.some(({play}) => play.includes(index) &&
      picked.every(i => play.includes(i)));
    const tap = event?.type === 'tap' ? event.id : null;
    const hit = /^duel_hand_(\d+)$/.exec(tap ?? '');
    if (active && hit) {
      const index = Number(hit[1]);
      if (picked.includes(index)) picked = picked.filter(i => i !== index);
      else if (canAdd(index)) picked = [...picked, index].sort((a, b) => a - b);
    }
    if (tap === 'shed_reset') picked = [];
    const selection = picked.length && plays.find(({play}) => play.length === picked.length &&
      picked.every(i => play.includes(i)));
    const move = tap === 'shed_play' ? selection : tap === 'shed_pass' ? pass : null;

    const scene = {labels:[], pieces:[], targets:[], controls:[]};
    const label = (id, text, x, y, font_size, color='#f9ecd9') =>
      scene.labels.push({id, text, x, y, font_size, color});
    const button = (id, text, disabled = false) =>
      scene.controls.push({id, label:text, kind:'button', disabled});
    const card = (id, value, x, y, enabled = false, selected = false) => {
      const position = {x, y:y - (selected ? 3 : 0)};
      const text = face(value);
      const warm = value.suit === 1 || value.suit === 2;
      const border = selected ? 'selected' : enabled ? 'available' : 'quiet';
      scene.pieces.push({id:'edge_'+id, type:border, position, board:'main', actions:[]},
        {id:'face_'+id, type:warm ? 'red' : 'dark', position, board:'main', text, actions:[]});
      if (enabled) scene.targets.push({id, position:{x,y}, board:'main', color:'#00000000',
        aria_label:selected ? t('duel_selected_card',{card:text}) : text,
        hit_area:{x:-24, y:-25, width:48, height:50}});
    };

    const status = over ? (view.winner == null ? t('over') : t('wins',{name:names[view.winner]})) :
      turn == null ? t('waiting_platform') :
      active ? t('shed_turn') : t('duel_turn',{name:names[turn]});
    label('status', status, 20, 10, 22, '#f6cc80');
    view.counts.forEach((count, index) => {
      const y = 47 + index * 23;
      const name = names[index];
      label('player_'+index, index === view.you ? t('player_line_you',{name}) : name, 20, y, 16,
        !over && index === turn ? '#f6cc80' : '#f9ecd9');
      label('count_'+index, t('cards',{count}), 280, y, 17, '#b0d7ca');
    });

    const last = view.lastAction;
    const feedback = last?.type === 'pass' ? t('passed',{name:names[last.seat]}) :
      last?.type === 'play' ? t('played',{name:names[last.seat], cards:last.cards.map(face).join(' ')}) :
      t('shed_empty');
    label('feedback', feedback, 20, 110, 16, '#b0d7ca');
    view.pile.forEach((value, index) => card('pile_'+index, value, HAND_START+index*HAND_STEP, 167));
    if (view.opening && !over) {
      label('action_hint', t('opening_hint'), 20, 206, 16);
    } else if (active) {
      const hint = !view.pile.length ? 'duel_lead' : !plays.length ? 'duel_pass_only' :
        view.pile.length === 1 ? 'duel_follow_one' : 'duel_follow_set';
      label('action_hint', t(hint,{count:view.pile.length}), 20, 206, 16);
    } else if (last?.type === 'pass' && !over) {
      label('action_hint', t('shed_empty'), 20, 206, 16);
    }

    if (hand.length && !over) {
      label('hand', t('your_hand_label'), 20, 242, 19, '#b0d7ca');
      hand.forEach((value, index) => {
        const selected = picked.includes(index);
        card('duel_hand_'+index, value, HAND_START+index%HAND_COLUMNS*HAND_STEP,
          290+Math.floor(index/HAND_COLUMNS)*53, selected || canAdd(index), selected);
      });
    }
    if (plays.length) button('shed_play', picked.length ? t('shed_play',{count:picked.length}) :
      t('play_button'), !selection);
    if (pass) button('shed_pass', t('pass_button'));
    if (picked.length) button('shed_reset', t('shed_reset'));
    return {scene, local_state:{key, picked}, ...(move ? {make_move:move} : {})};
  },
};
