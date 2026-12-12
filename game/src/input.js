// input.js — keyboard and mouse, translated into game intents.
// Held keys steer the lantern-bearer; a click asks for a path.

import { DIR } from "./maze-generator.js";

const KEY_DIRECTIONS = {
  ArrowUp: DIR.north, KeyW: DIR.north,
  ArrowRight: DIR.east, KeyD: DIR.east,
  ArrowDown: DIR.south, KeyS: DIR.south,
  ArrowLeft: DIR.west, KeyA: DIR.west,
};

export class Input {
  constructor(stageCanvas, handlers) {
    this.handlers = handlers;
    this.held = []; // direction stack, most recent last
    window.addEventListener("keydown", (event) => this.onKeyDown(event));
    window.addEventListener("keyup", (event) => this.onKeyUp(event));
    stageCanvas.addEventListener("pointerdown", (event) => {
      this.handlers.onStageClick(event.clientX, event.clientY);
    });
  }

  onKeyDown(event) {
    const dir = KEY_DIRECTIONS[event.code];
    if (dir) {
      event.preventDefault();
      if (!event.repeat) {
        this.held = this.held.filter((d) => d !== dir);
        this.held.push(dir);
        this.handlers.onAnyInput();
      }
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case "Enter":
      case "Space":
        event.preventDefault();
        this.handlers.onConfirm();
        break;
      case "KeyC":
        this.handlers.onCompass();
        break;
      case "KeyB":
        this.handlers.onBreaker();
        break;
      case "KeyP":
      case "Escape":
        this.handlers.onPause();
        break;
      case "KeyR":
        this.handlers.onRestart();
        break;
      case "KeyM":
        this.handlers.onMute();
        break;
      default:
        break;
    }
  }

  onKeyUp(event) {
    const dir = KEY_DIRECTIONS[event.code];
    if (dir) this.held = this.held.filter((d) => d !== dir);
  }

  heldDirection() {
    return this.held.length > 0 ? this.held[this.held.length - 1] : null;
  }

  clearHeld() {
    this.held = [];
  }
}
