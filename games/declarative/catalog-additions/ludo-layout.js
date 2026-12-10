const quarter = [[1,6],[2,6],[3,6],[4,6],[5,6],[6,5],[6,4],[6,3],[6,2],[6,1],[6,0],[7,0],[8,0]];
function rotatePoint(point, times) {
  let [x, y] = point;
  for (let i = 0; i < times; i++) [x, y] = [14 - y, x];
  return [x, y];
}
const track = [0, 1, 2, 3].flatMap(side => quarter.map(point => rotatePoint(point, side)));
const safe = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const finish = 56;
function trackIndex(side, step) {
  return (side * 13 + step) % 52;
}
