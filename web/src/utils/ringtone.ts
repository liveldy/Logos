export type RingtoneId = 'chime' | 'bell' | 'pulse' | 'radar' | 'silent';

export const RINGTONE_META: Array<{ id: RingtoneId; zh: string; en: string }> = [
  { id: 'chime', zh: '柔和风铃 (Chime)', en: 'Warm Chime' },
  { id: 'bell', zh: '清脆钟声 (Bell)', en: 'Clear Bell' },
  { id: 'pulse', zh: '节奏三音 (Pulse)', en: 'Crisp Pulse' },
  { id: 'radar', zh: '清晰雷达 (Radar)', en: 'Radar Sweep' },
  { id: 'silent', zh: '静音（不响铃）', en: 'Silent' },
];

let sharedAudioCtx: AudioContext | null = null;

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockRingtoneAudio(): void {
  ensureAudioContext();
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  peakGain = 0.22,
  endFreq?: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + startOffsetSec;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + durationSec);
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(peakGain, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + durationSec + 0.03);
}

export function playRingtone(id?: string): void {
  const tone = (id || 'chime').toLowerCase() as RingtoneId;
  if (tone === 'silent') return;
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    if (tone === 'bell') {
      scheduleTone(ctx, 880, 0, 0.55, 'sine', 0.25);
      scheduleTone(ctx, 1318.5, 0.01, 0.45, 'triangle', 0.14);
      scheduleTone(ctx, 880, 0.36, 0.65, 'sine', 0.22);
      return;
    }
    if (tone === 'pulse') {
      scheduleTone(ctx, 740, 0, 0.14, 'triangle', 0.22);
      scheduleTone(ctx, 987.77, 0.16, 0.14, 'triangle', 0.22);
      scheduleTone(ctx, 1174.66, 0.32, 0.28, 'sine', 0.24);
      return;
    }
    if (tone === 'radar') {
      scheduleTone(ctx, 640, 0, 0.26, 'sine', 0.22, 1020);
      scheduleTone(ctx, 640, 0.32, 0.28, 'sine', 0.22, 1020);
      return;
    }
    // default: warm chime C5-E5-G5-C6
    scheduleTone(ctx, 523.25, 0, 0.32, 'sine', 0.19);
    scheduleTone(ctx, 659.25, 0.11, 0.34, 'sine', 0.20);
    scheduleTone(ctx, 783.99, 0.22, 0.36, 'sine', 0.21);
    scheduleTone(ctx, 1046.5, 0.34, 0.55, 'triangle', 0.18);
  } catch {
    // ignore autoplay restriction errors quietly
  }
}
