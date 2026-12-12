// audio.js — every sound is synthesized with WebAudio oscillators.
// No audio files, no network: steps, chimes, stings and the win fanfare
// are all little envelopes of sine and triangle waves.

export class LanternAudio {
  constructor() {
    this.context = null;
    this.muted = false;
    this.master = null;
  }

  ensureStarted() {
    if (this.context) {
      if (this.context.state === "suspended") this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    this.master = this.context.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.context.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, startOffset, duration, type, volume, slideTo) {
    if (!this.context || this.muted) return;
    const t0 = this.context.currentTime + startOffset;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume || 0.2, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  step() {
    this.tone(190 + Math.random() * 40, 0, 0.07, "triangle", 0.05);
  }

  bump() {
    this.tone(95, 0, 0.11, "sine", 0.16, 60);
  }

  firefly(combo) {
    const base = 880 * Math.pow(1.0595, Math.min(combo, 10));
    this.tone(base, 0, 0.22, "sine", 0.16);
    this.tone(base * 1.5, 0.05, 0.26, "sine", 0.1);
  }

  keyPickup() {
    [659, 880, 1318].forEach((f, i) => this.tone(f, i * 0.09, 0.3, "triangle", 0.16));
  }

  unlock() {
    this.tone(392, 0, 0.18, "square", 0.06);
    this.tone(587, 0.12, 0.3, "triangle", 0.16);
    this.tone(784, 0.24, 0.42, "triangle", 0.16);
  }

  sting() {
    this.tone(740, 0, 0.22, "sawtooth", 0.08, 220);
  }

  wispTouch() {
    this.tone(520, 0, 0.4, "sine", 0.2, 130);
    this.tone(261, 0.05, 0.45, "triangle", 0.14, 98);
  }

  portal() {
    this.tone(330, 0, 0.45, "sine", 0.16, 1320);
    this.tone(165, 0, 0.45, "triangle", 0.1, 660);
  }

  breakWall() {
    this.tone(140, 0, 0.25, "square", 0.12, 55);
    this.tone(90, 0.04, 0.3, "sine", 0.2, 45);
  }

  compass() {
    this.tone(1175, 0, 0.35, "sine", 0.1);
    this.tone(1175, 0.18, 0.35, "sine", 0.07);
  }

  denied() {
    this.tone(220, 0, 0.16, "square", 0.07);
    this.tone(196, 0.14, 0.2, "square", 0.07);
  }

  win() {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) =>
      this.tone(f, i * 0.13, 0.5, "triangle", 0.17));
    this.tone(262, 0, 1.1, "sine", 0.1);
  }
}
