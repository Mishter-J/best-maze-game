// renderer.js — draws the labyrinth at night: emerald hedges on indigo
// stone, a lantern glow around the bearer, and an exit door that can be
// found at a glance. Also draws the minimap that fills as you walk.

import { DIR, hasWall, cellIndex } from "./maze-generator.js";

function cellHash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export class MazeRenderer {
  constructor(stageCanvas, minimapCanvas) {
    this.stage = stageCanvas;
    this.ctx = stageCanvas.getContext("2d");
    this.minimap = minimapCanvas;
    this.mapCtx = minimapCanvas.getContext("2d");
  }

  layout(maze) {
    const w = this.stage.width;
    const h = this.stage.height;
    const cell = Math.min(w / maze.cols, h / maze.rows);
    return {
      cell,
      originX: (w - cell * maze.cols) / 2,
      originY: (h - cell * maze.rows) / 2,
    };
  }

  cellCenter(layout, x, y) {
    return {
      cx: layout.originX + (x + 0.5) * layout.cell,
      cy: layout.originY + (y + 0.5) * layout.cell,
    };
  }

  cellAtPixel(run, px, py) {
    const layout = this.layout(run.maze);
    const rect = this.stage.getBoundingClientRect();
    const scaleX = this.stage.width / rect.width;
    const scaleY = this.stage.height / rect.height;
    const x = Math.floor(((px - rect.left) * scaleX - layout.originX) / layout.cell);
    const y = Math.floor(((py - rect.top) * scaleY - layout.originY) / layout.cell);
    if (x < 0 || y < 0 || x >= run.maze.cols || y >= run.maze.rows) return null;
    return { x, y };
  }

  draw(run, nowMs) {
    const ctx = this.ctx;
    const maze = run.maze;
    const layout = this.layout(maze);
    this.drawBackdrop(ctx, layout, maze);
    this.drawFloor(ctx, run, layout);
    this.drawPlannedPath(ctx, run, layout, nowMs);
    this.drawWalls(ctx, run, layout);
    // Pickups, labels and the door draw after the hedges so a KEY or
    // EXIT label is never buried under a wall crest.
    this.drawStartLabel(ctx, run, layout);
    this.drawPickups(ctx, run, layout, nowMs);
    this.drawExit(ctx, run, layout, nowMs);
    this.drawWisps(ctx, run, layout, nowMs);
    this.drawPlayer(ctx, run, layout, nowMs);
    this.drawLanternGlow(ctx, run, layout);
    this.drawCompass(ctx, run, layout, nowMs);
    this.drawParticles(ctx, run, layout);
    this.drawFloaters(ctx, run, layout);
    this.drawMinimap(run, nowMs);
  }

  drawBackdrop(ctx, layout, maze) {
    const { width, height } = this.stage;
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#16224c");
    sky.addColorStop(1, "#0c1330");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    // A scatter of faint stars in the margins around the maze.
    ctx.fillStyle = "rgba(220,230,255,0.5)";
    for (let i = 0; i < 90; i++) {
      const sx = cellHash(i, 7, 3) * width;
      const sy = cellHash(i, 13, 5) * height;
      const inMaze = sx > layout.originX && sx < layout.originX + layout.cell * maze.cols &&
        sy > layout.originY && sy < layout.originY + layout.cell * maze.rows;
      if (!inMaze) ctx.fillRect(sx, sy, 2, 2);
    }
  }

  drawFloor(ctx, run, layout) {
    const maze = run.maze;
    const { cell } = layout;
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        const px = layout.originX + x * cell;
        const py = layout.originY + y * cell;
        const explored = run.explored[cellIndex(maze, x, y)] === 1;
        const checker = (x + y) % 2 === 0;
        ctx.fillStyle = explored
          ? (checker ? "#2a3768" : "#25315e")
          : (checker ? "#1d2850" : "#1a2447");
        ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
        // Worn flagstone speckle, fixed per cell so it never shimmers.
        if (cellHash(x, y, 11) > 0.55) {
          ctx.fillStyle = explored ? "rgba(190,205,255,0.13)" : "rgba(160,180,240,0.07)";
          const sx = px + cell * (0.2 + cellHash(x, y, 12) * 0.55);
          const sy = py + cell * (0.2 + cellHash(x, y, 13) * 0.55);
          ctx.beginPath();
          ctx.ellipse(sx, sy, cell * 0.13, cell * 0.08, cellHash(x, y, 14) * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  drawStartLabel(ctx, run, layout) {
    const { cell } = layout;
    const start = this.cellCenter(layout, run.start.x, run.start.y);
    ctx.fillStyle = "rgba(255,217,138,0.95)";
    ctx.font = "bold " + Math.max(11, cell * 0.34) + "px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const startLabelX = Math.max(start.cx, layout.originX + cell * 0.85);
    ctx.fillText("START", startLabelX, start.cy + cell * 0.02);
  }

  drawPlannedPath(ctx, run, layout, nowMs) {
    if (run.plannedPath.length === 0) return;
    const { cell } = layout;
    ctx.fillStyle = "rgba(255,217,138,0.85)";
    run.plannedPath.forEach((step, i) => {
      const { cx, cy } = this.cellCenter(layout, step.x, step.y);
      const pulse = 0.16 + 0.05 * Math.sin(nowMs / 160 - i * 0.7);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * pulse, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  drawPickups(ctx, run, layout, nowMs) {
    const maze = run.maze;
    const { cell } = layout;

    for (const idx of run.thorns) {
      const x = idx % maze.cols;
      const y = Math.floor(idx / maze.cols);
      const { cx, cy } = this.cellCenter(layout, x, y);
      ctx.strokeStyle = "#ff7d9c";
      ctx.lineWidth = Math.max(2, cell * 0.07);
      ctx.lineCap = "round";
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2 + cellHash(x, y, 21) * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(angle) * cell * 0.34, cy + Math.sin(angle) * cell * 0.34);
        ctx.stroke();
      }
      ctx.fillStyle = "#c22e57";
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    if (run.portals) {
      for (const portal of run.portals) {
        const { cx, cy } = this.cellCenter(layout, portal.x, portal.y);
        const spin = nowMs / 420;
        for (let ring = 0; ring < 3; ring++) {
          ctx.strokeStyle = ["#b18cff", "#8f6bff", "#d9c6ff"][ring];
          ctx.lineWidth = Math.max(2, cell * 0.07);
          ctx.beginPath();
          ctx.arc(cx, cy, cell * (0.38 - ring * 0.1),
            spin + ring * 2.1, spin + ring * 2.1 + Math.PI * 1.35);
          ctx.stroke();
        }
        ctx.fillStyle = "rgba(177,140,255,0.35)";
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const idx of run.fireflies) {
      const x = idx % maze.cols;
      const y = Math.floor(idx / maze.cols);
      const { cx, cy } = this.cellCenter(layout, x, y);
      const bob = Math.sin(nowMs / 380 + cellHash(x, y, 31) * 9) * cell * 0.07;
      const glow = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, cell * 0.52);
      glow.addColorStop(0, "rgba(255,224,102,0.85)");
      glow.addColorStop(1, "rgba(255,224,102,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy + bob, cell * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff3b0";
      ctx.beginPath();
      ctx.arc(cx, cy + bob, cell * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath();
      ctx.ellipse(cx - cell * 0.15, cy + bob - cell * 0.12, cell * 0.13, cell * 0.06, -0.6, 0, Math.PI * 2);
      ctx.ellipse(cx + cell * 0.15, cy + bob - cell * 0.12, cell * 0.13, cell * 0.06, 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (run.key && !run.key.taken) {
      const { cx, cy } = this.cellCenter(layout, run.key.x, run.key.y);
      const bob = Math.sin(nowMs / 300) * cell * 0.05;
      const glow = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, cell * 0.62);
      glow.addColorStop(0, "rgba(255,210,77,0.8)");
      glow.addColorStop(1, "rgba(255,210,77,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy + bob, cell * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffd24d";
      ctx.lineWidth = Math.max(3, cell * 0.11);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx - cell * 0.14, cy + bob - cell * 0.1, cell * 0.16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - cell * 0.02, cy + bob + cell * 0.02);
      ctx.lineTo(cx + cell * 0.3, cy + bob + cell * 0.3);
      ctx.moveTo(cx + cell * 0.18, cy + bob + cell * 0.18);
      ctx.lineTo(cx + cell * 0.3, cy + bob + cell * 0.08);
      ctx.moveTo(cx + cell * 0.26, cy + bob + cell * 0.26);
      ctx.lineTo(cx + cell * 0.38, cy + bob + cell * 0.16);
      ctx.stroke();
      ctx.fillStyle = "#ffe9a8";
      ctx.font = "bold " + Math.max(11, cell * 0.36) + "px Georgia, serif";
      ctx.textAlign = "center";
      const keyLabelY = Math.max(cy - cell * 0.42 + bob, layout.originY + cell * 0.3);
      ctx.fillText("KEY", cx, keyLabelY);
    }
  }

  drawExit(ctx, run, layout, nowMs) {
    const { cell } = layout;
    const { cx, cy } = this.cellCenter(layout, run.exit.x, run.exit.y);
    const unlocked = run.exitUnlocked;
    const pulse = 0.5 + 0.5 * Math.sin(nowMs / 340);

    // Beacon of light so the way out is findable across the whole maze.
    const beacon = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * (1.7 + pulse * 0.35));
    beacon.addColorStop(0, unlocked ? "rgba(125,255,176,0.55)" : "rgba(255,210,77,0.4)");
    beacon.addColorStop(1, "rgba(125,255,176,0)");
    ctx.fillStyle = beacon;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * (1.7 + pulse * 0.35), 0, Math.PI * 2);
    ctx.fill();

    // Arched door.
    const w = cell * 0.72;
    const h = cell * 0.92;
    const x0 = cx - w / 2;
    const y0 = cy - h / 2;
    ctx.fillStyle = unlocked ? "#0d5c33" : "#5c4a0d";
    ctx.strokeStyle = unlocked ? "#7dffb0" : "#ffd24d";
    ctx.lineWidth = Math.max(2.5, cell * 0.09);
    ctx.beginPath();
    ctx.moveTo(x0, y0 + h);
    ctx.lineTo(x0, y0 + w / 2);
    ctx.arc(cx, y0 + w / 2, w / 2, Math.PI, 0);
    ctx.lineTo(x0 + w, y0 + h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = unlocked ? "rgba(190,255,215,0.85)" : "rgba(255,233,168,0.85)";
    ctx.lineWidth = Math.max(1.5, cell * 0.045);
    ctx.beginPath();
    ctx.moveTo(cx, y0 + cell * 0.08);
    ctx.lineTo(cx, y0 + h);
    ctx.stroke();

    if (!unlocked) {
      // Padlock.
      ctx.fillStyle = "#ffd24d";
      const lw = cell * 0.34;
      const lh = cell * 0.28;
      ctx.fillRect(cx - lw / 2, cy - lh / 2 + cell * 0.06, lw, lh);
      ctx.strokeStyle = "#ffd24d";
      ctx.lineWidth = Math.max(2.5, cell * 0.08);
      ctx.beginPath();
      ctx.arc(cx, cy + cell * 0.06, cell * 0.13, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = "#3a2c05";
      ctx.beginPath();
      ctx.arc(cx, cy + cell * 0.13, cell * 0.055, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#d8ffe6";
      ctx.beginPath();
      ctx.arc(cx + cell * 0.16, cy + cell * 0.08, cell * 0.06, 0, Math.PI * 2);
      ctx.arc(cx - cell * 0.16, cy + cell * 0.08, cell * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = "bold " + Math.max(13, cell * 0.44) + "px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(4,20,10,0.75)";
    const label = "EXIT";
    const textW = ctx.measureText(label).width;
    // Keep the label inside the maze even when the door sits in a corner.
    const labelX = Math.min(
      Math.max(cx, layout.originX + textW / 2 + 9),
      layout.originX + layout.cell * run.maze.cols - textW / 2 - 9);
    const labelY = Math.max(cy - cell * 0.78, layout.originY + cell * 0.3);
    ctx.fillRect(labelX - textW / 2 - 7, labelY - cell * 0.27, textW + 14, cell * 0.54);
    ctx.fillStyle = unlocked ? "#7dffb0" : "#ffd24d";
    ctx.fillText(label, labelX, labelY + 1);
  }

  drawWalls(ctx, run, layout) {
    const maze = run.maze;
    const { cell } = layout;
    const segments = [];
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        const px = layout.originX + x * cell;
        const py = layout.originY + y * cell;
        if (hasWall(maze, x, y, DIR.north)) segments.push([px, py, px + cell, py]);
        if (hasWall(maze, x, y, DIR.west)) segments.push([px, py, px, py + cell]);
        if (x === maze.cols - 1 && hasWall(maze, x, y, DIR.east)) {
          segments.push([px + cell, py, px + cell, py + cell]);
        }
        if (y === maze.rows - 1 && hasWall(maze, x, y, DIR.south)) {
          segments.push([px, py + cell, px + cell, py + cell]);
        }
      }
    }
    const strokeAll = (width, style, dy) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const [x1, y1, x2, y2] of segments) {
        ctx.moveTo(x1, y1 + dy);
        ctx.lineTo(x2, y2 + dy);
      }
      ctx.stroke();
    };
    strokeAll(cell * 0.42, "#0a2e1e", cell * 0.05); // hedge shadow
    strokeAll(cell * 0.36, "#175c3a", 0);           // hedge body
    strokeAll(cell * 0.2, "#22784c", -cell * 0.04); // lit leaves
    strokeAll(cell * 0.07, "#35a566", -cell * 0.1); // moonlit crest

    // Leaf speckles along the hedges.
    ctx.fillStyle = "rgba(140,230,170,0.5)";
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (cellHash(x, y, 41) < 0.45) continue;
        const px = layout.originX + (x + cellHash(x, y, 42)) * cell;
        const py = layout.originY + y * cell;
        if (hasWall(maze, x, y, DIR.north)) {
          ctx.beginPath();
          ctx.arc(px, py - cell * 0.06, Math.max(1.4, cell * 0.045), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  drawWisps(ctx, run, layout, nowMs) {
    const { cell } = layout;
    for (const wisp of run.wisps) {
      const cx = layout.originX + (wisp.px + 0.5) * cell;
      const cy = layout.originY + (wisp.py + 0.5) * cell +
        Math.sin(nowMs / 260 + wisp.home.x) * cell * 0.05;
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.62);
      glow.addColorStop(0, "rgba(150,100,255,0.65)");
      glow.addColorStop(1, "rgba(150,100,255,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.62, 0, Math.PI * 2);
      ctx.fill();
      // Tattered cloak body.
      ctx.fillStyle = "#3b2470";
      ctx.beginPath();
      ctx.arc(cx, cy - cell * 0.06, cell * 0.3, Math.PI, 0);
      for (let i = 0; i <= 4; i++) {
        const fx = cx + cell * 0.3 - (i / 4) * cell * 0.6;
        const fy = cy + cell * (i % 2 === 0 ? 0.34 : 0.18) +
          Math.sin(nowMs / 180 + i * 1.7) * cell * 0.03;
        ctx.lineTo(fx, fy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#8f6bff";
      ctx.lineWidth = Math.max(1.5, cell * 0.045);
      ctx.stroke();
      // Eyes that track the lantern.
      const lookX = Math.sign(run.player.px - wisp.px) * cell * 0.045;
      const lookY = Math.sign(run.player.py - wisp.py) * cell * 0.045;
      ctx.fillStyle = "#e6dcff";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + side * cell * 0.12 + lookX, cy - cell * 0.1 + lookY, cell * 0.065, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#1c0f3d";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + side * cell * 0.12 + lookX * 1.7, cy - cell * 0.1 + lookY * 1.7, cell * 0.032, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawPlayer(ctx, run, layout, nowMs) {
    const { cell } = layout;
    const p = run.player;
    const cx = layout.originX + (p.px + 0.5) * cell;
    const moving = p.target !== null;
    const bob = moving ? Math.abs(Math.sin(nowMs / 90)) * cell * 0.05 : Math.sin(nowMs / 500) * cell * 0.02;
    const cy = layout.originY + (p.py + 0.5) * cell - bob;
    const invulnerable = run.clockMs < run.invulnerableUntilMs;
    if (invulnerable && Math.floor(nowMs / 120) % 2 === 0) ctx.globalAlpha = 0.45;

    // Shadow.
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + cell * 0.36 + bob, cell * 0.26, cell * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = "#b3541e";
    ctx.beginPath();
    ctx.moveTo(cx, cy - cell * 0.34);
    ctx.quadraticCurveTo(cx + cell * 0.34, cy + cell * 0.05, cx + cell * 0.28, cy + cell * 0.36);
    ctx.lineTo(cx - cell * 0.28, cy + cell * 0.36);
    ctx.quadraticCurveTo(cx - cell * 0.34, cy + cell * 0.05, cx, cy - cell * 0.34);
    ctx.fill();
    ctx.strokeStyle = "#7a3410";
    ctx.lineWidth = Math.max(1.5, cell * 0.04);
    ctx.stroke();
    // Hood and face.
    ctx.fillStyle = "#8a3f14";
    ctx.beginPath();
    ctx.arc(cx, cy - cell * 0.18, cell * 0.21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd9b3";
    ctx.beginPath();
    ctx.arc(cx + p.facing.dx * cell * 0.05, cy - cell * 0.14 + p.facing.dy * cell * 0.04,
      cell * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2b1a0c";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + side * cell * 0.055 + p.facing.dx * cell * 0.06,
        cy - cell * 0.15 + p.facing.dy * cell * 0.05, cell * 0.022, 0, Math.PI * 2);
      ctx.fill();
    }
    // The lantern, held toward the facing direction.
    const lx = cx + (p.facing.dx !== 0 ? p.facing.dx * cell * 0.34 : cell * 0.3);
    const ly = cy + cell * 0.12 + p.facing.dy * cell * 0.16;
    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, cell * 0.55);
    glow.addColorStop(0, "rgba(255,196,86,0.95)");
    glow.addColorStop(1, "rgba(255,196,86,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly, cell * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3a2c05";
    ctx.fillRect(lx - cell * 0.09, ly - cell * 0.13, cell * 0.18, cell * 0.26);
    ctx.fillStyle = "#ffd98a";
    ctx.fillRect(lx - cell * 0.06, ly - cell * 0.09, cell * 0.12, cell * 0.18);
    ctx.globalAlpha = 1;
  }

  drawLanternGlow(ctx, run, layout) {
    const { cell } = layout;
    const cx = layout.originX + (run.player.px + 0.5) * cell;
    const cy = layout.originY + (run.player.py + 0.5) * cell;
    const glow = ctx.createRadialGradient(cx, cy, cell * 0.4, cx, cy, cell * 4.2);
    glow.addColorStop(0, "rgba(255,205,110,0.16)");
    glow.addColorStop(1, "rgba(255,205,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, this.stage.width, this.stage.height);
  }

  drawCompass(ctx, run, layout, nowMs) {
    if (!run.compassActive) return;
    const { cell } = layout;
    const target = run.compassTarget();
    const from = {
      x: layout.originX + (run.player.px + 0.5) * cell,
      y: layout.originY + (run.player.py + 0.5) * cell,
    };
    const to = this.cellCenter(layout, target.x, target.y);
    const angle = Math.atan2(to.cy - from.y, to.cx - from.x);
    const ax = from.x + Math.cos(angle) * cell * 1.05;
    const ay = from.y + Math.sin(angle) * cell * 1.05;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.fillStyle = "#ffd24d";
    ctx.strokeStyle = "#7a4d12";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cell * 0.42, 0);
    ctx.lineTo(-cell * 0.26, -cell * 0.24);
    ctx.lineTo(-cell * 0.1, 0);
    ctx.lineTo(-cell * 0.26, cell * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // Pulsing ring on the target itself.
    ctx.strokeStyle = "rgba(255,210,77,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(to.cx, to.cy, cell * (0.55 + 0.14 * Math.sin(nowMs / 180)), 0, Math.PI * 2);
    ctx.stroke();
  }

  drawParticles(ctx, run, layout) {
    const { cell } = layout;
    for (const p of run.particles) {
      const fade = 1 - p.ageMs / p.lifeMs;
      ctx.globalAlpha = Math.max(0, fade);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(layout.originX + (p.x + 0.5) * cell,
        layout.originY + (p.y + 0.5) * cell, Math.max(1.5, p.size * cell), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawFloaters(ctx, run, layout) {
    const { cell } = layout;
    ctx.font = "bold " + Math.max(15, cell * 0.5) + "px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const f of run.floaters) {
      const rise = (f.ageMs / 1400) * cell * 0.9;
      ctx.globalAlpha = Math.max(0, 1 - f.ageMs / 1400);
      const cx = layout.originX + (f.x + 0.5) * cell;
      const cy = layout.originY + (f.y + 0.5) * cell - rise;
      ctx.strokeStyle = "rgba(5,8,22,0.85)";
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, cx, cy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, cx, cy);
    }
    ctx.globalAlpha = 1;
  }

  drawMinimap(run, nowMs) {
    const ctx = this.minimap.getContext("2d");
    const maze = run.maze;
    const w = this.minimap.width;
    const h = this.minimap.height;
    ctx.fillStyle = "#0a0f24";
    ctx.fillRect(0, 0, w, h);
    const cell = Math.min(w / maze.cols, h / maze.rows);
    const ox = (w - cell * maze.cols) / 2;
    const oy = (h - cell * maze.rows) / 2;
    const seen = (x, y) => run.explored[cellIndex(maze, x, y)] === 1;

    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (!seen(x, y)) continue;
        ctx.fillStyle = "#33477f";
        ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
      }
    }
    ctx.strokeStyle = "#7fe0a8";
    ctx.lineWidth = Math.max(1.4, cell * 0.16);
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (!seen(x, y)) continue;
        const px = ox + x * cell;
        const py = oy + y * cell;
        if (hasWall(maze, x, y, DIR.north)) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
        if (hasWall(maze, x, y, DIR.west)) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
        if (hasWall(maze, x, y, DIR.east)) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
        if (hasWall(maze, x, y, DIR.south)) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      }
    }
    ctx.stroke();

    const dot = (x, y, color, radius) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, radius, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const idx of run.fireflies) {
      const x = idx % maze.cols;
      const y = Math.floor(idx / maze.cols);
      if (seen(x, y)) dot(x, y, "#ffe066", Math.max(2, cell * 0.16));
    }
    if (run.key && !run.key.taken && (seen(run.key.x, run.key.y) || run.compassActive)) {
      dot(run.key.x, run.key.y, "#ffd24d", Math.max(3, cell * 0.26));
    }
    if (seen(run.exit.x, run.exit.y) || run.compassActive) {
      const pulse = 1 + 0.25 * Math.sin(nowMs / 220);
      dot(run.exit.x, run.exit.y, run.exitUnlocked ? "#7dffb0" : "#ffd24d",
        Math.max(3.5, cell * 0.3) * pulse);
    }
    for (const wisp of run.wisps) {
      if (seen(wisp.x, wisp.y)) dot(wisp.x, wisp.y, "#b18cff", Math.max(3, cell * 0.24));
    }
    // You are the amber lantern dot, ringed so it survives shrinking.
    const px = ox + (run.player.px + 0.5) * cell;
    const py = oy + (run.player.py + 0.5) * cell;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(4.5, cell * 0.34), 0, Math.PI * 2);
    ctx.stroke();
    dot(run.player.px, run.player.py, "#ffb84d", Math.max(3.5, cell * 0.27));
  }
}
