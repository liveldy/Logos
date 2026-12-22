import React, { useEffect, useRef, useState } from 'react';
import { isWebCloudOnlyClient } from '../services/localStore';
import { Archive, Bell, Check, Cloud, Copy, Cpu, Download, FileUp, Github, Globe, Info, Languages, Play, Plus, RefreshCw, Search, Sparkles, Square, Star, Trash2, Volume2, Wallet, X } from 'lucide-react';
import {
  api,
  CLIENT_APP_VERSION,
  compareSemver,
  getLegacyGuestLLM,
  getSavedUserLLM,
  isMobileViewportOrDevice,
  loadArchivePolicyPrefs,
  loadAssistantGlobalPrompt,
  loadAssistantSkills,
  loadFeatureModelRoutesPrefs,
  loadMetaSearchPrefs,
  loadModelLibraryPrefs,
  loadNotificationPrefs,
  loadReadingPrefs,
  loadUserLinguisticsPrefs,
  parseSkillFileToItems,
  sanitizeReadingWPM,
  saveBlobToDevice,
  saveLocalArchivePolicyPrefs,
  saveLocalAssistantGlobalPrompt,
  saveLocalAssistantSkills,
  saveLocalFeatureModelRoutesPrefs,
  saveLocalLinguisticsPrefs,
  saveLocalMetaSearchPrefs,
  saveLocalModelLibraryPrefs,
  saveLocalNotificationPrefs,
  saveLocalReadingPrefs,
  saveTextToDevice,
  saveUserLLM,
} from '../api';
import {
  ArchivePolicy,
  AssistantSkill,
  CloudUser,
  CloudUserSettings,
  FeatureModelRoutes,
  FreeTranslateProvider,
  LinguisticsDisplayMode,
  LLMModelInfo,
  MetaSearchPrefs,
  ModelBalanceInfo,
  ModelLibraryProfile,
  NotificationSettings,
  PinyinToneStyle,
  ReadingPrefs,
  SystemStatus,
  ThinkingLevel,
  TranslateEngineMode,
  TTSEngineMode,
  UpdateManifest,
  UserLinguisticsPrefs,
} from '../types';
import {
  getDefaultProfileFromList,
  getLLMPresets,
  getThinkingLevelOptions,
  getModelsForProfile,
  getVisibleFeatureModelSpecs,
  normalizeProviderId,
  normalizeThinkingLevel,
} from '../utils/modelLibrary';
import { ModelRoutePicker } from './ModelRoutePicker';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { EN_DICT, LocaleChoice, useI18n, ZH_CN_DICT } from '../i18n';
import { MN_MONG_DICT } from '../i18n/mn_mong';
import { taskStatus } from '../utils/taskStatus';
import { ttsPlayer } from '../utils/ttsPlayer';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { MetaSearchSettingsSection } from './MetaSearchSettingsSection';
import { dispatchOpenWebPreview } from './WebPreviewModal';
import {
  DEFAULT_UI_VISIBILITY,
  detectUIDeviceProfile,
  DocInnerMenuMode,
  extractAccountUIVisibility,
  loadLocalUIVisibility,
  saveLocalUIVisibility,
  UIVisibilityConfig,
} from '../utils/uiVisibility';
import {
  IME_AREA_SPECS,
  IMEMode,
  IMEPrefs,
  loadIMEPrefs,
  saveLocalIMEPrefs,
} from '../utils/imePrefs';

interface Props {
  cloudUser: CloudUser | null;
  onClose: () => void;
  onReconnected: () => void;
  onSettingsSynced?: (s: CloudUserSettings) => void;
}

const CAP_STYLE: Record<string, string> = {
  视觉: 'badge-ok',
  文字处理: 'badge-ok',
  推理: '',
  理科: '',
};

