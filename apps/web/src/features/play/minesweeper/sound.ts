let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(freq: number, duration: number, type: OscillatorType, gainValue: number, delay = 0) {
  const ctx = getContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(gainValue, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration);
}

export function playRevealSound(cascadeSize: number) {
  const base = Math.min(680, 340 + cascadeSize * 12);
  playTone(base, 0.065, "triangle", 0.08);
}

export function playFlagSound(placed: boolean) {
  playTone(placed ? 520 : 360, 0.055, "sine", 0.07);
}

export function playWinSound() {
  playTone(523.25, 0.14, "triangle", 0.09, 0);
  playTone(659.25, 0.14, "triangle", 0.09, 0.09);
  playTone(783.99, 0.22, "triangle", 0.1, 0.18);
  playTone(1046.5, 0.34, "sine", 0.1, 0.28);
}

export function playLoseSound() {
  playTone(170, 0.22, "sawtooth", 0.09, 0);
  playTone(92, 0.32, "triangle", 0.11, 0.08);
}
