const FLOWERS = ['red', 'yellow', 'blue', 'violet', 'white'];
const MARKS = ['✿', '✹', '❋', '✦', '✚', '☀'];
const FACE_WORD = {c: 'pair', r: 'raven', s: 'sleeper'};
const FACE_ARIA = {c: 'card_cherry', r: 'card_raven', s: 'card_sleeper'};

const gameUI = {
  reduce(message, previous) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const view = state.view;
    const strings = {...WORDS, ...state.strings};
    const t = (key, args = {}) => strings[key].replace(/\{(\w+)\}/g, (_, field) => args[field] ?? '');
    const names = state.players.map((player, index) => {
      const name = Array.from(player.name || t('gardener', {seat: index + 1}));
      return name.length > 15 ? name.slice(0, 14).join('') + '…' : name.join('');
    });
    const turn = state.turn_of_player_indices?.[0];
    const seat = state.acting_for_player_index;
    const finished = view.phase === 'over';
    const active = state.status === 'ongoing' && !finished && !state.replay && seat != null && seat === turn;
    const key = state.move_count + ':' + seat;
    let {raven, ranking, starter} = previous?.key === key ? previous : {
      raven: view.raven_start, ranking: view.ranking, starter: view.starter,
    };
    const tap = event?.type === 'tap' ? event.id : null;
    const scene = {labels: [], pieces: [], targets: [], controls: []};
    const commands = new Map();
    const label = (id, text, x, y, font_size = 17, color = '#fff2dc') => {
      scene.labels.push({id, text, x, y, font_size, color});
    };
    function paragraph(id, text, y, size = 17, color = '#fff2dc') {
      // Scene labels are single lines. Leave room for wider scripts and glyphs.
      let line = '', index = 0;
      const limit = Math.floor(350 / (size * 0.64));
      const width = value => Array.from(value).length + (value.match(/[\u3400-\u9fff]/g) || []).length * 0.65;
      for (const word of text.split(/\s+/).flatMap(word => /[\u3400-\u9fff]/.test(word) ? Array.from(word) : [word])) {
        const join = /[\u3400-\u9fff]/.test(word) && word.length === 1 ? '' : ' ';
        const next = line ? line + join + word : word;
        if (line && width(next) > limit) {
          label(id + '_' + index++, line, 17, y, size, color);
          y += size + 4;
          line = word;
        } else line = next;
      }
      if (line) label(id + '_' + index, line, 17, y, size, color);
      return y + size + 4;
    }
    const piece = (id, type, x, y, text, aria_label) => {
      scene.pieces.push({id, type, board: 'main', position: {x, y}, text, aria_label, actions: []});
    };
    const button = (id, label, move) => {
      scene.controls.push({id, label, kind: 'button'});
      if (move) commands.set(id, move);
    };
    const watched = state.replay ? t('replay', {index: state.replay.index, total: state.replay.total}) :
      state.my_player_index == null ? t('spectator') : '';
    const actor = names[turn ?? view.active_seat];
    const accent = '#ffe3a1';
    label('title', t('title'), 17, 13, 24);
    if (watched) paragraph('mode', watched, 43, 14, '#cee1cc');
    const statusY = watched ? 66 : 48;
    paragraph('status', finished ? t(view.team_result === 'win' ? 'team_win' : 'team_loss') :
      t(active ? 'active_player' : 'waiting_turn', {name: actor}), statusY, 19, accent);

    const setup = view.phase === 'setup';
    const ready = view.phase === 'ready';
    if (setup || ready) {
      if (setup && active) {
        if (tap === 'raven_next') raven = (raven + 1) % 4;
        if (tap === 'leader_next') starter = (starter + 1) % names.length;
        if (tap === 'ranking') ranking = !ranking;
      }
      paragraph('goal', t('goal'), 117, 22);
      paragraph('setup', t(ready ? 'ready' : 'setup'), 206, 23, accent);
      paragraph('starter', t('first_player', {name: names[starter]}), 251);
      paragraph('distance', t('head_setting', {steps: raven}), 302);
      paragraph('ranking_status', t(ranking ? 'honors_on' : 'honors_off'), 353);
      if (setup) paragraph('starter_help', t('starter_help'), 415, 16);
      if (active && setup && view.actions.some(move => move.type === 'configure')) {
        if (names.length > 1) button('leader_next', t('first_player', {name: names[starter]}));
        button('raven_next', t('head_setting', {steps: raven}));
        button('ranking', t(ranking ? 'honors_on' : 'honors_off'));
        button('prepare', t('prepare'), {type: 'configure', raven_start: raven, ranking, starter});
      }
      if (active && ready) {
        const start = view.actions.find(move => move.type === 'start');
        if (start) button('start', t('start'), start);
      }
    } else {
      const lastFace = view.faces[view.last];
      const promptY = 103;
      if (view.phase === 'roll') {
        paragraph('prompt', t('roll'), promptY, 19);
      } else if (view.phase === 'choose') {
        const color = view.die === 5 ? t('sun') : t(FLOWERS[view.die]);
        label('roll_result', MARKS[view.die] + '  ' + color, 17, promptY, 21, accent);
        paragraph('prompt', t(view.die === 5 ? 'flip_any' : 'flip_matching'), promptY + 28);
      } else {
        paragraph('feedback', t(FACE_WORD[lastFace] || 'waiting'), promptY, 19);
      }

      const flips = new Map((active ? view.actions : []).filter(move => move.type === 'flip')
        .map(move => [move.card, move]));
      Array.from(view.colors).forEach((color, index) => {
        const x = 49 + index % 5 * 73, y = 196 + Math.floor(index / 5) * 62;
        const face = view.faces[index];
        const id = 'flower_' + index;
        const revealed = index === view.last;
        const args = {number: index + 1, color: t(FLOWERS[Number(color)]), name: names[Number(view.owners[index])]};
        if (view.owners[index] !== '.' && !revealed) {
          piece(id, 'empty', x, y);
        } else if (revealed) {
          piece(id, 'reveal', x, y, {c: '🍒', r: '🐦‍⬛', s: '💤'}[face], t(FACE_ARIA[face], args));
        } else {
          if (flips.has(index)) piece('edge_' + index, 'edge', x, y);
          piece(id, 'flower_' + color, x, y, MARKS[Number(color)], t('card_hidden', args));
        }
        if (flips.has(index)) {
          const target = 'flower_pick_' + index;
          scene.targets.push({id: target, board: 'main', position: {x, y},
            aria_label: t('card', args), color: '#00000000',
            hit_area: {x: -33, y: -29, width: 66, height: 58}});
          commands.set(target, flips.get(index));
        }
      });

      const harvest = view.scores.reduce((sum, count) => sum + count, 0);
      paragraph('basket', t('harvested', {count: harvest}), 352, 18, accent);
      for (let i = 0; i < 5; i++) piece('fruit_' + i, 'fruit', 31 + i * 40, 393, i < harvest ? '🍒' : '○');
      paragraph('distance', t('steps_left', {count: 5 - view.raven}), 419, 18, accent);
      for (let i = 0; i <= 5; i++) {
        piece('track_' + i, i === view.raven ? 'track_active' : 'track', 33 + i * 64, 459,
          i === 5 ? '🌳' : String(i));
      }
      piece('raven_marker', 'raven_marker', 33 + view.raven * 64, 494, '🐦‍⬛');

      if (finished && view.harvest_leaders.length) {
        paragraph('honors', t('harvest_honor', {names: view.harvest_leaders.map(i => names[i]).join(', ')}), 519, 16);
      }
      if (active) for (const move of view.actions) {
        if (move.type === 'roll') button('roll', t('roll'), move);
        if (move.type === 'continue') {
          const labelKey = lastFace === 'c' ? 'pass_die' : 'continue';
          button('continue', t(view.player_count === 1 ? 'next_turn' : labelKey), move);
        }
      }
    }

    const move = active ? commands.get(tap) : null;
    return {scene, local_state: {key, raven, ranking, starter}, ...(move ? {make_move: move} : {})};
  },
};
