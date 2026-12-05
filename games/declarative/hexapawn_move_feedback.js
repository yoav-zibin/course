// Store the last accepted move in the public view for replay and reconnect.
{
  const applyMove = game.applyMove;
  game.applyMove = function (state, playerId, move, ctx) {
    const result = applyMove.call(this, state, playerId, move, ctx);
    result.state.last_move = {
      from: move.a,
      to: move.b,
      capture: state.board[move.b] !== 0,
    };
    return result;
  };
}
