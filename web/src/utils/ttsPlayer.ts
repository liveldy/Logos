import { api } from '../api';
import { UserLinguisticsPrefs } from '../types';
import { extractPlainTextForTTS } from './linguistics';

export interface TTSPlayerStatus {
  state: 'idle' | 'playing' | 'paused' | 'loading';
  title: string;
  progress: string;
  engine: 'system' | 'android' | 'ai';
  rate: number;
}

type Listener = (st: TTSPlayerStatus) => void;

class TTSPlayerController {
  private status: TTSPlayerStatus = {
    state: 'idle',
    title: '',
    progress: '',
    engine: 'system',
    rate: 1.0,
  };
  private listeners = new Set<Listener>();
  private audioEl: HTMLAudioElement | null = null;
  private audioUrl: string | null = null;
  private cancelFlag = false;
  private lastText = '';
  private lastPrefs: Partial<UserLinguisticsPrefs> | null = null;
  private androidListenerBound = false;

  getStatus(): TTSPlayerStatus {
    return this.status;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.status);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(next: Partial<TTSPlayerStatus>) {
    this.status = { ...this.status, ...next };
    for (const l of this.listeners) l(this.status);
  }

  private bindAndroidDone() {
    if (this.androidListenerBound || typeof window === 'undefined') return;
    this.androidListenerBound = true;
    window.addEventListener('logos-android-tts', (ev: Event) => {
      const st = (ev as CustomEvent<{ state?: string }>).detail?.state;
      if (st === 'done' || st === 'error') {
        if (this.status.engine === 'android') {
          this.emit({ state: 'idle', progress: '' });
        }
      }
    });
  }

  stop() {
    this.cancelFlag = true;
    if (typeof window !== 'undefined') {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
      try {
        window.LogosAndroidBridge?.stopSpeak?.();
      } catch {
        // ignore
      }
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl = null;
    }
    if (this.audioUrl) {
      URL.revokeObjectURL(this.audioUrl);
      this.audioUrl = null;
    }
    this.emit({ state: 'idle', progress: '' });
  }

  pauseOrResume() {
    if (this.status.state === 'playing') {
      if (this.audioEl) {
        this.audioEl.pause();
        this.emit({ state: 'paused' });
      } else if (this.status.engine === 'system' && typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.pause();
        this.emit({ state: 'paused' });
      } else if (this.status.engine === 'android') {
        // Android TextToSpeech does not natively pause cleanly mid-utterance; stop preserves position gracefully
        this.stop();
      }
    } else if (this.status.state === 'paused') {
      if (this.audioEl) {
        void this.audioEl.play();
        this.emit({ state: 'playing' });
      } else if (this.status.engine === 'system' && typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.resume();
        this.emit({ state: 'playing' });
      }
    }
  }

  async setSpeed(nextRate: number) {
    this.emit({ rate: nextRate });
    if (this.audioEl) {
      this.audioEl.playbackRate = nextRate;
      return;
    }
    if (this.status.state === 'playing' && this.lastText && this.lastPrefs) {
      const savedTitle = this.status.title;
      await this.speak(this.lastText, { ...this.lastPrefs, tts_rate: nextRate }, savedTitle);
    }
  }

  async speak(rawText: string, prefs: Partial<UserLinguisticsPrefs>, title = '朗读内容'): Promise<void> {
    this.stop();
    this.cancelFlag = false;
    this.lastText = rawText;
    this.lastPrefs = prefs;

    const cleanText = extractPlainTextForTTS(rawText, prefs.tts_skip_code !== false);
    if (!cleanText) {
      throw new Error('没有可朗读的文本内容');
    }

    const rate = Math.min(2.0, Math.max(0.6, Number(prefs.tts_rate) || 1.0));
    const pitch = Math.min(1.5, Math.max(0.6, Number(prefs.tts_pitch) || 1.0));
    const langHint = /[\u4e00-\u9fff]/.test(cleanText) ? 'zh-CN' : 'en-US';

    // Option 1: Cloud / AI Neural TTS when explicitly selected in Settings
    if (prefs.tts_engine === 'ai') {
      this.emit({ state: 'loading', title, progress: '正在合成语音…', engine: 'ai', rate });
      try {
        const blob = await api.synthesizeTTS({
          text: cleanText.slice(0, 3800),
          voice: prefs.tts_ai_voice || 'alloy',
          speed: rate,
        });
        if (this.cancelFlag) return;
        const url = URL.createObjectURL(blob);
        this.audioUrl = url;
        const audio = new Audio(url);
        audio.playbackRate = rate;
        this.audioEl = audio;
        audio.onended = () => this.stop();
        audio.onerror = () => this.stop();
        this.emit({ state: 'playing', title, progress: 'AI 语音播报中', engine: 'ai', rate });
        await audio.play();
        return;
      } catch (err) {
        // Fallback smoothly to native engine if endpoint lacks /audio/speech
        if (this.cancelFlag) return;
        console.warn('AI TTS fallback to system engine:', err);
      }
    }

    // Option 2: Android native TextToSpeech Bridge (APK environment)
    if (typeof window !== 'undefined' && window.LogosAndroidBridge?.speakText && window.LogosAndroidBridge.hasTts?.()) {
      this.bindAndroidDone();
      const ok = window.LogosAndroidBridge.speakText(cleanText, langHint, rate);
      if (ok) {
        this.emit({ state: 'playing', title, progress: '系统语音朗读中', engine: 'android', rate });
        return;
      }
    }

    // Option 3: Browser / Desktop WebView SpeechSynthesis (chunked for reliability on Windows & Web)
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      throw new Error('当前环境不支持系统语音朗读');
    }

    const synth = window.speechSynthesis;
    const chunks = splitSpeechChunks(cleanText, 220);
    const voices = synth.getVoices();
    const chosenVoice = prefs.tts_voice ? voices.find((v) => v.name === prefs.tts_voice || v.voiceURI === prefs.tts_voice) : undefined;

    this.emit({
      state: 'playing',
      title,
      progress: `1 / ${chunks.length} 段`,
      engine: 'system',
      rate,
    });

    for (let i = 0; i < chunks.length; i++) {
      if (this.cancelFlag) break;
      this.emit({ progress: `${i + 1} / ${chunks.length} 段` });
      await new Promise<void>((resolve, reject) => {
        const u = new SpeechSynthesisUtterance(chunks[i]);
        if (chosenVoice) {
          u.voice = chosenVoice;
          u.lang = chosenVoice.lang;
        } else {
          u.lang = langHint;
        }
        u.rate = rate;
        u.pitch = pitch;
        u.onend = () => resolve();
        u.onerror = (ev) => {
          if (this.cancelFlag || ev.error === 'interrupted' || ev.error === 'canceled') {
            resolve();
          } else {
            reject(new Error(`语音播报中断 (${ev.error})`));
          }
        };
        synth.speak(u);
      });
    }
    if (!this.cancelFlag) {
      this.emit({ state: 'idle', progress: '' });
    }
  }
}

function splitSpeechChunks(text: string, maxLen: number): string[] {
  const sentences = text.split(/(?<=[。！？.!?\n])/);
  const out: string[] = [];
  let buf = '';
  for (const s of sentences) {
    if ((buf + s).length > maxLen && buf.trim()) {
      out.push(buf.trim());
      buf = s;
    } else {
      buf += s;
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out.length > 0 ? out : [text.slice(0, maxLen)];
}

export const ttsPlayer = new TTSPlayerController();
