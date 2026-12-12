// game-state.js — one run of the labyrinth: where everything stands,
// how the lantern-bearer moves, what the wisps do, and what a wrong
// turn costs. Rendering and input live elsewhere; this file is rules.

import { makeRng } from "./rng.js";
import {
  DIR, DIRECTIONS, generateMaze, distanceField, shortestPath,
  deadEnds, hasWall, openNeighbours, breakWall, cellIndex,
} from "./maze-generator.js";

const PLAYER_SPEED = 6.4; // cells per second
const THORN_PENALTY_MS = 3000;
const WISP_PENALTY_MS = 5000;

export class MazeRun {
  constructor(spec, seed, audio, hooks) {
    this.spec = spec;
    this.audio = audio;
    this.hooks = hooks || {};
    this.rng = makeRng(seed + ":level:" + spec.number);
    this.wispRng = makeRng(seed + ":wisps:" + spec.number);
    this.maze = generateMaze(spec.cols, spec.rows, this.rng, spec.braid);
    this.placeActorsAndPickups();
    this.resetRunCounters();
  }

  placeActorsAndPickups() {
    const maze = this.maze;
    this.start = { x: 0, y: maze.rows - 1 };
    const fromStart = distanceField(maze, this.start.x, this.start.y);

    // The exit is the farthest reachable cell from the start, so the run
    // always crosses the whole maze.
    let farthest = this.start;
    let farthestDist = -1;
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        const d = fromStart[cellIndex(maze, x, y)];
        if (d > farthestDist) { farthestDist = d; farthest = { x, y }; }
      }
    }
    this.exit = farthest;
    this.solution = shortestPath(maze, this.start.x, this.start.y, this.exit.x, this.exit.y);
    this.optimalMoves = this.solution.length - 1;

    const taken = new Set([
      cellIndex(maze, this.start.x, this.start.y),
      cellIndex(maze, this.exit.x, this.exit.y),
    ]);
    const ends = this.rng.shuffle(deadEnds(maze).filter(
      (c) => !taken.has(cellIndex(maze, c.x, c.y))));
    const farEnds = ends.filter(
      (c) => fromStart[cellIndex(maze, c.x, c.y)] >= farthestDist * 0.35);
    const claim = (cell) => { taken.add(cellIndex(maze, cell.x, cell.y)); return cell; };

    // Key: a dead end well away from the start, so fetching it is a detour
    // with a price, not a step on the way.
    this.key = null;
    if (this.spec.needsKey) {
      const pool = farEnds.length > 0 ? farEnds : ends;
      if (pool.length > 0) this.key = { ...claim(pool[0]), taken: false };
    }

    // Moongate portals: two far-apart dead ends.
    this.portals = null;
    if (this.spec.portals) {
      const free = ends.filter((c) => !taken.has(cellIndex(maze, c.x, c.y)));
      if (free.length >= 2) {
        let bestPair = null;
        let bestGap = -1;
        for (const a of free.slice(0, 8)) {
          for (const b of free.slice(0, 8)) {
            const gap = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
            if (gap > bestGap) { bestGap = gap; bestPair = [a, b]; }
          }
        }
        if (bestPair) this.portals = [claim(bestPair[0]), claim(bestPair[1])];
      }
    }

    // Fireflies favour dead ends (a reason to explore) but some sit on
    // through-routes so a fast run still collects a few.
    this.fireflies = new Set();
    const fireflyPool = this.rng.shuffle([
      ...ends.filter((c) => !taken.has(cellIndex(maze, c.x, c.y))),
      ...this.solution.slice(3, -2),
    ]);
    for (const cell of fireflyPool) {
      if (this.fireflies.size >= this.spec.fireflies) break;
      const i = cellIndex(maze, cell.x, cell.y);
      if (!taken.has(i)) { this.fireflies.add(i); taken.add(i); }
    }

    // Thorns sit on or beside the solution: the obvious route bites.
    this.thorns = new Set();
    const thornPool = this.rng.shuffle(this.solution.slice(4, -3));
    let lastThornAt = -99;
    for (let i = 0; i < thornPool.length && this.thorns.size < this.spec.thorns; i++) {
      const cell = thornPool[i];
      const idx = cellIndex(maze, cell.x, cell.y);
      if (taken.has(idx) || i - lastThornAt < 4) continue;
      this.thorns.add(idx);
      taken.add(idx);
      lastThornAt = i;
    }

    // Wisps spawn far from the start so the opening seconds are safe.
    this.wisps = [];
    const spawnPool = this.rng.shuffle(
      ends.filter((c) => fromStart[cellIndex(maze, c.x, c.y)] >= farthestDist * 0.55));
    for (let i = 0; i < this.spec.wisps; i++) {
      const home = spawnPool[i % Math.max(1, spawnPool.length)] || this.exit;
      this.wisps.push({
        x: home.x, y: home.y, px: home.x, py: home.y,
        home: { ...home }, target: null, progress: 0,
        speed: 3.1 + this.spec.number * 0.22 + i * 0.18,
      });
    }
  }

  resetRunCounters() {
    this.state = "ready"; // ready -> playing -> finished (paused overlays)
    this.paused = false;
    this.player = {
      x: this.start.x, y: this.start.y,
      px: this.start.x, py: this.start.y,
      facing: DIR.east, target: null, progress: 0,
    };
    this.pathQueue = [];
    this.plannedPath = [];
    this.moves = 0;
    this.score = 0;
    this.firefliesCollected = 0;
    this.fireflyCombo = 0;
    this.hasKey = !this.spec.needsKey;
    this.elapsedMs = 0;
    this.penaltyMs = 0;
    this.compassCharges = this.spec.compassCharges;
    this.breakerCharges = this.spec.breakerCharges;
    this.compassUntilMs = -1;
    this.invulnerableUntilMs = -1;
    this.thornCooldownUntil = new Map();
    this.portalCooldownUntilMs = -1;
    this.bumpCooldownUntilMs = -1;
    this.explored = new Uint8Array(this.maze.cols * this.maze.rows);
    this.particles = [];
    this.floaters = [];
    this.result = null;
    this.markExplored(this.start.x, this.start.y);
  }

  get clockMs() {
    return this.elapsedMs + this.penaltyMs;
  }

  get exitUnlocked() {
    return this.hasKey;
  }

  compassTarget() {
    if (this.spec.needsKey && !this.hasKey && this.key) return this.key;
    return this.exit;
  }

  get compassActive() {
    return this.clockMs < this.compassUntilMs;
  }

  exploredFraction() {
    let seen = 0;
    for (const v of this.explored) if (v) seen++;
    return seen / this.explored.length;
  }

  markExplored(x, y) {
    const dist = distanceField(this.maze, x, y);
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] >= 0 && dist[i] <= 3) this.explored[i] = 1;
    }
  }

  beginRun() {
    if (this.state === "ready") this.state = "playing";
  }

  togglePause() {
    if (this.state !== "playing") return this.paused;
    this.paused = !this.paused;
    return this.paused;
  }

  toast(message) {
    if (this.hooks.onToast) this.hooks.onToast(message);
  }

  addFloater(x, y, text, color) {
    this.floaters.push({ x, y, text, color, ageMs: 0 });
  }

  burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.6 + Math.random() * 1.8;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.7,
        ageMs: 0,
        lifeMs: 550 + Math.random() * 650,
        color,
        size: 0.05 + Math.random() * 0.09,
      });
    }
  }

  // ---- player actions -------------------------------------------------

  planPathTo(x, y) {
    if (this.state !== "playing" || this.paused) return false;
    const from = this.player.target || this.player;
    const path = shortestPath(this.maze, from.x, from.y, x, y);
    if (!path || path.length < 2) return false;
    this.pathQueue = path.slice(1);
    this.plannedPath = path.slice(1);
    return true;
  }

  useCompass() {
    if (this.state !== "playing" || this.paused) return;
    if (this.compassCharges <= 0) {
      this.audio.denied();
      this.toast("No compass charges left");
      return;
    }
    this.compassCharges--;
    this.compassUntilMs = this.clockMs + 5000;
    this.audio.compass();
    const target = this.compassTarget();
    this.toast(target === this.key ? "The compass points to the key" : "The compass points to the EXIT");
  }

  useBreaker() {
    if (this.state !== "playing" || this.paused) return;
    if (this.breakerCharges <= 0) {
      this.audio.denied();
      this.toast("No wall-breaker charges left");
      return;
    }
    const p = this.player;
    if (breakWall(this.maze, p.x, p.y, p.facing)) {
      this.breakerCharges--;
      this.audio.breakWall();
      this.burst(p.x + p.facing.dx * 0.5, p.y + p.facing.dy * 0.5, "#c9b18a", 22);
      this.toast("Wall broken — a shortcut is born");
      this.markExplored(p.x, p.y);
    } else {
      this.audio.denied();
      this.toast("Face a wall to break it");
    }
  }

  // ---- simulation -----------------------------------------------------

  update(dtMs, heldDirection) {
    this.updateParticles(dtMs);
    if (this.state !== "playing" || this.paused) return;
    this.elapsedMs += dtMs;
    this.updatePlayer(dtMs, heldDirection);
    this.updateWisps(dtMs);
    this.checkWispTouch();
  }

  updateParticles(dtMs) {
    for (const p of this.particles) {
      p.ageMs += dtMs;
      p.x += (p.vx * dtMs) / 1000;
      p.y += (p.vy * dtMs) / 1000;
      p.vy += (2.2 * dtMs) / 1000;
    }
    this.particles = this.particles.filter((p) => p.ageMs < p.lifeMs);
    for (const f of this.floaters) f.ageMs += dtMs;
    this.floaters = this.floaters.filter((f) => f.ageMs < 1400);
  }

  updatePlayer(dtMs, heldDirection) {
    const p = this.player;
    if (!p.target) {
      let next = null;
      if (heldDirection) {
        p.facing = heldDirection;
        this.pathQueue = [];
        this.plannedPath = [];
        if (!hasWall(this.maze, p.x, p.y, heldDirection)) {
          next = { x: p.x + heldDirection.dx, y: p.y + heldDirection.dy };
        } else if (this.clockMs > this.bumpCooldownUntilMs) {
          this.bumpCooldownUntilMs = this.clockMs + 280;
          this.audio.bump();
          this.burst(p.x + heldDirection.dx * 0.45, p.y + heldDirection.dy * 0.45, "#8fa3d9", 4);
        }
      } else if (this.pathQueue.length > 0) {
        next = this.pathQueue.shift();
        this.plannedPath = this.pathQueue.slice();
        p.facing = DIRECTIONS.find(
          (d) => p.x + d.dx === next.x && p.y + d.dy === next.y) || p.facing;
      }
      if (next) {
        p.target = next;
        p.progress = 0;
        p.fromX = p.x;
        p.fromY = p.y;
      }
    }
    if (p.target) {
      p.progress += (PLAYER_SPEED * dtMs) / 1000;
      const t = Math.min(1, p.progress);
      // Ease the last stretch so arrivals feel soft, starts feel instant.
      const eased = t < 0.75 ? t : 0.75 + (1 - Math.pow(1 - (t - 0.75) / 0.25, 2)) * 0.25;
      p.px = p.fromX + (p.target.x - p.fromX) * eased;
      p.py = p.fromY + (p.target.y - p.fromY) * eased;
      if (t >= 1) {
        p.x = p.target.x;
        p.y = p.target.y;
        p.px = p.x;
        p.py = p.y;
        p.target = null;
        this.onPlayerArrive();
      }
    }
  }

  onPlayerArrive() {
    const p = this.player;
    this.moves++;
    this.audio.step();
    this.markExplored(p.x, p.y);
    const idx = cellIndex(this.maze, p.x, p.y);

    if (this.fireflies.has(idx)) {
      this.fireflies.delete(idx);
      this.firefliesCollected++;
      this.fireflyCombo++;
      const points = 100 + (this.fireflyCombo - 1) * 25;
      this.score += points;
      this.audio.firefly(this.fireflyCombo);
      this.burst(p.x, p.y, "#ffe066", 16);
      this.addFloater(p.x, p.y - 0.4, "+" + points, "#ffe066");
    } else {
      this.fireflyCombo = 0;
    }

    if (this.key && !this.key.taken && p.x === this.key.x && p.y === this.key.y) {
      this.key.taken = true;
      this.hasKey = true;
      this.score += 250;
      this.audio.keyPickup();
      this.burst(p.x, p.y, "#ffd24d", 26);
      this.addFloater(p.x, p.y - 0.4, "KEY +250", "#ffd24d");
      this.toast("Key in hand — the EXIT door is unlocked");
    }

    if (this.thorns.has(idx) && this.clockMs > (this.thornCooldownUntil.get(idx) || -1)) {
      this.thornCooldownUntil.set(idx, this.clockMs + 4000);
      this.penaltyMs += THORN_PENALTY_MS;
      this.score = Math.max(0, this.score - 50);
      this.audio.sting();
      this.burst(p.x, p.y, "#ff7d9c", 12);
      this.addFloater(p.x, p.y - 0.4, "+3s thorns!", "#ff7d9c");
    }

    if (this.portals && this.clockMs > this.portalCooldownUntilMs) {
      const [a, b] = this.portals;
      const other = (p.x === a.x && p.y === a.y) ? b
        : (p.x === b.x && p.y === b.y) ? a : null;
      if (other) {
        this.portalCooldownUntilMs = this.clockMs + 1500;
        this.burst(p.x, p.y, "#b18cff", 20);
        p.x = other.x; p.y = other.y; p.px = other.x; p.py = other.y;
        this.pathQueue = [];
        this.plannedPath = [];
        this.markExplored(p.x, p.y);
        this.audio.portal();
        this.burst(p.x, p.y, "#b18cff", 20);
        this.toast("Through the moongate");
      }
    }

    if (p.x === this.exit.x && p.y === this.exit.y) {
      if (this.exitUnlocked) {
        this.finishRun();
      } else {
        this.audio.denied();
        this.toast("Locked — fetch the golden key first");
        this.addFloater(p.x, p.y - 0.4, "LOCKED", "#ffd24d");
      }
    }
  }

  updateWisps(dtMs) {
    const toPlayer = distanceField(this.maze, this.player.x, this.player.y);
    for (const wisp of this.wisps) {
      if (!wisp.target) {
        const neighbours = openNeighbours(this.maze, wisp.x, wisp.y);
        if (neighbours.length === 0) continue;
        const distHere = toPlayer[cellIndex(this.maze, wisp.x, wisp.y)];
        let choice;
        if (distHere >= 0 && distHere <= 7) {
          // Hunting: take the neighbour closest to the lantern.
          choice = neighbours.reduce((best, n) =>
            toPlayer[cellIndex(this.maze, n.x, n.y)] <
            toPlayer[cellIndex(this.maze, best.x, best.y)] ? n : best);
        } else {
          const forward = neighbours.filter(
            (n) => !(wisp.lastX === n.x && wisp.lastY === n.y));
          choice = this.wispRng.pick(forward.length > 0 ? forward : neighbours);
        }
        wisp.lastX = wisp.x;
        wisp.lastY = wisp.y;
        wisp.target = { x: choice.x, y: choice.y };
        wisp.fromX = wisp.x;
        wisp.fromY = wisp.y;
        wisp.progress = 0;
      }
      wisp.progress += (wisp.speed * dtMs) / 1000;
      const t = Math.min(1, wisp.progress);
      wisp.px = wisp.fromX + (wisp.target.x - wisp.fromX) * t;
      wisp.py = wisp.fromY + (wisp.target.y - wisp.fromY) * t;
      if (t >= 1) {
        wisp.x = wisp.target.x;
        wisp.y = wisp.target.y;
        wisp.target = null;
      }
    }
  }

  checkWispTouch() {
    if (this.clockMs < this.invulnerableUntilMs) return;
    for (const wisp of this.wisps) {
      const dx = wisp.px - this.player.px;
      const dy = wisp.py - this.player.py;
      if (dx * dx + dy * dy < 0.2) {
        this.penaltyMs += WISP_PENALTY_MS;
        this.score = Math.max(0, this.score - 150);
        this.invulnerableUntilMs = this.clockMs + 2500;
        this.audio.wispTouch();
        this.burst(this.player.px, this.player.py, "#b18cff", 24);
        this.addFloater(this.player.px, this.player.py - 0.5, "+5s wisp!", "#cdb2ff");
        this.toast("The wisp stole 5 seconds of your light");
        // Banish the wisp home so one touch cannot chain into three.
        wisp.x = wisp.home.x; wisp.y = wisp.home.y;
        wisp.px = wisp.home.x; wisp.py = wisp.home.y;
        wisp.target = null;
        break;
      }
    }
  }

  finishRun() {
    this.state = "finished";
    const seconds = this.clockMs / 1000;
    const timeBonus = Math.max(0, Math.round((this.spec.parSeconds - seconds) * 10));
    const routeBonus = Math.max(0, (this.optimalMoves * 2 - this.moves) * 2);
    this.score += timeBonus + routeBonus + 500;
    let stars = 1;
    if (seconds <= this.spec.parSeconds) stars++;
    if (this.firefliesCollected >= Math.ceil(this.spec.fireflies * 0.7) &&
        this.moves <= this.optimalMoves * 1.6) stars++;
    this.result = {
      seconds,
      moves: this.moves,
      optimalMoves: this.optimalMoves,
      fireflies: this.firefliesCollected,
      firefliesTotal: this.spec.fireflies,
      score: this.score,
      timeBonus,
      routeBonus,
      stars,
      explored: this.exploredFraction(),
    };
    this.audio.win();
    this.burst(this.exit.x, this.exit.y, "#7dffb0", 60);
    this.burst(this.exit.x, this.exit.y, "#ffd24d", 40);
    if (this.hooks.onFinish) this.hooks.onFinish(this.result);
  }

  // Deterministic staging for screenshots: walk the true solution partway
  // (or all the way), applying the same pickups and map-filling a real
  // run would, so the captured frame is the game mid-run, not a mock.
  stageAlongSolution(fraction, seconds) {
    this.beginRun();
    // Preset the clock before walking so a staged finish reports the
    // staged time (plus whatever thorn/wisp penalties the walk earns).
    this.elapsedMs = seconds * 1000;
    const steps = Math.max(1, Math.floor(this.optimalMoves * fraction));
    const silent = this.audio;
    this.audio = { step() {}, firefly() {}, keyPickup() {}, sting() {},
      denied() {}, portal() {}, win() {}, bump() {}, compass() {},
      breakWall() {}, wispTouch() {} };
    for (let i = 1; i <= steps && i < this.solution.length; i++) {
      const cell = this.solution[i];
      this.player.x = cell.x;
      this.player.y = cell.y;
      this.player.px = cell.x;
      this.player.py = cell.y;
      const prev = this.solution[i - 1];
      this.player.facing = DIRECTIONS.find(
        (d) => prev.x + d.dx === cell.x && prev.y + d.dy === cell.y) || DIR.east;
      this.onPlayerArrive();
      if (this.state === "finished") break;
    }
    this.audio = silent;
    // A real run's floaters fade in a second; a staged frame would show
    // every pickup at once. Clear them and leave one fresh sparkle.
    this.floaters = [];
    this.particles = [];
    if (this.state !== "finished") {
      this.burst(this.player.x, this.player.y, "#ffd98a", 10);
    }
    // Park one wisp a few cells ahead so the threat reads in the frame.
    if (this.wisps.length > 0) {
      const ahead = this.solution[Math.min(this.solution.length - 2, steps + 5)];
      const wisp = this.wisps[0];
      wisp.x = ahead.x; wisp.y = ahead.y; wisp.px = ahead.x; wisp.py = ahead.y;
      wisp.target = null;
    }
    if (this.state !== "finished") this.state = "playing";
  }
}

export function formatClock(ms) {
  const totalTenths = Math.floor(ms / 100);
  const minutes = Math.floor(totalTenths / 600);
  const seconds = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  return minutes + ":" + String(seconds).padStart(2, "0") + "." + tenths;
}