export const SettingsModal: React.FC<Props> = ({ cloudUser, onClose, onReconnected, onSettingsSynced }) => {
  const dialog = useDialog();
  const { lang, setLang, customPack, importCustomPack, clearCustomPack, t, tx } = useI18n();
  const uid = cloudUser?.id || '';
  const savedUserLLM = getSavedUserLLM(uid) || (!uid ? getLegacyGuestLLM() : null);
  const guestFallback = uid ? getLegacyGuestLLM() : null;
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [modelLibrary, setModelLibrary] = useState<ModelLibraryProfile[]>(() => loadModelLibraryPrefs(null, uid));
  const [selectedLibId, setSelectedLibId] = useState<string>(() => {
    const list = loadModelLibraryPrefs(null, uid);
    return getDefaultProfileFromList(list)?.id || list[0]?.id || '';
  });
  const [featureModels, setFeatureModels] = useState<FeatureModelRoutes>(() => loadFeatureModelRoutesPrefs(null, uid));
  const activeLib = modelLibrary.find((x) => x.id === selectedLibId) || getDefaultProfileFromList(modelLibrary);
  const provider = normalizeProviderId(activeLib?.provider);
  const baseUrl = activeLib?.base_url || '';
  const apiKey = activeLib?.api_key ?? activeLib?.api_key_masked ?? '';
  const hadAccountKey = Boolean(activeLib?.api_key_set);
  const model = activeLib?.model || '';
  const [defaultPolicy, setDefaultPolicy] = useState(savedUserLLM?.default_policy || 'ask_always');
  const [customModelInput, setCustomModelInput] = useState(false);

  const [modelsList, setModelsList] = useState<LLMModelInfo[]>([]);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [checkingBalance, setCheckingBalance] = useState(false);
  const [balanceByLib, setBalanceByLib] = useState<Record<string, ModelBalanceInfo>>({});
  const [officialAI, setOfficialAI] = useState<{
    enabled: boolean;
    configured: boolean;
    provider: string;
    models: string[];
    default_model: string;
    thinking_level: string;
    tier_id: string;
    tier_name: string;
    multiplier: number;
    base_daily_tokens: number;
    daily_limit_tokens: number;
    used_tokens: number;
    remaining_tokens: number;
    requests_today: number;
    is_unlimited?: boolean;
    day_date: string;
    message?: string;
  } | null>(null);
  const [imePrefs, setImePrefs] = useState<IMEPrefs>(() => loadIMEPrefs(null, uid));

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<{
    filename: string;
    received: number;
    total: number;
    percent: number;
  } | null>(null);
  const downloadTaskIdRef = useRef<string>('');
  const [updateInfo, setUpdateInfo] = useState<UpdateManifest | null>(null);
  const [updateCacheDir, setUpdateCacheDir] = useState('');

  useEffect(() => {
    let alive = true;
    if (window.go?.main?.App?.GetUpdateDownloadDir) {
      void window.go.main.App.GetUpdateDownloadDir()
        .then((dir) => { if (alive && dir) setUpdateCacheDir(dir); })
        .catch(() => {});
    } else if (window.LogosAndroidBridge?.getUpdateDownloadDir) {
      try {
        const d = window.LogosAndroidBridge.getUpdateDownloadDir();
        if (d) setUpdateCacheDir(d);
      } catch {}
    }
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const handleProgressPayload = (d: any) => {
      if (!d || typeof d !== 'object') return;
      const fname = String(d.filename || '');
      const received = Number(d.received || 0);
      const total = Number(d.total || 0);
      const pct = Number(d.percent || (total > 0 ? Math.round((received * 100) / total) : 0));
      const done = Boolean(d.done);
      const errMsg = String(d.error || '');

      if (downloadTaskIdRef.current) {
        if (done) {
          if (errMsg) {
            taskStatus.fail(downloadTaskIdRef.current, errMsg);
          } else {
            taskStatus.finish(downloadTaskIdRef.current, tx(`更新包下载完成：${fname}`, `Download completed: ${fname}`));
          }
          downloadTaskIdRef.current = '';
        } else {
          taskStatus.update(downloadTaskIdRef.current, {
            progress: pct,
            detail: `${fname} · ${pct}%`,
          });
        }
      }

      if (done) {
        setDownloadingUpdate(false);
        setDownloadProgress(null);
        if (errMsg) {
          dialog.toast(errMsg, 'error');
        }
      } else {
        setDownloadProgress({ filename: fname, received, total, percent: pct });
      }
    };

    const onDomEvt = (e: Event) => {
      handleProgressPayload((e as CustomEvent)?.detail);
    };
    window.addEventListener('logos-update-download-progress', onDomEvt);
    const rt = (window as any).runtime;
    const unsubWails = rt?.EventsOn ? rt.EventsOn('logos-update-download-progress', handleProgressPayload) : undefined;
    return () => {
      window.removeEventListener('logos-update-download-progress', onDomEvt);
      if (typeof unsubWails === 'function') unsubWails();
    };
  }, [dialog, tx]);

  type SettingsSectionId = 'general' | 'models' | 'assistant' | 'archive' | 'linguistics' | 'speech' | 'search' | 'notifications' | 'about';
  const [activeTab, setActiveTab] = useState<SettingsSectionId>('general');
  const [settingsSearch, setSettingsSearch] = useState('');
  const [isMobileDevice, setIsMobileDevice] = useState<boolean>(() => isMobileViewportOrDevice());
  const [lingPrefs, setLingPrefs] = useState<UserLinguisticsPrefs>(() => loadUserLinguisticsPrefs(null, uid));
  const [msPrefs, setMsPrefs] = useState<MetaSearchPrefs>(() => loadMetaSearchPrefs(null, uid));
  const [notifyPrefs, setNotifyPrefs] = useState<NotificationSettings>(() => loadNotificationPrefs(null, uid));
  const [archivePolicy, setArchivePolicy] = useState<ArchivePolicy>(() => loadArchivePolicyPrefs(null, uid));
  const [readingPrefs, setReadingPrefs] = useState<ReadingPrefs>(() => loadReadingPrefs(null, uid));
  const uiDeviceProfile = detectUIDeviceProfile();
  const [uiVisPrefs, setUiVisPrefs] = useState<UIVisibilityConfig>(() => loadLocalUIVisibility(uid, uiDeviceProfile));
  const [globalPrompt, setGlobalPrompt] = useState<string>(() => loadAssistantGlobalPrompt(null, uid));
  const [skills, setSkills] = useState<AssistantSkill[]>(() => loadAssistantSkills(null, uid));
  const [newSkillOpen, setNewSkillOpen] = useState(false);
  const [skillForm, setSkillForm] = useState<{ id?: string; name: string; command: string; description: string; prompt: string }>({
    name: '',
    command: '',
    description: '',
    prompt: '',
  });
  const langFileInputRef = useRef<HTMLInputElement>(null);
  const skillFileInputRef = useRef<HTMLInputElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const jumpLockUntilRef = useRef<number>(0);
  const sectionRefs = useRef<Record<SettingsSectionId, HTMLElement | null>>({
    general: null,
    models: null,
    assistant: null,
    archive: null,
    linguistics: null,
    speech: null,
    search: null,
    notifications: null,
    about: null,
  });
  const [sysVoices, setSysVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [webPerm, setWebPerm] = useState<string>(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'));

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const nextLibs = loadModelLibraryPrefs(null, uid);
    setModelLibrary(nextLibs);
    setSelectedLibId(getDefaultProfileFromList(nextLibs)?.id || nextLibs[0]?.id || '');
    setFeatureModels(loadFeatureModelRoutesPrefs(null, uid));
    setLingPrefs(loadUserLinguisticsPrefs(null, uid));
    setMsPrefs(loadMetaSearchPrefs(null, uid));
    setNotifyPrefs(loadNotificationPrefs(null, uid));
    setArchivePolicy(loadArchivePolicyPrefs(null, uid));
    setReadingPrefs(loadReadingPrefs(null, uid));
    setGlobalPrompt(loadAssistantGlobalPrompt(null, uid));
    setSkills(loadAssistantSkills(null, uid));
    setImePrefs(loadIMEPrefs(null, uid));
  }, [uid]);

  useEffect(() => {
    if (IS_PORTABLE_EDITION) return;
    api
      .getOfficialAIStatus()
      .then((st) => setOfficialAI(st))
      .catch(() => setOfficialAI(null));
  }, [uid]);

  useEffect(() => {
    const syncLocal = () => {
      setLingPrefs(loadUserLinguisticsPrefs(null, uid));
      setMsPrefs(loadMetaSearchPrefs(null, uid));
      setNotifyPrefs(loadNotificationPrefs(null, uid));
      setArchivePolicy(loadArchivePolicyPrefs(null, uid));
      setReadingPrefs(loadReadingPrefs(null, uid));
      setGlobalPrompt(loadAssistantGlobalPrompt(null, uid));
      setSkills(loadAssistantSkills(null, uid));
      setImePrefs(loadIMEPrefs(null, uid));
    };
    window.addEventListener('logos-settings-synced', syncLocal);
    return () => window.removeEventListener('logos-settings-synced', syncLocal);
  }, [uid]);

  useEffect(() => {
    const syncViewport = () => setIsMobileDevice(isMobileViewportOrDevice());
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const syncVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      setSysVoices(list);
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [c, st] = await Promise.all([api.getConfig(), api.status()]);
        setStatus(st);
        if (uid) {
          try {
            const us = await api.getUserSettings();
            setDefaultPolicy(us.default_policy || c.default_policy || 'ask_always');
            const mergedServerPrefs = us.prefs || c.prefs;
            const nextLibs = loadModelLibraryPrefs(mergedServerPrefs, uid);
            setModelLibrary(nextLibs);
            setSelectedLibId(getDefaultProfileFromList(nextLibs)?.id || nextLibs[0]?.id || '');
            const nextRoutes = loadFeatureModelRoutesPrefs(mergedServerPrefs, uid);
            setFeatureModels(nextRoutes);
            setLingPrefs(loadUserLinguisticsPrefs(mergedServerPrefs, uid));
            setMsPrefs(loadMetaSearchPrefs(mergedServerPrefs, uid));
            setNotifyPrefs(loadNotificationPrefs(mergedServerPrefs, uid));
            setArchivePolicy(loadArchivePolicyPrefs(mergedServerPrefs, uid));
            setReadingPrefs(loadReadingPrefs(mergedServerPrefs, uid));
            {
              const remoteUiVis = extractAccountUIVisibility(mergedServerPrefs, uiDeviceProfile);
              if (remoteUiVis) {
                setUiVisPrefs(remoteUiVis);
                saveLocalUIVisibility(uid, uiDeviceProfile, remoteUiVis);
              }
            }
            setGlobalPrompt(loadAssistantGlobalPrompt(mergedServerPrefs, uid));
            setSkills(loadAssistantSkills(mergedServerPrefs, uid));
            setImePrefs(loadIMEPrefs(mergedServerPrefs, uid));
            const defLib = getDefaultProfileFromList(nextLibs);
            saveUserLLM(
              {
                profile_id: defLib?.id,
                provider: defLib?.provider || us.llm_provider || c.llm_provider,
                base_url: defLib?.base_url || us.llm_base_url || c.llm_base_url,
                model: defLib?.model || us.llm_model || c.llm_model,
                thinking_level: defLib?.thinking_level || 'auto',
                api_key_set: defLib?.api_key_set ?? us.llm_api_key_set,
                api_key_masked: defLib?.api_key_masked ?? us.llm_api_key_masked,
                default_policy: us.default_policy || c.default_policy,
              },
              uid,
            );
            return;
          } catch {
            // Fall back cleanly if offline
          }
        }
        const localOverride = getSavedUserLLM(uid);
        if (!localOverride) {
          setModelLibrary(
            loadModelLibraryPrefs(c.prefs, uid),
          );
          setDefaultPolicy(c.default_policy || 'ask_always');
        }
        if (c.prefs) {
          if (Array.isArray(c.prefs.model_library) && c.prefs.model_library.length > 0) {
            const loaded = loadModelLibraryPrefs(c.prefs, uid);
            setModelLibrary(loaded);
            setSelectedLibId(getDefaultProfileFromList(loaded)?.id || loaded[0]?.id || '');
          }
          if (c.prefs.feature_models) {
            setFeatureModels(loadFeatureModelRoutesPrefs(c.prefs, uid));
          }
          setLingPrefs(loadUserLinguisticsPrefs(c.prefs, uid));
          setMsPrefs(loadMetaSearchPrefs(c.prefs, uid));
          setNotifyPrefs(loadNotificationPrefs(c.prefs, uid));
          setArchivePolicy(loadArchivePolicyPrefs(c.prefs, uid));
          setReadingPrefs(loadReadingPrefs(c.prefs, uid));
          setGlobalPrompt(loadAssistantGlobalPrompt(c.prefs, uid));
          setSkills(loadAssistantSkills(c.prefs, uid));
        }
      } catch {
        // Offline or network hiccup
      }
    })();
  }, [uid]);

  const updateActiveLib = (patch: Partial<ModelLibraryProfile>) => {
    const targetId = activeLib?.id;
    if (!targetId) return;
    setModelLibrary((prev) =>
      prev.map((item) => (item.id === targetId ? { ...item, ...patch } : item)),
    );
  };

  const handleAddModelLibrary = () => {
    const nextIdx = modelLibrary.length + 1;
    const preset = getLLMPresets()[0];
    const newId = `lib_${Date.now().toString(36)}`;
    const newLib: ModelLibraryProfile = {
      id: newId,
      name: tx(`模型配置 ${nextIdx}`, `Model Profile ${nextIdx}`),
      provider: preset.id,
      base_url: preset.url,
      api_key: '',
      api_key_set: false,
      api_key_masked: '',
      model: preset.model,
      models: preset.models.map((id) => ({ id, owned_by: preset.name, capabilities: [] })),
      thinking_level: 'auto',
      is_default: false,
    };
    setModelLibrary((prev) => [...prev, newLib]);
    setSelectedLibId(newId);
    setModelsList([]);
    setShowModelMenu(false);
    setCustomModelInput(false);
  };

  const handleDuplicateModelLibrary = (src: ModelLibraryProfile) => {
    const newId = `lib_${Date.now().toString(36)}`;
    const copyLib: ModelLibraryProfile = {
      ...src,
      id: newId,
      name: tx(`${src.name} 副本`, `${src.name} Copy`),
      api_key: uid ? undefined : src.api_key,
      api_key_set: uid ? false : src.api_key_set,
      api_key_masked: uid ? '' : src.api_key_masked,
      is_default: false,
    };
    setModelLibrary((prev) => [...prev, copyLib]);
    setSelectedLibId(newId);
    setModelsList([]);
    setShowModelMenu(false);
  };

  const handleSetDefaultLib = (id: string) => {
    setModelLibrary((prev) => prev.map((item) => ({ ...item, is_default: item.id === id })));
  };

  const handleDeleteModelLibrary = (id: string) => {
    if (modelLibrary.length <= 1) {
      dialog.toast(tx('至少需要保留一个模型库配置', 'Keep at least one model library profile'), 'warn');
      return;
    }
    setModelLibrary((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (!next.some((x) => x.is_default) && next[0]) {
        next[0] = { ...next[0], is_default: true };
      }
      if (selectedLibId === id && next[0]) {
        setSelectedLibId(next[0].id);
      }
      return next;
    });
  };

  const fetchModelsList = async () => {
    setErr('');
    setMsg('');
    setFetchingModels(true);
    try {
      const effectiveKey = activeLib?.api_key && !activeLib.api_key.includes('****') ? activeLib.api_key : '';
      const list = await api.fetchModels(baseUrl, effectiveKey, uid ? activeLib?.id : undefined);
      setModelsList(list);
      if (list.length > 0) {
        updateActiveLib({ models: list });
      }
      setShowModelMenu(true);
      if (list.length === 0) {
        dialog.toast(tx('接口未返回可用模型', 'No models returned by endpoint'), 'warn');
      } else {
        dialog.toast(tx(`已获取并保存 ${list.length} 个模型`, `Fetched & saved ${list.length} models`), 'success');
      }
    } catch (e: any) {
      setErr(e.message || tx('获取模型列表失败', 'Failed to fetch models'));
    } finally {
      setFetchingModels(false);
    }
  };

  const checkActiveLibBalance = async () => {
    if (!activeLib) return;
    setErr('');
    setCheckingBalance(true);
    try {
      const effectiveKey = activeLib.api_key && !activeLib.api_key.includes('****') ? activeLib.api_key : '';
      const info = await api.checkModelBalance({
        profileId: uid ? activeLib.id : undefined,
        provider,
        baseUrl,
        apiKey: effectiveKey,
      });
      setBalanceByLib((prev) => ({ ...prev, [activeLib.id]: info }));
      if (!info.supported && info.message) {
        dialog.toast(info.message, 'info');
      }
    } catch (e: any) {
      dialog.toast(e?.message || tx('查询模型余额失败', 'Failed to query model balance'), 'warn');
    } finally {
      setCheckingBalance(false);
    }
  };

  const handleCheckUpdate = async () => {
    setErr('');
    setCheckingUpdate(true);
    const taskId = taskStatus.start({ title: tx('检查版本更新', 'Check for Updates'), detail: tx('正在获取最新版本清单…', 'Fetching latest release manifest…') });
    try {
      const manifest = await api.checkUpdate();
      setUpdateInfo(manifest);
      const targetVer = IS_PORTABLE_EDITION
        ? manifest.portable?.version || manifest.portable_latest_version || manifest.latest_version
        : manifest.latest_version;
      const cmp = compareSemver(targetVer, CLIENT_APP_VERSION);
      if (cmp > 0) {
        taskStatus.finish(taskId, tx(`发现新版本 v${targetVer}`, `New version v${targetVer} available`));
        dialog.toast(tx(`发现新版本 v${targetVer}`, `New version v${targetVer} available`), 'info');
      } else {
        taskStatus.finish(taskId, tx(`当前已是最新版本 v${CLIENT_APP_VERSION}`, `Up to date (v${CLIENT_APP_VERSION})`));
        dialog.toast(tx(`当前已是最新版本 v${CLIENT_APP_VERSION}`, `Up to date (v${CLIENT_APP_VERSION})`), 'success');
      }
    } catch (e: any) {
      taskStatus.fail(taskId, e?.message || tx('检查更新失败', 'Update check failed'));
      dialog.toast(e.message || tx('检查更新失败', 'Update check failed'), 'error');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const triggerDownloadUpdate = async () => {
    if (!updateInfo) return;
    const isAndroid = !!window.LogosAndroidBridge;
    const asset = IS_PORTABLE_EDITION
      ? updateInfo.portable || updateInfo.windows
      : isAndroid
        ? updateInfo.android
        : updateInfo.windows;
    const targetVer = IS_PORTABLE_EDITION
      ? updateInfo.portable?.version || updateInfo.portable_latest_version || updateInfo.latest_version
      : updateInfo.latest_version;
    const targetUrl = asset?.url || '';
    const filename =
      asset?.filename ||
      (IS_PORTABLE_EDITION
        ? `Logos-Portable-v${targetVer}.exe`
        : isAndroid
          ? `Logos-v${targetVer}.apk`
          : `Logos-v${targetVer}-Setup.exe`);

    if (!targetUrl) {
      if (updateInfo.github_releases_url) {
        dispatchOpenWebPreview({
          url: updateInfo.github_releases_url,
          title: tx(`Logos v${targetVer} 发行说明`, `Logos v${targetVer} Releases`),
        });
      } else {
        dialog.toast(tx('暂未检测到直连更新包地址', 'No direct update package URL available'), 'warn');
      }
      return;
    }

    if (window.go?.main?.App?.DownloadAndOpenUpdate) {
      setDownloadingUpdate(true);
      setDownloadProgress({ filename, received: 0, total: asset?.size_bytes || 0, percent: 0 });
      const taskId = taskStatus.start({ title: tx(`下载更新 v${targetVer}`, `Download Update v${targetVer}`), detail: filename });
      downloadTaskIdRef.current = taskId;
      try {
        const out = await window.go.main.App.DownloadAndOpenUpdate(targetUrl, filename);
        taskStatus.finish(taskId, tx(`更新包下载完成：${filename}`, `Download completed: ${filename}`));
        downloadTaskIdRef.current = '';
        dialog.toast(
          IS_PORTABLE_EDITION
            ? tx(`便携版新包已下载并定位：${out}`, `Portable package ready: ${out}`)
            : tx(`已下载并启动安装程序：${out}`, `Installer downloaded and launched: ${out}`),
          'success',
        );
      } catch (e: any) {
        taskStatus.fail(taskId, e?.message || tx('更新下载失败', 'Update download failed'));
        downloadTaskIdRef.current = '';
        dialog.toast(e?.message || tx('更新下载失败', 'Update download failed'), 'error');
      } finally {
        setDownloadingUpdate(false);
        setDownloadProgress(null);
      }
      return;
    }

    if (window.LogosAndroidBridge?.downloadAndInstallUpdate) {
      setDownloadingUpdate(true);
      setDownloadProgress({ filename, received: 0, total: asset?.size_bytes || 0, percent: 0 });
      downloadTaskIdRef.current = taskStatus.start({
        title: tx(`应用内下载更新 v${targetVer}`, `In-app Update v${targetVer}`),
        detail: filename,
      });
      window.LogosAndroidBridge.downloadAndInstallUpdate(targetUrl, filename);
      return;
    }

    // In-app browser streaming download with progress (never jumps external tab)
    setDownloadingUpdate(true);
    setDownloadProgress({ filename, received: 0, total: asset?.size_bytes || 0, percent: 0 });
    const ctrl = new AbortController();
    const taskId = taskStatus.start({
      title: tx(`应用内下载安装包 v${targetVer}`, `Downloading v${targetVer}`),
      detail: filename,
      onCancel: () => ctrl.abort(),
    });
    downloadTaskIdRef.current = taskId;
    try {
      const resp = await fetch(targetUrl, { signal: ctrl.signal });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const total = Number(resp.headers.get('Content-Length') || asset?.size_bytes || 0);
      let blob: Blob;
      if (resp.body && typeof resp.body.getReader === 'function') {
        const reader = resp.body.getReader();
        const chunks: BlobPart[] = [];
        let received = 0;
        let lastUi = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            const now = Date.now();
            if (now - lastUi >= 100) {
              const pct = total > 0 ? Math.min(100, Math.round((received * 100) / total)) : 0;
              setDownloadProgress({ filename, received, total, percent: pct });
              taskStatus.update(taskId, { progress: pct, detail: `${filename} · ${pct}%` });
              lastUi = now;
            }
          }
        }
        blob = new Blob(chunks, { type: resp.headers.get('Content-Type') || 'application/octet-stream' });
      } else {
        blob = await resp.blob();
      }
      const saved = await saveBlobToDevice(blob, filename);
      if (saved.cancelled) {
        taskStatus.finish(taskId, tx('已取消保存', 'Save cancelled'));
        return;
      }
      taskStatus.finish(taskId, tx(`下载完成：${filename}`, `Downloaded: ${filename}`));
      dialog.toast(
        saved.savedPath
          ? tx(`更新包已保存至：${saved.savedPath}`, `Update saved to: ${saved.savedPath}`)
          : tx(`更新包已下载至本地：${filename}`, `Update package downloaded: ${filename}`),
        'success',
      );
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') {
        taskStatus.cancel(taskId, tx('已取消下载更新包', 'Update download canceled'));
      } else {
        taskStatus.fail(taskId, e?.message || tx('更新下载失败', 'Update download failed'));
        dialog.toast(e?.message || tx('更新下载失败', 'Update download failed'), 'error');
      }
    } finally {
      downloadTaskIdRef.current = '';
      setDownloadingUpdate(false);
      setDownloadProgress(null);
    }
  };

  const saveConfig = async () => {
    setSaving(true);
    setMsg('');
    setErr('');
    saveLocalLinguisticsPrefs(lingPrefs, uid);
    const savedMs = saveLocalMetaSearchPrefs(msPrefs, uid);
    const cleanReadingPrefs = {
      immersive_enabled: readingPrefs.immersive_enabled,
      words_per_minute: sanitizeReadingWPM(readingPrefs.words_per_minute),
    };
    setReadingPrefs(cleanReadingPrefs);
    saveLocalNotificationPrefs(notifyPrefs, uid);
    saveLocalArchivePolicyPrefs(archivePolicy, uid);
    saveLocalReadingPrefs(cleanReadingPrefs, uid);
    saveLocalUIVisibility(uid, uiDeviceProfile, uiVisPrefs);
    saveLocalAssistantGlobalPrompt(globalPrompt, uid);
    saveLocalAssistantSkills(skills, uid);
    saveLocalIMEPrefs(uid, imePrefs);
    if (!IS_PORTABLE_EDITION && window.go?.main?.App?.SetBackgroundMode) {
      void window.go.main.App.SetBackgroundMode(notifyPrefs.background_run).catch(() => {});
    }
    const savedLibs = saveLocalModelLibraryPrefs(modelLibrary, uid);
    const savedRoutes = saveLocalFeatureModelRoutesPrefs(featureModels, uid);
    const defLib = getDefaultProfileFromList(savedLibs);
    const combinedPrefs: Record<string, any> = {
      ...lingPrefs,
      language: lang,
      metasearch: savedMs,
      notifications: notifyPrefs,
      archive_policy: archivePolicy,
      immersive_reading: {
        enabled: cleanReadingPrefs.immersive_enabled,
        words_per_minute: cleanReadingPrefs.words_per_minute,
      },
      ui_visibility: {
        [uiDeviceProfile]: uiVisPrefs,
      },
      assistant_global_prompt: globalPrompt,
      assistant_skills: skills,
      model_library: modelLibrary.map((lib) => ({
        ...lib,
        base_url: lib.base_url.trim().replace(/\/+$/, ''),
        model: lib.model.trim(),
      })),
      feature_models: savedRoutes,
      ime_prefs: imePrefs,
    };
    try {
      const defRaw = modelLibrary.find((x) => x.id === defLib?.id) || defLib;
      const trimmedKey = (defRaw?.api_key || '').trim();
      const clearKey = Boolean(defRaw?.clear_api_key);
      if (uid) {
        const res = await api.updateUserSettings({
          llm_provider: defLib.provider,
          llm_base_url: defLib.base_url.trim(),
          llm_model: defLib.model.trim(),
          default_policy: defaultPolicy,
          clear_api_key: clearKey,
          prefs: combinedPrefs,
          ...(trimmedKey && !trimmedKey.includes('****') ? { llm_api_key: trimmedKey } : {}),
        });
        const syncedLibs = saveLocalModelLibraryPrefs(
          loadModelLibraryPrefs(res.settings.prefs, uid),
          uid,
        );
        setModelLibrary(syncedLibs);
        const syncedDef = getDefaultProfileFromList(syncedLibs);
        saveUserLLM(
          {
            profile_id: syncedDef?.id,
            provider: res.settings.llm_provider,
            base_url: res.settings.llm_base_url,
            model: res.settings.llm_model,
            thinking_level: syncedDef?.thinking_level || 'auto',
            api_key_set: res.settings.llm_api_key_set,
            api_key_masked: res.settings.llm_api_key_masked,
            default_policy: res.settings.default_policy,
          },
          uid,
        );
        onSettingsSynced?.(res.settings);
      } else {
        saveUserLLM(
          {
            profile_id: defLib.id,
            provider: defLib.provider,
            base_url: defLib.base_url.trim(),
            api_key: clearKey ? '' : trimmedKey && !trimmedKey.includes('****') ? trimmedKey : savedUserLLM?.api_key,
            model: defLib.model.trim(),
            thinking_level: defLib.thinking_level || 'auto',
            default_policy: defaultPolicy,
          },
          '',
        );
        if (status && !status.cloud_mode) {
          const payload: Record<string, any> = {
            llm_provider: defLib.provider,
            llm_base_url: defLib.base_url.trim(),
            llm_model: defLib.model.trim(),
            thinking_level: defLib.thinking_level || 'auto',
            default_policy: defaultPolicy,
            prefs: { ...combinedPrefs, model_library: savedLibs },
          };
          if (clearKey) {
            payload.llm_api_key = '';
          } else if (trimmedKey && !trimmedKey.includes('****')) {
            payload.llm_api_key = trimmedKey;
          }
          await api.updateConfig(payload);
        }
      }
      setMsg(uid ? tx('已保存并同步至云端账号', 'Saved and synced to account') : tx('已保存（本地模式）', 'Saved locally'));
      onReconnected();
      dialog.toast(uid ? tx('设置已保存并同步至账号', 'Settings saved & synced') : tx('设置已保存在本地', 'Settings saved locally'), 'success');
    } catch (e: any) {
      setErr(e.message || tx('保存失败', 'Failed to save'));
    } finally {
      setSaving(false);
    }
  };

  const filteredModels = modelsList.filter(
    (m) => !model.trim() || m.id.toLowerCase().includes(model.trim().toLowerCase()) || modelsList.some((x) => x.id === model.trim()),
  );
  const displayModels = filteredModels.length > 0 ? filteredModels : modelsList;
  const compareUpdateTargetVer = updateInfo
    ? IS_PORTABLE_EDITION
      ? updateInfo.portable?.version || updateInfo.portable_latest_version || updateInfo.latest_version
      : updateInfo.latest_version
    : '';
  const hasNewerVersion = !!(updateInfo && compareSemver(compareUpdateTargetVer, CLIENT_APP_VERSION) > 0);

  const jumpToSection = (sec: SettingsSectionId) => {
    jumpLockUntilRef.current = Date.now() + 550;
    setActiveTab(sec);
    const el = sectionRefs.current[sec];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSettingsScroll = () => {
    if (Date.now() < jumpLockUntilRef.current) return;
    const scroller = scrollBodyRef.current;
    if (!scroller) return;
    if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 20) {
      const visibleTabs = allSectionsOrder.filter((id) => sectionMatchesSearch(id));
      if (visibleTabs.length > 0) setActiveTab(visibleTabs[visibleTabs.length - 1]);
      return;
    }
    const baseTop = scroller.getBoundingClientRect().top;
    let current: SettingsSectionId | '' = '';
    for (const id of allSectionsOrder) {
      if (!sectionMatchesSearch(id)) continue;
      const el = sectionRefs.current[id];
      if (!el) continue;
      if (!current) current = id;
      if (el.getBoundingClientRect().top - baseTop <= 42) {
        current = id;
      }
    }
    if (current) setActiveTab(current);
  };

  const allSectionsOrder: SettingsSectionId[] = IS_PORTABLE_EDITION
    ? ['general', 'models', 'assistant', 'archive', 'linguistics', 'speech', 'search', 'about']
    : ['general', 'models', 'assistant', 'archive', 'linguistics', 'speech', 'search', 'notifications', 'about'];

  const searchTerms = settingsSearch
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const staticSectionKeywords: Record<SettingsSectionId, string> = {
    general: `语言与常规 language locale 简体中文 english 自定义语言包 导入 导出 一分钟阅读文字量 阅读速度 字数 时间估计 估算 reading wpm speed${isMobileDevice ? ' 沉浸阅读模式 隐藏栏位 immersive' : ''}`,
    models: '模型配置 模型库 列表 新增 复制 默认 思考等级 reasoning thinking 功能专属 右键 ai 润色 翻译 注音 学习时间 测验 教学 协作 识图 llm api key base url model deepseek tokendance grok openai qwen kimi ollama 审批 策略 default policy 余额 balance',
    assistant: '助手规则与技能 logos assistant global prompt 前置提示词 全局规则 skill 技能 安装 命令 slash /',
    archive: '已归档文档权限 archive policy 搜索 引用 阅读 编辑 测验 工具 转换',
    linguistics: '翻译与标音 translate phonetic 免费翻译 ai翻译 拼音 国际音标 ipa 对照 气泡 颜色 highlight',
    speech: '朗读配置 tts speech 语音 音色 语速 浏览器 edge voice speed',
    search: '聚合搜索 metasearch 引擎 engine 结果数 百度 必应 google arxiv 自定义 组合 预设 rss json',
    notifications: '通知与后台 notifications background 后台运行 最小化 托盘 tray 系统通知 好友消息 助手完成',
    about: '关于与更新 about version update 版本 检查更新 下载 更新日志 github nars holos 月印万川',
  };

  const sectionMatchesSearch = (secId: SettingsSectionId): boolean => {
    if (searchTerms.length === 0) return true;
    const domText = (sectionRefs.current[secId]?.textContent || '').toLowerCase();
    const haystack = `${staticSectionKeywords[secId]} ${domText}`;
    return searchTerms.every((term) => haystack.includes(term));
  };

  const cardMatchesSearch = (secHeadingKeywords: string, cardKeywords: string): boolean => {
    if (searchTerms.length === 0) return true;
    const headingMatch = searchTerms.every((term) => secHeadingKeywords.toLowerCase().includes(term));
    if (headingMatch) return true;
    const cLow = cardKeywords.toLowerCase();
    return searchTerms.every((term) => cLow.includes(term));
  };

  const matchedSectionCount = allSectionsOrder.filter((id) => sectionMatchesSearch(id)).length;

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
    if (searchTerms.length === 0) return;
    if (!sectionMatchesSearch(activeTab)) {
      const firstMatch = allSectionsOrder.find((id) => sectionMatchesSearch(id));
      if (firstMatch) setActiveTab(firstMatch);
    }
  }, [settingsSearch]);

  const exportLangTemplate = () => {
    const tpl = {
      name: 'Custom Language',
      author: '',
      strings: lang === 'en' ? { ...EN_DICT } : lang === 'mn-Mong' ? { ...MN_MONG_DICT } : { ...ZH_CN_DICT },
    };
    void saveTextToDevice(
      JSON.stringify(tpl, null, 2),
      `logos-lang-template-${lang === 'en' ? 'en' : 'zh-CN'}.json`,
      'application/json;charset=utf-8',
    ).then((res) => {
      if (res.cancelled) return;
      dialog.toast(
        res.savedPath
          ? tx(`语言模板已保存至：${res.savedPath}`, `Language template saved to: ${res.savedPath}`)
          : tx('语言模板已导出', 'Language template exported'),
        'success',
      );
    });
  };

  const handleImportLangFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const strings = parsed?.strings && typeof parsed.strings === 'object' ? parsed.strings : parsed;
      if (!strings || typeof strings !== 'object' || Array.isArray(strings)) {
        dialog.toast('语言文件格式无效，需包含键值对 JSON 对象', 'error');
        return;
      }
      importCustomPack({
        name: String(parsed?.name || file.name.replace(/\.json$/i, '') || 'Custom'),
        author: parsed?.author ? String(parsed.author) : undefined,
        updated_at: new Date().toISOString(),
        strings,
      });
      dialog.toast('已导入并切换至自定义语言包', 'success');
    } catch (e: any) {
      dialog.toast(e?.message || '解析语言文件失败', 'error');
    }
  };

  const handleImportSkillFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: AssistantSkill[] = [];
    for (const f of Array.from(files)) {
      try {
        const text = await f.text();
        added.push(...parseSkillFileToItems(f.name, text));
      } catch {}
    }
    if (added.length === 0) {
      dialog.toast('未解析到有效技能定义', 'warn');
      return;
    }
    setSkills((prev) => [...prev, ...added]);
    dialog.toast(`已安装 ${added.length} 个技能（保存后生效）`, 'success');
  };

  const handleSaveSkillForm = () => {
    const nm = skillForm.name.trim();
    const cmd = skillForm.command.trim().replace(/^\/+/, '').replace(/\s+/g, '-').toLowerCase() || nm.replace(/\s+/g, '-').toLowerCase();
    const pr = skillForm.prompt.trim();
    if (!nm || !pr) {
      dialog.toast('请填写技能名称与技能提示词内容', 'warn');
      return;
    }
    if (skillForm.id) {
      setSkills((prev) =>
        prev.map((s) =>
          s.id === skillForm.id ? { ...s, name: nm, command: cmd, description: skillForm.description.trim(), prompt: pr, updated_at: new Date().toISOString() } : s,
        ),
      );
    } else {
      setSkills((prev) => [
        ...prev,
        {
          id: `sk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: nm,
          command: cmd,
          description: skillForm.description.trim() || nm,
          prompt: pr,
          enabled: true,
          updated_at: new Date().toISOString(),
        },
      ]);
    }
    setNewSkillOpen(false);
    setSkillForm({ name: '', command: '', description: '', prompt: '' });
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card settings-modal-fixed" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexShrink: 0, gap: 10, flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>{t('settings.title')}</h3>
          <div className="settings-search-box">
            <Search size={14} className="settings-search-icon" />
            <input
              type="text"
              className="settings-search-input"
              value={settingsSearch}
              onChange={(e) => setSettingsSearch(e.target.value)}
              placeholder={tx('搜索设置项（名称、关键词、功能…）', 'Search settings (keywords, models, tools…)')}
              aria-label={tx('搜索设置项', 'Search settings')}
            />
            {settingsSearch && (
              <button
                type="button"
                className="settings-search-clear"
                onClick={() => setSettingsSearch('')}
                title={tx('清空搜索', 'Clear search')}
                aria-label={tx('清空搜索', 'Clear search')}
              >
                <X size={13} />
              </button>
            )}
          </div>
          <button className="btn btn-icon" onClick={onClose} title={tx('关闭', 'Close')} aria-label={tx('关闭', 'Close')}>
            <X size={16} />
          </button>
        </div>

        {/* Settings Two-Column Layout on Desktop (Left Nav Rail + Single Scroll Content), Single-Line Pills on Mobile */}
        <div className="settings-body-layout">
          <div className="settings-tabs-bar is-sticky-jump" role="tablist" aria-label={tx('设置目录跳转', 'Settings navigation')}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'general'}
            className={`settings-tab-btn ${activeTab === 'general' ? 'active' : ''}`}
            hidden={!sectionMatchesSearch('general')}
            onClick={() => jumpToSection('general')}
          >
            <Languages size={14} /> {t('settings.tab.general')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'models'}
            className={`settings-tab-btn ${activeTab === 'models' ? 'active' : ''}`}
            hidden={!sectionMatchesSearch('models')}
            onClick={() => jumpToSection('models')}
          >
            <Cpu size={14} /> {t('settings.tab.models')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'assistant'}
            className={`settings-tab-btn ${activeTab === 'assistant' ? 'active' : ''}`}
            hidden={!sectionMatchesSearch('assistant')}
            onClick={() => jumpToSection('assistant')}
          >
            <Sparkles size={14} /> {t('settings.tab.assistant')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'archive'}
            className={`settings-tab-btn ${activeTab === 'archive' ? 'active' : ''}`}
            hidden={!sectionMatchesSearch('archive')}
            onClick={() => jumpToSection('archive')}
          >
            <Archive size={14} /> {t('settings.tab.archive')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'linguistics'}
            className={`settings-tab-btn ${activeTab === 'linguistics' ? 'active' : ''}`}
            hidden={!sectionMatchesSearch('linguistics')}
            onClick={() => jumpToSection('linguistics')}
          >
            <Languages size={14} /> {t('settings.tab.linguistics')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'speech'}
            className={`settings-tab-btn ${activeTab === 'speech' ? 'active' : ''}`}
            hidden={!sectionMatchesSearch('speech')}
            onClick={() => jumpToSection('speech')}
          >
            <Volume2 size={14} /> {t('settings.tab.speech')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'search'}
            className={`settings-tab-btn ${activeTab === 'search' ? 'active' : ''}`}
            hidden={!sectionMatchesSearch('search')}
            onClick={() => jumpToSection('search')}
          >
            <Globe size={14} /> {t('settings.tab.search')}
          </button>
          {!IS_PORTABLE_EDITION && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'notifications'}
              className={`settings-tab-btn ${activeTab === 'notifications' ? 'active' : ''}`}
              hidden={!sectionMatchesSearch('notifications')}
              onClick={() => jumpToSection('notifications')}
            >
              <Bell size={14} /> {t('settings.tab.notifications')}
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'about'}
            className={`settings-tab-btn ${activeTab === 'about' ? 'active' : ''}`}
            hidden={!sectionMatchesSearch('about')}
            onClick={() => jumpToSection('about')}
          >
            <Info size={14} /> {t('settings.tab.about')}
          </button>
        </div>

        <div ref={scrollBodyRef} onScroll={handleSettingsScroll} className="settings-single-scroll">
          {searchTerms.length > 0 && matchedSectionCount === 0 && (
            <div className="settings-search-empty">
              <span>{tx(`未找到与“${settingsSearch.trim()}”匹配的设置项`, `No settings matched "${settingsSearch.trim()}"`)}</span>
              <button type="button" className="btn btn-sm" onClick={() => setSettingsSearch('')}>
                {tx('清除搜索', 'Clear')}
              </button>
            </div>
          )}
          <section
            ref={(el) => {
              sectionRefs.current.general = el;
            }}
            data-sec="general"
            className={`settings-anchor-section${sectionMatchesSearch('general') ? '' : ' is-search-hidden'}`}
          >
            <div className="settings-section-heading">
              <Languages size={14} color="var(--accent)" /> <span>{t('settings.lang.heading')}</span>
            </div>
            <div
              className={`msg-bubble${cardMatchesSearch('语言与常规 language general', '界面语言 本地化包 简体中文 english 自定义语言包 导入 导出 locale') ? '' : ' is-search-hidden'}`}
              style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{t('settings.lang.select')}</span>
                <CustomSelect
                  className="select"
                  style={{ width: 'auto', minWidth: 200 }}
                  sheetTitle={tx('选择界面语言', 'Interface Language')}
                  value={lang}
                  onChange={(e) => setLang(e.target.value as LocaleChoice)}
                >
                  <option value="zh-CN">{t('settings.lang.zh')}</option>
                  <option value="en">{t('settings.lang.en')}</option>
                  <option value="mn-Mong">{t('settings.lang.mn')}</option>
                  {customPack && (
                    <option value="custom">
                      {t('settings.lang.custom')} ({customPack.name})
                    </option>
                  )}
                </CustomSelect>
              </label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <button type="button" className="btn btn-sm" onClick={() => langFileInputRef.current?.click()}>
                  <FileUp size={13} /> {t('settings.lang.importBtn')}
                </button>
                <button type="button" className="btn btn-sm" onClick={exportLangTemplate}>
                  <Download size={13} /> {t('settings.lang.exportBtn')}
                </button>
                {customPack && (
                  <button type="button" className="btn btn-sm btn-danger" onClick={clearCustomPack}>
                    <Trash2 size={13} /> {t('settings.lang.clearBtn')}
                  </button>
                )}
                <input
                  ref={langFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    void handleImportLangFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {customPack ? `${t('settings.lang.loaded')}${customPack.name}` : t('settings.lang.none')}
              </div>
            </div>
            <div
              className={`msg-bubble${cardMatchesSearch('语言与常规 general', '一分钟阅读文字量 阅读速度 字数 时间估计 估算 reading wpm speed 精读 标准 速览') ? '' : ' is-search-hidden'}`}
              style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{tx('一分钟阅读文字量（时间估计基准）', 'Reading Speed (Words / Minute Baseline)')}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    {tx('用于「阅读信息」与阅读状态栏估算读完所需时间（默认 380 字/分钟）', 'Used to estimate reading completion time (default 380 WPM)')}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="number"
                    min={50}
                    max={5000}
                    step={10}
                    className="input mono"
                    style={{ width: 92, textAlign: 'right' }}
                    value={readingPrefs.words_per_minute}
                    aria-label={tx('一分钟阅读文字量', 'Words per minute')}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      setReadingPrefs((prev) => ({
                        ...prev,
                        words_per_minute: Number.isFinite(raw) && raw > 0 ? Math.min(5000, Math.round(raw)) : 380,
                      }));
                    }}
                    onBlur={() =>
                      setReadingPrefs((prev) => ({
                        ...prev,
                        words_per_minute: sanitizeReadingWPM(prev.words_per_minute),
                      }))
                    }
                  />
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{tx('字/分钟', 'WPM')}</span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {[
                  { label: tx('精读 240', 'Deep 240'), val: 240 },
                  { label: tx('标准 380', 'Standard 380'), val: 380 },
                  { label: tx('速览 560', 'Skim 560'), val: 560 },
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    className={`btn btn-sm ${readingPrefs.words_per_minute === preset.val ? 'btn-primary' : ''}`}
                    onClick={() => setReadingPrefs((prev) => ({ ...prev, words_per_minute: preset.val }))}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            {isMobileDevice && (
              <div
                className={`msg-bubble${cardMatchesSearch('语言与常规 general', '沉浸阅读模式 隐藏栏位 阅读 状态栏 immersive') ? '' : ' is-search-hidden'}`}
                style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}
              >
                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{tx('沉浸阅读模式（仅移动端）', 'Immersive Reading Mode (Mobile)')}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      {tx('在移动端文档区大幅向下翻页或专注停留时收起四周栏位，轻点屏幕任意位置恢复（滑动/拖动不退出，默认开启）', 'Auto-hides panels while reading on mobile; tap anywhere to exit (enabled by default)')}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={readingPrefs.immersive_enabled}
                    onChange={(e) => setReadingPrefs((prev) => ({ ...prev, immersive_enabled: e.target.checked }))}
                  />
                </label>
              </div>
            )}

            <div
              className={`msg-bubble${cardMatchesSearch('语言与常规 general', '界面简化 文档区内部菜单 仅在空白区可用 知识库目录顶部菜单 文档区顶部菜单 助手模型选择 ui simplify menu') ? '' : ' is-search-hidden'}`}
              style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 13 }}>{tx('界面简化', 'Interface Simplification')}</strong>
                <span className="badge" style={{ fontSize: 10.5 }}>
                  {uiDeviceProfile === 'mobile'
                    ? tx('仅同步移动端', 'Mobile Profile Sync')
                    : tx('仅同步桌面端', 'Desktop Profile Sync')}
                </span>
              </div>

              {isMobileDevice && (
                <div className="ui-pref-row">
                  <div className="ui-pref-label-wrap">
                    <span className="ui-pref-title">{tx('文档区内部菜单', 'Doc Inner Menu')}</span>
                    <button
                      type="button"
                      className="ui-pref-info-btn"
                      aria-label={tx('查看详情', 'Details')}
                    >
                      <Info size={13} />
                      <span className="ui-pref-tooltip">
                        {tx('控制移动端文档区内长按菜单：可设为开启、关闭或仅在空白区可用（在文本区或选中文本后不显示）。', 'Controls mobile long-press menu in document area: Enabled, Blank Area Only, or Disabled.')}
                      </span>
                    </button>
                  </div>
                  <CustomSelect
                    className="select"
                    style={{ width: 'auto', minWidth: 148, height: 30, fontSize: 12.5 }}
                    sheetTitle={tx('文档区内部菜单', 'Doc Inner Menu')}
                    value={uiVisPrefs.doc_inner_menu}
                    onChange={(e) => {
                      const next: UIVisibilityConfig = {
                        ...uiVisPrefs,
                        doc_inner_menu: e.target.value as DocInnerMenuMode,
                      };
                      setUiVisPrefs(next);
                      saveLocalUIVisibility(uid, uiDeviceProfile, next);
                    }}
                  >
                    <option value="all">{tx('开启', 'Enabled')}</option>
                    <option value="blank_only">{tx('仅在空白区可用', 'Blank Area Only')}</option>
                    <option value="off">{tx('关闭', 'Disabled')}</option>
                  </CustomSelect>
                </div>
              )}

              <div className="ui-pref-row">
                <div className="ui-pref-label-wrap">
                  <span className="ui-pref-title">{tx('知识库目录顶部菜单', 'Library Header Menu')}</span>
                  <button type="button" className="ui-pref-info-btn" aria-label={tx('查看详情', 'Details')}>
                    <Info size={13} />
                    <span className="ui-pref-tooltip">
                      {tx('显示或隐藏知识库目录顶栏的四个图标按钮（多选、新建合集、新建书籍、新建文档）；隐藏后仍可在目录空白区右键/长按操作。', 'Show or hide the 4 topbar icon buttons in Library header; still reachable via blank-area context menu.')}
                    </span>
                  </button>
                </div>
                <input
                  type="checkbox"
                  checked={uiVisPrefs.kb_top_menu}
                  onChange={(e) => {
                    const next: UIVisibilityConfig = { ...uiVisPrefs, kb_top_menu: e.target.checked };
                    setUiVisPrefs(next);
                    saveLocalUIVisibility(uid, uiDeviceProfile, next);
                  }}
                />
              </div>

              <div className="ui-pref-row">
                <div className="ui-pref-label-wrap">
                  <span className="ui-pref-title">{tx('文档区顶部菜单', 'Document Top Menu')}</span>
                  <button type="button" className="ui-pref-info-btn" aria-label={tx('查看详情', 'Details')}>
                    <Info size={13} />
                    <span className="ui-pref-tooltip">
                      {tx('显示或隐藏文档编辑/预览区顶栏的扩展菜单按钮（保留返回、视图切换与保存）。', 'Show or hide secondary action buttons inside the document top bar.')}
                    </span>
                  </button>
                </div>
                <input
                  type="checkbox"
                  checked={uiVisPrefs.doc_top_menu}
                  onChange={(e) => {
                    const next: UIVisibilityConfig = { ...uiVisPrefs, doc_top_menu: e.target.checked };
                    setUiVisPrefs(next);
                    saveLocalUIVisibility(uid, uiDeviceProfile, next);
                  }}
                />
              </div>

              <div className="ui-pref-row">
                <div className="ui-pref-label-wrap">
                  <span className="ui-pref-title">{tx('助手模型选择', 'Assistant Model Pickers')}</span>
                  <button type="button" className="ui-pref-info-btn" aria-label={tx('查看详情', 'Details')}>
                    <Info size={13} />
                    <span className="ui-pref-tooltip">
                      {tx('显示或隐藏助手输入框上方的模型库、模型与思考等级三个选择框。', 'Show or hide the 3 model library/model/thinking dropdowns above the assistant composer.')}
                    </span>
                  </button>
                </div>
                <input
                  type="checkbox"
                  checked={uiVisPrefs.assistant_model_picker}
                  onChange={(e) => {
                    const next: UIVisibilityConfig = { ...uiVisPrefs, assistant_model_picker: e.target.checked };
                    setUiVisPrefs(next);
                    saveLocalUIVisibility(uid, uiDeviceProfile, next);
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: 'var(--text-faint)' }}>
                <span>{tx('桌面端与移动端配置按账号独立同步，互不干扰', 'Desktop and mobile settings sync independently per account')}</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ height: 24, fontSize: 11, padding: '0 8px' }}
                  onClick={() => {
                    const def = { ...DEFAULT_UI_VISIBILITY };
                    setUiVisPrefs(def);
                    saveLocalUIVisibility(uid, uiDeviceProfile, def);
                  }}
                >
                  {tx('全部恢复显示', 'Reset')}
                </button>
              </div>
            </div>

            <div
              className={`msg-bubble${cardMatchesSearch('输入法 ime keyboard handwriting alpha math', '默认输入法 字母 公式 手写 系统 自动弹出 区域') ? '' : ' is-search-hidden'}`}
              style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 13 }}>{tx('全局输入法与默认分配', 'Global Input Methods')}</strong>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={imePrefs.auto_popup}
                    onChange={(e) => {
                      const next = { ...imePrefs, auto_popup: e.target.checked };
                      setImePrefs(next);
                      saveLocalIMEPrefs(uid, next);
                    }}
                  />
                  <span>{tx('聚焦输入框自动弹出', 'Auto-popup on focus')}</span>
                </label>
              </div>
              <div className="ime-settings-grid">
                {IME_AREA_SPECS.map((spec) => (
                  <div key={spec.key} className="ime-settings-row">
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 600 }}>{tx(spec.labelZh, spec.labelEn)}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tx(spec.descZh, spec.descEn)}</div>
                    </div>
                    <CustomSelect
                      className="select"
                      style={{ width: 138, minWidth: 124 }}
                      sheetTitle={tx(spec.labelZh, spec.labelEn)}
                      value={imePrefs.defaults[spec.key]}
                      onChange={(e) => {
                        const mode = e.target.value as IMEMode;
                        const next: IMEPrefs = {
                          ...imePrefs,
                          defaults: { ...imePrefs.defaults, [spec.key]: mode },
                        };
                        setImePrefs(next);
                        saveLocalIMEPrefs(uid, next);
                      }}
                    >
                      <option value="system">{tx('系统默认', 'System')}</option>
                      <option value="alpha">{tx('字母输入法', 'Alpha (A-Z)')}</option>
                      <option value="math">{tx('公式输入法', 'Formula')}</option>
                      <option value="handwriting">{tx('手写输入法', 'Handwriting')}</option>
                    </CustomSelect>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section
            ref={(el) => {
              sectionRefs.current.models = el;
            }}
            data-sec="models"
            className={`settings-anchor-section${sectionMatchesSearch('models') ? '' : ' is-search-hidden'}`}
          >
            <div className="settings-section-heading">
              <Cpu size={14} color="var(--accent)" /> <span>{tx('模型配置与模型库', 'Models & Profiles')}</span>
            </div>

            {!IS_PORTABLE_EDITION && (
              <div
                className={`msg-bubble${cardMatchesSearch('官方 AI 接口 official ai quota 额度 明辨 哲思 笃行', '官方 模型 每日 token 配额') ? '' : ' is-search-hidden'}`}
                style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13 }}>{tx('官方 AI 接口', 'Official AI Provider')}</strong>
                    <span className={`badge ${officialAI?.enabled && officialAI?.configured ? 'badge-ok' : ''}`} style={{ fontSize: 11 }}>
                      {officialAI?.enabled && officialAI?.configured
                        ? tx('已开放', 'Available')
                        : officialAI?.enabled
                        ? tx('待管理端配置密钥', 'Key Pending')
                        : tx('未启用', 'Disabled')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      window.dispatchEvent(new Event('logos-official-ai-refresh'));
                      api.getOfficialAIStatus().then(setOfficialAI).catch(() => {});
                    }}
                  >
                    <RefreshCw size={12} /> {tx('刷新额度', 'Refresh')}
                  </button>
                </div>
                {officialAI ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div>
                      {tx('当前等级：', 'Tier: ')}<strong>{officialAI.tier_name || officialAI.tier_id}</strong>
                      {' · '}
                      {officialAI.is_unlimited
                        ? tx('管理员无限制额度', 'Admin unlimited quota')
                        : officialAI.multiplier > 0
                        ? tx(
                            `每日 ${officialAI.multiplier} 倍额度`,
                            `${officialAI.multiplier}× daily quota`,
                          )
                        : tx('需解锁「明辨」及以上等级后使用', 'Requires Dianoia tier or above')}
                    </div>
                    {officialAI.is_unlimited ? (
                      <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>
                        {tx(`今日（${officialAI.day_date}）无额度上限`, `Today (${officialAI.day_date}): Unlimited`)}
                      </div>
                    ) : officialAI.multiplier > 0 && (() => {
                      const pct = officialAI.daily_limit_tokens > 0
                        ? Math.max(0, Math.min(100, Math.round((officialAI.remaining_tokens * 100) / officialAI.daily_limit_tokens)))
                        : 0;
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <div>
                            {tx(
                              `今日（${officialAI.day_date}）剩余额度：${pct}%`,
                              `Today (${officialAI.day_date}) remaining: ${pct}%`,
                            )}
                          </div>
                          <div style={{ height: 6, borderRadius: 999, background: 'var(--bg)', border: '1px solid var(--border)', overflow: 'hidden' }}>
                            <div
                              style={{
                                height: '100%',
                                width: `${pct}%`,
                                background: pct <= 15 ? '#dc2626' : 'var(--accent)',
                                transition: 'width 0.25s ease',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })()}
                    {officialAI.models?.length > 0 && (
                      <div className="mono" style={{ fontSize: 11.5 }}>
                        {tx('可用模型：', 'Models: ')}{officialAI.models.join(', ')}
                      </div>
                    )}
                    {officialAI.enabled && officialAI.configured && (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => {
                            const next: FeatureModelRoutes = {
                              ...featureModels,
                              assistant: {
                                profile_id: 'official',
                                model: officialAI.default_model || officialAI.models[0],
                                thinking_level: (officialAI.thinking_level as ThinkingLevel) || 'auto',
                              },
                            };
                            setFeatureModels(next);
                            saveLocalFeatureModelRoutesPrefs(next, uid);
                            dialog.toast(tx('已将助手默认切换为官方 AI 接口（点击「保存」同步账号）', 'Assistant set to Official AI (click Save to sync)'), 'success');
                          }}
                        >
                          {tx('设为助手默认', 'Use for Assistant')}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: 'var(--text-faint)' }}>
                    {tx('登录后可在助手与教学工具的模型选择器中直接使用官方 AI 接口。', 'Sign in to use the Official AI provider in Assistant and Teaching.')}
                  </div>
                )}
              </div>
            )}

            <div
              className={`msg-bubble${cardMatchesSearch('模型配置与模型库 models', '模型库 列表 新增 复制 删除 设为默认 平台 base url api key 思考等级 model') ? '' : ' is-search-hidden'}`}
              style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong>{tx('模型库列表', 'Model Profiles')} ({modelLibrary.length})</strong>
                  {cloudUser ? (
                    <span className="badge badge-ok" style={{ fontSize: 11 }}>
                      <Cloud size={11} /> {tx('随账号加密同步', 'Synced Encrypted')}
                    </span>
                  ) : (
                    <span className="badge" style={{ fontSize: 11 }}>{tx('本地设备保存', 'Saved Locally')}</span>
                  )}
                </div>
                <button type="button" className="btn btn-sm btn-primary" onClick={handleAddModelLibrary}>
                  <Plus size={13} /> {tx('新增模型配置', 'Add Profile')}
                </button>
              </div>

              <div className="model-library-grid">
                {modelLibrary.map((lib) => {
                  const isSel = lib.id === activeLib?.id;
                  const libKeyOk = Boolean(lib.api_key_set || (lib.api_key && !lib.api_key.includes('****')) || normalizeProviderId(lib.provider) === 'ollama');
                  return (
                    <div
                      key={lib.id}
                      role="button"
                      tabIndex={0}
                      className={`model-library-card ${isSel ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedLibId(lib.id);
                        setModelsList([]);
                        setShowModelMenu(false);
                        setCustomModelInput(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedLibId(lib.id);
                          setModelsList([]);
                          setShowModelMenu(false);
                          setCustomModelInput(false);
                        }
                      }}
                    >
                      <div className="model-library-card-head">
                        <span className="model-library-card-name">{lib.name}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          {lib.is_default && <span className="badge badge-ok" style={{ fontSize: 10, padding: '1px 5px' }}>{tx('默认', 'Default')}</span>}
                          <span className={`badge ${libKeyOk ? 'badge-ok' : ''}`} style={{ fontSize: 10, padding: '1px 5px' }}>
                            {libKeyOk ? tx('已配 Key', 'Key Ready') : tx('待配 Key', 'No Key')}
                          </span>
                        </div>
                      </div>
                      <div className="model-library-card-meta mono">
                        {lib.model || tx('未选择模型', 'No model')} · {getThinkingLevelOptions().find((x) => x.value === (lib.thinking_level || 'auto'))?.shortLabel || tx('思考: 自动', 'Think: Auto')}
                      </div>
                      <div className="model-library-card-actions" onClick={(e) => e.stopPropagation()}>
                        {!lib.is_default && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '2px 7px', fontSize: 11 }}
                            onClick={() => handleSetDefaultLib(lib.id)}
                            title={tx('设为默认模型库', 'Set as Default')}
                          >
                            <Star size={11} /> {tx('设为默认', 'Set Default')}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '2px 7px', fontSize: 11 }}
                          onClick={() => handleDuplicateModelLibrary(lib)}
                          title={tx('复制配置', 'Duplicate')}
                        >
                          <Copy size={11} />
                        </button>
                        {modelLibrary.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            style={{ padding: '2px 7px', fontSize: 11 }}
                            onClick={() => handleDeleteModelLibrary(lib.id)}
                            title={tx('删除此配置', 'Delete')}
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="model-library-editor">
                <div className="form-grid-2">
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('配置名称', 'Profile Name')}</label>
                    <input
                      className="input"
                      value={activeLib?.name || ''}
                      onChange={(e) => updateActiveLib({ name: e.target.value })}
                      placeholder={tx('例如：DeepSeek 推理 / TokenDance 日常', 'e.g. DeepSeek Reasoning / Fast Chat')}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('模型平台', 'Provider')}</label>
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('选择模型平台', 'Select Provider')}
                      value={provider}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const preset = getLLMPresets().find((x) => x.id === nextId);
                        if (preset && nextId !== 'custom') {
                          updateActiveLib({
                            provider: nextId,
                            base_url: preset.url,
                            model: preset.model,
                            models: preset.models.map((id) => ({ id, owned_by: preset.name, capabilities: [] })),
                          });
                          setCustomModelInput(false);
                        } else {
                          updateActiveLib({ provider: nextId });
                          setCustomModelInput(true);
                        }
                        setModelsList([]);
                        setShowModelMenu(false);
                      }}
                    >
                      {getLLMPresets().map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </CustomSelect>
                  </div>
                </div>

                {(() => {
                  const baseLibModels = getModelsForProfile(activeLib);
                  const mergedMap = new Map<string, LLMModelInfo>();
                  for (const m of displayModels) mergedMap.set(m.id, m);
                  for (const lm of baseLibModels) {
                    if (!mergedMap.has(lm.id)) mergedMap.set(lm.id, lm);
                  }
                  const combinedModels = Array.from(mergedMap.values());
                  const isListedModel = combinedModels.some((m) => m.id === model);
                  const showCustomBox = customModelInput || provider === 'custom' || (!!model && !isListedModel);

                  return (
                    <div className="form-grid-2">
                      <div>
                        <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Base URL</label>
                        <input
                          className="input mono"
                          value={baseUrl}
                          placeholder="https://api.example.com/v1"
                          onChange={(e) => updateActiveLib({ base_url: e.target.value })}
                        />
                      </div>
                      <div style={{ position: 'relative' }}>
                        <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('默认模型', 'Default Model')}</label>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <CustomSelect
                            className="select mono"
                            style={{ flex: 1, minWidth: 0 }}
                            sheetTitle={tx('选择默认模型', 'Select Default Model')}
                            value={showCustomBox || !isListedModel ? '__custom__' : model}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__custom__') {
                                setCustomModelInput(true);
                              } else {
                                setCustomModelInput(false);
                                updateActiveLib({ model: val });
                              }
                            }}
                          >
                            {combinedModels.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.id}{m.capabilities && m.capabilities.length > 0 ? ` (${m.capabilities.join(' · ')})` : ''}
                              </option>
                            ))}
                            <option value="__custom__">{tx('+ 自定义输入模型 ID...', '+ Custom model ID...')}</option>
                          </CustomSelect>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={fetchingModels}
                            onClick={fetchModelsList}
                            title={tx('从当前 API 获取实时可用模型列表并保存进此模型库', 'Fetch model list from API')}
                          >
                            <RefreshCw size={13} className={fetchingModels ? 'spin' : ''} /> {fetchingModels ? tx('获取中', 'Fetching') : tx('拉取', 'Fetch')}
                          </button>
                        </div>
                        {showCustomBox && (
                          <input
                            className="input mono"
                            style={{ marginTop: 6 }}
                            value={model}
                            onChange={(e) => updateActiveLib({ model: e.target.value })}
                            placeholder={tx('输入自定义模型名称，如 gpt-5 / claude-sonnet-4-5', 'Custom model ID, e.g. gpt-5')}
                          />
                        )}
                        {showModelMenu && displayModels.length > 0 && (
                          <div className="model-dropdown">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 10px', borderBottom: '1px solid var(--border)', fontSize: 11, color: 'var(--text-faint)' }}>
                              <span>{tx('已从接口获取 {{count}} 个模型', '{{count}} models fetched from endpoint', { count: displayModels.length })}</span>
                              <button type="button" className="btn btn-sm" style={{ padding: '1px 6px', fontSize: 11 }} onClick={() => setShowModelMenu(false)}>
                                {tx('收起', 'Collapse')}
                              </button>
                            </div>
                            {displayModels.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                className={`model-option ${model === m.id ? 'active' : ''}`}
                                onClick={() => {
                                  setCustomModelInput(false);
                                  updateActiveLib({ model: m.id });
                                  setShowModelMenu(false);
                                }}
                              >
                                <span className="mono" style={{ fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {m.id}
                                </span>
                                <span style={{ display: 'flex', gap: 4, flexShrink: 0, flexWrap: 'wrap' }}>
                                  {(m.capabilities || []).map((cap) => (
                                    <span key={cap} className={`badge ${CAP_STYLE[cap] || ''}`} style={{ fontSize: 10, padding: '1px 6px' }}>
                                      {cap}
                                    </span>
                                  ))}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div className="form-grid-2">
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>API Key</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        className="input mono"
                        type="password"
                        value={apiKey}
                        onChange={(e) =>
                          updateActiveLib({
                            api_key: e.target.value,
                            clear_api_key: false,
                            api_key_set: Boolean(e.target.value.trim()),
                          })
                        }
                        placeholder={hadAccountKey ? tx('已安全加密存储（输入新 Key 覆盖或右侧清除）', 'Encrypted & stored (enter new Key or Clear on right)') : 'sk-...'}
                      />
                      {hadAccountKey && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          title={tx('清除已保存的 API Key', 'Clear saved API Key')}
                          onClick={() =>
                            updateActiveLib({
                              api_key: '',
                              api_key_masked: '',
                              api_key_set: false,
                              clear_api_key: true,
                            })
                          }
                        >
                          {tx('清除', 'Clear')}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="form-grid-2" style={{ gap: 8 }}>
                    <div>
                      <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('默认思考等级', 'Default Thinking')}</label>
                      <CustomSelect
                        className="select"
                        sheetTitle={tx('选择默认思考等级', 'Thinking Level')}
                        value={activeLib?.thinking_level || 'auto'}
                        onChange={(e) =>
                          updateActiveLib({ thinking_level: normalizeThinkingLevel(e.target.value) as ThinkingLevel })
                        }
                      >
                        {getThinkingLevelOptions().map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </CustomSelect>
                    </div>
                    <div>
                      <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('新对话默认写入策略', 'Default Write Policy')}</label>
                      <CustomSelect className="select" sheetTitle={tx('选择新对话默认写入策略', 'Default Write Policy')} value={defaultPolicy} onChange={(e) => setDefaultPolicy(e.target.value)}>
                        <option value="ask_always">{tx('每次确认', 'Ask Every Time')}</option>
                        <option value="ask_modify">{tx('仅新建自动允许', 'Auto-Allow New Only')}</option>
                        <option value="session_auto">{tx('会话自动允许', 'Auto-Allow Session')}</option>
                      </CustomSelect>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '8px 10px', borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', marginTop: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
                    <Wallet size={14} color="var(--accent)" />
                    <span style={{ fontWeight: 600 }}>{tx('接口余额', 'API Balance')}</span>
                    {(() => {
                      const bal = activeLib ? balanceByLib[activeLib.id] : undefined;
                      if (!bal) {
                        return <span style={{ color: 'var(--text-faint)' }}>{tx('点击右侧查询当前 Key 剩余额度', 'Query remaining balance for active key')}</span>;
                      }
                      if (!bal.supported) {
                        return <span style={{ color: 'var(--text-muted)' }}>{bal.message || tx('平台未提供余额接口', 'Balance API unavailable')}</span>;
                      }
                      return (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="badge badge-ok mono" style={{ fontSize: 11.5 }}>
                            {bal.currency ? `${bal.currency} ` : ''}{bal.total ?? '—'}
                          </span>
                          {(bal.topped_up || bal.granted || bal.used) && (
                            <span className="mono" style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                              {bal.topped_up ? tx(`充值 ${bal.topped_up}`, `Top-up ${bal.topped_up}`) : ''}
                              {bal.topped_up && bal.granted ? ' · ' : ''}
                              {bal.granted ? tx(`赠送 ${bal.granted}`, `Granted ${bal.granted}`) : ''}
                              {bal.used ? tx(` · 已用 ${bal.used}`, ` · Used ${bal.used}`) : ''}
                            </span>
                          )}
                        </span>
                      );
                    })()}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={checkingBalance}
                    onClick={() => void checkActiveLibBalance()}
                  >
                    <RefreshCw size={12} className={checkingBalance ? 'spin' : ''} /> {checkingBalance ? tx('查询中…', 'Checking…') : tx('查询余额', 'Check Balance')}
                  </button>
                </div>
              </div>

              {cloudUser && !hadAccountKey && guestFallback?.api_key && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '6px 10px', borderRadius: 8, background: 'var(--bg-elevated)', border: '1px solid var(--border)', fontSize: 12 }}>
                  <span style={{ color: 'var(--text-muted)' }}>{tx('检测到当前设备存在本地访客 API 配置，可直接载入当前模型库并同步至账号', 'Found local guest API config on this device. Load into this library & sync to account?')}</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      updateActiveLib({
                        ...(guestFallback.provider ? { provider: normalizeProviderId(guestFallback.provider) } : {}),
                        ...(guestFallback.base_url ? { base_url: guestFallback.base_url } : {}),
                        ...(guestFallback.model ? { model: guestFallback.model } : {}),
                        ...(guestFallback.api_key ? { api_key: guestFallback.api_key, api_key_set: true, clear_api_key: false } : {}),
                      });
                      dialog.toast(tx('已载入本机配置，请点击「保存」完成云端同步', 'Local config loaded. Click Save to sync to cloud.'), 'info');
                    }}
                  >
                    {tx('载入本地配置', 'Load Local Config')}
                  </button>
                </div>
              )}
            </div>

            <div
              className={`msg-bubble${cardMatchesSearch('模型配置与模型库 models', '功能专属 模型 分配 右键 AI 润色 解释 翻译 注音 阅读 学习时间 测验 教学 协作 识图 思考等级') ? '' : ' is-search-hidden'}`}
              style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}
            >
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{tx('功能专属模型分配', 'Per-Feature Model Routing')}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  {tx('针对右键菜单、后台评估等不便临时选型的功能指定专属模型库、模型与思考等级；交互对话框则以此处作为初始默认', 'Assign dedicated model profiles to background actions and context menus; interactive dialogs use these as defaults.')}
                </div>
              </div>
              <div className="feature-model-routes-list">
                {getVisibleFeatureModelSpecs().map((spec) => {
                  const curVal = featureModels[spec.key] || {};
                  return (
                    <div key={spec.key} className="feature-model-route-row">
                      <div className="feature-model-route-info">
                        <div style={{ fontSize: 12.5, fontWeight: 600 }}>{spec.title}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{spec.description}</div>
                      </div>
                      <ModelRoutePicker
                        ownerKey={uid || 'guest'}
                        libraries={modelLibrary}
                        value={curVal}
                        allowInherit
                        onChange={(next) =>
                          setFeatureModels((prev) => ({
                            ...prev,
                            [spec.key]: next,
                          }))
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section
            ref={(el) => {
              sectionRefs.current.assistant = el;
            }}
            data-sec="assistant"
            className={`settings-anchor-section${sectionMatchesSearch('assistant') ? '' : ' is-search-hidden'}`}
          >
            <div className="settings-section-heading">
              <Sparkles size={14} color="var(--accent)" /> <span>{t('settings.assistant.heading')}</span>
            </div>
            <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontWeight: 600, fontSize: 13 }}>{t('settings.assistant.rulesLabel')}</span>
                <textarea
                  className="textarea"
                  rows={4}
                  value={globalPrompt}
                  onChange={(e) => setGlobalPrompt(e.target.value)}
                  placeholder={t('settings.assistant.rulesPlaceholder')}
                />
              </label>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingTop: 4 }}>
                <span style={{ fontWeight: 600, fontSize: 13 }}>{t('settings.assistant.skillsLabel')}</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-sm" onClick={() => skillFileInputRef.current?.click()}>
                    <FileUp size={13} /> {t('settings.assistant.importSkill')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      setSkillForm({ name: '', command: '', description: '', prompt: '' });
                      setNewSkillOpen(true);
                    }}
                  >
                    <Plus size={13} /> {t('settings.assistant.addSkill')}
                  </button>
                  <input
                    ref={skillFileInputRef}
                    type="file"
                    multiple
                    accept=".md,.markdown,.json,.txt"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      void handleImportSkillFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              {newSkillOpen && (
                <div style={{ padding: 10, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg-base)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      className="input"
                      style={{ flex: 1, minWidth: 140 }}
                      placeholder={tx('技能名称（如：论文精读）', 'Skill name (e.g. Paper Reader)')}
                      value={skillForm.name}
                      onChange={(e) => setSkillForm((p) => ({ ...p, name: e.target.value }))}
                    />
                    <input
                      className="input mono"
                      style={{ flex: 1, minWidth: 120 }}
                      placeholder={tx('斜杠指令（如：paper）', 'Slash command (e.g. paper)')}
                      value={skillForm.command}
                      onChange={(e) => setSkillForm((p) => ({ ...p, command: e.target.value }))}
                    />
                  </div>
                  <input
                    className="input"
                    placeholder={tx('简短描述', 'Short description')}
                    value={skillForm.description}
                    onChange={(e) => setSkillForm((p) => ({ ...p, description: e.target.value }))}
                  />
                  <textarea
                    className="textarea"
                    rows={4}
                    placeholder={tx('技能指令正文（SKILL.md Markdown 正文）...', 'Skill instruction Markdown body (SKILL.md)...')}
                    value={skillForm.prompt}
                    onChange={(e) => setSkillForm((p) => ({ ...p, prompt: e.target.value }))}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                    <button type="button" className="btn btn-sm" onClick={() => setNewSkillOpen(false)}>{tx('取消', 'Cancel')}</button>
                    <button type="button" className="btn btn-sm btn-primary" onClick={handleSaveSkillForm}>{tx('确认添加', 'Add Skill')}</button>
                  </div>
                </div>
              )}

              {skills.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('settings.assistant.noSkills')}</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {skills.map((sk) => (
                    <div
                      key={sk.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 10px',
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        background: 'var(--bg-base)',
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 13 }}>{sk.name}</strong>
                          <span className="badge mono">/{sk.command}</span>
                        </div>
                        {sk.description && (
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{sk.description}</div>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        <input
                          type="checkbox"
                          checked={sk.enabled}
                          title={sk.enabled ? tx('已启用', 'Enabled') : tx('已禁用', 'Disabled')}
                          onChange={(e) =>
                            setSkills((prev) => prev.map((x) => (x.id === sk.id ? { ...x, enabled: e.target.checked } : x)))
                          }
                        />
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            setSkillForm({
                              id: sk.id,
                              name: sk.name,
                              command: sk.command,
                              description: sk.description,
                              prompt: sk.prompt,
                            });
                            setNewSkillOpen(true);
                          }}
                        >
                          {tx('编辑', 'Edit')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => setSkills((prev) => prev.filter((x) => x.id !== sk.id))}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section
            ref={(el) => {
              sectionRefs.current.archive = el;
            }}
            data-sec="archive"
            className={`settings-anchor-section${sectionMatchesSearch('archive') ? '' : ' is-search-hidden'}`}
          >
            <div className="settings-section-heading">
              <Archive size={14} color="var(--accent)" /> <span>{t('settings.archive.heading')}</span>
            </div>
            <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>{t('settings.archive.desc')}</div>
              <label className="settings-toggle-row">
                <span style={{ fontSize: 13, fontWeight: 500 }}>{t('settings.archive.allowSearch')}</span>
                <input
                  type="checkbox"
                  checked={archivePolicy.allow_search}
                  onChange={(e) => setArchivePolicy((p) => ({ ...p, allow_search: e.target.checked }))}
                />
              </label>
              <label className="settings-toggle-row">
                <span style={{ fontSize: 13, fontWeight: 500 }}>{t('settings.archive.allowReference')}</span>
                <input
                  type="checkbox"
                  checked={archivePolicy.allow_reference}
                  onChange={(e) => setArchivePolicy((p) => ({ ...p, allow_reference: e.target.checked }))}
                />
              </label>
              <label className="settings-toggle-row">
                <span style={{ fontSize: 13, fontWeight: 500 }}>{t('settings.archive.allowReadEdit')}</span>
                <input
                  type="checkbox"
                  checked={archivePolicy.allow_read_edit}
                  onChange={(e) => setArchivePolicy((p) => ({ ...p, allow_read_edit: e.target.checked }))}
                />
              </label>
              <label className="settings-toggle-row">
                <span style={{ fontSize: 13, fontWeight: 500 }}>{t('settings.archive.allowTools')}</span>
                <input
                  type="checkbox"
                  checked={archivePolicy.allow_tools}
                  onChange={(e) => setArchivePolicy((p) => ({ ...p, allow_tools: e.target.checked }))}
                />
              </label>
            </div>
          </section>

          <section
            ref={(el) => {
              sectionRefs.current.linguistics = el;
            }}
            data-sec="linguistics"
            className={`settings-anchor-section${sectionMatchesSearch('linguistics') ? '' : ' is-search-hidden'}`}
          >
            <div className="settings-section-heading">
              <Languages size={14} color="var(--accent)" /> <span>{tx('翻译与标音', 'Translation & Phonetics')}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <strong>{tx('文档翻译配置', 'Document Translation')}</strong>
                <div className="form-grid-2">
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('默认翻译引擎', 'Translation Engine')}</label>
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('选择默认翻译引擎', 'Translation Engine')}
                      value={lingPrefs.translate_mode}
                      onChange={(e) => setLingPrefs((p) => ({ ...p, translate_mode: e.target.value as TranslateEngineMode }))}
                    >
                      <option value="free">{tx('传统机翻（默认，免费无额度消耗）', 'Free MT (Default, zero quota)')}</option>
                      <option value="ai">{tx('AI 翻译（使用当前配置大模型）', 'AI Translation (Configured LLM)')}</option>
                    </CustomSelect>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('机翻接口渠道', 'Free MT Provider')}</label>
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('选择机翻接口渠道', 'MT Provider')}
                      value={lingPrefs.translate_free_provider}
                      onChange={(e) => setLingPrefs((p) => ({ ...p, translate_free_provider: e.target.value as FreeTranslateProvider }))}
                    >
                      <option value="auto">{tx('智能切换（Google 优先 · MyMemory 备援）', 'Auto (Google first · MyMemory fallback)')}</option>
                      <option value="google">{tx('Google 免费翻译', 'Google Translate')}</option>
                      <option value="mymemory">{tx('MyMemory 免费翻译', 'MyMemory Translate')}</option>
                    </CustomSelect>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('翻译结果呈现方式', 'Display Mode')}</label>
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('选择翻译结果呈现方式', 'Translation Display')}
                      value={lingPrefs.translate_display}
                      onChange={(e) => setLingPrefs((p) => ({ ...p, translate_display: e.target.value as LinguisticsDisplayMode }))}
                    >
                      <option value="bubble">{tx('提示型气泡（不修改原文，单独浮窗展示）', 'Floating Bubble (Non-destructive)')}</option>
                      <option value="bilingual">{tx('对照文本（逐行原文 + 译文双语排版）', 'Bilingual Side-by-Side')}</option>
                      <option value="replace">{tx('直接覆盖（用译文直接替换原文本）', 'Replace Source Text')}</option>
                    </CustomSelect>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('目标语言', 'Target Language')}</label>
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('选择默认翻译目标语言', 'Target Language')}
                      value={lingPrefs.translate_target_lang}
                      onChange={(e) => setLingPrefs((p) => ({ ...p, translate_target_lang: e.target.value }))}
                    >
                      <option value="auto">{tx('自动互译（中文→英文 / 外文→简体中文）', 'Auto (ZH ↔ EN)')}</option>
                      <option value="zh-CN">简体中文</option>
                      <option value="en">English</option>
                      <option value="ja">日本語</option>
                      <option value="fr">Français</option>
                      <option value="de">Deutsch</option>
                    </CustomSelect>
                  </div>
                </div>
              </div>

              <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <strong>{tx('中文拼音与外文音标配置', 'Pinyin & IPA Phonetics')}</strong>
                <div className="form-grid-2">
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('标音结果呈现方式', 'Phonetic Display')}</label>
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('选择标音呈现方式', 'Phonetic Display')}
                      value={lingPrefs.phonetic_display}
                      onChange={(e) => setLingPrefs((p) => ({ ...p, phonetic_display: e.target.value as LinguisticsDisplayMode }))}
                    >
                      <option value="bubble">{tx('提示型气泡（词上注音卡片，不改原文）', 'Ruby Card Bubble')}</option>
                      <option value="bilingual">{tx('对照文本（一行原文 + 一行注音/音标）', 'Interlinear Bilingual')}</option>
                      <option value="replace">{tx('直接覆盖（直接转为拼音/音标文本）', 'Replace with Phonetics')}</option>
                    </CustomSelect>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('汉语拼音声调样式', 'Pinyin Tone Style')}</label>
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('选择汉语拼音声调样式', 'Pinyin Tone Style')}
                      value={lingPrefs.phonetic_cn_style}
                      onChange={(e) => setLingPrefs((p) => ({ ...p, phonetic_cn_style: e.target.value as PinyinToneStyle }))}
                    >
                      <option value="symbol">{tx('带调号字母（例：zhī míng）', 'Tone Marks (zhī míng)')}</option>
                      <option value="tone_num">{tx('数字声调（例：zhi1 ming2）', 'Tone Numbers (zhi1 ming2)')}</option>
                      <option value="plain">{tx('无声调（例：zhi ming）', 'Plain (zhi ming)')}</option>
                    </CustomSelect>
                  </div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={lingPrefs.phonetic_en_oov_ai}
                    onChange={(e) => setLingPrefs((p) => ({ ...p, phonetic_en_oov_ai: e.target.checked }))}
                  />
                  {tx('生僻外文专有名词离线词库未收录时，自动使用在线词典 / AI 补全国际音标（IPA）', 'Auto-query online dictionary / AI for out-of-vocabulary IPA phonetics')}
                </label>
              </div>
            </div>
          </section>

          <section
            ref={(el) => {
              sectionRefs.current.speech = el;
            }}
            data-sec="speech"
            className={`settings-anchor-section${sectionMatchesSearch('speech') ? '' : ' is-search-hidden'}`}
          >
            <div className="settings-section-heading">
              <Volume2 size={14} color="var(--accent)" /> <span>{tx('朗读配置', 'Read Aloud & Speech')}</span>
            </div>
            <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <strong>{tx('朗读引擎与音色参数', 'Speech Engine & Voice')}</strong>
              <div className="form-grid-2">
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('朗读合成引擎', 'TTS Engine')}</label>
                  <CustomSelect
                    className="select"
                    sheetTitle={tx('选择朗读合成引擎', 'TTS Engine')}
                    value={lingPrefs.tts_engine}
                    onChange={(e) => setLingPrefs((p) => ({ ...p, tts_engine: e.target.value as TTSEngineMode }))}
                  >
                    <option value="system">{tx('系统原生语音引擎（免费 · 跨端即时响应）', 'System Native TTS (Free · Instant)')}</option>
                    <option value="ai">{tx('云端 AI 拟真语音（OpenAI /audio/speech，无支持时自动降级）', 'Cloud AI Neural TTS (with automatic fallback)')}</option>
                  </CustomSelect>
                </div>
                {lingPrefs.tts_engine === 'ai' ? (
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('AI 音色选择', 'AI Voice')}</label>
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('选择 AI 音色', 'Select AI Voice')}
                      value={lingPrefs.tts_ai_voice}
                      onChange={(e) => setLingPrefs((p) => ({ ...p, tts_ai_voice: e.target.value }))}
                    >
                      <option value="alloy">alloy ({tx('均衡清晰', 'Balanced')})</option>
                      <option value="nova">nova ({tx('明亮自然', 'Bright & Natural')})</option>
                      <option value="shimmer">shimmer ({tx('柔和温润', 'Soft & Warm')})</option>
                      <option value="echo">echo ({tx('沉稳磁性', 'Steady')})</option>
                      <option value="onyx">onyx ({tx('低沉播音', 'Deep')})</option>
                      <option value="fable">fable ({tx('叙事表达', 'Narrative')})</option>
                    </CustomSelect>
                  </div>
                ) : (
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('系统朗读发音人', 'System TTS Voice')}</label>
                    <CustomSelect
                      className="select"
                      sheetTitle={tx('选择系统朗读发音人', 'Select System Voice')}
                      value={lingPrefs.tts_voice}
                      onChange={(e) => setLingPrefs((p) => ({ ...p, tts_voice: e.target.value }))}
                    >
                      <option value="">{tx('自动匹配文本语言（推荐）', 'Auto-match text language (Recommended)')}</option>
                      {sysVoices.map((v) => (
                        <option key={`${v.voiceURI}_${v.name}`} value={v.name}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </CustomSelect>
                  </div>
                )}
              </div>

              <div className="form-grid-2">
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span>{tx('语速倍率', 'Playback Speed')}</span>
                    <span className="mono">{lingPrefs.tts_rate.toFixed(2)}x</span>
                  </label>
                  <input
                    type="range"
                    min="0.6"
                    max="2.0"
                    step="0.05"
                    value={lingPrefs.tts_rate}
                    onChange={(e) => setLingPrefs((p) => ({ ...p, tts_rate: Number(e.target.value) }))}
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span>{tx('音调高低（系统语音）', 'Voice Pitch (System TTS)')}</span>
                    <span className="mono">{lingPrefs.tts_pitch.toFixed(2)}</span>
                  </label>
                  <input
                    type="range"
                    min="0.6"
                    max="1.5"
                    step="0.05"
                    value={lingPrefs.tts_pitch}
                    onChange={(e) => setLingPrefs((p) => ({ ...p, tts_pitch: Number(e.target.value) }))}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={lingPrefs.tts_skip_code}
                  onChange={(e) => setLingPrefs((p) => ({ ...p, tts_skip_code: e.target.checked }))}
                />
                {tx('朗读时自动跳过 Markdown 代码块、原始链接 URL 与 LaTeX 公式源码', 'Skip code blocks, raw URLs, and LaTeX source when reading aloud')}
              </label>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    void ttsPlayer
                      .speak('知明 Logos 智能工作台朗读试听，Read aloud voice check.', lingPrefs, tx('朗读试听', 'Voice Check'))
                      .catch((e: any) => dialog.toast(e?.message || tx('试听失败', 'Voice test failed'), 'error'));
                  }}
                >
                  <Play size={13} /> {tx('试听当前效果', 'Test Voice')}
                </button>
                <button type="button" className="btn btn-sm" onClick={() => ttsPlayer.stop()}>
                  <Square size={12} /> {tx('停止试听', 'Stop')}
                </button>
              </div>
            </div>
          </section>

          <section
            ref={(el) => {
              sectionRefs.current.search = el;
            }}
            data-sec="search"
            className={`settings-anchor-section${sectionMatchesSearch('search') ? '' : ' is-search-hidden'}`}
          >
            <div className="settings-section-heading">
              <Globe size={14} color="var(--accent)" /> <span>{tx('聚合搜索引擎', 'MetaSearch Engines')}</span>
            </div>
            <MetaSearchSettingsSection msPrefs={msPrefs} setMsPrefs={setMsPrefs} />
          </section>

          {!IS_PORTABLE_EDITION && (
          <section
            ref={(el) => {
              sectionRefs.current.notifications = el;
            }}
            data-sec="notifications"
            className={`settings-anchor-section${sectionMatchesSearch('notifications') ? '' : ' is-search-hidden'}`}
          >
            <div className="settings-section-heading">
              <Bell size={14} color="var(--accent)" /> <span>{tx('通知与后台', 'Notifications & Background')}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <strong>{tx('实时消息与任务通知', 'Real-Time Alerts')}</strong>
                <label className="settings-toggle-row">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{tx('启用 Logos 实时通知', 'Enable Notifications')}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('关闭后将不再主动弹出系统或桌面横幅通知', 'Disable system notification popups when turned off')}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifyPrefs.enabled}
                    onChange={(e) => setNotifyPrefs((p) => ({ ...p, enabled: e.target.checked }))}
                  />
                </label>

                <label className="settings-toggle-row">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{tx('Logos 助手对话完成提醒', 'Assistant Completion Alerts')}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('耗时生成、工具执行或长任务完成时立即通知（仅后台运行时提示）', 'Notify when background assistant runs finish')}</div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!notifyPrefs.enabled}
                    checked={notifyPrefs.enabled && notifyPrefs.assistant_done}
                    onChange={(e) => setNotifyPrefs((p) => ({ ...p, assistant_done: e.target.checked }))}
                  />
                </label>

                <label className="settings-toggle-row">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{tx('好友消息与好友申请提醒', 'Friend Messages & Requests')}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('好友或好友 AI 助手发送新消息时实时推送提醒', 'Alert when friends send messages or requests')}</div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!notifyPrefs.enabled}
                    checked={notifyPrefs.enabled && notifyPrefs.friend_messages}
                    onChange={(e) => setNotifyPrefs((p) => ({ ...p, friend_messages: e.target.checked }))}
                  />
                </label>
              </div>

              <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <strong>{tx('后台运行与系统权限', 'Background Service & Permissions')}</strong>
                <label className="settings-toggle-row">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{tx('关闭或切换后保持后台运行', 'Keep Running in Background')}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {window.go?.main?.App
                        ? tx('Windows 桌面端：关闭窗口时隐藏至右下角系统托盘，持续收取服务端通知', 'Desktop: minimize to system tray on window close')
                        : window.LogosAndroidBridge
                          ? tx('Android 移动端：保持后台前台服务连接，切到桌面或息屏也能及时通知', 'Android: stay connected via foreground service')
                          : tx('网页端：标签页处于后台时通过浏览器通知通道持续提示', 'Web: notify via browser notifications in background tabs')}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifyPrefs.background_run}
                    onChange={(e) => setNotifyPrefs((p) => ({ ...p, background_run: e.target.checked }))}
                  />
                </label>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  {window.LogosAndroidBridge?.requestNotificationPermission ? (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        window.LogosAndroidBridge?.requestNotificationPermission?.();
                        dialog.toast('已发起 Android 系统通知权限检查', 'info');
                      }}
                    >
                      {tx('检查 Android 通知权限', 'Check Android Notification Permission')}
                    </button>
                  ) : !window.go?.main?.App && typeof Notification !== 'undefined' && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={async () => {
                        const perm = await Notification.requestPermission();
                        setWebPerm(perm);
                        dialog.toast(perm === 'granted' ? tx('已授权浏览器通知', 'Browser notifications allowed') : tx('未获得浏览器通知权限', 'Browser notification permission denied'), perm === 'granted' ? 'success' : 'warn');
                      }}
                    >
                      {webPerm === 'granted' ? tx('浏览器通知已授权', 'Browser Notifications Allowed') : tx('请求浏览器系统通知权限', 'Request Notification Permission')}
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      const title = tx('知明 Logos 通知测试', 'Logos Notification Test');
                      const body = tx('实时通知与后台消息通道工作正常。', 'Real-time and background notification channels are working.');
                      if (window.go?.main?.App?.SendDesktopNotification) {
                        void window.go.main.App.SendDesktopNotification(title, body);
                        dialog.toast(tx('已发送 Windows 桌面通知测试', 'Windows desktop test notification sent'), 'success');
                        return;
                      }
                      if (window.LogosAndroidBridge?.showNativeNotification) {
                        window.LogosAndroidBridge.showNativeNotification(title, body, 'system', '');
                        dialog.toast(tx('已发送 Android 通知测试', 'Android test notification sent'), 'success');
                        return;
                      }
                      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                        new Notification(title, { body });
                      }
                      dialog.toast(`${title}：${body}`, 'success');
                    }}
                  >
                    <Bell size={13} /> {tx('发送测试通知', 'Send Test Notification')}
                  </button>
                </div>
              </div>
            </div>
          </section>
          )}

          <section
            ref={(el) => {
              sectionRefs.current.about = el;
            }}
            data-sec="about"
            className={`settings-anchor-section${sectionMatchesSearch('about') ? '' : ' is-search-hidden'}`}
          >
            <div className="settings-section-heading">
              <Info size={14} color="var(--accent)" /> <span>{t('settings.tab.about')}</span>
            </div>
            <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingBottom: 8, borderBottom: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Sparkles size={15} color="var(--accent)" />
                    <strong>
                      {IS_PORTABLE_EDITION ? `${t('settings.about.introTitle')} · ${t('app.portableBadge')}` : t('settings.about.introTitle')}
                    </strong>
                    <span className="badge mono">v{CLIENT_APP_VERSION}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <a
                      className="btn btn-sm"
                      href="https://github.com/liveldy/Logos"
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Github size={13} /> GitHub
                    </a>
                    {!isWebCloudOnlyClient() && (
                      <button type="button" className="btn btn-sm" disabled={checkingUpdate} onClick={handleCheckUpdate}>
                        <RefreshCw size={13} className={checkingUpdate ? 'spin' : ''} />{' '}
                        {checkingUpdate ? t('settings.about.checking') : t('settings.about.checkUpdate')}
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.55 }}>
                  {t('settings.about.introBody')}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                  <span>
                    {t('settings.about.devLabel')}
                    <strong style={{ color: 'var(--text)' }}>{t('settings.about.devValue')}</strong>
                  </span>
                  <span>
                    {t('settings.about.upstreamLabel')}
                    <a href="https://holos.lmliheng.work" target="_blank" rel="noreferrer" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                      {t('settings.about.upstreamValue')}
                    </a>
                  </span>
                </div>
              </div>

              {!isWebCloudOnlyClient() && updateInfo && (
                <div style={{ fontSize: 12.5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <span>
                      {tx('服务端最新版本：', 'Latest Server Version: ')}<strong className="mono">v{compareUpdateTargetVer}</strong>
                      {hasNewerVersion ? (
                        <span className="badge" style={{ marginLeft: 8, borderColor: 'var(--accent)', color: 'var(--accent)' }}>{tx('有新版本', 'Update Available')}</span>
                      ) : (
                        <span className="badge badge-ok" style={{ marginLeft: 8 }}>{tx('已是最新', 'Up to Date')}</span>
                      )}
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {hasNewerVersion && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={downloadingUpdate}
                          onClick={triggerDownloadUpdate}
                        >
                          <Download size={13} /> {downloadingUpdate ? t('settings.about.downloading') : t('settings.about.updateNow')}
                        </button>
                      )}
                      <a className="btn btn-sm" href={updateInfo.github_releases_url} target="_blank" rel="noreferrer">
                        {t('settings.about.releases')}
                      </a>
                    </div>
                  </div>
                  {downloadProgress && (
                    <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-elevated)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                        <span className="mono">{downloadProgress.filename}</span>
                        <span>
                          {downloadProgress.percent}%
                          {downloadProgress.total > 0
                            ? ` (${(downloadProgress.received / 1048576).toFixed(1)} / ${(downloadProgress.total / 1048576).toFixed(1)} MB)`
                            : downloadProgress.received > 0
                              ? ` (${(downloadProgress.received / 1048576).toFixed(1)} MB)`
                              : ''}
                        </span>
                      </div>
                      <div className="reading-info-progress-track">
                        <div className="reading-info-progress-fill" style={{ width: `${downloadProgress.percent}%` }} />
                      </div>
                    </div>
                  )}
                  {updateInfo.changelog && (
                    <div style={{ marginTop: 8, color: 'var(--text-muted)', whiteSpace: 'pre-line', lineHeight: 1.55 }}>
                      {updateInfo.changelog}
                    </div>
                  )}
                </div>
              )}
              {updateCacheDir && (
                <div style={{ fontSize: 11.5, color: 'var(--text-faint)', wordBreak: 'break-all' }}>
                  {tx('更新包缓存目录（重启将自动清理已安装或过低版本安装包）：', 'Update cache folder (older installers auto-clean on startup): ')}
                  <span className="mono">{updateCacheDir}</span>
                </div>
              )}
            </div>
          </section>
        </div>
        </div>

        <div style={{ paddingTop: 10, borderTop: '1px solid var(--border)', marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <div style={{ fontSize: 12.5 }}>
            {err ? <span style={{ color: 'var(--danger)' }}>{err}</span> : <span style={{ color: 'var(--ok)' }}>{msg}</span>}
          </div>
          <button className="btn btn-primary" disabled={saving} onClick={saveConfig}>
            <Check size={15} /> {saving ? t('settings.saving') : t('settings.saveAll')}
          </button>
        </div>
      </div>
    </div>
  );
};
