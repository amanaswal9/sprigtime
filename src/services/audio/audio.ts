import type { CompletionSound } from "@/types";

// In-app sounds, synthesised with the Web Audio API: no audio files to ship,
// works offline, identical on Android and Windows.
//
// Browsers only allow audio after a user gesture, so `unlock()` is called from
// the Start button; sounds requested before that are skipped silently.

type Ctx = AudioContext;
let ctx: Ctx | null = null;

function context(): Ctx | null {
  if (ctx) return ctx;
  const AC = (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ??
    (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    ctx = null;
  }
  return ctx;
}

export async function unlockAudio(): Promise<void> {
  const c = context();
  if (c && c.state === "suspended") {
    try {
      await c.resume();
    } catch {
      /* still locked; sounds will be skipped */
    }
  }
}

interface Note {
  freq: number;
  // Start offset in seconds.
  at: number;
  // Decay length in seconds.
  dur: number;
  type?: OscillatorType;
  gain?: number;
}

function play(notes: Note[], volume: number) {
  const c = context();
  if (!c || c.state !== "running" || volume <= 0) return;
  const master = c.createGain();
  master.gain.value = Math.min(1, Math.max(0, volume)) * 0.5;
  master.connect(c.destination);
  const t0 = c.currentTime + 0.02;
  for (const n of notes) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = n.type ?? "sine";
    osc.frequency.value = n.freq;
    const start = t0 + n.at;
    const peak = n.gain ?? 1;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);
    osc.connect(g).connect(master);
    osc.start(start);
    osc.stop(start + n.dur + 0.05);
  }
}

const SOUNDS: Record<CompletionSound, Note[]> = {
  chime: [
    { freq: 1046.5, at: 0, dur: 1.1 },
    { freq: 1318.5, at: 0.18, dur: 1.1 },
    { freq: 1568, at: 0.36, dur: 1.6 },
  ],
  bell: [
    { freq: 880, at: 0, dur: 2.4 },
    { freq: 1760, at: 0, dur: 1.4, gain: 0.35 },
    { freq: 2640, at: 0, dur: 0.9, gain: 0.15 },
    { freq: 880, at: 0.9, dur: 2.4 },
    { freq: 1760, at: 0.9, dur: 1.4, gain: 0.35 },
  ],
  soft: [
    { freq: 440, at: 0, dur: 1.4, type: "triangle", gain: 0.9 },
    { freq: 659.3, at: 0.32, dur: 1.8, type: "triangle", gain: 0.8 },
  ],
  digital: [
    { freq: 1200, at: 0, dur: 0.14, type: "square", gain: 0.35 },
    { freq: 1200, at: 0.22, dur: 0.14, type: "square", gain: 0.35 },
    { freq: 1200, at: 0.44, dur: 0.14, type: "square", gain: 0.35 },
  ],
  // A quick rising square-wave arpeggio and a short flourish, 8-bit style.
  chiptune: [
    { freq: 784, at: 0, dur: 0.09, type: "square", gain: 0.25 },
    { freq: 1047, at: 0.08, dur: 0.09, type: "square", gain: 0.25 },
    { freq: 1319, at: 0.16, dur: 0.09, type: "square", gain: 0.25 },
    { freq: 1568, at: 0.24, dur: 0.32, type: "square", gain: 0.25 },
    { freq: 1319, at: 0.62, dur: 0.1, type: "square", gain: 0.22 },
    { freq: 1568, at: 0.74, dur: 0.5, type: "square", gain: 0.25 },
  ],
};

export const SOUND_LABEL: Record<CompletionSound, string> = {
  chime: "Chime",
  bell: "Bell",
  soft: "Soft",
  digital: "Digital beep",
  chiptune: "Chiptune",
};

export function playCompletion(sound: CompletionSound, volume: number) {
  play(SOUNDS[sound] ?? SOUNDS.chime, volume);
}

// A short, quiet wooden tick for the optional ticking sound.
export function playTick(volume: number) {
  play([{ freq: 1900, at: 0, dur: 0.035, type: "triangle", gain: 0.25 }], volume);
}
