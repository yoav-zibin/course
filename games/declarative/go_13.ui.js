// The legal targets handle all board taps, including taps through stones
// during score review.
const goReduceWithGuidance = gameUI.reduce;
gameUI.reduce = function (message, local) {
  const output = goReduceWithGuidance(message, local);
  for (const piece of output.scene.pieces) piece.actions = [];
  return output;
};
