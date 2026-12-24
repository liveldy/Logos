import { storagePrefix } from '../config/edition';

export type BystanderAudioSource = 'system' | 'mic' | 'both';
export type BystanderReplyStyle = 'bullets' | 'direct' | 'detailed';

export interface BystanderSubtitleLine {
  id: string;
  sourceText: string;
  translatedText: string;
  isFinal: boolean;
  timestamp: number;
  isQuestion?: boolean;
  aiAnswer?: string;
  aiPoints?: string[];
  aiLoading?: boolean;
  aiError?: string;
}

export interface BystanderSettings {
  audioSource: BystanderAudioSource;
  targetLang: string;
  enableTranslate: boolean;
  enableAutoAnswer: boolean;
  replyStyle: BystanderReplyStyle;
  saveRecording: boolean;
  llmProfileId: string;
  fontSize: 'sm' | 'md' | 'lg';
  opacity: number;
  showTranslationInOverlay: boolean;
  showAnswerInOverlay: boolean;
}

export interface BystanderOverlayState {
  status: 'idle' | 'listening' | 'paused' | 'error';
  source: BystanderAudioSource;
  errorMsg: string;
  overlayVisible: boolean;
  recordingSaved: boolean;
  lines: BystanderSubtitleLine[];
  activeLine: BystanderSubtitleLine | null;
  activeAnswerLine: BystanderSubtitleLine | null;
  targetLang: string;
  fontSize: 'sm' | 'md' | 'lg';
  opacity: number;
  showTranslation: boolean;
  showAnswer: boolean;
  elapsedSec: number;
  isSpeaking: boolean;
}

export interface BystanderActions {
  pauseOrResume?: () => void;
  stop?: () => void;
  askLine?: (line: BystanderSubtitleLine) => void;
  clear?: () => void;
}

const SETTINGS_KEY_BASE = 'logos_bystander_prefs_v1';

export const BYSTANDER_TARGET_LANGS = [
  { value: 'zh', zh: '简体中文', en: 'Chinese' },
  { value: 'en', zh: 'English', en: 'English' },
  { value: 'ja', zh: '日本語', en: 'Japanese' },
  { value: 'ko', zh: '한국어', en: 'Korean' },
  { value: 'fr', zh: 'Français', en: 'French' },
  { value: 'de', zh: 'Deutsch', en: 'German' },
  { value: 'es', zh: 'Español', en: 'Spanish' },
  { value: 'ru', zh: 'Русский', en: 'Russian' },
];

export const BYSTANDER_REPLY_STYLES: Array<{ value: BystanderReplyStyle; zh: string; en: string }> = [
  { value: 'bullets', zh: '要点速读', en: 'Bullets' },
  { value: 'direct', zh: '口语直答', en: 'Direct Reply' },
  { value: 'detailed', zh: '结构解析', en: 'Detailed' },
];

export function loadBystanderSettings(): BystanderSettings {
  const defaults: BystanderSettings = {
    audioSource: 'system',
    targetLang: 'zh',
    enableTranslate: true,
    enableAutoAnswer: true,
    replyStyle: 'bullets',
    saveRecording: false, // NEVER auto-record unless user explicitly opts in
    llmProfileId: '',
    fontSize: 'md',
    opacity: 0.9,
    showTranslationInOverlay: true,
    showAnswerInOverlay: true,
  };
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(storagePrefix(SETTINGS_KEY_BASE));
    if (!raw) return defaults;
    const p = JSON.parse(raw) as Partial<BystanderSettings>;
    return {
      audioSource: p.audioSource === 'mic' || p.audioSource === 'both' || p.audioSource === 'system' ? p.audioSource : defaults.audioSource,
      targetLang: typeof p.targetLang === 'string' && p.targetLang ? p.targetLang : defaults.targetLang,
      enableTranslate: typeof p.enableTranslate === 'boolean' ? p.enableTranslate : defaults.enableTranslate,
      enableAutoAnswer: typeof p.enableAutoAnswer === 'boolean' ? p.enableAutoAnswer : defaults.enableAutoAnswer,
      replyStyle: p.replyStyle === 'direct' || p.replyStyle === 'detailed' || p.replyStyle === 'bullets' ? p.replyStyle : defaults.replyStyle,
      saveRecording: Boolean(p.saveRecording),
      llmProfileId: typeof p.llmProfileId === 'string' ? p.llmProfileId : '',
      fontSize: p.fontSize === 'sm' || p.fontSize === 'lg' || p.fontSize === 'md' ? p.fontSize : defaults.fontSize,
      opacity: typeof p.opacity === 'number' && Number.isFinite(p.opacity) ? Math.max(0.45, Math.min(1, p.opacity)) : defaults.opacity,
      showTranslationInOverlay: typeof p.showTranslationInOverlay === 'boolean' ? p.showTranslationInOverlay : true,
      showAnswerInOverlay: typeof p.showAnswerInOverlay === 'boolean' ? p.showAnswerInOverlay : true,
    };
  } catch {
    return defaults;
  }
}

export function saveBystanderSettings(patch: Partial<BystanderSettings>): BystanderSettings {
  const next: BystanderSettings = { ...loadBystanderSettings(), ...patch };
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(storagePrefix(SETTINGS_KEY_BASE), JSON.stringify(next));
    } catch {}
  }
  return next;
}

const initialPrefs = loadBystanderSettings();

let state: BystanderOverlayState = {
  status: 'idle',
  source: initialPrefs.audioSource,
  errorMsg: '',
  overlayVisible: false,
  recordingSaved: initialPrefs.saveRecording,
  lines: [],
  activeLine: null,
  activeAnswerLine: null,
  targetLang: initialPrefs.targetLang,
  fontSize: initialPrefs.fontSize,
  opacity: initialPrefs.opacity,
  showTranslation: initialPrefs.showTranslationInOverlay,
  showAnswer: initialPrefs.showAnswerInOverlay,
  elapsedSec: 0,
  isSpeaking: false,
};

let actions: BystanderActions = {};
const listeners = new Set<(s: BystanderOverlayState) => void>();

function emit() {
  for (const fn of listeners) {
    try {
      fn(state);
    } catch {}
  }
}

export function getBystanderState(): BystanderOverlayState {
  return state;
}

export function subscribeBystander(fn: (s: BystanderOverlayState) => void): () => void {
  listeners.add(fn);
  try {
    fn(state);
  } catch {}
  return () => {
    listeners.delete(fn);
  };
}

export function updateBystanderState(patch: Partial<BystanderOverlayState>) {
  state = { ...state, ...patch };
  emit();
}

export function setBystanderActions(next: BystanderActions) {
  actions = next;
}

export function getBystanderActions(): BystanderActions {
  return actions;
}
