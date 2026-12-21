import { storagePrefix } from '../config/edition';
import { translateText } from '../i18n';

export type IMEMode = 'system' | 'alpha' | 'math' | 'handwriting';

export type IMEAreaKey =
  | 'editor'
  | 'assistant'
  | 'quiz'
  | 'teaching'
  | 'memory'
  | 'infovault'
  | 'general';

export interface IMEPrefs {
  auto_popup: boolean;
  defaults: Record<IMEAreaKey, IMEMode>;
}

export interface IMEAreaSpec {
  key: IMEAreaKey;
  labelZh: string;
  labelEn: string;
  descZh: string;
  descEn: string;
}

export const IME_AREA_SPECS: readonly IMEAreaSpec[] = [
  {
    key: 'editor',
    labelZh: '文档编辑区',
    labelEn: 'Document Editor',
    descZh: '知识库 Markdown 编辑、大纲与可视化编辑输入',
    descEn: 'Knowledge base Markdown and visual editors',
  },
  {
    key: 'assistant',
    labelZh: 'AI 助手对话',
    labelEn: 'Assistant Chat',
    descZh: '右侧 Logos 助手消息输入框',
    descEn: 'Assistant composer input',
  },
  {
    key: 'quiz',
    labelZh: '互动测验',
    labelEn: 'Quiz Tool',
    descZh: '测验答题与题目编辑区域',
    descEn: 'Quiz answer and question editing inputs',
  },
  {
    key: 'teaching',
    labelZh: '教学工具',
    labelEn: 'Teaching Tool',
    descZh: '1 对 1 教学课堂与课程输入区域',
    descEn: '1-on-1 teaching classroom and planning inputs',
  },
  {
    key: 'memory',
    labelZh: '词汇记忆',
    labelEn: 'Vocabulary Memory',
    descZh: '单词默写、复写与词库搜索输入',
    descEn: 'Word dictation, copying, and deck search inputs',
  },
  {
    key: 'infovault',
    labelZh: '信息匣',
    labelEn: 'InfoVault',
    descZh: '个人卡片与字段编辑区域',
    descEn: 'Personal vault card and field editors',
  },
  {
    key: 'general',
    labelZh: '通用输入框',
    labelEn: 'General Inputs',
    descZh: '搜索框、弹窗表单与其余可编辑位置',
    descEn: 'Search bars, modals, and other editable inputs',
  },
];

export function getIMEModeLabel(mode: IMEMode): string {
  switch (mode) {
    case 'alpha':
      return translateText('字母输入法', 'Alpha');
    case 'math':
      return translateText('公式输入法', 'Formula');
    case 'handwriting':
      return translateText('手写输入法', 'Handwriting');
    default:
      return translateText('系统默认', 'System');
  }
}

export const DEFAULT_IME_PREFS: IMEPrefs = {
  auto_popup: true,
  defaults: {
    editor: 'system',
    assistant: 'system',
    quiz: 'math',
    teaching: 'system',
    memory: 'alpha',
    infovault: 'system',
    general: 'system',
  },
};

function sanitizeIMEMode(v: unknown, fallback: IMEMode): IMEMode {
  if (v === 'system' || v === 'alpha' || v === 'math' || v === 'handwriting') return v;
  return fallback;
}

export function normalizeIMEPrefs(raw: unknown): IMEPrefs {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};
  const dSrc = src.defaults && typeof src.defaults === 'object' ? (src.defaults as Record<string, any>) : {};
  const defaults = { ...DEFAULT_IME_PREFS.defaults };
  for (const spec of IME_AREA_SPECS) {
    defaults[spec.key] = sanitizeIMEMode(dSrc[spec.key], DEFAULT_IME_PREFS.defaults[spec.key]);
  }
  return {
    auto_popup: typeof src.auto_popup === 'boolean' ? src.auto_popup : DEFAULT_IME_PREFS.auto_popup,
    defaults,
  };
}

function imeStorageKey(accountId?: string): string {
  const uid = (accountId || 'guest').trim() || 'guest';
  return `${storagePrefix('logos_ime_prefs_v1')}_${uid}`;
}

export function loadIMEPrefs(serverPrefs?: Record<string, any> | null, accountId?: string): IMEPrefs {
  if (serverPrefs && typeof serverPrefs === 'object' && serverPrefs.ime_prefs) {
    const normalized = normalizeIMEPrefs(serverPrefs.ime_prefs);
    try {
      localStorage.setItem(imeStorageKey(accountId), JSON.stringify(normalized));
    } catch {}
    return normalized;
  }
  try {
    const raw = localStorage.getItem(imeStorageKey(accountId));
    if (raw) {
      return normalizeIMEPrefs(JSON.parse(raw));
    }
  } catch {}
  return {
    auto_popup: DEFAULT_IME_PREFS.auto_popup,
    defaults: { ...DEFAULT_IME_PREFS.defaults },
  };
}

