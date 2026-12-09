const TARGET = 5;

const gameUI = {
  reduce(message) {
    const event = message.type === 'ui_event' ? message.event : null;
    const state = event ? message.state_changed : message;
    const count = state.view.count;
    const over = state.status === 'over';
    const turn = state.turn_of_player_indices?.[0];
    const active = state.status === 'ongoing' && !state.replay &&
      turn != null && state.acting_for_player_index === turn && count < TARGET;
    const words = {...WORDS, ...state.strings};
    const progress = words.stars_progress.replace('{count}', count).replace('{total}', TARGET);
    const status = over ? (count === TARGET ? 'stars_won' : 'stars_ended') :
      state.replay ? 'stars_replay' : active ? 'stars_turn' : 'stars_watch';
    const scene = {
      labels: [
        {id: 'title', text: words.title, x: 16, y: 12, font_size: 18, color: '#fff0d3'},
        {id: 'progress', text: progress, x: 16, y: 37, font_size: 26, color: '#f3cd86'},
        {id: 'status', text: words[status], x: 16, y: 70, font_size: 17, color: '#b6dfd4'},
      ],
      pieces: Array.from({length: TARGET}, (_, i) => ({
        id: 'star_' + i,
        type: i < count ? 'full' : 'empty',
        board: 'main',
        position: {x: 52 + i * 64, y: 122},
        text: i < count ? '★' : '☆',
        actions: [],
      })),
      controls: active ? [{id: 'add', kind: 'button', label: words.stars_add}] : [],
    };
    if (active && event?.type === 'tap' && event.id === 'add') {
      return {scene, make_move: {add: 1}};
    }
    return {scene};
  },
};
