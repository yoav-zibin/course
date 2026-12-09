const foreground = '#202739';
const muted = '#555e77';

function translate(message) {
  const strings = {...SOURCE_STRINGS, ...message.strings};
  return (key, values = {}) => strings[key].replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
}

function messageState(message) {
  return message.type === 'ui_event' ? message.state_changed : message;
}

function canInteract(message) {
  return message.status === 'ongoing' && !message.replay && Number.isInteger(message.acting_for_player_index);
}

function text(id, value, x, y, fontSize = 20, color = foreground) {
  return {id, text: String(value), x, y, font_size: fontSize, color};
}

function button(id, label) {
  return {id, kind: 'button', label};
}

function piece(id, type, board, x, y, content, extra = {}) {
  return {id, type, board, position: {x, y}, text: String(content), ...extra};
}

function status(state, t) {
  if (state.winner === null) return t('turn', {n: state.turn + 1});
  return state.winner === -1 ? t('draw') : t('win', {n: state.winner + 1});
}

function tapped(message) {
  return message.type === 'ui_event' && message.event.type === 'tap' ? message.event.id : null;
}
