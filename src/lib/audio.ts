import type { SoundCue } from "@/shared/types";

class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType, gainVal: number, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public play(cue: SoundCue) {
    if (this.muted) return;
    switch (cue) {
      case "chop":
        this.tone(150, 0.09, "triangle", 0.14);
        this.tone(95, 0.07, "square", 0.06, 0.02);
        break;
      case "mine":
        this.tone(720, 0.08, "square", 0.08);
        this.tone(980, 0.09, "triangle", 0.07, 0.03);
        break;
      case "splash":
        this.tone(320, 0.14, "sine", 0.09);
        this.tone(480, 0.12, "sine", 0.06, 0.05);
        break;
      case "hit":
        this.tone(130, 0.11, "sawtooth", 0.13);
        this.tone(80, 0.09, "triangle", 0.1, 0.03);
        break;
      case "miss":
        this.tone(240, 0.06, "sine", 0.05);
        break;
      case "pickup":
        this.tone(520, 0.07, "triangle", 0.08);
        this.tone(680, 0.08, "triangle", 0.08, 0.05);
        break;
      case "eat":
        this.tone(280, 0.07, "triangle", 0.09);
        this.tone(360, 0.09, "triangle", 0.08, 0.07);
        break;
      case "craft":
        this.tone(380, 0.09, "square", 0.07);
        this.tone(520, 0.12, "triangle", 0.09, 0.08);
        break;
      case "prayer":
        this.tone(392, 0.28, "sine", 0.09);
        this.tone(493.88, 0.3, "sine", 0.08, 0.07);
        this.tone(587.33, 0.35, "sine", 0.08, 0.14);
        break;
      case "manna":
      case "clue":
        this.tone(523.25, 0.22, "triangle", 0.09);
        this.tone(659.25, 0.24, "triangle", 0.09, 0.08);
        this.tone(783.99, 0.3, "triangle", 0.09, 0.16);
        this.tone(1046.5, 0.38, "sine", 0.08, 0.24);
        break;
      case "quest":
        this.tone(440, 0.16, "triangle", 0.1);
        this.tone(554.37, 0.18, "triangle", 0.1, 0.1);
        this.tone(659.25, 0.28, "triangle", 0.1, 0.2);
        break;
      case "levelup":
        // Iconic fanfare arpeggio!
        this.tone(523.25, 0.16, "square", 0.08, 0);
        this.tone(659.25, 0.16, "square", 0.08, 0.12);
        this.tone(783.99, 0.16, "square", 0.08, 0.24);
        this.tone(1046.5, 0.42, "triangle", 0.12, 0.36);
        break;
    }
  }
}

export const retroAudio = new RetroAudioEngine();
