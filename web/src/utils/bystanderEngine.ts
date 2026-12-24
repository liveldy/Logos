import { BystanderAudioSource } from './bystanderBus';

/**
 * Downsamples arbitrary Float32 PCM audio (44.1kHz/48kHz) to 16kHz mono for Whisper/FunASR.
 */
export function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  const targetRate = 16000;
  if (!input.length) return new Float32Array(0);
  if (inputSampleRate === targetRate) return new Float32Array(input);
  const ratio = inputSampleRate / targetRate;
  const newLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(newLen);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < newLen) {
    const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i++) {
      accum += input[i];
      count++;
    }
    out[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return out;
}

/**
 * Encodes 16kHz mono Float32 PCM samples into a compact RIFF WAV Blob (zero ffmpeg container dependency).
 */
export function encodePCMToWavBlob(samples: Float32Array, sampleRate = 16000): Blob {
  const len = samples.length;
  const buf = new ArrayBuffer(44 + len * 2);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + len * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, len * 2, true);

  let offset = 44;
  for (let i = 0; i < len; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

export function computeRMS(samples: Float32Array): number {
  if (!samples.length) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / samples.length);
}

/**
 * Local Agreement (LA-2) helper inspired by ufal/whisper_streaming:
 * returns the longest common prefix of two consecutive rolling transcriptions
 * so mid-speech subtitles stay calm instead of flickering wildly.
 */
export function computeLocalAgreementPrefix(prev: string, next: string): string {
  const a = (prev || '').trim();
  const b = (next || '').trim();
  if (!a || !b) return '';
  const hasSpaces = /\s/.test(a) && /\s/.test(b) && !/[\u4e00-\u9fff]/.test(b);
  if (hasSpaces) {
    const wa = a.split(/\s+/);
    const wb = b.split(/\s+/);
    const minW = Math.min(wa.length, wb.length);
    const out: string[] = [];
    for (let i = 0; i < minW; i++) {
      if (wa[i].toLowerCase().replace(/[.,!?;:]/g, '') === wb[i].toLowerCase().replace(/[.,!?;:]/g, '')) {
        out.push(wb[i]);
      } else {
        break;
      }
    }
    return out.join(' ');
  }
  const minC = Math.min(a.length, b.length);
  let k = 0;
  while (k < minC && a[k] === b[k]) k++;
  return b.slice(0, k).trim();
}

const ZH_QUESTION_RE = /(?:[？?]|为什么|为何|怎么(?:样|办|理解|实现|看待)?|如何|哪些|哪个|哪里|哪儿|什么(?:时候|意思|区别|原因|方案)?|多少|几点|能否|是否|可以吗|是不是|对不对|行不行|好不好|有没有|能不能|会不会|请问|说说看|谈谈|介绍一下|解释一下|举个例|有什么区别|优缺点|怎么看|怎么选|吗[。！]?$|呢[。！]?$)/;
const EN_QUESTION_RE = /(?:\?|\b(?:what|why|how|when|where|who|whom|whose|which)\b|\b(?:can|could|would|will|shall|should|do|does|did|is|are|was|were|have|has|had)\s+(?:you|we|they|it|this|that|there)\b|\b(?:tell me|explain|walk me through|describe|compare|difference between)\b)/i;

/**
 * Fast client-side heuristic to detect likely questions/prompts before invoking LLM verification & answer generation.
 */
export function detectLikelyQuestion(rawText: string): boolean {
  const t = (rawText || '').trim();
  if (t.length < 4) return false;
  if (t.includes('?') || t.includes('？')) return true;
  if (ZH_QUESTION_RE.test(t)) return true;
  if (EN_QUESTION_RE.test(t)) return true;
  return false;
}

function normLangBase(code?: string): string {
  const low = (code || '').trim().toLowerCase();
  if (!low || low === 'auto') return '';
  const idx = low.search(/[-_]/);
  return idx > 0 ? low.slice(0, idx) : low;
}

/**
 * Inspects Unicode script ratios to identify the dominant language of an utterance.
 */
export function detectTextLanguage(text: string): string {
  let han = 0;
  let kana = 0;
  let hangul = 0;
  let cyr = 0;
  let latin = 0;
  for (const ch of text || '') {
    const code = ch.codePointAt(0) || 0;
    if ((code >= 0x3040 && code <= 0x309f) || (code >= 0x30a0 && code <= 0x30ff)) kana++;
    else if (code >= 0xac00 && code <= 0xd7af) hangul++;
    else if (code >= 0x4e00 && code <= 0x9fff) han++;
    else if (code >= 0x0400 && code <= 0x04ff) cyr++;
    else if ((code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a)) latin++;
  }
  const total = han + kana + hangul + cyr + latin;
  if (total === 0) return '';
  if (kana > 0 && (kana + han) / total >= 0.45) return 'ja';
  if (hangul > 0 && hangul / total >= 0.4) return 'ko';
  if (cyr > 0 && cyr / total >= 0.45) return 'ru';
  if (han > 0 && han / total >= 0.32) return 'zh';
  if (latin > 0 && latin / total >= 0.65) return 'en';
  return '';
}

/**
 * Returns true when the source utterance is already in the target language,
 * skipping redundant translation calls and echoing cleanly.
 */
export function isSameLanguage(text: string, targetLang: string, detectedAsrLang?: string, configuredSourceLang?: string): boolean {
  const tgt = normLangBase(targetLang) || 'zh';
  const dom = detectTextLanguage(text);
  const asr = normLangBase(detectedAsrLang);
  const cfg = normLangBase(configuredSourceLang);

  if (dom) {
    if (dom === 'en') {
      // Latin script could be French/German/Spanish — trust ASR or explicit source lang first
      if (asr && ['en', 'fr', 'de', 'es'].includes(asr)) {
        return asr === tgt;
      }
      if (cfg && ['fr', 'de', 'es'].includes(tgt) && cfg !== 'en') {
        return cfg === tgt;
      }
    }
    return dom === tgt;
  }
  if (asr) return asr === tgt;
  return Boolean(cfg && cfg === tgt);
}

