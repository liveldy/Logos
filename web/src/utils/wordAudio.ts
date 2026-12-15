import { getDefaultServerUrl } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';

export interface WordPronounceOptions {
  audioUrl?: string;
  lang?: 'en-US' | 'en-GB' | 'zh-CN';
  accent?: 'us' | 'uk';
  rate?: number;
}

let sharedWordAudio: HTMLAudioElement | null = null;
let playbackSeq = 0;

function getSharedAudioElement(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  if (!sharedWordAudio) {
    sharedWordAudio = new Audio();
    sharedWordAudio.preload = 'auto';
  }
  return sharedWordAudio;
}

function playLocalOrAndroidTTS(text: string, lang: 'en-US' | 'en-GB' | 'zh-CN', rate: number): boolean {
  if (typeof window === 'undefined' || !text) return false;
  try {
    if (window.LogosAndroidBridge?.hasTts?.() && window.LogosAndroidBridge.speakText?.(text, lang, rate)) {
      return true;
    }
  } catch {
    // ignore bridge errors and fall back to browser speechSynthesis
  }
  try {
    if ('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices?.() || [];
      const prefix = lang.slice(0, 2).toLowerCase();
      const matched =
        voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
      if (matched) u.voice = matched;
      u.lang = lang;
      u.rate = rate;
      synth.speak(u);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

/**
 * Play vocabulary or phrase pronunciation reliably across Mobile Web, Android APK WebView, Desktop, and Portable.
 * Starts HTMLAudioElement synchronously on user gesture when online (using server pronunciation proxy or dictionary audio),
 * and smoothly falls back to Android native TextToSpeech or browser SpeechSynthesis when offline or unavailable.
 */
export function playWordPronunciation(word: string, options?: WordPronounceOptions): void {
  const clean = String(word || '').trim();
  if (!clean) return;

  const seq = ++playbackSeq;
  const isCJK = /[\u4e00-\u9fff]/.test(clean);
  const lang: 'en-US' | 'en-GB' | 'zh-CN' =
    options?.lang || (isCJK ? 'zh-CN' : options?.accent === 'uk' ? 'en-GB' : 'en-US');
  const accent: 'us' | 'uk' = options?.accent || (lang === 'en-GB' ? 'uk' : 'us');
  const rate = options?.rate ?? 0.92;

  const urls: string[] = [];
  if (options?.audioUrl?.trim()) {
    urls.push(options.audioUrl.trim());
  }
  const canUseOnlineAudio =
    !IS_PORTABLE_EDITION &&
    (typeof navigator === 'undefined' || navigator.onLine !== false) &&
    clean.length <= 100;
  if (canUseOnlineAudio) {
    const base = getDefaultServerUrl().replace(/\/+$/, '');
    const proxyUrl = `${base}/api/tools/pronounce?word=${encodeURIComponent(clean)}&accent=${accent}`;
    if (!urls.includes(proxyUrl)) {
      urls.push(proxyUrl);
    }
  }

  const audioEl = urls.length > 0 ? getSharedAudioElement() : null;
  if (!audioEl || urls.length === 0) {
    playLocalOrAndroidTTS(clean, lang, rate);
    return;
  }

  const tryUrl = (idx: number) => {
    if (seq !== playbackSeq) return;
    if (idx >= urls.length) {
      audioEl.onerror = null;
      playLocalOrAndroidTTS(clean, lang, rate);
      return;
    }
    audioEl.onerror = () => {
      tryUrl(idx + 1);
    };
    try {
      audioEl.pause();
      audioEl.currentTime = 0;
    } catch {
      // ignore seek error before initial load
    }
    audioEl.src = urls[idx];
    try {
      const p = audioEl.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => tryUrl(idx + 1));
      }
    } catch {
      tryUrl(idx + 1);
    }
  };

  tryUrl(0);
}
