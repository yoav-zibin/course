// Resolve disputed computer groups by playing them out. The opponent can
// still mark their own dead stones and both human seats can agree on any marks.
const goComputerMove = game.computerMove;
game.computerMove = function (state, id, ctx) {
  if (state.phase === 'scoring' && state.dead.some(cell => state.board[cell] === state.turn)) {
    return { action: 'resume' };
  }
  return goComputerMove(state, id, ctx);
};