/**
 * Smart dialogue turn splitter: when a rolling utterance already contains a completed sentence
 * followed by new speech (or runs past a readable line budget), split head and tail cleanly.
 */
export function splitCompletedTurnText(raw: string): { head: string; tail: string } | null {
  const s = (raw || '').trim();
  if (s.length < 18) return null;
  const re = /[。！？!?]+(?:\s+|$)/g;
  let lastBreak = -1;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    const endIdx = m.index + m[0].length;
    if (endIdx < s.length - 1 && s.slice(0, endIdx).trim().length >= 6) {
      lastBreak = endIdx;
    }
  }
  if (lastBreak > 0) {
    const head = s.slice(0, lastBreak).trim();
    const tail = s.slice(lastBreak).trim();
    if (head.length >= 6 && tail.length >= 3) {
      return { head, tail };
    }
  }
  return null;
}

export interface AcquiredAudioBundle {
  stream: MediaStream;
  cleanup: () => void;
  audioCtx: AudioContext | null;
}

/**
 * Acquires system loopback audio (via getDisplayMedia), microphone (getUserMedia), or a clean mix of both.
 * On system capture, video tracks are immediately disabled (never encoded or displayed) and cleanly stopped on cleanup.
 */
export async function acquireBystanderStream(source: BystanderAudioSource): Promise<AcquiredAudioBundle> {
  const tracksToStop: MediaStreamTrack[] = [];
  let audioCtx: AudioContext | null = null;

  const cleanup = () => {
    for (const tr of tracksToStop) {
      try {
        tr.stop();
      } catch {}
    }
    tracksToStop.length = 0;
    try {
      audioCtx?.close();
    } catch {}
    audioCtx = null;
  };

  try {
    let sysStream: MediaStream | null = null;
    let micStream: MediaStream | null = null;

    if (source === 'system' || source === 'both') {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        throw new Error('当前环境不支持系统声音采集，请切换为「麦克风」模式或使用桌面端 / Chrome / Edge。');
      }
      sysStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 160, max: 320 },
          height: { ideal: 90, max: 180 },
          frameRate: { ideal: 1, max: 5 },
        },
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        } as MediaTrackConstraints,
      });
      tracksToStop.push(...sysStream.getTracks());
      // Keep video track paused (stopping it kills system audio in some Chromium builds)
      sysStream.getVideoTracks().forEach((vt) => {
        vt.enabled = false;
      });
      if (sysStream.getAudioTracks().length === 0) {
        throw new Error('未检测到系统音频轨道！请在共享弹窗底部勾选「同时共享系统音频 / Share system audio」。');
      }
    }

    if (source === 'mic' || source === 'both') {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('当前环境不支持麦克风采集。');
      }
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      tracksToStop.push(...micStream.getTracks());
    }

    const AudioCtx = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
    if (!AudioCtx) {
      const only = new MediaStream([
        ...(sysStream?.getAudioTracks() || []),
        ...(micStream?.getAudioTracks() || []),
      ]);
      return { stream: only, cleanup, audioCtx: null };
    }

    if (source === 'both' && sysStream && micStream) {
      audioCtx = new AudioCtx();
      const dest = audioCtx.createMediaStreamDestination();
      const sysSrc = audioCtx.createMediaStreamSource(new MediaStream(sysStream.getAudioTracks()));
      const micSrc = audioCtx.createMediaStreamSource(new MediaStream(micStream.getAudioTracks()));
      const sysGain = audioCtx.createGain();
      const micGain = audioCtx.createGain();
      sysGain.gain.value = 1.0;
      micGain.gain.value = 1.0;
      sysSrc.connect(sysGain).connect(dest);
      micSrc.connect(micGain).connect(dest);
      return { stream: dest.stream, cleanup, audioCtx };
    }

    const activeAudioTracks = (sysStream || micStream)?.getAudioTracks() || [];
    return {
      stream: new MediaStream(activeAudioTracks),
      cleanup,
      audioCtx: null,
    };
  } catch (err) {
    cleanup();
    throw err;
  }
}

export function concatFloat32(chunks: Float32Array[]): Float32Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export function normalizeSentence(raw: string): string {
  return (raw || '').trim().replace(/\s+/g, ' ');
}

export function formatBystanderTranscriptMarkdown(
  lines: Array<{
    sourceText: string;
    translatedText: string;
    timestamp: number;
    speakerId?: string;
    speakerLabel?: string;
    aiAnswer?: string;
    aiPoints?: string[];
  }>,
  title = '旁听者字幕与译文记录',
  speakerNames?: Record<string, string>,
): string {
  const parts: string[] = [`# ${title}\n`];
  for (const l of lines) {
    const d = new Date(l.timestamp);
    const ts = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    const role = (l.speakerId && speakerNames?.[l.speakerId]?.trim()) || l.speakerLabel || '';
    const rolePrefix = role ? `**${role}** · ` : '';
    parts.push(`${rolePrefix}**[${ts}]** ${l.sourceText}`);
    if (l.translatedText && l.translatedText !== l.sourceText) {
      parts.push(`\n> ${l.translatedText}`);
    }
    if (l.aiAnswer) {
      parts.push(`\n- **AI 回答**：${l.aiAnswer}`);
      if (l.aiPoints && l.aiPoints.length > 0) {
        for (const p of l.aiPoints) parts.push(`  - ${p}`);
      }
    }
    parts.push('\n');
  }
  return parts.join('\n').trim() + '\n';
}
