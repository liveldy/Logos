import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatChinaDate, formatChinaDateTime, getChinaDateISO } from '../utils/chinaTime';
import {
  ArrowDown,
  ArrowUp,
  Award,
  BookmarkPlus,
  Camera,
  Check,
  Copy,
  CreditCard,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Folder,
  FolderPlus,
  GripVertical,
  IdCard,
  ImagePlus,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCw,
  ScrollText,
  Search,
  Send,
  Sparkles,
  Tag,
  Trash2,
  Unlock,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api, isMobileViewportOrDevice, loadFeatureModelRoutesPrefs, loadModelLibraryPrefs, saveDataUrlToDevice, saveTextToDevice } from '../api';
import { getDefaultProfileFromList } from '../utils/modelLibrary';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { useI18n } from '../i18n';
import { CloudUser } from '../types';
import { copyTextReliable } from '../utils/clipboard';
import { isDesktopCustomPickerAvailable, pickDesktopImageDataURL } from '../utils/desktopFilePicker';
import {
  createDefaultInfoVaultPresets,
  createInfoVaultId,
  extractJsonPath,
  getFieldNonEmptyValues,
  getFieldValues,
  getInfoVaultCooldownKey,
  getInfoVaultLocalLockKey,
  INFOVAULT_FIELD_TYPES,
  InfoVaultData,
  InfoVaultField,
  InfoVaultFieldType,
  InfoVaultItem,
  withFieldValues,
  InfoVaultPreset,
  InfoVaultSection,
  LIVE_API_PRESETS,
  loadLocalInfoVault,
  normalizeInfoVaultData,
  saveLocalInfoVault,
  sectionToMarkdown,
  sha256Hex,
} from '../utils/infovaultModel';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { ImageScanCropModal } from './ImageScanCropModal';

interface Props {
  ownerKey?: string;
  cloudUser?: CloudUser | null;
  isMobileDevice?: boolean;
  onSendToAssistant?: (prompt: string) => void;
  onCreateDocFromTool?: (title: string, markdown: string) => Promise<boolean | void> | boolean | void;
  onOpenResume?: () => void;
}

const SECTION_ICON = (kind: InfoVaultSection['kind']) => {
  switch (kind) {
    case 'personal':
      return <User size={15} />;
    case 'cards':
      return <CreditCard size={15} />;
    case 'certs':
      return <Award size={15} />;
    default:
      return <Folder size={15} />;
  }
};

function renderSectionCardPNG(
  sec: InfoVaultSection,
  includeSensitive: boolean,
  themeStyle: 'cobalt' | 'slate' = 'cobalt',
): string {
  const width = 960;
  const pad = 44;
  let estHeight = 148;
  sec.items.forEach((it) => {
    const rowCount = it.fields.reduce((acc, f) => acc + Math.max(1, getFieldNonEmptyValues(f).length), 0);
    estHeight += 64 + Math.max(1, rowCount) * 40 + 28;
  });
  const height = Math.max(360, estHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);

  // Clean slate/cobalt palette
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#f8fafc');
  bgGrad.addColorStop(1, '#eef2f6');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = themeStyle === 'slate' ? '#334155' : '#1d4ed8';
  ctx.fillRect(0, 0, width, 8);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 30px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(sec.title, pad, 64);

  ctx.fillStyle = '#64748b';
  ctx.font = '400 14px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`知明 Logos · 信息匣卡片导出 · ${formatChinaDate()}`, pad, 92);

  let y = 122;
  sec.items.forEach((it) => {
    const rowCount = it.fields.reduce((acc, f) => acc + Math.max(1, getFieldNonEmptyValues(f).length), 0);
    const cardH = 56 + Math.max(1, rowCount) * 40 + 18;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#dbe4f0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pad, y, width - pad * 2, cardH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 19px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(it.title, pad + 22, y + 34);
    if (it.subtitle) {
      ctx.fillStyle = '#64748b';
      ctx.font = '400 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(it.subtitle, pad + 22, y + 54);
    }

    let fy = y + (it.subtitle ? 76 : 62);
    it.fields.forEach((f) => {
      const vals = getFieldNonEmptyValues(f);
      const displayRows =
        f.sensitive && !includeSensitive
          ? ['••••••••']
          : vals.length > 0
            ? vals
            : [f.field_type === 'live_api' ? '未查询' : '未填写'];
      displayRows.forEach((val, vIdx) => {
        ctx.fillStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.roundRect(pad + 20, fy - 20, width - pad * 2 - 40, 32, 7);
        ctx.fill();

        if (vIdx === 0) {
          ctx.fillStyle = '#475569';
          ctx.font = '500 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.fillText(f.label.slice(0, 14), pad + 32, fy + 1);
        }

        ctx.fillStyle = '#0f172a';
        ctx.font = '400 14px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(String(val).replace(/\n/g, ' ').slice(0, 56), pad + 200, fy + 1);
        fy += 40;
      });
    });
    y += cardH + 20;
  });

  return canvas.toDataURL('image/png');
}

function triggerDownload(_url: string, _filename: string) {
  // Replaced by saveDataUrlToDevice / saveTextToDevice so desktop prompts native Save As dialog.
}

