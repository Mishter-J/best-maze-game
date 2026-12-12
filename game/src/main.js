// main.js — boots Lanternfall Labyrinth, wires input, audio, HUD and the
// renderer together, and runs the frame loop. URL parameters stage the
// game deterministically for screenshots (?seed=7&level=3&shot=play);
// without them it is simply the game, menu first.

import { levelSpec } from "./levels.js";
import { MazeRun } from "./game-state.js";
import { MazeRenderer } from "./renderer.js";
import { Hud } from "./hud.js";
import { Input } from "./input.js";
import { LanternAudio } from "./audio.js";

const params = new URLSearchParams(window.location.search);
const baseSeed = params.get("seed") || "lanternfall";
const shotMode = params.get("shot"); // menu | play | hard | finish
const startLevel = Math.max(1, parseInt(params.get("level") || "1", 10) || 1);

const stageCanvas = document.getElementById("stage");
const minimapCanvas = document.getElementById("minimap");
const renderer = new MazeRenderer(stageCanvas, minimapCanvas);
const hud = new Hud();
const audio = new LanternAudio();

let run = null;
let carriedScore = 0;
let staged = false;

function newRun(levelNumber) {
  run = new MazeRun(levelSpec(levelNumber), baseSeed, audio, {
    onToast: (message) => hud.toast(message),
    onFinish: () => {
      hud.update(run);
      hud.showFinish(run, () => {
        carriedScore = run.score;
        newRun(run.spec.number + 1);
        beginPlay();
      });
    },
  });
  run.score = carriedScore;
  hud.update(run);
  return run;
}

function beginPlay() {
  audio.ensureStarted();
  hud.hideOverlay();
  run.beginRun();
  hud.update(run);
}

function restartLevel() {
  const level = run.spec.number;
  newRun(level);
  beginPlay();
  hud.toast("Level " + level + " — same maze, faster feet");
}

const input = new Input(stageCanvas, {
  onAnyInput() {
    audio.ensureStarted();
    if (run.state === "ready") beginPlay();
  },
  onStageClick(clientX, clientY) {
    audio.ensureStarted();
    if (run.state === "ready") { beginPlay(); return; }
    const cell = renderer.cellAtPixel(run, clientX, clientY);
    if (cell && run.planPathTo(cell.x, cell.y)) {
      hud.toast("Pathfinding to (" + (cell.x + 1) + ", " + (cell.y + 1) + ")");
    }
  },
  onConfirm() {
    audio.ensureStarted();
    if (run.state === "ready") beginPlay();
    else if (run.state === "finished") {
      carriedScore = run.score;
      newRun(run.spec.number + 1);
      beginPlay();
    } else if (run.paused) togglePause();
  },
  onCompass() {
    audio.ensureStarted();
    run.useCompass();
    hud.update(run);
  },
  onBreaker() {
    audio.ensureStarted();
    run.useBreaker();
    hud.update(run);
  },
  onPause() {
    togglePause();
  },
  onRestart() {
    if (run.state === "playing" || run.state === "finished") restartLevel();
  },
  onMute() {
    const muted = audio.toggleMute();
    hud.toast(muted ? "Sound off" : "Sound on");
  },
});

function togglePause() {
  if (run.state !== "playing") return;
  const paused = run.togglePause();
  if (paused) hud.showPause(togglePause);
  else hud.hideOverlay();
}

document.getElementById("btn-compass").addEventListener("click", () => {
  audio.ensureStarted();
  if (run.state === "ready") beginPlay();
  run.useCompass();
  hud.update(run);
});
document.getElementById("btn-breaker").addEventListener("click", () => {
  audio.ensureStarted();
  if (run.state === "ready") beginPlay();
  run.useBreaker();
  hud.update(run);
});
document.getElementById("btn-restart").addEventListener("click", () => {
  audio.ensureStarted();
  restartLevel();
});

// Screenshot staging: real game states, reached by really walking the
// solution, frozen at a fixed animation clock so frames are stable.
function stageShot(mode) {
  staged = true;
  if (mode === "menu") {
    newRun(startLevel);
    hud.update(run);
    hud.showMenu(run, beginPlay);
  } else if (mode === "finish") {
    newRun(startLevel);
    if (run.key) { run.key.taken = true; run.hasKey = true; }
    run.stageAlongSolution(1, 54);
    hud.update(run);
    if (run.result) {
      hud.showFinish(run, () => {});
    }
  } else if (mode === "hard") {
    newRun(Math.max(startLevel, 4));
    run.stageAlongSolution(0.42, 74);
    run.compassUntilMs = run.clockMs + 60000;
    hud.update(run);
    hud.hideOverlay();
  } else {
    // play: mid-run on the requested level, compass arrow showing.
    newRun(startLevel);
    run.stageAlongSolution(0.48, 41);
    run.compassUntilMs = run.clockMs + 60000;
    hud.update(run);
    hud.hideOverlay();
  }
}

if (shotMode) {
  stageShot(shotMode);
} else {
  newRun(startLevel);
  hud.showMenu(run, beginPlay);
}

// Exposed for the screenshot harness and curious consoles.
window.__lanternfall = { get run() { return run; } };

let lastFrameMs = performance.now();
function frame(nowMs) {
  const dtMs = Math.min(100, nowMs - lastFrameMs);
  lastFrameMs = nowMs;
  if (!staged) {
    run.update(dtMs, input.heldDirection());
    hud.update(run);
  }
  renderer.draw(run, staged ? 4200 : nowMs);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
