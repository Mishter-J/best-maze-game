// maze-generator.js — builds a perfect maze with a recursive backtracker,
// braids a few loops into it (so a wrong turn can still recover), and
// answers the questions the game asks: walls, distances, shortest paths.

export const DIR = {
  north: { dx: 0, dy: -1, bit: 1, opposite: 4, name: "north" },
  east: { dx: 1, dy: 0, bit: 2, opposite: 8, name: "east" },
  south: { dx: 0, dy: 1, bit: 4, opposite: 1, name: "south" },
  west: { dx: -1, dy: 0, bit: 8, opposite: 2, name: "west" },
};
export const DIRECTIONS = [DIR.north, DIR.east, DIR.south, DIR.west];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function cellXY(maze, index) {
  return { x: index % maze.cols, y: Math.floor(index / maze.cols) };
}

export function hasWall(maze, x, y, dir) {
  return (maze.walls[y * maze.cols + x] & dir.bit) !== 0;
}

export function openNeighbours(maze, x, y) {
  const out = [];
  for (const dir of DIRECTIONS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    if (!hasWall(maze, x, y, dir)) out.push({ x: nx, y: ny, dir });
  }
  return out;
}

export function generateMaze(cols, rows, rng, braidChance) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRECTIONS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited[ny * cols + nx]) options.push({ dir, nx, ny });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const step = rng.pick(options);
    walls[current.y * cols + current.x] &= ~step.dir.bit;
    walls[step.ny * cols + step.nx] &= ~step.dir.opposite;
    visited[step.ny * cols + step.nx] = 1;
    stack.push({ x: step.nx, y: step.ny });
  }

  const maze = { cols, rows, walls };

  // Braiding: knock through some dead-end walls so the maze has loops.
  // A loop means a chased player can dodge, and a wrong turn is a detour
  // instead of a full backtrack.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const open = openNeighbours(maze, x, y).length;
      if (open !== 1 || !rng.chance(braidChance)) continue;
      const closed = DIRECTIONS.filter((dir) => {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        return nx >= 0 && ny >= 0 && nx < cols && ny < rows && hasWall(maze, x, y, dir);
      });
      if (closed.length === 0) continue;
      const dir = rng.pick(closed);
      walls[y * cols + x] &= ~dir.bit;
      walls[(y + dir.dy) * cols + (x + dir.dx)] &= ~dir.opposite;
    }
  }
  return maze;
}

// Breadth-first distances from one cell; -1 where unreachable.
export function distanceField(maze, fromX, fromY) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: fromX, y: fromY }];
  dist[fromY * maze.cols + fromX] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist[cell.y * maze.cols + cell.x];
    for (const next of openNeighbours(maze, cell.x, cell.y)) {
      const i = next.y * maze.cols + next.x;
      if (dist[i] === -1) {
        dist[i] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest open path between two cells, as a list of {x, y} including both
// ends, or null when there is none. Powers click-to-walk and the wisps.
export function shortestPath(maze, fromX, fromY, toX, toY) {
  if (fromX === toX && fromY === toY) return [{ x: fromX, y: fromY }];
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [{ x: fromX, y: fromY }];
  prev[fromY * maze.cols + fromX] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell.x === toX && cell.y === toY) break;
    for (const next of openNeighbours(maze, cell.x, cell.y)) {
      const i = next.y * maze.cols + next.x;
      if (prev[i] === -2) {
        prev[i] = cell.y * maze.cols + cell.x;
        queue.push(next);
      }
    }
  }
  const target = toY * maze.cols + toX;
  if (prev[target] === -2) return null;
  const path = [];
  let cursor = target;
  while (cursor !== -1) {
    path.push(cellXY(maze, cursor));
    cursor = prev[cursor];
  }
  path.reverse();
  return path;
}

export function deadEnds(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (openNeighbours(maze, x, y).length === 1) out.push({ x, y });
    }
  }
  return out;
}

export function breakWall(maze, x, y, dir) {
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return false;
  if (!hasWall(maze, x, y, dir)) return false;
  maze.walls[y * maze.cols + x] &= ~dir.bit;
  maze.walls[ny * maze.cols + nx] &= ~dir.opposite;
  return true;
}
