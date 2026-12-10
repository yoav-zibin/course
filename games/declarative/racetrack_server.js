const finishLine = 36;
const track = [2,2,2,3,3,3,4,4,4,4,5,5,5,5,4,4,3,3,3,2,2,2,3,3,4,4,4,5,5,5,4,4,3,3,3,3,3];

function landing(car, ax, ay) {
  const vx = car.vx + ax, vy = car.vy + ay;
  if (vx < 0 || vx > 5 || Math.abs(vy) > 3 || (!vx && !vy)) return null;

  const x = Math.min(finishLine, car.x + vx);
  const y = car.y + vy;
  if (vx === 0) {
    if (Math.abs(y - track[x]) > 2.5) return null;
  } else {
    // Check both ends of each slice of the straight path. Use doubled
    // column offsets so exact contact with the road edge is allowed.
    for (let column = car.x; column <= x; column++) {
      const offset = 2 * (column - car.x);
      const entry = Math.max(0, offset - 1);
      const exit = Math.min(2 * (x - car.x), offset + 1);
      const height = 2 * vx * (car.y - track[column]);
      if (Math.abs(height + entry * vy) > 5 * vx ||
          Math.abs(height + exit * vy) > 5 * vx) return null;
    }
  }
  return {x, y, vx, vy};
}

function moves(car) {
  const choices = [];
  for (let ax = -1; ax <= 1; ax++) {
    for (let ay = -1; ay <= 1; ay++) {
      if (landing(car, ax, ay)) choices.push({ax, ay});
    }
  }
  return choices.length ? choices : [{reset: true}];
}

const game = {
  newMatch(ctx) {
    const cars = ctx.players.map((_, i) => ({x: 0, y: i + 1, vx: 0, vy: 0}));
    return {state: {cars, seat: 0, turns: 0, winners: []}, turn: [ctx.players[0].id]};
  },

  applyMove(s, id, move, ctx) {
    const car = s.cars[s.seat];
    const possible = moves(car);
    const reset = move?.reset === true && Object.keys(move).length === 1 && possible[0].reset;
    const drive = move && Object.keys(move).length === 2 &&
      possible.some(choice => choice.ax === move.ax && choice.ay === move.ay && !choice.reset);
    if (id !== ctx.players[s.seat].id || s.winners.length || (!reset && !drive)) {
      throw new InvalidMove("Choose a legal move on your turn.");
    }

    const cars = [...s.cars];
    cars[s.seat] = reset ? {x: car.x, y: track[car.x], vx: 0, vy: 0} : landing(car, move.ax, move.ay);
    const won = cars[s.seat].x >= finishLine;
    const turns = s.turns + 1;
    const lead = Math.max(...cars.map(car => car.x));
    const winners = won ? [s.seat] : turns === 120 ?
      cars.flatMap((car, i) => car.x === lead ? [i] : []) : [];
    const seat = (s.seat + 1) % cars.length;
    const last_move = {seat: s.seat, x: car.x, y: car.y, reset: Boolean(reset)};
    const state = {cars, seat, turns, winners, last_move};
    if (!winners.length) return {state, turn: [ctx.players[seat].id]};

    const humans = ctx.players.filter(p => p.kind === "human" && p.active !== false);
    const eligible = humans.filter(p => winners.includes(ctx.players.indexOf(p)));
    const paid = eligible.length ? eligible : humans;
    const payouts = Object.fromEntries(paid.map((p, i) => [p.id,
      Math.floor(ctx.pot / paid.length) + (i < ctx.pot % paid.length ? 1 : 0)]));
    const outcome = winners.length === 1 ? {kind: 'win', winner_ids: [ctx.players[winners[0]].id]} :
      {kind: 'draw'};
    return {state, turn: null, payouts, outcome};
  },

  viewFor(s) {
    return {...s, track, choices: s.winners.length ? [] : moves(s.cars[s.seat])};
  },

  computerMove(s) {
    const car = s.cars[s.seat];
    return moves(car).sort((a, b) => {
      const value = move => {
        if (move.reset) return -1;
        const next = landing(car, move.ax, move.ay);
        return 10 * next.x - Math.abs(next.y - track[next.x]) - Math.abs(next.vy);
      };
      return value(b) - value(a);
    })[0];
  },

  randomMove(s, id, ctx) {
    const choices = moves(s.cars[s.seat]);
    return choices[Math.floor(ctx.random() * choices.length)];
  }
};
