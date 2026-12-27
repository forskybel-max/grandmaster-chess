// Pure Web Audio API tactile chess sound engine (zero external audio dependencies)
let audioCtx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (muted) return null;
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextCtor) audioCtx = new AudioContextCtor();
  }
  if (audioCtx?.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setSoundMuted(next: boolean) {
  muted = next;
}

export function isSoundMuted(): boolean {
  return muted;
}

function playTone(freq: number, endFreq: number, duration: number, type: OscillatorType, gainPeak: number) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

export const chessSounds = {
  move: () => {
    playTone(260, 110, 0.075, 'triangle', 0.16);
  },
  capture: () => {
    playTone(190, 68, 0.11, 'sawtooth', 0.15);
    playTone(420, 180, 0.06, 'triangle', 0.1);
  },
  check: () => {
    playTone(580, 740, 0.14, 'sine', 0.14);
    setTimeout(() => playTone(880, 660, 0.12, 'sine', 0.11), 65);
  },
  victory: () => {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => playTone(n, n * 1.005, 0.28, 'sine', 0.12), idx * 75);
    });
  },
  illegal: () => {
    playTone(145, 115, 0.1, 'sawtooth', 0.09);
  },
  crystal: () => {
    playTone(880, 1320, 0.16, 'sine', 0.12);
    setTimeout(() => playTone(1320, 1760, 0.2, 'sine', 0.1), 80);
  },
};
