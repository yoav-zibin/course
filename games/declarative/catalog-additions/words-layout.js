const laneSize = 5;
const slotOrigins = [[1,1,1,0],[1,3,1,0],[1,5,1,0],[1,7,1,0],
                     [1,1,0,1],[3,3,0,1],[5,1,0,1]];
const slots = slotOrigins.map(([x,y,dx,dy]) =>
  Array.from({length: laneSize}, (_, index) => (y + dy * index) * 7 + x + dx * index));

function points(state, slot) {
  return 2 + 2 * slots[slot].filter(cell => state.grid[cell]).length + (slot === state.bonus ? 2 : 0);
}