export const InfoVaultWorkbenchPanel: React.FC<Props> = ({
  ownerKey = 'guest',
  cloudUser,
  isMobileDevice,
  onSendToAssistant,
  onCreateDocFromTool,
  onOpenResume,
}) => {
  const { tx } = useI18n();
  const dialog = useDialog();
  const useServerVault = !IS_PORTABLE_EDITION && Boolean(cloudUser);
  const isDesktopAppHost = typeof window !== 'undefined' && Boolean((window as any)?.go?.main?.App);
  const showCameraScanButton = !isDesktopAppHost && (isMobileDevice ?? isMobileViewportOrDevice());

  const [mode, setMode] = useState<'browse' | 'edit'>('browse');
  const [data, setData] = useState<InfoVaultData>(() => loadLocalInfoVault(ownerKey));
  const [activeSecId, setActiveSecId] = useState<string>('sec_personal');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [query, setQuery] = useState<string>('');
  const [revealedFields, setRevealedFields] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [fetchingApiKey, setFetchingApiKey] = useState<string>('');

  const [hasPassword, setHasPassword] = useState<boolean>(false);
  const [locked, setLocked] = useState<boolean>(false);
  const [unlockInput, setUnlockInput] = useState<string>('');
  const [pwBusy, setPwBusy] = useState<boolean>(false);
  const [pwModal, setPwModal] = useState<'set' | 'remove' | null>(null);
  const [oldPwInput, setOldPwInput] = useState<string>('');
  const [newPwInput, setNewPwInput] = useState<string>('');
  const [newTagInput, setNewTagInput] = useState<string>('');
  const [showSecModal, setShowSecModal] = useState<boolean>(false);
  const [secDraftTitle, setSecDraftTitle] = useState<string>('');
  const [secDraftKind, setSecDraftKind] = useState<InfoVaultSection['kind']>('custom');

  // Crash-safe image picker + camera scan/crop modal state
  const [scanModal, setScanModal] = useState<{
    secId: string;
    itemId: string;
    initialUrl: string | null;
    startCamera: boolean;
  } | null>(null);

  // Drag reorder state
  const [dragField, setDragField] = useState<{ itemId: string; index: number } | null>(null);

  // Export modal state
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [exportIncludeSensitive, setExportIncludeSensitive] = useState<boolean>(false);
  const [cardPreview, setCardPreview] = useState<{
    dataUrl: string;
    filename: string;
    section: InfoVaultSection;
    includeSensitive: boolean;
    themeStyle: 'cobalt' | 'slate';
  } | null>(null);
  const [imagePreview, setImagePreview] = useState<{ url: string; name: string } | null>(null);
  const [imageZoom, setImageZoom] = useState(1);
  const [imageLandscapeRot, setImageLandscapeRot] = useState(false);
  const [aiFillingKey, setAiFillingKey] = useState('');
  const [showPresetModal, setShowPresetModal] = useState<boolean>(false);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [unsyncedWarn, setUnsyncedWarn] = useState<boolean>(false);
  const unsyncedWarnRef = useRef<boolean>(false);
  unsyncedWarnRef.current = unsyncedWarn;

  const saveTimerRef = useRef<number | null>(null);
  const dataRef = useRef<InfoVaultData>(data);
  dataRef.current = data;
  const dirtyRef = useRef<boolean>(false);
  const saveSeqRef = useRef<number>(0);
  const inFlightSavesRef = useRef<number>(0);
  const ownerKeyRef = useRef<string>(ownerKey);
  const useServerVaultRef = useRef<boolean>(useServerVault);
  ownerKeyRef.current = ownerKey;
  useServerVaultRef.current = useServerVault;
  const quotaWarnedRef = useRef<boolean>(false);
  const imgInputTargetRef = useRef<{ secId: string; itemId: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const filePickBusyRef = useRef(false);

  const dialogRef = useRef(dialog);
  dialogRef.current = dialog;
  const txRef = useRef(tx);
  txRef.current = tx;
  const loadErrAtRef = useRef<number>(0);
  const loadInFlightRef = useRef<boolean>(false);
  const saveErrAtRef = useRef<number>(0);
  const pendingFollowupSaveRef = useRef<boolean>(false);

  const flushPendingSave = useCallback(async (forceOwner?: string, forceServer?: boolean) => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (!dirtyRef.current) return;
    if (inFlightSavesRef.current > 0) {
      // Serialize saves so multi-MB payloads never pile up and abort/timeout each other
      pendingFollowupSaveRef.current = true;
      return;
    }
    const targetOwner = forceOwner ?? ownerKeyRef.current;
    const targetServer = forceServer ?? useServerVaultRef.current;
    const snapshot = dataRef.current;
    const localOk = saveLocalInfoVault(targetOwner, snapshot);
    if (!localOk && !quotaWarnedRef.current) {
      quotaWarnedRef.current = true;
      dialogRef.current.toast(txRef.current('本地缓存已满，请登录云端同步或清理大图附件', 'Local storage full — sync online or remove large images'), 'warn');
    }
    if (!targetServer) {
      dirtyRef.current = false;
      setUnsyncedWarn(false);
      return;
    }
    const seq = ++saveSeqRef.current;
    inFlightSavesRef.current += 1;
    setSaving(true);
    try {
      await api.saveInfoVault(snapshot);
      saveErrAtRef.current = 0;
      if (seq === saveSeqRef.current) {
        dirtyRef.current = false;
        setUnsyncedWarn(false);
      }
    } catch (e: any) {
      const isAborted = e?.name === 'AbortError' || /aborted/i.test(String(e?.message || ''));
      setUnsyncedWarn(true);
      if (!isAborted && Date.now() - saveErrAtRef.current > 15000 && document.visibilityState !== 'hidden') {
        saveErrAtRef.current = Date.now();
        dialogRef.current.toast(
          e?.name === 'TimeoutError'
            ? txRef.current('同步信息匣超时，已保留本地改动并将在稍后重试', 'InfoVault sync timed out; local edits preserved')
            : (e?.message || txRef.current('同步信息匣失败，已保留本地改动并将在下次保存重试', 'Failed to sync InfoVault; local edits preserved')),
          'warn',
        );
      }
    } finally {
      inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      if (pendingFollowupSaveRef.current && dirtyRef.current) {
        pendingFollowupSaveRef.current = false;
        void flushPendingSave(ownerKeyRef.current, useServerVaultRef.current);
        return;
      }
      if (inFlightSavesRef.current === 0) setSaving(false);
    }
  }, []);

  const loadVault = useCallback(async (force = false) => {
    if (dirtyRef.current || inFlightSavesRef.current > 0 || loadInFlightRef.current) {
      // Never clobber active unsaved local edits or pile up concurrent fetches
      return;
    }
    if (!force && Date.now() - loadErrAtRef.current < 15000) {
      return;
    }
    if (useServerVault) {
      loadInFlightRef.current = true;
      try {
        const view = await api.getInfoVault();
        loadErrAtRef.current = 0;
        setHasPassword(Boolean(view.has_password));
        setLocked(Boolean(view.locked));
        if (view.locked) {
          return;
        }
        if (view.data) {
          const norm = normalizeInfoVaultData(view.data);
          const local = loadLocalInfoVault(ownerKey);
          const srvTime = Date.parse(norm.updated_at || '') || 0;
          const locTime = Date.parse(local.updated_at || '') || 0;
          // If local unsynced copy is newer than server, keep local and retry push
          if (locTime > srvTime + 1000 && local.sections.length > 0 && unsyncedWarnRef.current) {
            dataRef.current = local;
            setData(local);
            dirtyRef.current = true;
            void flushPendingSave(ownerKey, true);
            return;
          }
          dataRef.current = norm;
          setData(norm);
          saveLocalInfoVault(ownerKey, norm);
          setActiveSecId((prev) =>
            norm.sections.some((s) => s.id === prev) ? prev : norm.sections[0]?.id || '',
          );
        }
        return;
      } catch (e: any) {
        loadErrAtRef.current = Date.now();
        console.warn('loadVault server error:', e);
        // Only warn when visible and not spamming repeatedly
        if (document.visibilityState !== 'hidden') {
          dialogRef.current.toast(txRef.current('云端信息匣拉取失败，请检查网络连接', 'Failed to fetch cloud InfoVault'), 'warn');
        }
        return;
      } finally {
        loadInFlightRef.current = false;
      }
    }
    const localHash = localStorage.getItem(getInfoVaultLocalLockKey(ownerKey)) || '';
    const until = Number(localStorage.getItem(getInfoVaultCooldownKey(ownerKey)) || '0');
    const isHasPw = Boolean(localHash);
    const isLocked = isHasPw && Date.now() > until;
    setHasPassword(isHasPw);
    setLocked(isLocked);
    if (!isLocked) {
      const local = loadLocalInfoVault(ownerKey);
      dataRef.current = local;
      setData(local);
      setActiveSecId((prev) =>
        local.sections.some((s) => s.id === prev) ? prev : local.sections[0]?.id || '',
      );
    }
  }, [ownerKey, useServerVault, flushPendingSave]);

  useEffect(() => {
    void loadVault();
    const onEvt = () => void loadVault();
    const onBeforeUnload = () => {
      if (dirtyRef.current) void flushPendingSave();
    };
    const onVisChange = () => {
      if (document.visibilityState === 'hidden' && dirtyRef.current) void flushPendingSave();
    };
    window.addEventListener('logos:infovault-updated', onEvt);
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.removeEventListener('logos:infovault-updated', onEvt);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisChange);
      if (dirtyRef.current) void flushPendingSave(ownerKeyRef.current, useServerVaultRef.current);
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [loadVault, flushPendingSave]);

  const persistData = useCallback(
    (nextOrUpdater: InfoVaultData | ((prev: InfoVaultData) => InfoVaultData), immediate = false) => {
      const base = dataRef.current;
      const resolved = typeof nextOrUpdater === 'function' ? nextOrUpdater(base) : nextOrUpdater;
      const stamped: InfoVaultData = { ...resolved, updated_at: new Date().toISOString() };
      dataRef.current = stamped;
      dirtyRef.current = true;
      setData(stamped);
      const localOk = saveLocalInfoVault(ownerKeyRef.current, stamped);
      if (!localOk && !quotaWarnedRef.current) {
        quotaWarnedRef.current = true;
        dialog.toast(tx('本地缓存已满，建议清理过大图片或登录后云端同步', 'Local storage full — remove oversized images or sign in'), 'warn');
      }
      if (!useServerVaultRef.current) {
        dirtyRef.current = false;
        return;
      }
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        void flushPendingSave();
        return;
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        void flushPendingSave();
      }, 950);
    },
    [dialog, tx, flushPendingSave],
  );

  const handleCopy = async (key: string, value: string) => {
    if (!value) {
      dialog.toast(tx('内容为空', 'Field is empty'), 'warn');
      return;
    }
    const ok = await copyTextReliable(value);
    if (ok) {
      setCopiedKey(key);
      dialog.toast(tx('已复制', 'Copied'), 'info');
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1400);
    } else {
      dialog.toast(tx('复制失败，请手动选中复制', 'Copy failed'), 'error');
    }
  };

  const handleUnlock = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!unlockInput.trim()) return;
    setPwBusy(true);
    try {
      if (useServerVault) {
        const view = await api.unlockInfoVault(unlockInput);
        setLocked(Boolean(view.locked));
        setHasPassword(Boolean(view.has_password));
        if (view.data) {
          const norm = normalizeInfoVaultData(view.data);
          setData(norm);
          saveLocalInfoVault(ownerKey, norm);
        }
      } else {
        const stored = localStorage.getItem(getInfoVaultLocalLockKey(ownerKey)) || '';
        const hashed = await sha256Hex(unlockInput.trim());
        if (hashed !== stored) throw new Error(tx('密码不正确', 'Wrong password'));
        localStorage.setItem(getInfoVaultCooldownKey(ownerKey), String(Date.now() + 3600 * 1000));
        setLocked(false);
        setData(loadLocalInfoVault(ownerKey));
      }
      setUnlockInput('');
    } catch (err: any) {
      dialog.toast(err?.message || tx('解锁失败', 'Unlock failed'), 'error');
    } finally {
      setPwBusy(false);
    }
  };

  const handleLockNow = async () => {
    if (dirtyRef.current) await flushPendingSave();
    if (useServerVault) await api.lockInfoVault();
    else localStorage.removeItem(getInfoVaultCooldownKey(ownerKey));
    setLocked(true);
  };

  const handleConfirmPasswordModal = async () => {
    setPwBusy(true);
    try {
      if (pwModal === 'set') {
        if (newPwInput.trim().length < 4) {
          dialog.toast(tx('密码长度至少 4 位', 'Password must be at least 4 characters'), 'warn');
          return;
        }
        if (useServerVault) {
          const view = await api.setInfoVaultPassword(oldPwInput, newPwInput);
          setHasPassword(Boolean(view.has_password));
          setLocked(Boolean(view.locked));
        } else {
          if (hasPassword) {
            const cur = await sha256Hex(oldPwInput.trim());
            if (cur !== (localStorage.getItem(getInfoVaultLocalLockKey(ownerKey)) || '')) {
              throw new Error(tx('原密码不正确', 'Current password incorrect'));
            }
          }
          const nextHash = await sha256Hex(newPwInput.trim());
          localStorage.setItem(getInfoVaultLocalLockKey(ownerKey), nextHash);
          localStorage.setItem(getInfoVaultCooldownKey(ownerKey), String(Date.now() + 3600 * 1000));
          setHasPassword(true);
          setLocked(false);
        }
        dialog.toast(tx('信息匣密码已设置（解锁后 1 小时免密）', 'InfoVault password saved'), 'info');
      } else if (pwModal === 'remove') {
        if (useServerVault) {
          const view = await api.removeInfoVaultPassword(oldPwInput);
          setHasPassword(Boolean(view.has_password));
          setLocked(false);
        } else {
          const cur = await sha256Hex(oldPwInput.trim());
          if (cur !== (localStorage.getItem(getInfoVaultLocalLockKey(ownerKey)) || '')) {
            throw new Error(tx('原密码不正确', 'Current password incorrect'));
          }
          localStorage.removeItem(getInfoVaultLocalLockKey(ownerKey));
          localStorage.removeItem(getInfoVaultCooldownKey(ownerKey));
          setHasPassword(false);
          setLocked(false);
        }
        dialog.toast(tx('已移除信息匣密码', 'Password removed'), 'info');
      }
      setPwModal(null);
      setOldPwInput('');
      setNewPwInput('');
    } catch (err: any) {
      dialog.toast(err?.message || tx('操作失败', 'Operation failed'), 'error');
    } finally {
      setPwBusy(false);
    }
  };

  const activeSection = useMemo(
    () => data.sections.find((s) => s.id === activeSecId) || data.sections[0],
    [data.sections, activeSecId],
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = activeSection?.items || [];
    return list.filter((it) => {
      if (tagFilter && !it.tags.includes(tagFilter)) return false;
      if (!q) return true;
      const text = [
        it.title,
        it.subtitle || '',
        it.notes || '',
        ...it.tags,
        ...it.fields.map((f) => `${f.label} ${f.sensitive ? '' : getFieldValues(f).join(' ')}`),
      ]
        .join(' ')
        .toLowerCase();
      return text.includes(q);
    });
  }, [activeSection, tagFilter, query]);

  const updateSection = useCallback((secId: string, fn: (sec: InfoVaultSection) => InfoVaultSection, immediate = false) => {
    persistData((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === secId ? fn(s) : s)),
    }), immediate);
  }, [persistData]);

  const appendImageToItem = (secId: string, itemId: string, dataUrl: string, name: string) => {
    updateSection(secId, (sec) => ({
      ...sec,
      items: sec.items.map((it) =>
        it.id === itemId
          ? {
              ...it,
              attachments: [...it.attachments, { id: createInfoVaultId('att'), name, url: dataUrl, kind: 'image' }],
            }
          : it,
      ),
    }), true);
  };

  const handleSaveItemAsPreset = (sec: InfoVaultSection, it: InfoVaultItem) => {
    const preset: InfoVaultPreset = {
      id: createInfoVaultId('preset'),
      name: it.title.trim() || tx('自定义预设', 'Custom Preset'),
      subtitle: it.subtitle || '',
      section_kind: sec.kind,
      tags: [...(it.tags || [])],
      fields: it.fields.map((f) => ({
        label: f.label,
        field_type: f.field_type || 'text',
        sensitive: Boolean(f.sensitive),
        resume_key: f.resume_key || '',
      })),
    };
    persistData((prev) => ({
      ...prev,
      presets: [...(prev.presets || createDefaultInfoVaultPresets()), preset],
    }), true);
    dialog.toast(tx(`已将「${preset.name}」保存为预设条目`, `Saved "${preset.name}" as a preset`), 'success');
  };

  const handleAIFillItemFromImage = async (secId: string, itemId: string, imageUrl: string) => {
    if (IS_PORTABLE_EDITION) {
      dialog.toast(tx('离线版暂不支持云端 AI 识图填表', 'AI image extraction requires online mode'), 'warn');
      return;
    }
    const sec = dataRef.current.sections.find((s) => s.id === secId);
    const it = sec?.items.find((x) => x.id === itemId);
    if (!it || !imageUrl) return;
    const labels = it.fields.map((f) => f.label).filter(Boolean);
    setAiFillingKey(itemId);
    try {
      const uid = ownerKey === 'guest' ? '' : ownerKey;
      const routes = loadFeatureModelRoutesPrefs(null, uid);
      const libs = loadModelLibraryPrefs(null, uid);
      const route = routes.diagram_vision || routes.assistant;
      const prof =
        (route?.profile_id ? libs.find((x) => x.id === route.profile_id) : undefined) ||
        getDefaultProfileFromList(libs);
      const hint =
        `请从证件/卡片/证书照片中准确识别关键文字，严格按每行「字段名: 识别值」格式输出，不要额外解释。` +
        (labels.length ? `优先匹配这些字段名：${labels.join('、')}。` : '');
      const res = await api.recognizeHandwriting(imageUrl, 'text', {
        profile_id: route?.profile_id || prof?.id,
        model: route?.model || prof?.model,
        provider: prof?.provider,
        base_url: prof?.base_url,
        api_key: prof?.api_key && !prof.api_key.includes('****') ? prof.api_key : undefined,
        context_hint: hint,
      });
      const raw = `${res.text || ''}\n${res.markdown || ''}`.trim();
      if (!raw) {
        dialog.toast(tx('未从图片中识别到有效文字', 'No text detected in image'), 'warn');
        return;
      }

      // Parse key:value pairs + Chinese ID/card/date regex fallbacks
      const kv = new Map<string, string>();
      for (const line of raw.split(/\r?\n/)) {
        const m = /^\s*[-*]?\s*\**([^:：\n]{1,18})\**\s*[:：]\s*(.+?)\s*$/.exec(line);
        if (m) {
          const k = m[1].trim().toLowerCase();
          const v = m[2].replace(/\*\*/g, '').trim();
          if (k && v && !kv.has(k)) kv.set(k, v);
        }
      }
      const idMatch = /\b(\d{17}[\dXx])\b/.exec(raw);
      const cardMatch = /\b(\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}(?:[\s-]?\d{1,3})?)\b/.exec(raw);
      const dateMatches = raw.match(/\d{4}[年./-]\d{1,2}[月./-]\d{1,2}日?/g) || [];
      const emailMatch = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/.exec(raw);
      const phoneMatch = /(?<!\d)(1[3-9]\d{9})(?!\d)/.exec(raw);

      let filled = 0;
      const matchFieldVal = (label: string): string => {
        const low = label.trim().toLowerCase();
        for (const [k, v] of kv.entries()) {
          if (k === low || k.includes(low) || low.includes(k)) return v;
        }
        if ((low.includes('身份证') || low.includes('证件号')) && idMatch) return idMatch[1];
        if (low.includes('卡号') && cardMatch) return cardMatch[1].replace(/\s+/g, '');
        if ((low.includes('日期') || low.includes('时间') || low.includes('出生')) && dateMatches.length > 0) return dateMatches[0] || '';
        if (low.includes('邮箱') && emailMatch) return emailMatch[0];
        if ((low.includes('手机') || low.includes('电话')) && phoneMatch) return phoneMatch[1];
        return '';
      };

      updateSection(secId, (s) => ({
        ...s,
        items: s.items.map((x) => {
          if (x.id !== itemId) return x;
          const nextFields = x.fields.map((f) => {
            const val = matchFieldVal(f.label);
            if (!val) return f;
            const existing = getFieldValues(f).filter((v) => v.trim());
            if (existing.includes(val)) return f;
            filled += 1;
            return withFieldValues(f, [...existing, val]);
          });
          // Append extra structured fields returned by AI if none matched existing fields
          if (filled === 0 && kv.size > 0) {
            kv.forEach((v, k) => {
              filled += 1;
              nextFields.push({ id: createInfoVaultId('fld'), label: k, value: v, values: [v], field_type: 'text' });
            });
          }
          return { ...x, fields: nextFields };
        }),
      }), true);

      if (filled > 0) {
        dialog.toast(tx(`AI 已自动填入 ${filled} 个字段`, `AI auto-filled ${filled} fields`), 'success');
      } else {
        dialog.toast(tx('识别完成，但未匹配到可填入字段，请核对图片清晰度', 'Recognized text, no matching fields found'), 'warn');
      }
    } catch (e: any) {
      dialog.toast(e?.message || tx('AI 识图填表失败', 'AI extraction failed'), 'error');
    } finally {
      setAiFillingKey('');
    }
  };

  const openImageLightbox = (url: string, name: string) => {
    setImagePreview({ url, name });
    setImageZoom(1);
    const isMobile = typeof window !== 'undefined' && (window.innerWidth <= 900 || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
    setImageLandscapeRot(isMobile && window.innerHeight > window.innerWidth);
    if (isMobile) {
      try {
        const el = document.documentElement as any;
        const p = el.requestFullscreen?.();
        Promise.resolve(p)
          .then(() => (screen.orientation as any)?.lock?.('landscape'))
          .catch(() => {});
      } catch {}
    }
  };

  const closeImageLightbox = () => {
    setImagePreview(null);
    setImageZoom(1);
    setImageLandscapeRot(false);
    try {
      (screen.orientation as any)?.unlock?.();
      if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
    } catch {}
  };

  // Crash-safe image picker: uses custom in-app DesktopFilePickerModal on Windows Desktop (no OS native dialog).
  const handlePickImage = async (secId: string, itemId: string) => {
    imgInputTargetRef.current = { secId, itemId };
    if (isDesktopCustomPickerAvailable()) {
      if (filePickBusyRef.current) return;
      filePickBusyRef.current = true;
      try {
        const res = await pickDesktopImageDataURL(tx('选择图片', 'Select image'));
        if (res?.cancelled) return;
        if (res?.error) {
          dialog.toast(String(res.error), 'warn');
          return;
        }
        if (typeof res?.dataUrl === 'string' && res.dataUrl) {
          // Imported images are attached directly; post-processing (crop/scan) only applies to captured camera photos.
          appendImageToItem(secId, itemId, res.dataUrl, res.filename || 'photo.jpg');
        }
      } catch (err: any) {
        dialog.toast(err?.message || tx('打开图片选择器失败', 'Failed to pick image'), 'error');
      } finally {
        filePickBusyRef.current = false;
      }
      return;
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleWebFileSelected = (files: FileList | null) => {
    const target = imgInputTargetRef.current;
    if (!files || !files.length || !target) return;
    const file = files[0];
    if (file.size > 5 * 1024 * 1024) {
      dialog.toast(tx('图片请控制在 5MB 以内', 'Image must be <= 5MB'), 'warn');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      if (url) {
        // Imported images are attached directly; post-processing (crop/scan) only applies to captured camera photos.
        appendImageToItem(target.secId, target.itemId, url, file.name || 'photo.jpg');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleReorderField = (secId: string, itemId: string, fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    updateSection(secId, (sec) => ({
      ...sec,
      items: sec.items.map((it) => {
        if (it.id !== itemId) return it;
        if (toIdx >= it.fields.length) return it;
        const arr = [...it.fields];
        const [moved] = arr.splice(fromIdx, 1);
        arr.splice(toIdx, 0, moved);
        return { ...it, fields: arr };
      }),
    }));
  };

  const handleQueryLiveAPI = async (secId: string, itemId: string, fld: InfoVaultField) => {
    const cfg = fld.live_api;
    if (!cfg || !cfg.endpoint.trim()) {
      dialog.toast(tx('请先在编辑模式下配置接口地址', 'Configure API endpoint in Edit mode first'), 'warn');
      return;
    }
    const fKey = `${itemId}:${fld.id}`;
    setFetchingApiKey(fKey);
    try {
      let val = '';
      if (!IS_PORTABLE_EDITION) {
        const res = await api.queryInfoVaultLiveAPI({
          endpoint: cfg.endpoint.trim(),
          method: cfg.method || 'GET',
          auth_token: cfg.auth_token || '',
          json_path: cfg.json_path || '',
        });
        val = res.value || '';
      } else {
        const resp = await fetch(cfg.endpoint.trim(), {
          method: cfg.method || 'GET',
          headers: cfg.auth_token ? { Authorization: cfg.auth_token.includes(' ') ? cfg.auth_token : `Bearer ${cfg.auth_token}` } : undefined,
        });
        const json = await resp.json();
        val = extractJsonPath(json, cfg.json_path || '');
      }
      const fetchedAt = formatChinaDateTime();
      updateSection(secId, (sec) => ({
        ...sec,
        items: sec.items.map((it) =>
          it.id === itemId
            ? {
                ...it,
                fields: it.fields.map((f) =>
                  f.id === fld.id
                    ? { ...f, value: val, values: [val], live_api: { ...cfg, last_result: val, last_fetched_at: fetchedAt } }
                    : f,
                ),
              }
            : it,
        ),
      }));
      dialog.toast(tx('即时接口查询成功', 'Live API updated'), 'info');
    } catch (e: any) {
      dialog.toast(e?.message || tx('即时接口查询失败', 'Live API failed'), 'error');
    } finally {
      setFetchingApiKey('');
    }
  };

  const handleExportSectionCard = () => {
    if (!activeSection) return;
    const pngUrl = renderSectionCardPNG(activeSection, exportIncludeSensitive, 'cobalt');
    setCardPreview({
      dataUrl: pngUrl,
      filename: `${activeSection.title}_信息卡片.png`,
      section: activeSection,
      includeSensitive: exportIncludeSensitive,
      themeStyle: 'cobalt',
    });
    setShowExportModal(false);
  };

  const handleSavePreviewCard = async () => {
    if (!cardPreview) return;
    try {
      const res = await saveDataUrlToDevice(cardPreview.dataUrl, cardPreview.filename);
      if (res.cancelled) return;
      dialog.toast(
        res.savedPath
          ? tx(`信息卡片已保存至：${res.savedPath}`, `Card saved to: ${res.savedPath}`)
          : tx('已保存信息卡片 PNG', 'Saved card PNG'),
        'success',
      );
    } catch (e: any) {
      dialog.toast(e?.message || tx('保存卡片失败', 'Failed to save card'), 'error');
    }
  };

  const handleExportSectionMarkdown = async () => {
    if (!activeSection) return;
    const md = sectionToMarkdown(activeSection, exportIncludeSensitive);
    if (onCreateDocFromTool) {
      await onCreateDocFromTool(`信息匣 · ${activeSection.title}`, md);
      dialog.toast(tx('已导出单栏为知识库文档', 'Exported section to KB doc'), 'info');
    } else {
      const res = await saveTextToDevice(md, `${activeSection.title}.md`, 'text/markdown;charset=utf-8');
      if (!res.cancelled) {
        dialog.toast(
          res.savedPath ? tx(`已保存至：${res.savedPath}`, `Saved to: ${res.savedPath}`) : tx('已导出 Markdown 文档', 'Exported Markdown doc'),
          'success',
        );
      }
    }
    setShowExportModal(false);
  };

  const handleExportAllAsBook = async () => {
    const bookMd = [
      '# 知明 Logos · 信息匣档案汇编',
      `> 导出时间：${formatChinaDateTime()} · 共 ${data.sections.length} 个分栏`,
      '',
      ...data.sections.map((s) => sectionToMarkdown(s, exportIncludeSensitive)),
    ].join('\n---\n\n');
    const res = await saveTextToDevice(
      bookMd,
      `信息匣全集_${getChinaDateISO()}.md`,
      'text/markdown;charset=utf-8',
    );
    if (onCreateDocFromTool) {
      await onCreateDocFromTool('信息匣全集汇编', bookMd);
    }
    if (!res.cancelled) {
      dialog.toast(
        res.savedPath
          ? tx(`书籍汇编已保存至：${res.savedPath}`, `Book Markdown saved to: ${res.savedPath}`)
          : tx('已导出全部信息汇编书籍 Markdown', 'Exported all sections as book Markdown'),
        'success',
      );
    }
    setShowExportModal(false);
  };

  const handleAddSection = () => {
    const title = secDraftTitle.trim();
    if (!title) return;
    const id = createInfoVaultId('sec');
    const nextSec: InfoVaultSection = {
      id,
      title,
      kind: secDraftKind,
      icon: secDraftKind === 'personal' ? 'user' : secDraftKind === 'cards' ? 'card' : secDraftKind === 'certs' ? 'award' : 'folder',
      items: [],
    };
    persistData({ ...data, sections: [...data.sections, nextSec] });
    setActiveSecId(id);
    setSecDraftTitle('');
    setSecDraftKind('custom');
    setShowSecModal(false);
    setMode('edit');
  };

  const handleDeleteSection = async (sec: InfoVaultSection) => {
    if (data.sections.length <= 1) {
      dialog.toast(tx('至少保留一个分栏', 'Keep at least one section'), 'warn');
      return;
    }
    const ok = await dialog.confirm({
      title: tx('删除分栏', 'Delete Section'),
      message: tx(`确定删除分栏「${sec.title}」及其全部条目吗？`, `Delete section "${sec.title}" and all its items?`),
      danger: true,
    });
    if (!ok) return;
    const next = data.sections.filter((s) => s.id !== sec.id);
    persistData({ ...data, sections: next });
    setActiveSecId(next[0]?.id || '');
  };

  const handleAddItem = (sec: InfoVaultSection) => {
    const defaultFields: InfoVaultField[] =
      sec.kind === 'cards'
        ? [
            { id: createInfoVaultId('fld'), label: '证件/卡号', value: '', field_type: 'phone', sensitive: true },
            { id: createInfoVaultId('fld'), label: '持卡人/姓名', value: '', field_type: 'text', resume_key: 'name' },
            { id: createInfoVaultId('fld'), label: '有效期', value: '', field_type: 'date' },
          ]
        : sec.kind === 'certs'
          ? [
              { id: createInfoVaultId('fld'), label: '证书/奖项名称', value: '', field_type: 'text' },
              { id: createInfoVaultId('fld'), label: '颁发机构', value: '', field_type: 'text' },
              { id: createInfoVaultId('fld'), label: '获得时间', value: '', field_type: 'date' },
              { id: createInfoVaultId('fld'), label: '编号/链接', value: '', field_type: 'url' },
            ]
          : [{ id: createInfoVaultId('fld'), label: '字段名称', value: '', field_type: 'text' }];
    const item: InfoVaultItem = {
      id: createInfoVaultId('item'),
      title: sec.kind === 'cards' ? tx('新卡片/证件', 'New Card / ID') : sec.kind === 'certs' ? tx('新证书/奖项', 'New Certificate') : tx('新信息条目', 'New Entry'),
      subtitle: '',
      tags: tagFilter ? [tagFilter] : [],
      fields: defaultFields,
      attachments: [],
      notes: '',
      updated_at: new Date().toISOString(),
    };
    updateSection(sec.id, (s) => ({ ...s, items: [...s.items, item] }));
    setMode('edit');
  };

  if (locked) {
    return (
      <div className="infovault-lock-screen">
        <div className="infovault-lock-card">
          <div className="infovault-lock-icon"><Lock size={28} /></div>
          <h3>{tx('信息匣已锁定', 'InfoVault Locked')}</h3>
          <p>{tx('输入密码以浏览或编辑您的个人信息、证件卡片与证书奖项。解锁后 1 小时内免密。', 'Enter your password to access saved records.')}</p>
          <form onSubmit={(e) => void handleUnlock(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
            <input type="password" className="input" placeholder={tx('请输入信息匣密码', 'Password')} value={unlockInput} onChange={(e) => setUnlockInput(e.target.value)} autoFocus />
            <button type="submit" className="btn btn-primary" disabled={pwBusy || !unlockInput.trim()}>
              <Unlock size={14} /> {pwBusy ? tx('验证中…', 'Unlocking…') : tx('解锁信息匣', 'Unlock')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="infovault-root">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ position: 'fixed', left: -9999, top: -9999, width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
        onChange={(e) => {
          handleWebFileSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Toolbar */}
      <div className="infovault-toolbar">
        <div className="infovault-mode-toggle">
          <button type="button" className={`btn btn-sm ${mode === 'browse' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { if (dirtyRef.current) void flushPendingSave(); setMode('browse'); }}>
            <Eye size={13} /> {tx('浏览', 'Browse')}
          </button>
          <button type="button" className={`btn btn-sm ${mode === 'edit' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setMode('edit')}>
            <Edit3 size={13} /> {tx('编辑', 'Edit')}
          </button>
        </div>

        <div style={{ position: 'relative', flex: '1 1 160px', minWidth: 130 }}>
          <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
          <input className="input" style={{ paddingLeft: 28, height: 30, fontSize: 12.5 }} placeholder={tx('搜索信息、卡号或标签…', 'Search records...')} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {saving && <span className="badge" style={{ fontSize: 11 }}>{tx('保存中…', 'Saving…')}</span>}
          {!saving && unsyncedWarn && (
            <button type="button" className="btn btn-sm badge-warn" style={{ fontSize: 11 }} onClick={() => void flushPendingSave()}>
              {tx('待同步·点击重试', 'Unsynced · Retry')}
            </button>
          )}
          <button type="button" className="btn btn-sm" onClick={() => setShowExportModal(true)}>
            <Download size={13} /> {tx('导出', 'Export')}
          </button>
          {onOpenResume && (
            <button type="button" className="btn btn-sm" onClick={onOpenResume}>
              <ScrollText size={13} /> {tx('去格式化文档填充', 'Fill Document')}
            </button>
          )}
          {onSendToAssistant && (
            <button type="button" className="btn btn-sm" onClick={() => onSendToAssistant(tx('请读取我的信息匣内容，并帮我整理一份结构清晰的信息概览。', 'Inspect my InfoVault and summarize.'))}>
              <Send size={13} /> {tx('助手协作', 'Ask AI')}
            </button>
          )}
          {hasPassword ? (
            <>
              <button type="button" className="btn btn-sm" onClick={() => void handleLockNow()}><Lock size={13} /> {tx('锁定', 'Lock')}</button>
              <button type="button" className="btn btn-sm" onClick={() => { setOldPwInput(''); setNewPwInput(''); setPwModal('remove'); }}><KeyRound size={13} /> {tx('移除密码', 'Remove PW')}</button>
            </>
          ) : (
            <button type="button" className="btn btn-sm" onClick={() => { setOldPwInput(''); setNewPwInput(''); setPwModal('set'); }}><KeyRound size={13} /> {tx('设置密码', 'Set PW')}</button>
          )}
        </div>
      </div>

      {/* Sections */}
      <div className="infovault-sections-bar">
        {data.sections.map((sec) => {
          const active = activeSection?.id === sec.id;
          return (
            <button key={sec.id} type="button" className={`infovault-sec-tab ${active ? 'active' : ''}`} onClick={() => setActiveSecId(sec.id)}>
              {SECTION_ICON(sec.kind)}
              <span>{sec.title}</span>
              <span className="infovault-sec-count">{sec.items.length}</span>
            </button>
          );
        })}
        <button type="button" className="infovault-sec-tab infovault-sec-add" onClick={() => setShowSecModal(true)}>
          <FolderPlus size={14} /> {tx('新增分栏', 'New Section')}
        </button>
      </div>

      {/* Tags */}
      <div className="infovault-tags-bar">
        <button type="button" className={`infovault-tag-chip ${!tagFilter ? 'active' : ''}`} onClick={() => setTagFilter('')}>
          <Tag size={11} /> {tx('全部', 'All')}
        </button>
        {data.tags_library.map((tg) => (
          <span key={tg} className={`infovault-tag-chip ${tagFilter === tg ? 'active' : ''}`}>
            <button type="button" className="infovault-tag-btn" onClick={() => setTagFilter((p) => (p === tg ? '' : tg))}>{tg}</button>
            {mode === 'edit' && (
              <button
                type="button"
                className="infovault-tag-del"
                onClick={() =>
                  persistData({
                    ...data,
                    tags_library: data.tags_library.filter((x) => x !== tg),
                    sections: data.sections.map((s) => ({
                      ...s,
                      items: s.items.map((it) => ({ ...it, tags: it.tags.filter((x) => x !== tg) })),
                    })),
                  })
                }
              >
                <X size={10} />
              </button>
            )}
          </span>
        ))}
        {mode === 'edit' && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <input
              className="input"
              style={{ width: 88, height: 24, fontSize: 11.5, padding: '0 7px' }}
              placeholder={tx('新标签…', 'New tag')}
              value={newTagInput}
              onChange={(e) => setNewTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newTagInput.trim()) {
                  e.preventDefault();
                  const tg = newTagInput.trim();
                  if (!data.tags_library.includes(tg)) persistData({ ...data, tags_library: [...data.tags_library, tg] });
                  setNewTagInput('');
                }
              }}
            />
            <button
              type="button"
              className="btn btn-sm"
              style={{ height: 24, padding: '0 7px' }}
              onClick={() => {
                const tg = newTagInput.trim();
                if (!tg) return;
                if (!data.tags_library.includes(tg)) persistData({ ...data, tags_library: [...data.tags_library, tg] });
                setNewTagInput('');
              }}
            >
              <Plus size={12} />
            </button>
          </span>
        )}
      </div>

      {activeSection && (
        <div className="infovault-body">
          {mode === 'edit' && (
            <div className="infovault-sec-edit-row">
              <input className="input" style={{ maxWidth: 220, height: 30, fontSize: 13 }} value={activeSection.title} onChange={(e) => updateSection(activeSection.id, (s) => ({ ...s, title: e.target.value }))} />
              <CustomSelect className="select" style={{ width: 'auto', minWidth: 120, height: 30, fontSize: 12.5 }} value={activeSection.kind} onChange={(e) => updateSection(activeSection.id, (s) => ({ ...s, kind: e.target.value as InfoVaultSection['kind'] }))}>
                <option value="personal">{tx('个人信息', 'Personal')}</option>
                <option value="cards">{tx('卡片与证件', 'Cards & IDs')}</option>
                <option value="certs">{tx('证书与奖项', 'Certificates')}</option>
                <option value="custom">{tx('自定义分栏', 'Custom')}</option>
              </CustomSelect>
              <button type="button" className="btn btn-sm" onClick={() => { setEditingPresetId(null); setShowPresetModal(true); }}><Plus size={13} /> {tx('预设条目', 'Presets')}</button>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => handleAddItem(activeSection)}><Plus size={13} /> {tx('新增条目', 'Add Entry')}</button>
              <button type="button" className="btn btn-sm btn-danger" style={{ marginLeft: 'auto' }} onClick={() => void handleDeleteSection(activeSection)}><Trash2 size={13} /> {tx('删除分栏', 'Delete Section')}</button>
            </div>
          )}

          {filteredItems.length === 0 ? (
            <div className="infovault-empty">
              <IdCard size={30} color="var(--text-faint)" />
              <div>{tx('当前分栏暂无匹配条目', 'No entries in this section')}</div>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => handleAddItem(activeSection)}><Plus size={13} /> {tx('新建条目', 'Add Entry')}</button>
            </div>
          ) : (
            <div className="infovault-grid">
              {filteredItems.map((it) => (
                <div key={it.id} className="infovault-card">
                  <div className="infovault-card-head">
                    {mode === 'edit' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flex: 1, minWidth: 0 }}>
                        <input className="input" style={{ height: 28, fontWeight: 600, fontSize: 13 }} value={it.title} onChange={(e) => updateSection(activeSection.id, (s) => ({ ...s, items: s.items.map((x) => (x.id === it.id ? { ...x, title: e.target.value } : x)) }))} />
                        <input className="input" style={{ height: 26, fontSize: 12 }} value={it.subtitle || ''} placeholder={tx('副标题/说明', 'Subtitle')} onChange={(e) => updateSection(activeSection.id, (s) => ({ ...s, items: s.items.map((x) => (x.id === it.id ? { ...x, subtitle: e.target.value } : x)) }))} />
                      </div>
                    ) : (
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="infovault-card-title">{it.title}</div>
                        {it.subtitle && <div className="infovault-card-sub">{it.subtitle}</div>}
                      </div>
                    )}
                    {mode === 'edit' && (
                      <div style={{ display: 'inline-flex', gap: 4, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-icon"
                          title={tx('将此条目保存为预设条目', 'Save entry as preset')}
                          onClick={() => handleSaveItemAsPreset(activeSection, it)}
                        >
                          <BookmarkPlus size={13} />
                        </button>
                        <button type="button" className="btn btn-sm btn-icon btn-danger" onClick={() => updateSection(activeSection.id, (s) => ({ ...s, items: s.items.filter((x) => x.id !== it.id) }))}><Trash2 size={13} /></button>
                      </div>
                    )}
                  </div>

                  {/* Attachments: Safe native picker + Camera Scan/Crop (Cropper.js) */}
                  {(it.attachments.length > 0 || mode === 'edit') && (
                    <div className="infovault-att-row">
                      {it.attachments.map((att) => (
                        <div key={att.id} className="infovault-att-thumb" style={{ cursor: 'zoom-in' }}>
                          <img
                            src={att.url}
                            alt={att.name}
                            title={tx('点击查看大图（移动端自动横屏全图）', 'Click to view fullscreen')}
                            onClick={() => openImageLightbox(att.url, att.name)}
                          />
                          {mode === 'edit' && !IS_PORTABLE_EDITION && (
                            <button
                              type="button"
                              className="infovault-att-ai"
                              disabled={aiFillingKey === it.id}
                              title={tx('AI 识图自动填入条目字段', 'AI extract fields from image')}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleAIFillItemFromImage(activeSection.id, it.id, att.url);
                              }}
                            >
                              {aiFillingKey === it.id ? <Loader2 size={10} className="spin" /> : <Sparkles size={10} />}
                            </button>
                          )}
                          {mode === 'edit' && (
                            <button
                              type="button"
                              className="infovault-att-del"
                              onClick={() =>
                                updateSection(activeSection.id, (s) => ({
                                  ...s,
                                  items: s.items.map((x) =>
                                    x.id === it.id ? { ...x, attachments: x.attachments.filter((a) => a.id !== att.id) } : x,
                                  ),
                                }))
                              }
                            >
                              <X size={11} />
                            </button>
                          )}
                        </div>
                      ))}
                      {mode === 'edit' && (
                        <>
                          <button type="button" className="infovault-att-add" onClick={() => void handlePickImage(activeSection.id, it.id)}>
                            <ImagePlus size={15} />
                            <span>{tx('选择图片', 'Pick Image')}</span>
                          </button>
                          {showCameraScanButton && (
                            <button type="button" className="infovault-att-add" onClick={() => setScanModal({ secId: activeSection.id, itemId: it.id, initialUrl: null, startCamera: true })}>
                              <Camera size={15} />
                              <span>{tx('拍摄扫描', 'Scan')}</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* Tags */}
                  <div className="infovault-item-tags">
                    {mode === 'edit'
                      ? data.tags_library.map((tg) => {
                          const has = it.tags.includes(tg);
                          return (
                            <button
                              key={tg}
                              type="button"
                              className={`infovault-tag-chip sm ${has ? 'active' : ''}`}
                              onClick={() =>
                                updateSection(activeSection.id, (s) => ({
                                  ...s,
                                  items: s.items.map((x) =>
                                    x.id === it.id ? { ...x, tags: has ? x.tags.filter((t) => t !== tg) : [...x.tags, tg] } : x,
                                  ),
                                }))
                              }
                            >
                              {tg}
                            </button>
                          );
                        })
                      : it.tags.map((tg) => <span key={tg} className="badge" style={{ fontSize: 10.5 }}>{tg}</span>)}
                  </div>

                  {/* Fields with drag reorder + field types + live API */}
                  <div className="infovault-fields">
                    {it.fields.map((fld, fIdx) => {
                      const fKey = `${it.id}:${fld.id}`;
                      const fType: InfoVaultFieldType = fld.field_type || 'text';
                      const rawVals = getFieldValues(fld);
                      const nonEmptyVals = getFieldNonEmptyValues(fld);
                      const isRevealed = !fld.sensitive || Boolean(revealedFields[fKey]);
                      const patchField = (patch: Partial<InfoVaultField>) =>
                        updateSection(activeSection.id, (s) => ({
                          ...s,
                          items: s.items.map((x) =>
                            x.id === it.id ? { ...x, fields: x.fields.map((f) => (f.id === fld.id ? { ...f, ...patch } : f)) } : x,
                          ),
                        }));
                      const setFieldVals = (nextVals: string[]) =>
                        updateSection(activeSection.id, (s) => ({
                          ...s,
                          items: s.items.map((x) =>
                            x.id === it.id
                              ? { ...x, fields: x.fields.map((f) => (f.id === fld.id ? withFieldValues(f, nextVals) : f)) }
                              : x,
                          ),
                        }));
                      const htmlInputType =
                        fType === 'date'
                          ? 'date'
                          : fType === 'number' || fType === 'currency'
                            ? 'number'
                            : fType === 'email'
                              ? 'email'
                              : fType === 'url'
                                ? 'url'
                                : fType === 'phone'
                                  ? 'tel'
                                  : 'text';
                      return mode === 'edit' ? (
                        <div
                          key={fld.id}
                          className="infovault-field-edit-card"
                          draggable
                          onDragStart={() => setDragField({ itemId: it.id, index: fIdx })}
                          onDragOver={(e) => {
                            if (dragField && dragField.itemId === it.id) e.preventDefault();
                          }}
                          onDrop={() => {
                            if (dragField && dragField.itemId === it.id) {
                              handleReorderField(activeSection.id, it.id, dragField.index, fIdx);
                            }
                            setDragField(null);
                          }}
                        >
                          <div className="infovault-field-edit">
                            <span className="infovault-drag-handle" title={tx('拖动排序', 'Drag to reorder')}><GripVertical size={13} /></span>
                            <input className="input" style={{ width: 96, height: 28, fontSize: 12 }} value={fld.label} placeholder={tx('字段名', 'Label')} onChange={(e) => patchField({ label: e.target.value })} />
                            <CustomSelect
                              className="select"
                              style={{ width: 96, height: 28, fontSize: 11.5 }}
                              value={fType}
                              onChange={(e) => {
                                const nt = e.target.value as InfoVaultFieldType;
                                patchField({
                                  field_type: nt,
                                  ...(nt === 'live_api' && !fld.live_api
                                    ? { live_api: { preset: 'wise', endpoint: LIVE_API_PRESETS.wise.endpoint, method: 'GET', json_path: LIVE_API_PRESETS.wise.jsonPath } }
                                    : {}),
                                });
                              }}
                            >
                              {INFOVAULT_FIELD_TYPES.map((tp) => (
                                <option key={tp.value} value={tp.value}>{tx(tp.zh, tp.en)}</option>
                              ))}
                            </CustomSelect>
                            {fType !== 'live_api' && (
                              <button
                                type="button"
                                className="btn btn-sm btn-icon"
                                title={tx('添加值', 'Add Value')}
                                aria-label={tx('添加值', 'Add Value')}
                                onClick={() => setFieldVals([...rawVals, ''])}
                              >
                                <Plus size={12} />
                              </button>
                            )}
                            <button type="button" className="btn btn-sm btn-icon" disabled={fIdx === 0} onClick={() => handleReorderField(activeSection.id, it.id, fIdx, fIdx - 1)} title={tx('上移', 'Move Up')}><ArrowUp size={11} /></button>
                            <button type="button" className="btn btn-sm btn-icon" disabled={fIdx === it.fields.length - 1} onClick={() => handleReorderField(activeSection.id, it.id, fIdx, fIdx + 1)} title={tx('下移', 'Move Down')}><ArrowDown size={11} /></button>
                            <button type="button" className={`btn btn-sm btn-icon ${fld.sensitive ? 'btn-primary' : ''}`} title={tx('切换敏感掩码', 'Mask')} onClick={() => patchField({ sensitive: !fld.sensitive })}>
                              {fld.sensitive ? <EyeOff size={12} /> : <Eye size={12} />}
                            </button>
                            <button type="button" className="btn btn-sm btn-icon" title={tx('删除', 'Delete')} onClick={() => updateSection(activeSection.id, (s) => ({ ...s, items: s.items.map((x) => (x.id === it.id ? { ...x, fields: x.fields.filter((f) => f.id !== fld.id) } : x)) }))}><X size={12} /></button>
                          </div>

                          {fType === 'live_api' ? (
                            <div className="infovault-live-api-box">
                              <CustomSelect
                                className="select"
                                style={{ height: 28, fontSize: 12 }}
                                value={fld.live_api?.preset || 'custom'}
                                onChange={(e) => {
                                  const pr = e.target.value as 'wise' | 'paypal' | 'stripe' | 'custom';
                                  const meta = LIVE_API_PRESETS[pr];
                                  patchField({
                                    live_api: {
                                      preset: pr,
                                      endpoint: meta.endpoint,
                                      method: meta.method,
                                      json_path: meta.jsonPath,
                                      auth_token: fld.live_api?.auth_token || '',
                                    },
                                  });
                                }}
                              >
                                <option value="wise">Wise API</option>
                                <option value="paypal">PayPal API</option>
                                <option value="stripe">Stripe API</option>
                                <option value="custom">{tx('自定义 JSON 接口', 'Custom JSON API')}</option>
                              </CustomSelect>
                              <input className="input mono" style={{ height: 28, fontSize: 11.5 }} placeholder="https://..." value={fld.live_api?.endpoint || ''} onChange={(e) => patchField({ live_api: { ...(fld.live_api || { preset: 'custom', endpoint: '' }), endpoint: e.target.value } })} />
                              <input className="input mono" style={{ height: 28, fontSize: 11.5 }} placeholder={tx('Bearer Token / API Key（可选，不记录日志）', 'Bearer Token / API Key')} value={fld.live_api?.auth_token || ''} onChange={(e) => patchField({ live_api: { ...(fld.live_api || { preset: 'custom', endpoint: '' }), auth_token: e.target.value } })} />
                              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                <input className="input mono" style={{ height: 28, fontSize: 11.5, flex: 1 }} placeholder={tx('JSON 提取路径，如 available.0.amount', 'JSON path')} value={fld.live_api?.json_path || ''} onChange={(e) => patchField({ live_api: { ...(fld.live_api || { preset: 'custom', endpoint: '' }), json_path: e.target.value } })} />
                                <button type="button" className="btn btn-sm btn-primary" disabled={fetchingApiKey === fKey} onClick={() => void handleQueryLiveAPI(activeSection.id, it.id, fld)}>
                                  <RefreshCw size={12} className={fetchingApiKey === fKey ? 'spin' : ''} /> {tx('测试查询', 'Test')}
                                </button>
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--text-faint)', lineHeight: 1.45 }}>
                                {LIVE_API_PRESETS[fld.live_api?.preset || 'custom'].note}
                              </div>
                            </div>
                          ) : (
                            <div className="infovault-field-vals-edit">
                              {rawVals.map((valItem, vIdx) => (
                                <div key={`${fld.id}_v_${vIdx}`} className="infovault-field-val-edit-row">
                                  {rawVals.length > 1 && <span className="infovault-val-idx">#{vIdx + 1}</span>}
                                  {fType === 'multiline' ? (
                                    <textarea
                                      className="textarea"
                                      rows={2}
                                      style={{ fontSize: 12.5, flex: 1, minWidth: 0 }}
                                      value={valItem}
                                      placeholder={tx('输入多行内容', 'Multiline content')}
                                      onChange={(e) => {
                                        const next = [...rawVals];
                                        next[vIdx] = e.target.value;
                                        setFieldVals(next);
                                      }}
                                    />
                                  ) : (
                                    <input
                                      className="input"
                                      type={htmlInputType}
                                      step={fType === 'currency' ? '0.01' : undefined}
                                      style={{ height: 28, fontSize: 12.5, flex: 1, minWidth: 0 }}
                                      value={valItem}
                                      placeholder={tx('内容', 'Value')}
                                      onChange={(e) => {
                                        const next = [...rawVals];
                                        next[vIdx] = e.target.value;
                                        setFieldVals(next);
                                      }}
                                    />
                                  )}
                                  {rawVals.length > 1 && (
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-icon"
                                      title={tx('删除值', 'Remove Value')}
                                      aria-label={tx('删除值', 'Remove Value')}
                                      onClick={() => setFieldVals(rawVals.filter((_, i) => i !== vIdx))}
                                    >
                                      <X size={11} />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div key={fld.id} className={`infovault-field-row${nonEmptyVals.length > 1 ? ' is-multi' : ''}`}>
                          <span className="infovault-field-label">{fld.label}</span>
                          {nonEmptyVals.length <= 1 ? (
                            <>
                              <span className="infovault-field-val">
                                {nonEmptyVals[0]
                                  ? isRevealed
                                    ? nonEmptyVals[0]
                                    : '••••••••'
                                  : <em className="infovault-empty-val">{fType === 'live_api' ? tx('点击右侧刷新查询', 'Click refresh') : tx('未填写', 'Empty')}</em>}
                                {fType === 'live_api' && fld.live_api?.last_fetched_at && (
                                  <span style={{ fontSize: 10.5, color: 'var(--text-faint)', marginLeft: 6 }}>{fld.live_api.last_fetched_at}</span>
                                )}
                              </span>
                              <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                                {fType === 'live_api' && (
                                  <button type="button" className="btn btn-sm btn-icon" disabled={fetchingApiKey === fKey} title={tx('即时查询余额/接口', 'Query Live API')} onClick={() => void handleQueryLiveAPI(activeSection.id, it.id, fld)}>
                                    <RefreshCw size={12} className={fetchingApiKey === fKey ? 'spin' : ''} />
                                  </button>
                                )}
                                {fld.sensitive && nonEmptyVals[0] && (
                                  <button type="button" className="btn btn-sm btn-icon" onClick={() => setRevealedFields((prev) => ({ ...prev, [fKey]: !prev[fKey] }))}>
                                    {isRevealed ? <EyeOff size={12} /> : <Eye size={12} />}
                                  </button>
                                )}
                                <button type="button" className="btn btn-sm btn-icon" disabled={!nonEmptyVals[0]} onClick={() => void handleCopy(fKey, nonEmptyVals[0] || '')}>
                                  {copiedKey === fKey ? <Check size={12} color="var(--ok)" /> : <Copy size={12} />}
                                </button>
                              </div>
                            </>
                          ) : (
                            <div className="infovault-field-vals-list">
                              {nonEmptyVals.map((valItem, vIdx) => {
                                const vKey = `${fKey}:${vIdx}`;
                                return (
                                  <div key={vKey} className="infovault-field-val-item">
                                    <span className="infovault-field-val">
                                      {isRevealed ? valItem : '••••••••'}
                                    </span>
                                    <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                                      {vIdx === 0 && fld.sensitive && (
                                        <button type="button" className="btn btn-sm btn-icon" onClick={() => setRevealedFields((prev) => ({ ...prev, [fKey]: !prev[fKey] }))}>
                                          {isRevealed ? <EyeOff size={12} /> : <Eye size={12} />}
                                        </button>
                                      )}
                                      <button type="button" className="btn btn-sm btn-icon" onClick={() => void handleCopy(vKey, valItem)} title={tx('复制', 'Copy')}>
                                        {copiedKey === vKey ? <Check size={12} color="var(--ok)" /> : <Copy size={12} />}
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {mode === 'edit' && (
                      <button type="button" className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => updateSection(activeSection.id, (s) => ({ ...s, items: s.items.map((x) => (x.id === it.id ? { ...x, fields: [...x.fields, { id: createInfoVaultId('fld'), label: '', value: '', values: [''], field_type: 'text' }] } : x)) }))}>
                        <Plus size={12} /> {tx('新增字段', 'Add Field')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Export Modal */}
      {showExportModal && (
        <div className="modal-backdrop" onClick={() => setShowExportModal(false)}>
          <div className="modal-card" style={{ maxWidth: 410 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>{tx('导出信息匣内容', 'Export InfoVault')}</strong>
              <button type="button" className="btn btn-sm btn-icon" onClick={() => setShowExportModal(false)}><X size={14} /></button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                <input type="checkbox" checked={exportIncludeSensitive} onChange={(e) => setExportIncludeSensitive(e.target.checked)} />
                <span>{tx('包含敏感掩码字段明文（默认脱敏）', 'Include plaintext sensitive fields')}</span>
              </label>
              <button type="button" className="btn btn-primary" onClick={handleExportSectionCard}>
                <IdCard size={14} /> {tx(`预览并导出当前栏「${activeSection?.title || ''}」信息卡片 (PNG)`, 'Preview & Export Section Card (PNG)')}
              </button>
              <button type="button" className="btn" onClick={() => void handleExportSectionMarkdown()}>
                <FileText size={14} /> {tx(`导出当前栏「${activeSection?.title || ''}」为 Markdown 文档`, 'Export Section as Doc')}
              </button>
              <button type="button" className="btn" onClick={() => void handleExportAllAsBook()}>
                <ScrollText size={14} /> {tx('导出全部分栏为书籍汇编 (.md)', 'Export All as Book (.md)')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Card PNG Preview Modal */}
      {cardPreview && (
        <div className="modal-backdrop" onClick={() => setCardPreview(null)}>
          <div className="modal-card iv-card-preview-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>{tx(`信息卡片预览 · ${cardPreview.section.title}`, `Card Preview · ${cardPreview.section.title}`)}</strong>
              <button type="button" className="btn btn-sm btn-icon" onClick={() => setCardPreview(null)}><X size={14} /></button>
            </div>
            <div className="modal-body iv-card-preview-body">
              <div className="iv-card-preview-controls">
                <div className="iv-style-switch">
                  {([
                    ['cobalt', tx('钴蓝', 'Cobalt')],
                    ['slate', tx('石板灰', 'Slate')],
                  ] as const).map(([stKey, label]) => (
                    <button
                      key={stKey}
                      type="button"
                      className={`btn btn-sm ${cardPreview.themeStyle === stKey ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={() =>
                        setCardPreview((prev) =>
                          prev
                            ? {
                                ...prev,
                                themeStyle: stKey,
                                dataUrl: renderSectionCardPNG(prev.section, prev.includeSensitive, stKey),
                              }
                            : null,
                        )
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={cardPreview.includeSensitive}
                    onChange={(e) => {
                      const inc = e.target.checked;
                      setCardPreview((prev) =>
                        prev
                          ? {
                              ...prev,
                              includeSensitive: inc,
                              dataUrl: renderSectionCardPNG(prev.section, inc, prev.themeStyle),
                            }
                          : null,
                      );
                    }}
                  />
                  <span>{tx('显示敏感明文', 'Show sensitive fields')}</span>
                </label>
              </div>
              <div className="iv-card-preview-stage">
                <img src={cardPreview.dataUrl} alt={cardPreview.section.title} className="iv-card-preview-img" />
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-sm" onClick={() => setCardPreview(null)}>{tx('关闭', 'Close')}</button>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleSavePreviewCard()}>
                <Download size={13} /> {tx('保存 PNG', 'Save PNG')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scan & Crop Modal */}
      {scanModal && (
        <ImageScanCropModal
          initialImageUrl={scanModal.initialUrl}
          startWithCamera={scanModal.startCamera}
          showAutoFillButton={!IS_PORTABLE_EDITION}
          onConfirm={(url, name, autoFillAI) => {
            const targetSec = scanModal.secId;
            const targetItem = scanModal.itemId;
            appendImageToItem(targetSec, targetItem, url, name);
            setScanModal(null);
            if (autoFillAI) {
              void handleAIFillItemFromImage(targetSec, targetItem, url);
            }
          }}
          onClose={() => setScanModal(null)}
        />
      )}

      {/* Add section modal */}
      {showSecModal && (
        <div className="modal-backdrop" onClick={() => setShowSecModal(false)}>
          <div className="modal-card" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>{tx('新增信息匣分栏', 'New Section')}</strong>
              <button type="button" className="btn btn-sm btn-icon" onClick={() => setShowSecModal(false)}><X size={14} /></button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input className="input" placeholder={tx('例如：常用地址、银行账户…', 'Section title')} value={secDraftTitle} onChange={(e) => setSecDraftTitle(e.target.value)} autoFocus />
              <CustomSelect className="select" value={secDraftKind} onChange={(e) => setSecDraftKind(e.target.value as InfoVaultSection['kind'])}>
                <option value="custom">{tx('自定义分栏', 'Custom')}</option>
                <option value="personal">{tx('个人信息', 'Personal')}</option>
                <option value="cards">{tx('卡片与证件', 'Cards & IDs')}</option>
                <option value="certs">{tx('证书与奖项', 'Certificates')}</option>
              </CustomSelect>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-sm" onClick={() => setShowSecModal(false)}>{tx('取消', 'Cancel')}</button>
              <button type="button" className="btn btn-sm btn-primary" disabled={!secDraftTitle.trim()} onClick={handleAddSection}>{tx('创建', 'Create')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Attachment Fullscreen Image Lightbox (auto-landscape on mobile portrait) */}
      {imagePreview && (
        <div
          className="modal-backdrop"
          style={{ padding: imageLandscapeRot ? 0 : undefined }}
          onClick={closeImageLightbox}
        >
          <div
            className={imageLandscapeRot ? 'iv-lightbox-landscape' : 'modal-card'}
            style={
              imageLandscapeRot
                ? {
                    position: 'fixed',
                    top: '50%',
                    left: '50%',
                    width: '100vh',
                    height: '100vw',
                    transform: 'translate(-50%, -50%) rotate(90deg)',
                    background: '#020617',
                    display: 'flex',
                    flexDirection: 'column',
                    zIndex: 2510,
                  }
                : { width: 'min(94vw, 940px)', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }
            }
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="modal-head"
              style={imageLandscapeRot ? { background: 'rgba(15,23,42,0.85)', color: '#f8fafc', borderColor: 'rgba(148,163,184,0.2)', padding: '8px 14px' } : undefined}
            >
              <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{imagePreview.name || tx('附件预览', 'Image Preview')}</strong>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-icon"
                  title={tx('旋转横屏/竖屏', 'Toggle Landscape')}
                  onClick={() => setImageLandscapeRot((r) => !r)}
                >
                  <RotateCw size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-icon"
                  title={tx('缩小', 'Zoom Out')}
                  onClick={() => setImageZoom((z) => Math.max(0.4, Math.round((z - 0.2) * 100) / 100))}
                >
                  <ZoomOut size={13} />
                </button>
                <span className="mono" style={{ fontSize: 11.5, minWidth: 42, textAlign: 'center' }}>{Math.round(imageZoom * 100)}%</span>
                <button
                  type="button"
                  className="btn btn-sm btn-icon"
                  title={tx('放大', 'Zoom In')}
                  onClick={() => setImageZoom((z) => Math.min(4, Math.round((z + 0.2) * 100) / 100))}
                >
                  <ZoomIn size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setImageZoom(1)}
                >
                  {tx('适应', 'Fit')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void saveDataUrlToDevice(imagePreview.url, imagePreview.name || `infovault_${Date.now()}.jpg`)}
                >
                  <Download size={13} /> {tx('保存', 'Save')}
                </button>
                <button type="button" className="btn btn-sm btn-icon" onClick={closeImageLightbox}><X size={14} /></button>
              </div>
            </div>
            <div
              className="modal-body"
              style={{ flex: 1, minHeight: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f172a', borderRadius: imageLandscapeRot ? 0 : 10, padding: imageLandscapeRot ? 8 : 14, overflow: 'auto' }}
              onWheel={(e) => {
                if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
                  e.preventDefault();
                  const delta = e.deltaY < 0 ? 0.15 : -0.15;
                  setImageZoom((z) => Math.min(4, Math.max(0.4, Math.round((z + delta) * 100) / 100)));
                }
              }}
              onDoubleClick={() => setImageZoom((z) => (Math.abs(z - 1) < 0.05 ? 1.8 : 1))}
            >
              <img
                src={imagePreview.url}
                alt={imagePreview.name}
                style={{
                  maxWidth: imageZoom <= 1 ? '100%' : 'none',
                  maxHeight: imageZoom <= 1 ? (imageLandscapeRot ? 'calc(100vw - 64px)' : '72vh') : 'none',
                  transform: imageZoom === 1 ? undefined : `scale(${imageZoom})`,
                  transformOrigin: 'center center',
                  objectFit: 'contain',
                  borderRadius: 6,
                  transition: 'transform 0.12s ease',
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Preset Entries Manager & Quick Insert Modal */}
      {showPresetModal && (() => {
        const presetsList = data.presets || createDefaultInfoVaultPresets();
        const editingPreset = presetsList.find((p) => p.id === editingPresetId) || null;
        const setPresets = (next: InfoVaultPreset[]) => persistData({ ...data, presets: next });
        const applyPreset = (p: InfoVaultPreset) => {
          if (!activeSection) return;
          const newItem: InfoVaultItem = {
            id: createInfoVaultId('it'),
            title: p.name,
            subtitle: p.subtitle || '',
            tags: [...(p.tags || [])],
            attachments: [],
            updated_at: new Date().toISOString(),
            fields: (p.fields || []).map((f) => ({
              id: createInfoVaultId('fld'),
              label: f.label,
              value: '',
              field_type: f.field_type || 'text',
              sensitive: Boolean(f.sensitive),
              resume_key: f.resume_key || '',
            })),
          };
          updateSection(activeSection.id, (s) => ({ ...s, items: [...s.items, newItem] }));
          setShowPresetModal(false);
          setMode('edit');
          dialog.toast(tx(`已根据预设「${p.name}」新增条目`, `Created entry from "${p.name}"`), 'success');
        };
        return (
          <div className="modal-backdrop" onClick={() => setShowPresetModal(false)}>
            <div className="modal-card" style={{ width: 'min(94vw, 680px)', maxHeight: '86vh', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <strong>{editingPreset ? tx(`编辑预设：${editingPreset.name}`, `Edit Preset: ${editingPreset.name}`) : tx('预设条目管理', 'Entry Presets')}</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  {!editingPreset && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => {
                        const created: InfoVaultPreset = {
                          id: createInfoVaultId('preset'),
                          name: tx('自定义预设', 'Custom Preset'),
                          subtitle: '',
                          section_kind: activeSection?.kind || 'custom',
                          tags: [],
                          fields: [{ label: tx('名称', 'Name'), field_type: 'text' }, { label: tx('编号', 'Number'), field_type: 'text' }],
                        };
                        setPresets([...presetsList, created]);
                        setEditingPresetId(created.id);
                      }}
                    >
                      <Plus size={12} /> {tx('新建预设', 'New Preset')}
                    </button>
                  )}
                  <button type="button" className="btn btn-sm btn-icon" onClick={() => setShowPresetModal(false)}><X size={14} /></button>
                </div>
              </div>
              <div className="modal-body" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {editingPreset ? (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <input
                        className="input"
                        value={editingPreset.name}
                        placeholder={tx('预设名称', 'Preset name')}
                        onChange={(e) => setPresets(presetsList.map((p) => p.id === editingPreset.id ? { ...p, name: e.target.value } : p))}
                      />
                      <input
                        className="input"
                        value={editingPreset.subtitle || ''}
                        placeholder={tx('副标题说明', 'Subtitle')}
                        onChange={(e) => setPresets(presetsList.map((p) => p.id === editingPreset.id ? { ...p, subtitle: e.target.value } : p))}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {editingPreset.fields.map((pf, idx) => (
                        <div key={idx} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          <input
                            className="input"
                            style={{ flex: 1, minWidth: 120, height: 28, fontSize: 12 }}
                            value={pf.label}
                            placeholder={tx('字段名', 'Field label')}
                            onChange={(e) => {
                              const nextF = editingPreset.fields.map((x, i) => i === idx ? { ...x, label: e.target.value } : x);
                              setPresets(presetsList.map((p) => p.id === editingPreset.id ? { ...p, fields: nextF } : p));
                            }}
                          />
                          <CustomSelect
                            className="select"
                            style={{ width: 104, height: 28, fontSize: 11.5 }}
                            value={pf.field_type || 'text'}
                            onChange={(e) => {
                              const nextF = editingPreset.fields.map((x, i) => i === idx ? { ...x, field_type: e.target.value as InfoVaultFieldType } : x);
                              setPresets(presetsList.map((p) => p.id === editingPreset.id ? { ...p, fields: nextF } : p));
                            }}
                          >
                            {INFOVAULT_FIELD_TYPES.map((tp) => <option key={tp.value} value={tp.value}>{tp.zh}</option>)}
                          </CustomSelect>
                          <button
                            type="button"
                            className={`btn btn-sm btn-icon ${pf.sensitive ? 'btn-primary' : ''}`}
                            title={tx('敏感掩码', 'Mask')}
                            onClick={() => {
                              const nextF = editingPreset.fields.map((x, i) => i === idx ? { ...x, sensitive: !x.sensitive } : x);
                              setPresets(presetsList.map((p) => p.id === editingPreset.id ? { ...p, fields: nextF } : p));
                            }}
                          >
                            {pf.sensitive ? <EyeOff size={12} /> : <Eye size={12} />}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-icon"
                            onClick={() => {
                              const nextF = editingPreset.fields.filter((_, i) => i !== idx);
                              setPresets(presetsList.map((p) => p.id === editingPreset.id ? { ...p, fields: nextF } : p));
                            }}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ alignSelf: 'flex-start' }}
                        onClick={() => {
                          const nextF = [...editingPreset.fields, { label: tx('新字段', 'New Field'), field_type: 'text' as InfoVaultFieldType }];
                          setPresets(presetsList.map((p) => p.id === editingPreset.id ? { ...p, fields: nextF } : p));
                        }}
                      >
                        <Plus size={12} /> {tx('添加字段', 'Add Field')}
                      </button>
                    </div>
                  </>
                ) : (
                  presetsList.map((p) => (
                    <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)' }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{p.name}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                          {p.fields.map((f) => f.label).join(' · ') || tx('暂无字段', 'No fields')}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => applyPreset(p)}>{tx('套用', 'Use')}</button>
                        <button type="button" className="btn btn-sm btn-icon" title={tx('编辑预设', 'Edit')} onClick={() => setEditingPresetId(p.id)}><Edit3 size={12} /></button>
                        <button type="button" className="btn btn-sm btn-icon btn-danger" title={tx('删除预设', 'Delete')} onClick={() => setPresets(presetsList.filter((x) => x.id !== p.id))}><Trash2 size={12} /></button>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="modal-foot">
                {editingPreset ? (
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => setEditingPresetId(null)}>{tx('返回列表', 'Back')}</button>
                ) : (
                  <button type="button" className="btn btn-sm" onClick={() => setShowPresetModal(false)}>{tx('关闭', 'Close')}</button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Set / Remove password modal */}
      {pwModal && (
        <div className="modal-backdrop" onClick={() => setPwModal(null)}>
          <div className="modal-card" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>{pwModal === 'set' ? tx('设置信息匣密码', 'Set Password') : tx('移除信息匣密码', 'Remove Password')}</strong>
              <button type="button" className="btn btn-sm btn-icon" onClick={() => setPwModal(null)}><X size={14} /></button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {hasPassword && (
                <input type="password" className="input" placeholder={tx('请输入原密码', 'Current password')} value={oldPwInput} onChange={(e) => setOldPwInput(e.target.value)} />
              )}
              {pwModal === 'set' && (
                <input type="password" className="input" placeholder={tx('请输入新密码（至少 4 位）', 'New password (min 4 chars)')} value={newPwInput} onChange={(e) => setNewPwInput(e.target.value)} autoFocus />
              )}
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-sm" onClick={() => setPwModal(null)}>{tx('取消', 'Cancel')}</button>
              <button type="button" className="btn btn-sm btn-primary" disabled={pwBusy} onClick={() => void handleConfirmPasswordModal()}>{pwBusy ? tx('处理中…', 'Working…') : tx('确认', 'Confirm')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
