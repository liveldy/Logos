import { storagePrefix } from '../config/edition';

export type BystanderAudioSource = 'system' | 'mic' | 'both';
export type BystanderReplyStyle = 'bullets' | 'direct' | 'detailed';
export type BystanderSpeedMode = 'fast' | 'balanced' | 'accurate';

export const SPEAKER_ROLE_COLORS = [
  { hex: '#38BDF8', bg: 'rgba(56, 189, 248, 0.16)', border: 'rgba(56, 189, 248, 0.42)', text: '#7DD3FC', rgb: [56, 189, 248] as const },
  { hex: '#10B981', bg: 'rgba(16, 185, 129, 0.16)', border: 'rgba(16, 185, 129, 0.42)', text: '#6EE7B7', rgb: [16, 185, 129] as const },
  { hex: '#3B82F6', bg: 'rgba(59, 130, 246, 0.16)', border: 'rgba(59, 130, 246, 0.42)', text: '#93C5FD', rgb: [59, 130, 246] as const },
  { hex: '#F97066', bg: 'rgba(249, 112, 102, 0.16)', border: 'rgba(249, 112, 102, 0.42)', text: '#FCA5A5', rgb: [249, 112, 102] as const },
  { hex: '#14B8A6', bg: 'rgba(20, 184, 166, 0.16)', border: 'rgba(20, 184, 166, 0.42)', text: '#5EEAD4', rgb: [20, 184, 166] as const },
  { hex: '#94A3B8', bg: 'rgba(148, 163, 184, 0.16)', border: 'rgba(148, 163, 184, 0.42)', text: '#CBD5E1', rgb: [148, 163, 184] as const },
];

export function getSpeakerColorStyle(colorIdx?: number) {
  const safe = Math.abs(Math.floor(colorIdx || 0)) % SPEAKER_ROLE_COLORS.length;
  return SPEAKER_ROLE_COLORS[safe];
}

export function resolveSpeakerDisplayName(
  speakerId?: string,
  speakerLabel?: string,
  speakerNames?: Record<string, string>,
): string {
  if (speakerId && speakerNames && speakerNames[speakerId]?.trim()) {
    return speakerNames[speakerId].trim();
  }
  return (speakerLabel || '').trim();
}

export interface BystanderSubtitleLine {
  id: string;
  sourceText: string;
  translatedText: string;
  isFinal: boolean;
  timestamp: number;
  speakerId?: string;
  speakerLabel?: string;
  speakerColorIdx?: number;
  detectedLang?: string;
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
  enableDiarization: boolean;
  speedMode: BystanderSpeedMode;
  speakerNames: Record<string, string>;
  replyStyle: BystanderReplyStyle;
  saveRecording: boolean;
  audioEngineMode: 'ai' | 'local';
  audioProfileId: string;
  audioModel: string;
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
  diarizationEngine?: string;
  speakerNames: Record<string, string>;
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

export const BYSTANDER_SPEED_MODES: Array<{ value: BystanderSpeedMode; modelSize: string; zh: string; en: string }> = [
  { value: 'fast', modelSize: 'tiny', zh: '极速低延迟 (tiny)', en: 'Ultra-fast (tiny)' },
  { value: 'balanced', modelSize: 'base', zh: '均衡推荐 (base)', en: 'Balanced (base)' },
  { value: 'accurate', modelSize: 'small', zh: '高精识别 (small)', en: 'Accurate (small)' },
];

export const BYSTANDER_AUDIO_MODEL_PRESETS = [
  'qwen3-omni-flash',
  'qwen3.5-omni-flash',
  'qwen3.8-omni-flash',
  'whisper-large-v3-turbo',
  'whisper-1',
];

export function loadBystanderSettings(): BystanderSettings {
  const defaults: BystanderSettings = {
    audioSource: 'system',
    targetLang: 'zh',
    enableTranslate: true,
    enableAutoAnswer: true,
    enableDiarization: true,
    speedMode: 'fast',
    speakerNames: {},
    replyStyle: 'bullets',
    saveRecording: false, // NEVER auto-record unless user explicitly opts in
    audioEngineMode: 'ai',
    audioProfileId: '',
    audioModel: '',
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
    const speakerNames: Record<string, string> = {};
    if (p.speakerNames && typeof p.speakerNames === 'object') {
      for (const [k, v] of Object.entries(p.speakerNames)) {
        if (typeof v === 'string' && v.trim()) speakerNames[k] = v.trim().slice(0, 24);
      }
    }
    return {
      audioSource: p.audioSource === 'mic' || p.audioSource === 'both' || p.audioSource === 'system' ? p.audioSource : defaults.audioSource,
      targetLang: typeof p.targetLang === 'string' && p.targetLang ? p.targetLang : defaults.targetLang,
      enableTranslate: typeof p.enableTranslate === 'boolean' ? p.enableTranslate : defaults.enableTranslate,
      enableAutoAnswer: typeof p.enableAutoAnswer === 'boolean' ? p.enableAutoAnswer : defaults.enableAutoAnswer,
      enableDiarization: typeof p.enableDiarization === 'boolean' ? p.enableDiarization : defaults.enableDiarization,
      speedMode: p.speedMode === 'balanced' || p.speedMode === 'accurate' || p.speedMode === 'fast' ? p.speedMode : defaults.speedMode,
      speakerNames,
      replyStyle: p.replyStyle === 'direct' || p.replyStyle === 'detailed' || p.replyStyle === 'bullets' ? p.replyStyle : defaults.replyStyle,
      saveRecording: Boolean(p.saveRecording),
      audioEngineMode: p.audioEngineMode === 'local' ? 'local' : 'ai',
      audioProfileId: typeof p.audioProfileId === 'string' ? p.audioProfileId : '',
      audioModel: typeof p.audioModel === 'string' ? p.audioModel : '',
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
  diarizationEngine: '',
  speakerNames: initialPrefs.speakerNames,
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
