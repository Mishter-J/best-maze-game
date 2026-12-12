// hud.js — the sidebar numbers and the overlay cards (menu, pause,
// finish). Everything a screenshot must prove at a glance lives here:
// the timer, the move count, the score, and what to do next.

import { formatClock } from "./game-state.js";

function el(id) {
  return document.getElementById(id);
}

export class Hud {
  constructor() {
    this.level = el("hud-level");
    this.levelName = el("hud-level-name");
    this.time = el("hud-time");
    this.moves = el("hud-moves");
    this.score = el("hud-score");
    this.stars = el("hud-stars");
    this.objective = el("objective");
    this.exploredPct = el("explored-pct");
    this.toolsLine = el("tools-line");
    this.overlay = el("overlay");
    this.overlayKicker = el("overlay-kicker");
    this.overlayTitle = el("overlay-title");
    this.overlayStars = el("overlay-stars");
    this.overlayBody = el("overlay-body");
    this.overlayButton = el("overlay-button");
    this.overlayHint = el("overlay-hint");
    this.toastBox = el("toast");
    this.toastTimer = null;
    this.lastObjective = "";
  }

  toast(message) {
    this.toastBox.textContent = message;
    this.toastBox.classList.add("visible");
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastBox.classList.remove("visible"), 2600);
  }

  objectiveText(run) {
    if (run.state === "finished") return "Out! The lantern survives another night.";
    if (run.spec.needsKey && !run.hasKey) {
      return "Fetch the <span class=\"key-word\">golden KEY</span>, then reach the " +
        "<span class=\"exit-word\">EXIT</span> door.";
    }
    if (run.spec.needsKey && run.hasKey) {
      return "Key in hand — run for the glowing <span class=\"exit-word\">EXIT</span> door!";
    }
    return "Find the glowing <span class=\"exit-word\">EXIT</span> door. " +
      "Fireflies are worth 100 each.";
  }

  update(run) {
    this.level.textContent = String(run.spec.number);
    this.levelName.textContent = run.spec.name;
    this.time.textContent = formatClock(run.clockMs);
    this.moves.textContent = String(run.moves);
    this.score.textContent = String(run.score);
    this.stars.innerHTML = run.firefliesCollected +
      "<small> / " + run.spec.fireflies + "</small>";
    const objective = this.objectiveText(run);
    if (objective !== this.lastObjective) {
      this.objective.innerHTML = objective;
      this.lastObjective = objective;
    }
    this.exploredPct.textContent = Math.round(run.exploredFraction() * 100) + "%";
    const par = run.spec.parSeconds;
    this.toolsLine.innerHTML =
      "🧭 Compass <b>×" + run.compassCharges + "</b> &nbsp;·&nbsp; " +
      "⛏ Wall-breaker <b>×" + run.breakerCharges + "</b><br>" +
      "Par time <b>" + Math.floor(par / 60) + ":" + String(par % 60).padStart(2, "0") +
      "</b> · shortest route <b>" + run.optimalMoves + " moves</b>";
  }

  showMenu(run, onStart) {
    this.overlayKicker.textContent = "A timed maze escape · Level " + run.spec.number;
    this.overlayTitle.textContent = "Lanternfall Labyrinth";
    this.overlayStars.innerHTML = "";
    this.overlayBody.innerHTML =
      run.spec.intro + "<br><br>" +
      "Walk with <b>WASD / arrows</b> or <b>click</b> a corridor to pathfind. " +
      "The map fills as you explore; every wrong turn costs time on the clock.";
    this.overlayButton.textContent = "Light the lantern — Level " + run.spec.number;
    this.overlayHint.textContent = "Enter to start · C compass · B break wall · P pause · M mute";
    this.overlayButton.onclick = onStart;
    this.overlay.classList.add("visible");
  }

  showPause(onResume) {
    this.overlayKicker.textContent = "Paused";
    this.overlayTitle.textContent = "The lantern rests";
    this.overlayStars.innerHTML = "";
    this.overlayBody.innerHTML = "The clock is stopped. The wisps wait. They are polite like that.";
    this.overlayButton.textContent = "Keep walking";
    this.overlayHint.textContent = "P or Enter to resume";
    this.overlayButton.onclick = onResume;
    this.overlay.classList.add("visible");
  }

  showFinish(run, onNext) {
    const r = run.result;
    this.overlayKicker.textContent = "Level " + run.spec.number + " complete — " + run.spec.name;
    this.overlayTitle.textContent = "You found the way out!";
    let starsHtml = "";
    for (let i = 0; i < 3; i++) {
      starsHtml += i < r.stars ? "★" : "<span class=\"dim\">★</span>";
    }
    this.overlayStars.innerHTML = starsHtml;
    this.overlayBody.innerHTML =
      "<div class=\"big-stats\">" +
      "<div><div class=\"num\">" + formatClock(r.seconds * 1000) + "</div><div class=\"cap\">Time</div></div>" +
      "<div><div class=\"num\">" + r.moves + "</div><div class=\"cap\">Moves</div></div>" +
      "<div><div class=\"num\">" + r.score + "</div><div class=\"cap\">Score</div></div>" +
      "</div>" +
      "Fireflies " + r.fireflies + " / " + r.firefliesTotal +
      " · map explored " + Math.round(r.explored * 100) + "%" +
      " · shortest route " + r.optimalMoves + " moves<br>" +
      "Time bonus +" + r.timeBonus + " · route bonus +" + r.routeBonus +
      " · escape bonus +500";
    this.overlayButton.textContent = "Next level — deeper in";
    this.overlayHint.textContent = "Enter for the next level · R to replay this one faster";
    this.overlayButton.onclick = onNext;
    this.overlay.classList.add("visible");
  }

  hideOverlay() {
    this.overlay.classList.remove("visible");
  }

  get overlayVisible() {
    return this.overlay.classList.contains("visible");
  }
}
