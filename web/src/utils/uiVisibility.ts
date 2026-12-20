import { storagePrefix } from '../config/edition';

export type DocInnerMenuMode = 'all' | 'blank_only' | 'off';

export interface UIVisibilityConfig {
  /** Mobile-only document inner long-press context menu */
  doc_inner_menu: DocInnerMenuMode;
  /** Topbar 4 icon buttons in KnowledgeBase directory header */
  kb_top_menu: boolean;
  /** Top menu action buttons inside the document editor/preview pane */
  doc_top_menu: boolean;
  /** 3 model/profile/thinking dropdown pickers above assistant composer */
  assistant_model_picker: boolean;
}

export type UIDeviceProfile = 'desktop' | 'mobile';

export const DEFAULT_UI_VISIBILITY: UIVisibilityConfig = {
  doc_inner_menu: 'all',
  kb_top_menu: true,
  doc_top_menu: true,
  assistant_model_picker: true,
};

export function detectUIDeviceProfile(): UIDeviceProfile {
  if (typeof window === 'undefined') return 'desktop';
  const coarse = Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  return window.innerWidth <= 900 || (coarse && window.innerWidth <= 960) ? 'mobile' : 'desktop';
}

function uiVisStorageKey(ownerKey: string, device: UIDeviceProfile): string {
  return storagePrefix(`logos_ui_visibility_${ownerKey || 'guest'}_${device}`);
}

export function normalizeUIVisibility(raw: any): UIVisibilityConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_UI_VISIBILITY };
  }
  const modeRaw = String(raw.doc_inner_menu ?? 'all');
  const docInnerMode: DocInnerMenuMode =
    modeRaw === 'off' || modeRaw === 'blank_only' || modeRaw === 'all' ? modeRaw : 'all';
  return {
    doc_inner_menu: docInnerMode,
    kb_top_menu: raw.kb_top_menu !== false,
    doc_top_menu: raw.doc_top_menu !== false,
    assistant_model_picker: raw.assistant_model_picker !== false,
  };
}

export function loadLocalUIVisibility(ownerKey: string, device: UIDeviceProfile): UIVisibilityConfig {
  try {
    const raw = localStorage.getItem(uiVisStorageKey(ownerKey, device));
    if (raw) {
      return normalizeUIVisibility(JSON.parse(raw));
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_UI_VISIBILITY };
}

export function saveLocalUIVisibility(ownerKey: string, device: UIDeviceProfile, cfg: UIVisibilityConfig): void {
  try {
    localStorage.setItem(uiVisStorageKey(ownerKey, device), JSON.stringify(normalizeUIVisibility(cfg)));
  } catch {
    // ignore storage errors
  }
}

export function extractAccountUIVisibility(
  prefs: Record<string, any> | undefined | null,
  device: UIDeviceProfile,
): UIVisibilityConfig | null {
  const bucket = prefs?.ui_visibility;
  if (!bucket || typeof bucket !== 'object') return null;
  const sub = bucket[device];
  if (!sub || typeof sub !== 'object') return null;
  return normalizeUIVisibility(sub);
}