export function saveLocalIMEPrefs(accountId: string | undefined, prefs: IMEPrefs): void {
  const normalized = normalizeIMEPrefs(prefs);
  try {
    localStorage.setItem(imeStorageKey(accountId), JSON.stringify(normalized));
  } catch {}
  window.dispatchEvent(new CustomEvent('logos-ime-prefs-changed', { detail: normalized }));
}

export function detectIMEArea(el: HTMLElement | null): IMEAreaKey {
  if (!el) return 'general';
  const explicit = el.closest('[data-ime-area]')?.getAttribute('data-ime-area');
  if (
    explicit === 'editor' ||
    explicit === 'assistant' ||
    explicit === 'quiz' ||
    explicit === 'teaching' ||
    explicit === 'memory' ||
    explicit === 'infovault' ||
    explicit === 'general'
  ) {
    return explicit;
  }
  if (el.closest('.kb-editor-root, .kb-editor, .kb-editor-pane, .kb-doc-pane, .kb-split, .editor-area, .visual-md-editor, .ProseMirror, .md-textarea, .share-comment-form')) return 'editor';
  if (el.closest('.chat-pane, .chat-composer, .chat-input-wrap')) return 'assistant';
  if (el.closest('.quiz-panel, .quiz-workbench, .quiz-card')) return 'quiz';
  if (el.closest('.teaching-panel, .teaching-workbench, .teaching-chat-composer')) return 'teaching';
  if (el.closest('.memory-panel, .memory-workbench, .mem-stage')) return 'memory';
  if (el.closest('.infovault-panel, .infovault-shell')) return 'infovault';
  return 'general';
}

export function isEditableIMETarget(node: EventTarget | null): node is HTMLInputElement | HTMLTextAreaElement | HTMLElement {
  if (!(node instanceof HTMLElement)) return false;
  if (node.closest('[data-ime-ignore="true"]') || node.closest('.global-ime-dock')) return false;
  if (node instanceof HTMLTextAreaElement) {
    return !node.readOnly && !node.disabled;
  }
  if (node instanceof HTMLInputElement) {
    if (node.readOnly || node.disabled) return false;
    const t = (node.type || 'text').toLowerCase();
    return ['text', 'search', 'email', 'url', 'tel', 'number'].includes(t);
  }
  if (node.isContentEditable) {
    return true;
  }
  return false;
}

function setNativeControlValue(el: HTMLInputElement | HTMLTextAreaElement, nextVal: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(el, nextVal);
  } else {
    el.value = nextVal;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

export function insertTextIntoTarget(
  el: HTMLInputElement | HTMLTextAreaElement | HTMLElement | null,
  text: string,
  caretBack = 0,
): void {
  if (!el || !text) return;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const cur = el.value ?? '';
    let start = cur.length;
    let end = cur.length;
    try {
      if (typeof el.selectionStart === 'number') start = el.selectionStart;
      if (typeof el.selectionEnd === 'number') end = el.selectionEnd;
    } catch {}
    start = Math.max(0, Math.min(cur.length, start));
    end = Math.max(start, Math.min(cur.length, end));
    const nextVal = cur.slice(0, start) + text + cur.slice(end);
    const nextCaret = Math.max(0, start + text.length - caretBack);
    setNativeControlValue(el, nextVal);
    window.requestAnimationFrame(() => {
      try {
        el.focus({ preventScroll: true });
        el.setSelectionRange(nextCaret, nextCaret);
      } catch {}
    });
    return;
  }

  if (el.isContentEditable) {
    try {
      el.focus({ preventScroll: true });
      const inserted = document.execCommand('insertText', false, text);
      if (!inserted) {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          range.deleteContents();
          const tNode = document.createTextNode(text);
          range.insertNode(tNode);
          range.setStartAfter(tNode);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } catch {}
  }
}

export function deleteCharInTarget(el: HTMLInputElement | HTMLTextAreaElement | HTMLElement | null): void {
  if (!el) return;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const cur = el.value ?? '';
    let start = cur.length;
    let end = cur.length;
    try {
      if (typeof el.selectionStart === 'number') start = el.selectionStart;
      if (typeof el.selectionEnd === 'number') end = el.selectionEnd;
    } catch {}
    start = Math.max(0, Math.min(cur.length, start));
    end = Math.max(start, Math.min(cur.length, end));
    let nextVal = cur;
    let nextCaret = start;
    if (start !== end) {
      nextVal = cur.slice(0, start) + cur.slice(end);
      nextCaret = start;
    } else if (start > 0) {
      nextVal = cur.slice(0, start - 1) + cur.slice(start);
      nextCaret = start - 1;
    } else {
      return;
    }
    setNativeControlValue(el, nextVal);
    window.requestAnimationFrame(() => {
      try {
        el.focus({ preventScroll: true });
        el.setSelectionRange(nextCaret, nextCaret);
      } catch {}
    });
    return;
  }

  if (el.isContentEditable) {
    try {
      el.focus({ preventScroll: true });
      document.execCommand('delete', false);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } catch {}
  }
}
