const goReduce19 = gameUI.reduce;
gameUI.reduce = function (message, local) {
  const output = goReduce19(message, local);
  const current = message.type === 'ui_event' ? message.state_changed : message;
  const view = current.view || current.state;
  const { scene } = output;
  for (const piece of scene.pieces) piece.actions = [];
  if (!view || current.status !== 'ongoing' || current.replay ||
      current.acting_for_player_index === view.turn) return output;

  const actions = view.phase === 'play' ? ['pass', 'resign']
    : view.phase === 'scoring' ? ['accept', 'resume', 'resign'] : [];
  for (const action of actions) {
    scene.controls.push({ id: action, kind: 'button', disabled: true,
      label: (current.strings || {})[action] || GO_TEXT[action] });
  }
  return output;
};
