// Keep Go's shared board and legal-action routing. Give the 9×9 game room
// for the current decision, the last action, and the score.
const goReduce = gameUI.reduce;
gameUI.reduce = function (message, local) {
  const output = goReduce(message, local);
  const current = message.type === 'ui_event' ? message.state_changed : message;
  const view = current.view || current.state;
  if (!view || !view.board) return output;

  const { scene } = output;
  const t = (key, values = {}) => ((current.strings || {})[key] || GO_TEXT[key])
    .replace(/\{(\w+)\}/g, (all, name) => values[name] === undefined ? all : values[name]);
  const color = seat => t(seat === 0 ? 'black' : 'white');
  const label = (id, text, x, y, font_size, color = '#f9efdd') =>
    scene.labels.push({ id, text, x, y, font_size, color });

  const confirming = scene.controls.some(control => control.id === 'confirm_resign');
  const ongoing = view.phase !== 'finished' && current.status === 'ongoing';
  const active = ongoing && !current.replay && current.acting_for_player_index === view.turn;
  const scoring = view.phase === 'scoring';
  const last = view.last;
  const captures = seat => t('captures', { color: color(seat), n: view.captures[seat] });

  const status = scene.labels.find(item => item.id === 'status');
  status.font_size = 29;
  status.y = 48;
  if (ongoing && !scoring) status.text = t('turn', { color: color(view.turn) });
  if (ongoing && scoring) status.text = t('score_turn', { color: color(view.turn) });
  if (view.phase === 'finished' && last && last.action === 'leave') {
    status.text = t('won_leave', { color: color(view.winner) });
  }

  scene.labels = scene.labels.filter(item =>
    !['black_captures', 'white_captures', 'score_or_hint'].includes(item.id));
  scene.labels = scene.labels.filter(item => !item.id.startsWith('top_') && !item.id.startsWith('right_'));
  label('black_total', view.scores ? t('color_score', { color: color(0), n: view.scores[0] }) : captures(0), 24, 13, 25);
  label('white_total', view.scores ? t('color_score', { color: color(1), n: view.scores[1] }) : captures(1), 350, 13, 25);

  let instruction;
  if (current.replay) instruction = t('replay_position');
  else if (confirming) instruction = t('resign_warning');
  else if (active && scoring) instruction = t(view.approved ? 'review_marks' : 'choose_marks');
  else if (active) {
    instruction = t(scene.targets.length ? 'play_marked' : 'pass_only');
  } else if (ongoing) {
    instruction = t(scoring ? 'waiting_score' : 'waiting_turn', { color: color(view.turn) });
  } else if (view.scores) instruction = t('komi_included');
  if (instruction) label('instruction', instruction, 24, 800, 25);

  let feedback;
  if (last && last.action === 'place') {
    feedback = t(last.captured.length ? 'last_capture' : 'last_place', {
      color: color(last.seat), point: goCoordinate(last.cell), n: last.captured.length
    });
  } else if (last && last.action === 'pass') {
    feedback = t(scoring ? 'both_passed' : 'last_pass', { color: color(last.seat) });
  } else if (last && last.action === 'mark') {
    feedback = t(view.dead.includes(last.cell) ? 'last_mark' : 'last_restore', { point: goCoordinate(last.cell) });
  } else if (last && last.action === 'accept' && scoring) {
    feedback = t('last_accept', { color: color(last.seat) });
  } else if (last && last.action === 'resume') {
    feedback = t('last_resume', { color: color(last.seat) });
  } else if (!last && ongoing) feedback = t('komi');
  if (feedback) label('last_action', feedback, 24, 833, 24, '#ebbe80');

  for (const coordinate of scene.labels) {
    if (coordinate.id.startsWith('left_') || coordinate.id.startsWith('bottom_')) {
      coordinate.font_size = 22;
      coordinate.x -= 2;
    }
  }
  for (const piece of scene.pieces) {
    if (piece.id.startsWith('last_')) {
      piece.type = 'last_ring';
    } else if (piece.id.startsWith('area_')) {
      piece.type = piece.type + '_square';
    }
  }
  return output;
};
