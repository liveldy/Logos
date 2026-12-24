import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Cloud,
  Columns,
  Crown,
  Globe,
  HardDrive,
  MessageSquare,
  Moon,
  MoreVertical,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  ScanLine,
  Settings,
  ShieldAlert,
  Sun,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import logosIcon from './assets/logos.png';
import { beginGlobalLoading, endGlobalLoading, GlobalLoadingOverlay } from './components/GlobalLoadingOverlay';
import {
  detectUIDeviceProfile,
  extractAccountUIVisibility,
  loadLocalUIVisibility,
  saveLocalUIVisibility,
  UIVisibilityConfig,
} from './utils/uiVisibility';
import {
  api,
  clearHolosOAuthTx,
  CLIENT_APP_VERSION,
  compareSemver,
  ensureNativeToolboxPackages,
  getActiveAccountId,
  getAuthToken,
  getDefaultServerUrl,
  getLocalToolboxStatusMap,
  getSavedUserLLM,
  hasNativeToolboxCache,
  isAbortError,
  loadArchivePolicyPrefs,
  isMobileViewportOrDevice,
  loadFeatureModelRoutesPrefs,
  loadMetaSearchPrefs,
  loadModelLibraryPrefs,
  loadNotificationPrefs,
  loadReadingPrefs,
  loadUserLinguisticsPrefs,
  loadWorkbenchToolsPrefs,
  peekHolosOAuthTx,
  resolveArtifactUrl,
  saveLocalArchivePolicyPrefs,
  saveLocalAssistantGlobalPrompt,
  saveLocalAssistantSkills,
  saveLocalFeatureModelRoutesPrefs,
  saveLocalLinguisticsPrefs,
  saveLocalMetaSearchPrefs,
  saveLocalModelLibraryPrefs,
  saveLocalNotificationPrefs,
  saveLocalReadingPrefs,
  saveLocalWorkbenchToolsPrefs,
  saveUserLLM,
  setActiveAccountId,
  setAuthToken,
} from './api';
import { IS_PORTABLE_EDITION, storagePrefix } from './config/edition';
import { saveStoredLocale, useI18n } from './i18n';
import { parseLockError } from './services/localLock';
import { browserLocalStore, hasDesktopNativeVault, isWebCloudOnlyClient } from './services/localStore';
import {
  ArchivePolicy,
  Book,
  CloudUser,
  CloudUserSettings,
  Collection,
  DiagramReplaceSource,
  DocSummary,
  Document,
  FeatureModelKey,
  LocalToolboxPackageStatus,
  NotificationSettings,
  Proposal,
  ReadingPrefs,
  ServerMaintenanceStatus,
  ShareItem,
  ShareRefItem,
  ToolboxCatalogItem,
  ToolResult,
  ToolWorkbenchTab,
  UpdateManifest,
  UserNotification,
  WorkbenchToolsConfig,
} from './types';
import {
  deriveUnifiedDocMeta,
  groupAndOrderBookDocs,
  hasPlanDocSuffix,
  hasQuotesDocSuffix,
  hasResumeDocSuffix,
  hasSheetDocSuffix,
  isDocEffectivelyArchived,
  nextUntitledDocTitle,
} from './utils/bookUtils';
import { defaultPlanDocumentContent } from './utils/plannerModel';
import { createEmptyHandwritingDoc, serializeHandwritingDoc } from './utils/handwritingDocModel';
import { createEmptyQuotesDoc, serializeQuotesDoc } from './utils/quotesDocModel';
import { createEmptySheetDoc, serializeSheetDoc } from './utils/sheetDocModel';
import { buildPresetResumeDSL } from './utils/resumeModel';
import { replaceDiagramOrImageInMarkdown } from './utils/diagramModel';
import { inspectDataTransferEntries, isAllMarkdownDirectory, isMarkdownFilename } from './utils/folderDrop';
import { playRingtone, unlockRingtoneAudio } from './utils/ringtone';
import {
  appendLocalSchedulerLog,
  buildTaskFromPlanBindDetail,
  clearSchedulerStoppedFlag,
  computeLocalNextRunAt,
  isSchedulerStoppedByUser,
  loadLocalSchedulerTasks,
  removeLocalSchedulerTask,
  syncTasksToNativeHost,
  upsertLocalSchedulerTask,
} from './utils/schedulerLocal';
import { taskStatus } from './utils/taskStatus';
import { BottomStatusBar } from './components/BottomStatusBar';
import { StartupUpdateModal } from './components/StartupUpdateModal';
import {
  rememberPublishedShareLink,
  syncShareToLocalBook,
  syncShareToLocalCollection,
  syncShareToLocalDoc,
} from './utils/shareSync';
import {
  clearDocDraft,
  makeDocMemoryKey,
  pickInitialDoc,
  saveLastOpenedDoc,
} from './utils/kbPersistence';
import {
  DroppedMarkdownFile,
  KnowledgeEditorPane,
  KnowledgeSidebar,
  MdDropImportModal,
} from './components/KnowledgeBasePane';
import { SharedZonePane, ShareJumpTarget, SharePrefill, SharePublishModal } from './components/SharedZonePane';
import { ToolWorkbenchPane } from './components/ToolWorkbenchPane';
import { ChatAssistantPane } from './components/ChatAssistantPane';
import { ApprovalQueueModal } from './components/ApprovalQueuePanel';
import { MembershipModal } from './components/MembershipModal';
import { SettingsModal } from './components/SettingsModal';
import { AuthModal } from './components/AuthModal';
import { FriendsModal } from './components/FriendsModal';
import { NotificationCenterModal } from './components/NotificationCenterModal';
import { QrScanAction, QRScannerModal } from './components/QRScannerModal';
import { ResourceVaultPane } from './components/ResourceVaultPane';
import { TTSFloatingBar } from './components/LinguisticsOverlay';
import { GlobalIMEDock } from './components/GlobalIMEDock';
import { useDialog } from './components/DialogContext';
import { dispatchOpenFilePreview, FilePreviewProvider } from './components/FilePreviewModal';
import { DesktopFilePickerModal } from './components/DesktopFilePickerModal';
import { BystanderFloatingOverlay } from './components/BystanderFloatingOverlay';
import { installDesktopFileInputInterceptor } from './utils/desktopFilePicker';
import { WebPreviewProvider } from './components/WebPreviewModal';
import { PasswordModal, PasswordModalMode } from './components/PasswordModal';
import { ReadingInfoModal, ReadingInfoTarget } from './components/ReadingInfoModal';
import { pullReadingInsightsFromServer } from './utils/readingStore';
import { syncMemoryDecksWithServer } from './utils/memoryStore';
import { isResumeMarkdownDoc, validateStrictResumeDoc, wrapResumeDocument } from './utils/resumeModel';
import { QuizSourceMeta } from './components/QuizWorkbenchPanel';

function parseInitialShareId(): string {
  try {
    const sp = new URLSearchParams(window.location.search);
    const q = sp.get('share')?.trim();
    if (q) return q;
    const m = /^\/share\/([a-zA-Z0-9_-]+)/.exec(window.location.pathname);
    if (m && m[1]) return m[1];
  } catch {
    // ignore malformed location
  }
  return '';
}

function parseInitialAddFriendId(): string {
  try {
    const sp = new URLSearchParams(window.location.search);
    const q = (sp.get('add_friend') || sp.get('friend') || '').trim();
    if (q) return q;
    const m = /^\/add_friend\/([^/?#]+)/.exec(window.location.pathname);
    if (m && m[1]) return decodeURIComponent(m[1]);
  } catch {
    // ignore malformed location
  }
  return '';
}

function parseInitialTab(): 'kb' | 'resources' | 'tools' | 'share' {
  if (!IS_PORTABLE_EDITION && parseInitialShareId()) return 'share';
  try {
    const sp = new URLSearchParams(window.location.search);
    const tab = sp.get('tab')?.trim().toLowerCase();
    if (IS_PORTABLE_EDITION) {
      if (tab === 'tools' || tab === 'kb') return tab;
      return 'kb';
    }
    if (tab === 'share' || tab === 'tools' || tab === 'kb' || tab === 'resources') return tab;
  } catch {
    // ignore
  }
  return 'kb';
}

export const App: React.FC = () => {
  const dialog = useDialog();
  const { t, tx, setLang } = useI18n();
  const webCloudOnly = IS_PORTABLE_EDITION ? false : isWebCloudOnlyClient();
  const [initialShareId, setInitialShareId] = useState<string>(() => parseInitialShareId());
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('logos_theme') as 'dark' | 'light') || 'light';
  });
  const [centerMode, setCenterMode] = useState<'kb' | 'resources' | 'tools' | 'share'>(() => parseInitialTab());
  const [visitedPanes, setVisitedPanes] = useState<{ kb: boolean; resources: boolean; tools: boolean; share: boolean }>(() => {
    const init = parseInitialTab();
    return { kb: init === 'kb', resources: init === 'resources', tools: init === 'tools', share: init === 'share' };
  });
  const switchCenterMode = useCallback((next: 'kb' | 'resources' | 'tools' | 'share') => {
    setVisitedPanes((prev) => (prev[next] ? prev : { ...prev, [next]: true }));
    React.startTransition(() => {
      setCenterMode(next);
    });
  }, []);
  useEffect(() => {
    setVisitedPanes((prev) => (prev[centerMode] ? prev : { ...prev, [centerMode]: true }));
  }, [centerMode]);
  useEffect(() => {
    return installDesktopFileInputInterceptor();
  }, []);
  const [toolTab, setToolTab] = useState<ToolWorkbenchTab>('toolbox');
  const [mobilePane, setMobilePane] = useState<'sidebar' | 'center' | 'chat'>(() =>
    parseInitialTab() !== 'kb' ? 'center' : 'sidebar',
  );
  const [shareRefreshSignal, setShareRefreshSignal] = useState(0);
  const [quickSharePrefill, setQuickSharePrefill] = useState<SharePrefill | null>(null);
  const [myShares, setMyShares] = useState<ShareItem[]>([]);
  const [shareItemsById, setShareItemsById] = useState<Map<string, ShareItem>>(() => new Map());
  const [syncingBookId, setSyncingBookId] = useState('');
  const [syncingCollectionId, setSyncingCollectionId] = useState('');
  const [syncingDocShare, setSyncingDocShare] = useState(false);

  const [leftWidth, setLeftWidth] = useState<number>(() => Number(localStorage.getItem('logos_left_w') || 275));
  const [rightWidth, setRightWidth] = useState<number>(() => Number(localStorage.getItem('logos_right_w') || 390));
  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(() => localStorage.getItem(storagePrefix('logos_left_collapsed_v1')) === '1');
  const [rightCollapsed, setRightCollapsed] = useState<boolean>(() => localStorage.getItem(storagePrefix('logos_right_collapsed_v1')) === '1');

  const toggleLeftCollapsed = useCallback(() => {
    setLeftCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(storagePrefix('logos_left_collapsed_v1'), next ? '1' : '0');
      } catch {}
      return next;
    });
  }, []);

  const toggleRightCollapsed = useCallback(() => {
    setRightCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(storagePrefix('logos_right_collapsed_v1'), next ? '1' : '0');
      } catch {}
      return next;
    });
  }, []);

  const [collections, setCollections] = useState<Collection[]>([]);
  const collectionsRef = useRef<Collection[]>([]);
  useEffect(() => {
    collectionsRef.current = collections;
  }, [collections]);
  const [books, setBooks] = useState<Book[]>([]);
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeDoc, setActiveDoc] = useState<Document | null>(null);
  const [docRefs, setDocRefs] = useState<DocSummary[]>([]);
  const [shareRefs, setShareRefs] = useState<ShareRefItem[]>([]);

  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [showApprovals, setShowApprovals] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showMembership, setShowMembership] = useState(false);
  const [showFriends, setShowFriends] = useState<boolean>(() => Boolean(parseInitialAddFriendId()));
  const [friendModalInitAdd, setFriendModalInitAdd] = useState<string>(() => parseInitialAddFriendId());
  const [friendModalInitChat, setFriendModalInitChat] = useState('');
  const [pendingFriendCount, setPendingFriendCount] = useState(0);
  const [friendUnreadCount, setFriendUnreadCount] = useState(0);
  const [showScanner, setShowScanner] = useState(false);
  const [startupUpdate, setStartupUpdate] = useState<{ manifest: UpdateManifest; targetVersion: string } | null>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [topbarMoreOpen, setTopbarMoreOpen] = useState(false);
  const topbarMoreRef = useRef<HTMLDivElement>(null);
  const [notificationUnread, setNotificationUnread] = useState(0);

  useEffect(() => {
    if (!topbarMoreOpen) return;
    const onDown = (ev: MouseEvent) => {
      if (topbarMoreRef.current && !topbarMoreRef.current.contains(ev.target as Node)) {
        setTopbarMoreOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [topbarMoreOpen]);
  const [externalChatSessionId, setExternalChatSessionId] = useState<string | null>(null);
  const [workbenchTools, setWorkbenchTools] = useState<WorkbenchToolsConfig>(() =>
    loadWorkbenchToolsPrefs(null, getActiveAccountId()),
  );
  const [toolboxCatalog, setToolboxCatalog] = useState<ToolboxCatalogItem[]>([]);
  const [officialDocsShareId, setOfficialDocsShareId] = useState<string>('');
  const [shareJumpTarget, setShareJumpTarget] = useState<ShareJumpTarget | null>(null);
  const [localToolboxStatus, setLocalToolboxStatus] = useState<Record<string, LocalToolboxPackageStatus>>({});
  const [toolboxLoading, setToolboxLoading] = useState(false);
  const [notifyPrefs, setNotifyPrefs] = useState<NotificationSettings>(() =>
    loadNotificationPrefs(null, getActiveAccountId()),
  );
  const [archivePolicy, setArchivePolicy] = useState<ArchivePolicy>(() =>
    loadArchivePolicyPrefs(null, getActiveAccountId()),
  );
  const [readingPrefs, setReadingPrefs] = useState<ReadingPrefs>(() =>
    loadReadingPrefs(null, getActiveAccountId()),
  );
  const [immersiveActive, setImmersiveActive] = useState(false);
  const [immersiveExitSeq, setImmersiveExitSeq] = useState(0);
  const [readingStatusText, setReadingStatusText] = useState('');
  const immersiveGraceUntilRef = useRef<number>(0);
  const archivePolicyRef = useRef<ArchivePolicy>(archivePolicy);
  archivePolicyRef.current = archivePolicy;
  const notifyPrefsRef = useRef<NotificationSettings>(notifyPrefs);
  const seenNotifyIdsRef = useRef<Set<string>>(new Set());
  const [showAuth, setShowAuth] = useState(false);
  const [appBooting, setAppBooting] = useState(true);
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [syncedSplitPct, setSyncedSplitPct] = useState<number | undefined>(undefined);
  const uiDeviceProfile = detectUIDeviceProfile();
  const [uiVis, setUiVis] = useState<UIVisibilityConfig>(() => loadLocalUIVisibility('guest', detectUIDeviceProfile()));

  const [prefillTool, setPrefillTool] = useState<{
    toolId: string;
    input: Record<string, any>;
    output?: ToolResult;
    nonce?: number;
  } | null>(null);
  const [engineCaps, setEngineCaps] = useState<Record<string, boolean>>({});
  const [maintenance, setMaintenance] = useState<ServerMaintenanceStatus | null>(null);
  const [readingInfoTarget, setReadingInfoTarget] = useState<ReadingInfoTarget | null>(null);
  const [externalPrompt, setExternalPrompt] = useState<string | null>(null);
  const [externalPromptFeatureKey, setExternalPromptFeatureKey] = useState<FeatureModelKey | null>(null);
  const [connError, setConnError] = useState('');
  const [dropZoneHover, setDropZoneHover] = useState<'sidebar' | 'center' | null>(null);
  const [pendingMdDrop, setPendingMdDrop] = useState<DroppedMarkdownFile[] | null>(null);
  const [mdDropBusy, setMdDropBusy] = useState(false);
  const [kbPwdModal, setKbPwdModal] = useState<{
    open: boolean;
    mode: PasswordModalMode;
    targetType: 'collection' | 'doc' | 'book';
    targetId: string;
    title: string;
    storage: 'local' | 'cloud';
    hasExisting?: boolean;
    retry?: () => Promise<void> | void;
  } | null>(null);

  const dragDepthRef = useRef<{ sidebar: number; center: number }>({ sidebar: 0, center: 0 });
  const localSnapRef = useRef<Document[] | null>(null);
  const activeDocRef = useRef<Document | null>(null);
  activeDocRef.current = activeDoc;
  const booksRef = useRef<Book[]>([]);
  booksRef.current = books;
  const docsRef = useRef<DocSummary[]>([]);
  docsRef.current = docs;
  const searchQueryRef = useRef<string>('');
  searchQueryRef.current = searchQuery;
  const lastMaintStateRef = useRef<string>('normal');
  const cloudUserRef = useRef<CloudUser | null>(null);
  cloudUserRef.current = cloudUser;
  const searchMountedRef = useRef(false);
  const lastOwnerRef = useRef<string>('guest');
  const docCacheRef = useRef<Map<string, Document>>(new Map());
  const docSelectSeqRef = useRef(0);
  const docSelectAbortRef = useRef<AbortController | null>(null);
  const shareMetaAbortRef = useRef<AbortController | null>(null);

  const [immersiveGraceReady, setImmersiveGraceReady] = useState(0);
  void immersiveGraceReady;
  const [isMobileDevice, setIsMobileDevice] = useState<boolean>(() => isMobileViewportOrDevice());

  useEffect(() => {
    const syncViewportDevice = () => {
      setIsMobileDevice(isMobileViewportOrDevice());
    };
    window.addEventListener('resize', syncViewportDevice);
    window.addEventListener('orientationchange', syncViewportDevice);
    return () => {
      window.removeEventListener('resize', syncViewportDevice);
      window.removeEventListener('orientationchange', syncViewportDevice);
    };
  }, []);

  useEffect(() => {
    const onReadingPrefsChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<ReadingPrefs>).detail;
      if (detail && typeof detail.immersive_enabled === 'boolean') {
        setReadingPrefs(detail);
      } else {
        setReadingPrefs(loadReadingPrefs(null, cloudUserRef.current?.id || ''));
      }
    };
    window.addEventListener('logos-reading-prefs-changed', onReadingPrefsChanged);
    return () => window.removeEventListener('logos-reading-prefs-changed', onReadingPrefsChanged);
  }, []);

  useEffect(() => {
    if (cloudUser?.id && !IS_PORTABLE_EDITION) {
      void pullReadingInsightsFromServer(cloudUser.id);
      void syncMemoryDecksWithServer(cloudUser.id);
    }
  }, [cloudUser?.id]);

  useEffect(() => {
    if (activeDoc) {
      docCacheRef.current.set(`${activeDoc.storage || 'local'}:${activeDoc.id}`, activeDoc);
    }
  }, [activeDoc]);

  useEffect(() => {
    document.title = tx('Logos — 知识库 · 工作台 · 共享区', 'Logos — Library · Workbench · Shared');
  }, [tx]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('logos_theme', theme);
    window.LogosAndroidBridge?.setThemeMode?.(theme === 'dark');
  }, [theme]);

  useEffect(() => {
    if (centerMode !== 'kb' && mobilePane === 'sidebar') {
      setMobilePane('center');
    }
  }, [centerMode, mobilePane]);

  const applyAccountSettings = useCallback((u: CloudUser, us: CloudUserSettings) => {
    saveUserLLM(
      {
        provider: us.llm_provider,
        base_url: us.llm_base_url,
        model: us.llm_model,
        api_key_set: us.llm_api_key_set,
        api_key_masked: us.llm_api_key_masked,
        default_policy: us.default_policy,
      },
      u.id,
    );
    if (us.theme === 'dark' || us.theme === 'light') {
      setTheme(us.theme);
    }
    const lw = Number(us.prefs?.left_width);
    if (lw >= 200 && lw <= 480) {
      setLeftWidth(lw);
      localStorage.setItem('logos_left_w', String(Math.round(lw)));
    }
    const rw = Number(us.prefs?.right_width);
    if (rw >= 280 && rw <= 620) {
      setRightWidth(rw);
      localStorage.setItem('logos_right_w', String(Math.round(rw)));
    }
    const sp = Number(us.prefs?.editor_split_pct);
    if (sp >= 22 && sp <= 78) {
      setSyncedSplitPct(sp);
      localStorage.setItem('logos_editor_split', String(Math.round(sp)));
    }
    if (us.prefs) {
      saveLocalModelLibraryPrefs(loadModelLibraryPrefs(us.prefs, u.id), u.id);
      saveLocalFeatureModelRoutesPrefs(loadFeatureModelRoutesPrefs(us.prefs, u.id), u.id);
      const merged = loadUserLinguisticsPrefs(us.prefs, u.id);
      saveLocalLinguisticsPrefs(merged, u.id);
      const nextMs = loadMetaSearchPrefs(us.prefs, u.id);
      saveLocalMetaSearchPrefs(nextMs, u.id);
      const nextWb = loadWorkbenchToolsPrefs(us.prefs, u.id);
      saveLocalWorkbenchToolsPrefs(nextWb, u.id);
      setWorkbenchTools(nextWb);
      const nextNotif = loadNotificationPrefs(us.prefs, u.id);
      saveLocalNotificationPrefs(nextNotif, u.id);
      setNotifyPrefs(nextNotif);
      const nextArch = loadArchivePolicyPrefs(us.prefs, u.id);
      saveLocalArchivePolicyPrefs(nextArch, u.id);
      setArchivePolicy(nextArch);
      const nextRp = loadReadingPrefs(us.prefs, u.id);
      saveLocalReadingPrefs(nextRp, u.id);
      const nextUiVis = extractAccountUIVisibility(us.prefs, uiDeviceProfile);
      if (nextUiVis) {
        saveLocalUIVisibility(u.id, uiDeviceProfile, nextUiVis);
        setUiVis(nextUiVis);
      } else {
        setUiVis(loadLocalUIVisibility(u.id, uiDeviceProfile));
      }
      setReadingPrefs(nextRp);
      if (typeof us.prefs.assistant_global_prompt === 'string') {
        saveLocalAssistantGlobalPrompt(us.prefs.assistant_global_prompt, u.id);
      }
      if (Array.isArray(us.prefs.assistant_skills)) {
        saveLocalAssistantSkills(us.prefs.assistant_skills, u.id);
      }
      if (us.prefs.language === 'zh-CN' || us.prefs.language === 'en') {
        saveStoredLocale(us.prefs.language);
      }
    }
  }, []);

  const handleAssistantSettingsPatch = useCallback(
    (patch: Record<string, any>) => {
      const uid = cloudUserRef.current?.id || '';
      if (patch.language === 'zh-CN' || patch.language === 'en') {
        setLang(patch.language);
      }
      if (patch.llm_model || patch.default_policy) {
        const cur = getSavedUserLLM(uid) || { provider: 'deepseek', base_url: '', model: '' };
        saveUserLLM(
          {
            ...cur,
            ...(typeof patch.llm_model === 'string' && patch.llm_model ? { model: patch.llm_model } : {}),
            ...(typeof patch.default_policy === 'string' && patch.default_policy ? { default_policy: patch.default_policy } : {}),
          },
          uid,
        );
      }
      if (patch.linguistics && typeof patch.linguistics === 'object') {
        saveLocalLinguisticsPrefs(patch.linguistics, uid);
      }
      if (patch.metasearch && typeof patch.metasearch === 'object') {
        saveLocalMetaSearchPrefs(patch.metasearch, uid);
      }
      if (patch.workbench_tools && typeof patch.workbench_tools === 'object') {
        const nextWb = saveLocalWorkbenchToolsPrefs(patch.workbench_tools, uid);
        setWorkbenchTools(nextWb);
      }
      if (patch.notifications && typeof patch.notifications === 'object') {
        const nextNotif = saveLocalNotificationPrefs(patch.notifications, uid);
        setNotifyPrefs(nextNotif);
      }
      if (patch.archive_policy && typeof patch.archive_policy === 'object') {
        const nextArch = saveLocalArchivePolicyPrefs(patch.archive_policy, uid);
        setArchivePolicy(nextArch);
      }
      if (patch.immersive_reading && typeof patch.immersive_reading === 'object') {
        const nextRp = saveLocalReadingPrefs(patch.immersive_reading, uid);
        setReadingPrefs(nextRp);
      }
      if (typeof patch.assistant_global_prompt === 'string') {
        saveLocalAssistantGlobalPrompt(patch.assistant_global_prompt, uid);
      }
      window.dispatchEvent(new CustomEvent('logos-settings-synced'));
      dialog.toast('Logos 助手已同步更新应用设置', 'success');
    },
    [dialog, setLang],
  );

  const handleAssistantMemoryCommand = useCallback(
    (cmd: Record<string, any>) => {
      const action = String(cmd?.action || '').trim();
      if (!action) return;
      setToolTab('memory');
      setPrefillTool({ toolId: 'memory', input: cmd, nonce: Date.now() });
      if (action === 'start_practice' || (action === 'create_deck' && cmd.open_tool !== false)) {
        switchCenterMode('tools');
        setMobilePane('center');
      }
      if (action === 'create_deck' && cmd.title) {
        dialog.toast(`Logos 助手已创建记忆词表《${String(cmd.title)}》`, 'success');
      } else if (action === 'update_plan') {
        dialog.toast('Logos 助手已更新记忆曲线计划', 'success');
      }
    },
    [dialog, switchCenterMode],
  );

  useEffect(() => {
    notifyPrefsRef.current = notifyPrefs;
    if (IS_PORTABLE_EDITION) return;
    if (window.go?.main?.App?.SetBackgroundMode) {
      void window.go.main.App.SetBackgroundMode(notifyPrefs.background_run).catch(() => {});
    }
    if (window.go?.main?.App?.SyncDesktopNotifySession) {
      void window.go.main.App.SyncDesktopNotifySession(
        notifyPrefs.enabled,
        notifyPrefs.assistant_done,
        notifyPrefs.friend_messages,
        notifyPrefs.background_run,
        getDefaultServerUrl(),
        cloudUser?.id ? getAuthToken() : '',
      ).catch(() => {});
    }
    if (window.LogosAndroidBridge?.syncNotificationSession) {
      window.LogosAndroidBridge.syncNotificationSession(
        notifyPrefs.enabled,
        notifyPrefs.background_run,
        getDefaultServerUrl(),
        getAuthToken(),
      );
    }
  }, [notifyPrefs, cloudUser?.id]);

  // Enforce configurable archive isolation across open doc & assistant doc references.
  useEffect(() => {
    if (!archivePolicy.allow_read_edit && activeDocRef.current) {
      const cur = activeDocRef.current;
      const summaryMatch = docs.find((x) => x.id === cur.id && (x.storage || 'local') === (cur.storage || 'local'));
      if (isDocEffectivelyArchived(cur, books, collections) || (summaryMatch && isDocEffectivelyArchived(summaryMatch, books, collections))) {
        setActiveDoc(null);
      }
    }
    if (!archivePolicy.allow_reference) {
      setDocRefs((prev) => {
        const next = prev.filter((ref) => {
          if (isDocEffectivelyArchived(ref, books, collections)) return false;
          const matched = docs.find((x) => x.id === ref.id && (x.storage || 'local') === (ref.storage || 'local'));
          return !matched || !isDocEffectivelyArchived(matched, books, collections);
        });
        return next.length === prev.length ? prev : next;
      });
    }
  }, [docs, books, collections, archivePolicy.allow_read_edit, archivePolicy.allow_reference]);

  const refreshToolboxCatalog = useCallback(async (syncMissingOnDevice = false) => {
    const uid = cloudUserRef.current?.id || '';
    setToolboxLoading(true);
    try {
      const res = await api.getToolboxCatalog();
      setToolboxCatalog(res.catalog || []);
      if (res.official_docs_share_id) setOfficialDocsShareId(res.official_docs_share_id);
      const nextWb = saveLocalWorkbenchToolsPrefs(res.workbench_tools, uid);
      setWorkbenchTools(nextWb);

      if (syncMissingOnDevice && !IS_PORTABLE_EDITION && uid && hasNativeToolboxCache()) {
        const installedIds = res.installed_tools || [];
        if (installedIds.length > 0) {
          await ensureNativeToolboxPackages(installedIds, res.catalog || []).catch((err) => {
            console.warn('Auto sync toolbox packages failed:', err);
          });
        }
      }
      if (hasNativeToolboxCache()) {
        const localMap = await getLocalToolboxStatusMap();
        setLocalToolboxStatus(localMap);
      }
    } catch {
      // tolerate offline state cleanly
    } finally {
      setToolboxLoading(false);
    }
  }, []);

  const handleInstallToolboxTool = useCallback(
    async (toolId: string) => {
      try {
        const res = await api.installToolboxTools([toolId], toolboxCatalog);
        setToolboxCatalog(res.catalog || []);
        if (res.official_docs_share_id) setOfficialDocsShareId(res.official_docs_share_id);
        setWorkbenchTools(res.workbench_tools);
        if (hasNativeToolboxCache()) {
          setLocalToolboxStatus(await getLocalToolboxStatusMap());
        }
        const label = toolboxCatalog.find((c) => c.id === toolId)?.name || toolId;
        dialog.toast(`已安装并加载「${label}」`, 'success');
      } catch (e: any) {
        dialog.toast(e?.message || '安装工具失败', 'error');
      }
    },
    [toolboxCatalog, dialog],
  );

  const handleUninstallToolboxTool = useCallback(
    async (toolId: string, clearData?: boolean) => {
      try {
        const res = await api.uninstallToolboxTools([toolId], { clearData });
        setToolboxCatalog(res.catalog || []);
        if (res.official_docs_share_id) setOfficialDocsShareId(res.official_docs_share_id);
        setWorkbenchTools(res.workbench_tools);
        if (hasNativeToolboxCache()) {
          setLocalToolboxStatus(await getLocalToolboxStatusMap());
        }
        const label = toolboxCatalog.find((c) => c.id === toolId)?.name || toolId;
        dialog.toast(
          clearData ? `已卸载「${label}」并清理相关数据` : `已卸载「${label}」`,
          'info',
        );
      } catch (e: any) {
        dialog.toast(e?.message || '卸载工具失败', 'error');
      }
    },
    [toolboxCatalog, dialog],
  );

  useEffect(() => {
    void refreshToolboxCatalog(true);
  }, [cloudUser?.id, refreshToolboxCatalog]);

  useEffect(() => {
    const onToolboxChanged = () => {
      void refreshToolboxCatalog(true);
    };
    window.addEventListener('logos-toolbox-changed', onToolboxChanged);
    return () => window.removeEventListener('logos-toolbox-changed', onToolboxChanged);
  }, [refreshToolboxCatalog]);

  useEffect(() => {
    const onWbChange = (ev: Event) => {
      const d = (ev as CustomEvent<WorkbenchToolsConfig>).detail;
      if (d) setWorkbenchTools(d);
    };
    const onNotifChange = (ev: Event) => {
      const d = (ev as CustomEvent<NotificationSettings>).detail;
      if (d) setNotifyPrefs(d);
    };
    const onArchChange = (ev: Event) => {
      const d = (ev as CustomEvent<ArchivePolicy>).detail;
      if (d) setArchivePolicy(d);
    };
    window.addEventListener('logos-workbench-tools-changed', onWbChange);
    window.addEventListener('logos-notification-prefs-changed', onNotifChange);
    window.addEventListener('logos-archive-policy-changed', onArchChange);
    return () => {
      window.removeEventListener('logos-workbench-tools-changed', onWbChange);
      window.removeEventListener('logos-notification-prefs-changed', onNotifChange);
      window.removeEventListener('logos-archive-policy-changed', onArchChange);
    };
  }, []);

  useEffect(() => {
    const uid = cloudUser?.id || '';
    setWorkbenchTools(loadWorkbenchToolsPrefs(null, uid));
    setNotifyPrefs(loadNotificationPrefs(null, uid));
    setArchivePolicy(loadArchivePolicyPrefs(null, uid));
    if (IS_PORTABLE_EDITION || !cloudUser) {
      setPendingFriendCount(0);
      setFriendUnreadCount(0);
      setNotificationUnread(0);
      return;
    }
    void api.getFriendsOverview().then((ov) => {
      setPendingFriendCount(ov.pending_count || 0);
      setFriendUnreadCount(ov.total_unread_messages || 0);
    }).catch(() => {});
    void api.listNotifications(25).then((res) => {
      setNotificationUnread(res.unread_count || 0);
      for (const n of res.notifications || []) {
        seenNotifyIdsRef.current.add(n.id);
      }
    }).catch(() => {});
    if (window.LogosAndroidBridge?.requestNotificationPermission && notifyPrefsRef.current.enabled) {
      window.LogosAndroidBridge.requestNotificationPermission();
    }
  }, [cloudUser?.id]);

  const handleNotificationNavigation = useCallback(
    (kind: string, payload?: Record<string, any>) => {
      const p = payload || {};
      if (kind === 'assistant_done') {
        const sid = String(p.session_id || p.target || '').trim();
        if (sid) setExternalChatSessionId(sid);
        setMobilePane('chat');
        return;
      }
      if (kind === 'friend_message') {
        const fid = String(p.friend_id || p.sender_id || p.target || '').trim();
        setFriendModalInitAdd('');
        setFriendModalInitChat(fid);
        setShowFriends(true);
        return;
      }
      if (kind === 'friend_request' || kind === 'friend_accepted') {
        setFriendModalInitAdd('');
        setFriendModalInitChat('');
        setShowFriends(true);
        return;
      }
      if (kind === 'collab_update') {
        if (workbenchTools.collab) {
          setToolTab('collab');
          switchCenterMode('tools');
          setMobilePane('center');
        }
        return;
      }
      if (kind === 'scheduler_alert') {
        if (workbenchTools.scheduler) {
          setToolTab('scheduler');
          switchCenterMode('tools');
          setMobilePane('center');
        }
      }
    },
    [workbenchTools.collab, workbenchTools.scheduler, switchCenterMode],
  );

  const isAppInBackground = useCallback(async (): Promise<boolean> => {
    if (window.go?.main?.App?.IsWindowBackgroundOrUnfocused) {
      try {
        return await window.go.main.App.IsWindowBackgroundOrUnfocused();
      } catch {
        // fallback cleanly
      }
    }
    return typeof document !== 'undefined' && (document.hidden || !document.hasFocus());
  }, []);

  const fireVersionUpdateNotice = useCallback(
    async (alertId: string, title: string, body: string) => {
      if (!notifyPrefsRef.current.enabled) return;
      if (seenNotifyIdsRef.current.has(alertId)) return;
      seenNotifyIdsRef.current.add(alertId);

      if (window.go?.main?.App?.PushDesktopAlertIfUnseen) {
        await window.go.main.App.PushDesktopAlertIfUnseen(alertId, title, body).catch(() => false);
      } else if (window.go?.main?.App?.SendDesktopNotification) {
        await window.go.main.App.SendDesktopNotification(title, body).catch(() => false);
      }
      if (window.LogosAndroidBridge?.showNativeNotification) {
        window.LogosAndroidBridge.showNativeNotification(title, body, 'system', '');
      }
      const isBg = typeof document !== 'undefined' && (document.hidden || !document.hasFocus());
      if (!isBg) {
        dialog.toast(`${title}${body ? `：${body}` : ''}`, 'info');
      } else if (
        !window.go?.main?.App &&
        !window.LogosAndroidBridge &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          const notif = new Notification(title, { body });
          notif.onclick = () => {
            window.focus();
            notif.close();
          };
        } catch {}
      }
    },
    [dialog],
  );

  const checkVersionUpdateNotice = useCallback(
    async (afterMaintRestart = false) => {
      // Web edition always runs latest from server — no client update prompt needed.
      if (isWebCloudOnlyClient()) return;
      try {
        const m = await api.checkUpdate();
        const latest = (
          IS_PORTABLE_EDITION
            ? m?.portable?.version || m?.portable_latest_version || ''
            : m?.latest_version || ''
        ).trim();
        if (!latest) return;
        const skippedVer = localStorage.getItem('logos_skipped_update_ver_v1') || '';
        const prevSrv = localStorage.getItem('logos_last_notified_server_ver_v1') || '';
        localStorage.setItem('logos_last_notified_server_ver_v1', latest);
        const srvUpgraded = !!prevSrv && compareSemver(latest, prevSrv) > 0;
        const clientBehind = compareSemver(latest, CLIENT_APP_VERSION) > 0;
        if (clientBehind) {
          if (skippedVer !== latest || afterMaintRestart) {
            setStartupUpdate({ manifest: m, targetVersion: latest });
          }
          if (srvUpgraded || (afterMaintRestart && prevSrv !== latest)) {
            void fireVersionUpdateNotice(
              `ver_srv_${latest}`,
              `发现知明 Logos 新版本 v${latest}`,
              `当前客户端为 v${CLIENT_APP_VERSION}，点击即可在程序内下载更新。`,
            );
          }
        } else if (srvUpgraded || (afterMaintRestart && prevSrv !== latest)) {
          void fireVersionUpdateNotice(
            `ver_srv_${latest}`,
            `知明 Logos 已更新至 v${latest}`,
            `系统更新已完成，当前版本已全部生效。`,
          );
        }
      } catch {
        // ignore offline update check failures
      }
    },
    [fireVersionUpdateNotice],
  );

  useEffect(() => {
    if (isWebCloudOnlyClient()) return;
    const prevClientVer = localStorage.getItem('logos_last_notified_client_ver_v1') || '';
    localStorage.setItem('logos_last_notified_client_ver_v1', CLIENT_APP_VERSION);
    if (prevClientVer && compareSemver(CLIENT_APP_VERSION, prevClientVer) > 0) {
      void fireVersionUpdateNotice(
        `ver_client_${CLIENT_APP_VERSION}`,
        `知明 Logos 已更新至 v${CLIENT_APP_VERSION}`,
        `客户端已由 v${prevClientVer} 升级至最新版本。`,
      );
    }
    void checkVersionUpdateNotice(false);
  }, [fireVersionUpdateNotice, checkVersionUpdateNotice]);

  const dispatchDeviceNotification = useCallback(
    (n: UserNotification) => {
      const prefs = notifyPrefsRef.current;
      if (!prefs.enabled) return;
      if (n.kind === 'assistant_done' && !prefs.assistant_done) return;
      if ((n.kind === 'friend_message' || n.kind === 'friend_request' || n.kind === 'friend_accepted') && !prefs.friend_messages) {
        return;
      }
      if (seenNotifyIdsRef.current.has(n.id)) return;
      seenNotifyIdsRef.current.add(n.id);

      const targetId = String(n.payload?.friend_id || n.payload?.session_id || n.payload?.req_id || n.payload?.task_id || '');
      void isAppInBackground().then((isHidden) => {
        // Do not notify when Assistant finishes while the user is actively viewing the foreground window.
        if (n.kind === 'assistant_done' && !isHidden) {
          return;
        }
        if (n.kind === 'scheduler_alert') {
          if (n.payload?.sound_enabled) {
            playRingtone(String(n.payload?.ringtone || 'chime'));
          }
          if (!isHidden) {
            dialog.toast(`${n.title}${n.body ? `：${n.body}` : ''}`, 'info');
          }
        }
        if (window.go?.main?.App && isHidden) {
          if (window.go.main.App.PushDesktopAlertIfUnseen) {
            void window.go.main.App.PushDesktopAlertIfUnseen(`notif:${n.id}`, n.title, n.body || '');
          } else if (window.go.main.App.SendDesktopNotification) {
            void window.go.main.App.SendDesktopNotification(n.title, n.body || '');
          }
          return;
        }
        if (window.LogosAndroidBridge?.showNativeNotification && isHidden) {
          window.LogosAndroidBridge.showNativeNotification(n.title, n.body || '', n.kind, targetId);
          return;
        }
        if (!isHidden) {
          dialog.toast(`${n.title}${n.body ? `：${n.body}` : ''}`, 'info');
          return;
        }
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            const notif = new Notification(n.title, { body: n.body || '' });
            notif.onclick = () => {
              window.focus();
              handleNotificationNavigation(n.kind, n.payload);
              notif.close();
            };
          } catch {}
        }
      });
    },
    [dialog, handleNotificationNavigation, isAppInBackground],
  );

  useEffect(() => {
    const consumeTap = (raw?: string | { kind?: string; target?: string }) => {
      if (!raw) return;
      try {
        const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (obj?.kind) {
          handleNotificationNavigation(String(obj.kind), { target: obj.target, friend_id: obj.target, session_id: obj.target });
        }
      } catch {}
    };
    const pendingRaw = window.LogosAndroidBridge?.consumePendingNotifyTap?.();
    if (pendingRaw) consumeTap(pendingRaw);

    const onAndroidTap = (ev: Event) => {
      const detail = (ev as CustomEvent<{ kind?: string; target?: string }>).detail;
      consumeTap(detail);
    };
    window.addEventListener('logos-android-notify-tap', onAndroidTap);
    return () => window.removeEventListener('logos-android-notify-tap', onAndroidTap);
  }, [handleNotificationNavigation]);

  const handleQrDetected = useCallback(
    (act: QrScanAction) => {
      setShowScanner(false);
      if (act.kind === 'friend') {
        setFriendModalInitChat('');
        setFriendModalInitAdd(act.userId);
        setShowFriends(true);
        dialog.toast('已识别好友名片二维码', 'success');
        return;
      }
      if (act.kind === 'share') {
        setInitialShareId(act.shareId);
        setShareRefreshSignal((n) => n + 1);
        switchCenterMode('share');
        setMobilePane('center');
        dialog.toast('已识别共享资源二维码，正在打开查看', 'success');
      }
    },
    [dialog, switchCenterMode],
  );

  const syncAccountPrefs = useCallback(
    async (patch: { theme?: 'dark' | 'light'; prefs?: Record<string, any> }) => {
      if (!cloudUser || !getAuthToken()) return;
      try {
        await api.updateUserSettings(patch);
      } catch {
        // ignore transient network errors during UI pref sync
      }
    },
    [cloudUser],
  );

  const refreshAccount = useCallback(async () => {
    if (IS_PORTABLE_EDITION || !getAuthToken()) {
      lastOwnerRef.current = 'guest';
      cloudUserRef.current = null;
      setActiveAccountId('');
      setCloudUser(null);
      return null;
    }
    try {
      const u = await api.cloudMe();
      lastOwnerRef.current = u.id;
      cloudUserRef.current = u;
      setActiveAccountId(u.id);
      setCloudUser(u);
      try {
        const us = await api.getUserSettings();
        applyAccountSettings(u, us);
      } catch {
        // ignore settings fetch error if offline
      }
      return u;
    } catch {
      lastOwnerRef.current = 'guest';
      cloudUserRef.current = null;
      setAuthToken('');
      setCloudUser(null);
      return null;
    }
  }, [applyAccountSettings]);

  const refreshBooks = useCallback(async (hasUser = Boolean(cloudUserRef.current)) => {
    const localBooks = webCloudOnly ? [] : await browserLocalStore.listBooks();
    let cloudBooks: Book[] = [];
    if (hasUser && getAuthToken()) {
      try {
        cloudBooks = await api.listCloudBooks();
      } catch {
        cloudBooks = [];
      }
    }
    const merged = [...cloudBooks, ...localBooks];
    setBooks(merged);
    return merged;
  }, [webCloudOnly]);

  const refreshDocs = useCallback(
    async (q = searchQueryRef.current, hasUser = Boolean(cloudUserRef.current)) => {
      const localDocs = webCloudOnly ? [] : await browserLocalStore.listDocs(q);
      let cloudDocs: DocSummary[] = [];
      if (hasUser && getAuthToken()) {
        try {
          cloudDocs = await api.listCloudDocs(q);
        } catch {
          cloudDocs = [];
        }
      }
      const merged = [...cloudDocs, ...localDocs];
      for (const d of merged) {
        if (d.locked) {
          docCacheRef.current.delete(`${d.storage || 'local'}:${d.id}`);
        }
      }
      setDocs(merged);
      return merged;
    },
    [webCloudOnly],
  );

  const handleAssistantResumeCommand = useCallback(
    (cmd: Record<string, any>) => {
      const action = String(cmd?.action || '').trim();
      if (!action) return;
      setToolTab('resume');
      setPrefillTool({ toolId: 'resume', input: cmd, nonce: Date.now() });
      if (action === 'load_resume' && cmd.open_tool !== false) {
        switchCenterMode('tools');
        setMobilePane('center');
      }
      if (action === 'load_resume' && cmd.title) {
        dialog.toast(`Logos 助手已生成简历《${String(cmd.title)}》`, 'success');
      } else if (action === 'saved_kb') {
        void refreshDocs('', true);
        if (cmd.title) {
          dialog.toast(`Logos 助手已保存纯格式简历《${String(cmd.title)}》至知识库`, 'success');
        }
      }
    },
    [dialog, refreshDocs, switchCenterMode],
  );

  const refreshCollections = useCallback(async (hasUser = Boolean(cloudUserRef.current)) => {
    try {
      const [cloudCols, localCols] = await Promise.all([
        hasUser ? api.listCloudCollections().catch(() => []) : Promise.resolve<Collection[]>([]),
        webCloudOnly ? Promise.resolve<Collection[]>([]) : browserLocalStore.listCollections(),
      ]);
      const merged: Collection[] = [
        ...localCols.map((c) => ({ ...c, storage: 'local' as const })),
        ...cloudCols.map((c) => ({ ...c, storage: 'cloud' as const })),
      ];
      setCollections(merged);
      collectionsRef.current = merged;
      return merged;
    } catch {
      return collectionsRef.current;
    }
  }, [webCloudOnly]);

  const refreshProposals = useCallback(async () => {
    if (!getAuthToken()) {
      setProposals([]);
      return;
    }
    try {
      const list = await api.listProposals('all');
      setProposals(list);
    } catch {
      // ignore if offline
    }
  }, []);

  const handleKBLockError = useCallback(
    (err: unknown, defaultStorage: 'local' | 'cloud' = 'local', retry?: () => Promise<void> | void): boolean => {
      const lock = parseLockError(err, defaultStorage);
      if (!lock) return false;
      const targetType: 'collection' | 'doc' | 'book' =
        lock.target_type === 'collection' ? 'collection' : lock.target_type === 'book' ? 'book' : 'doc';
      const targetStorage: 'local' | 'cloud' = lock.storage || defaultStorage;
      if (targetType === 'doc' && lock.target_id) {
        docCacheRef.current.delete(`${targetStorage}:${lock.target_id}`);
      }
      setKbPwdModal({
        open: true,
        mode: 'unlock',
        targetType,
        targetId: lock.target_id,
        title: lock.title || '',
        storage: targetStorage,
        retry,
      });
      return true;
    },
    [],
  );

  const loadDocContent = useCallback(
    async (
      summary: Pick<DocSummary, 'id' | 'storage'>,
      signal?: AbortSignal,
      throwOnLock = false,
    ): Promise<Document | null> => {
      const storage = summary.storage || 'local';
      const cacheKey = `${storage}:${summary.id}`;
      try {
        const doc =
          storage === 'cloud'
            ? await api.getCloudDoc(summary.id, signal)
            : await browserLocalStore.getDoc(summary.id);
        if (doc) {
          docCacheRef.current.set(cacheKey, doc);
        }
        return doc;
      } catch (e) {
        if (isAbortError(e)) return null;
        if (parseLockError(e, storage)) {
          docCacheRef.current.delete(cacheKey);
          if (throwOnLock) throw e;
          return null;
        }
        return docCacheRef.current.get(cacheKey) || null;
      }
    },
    [],
  );

  const selectDoc = useCallback(async (id: string, storage: 'local' | 'cloud' = 'local') => {
    const matchedSummary = docsRef.current.find((x) => x.id === id && (x.storage || 'local') === storage);
    if (!archivePolicyRef.current.allow_read_edit && matchedSummary && isDocEffectivelyArchived(matchedSummary, booksRef.current, collectionsRef.current)) {
      dialog.toast('已归档合集、书籍或文档禁止浏览或修改，请在设置中开启或先取消归档', 'warn');
      return;
    }

    saveLastOpenedDoc(id, storage);
    const cacheKey = `${storage}:${id}`;
    docSelectSeqRef.current += 1;
    const seq = docSelectSeqRef.current;
    docSelectAbortRef.current?.abort();
    const ctrl = new AbortController();
    docSelectAbortRef.current = ctrl;

    switchCenterMode('kb');
    setMobilePane('center');

    const cached = matchedSummary?.locked ? undefined : docCacheRef.current.get(cacheKey);
    if (cached && (archivePolicyRef.current.allow_read_edit || !isDocEffectivelyArchived(cached, booksRef.current, collectionsRef.current))) {
      setActiveDoc(cached);
    }

    let fresh: Document | null = null;
    const loadTok = beginGlobalLoading(tx('正在加载文档…', 'Loading document…'), 150);
    try {
      fresh = await loadDocContent({ id, storage }, ctrl.signal, true);
    } catch (e) {
      if (docSelectSeqRef.current !== seq || ctrl.signal.aborted) return;
      if (handleKBLockError(e, storage, () => selectDoc(id, storage))) {
        return;
      }
      return;
    } finally {
      endGlobalLoading(loadTok);
    }
    if (docSelectSeqRef.current !== seq || ctrl.signal.aborted || !fresh) {
      return;
    }
    if (!archivePolicyRef.current.allow_read_edit && isDocEffectivelyArchived(fresh, booksRef.current, collectionsRef.current)) {
      dialog.toast('已归档合集、书籍或文档禁止浏览或修改，请在设置中开启或先取消归档', 'warn');
      if (activeDocRef.current?.id === id) setActiveDoc(null);
      return;
    }
    if (
      !cached ||
      cached.updated_at !== fresh.updated_at ||
      cached.content !== fresh.content ||
      cached.title !== fresh.title ||
      cached.group_name !== fresh.group_name ||
      !!cached.archived !== !!fresh.archived ||
      !!cached.has_password !== !!fresh.has_password ||
      !!cached.book_has_password !== !!fresh.book_has_password
    ) {
      setActiveDoc(fresh);
    }
  }, [dialog, handleKBLockError, loadDocContent, switchCenterMode]);

  const initialLoad = useCallback(async () => {
    try {
      const statusPromise = api
        .status()
        .then(() => setConnError(''))
        .catch((e: any) => setConnError(e?.message || '离线模式'));
      const u = await refreshAccount();
      const [loadedCols, loadedBooks, list] = await Promise.all([
        refreshCollections(!!u),
        refreshBooks(!!u),
        refreshDocs('', !!u),
        refreshProposals(),
        statusPromise,
      ]);
      const activeList = list.filter((d) => !isDocEffectivelyArchived(d, loadedBooks, loadedCols));
      if (activeList.length > 0 && !activeDocRef.current) {
        const target = pickInitialDoc(activeList) || activeList[0];
        await selectDoc(target.id, target.storage || 'local');
      }
    } finally {
      setAppBooting(false);
    }
  }, [refreshAccount, refreshBooks, refreshCollections, refreshDocs, refreshProposals, selectDoc]);

  useEffect(() => {
    const safetyTimer = window.setTimeout(() => setAppBooting(false), 12000);
    void initialLoad();
    return () => window.clearTimeout(safetyTimer);
  }, []);

  const applyAuthenticatedSession = useCallback(
    (u: CloudUser | null) => {
      const nextKey = u?.id || 'guest';
      const switched = lastOwnerRef.current !== nextKey;
      lastOwnerRef.current = nextKey;
      cloudUserRef.current = u;
      if (switched) {
        for (const k of Array.from(docCacheRef.current.keys())) {
          if (k.startsWith('cloud:')) docCacheRef.current.delete(k);
        }
      }
      setActiveAccountId(u?.id || '');
      setCloudUser(u);
      if (switched && activeDocRef.current?.storage === 'cloud') {
        setActiveDoc(null);
      }
      if (!u) {
        setProposals([]);
      } else {
        void api
          .getUserSettings()
          .then((us) => applyAccountSettings(u, us))
          .catch(() => {});
        void refreshProposals();
      }
      void (async () => {
        const [loadedCols, loadedBooks, list] = await Promise.all([refreshCollections(!!u), refreshBooks(!!u), refreshDocs('', !!u)]);
        const activeList = list.filter((d) => !isDocEffectivelyArchived(d, loadedBooks, loadedCols));
        if ((!activeDocRef.current || (switched && activeDocRef.current.storage === 'cloud')) && activeList.length > 0) {
          const target = pickInitialDoc(activeList) || activeList[0];
          await selectDoc(target.id, target.storage || 'local');
        }
      })();
    },
    [applyAccountSettings, refreshBooks, refreshCollections, refreshDocs, refreshProposals, selectDoc],
  );

  // Handle Web new-tab/redirect callback (?code=...&state=...) & Android deep-link callback (logos://oauth/callback)
  useEffect(() => {
    const completeHolosCallback = async (
      params: { code?: string; state?: string; error?: string; error_description?: string },
      clientType: 'web' | 'android',
      fromUrlBar: boolean,
    ) => {
      const tx = peekHolosOAuthTx();
      const returnPath =
        tx?.returnTo && tx.returnTo.startsWith('/') && !tx.returnTo.startsWith('/oauth/')
          ? tx.returnTo
          : '/';
      const isOpenedTab =
        fromUrlBar &&
        clientType === 'web' &&
        ((typeof window.opener !== 'undefined' && window.opener !== null && window.opener !== window) ||
          window.location.pathname.startsWith('/oauth/callback'));

      if (params.error) {
        clearHolosOAuthTx();
        const errMsg = params.error_description || params.error || 'Holos 授权失败';
        if (isOpenedTab) {
          try {
            const bc = new BroadcastChannel('logos_holos_auth');
            bc.postMessage({ type: 'logos:holos:session_error', error: errMsg });
            bc.close();
          } catch {}
          try {
            localStorage.setItem('logos_holos_auth_done', JSON.stringify({ error: errMsg, ts: Date.now() }));
          } catch {}
          try {
            window.close();
          } catch {}
        }
        if (fromUrlBar) {
          window.history.replaceState({}, '', returnPath);
        }
        dialog.toast(errMsg, 'error');
        return;
      }
      if (!params.code) return;
      if (!tx || (params.state && tx.state !== params.state)) {
        clearHolosOAuthTx();
        if (fromUrlBar) {
          window.history.replaceState({}, '', '/');
        }
        dialog.toast('Holos 登录会话已过期或状态校验失败，请重新点击登录', 'warn');
        setShowAuth(true);
        return;
      }
      // Consume tx before exchange so a single-use code is never exchanged concurrently twice
      clearHolosOAuthTx();
      if (fromUrlBar) {
        window.history.replaceState({}, '', returnPath);
      }
      try {
        const res = await api.exchangeHolosCode({
          code: params.code,
          redirect_uri: tx.redirectUri,
          code_verifier: tx.verifier,
          client_type: clientType,
        });
        if (isOpenedTab) {
          try {
            const bc = new BroadcastChannel('logos_holos_auth');
            bc.postMessage({ type: 'logos:holos:session_ready', user: res.user, ts: Date.now() });
            bc.close();
          } catch {}
          try {
            localStorage.setItem('logos_holos_auth_done', JSON.stringify({ user: res.user, ts: Date.now() }));
          } catch {}
          try {
            if (window.opener && window.opener.origin === window.location.origin) {
              window.opener.postMessage({ type: 'logos:holos:session_ready', user: res.user }, window.location.origin);
            }
          } catch {}
        }
        setShowAuth(false);
        applyAuthenticatedSession(res.user);
        if (isOpenedTab) {
          try {
            window.close();
          } catch {}
          dialog.toast(`已通过 Holos 登录：${res.user.display_name || res.user.username}（可关闭此标签页并返回原页面）`, 'success');
        } else {
          dialog.toast(`已通过 Holos 登录：${res.user.display_name || res.user.username}`, 'success');
        }
      } catch (e: any) {
        const msg = e?.message || 'Holos 授权换取令牌失败';
        if (isOpenedTab) {
          try {
            const bc = new BroadcastChannel('logos_holos_auth');
            bc.postMessage({ type: 'logos:holos:session_error', error: msg });
            bc.close();
          } catch {}
        }
        dialog.toast(msg, 'error');
        setShowAuth(true);
      }
    };

    const qs = new URLSearchParams(window.location.search);
    if (qs.get('code') || qs.get('error')) {
      void completeHolosCallback(
        {
          code: qs.get('code') || undefined,
          state: qs.get('state') || undefined,
          error: qs.get('error') || undefined,
          error_description: qs.get('error_description') || undefined,
        },
        'web',
        true,
      );
    }

    const pendingAndroidRaw = window.LogosAndroidBridge?.consumePendingOAuthCallback?.();
    if (pendingAndroidRaw) {
      try {
        const parsed = JSON.parse(pendingAndroidRaw);
        void completeHolosCallback(parsed, 'android', false);
      } catch {
        // ignore invalid payload
      }
    }

    const onAndroidOAuth = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (detail) {
        void completeHolosCallback(detail, 'android', false);
      }
    };
    window.addEventListener('logos-holos-callback', onAndroidOAuth);
    return () => window.removeEventListener('logos-holos-callback', onAndroidOAuth);
  }, [applyAuthenticatedSession, dialog]);

  useEffect(() => {
    if (!searchMountedRef.current) {
      searchMountedRef.current = true;
      return;
    }
    const t = setTimeout(() => {
      void refreshDocs(searchQuery);
    }, 180);
    return () => clearTimeout(t);
  }, [searchQuery, refreshDocs]);

  const refreshShareMetadata = useCallback(async (hasUser = !!cloudUser) => {
    shareMetaAbortRef.current?.abort();
    const ctrl = new AbortController();
    shareMetaAbortRef.current = ctrl;
    try {
      const [pubRes, mineRes] = await Promise.all([
        api.listShareItems({ limit: 200 }, ctrl.signal),
        hasUser && getAuthToken()
          ? api.listShareItems({ mine: true, limit: 200 }, ctrl.signal).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (ctrl.signal.aborted) return;
      const nextMap = new Map<string, ShareItem>();
      for (const it of pubRes.items || []) {
        nextMap.set(it.id, it);
      }
      if (mineRes) {
        setMyShares(mineRes.items || []);
        for (const it of mineRes.items || []) {
          nextMap.set(it.id, it);
        }
      } else {
        setMyShares([]);
      }
      setShareItemsById(nextMap);
    } catch {
      // ignore offline transient / aborted share fetch errors
    }
  }, [cloudUser]);

  useEffect(() => {
    void refreshShareMetadata(!!cloudUser);
    return () => {
      shareMetaAbortRef.current?.abort();
    };
  }, [cloudUser, shareRefreshSignal, refreshShareMetadata]);

  const collectCollectionSharePayload = useCallback(async (col: Collection) => {
    const cStorage: 'local' | 'cloud' = col.storage || 'local';
    const colBooks = booksRef.current.filter(
      (b) => !b.archived && b.collection_id === col.id && (b.storage || 'local') === cStorage,
    );
    const colDocs = docsRef.current.filter(
      (d) => !d.archived && !d.book_id && d.collection_id === col.id && (d.storage || 'local') === cStorage,
    );
    const loadFull = (d: DocSummary) =>
      cStorage === 'local' ? browserLocalStore.getDoc(d.id) : api.getCloudDoc(d.id);
    const booksPayload = await Promise.all(
      colBooks.map(async (b) => {
        const { orderedAll } = groupAndOrderBookDocs(
          b,
          docsRef.current.filter((d) => d.book_id === b.id && !d.archived && (d.storage || 'local') === cStorage),
        );
        const chapters = await Promise.all(
          orderedAll.map(async (ds) => {
            const full = await loadFull(ds);
            return {
              title: full.title,
              group_name: full.group_name,
              path: full.path,
              content: full.content,
              tags: full.tags,
              word_count: full.word_count,
            };
          }),
        );
        return {
          title: b.title,
          author: b.author || col.author || '',
          cover: b.cover || '',
          description: b.description || '',
          chapters,
        };
      }),
    );
    const docsPayload = await Promise.all(
      colDocs.map(async (ds) => {
        const full = await loadFull(ds);
        return {
          title: full.title,
          path: full.path,
          content: full.content,
          tags: full.tags,
          word_count: full.word_count,
        };
      }),
    );
    return { booksPayload, docsPayload, colBooks, colDocs };
  }, []);

  const handlePullCollectionShareUpdate = async (col: Collection) => {
    if (!col.source_share_id) return;
    setSyncingCollectionId(col.id);
    try {
      const st = col.storage || 'local';
      if (st === 'cloud') {
        await api.syncKBCollectionFromShare(col.id);
        await refreshAccount();
      } else {
        const full = await api.getShareItem(col.source_share_id);
        await syncShareToLocalCollection(col, full);
      }
      const nextDocs = await refreshDocs();
      const nextBooks = await refreshBooks();
      await refreshCollections();
      if (activeDoc) {
        const belongsToCol =
          activeDoc.collection_id === col.id ||
          nextBooks.some((b) => b.id === activeDoc.book_id && b.collection_id === col.id);
        if (belongsToCol) {
          const refreshed = nextDocs.find((d) => d.id === activeDoc.id);
          if (refreshed) {
            await selectDoc(refreshed.id, st);
          }
        }
      }
      dialog.toast(`已同步更新合集《${col.title}》的共享区最新版本`, 'success');
    } catch (e: any) {
      dialog.toast(e?.message || '同步共享合集更新失败', 'error');
    } finally {
      setSyncingCollectionId('');
    }
  };

  const handlePullBookShareUpdate = async (book: Book) => {
    if (!book.source_share_id) return;
    setSyncingBookId(book.id);
    try {
      const st = book.storage || 'local';
      if (st === 'cloud') {
        await api.syncKBBookFromShare(book.id);
        await refreshAccount();
      } else {
        const full = await api.getShareItem(book.source_share_id);
        await syncShareToLocalBook(book, full);
      }
      const nextDocs = await refreshDocs();
      await refreshBooks();
      if (activeDoc && activeDoc.book_id === book.id) {
        const refreshed = nextDocs.find((d) => d.id === activeDoc.id);
        if (refreshed) {
          await selectDoc(refreshed.id, st);
        }
      }
      dialog.toast(`已同步更新《${book.title}》的共享区最新版本`, 'success');
    } catch (e: any) {
      dialog.toast(e?.message || '同步共享书籍更新失败', 'error');
    } finally {
      setSyncingBookId('');
    }
  };

  const handlePullDocShareUpdate = async (doc: Document) => {
    if (!doc.source_share_id) return;
    setSyncingDocShare(true);
    try {
      const st = doc.storage || 'local';
      let updated: Document;
      if (st === 'cloud') {
        const res = await api.syncKBDocFromShare(doc.id);
        updated = res.imported?.doc ? { ...res.imported.doc, storage: 'cloud' } : await api.getCloudDoc(doc.id);
        await refreshAccount();
      } else {
        const full = await api.getShareItem(doc.source_share_id);
        updated = await syncShareToLocalDoc(doc, full);
      }
      await refreshDocs();
      setActiveDoc(updated);
      dialog.toast(`已将《${updated.title}》更新至共享区最新版本`, 'success');
    } catch (e: any) {
      dialog.toast(e?.message || '同步共享文档更新失败', 'error');
    } finally {
      setSyncingDocShare(false);
    }
  };

  const handleAddShareRef = useCallback((item: ShareRefItem) => {
    setShareRefs((prev) => {
      if (prev.some((x) => x.id === item.id && x.chapter_idx === item.chapter_idx)) return prev;
      return [...prev, item];
    });
  }, []);

  const handleReferenceShareFromPane = useCallback((item: ShareItem, chapterIdx?: number) => {
    const chapterTitle =
      item.kind === 'book' && typeof chapterIdx === 'number'
        ? item.book_meta?.chapters?.[chapterIdx]?.title
        : undefined;
    handleAddShareRef({
      id: item.id,
      kind: item.kind,
      title: item.title,
      author_name: item.author_name,
      chapter_idx: chapterIdx,
      chapter_title: chapterTitle,
    });
    setMobilePane('chat');
    dialog.toast(`已将共享「${item.title}」引用到 Logos 助手`, 'success');
  }, [handleAddShareRef, dialog]);

  const handleRemoveShareRef = useCallback((id: string) => {
    setShareRefs((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const handlePushBookShareUpdate = async (book: Book, orderedDocs: DocSummary[], linkedShare: ShareItem) => {
    if (!cloudUser) {
      dialog.toast('请先登录 Holos 账号后再同步更新共享内容', 'warn');
      setShowAuth(true);
      return;
    }
    const bStorage = book.storage || 'local';
    if (
      book.has_password ||
      orderedDocs.some((ch) => ch.has_password) ||
      (bStorage === 'local' && (await browserLocalStore.isBookShareProtected(book.id)))
    ) {
      dialog.toast('包含密码保护的书籍或章节禁止发布或同步到共享区', 'warn');
      return;
    }
    setSyncingBookId(book.id);
    try {
      const chapters = await Promise.all(
        orderedDocs.map(async (ds) => {
          const full =
            bStorage === 'local'
              ? await browserLocalStore.getDoc(ds.id)
              : await api.getCloudDoc(ds.id);
          return {
            title: full.title,
            group_name: full.group_name,
            path: full.path,
            content: full.content,
            tags: full.tags,
            word_count: full.word_count,
          };
        }),
      );
      const updated = await api.updateShareItem(linkedShare.id, {
        title: book.title,
        author: book.author || cloudUser.display_name || cloudUser.username,
        cover: book.cover || '',
        description: book.description || '',
        tags: book.tags || [],
        chapters,
      });
      rememberPublishedShareLink(bStorage, 'book', book.id, updated.id);
      setShareRefreshSignal((n) => n + 1);
      dialog.toast(
        updated.status === 'pending'
          ? `已同步更新《${book.title}》并提交 Holos 审核，审核通过后对所有人可见（链接与二维码保持不变）`
          : `已在共享区原位置同步更新《${book.title}》（链接与二维码保持不变）`,
        'success',
      );
    } catch (e: any) {
      dialog.toast(e?.message || '同步更新已发布共享书籍失败', 'error');
    } finally {
      setSyncingBookId('');
    }
  };

  const handlePushCollectionShareUpdate = async (col: Collection, linkedShare: ShareItem) => {
    if (!cloudUser) {
      dialog.toast('请先登录 Holos 账号后再同步更新共享内容', 'warn');
      setShowAuth(true);
      return;
    }
    const cStorage = col.storage || 'local';
    const colBooksAll = booksRef.current.filter((b) => b.collection_id === col.id && (b.storage || 'local') === cStorage);
    const colBookIds = new Set(colBooksAll.map((b) => b.id));
    const colDocsAll = docsRef.current.filter(
      (d) => (d.storage || 'local') === cStorage && (d.collection_id === col.id || (d.book_id && colBookIds.has(d.book_id))),
    );
    if (
      col.has_password ||
      colBooksAll.some((b) => b.has_password) ||
      colDocsAll.some((d) => d.has_password) ||
      (cStorage === 'local' && (await browserLocalStore.isCollectionShareProtected(col.id)))
    ) {
      dialog.toast('包含密码保护的合集、下属书籍或文档禁止发布或同步到共享区', 'warn');
      return;
    }
    setSyncingCollectionId(col.id);
    try {
      const { booksPayload, docsPayload } = await collectCollectionSharePayload(col);
      const effectiveAuthor = col.author || cloudUser.display_name || cloudUser.username;
      const updated = await api.updateShareItem(linkedShare.id, {
        title: col.title,
        author: effectiveAuthor,
        cover: col.cover || '',
        description: col.description || '',
        tags: col.tags || [],
        collection_meta: {
          cover: col.cover || '',
          author: effectiveAuthor,
          tags: col.tags || [],
          books: booksPayload,
          docs: docsPayload,
        },
      });
      rememberPublishedShareLink(cStorage, 'collection', col.id, updated.id);
      setShareRefreshSignal((n) => n + 1);
      dialog.toast(
        updated.status === 'pending'
          ? `已同步更新合集《${col.title}》并提交 Holos 审核，审核通过后对所有人可见（链接与二维码保持不变）`
          : `已在共享区原位置同步更新合集《${col.title}》（链接与二维码保持不变）`,
        'success',
      );
    } catch (e: any) {
      if (!handleKBLockError(e, cStorage)) {
        dialog.toast(e?.message || '同步更新已发布共享合集失败', 'error');
      }
    } finally {
      setSyncingCollectionId('');
    }
  };

  const handlePushDocShareUpdate = async (doc: Document, linkedShare: ShareItem) => {
    if (!cloudUser) {
      dialog.toast('请先登录 Holos 账号后再同步更新共享内容', 'warn');
      setShowAuth(true);
      return;
    }
    setSyncingDocShare(true);
    try {
      const dStorage = doc.storage || 'local';
      const unified = deriveUnifiedDocMeta(doc.content, doc.path, doc.title);
      const saved = await handleSaveDoc(doc.id, doc.book_id || '', doc.group_name || '', unified.title, unified.path, doc.content, dStorage);
      if (saved === false) {
        return;
      }
      const updated = await api.updateShareItem(linkedShare.id, {
        title: unified.title,
        tags: doc.tags || [],
        content: doc.content,
      });
      rememberPublishedShareLink(dStorage, 'doc', doc.id, updated.id);
      setShareRefreshSignal((n) => n + 1);
      dialog.toast(`已在共享区原位置同步更新《${doc.title}》（链接与二维码保持不变）`, 'success');
    } catch (e: any) {
      dialog.toast(e?.message || '同步更新已发布共享文档失败', 'error');
    } finally {
      setSyncingDocShare(false);
    }
  };

  // Real-time SSE sync + Engine Capabilities + Server Maintenance Guard
  useEffect(() => {
    void api.getEngines().then((res) => setEngineCaps(res.capabilities || {})).catch(() => {});
    void api.getMaintenanceStatus().then((st) => {
      if (st && st.state && st.state !== 'normal') setMaintenance(st);
    }).catch(() => {});

    const onMaintEvt = (ev: Event) => {
      const st = (ev as CustomEvent<ServerMaintenanceStatus>).detail;
      if (!st) return;
      const prev = lastMaintStateRef.current;
      lastMaintStateRef.current = st.state || 'normal';
      setMaintenance(st.state === 'normal' ? null : st);
      if (st.state === 'normal' && prev && prev !== 'normal') {
        void checkVersionUpdateNotice(true);
      }
    };
    window.addEventListener('logos-server-maintenance', onMaintEvt);

    if (IS_PORTABLE_EDITION) {
      return () => {
        window.removeEventListener('logos-server-maintenance', onMaintEvt);
      };
    }

    let es: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let disposed = false;
    let retryDelayMs = 3000;

    const closeES = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (es) {
        es.onopen = null;
        es.onmessage = null;
        es.onerror = null;
        es.close();
        es = null;
      }
    };

    const scheduleReconnect = () => {
      if (disposed || reconnectTimer !== null) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const delay = Math.min(60000, retryDelayMs);
      retryDelayMs = Math.min(60000, Math.round(retryDelayMs * 1.8));
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        if (!disposed) connectES();
      }, delay);
    };

    const connectES = () => {
      if (disposed) return;
      closeES();
      try {
        const tok = getAuthToken();
        const qs = tok ? `?token=${encodeURIComponent(tok)}` : '';
        es = new EventSource(`${getDefaultServerUrl()}/api/events${qs}`);
        es.onopen = () => {
          retryDelayMs = 3000;
          setConnError('');
        };
        es.onerror = () => {
          // Close native tight 3s browser reconnect loop and apply exponential backoff (3s -> 60s)
          if (es) {
            es.close();
            es = null;
          }
          scheduleReconnect();
        };
        es.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          if (parsed.type === 'kb_updated') {
            void refreshCollections();
            void refreshBooks();
            void refreshDocs();
            const updatedDoc = parsed.data?.doc as Document | undefined;
            if (updatedDoc && activeDocRef.current?.id === updatedDoc.id) {
              if (!archivePolicyRef.current.allow_read_edit && isDocEffectivelyArchived(updatedDoc, booksRef.current, collectionsRef.current)) {
                setActiveDoc(null);
              } else {
                setActiveDoc({ ...updatedDoc, storage: activeDocRef.current.storage || 'cloud' });
              }
            }
          } else if (parsed.type === 'proposal_created' || parsed.type === 'proposal_resolved') {
            void refreshProposals();
            void refreshCollections();
            void refreshBooks();
            void refreshDocs();
          } else if (parsed.type === 'share_updated') {
            setShareRefreshSignal((n) => n + 1);
          } else if (parsed.type === 'quota_updated') {
            const targetUserId = parsed.data?.user_id as string | undefined;
            if (!targetUserId || parsed.data?.all || targetUserId === getActiveAccountId()) {
              void refreshAccount();
            }
          } else if (parsed.type === 'tools_updated' || parsed.type === 'engines_updated') {
            void api.getEngines().then((res) => setEngineCaps(res.capabilities || {})).catch(() => {});
            window.dispatchEvent(new CustomEvent('logos-sse-event', { detail: parsed }));
          } else if (parsed.type === 'server_maintenance') {
            const st = parsed.data as ServerMaintenanceStatus | undefined;
            if (st) {
              const prev = lastMaintStateRef.current;
              lastMaintStateRef.current = st.state || 'normal';
              setMaintenance(st.state === 'normal' ? null : st);
              if (st.state === 'normal' && prev && prev !== 'normal') {
                void checkVersionUpdateNotice(true);
              }
              window.dispatchEvent(new CustomEvent('logos-sse-event', { detail: parsed }));
            }
          } else if (parsed.type === 'memory_updated') {
            const targetUserId = parsed.data?.user_id as string | undefined;
            const activeUid = cloudUserRef.current?.id;
            if (activeUid && !IS_PORTABLE_EDITION && (!targetUserId || targetUserId === activeUid)) {
              void syncMemoryDecksWithServer(activeUid);
            }
            window.dispatchEvent(new CustomEvent('logos-sse-event', { detail: parsed }));
          } else if (
            parsed.type === 'ai_run_updated' ||
            parsed.type === 'convert_job_updated' ||
            parsed.type === 'tool_progress' ||
            parsed.type === 'friends_updated' ||
            parsed.type === 'friend_message' ||
            parsed.type === 'notification' ||
            parsed.type === 'teaching_updated' ||
            parsed.type === 'collab_updated' ||
            parsed.type === 'toolbox_changed' ||
            parsed.type === 'scheduler_alert' ||
            parsed.type === 'scheduler_updated' ||
            parsed.type === 'infovault_updated' ||
            parsed.type === 'user_settings_updated' ||
            parsed.type === 'kb_updated'
          ) {
            if (parsed.type === 'infovault_updated') {
              window.dispatchEvent(new CustomEvent('logos:infovault-updated', { detail: parsed.data }));
            }
            if (parsed.type === 'kb_updated') {
              void refreshDocs('');
            }
            if (parsed.type === 'toolbox_changed') {
              void refreshToolboxCatalog(true);
            }
            if (parsed.type === 'convert_job_updated' && parsed.data?.status === 'completed') {
              window.dispatchEvent(new CustomEvent('logos-local-task-event', { detail: { event_type: 'doc_convert_done', summary: parsed.data?.filename || '' } }));
            }
            if (parsed.type === 'scheduler_updated') {
              window.dispatchEvent(new CustomEvent('logos-scheduler-command', { detail: { action: 'refresh', ...parsed.data } }));
              void api.listSchedulerTasks().then((list) => syncTasksToNativeHost(list, getAuthToken(), isSchedulerStoppedByUser())).catch(() => {});
            }
            if (parsed.type === 'scheduler_alert') {
              const d = (parsed.data || {}) as Record<string, any>;
              const dedupId = `salert_${String(d.log_id || d.task_id || '')}`;
              if (!seenNotifyIdsRef.current.has(dedupId)) {
                seenNotifyIdsRef.current.add(dedupId);
                if (d.sound_enabled !== false) {
                  playRingtone(String(d.ringtone || 'chime'));
                }
                const title = String(d.title || d.task_title || '定时任务提醒');
                const body = String(d.body || '');
                dialog.toast(`${title}${body ? `：${body}` : ''}`, d.status === 'failed' ? 'error' : 'info');
                if (window.go?.main?.App?.PushDesktopAlertIfUnseen) {
                  void window.go.main.App.PushDesktopAlertIfUnseen(dedupId, title, body);
                }
              }
              window.dispatchEvent(new CustomEvent('logos-scheduler-command', { detail: { action: 'alert', ...d } }));
            }
            if (parsed.type === 'friends_updated' || parsed.type === 'friend_message') {
              void api.getFriendsOverview().then((ov) => {
                setPendingFriendCount(ov.pending_count || 0);
                setFriendUnreadCount(ov.total_unread_messages || 0);
              }).catch(() => {});
            }
            if (parsed.type === 'notification') {
              const notifObj = parsed.data?.notification as UserNotification | undefined;
              if (notifObj) {
                if (notifObj.kind !== 'assistant_done' && !notifObj.payload?.system_only) {
                  setNotificationUnread((n) => n + 1);
                }
                dispatchDeviceNotification(notifObj);
              } else {
                void api.listNotifications(20).then((res) => setNotificationUnread(res.unread_count || 0)).catch(() => {});
              }
            }
            window.dispatchEvent(new CustomEvent('logos-sse-event', { detail: parsed }));
          }
        } catch {
          // ignore
        }
      };
      } catch {
        scheduleReconnect();
      }
    };

    const onOnline = () => {
      retryDelayMs = 3000;
      connectES();
    };
    const onOffline = () => {
      closeES();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    connectES();
    return () => {
      disposed = true;
      closeES();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('logos-server-maintenance', onMaintEvt);
    };
  }, [refreshBooks, refreshDocs, refreshProposals, cloudUser?.id, dispatchDeviceNotification]);

  useEffect(() => {
    if (!maintenance || maintenance.state === 'normal') return;
    let alive = true;
    const timer = window.setInterval(async () => {
      try {
        const st = await api.getMaintenanceStatus();
        if (!alive) return;
        if (st.state === 'normal') {
          setMaintenance(null);
          dialog.toast('服务器更新已完成，已自动恢复服务', 'success');
          void api.getEngines().then((res) => setEngineCaps(res.capabilities || {})).catch(() => {});
        } else {
          setMaintenance(st);
        }
      } catch {
        // server mid-restart; stay in banner gracefully until reachable again
      }
    }, 2500);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [maintenance?.state]);

  const startResizeLeft = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = leftWidth;
    let latestW = startW;
    const onMove = (mv: MouseEvent) => {
      const w = Math.min(480, Math.max(200, startW + (mv.clientX - startX)));
      latestW = Math.round(w);
      setLeftWidth(w);
      localStorage.setItem('logos_left_w', String(latestW));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      void syncAccountPrefs({ prefs: { left_width: latestW } });
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResizeRight = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightWidth;
    let latestW = startW;
    const onMove = (mv: MouseEvent) => {
      const w = Math.min(620, Math.max(280, startW - (mv.clientX - startX)));
      latestW = Math.round(w);
      setRightWidth(w);
      localStorage.setItem('logos_right_w', String(latestW));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      void syncAccountPrefs({ prefs: { right_width: latestW } });
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const ensureCloudWriteAllowed = useCallback(
    (targetStorage?: 'local' | 'cloud'): boolean => {
      if (webCloudOnly) {
        if (!cloudUser) {
          dialog.toast('网页端游客不能保存文档，请先登录 Holos 账号', 'warn');
          setShowAuth(true);
          return false;
        }
        return true;
      }
      if (targetStorage === 'cloud' && !cloudUser) {
        setShowAuth(true);
        return false;
      }
      return true;
    },
    [webCloudOnly, cloudUser, dialog],
  );

  const handleNewDoc = async (
    bookId?: string,
    storage: 'local' | 'cloud' = 'local',
    groupName = '',
    docKind: 'markdown' | 'fdoc' | 'resume' | 'sheet' | 'quotes' | 'plan' | 'handwriting' = 'markdown',
    collectionId = '',
  ) => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) return;
    let nextTitle = nextUntitledDocTitle(docs);
    let content = `# ${nextTitle}\n\n在这里输入 Markdown 与公式 $E = mc^2$。\n`;
    let forceExt: '.md' | '.fdoc.md' | '.resume.md' | '.sheet.md' | '.quotes.md' | '.plan.md' | '.lhw' = '.md';
    if (docKind === 'plan') {
      nextTitle = '新计划表';
      content = defaultPlanDocumentContent(nextTitle);
      forceExt = '.plan.md';
    } else if (docKind === 'fdoc' || docKind === 'resume') {
      nextTitle = '格式化文档';
      content = wrapResumeDocument(buildPresetResumeDSL('classic_grid', undefined, 'charcoal'));
      forceExt = '.fdoc.md';
    } else if (docKind === 'sheet') {
      nextTitle = '数据表格';
      content = serializeSheetDoc(createEmptySheetDoc(nextTitle));
      forceExt = '.sheet.md';
    } else if (docKind === 'quotes') {
      nextTitle = '智者知明';
      content = serializeQuotesDoc(createEmptyQuotesDoc(nextTitle));
      forceExt = '.quotes.md';
    } else if (docKind === 'handwriting') {
      nextTitle = '手写笔记';
      content = serializeHandwritingDoc(createEmptyHandwritingDoc(nextTitle));
      forceExt = '.lhw';
    }
    const unified = deriveUnifiedDocMeta(content, '', undefined, nextTitle, forceExt);
    const payload = {
      collection_id: !bookId && collectionId ? collectionId : undefined,
      book_id: bookId || '',
      group_name: groupName || '',
      path: unified.path,
      title: unified.title,
      content,
    };
    try {
      let created: Document;
      if (effectiveStorage === 'cloud') {
        created = await api.createCloudDoc(payload);
        await refreshAccount();
      } else {
        created = await browserLocalStore.createDoc(payload);
      }
      await refreshCollections();
      await refreshBooks();
      await refreshDocs('');
      setActiveDoc(created);
      setCenterMode('kb');
      setMobilePane('center');
    } catch (e: any) {
      if (!handleKBLockError(e, effectiveStorage, () => handleNewDoc(bookId, storage, groupName, docKind, collectionId))) {
        dialog.toast(e.message || '新建文档失败', 'error');
      }
    }
  };

  const handleSaveDoc = async (
    id: string,
    bookId: string,
    groupName: string,
    title: string,
    path: string,
    content: string,
    storage: 'local' | 'cloud' = 'local',
  ): Promise<boolean> => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) return false;
    const unified = deriveUnifiedDocMeta(content, path, undefined, title);
    try {
      let updated: Document;
      if (effectiveStorage === 'cloud') {
        updated = await api.updateCloudDoc(id, {
          book_id: bookId,
          group_name: groupName,
          title: unified.title,
          path: unified.path,
          content,
          summary: '用户保存编辑',
        });
        await refreshAccount();
      } else {
        updated = await browserLocalStore.updateDoc(id, {
          book_id: bookId,
          group_name: groupName,
          title: unified.title,
          path: unified.path,
          content,
          summary: '用户保存编辑',
        });
      }
      setActiveDoc(updated);
      await refreshCollections();
      await refreshBooks();
      await refreshDocs();
      dialog.toast('文档已保存', 'success');
      return true;
    } catch (e: any) {
      if (!handleKBLockError(e, effectiveStorage, async () => {
        await handleSaveDoc(id, bookId, groupName, title, path, content, storage);
      })) {
        dialog.toast(e.message || '保存失败', 'error');
      }
      return false;
    }
  };

  const handleDeleteDoc = async (id: string, storage: 'local' | 'cloud' = 'local') => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) return;
    try {
      if (effectiveStorage === 'cloud') {
        await api.deleteCloudDoc(id);
        await refreshAccount();
      } else {
        await browserLocalStore.deleteDoc(id);
      }
      clearDocDraft(makeDocMemoryKey(id, effectiveStorage));
      await refreshCollections();
      await refreshBooks();
      const list = await refreshDocs();
      if (activeDoc?.id === id) {
        const activeList = list.filter((d) => !isDocEffectivelyArchived(d, booksRef.current, collectionsRef.current));
        if (activeList.length > 0) {
          const next = pickInitialDoc(activeList) || activeList[0];
          await selectDoc(next.id, next.storage || (webCloudOnly ? 'cloud' : 'local'));
        } else {
          setActiveDoc(null);
        }
      }
      dialog.toast('文档已删除', 'info');
    } catch (e: any) {
      if (!handleKBLockError(e, effectiveStorage, () => handleDeleteDoc(id, storage))) {
        dialog.toast(e.message || '删除失败', 'error');
      }
    }
  };

  const handleCreateBook = async (payload: {
    collection_id?: string;
    title: string;
    author: string;
    cover: string;
    description: string;
    storage: 'local' | 'cloud';
  }) => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : payload.storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) {
      throw new Error('请先登录 Holos 账号');
    }
    try {
      if (effectiveStorage === 'cloud') {
        await api.createCloudBook({
          collection_id: payload.collection_id || undefined,
          title: payload.title,
          author: payload.author,
          cover: payload.cover,
          description: payload.description,
        });
        await refreshAccount();
      } else {
        await browserLocalStore.createBook(payload);
      }
      await refreshCollections();
      await refreshBooks();
    } catch (e: any) {
      if (!handleKBLockError(e, effectiveStorage, () => handleCreateBook(payload))) {
        dialog.toast(e.message || '创建书籍失败', 'error');
      }
      throw e;
    }
  };

  const handleUpdateBook = async (
    id: string,
    payload: { title: string; author: string; cover: string; description: string },
    storage: 'local' | 'cloud' = 'local',
  ) => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) {
      throw new Error('请先登录 Holos 账号');
    }
    try {
      if (effectiveStorage === 'cloud') {
        await api.updateCloudBook(id, payload);
        await refreshAccount();
      } else {
        await browserLocalStore.updateBook(id, payload);
      }
      await refreshBooks();
    } catch (e: any) {
      if (!handleKBLockError(e, effectiveStorage, () => handleUpdateBook(id, payload, storage))) {
        dialog.toast(e.message || '更新书籍失败', 'error');
      }
      throw e;
    }
  };

  const handleDeleteBook = async (id: string, deleteDocs: boolean, storage: 'local' | 'cloud' = 'local') => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) {
      throw new Error('请先登录 Holos 账号');
    }
    try {
      if (effectiveStorage === 'cloud') {
        await api.deleteCloudBook(id, deleteDocs);
        await refreshAccount();
      } else {
        await browserLocalStore.deleteBook(id, deleteDocs);
      }
      await refreshBooks();
      const list = await refreshDocs();
      if (activeDoc && activeDoc.book_id === id && deleteDocs) {
        if (list.length > 0) await selectDoc(list[0].id, list[0].storage || (webCloudOnly ? 'cloud' : 'local'));
        else setActiveDoc(null);
      } else if (activeDoc && activeDoc.book_id === id && !deleteDocs) {
        const refreshed = await loadDocContent({ id: activeDoc.id, storage: effectiveStorage });
        if (refreshed) setActiveDoc(refreshed);
      }
    } catch (e: any) {
      if (!handleKBLockError(e, effectiveStorage, () => handleDeleteBook(id, deleteDocs, storage))) {
        dialog.toast(e.message || '删除书籍失败', 'error');
      }
      throw e;
    }
  };

  const handleBatchMoveDocs = async (
    targetDocs: DocSummary[],
    targetBookId: string | undefined,
    targetGroupName: string | undefined,
  ) => {
    if (targetDocs.length === 0) return;
    const cloudIds = targetDocs.filter((d) => (d.storage || 'local') === 'cloud' || webCloudOnly).map((d) => d.id);
    const localIds = webCloudOnly ? [] : targetDocs.filter((d) => (d.storage || 'local') !== 'cloud').map((d) => d.id);
    if (cloudIds.length > 0 && !ensureCloudWriteAllowed('cloud')) return;
    const taskId = taskStatus.start({ title: '批量移动文档', detail: `共 ${targetDocs.length} 篇` });
    try {
      const movedList: Document[] = [];
      if (cloudIds.length > 0) {
        const res = await api.batchMoveCloudDocs(cloudIds, targetBookId, targetGroupName);
        movedList.push(...res);
        await refreshAccount();
      }
      if (localIds.length > 0) {
        const res = await browserLocalStore.batchMoveDocs(localIds, targetBookId, targetGroupName);
        movedList.push(...res);
      }
      await refreshBooks();
      await refreshDocs();
      if (activeDoc) {
        const hit = movedList.find((m) => m.id === activeDoc.id);
        if (hit) setActiveDoc(hit);
      }
      taskStatus.finish(taskId, `已移动 ${movedList.length} 篇文档`);
      dialog.toast(`已移动 ${movedList.length} 篇文档`, 'success');
    } catch (e: any) {
      taskStatus.fail(taskId, e?.message || '批量移动失败');
      dialog.toast(e?.message || '批量移动失败', 'error');
    }
  };

  const handleBatchRenameDocs = async (items: { doc: DocSummary; title: string }[]) => {
    if (items.length === 0) return;
    const cloudItems = items
      .filter((it) => (it.doc.storage || 'local') === 'cloud' || webCloudOnly)
      .map((it) => ({ id: it.doc.id, title: it.title }));
    const localItems = webCloudOnly
      ? []
      : items
          .filter((it) => (it.doc.storage || 'local') !== 'cloud')
          .map((it) => ({ id: it.doc.id, title: it.title }));
    if (cloudItems.length > 0 && !ensureCloudWriteAllowed('cloud')) return;
    const taskId = taskStatus.start({ title: '批量重命名文档', detail: `共 ${items.length} 篇` });
    try {
      const updatedList: Document[] = [];
      if (cloudItems.length > 0) {
        const res = await api.batchRenameCloudDocs(cloudItems);
        updatedList.push(...res);
        await refreshAccount();
      }
      if (localItems.length > 0) {
        const res = await browserLocalStore.batchRenameDocs(localItems);
        updatedList.push(...res);
      }
      await refreshBooks();
      await refreshDocs();
      if (activeDoc) {
        const hit = updatedList.find((u) => u.id === activeDoc.id);
        if (hit) setActiveDoc(hit);
      }
      taskStatus.finish(taskId, `已重命名 ${updatedList.length} 篇文档`);
      dialog.toast(`已重命名 ${updatedList.length} 篇文档`, 'success');
    } catch (e: any) {
      taskStatus.fail(taskId, e?.message || '重命名失败');
      dialog.toast(e?.message || '重命名失败', 'error');
    }
  };

  const handleBatchDeleteDocs = async (targetDocs: DocSummary[]) => {
    if (targetDocs.length === 0) return;
    const cloudIds = targetDocs.filter((d) => (d.storage || 'local') === 'cloud' || webCloudOnly).map((d) => d.id);
    const localIds = webCloudOnly ? [] : targetDocs.filter((d) => (d.storage || 'local') !== 'cloud').map((d) => d.id);
    if (cloudIds.length > 0 && !ensureCloudWriteAllowed('cloud')) return;
    const taskId = taskStatus.start({ title: '批量删除文档', detail: `共 ${targetDocs.length} 篇` });
    try {
      let deleted = 0;
      if (cloudIds.length > 0) {
        deleted += await api.batchDeleteCloudDocs(cloudIds);
        await refreshAccount();
      }
      if (localIds.length > 0) {
        deleted += await browserLocalStore.batchDeleteDocs(localIds);
      }
      for (const cid of cloudIds) clearDocDraft(makeDocMemoryKey(cid, 'cloud'));
      for (const lid of localIds) clearDocDraft(makeDocMemoryKey(lid, 'local'));
      await refreshBooks();
      const list = await refreshDocs();
      if (activeDoc && (cloudIds.includes(activeDoc.id) || localIds.includes(activeDoc.id))) {
        const activeList = list.filter((d) => !isDocEffectivelyArchived(d, booksRef.current));
        if (activeList.length > 0) {
          const next = pickInitialDoc(activeList) || activeList[0];
          await selectDoc(next.id, next.storage || (webCloudOnly ? 'cloud' : 'local'));
        } else {
          setActiveDoc(null);
        }
      }
      taskStatus.finish(taskId, `已删除 ${deleted} 篇文档`);
      dialog.toast(`已删除 ${deleted} 篇文档`, 'info');
    } catch (e: any) {
      taskStatus.fail(taskId, e?.message || '批量删除文档失败');
      dialog.toast(e?.message || '批量删除文档失败', 'error');
    }
  };

  const handleBatchRenameBooks = async (items: { book: Book; title: string }[]) => {
    if (items.length === 0) return;
    const cloudItems = items
      .filter((it) => (it.book.storage || 'local') === 'cloud' || webCloudOnly)
      .map((it) => ({ id: it.book.id, title: it.title }));
    const localItems = webCloudOnly
      ? []
      : items
          .filter((it) => (it.book.storage || 'local') !== 'cloud')
          .map((it) => ({ id: it.book.id, title: it.title }));
    if (cloudItems.length > 0 && !ensureCloudWriteAllowed('cloud')) return;
    try {
      let renamed = 0;
      if (cloudItems.length > 0) {
        const res = await api.batchRenameCloudBooks(cloudItems);
        renamed += res.length;
        await refreshAccount();
      }
      if (localItems.length > 0) {
        const res = await browserLocalStore.batchRenameBooks(localItems);
        renamed += res.length;
      }
      await refreshBooks();
      await refreshDocs();
      dialog.toast(`已重命名 ${renamed} 本书籍`, 'success');
    } catch (e: any) {
      dialog.toast(e?.message || '批量重命名书籍失败', 'error');
    }
  };

  const handleBatchDeleteBooks = async (targetBooks: Book[], deleteDocs: boolean) => {
    if (targetBooks.length === 0) return;
    const cloudIds = targetBooks.filter((b) => (b.storage || 'local') === 'cloud' || webCloudOnly).map((b) => b.id);
    const localIds = webCloudOnly ? [] : targetBooks.filter((b) => (b.storage || 'local') !== 'cloud').map((b) => b.id);
    if (cloudIds.length > 0 && !ensureCloudWriteAllowed('cloud')) return;
    try {
      let deleted = 0;
      if (cloudIds.length > 0) {
        deleted += await api.batchDeleteCloudBooks(cloudIds, deleteDocs);
        await refreshAccount();
      }
      if (localIds.length > 0) {
        deleted += await browserLocalStore.batchDeleteBooks(localIds, deleteDocs);
      }
      await refreshBooks();
      const list = await refreshDocs();
      if (activeDoc && activeDoc.book_id && (cloudIds.includes(activeDoc.book_id) || localIds.includes(activeDoc.book_id))) {
        if (deleteDocs) {
          if (list.length > 0) await selectDoc(list[0].id, list[0].storage || (webCloudOnly ? 'cloud' : 'local'));
          else setActiveDoc(null);
        } else {
          const refreshed = await loadDocContent({ id: activeDoc.id, storage: activeDoc.storage || 'local' });
          if (refreshed) setActiveDoc(refreshed);
        }
      }
      dialog.toast(`已删除 ${deleted} 本书籍`, 'info');
    } catch (e: any) {
      dialog.toast(e?.message || '批量删除书籍失败', 'error');
    }
  };

  const handleArchiveDoc = async (id: string, archived: boolean, storage: 'local' | 'cloud' = 'local') => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) return;
    try {
      if (effectiveStorage === 'cloud') {
        await api.setCloudDocArchived(id, archived);
        await refreshAccount();
      } else {
        await browserLocalStore.setDocArchived(id, archived);
      }
      if (archived) {
        docCacheRef.current.delete(`${effectiveStorage}:${id}`);
        setDocRefs((prev) => prev.filter((x) => x.id !== id));
        if (activeDoc?.id === id) {
          setActiveDoc(null);
        }
      }
      await refreshBooks();
      await refreshDocs();
      dialog.toast(archived ? '文档已归档（已禁止浏览与引用）' : '文档已取消归档', 'success');
    } catch (e: any) {
      dialog.toast(e?.message || '归档操作失败', 'error');
    }
  };

  const handleBatchArchiveDocs = async (targetDocs: DocSummary[], archived: boolean) => {
    if (targetDocs.length === 0) return;
    const cloudIds = targetDocs.filter((d) => (d.storage || 'local') === 'cloud' || webCloudOnly).map((d) => d.id);
    const localIds = webCloudOnly ? [] : targetDocs.filter((d) => (d.storage || 'local') !== 'cloud').map((d) => d.id);
    if (cloudIds.length > 0 && !ensureCloudWriteAllowed('cloud')) return;
    try {
      const updatedList: Document[] = [];
      if (cloudIds.length > 0) {
        updatedList.push(...(await api.batchArchiveCloudDocs(cloudIds, archived)));
        await refreshAccount();
      }
      if (localIds.length > 0) {
        updatedList.push(...(await browserLocalStore.batchArchiveDocs(localIds, archived)));
      }
      if (archived) {
        const archivedSet = new Set(updatedList.map((u) => u.id));
        for (const u of updatedList) {
          docCacheRef.current.delete(`${u.storage || 'local'}:${u.id}`);
        }
        setDocRefs((prev) => prev.filter((x) => !archivedSet.has(x.id)));
        if (activeDoc && archivedSet.has(activeDoc.id)) {
          setActiveDoc(null);
        }
      }
      await refreshBooks();
      await refreshDocs();
      dialog.toast(archived ? `已归档 ${updatedList.length} 篇文档` : `已恢复 ${updatedList.length} 篇文档`, 'success');
    } catch (e: any) {
      dialog.toast(e?.message || '批量归档文档失败', 'error');
    }
  };

  const handleArchiveBook = async (id: string, archived: boolean, storage: 'local' | 'cloud' = 'local') => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) return;
    try {
      if (effectiveStorage === 'cloud') {
        await api.setCloudBookArchived(id, archived);
        await refreshAccount();
      } else {
        await browserLocalStore.setBookArchived(id, archived);
      }
      if (archived) {
        setDocRefs((prev) => prev.filter((x) => x.book_id !== id));
        if (activeDoc?.book_id === id) {
          setActiveDoc(null);
        }
      }
      await refreshBooks();
      await refreshDocs();
      dialog.toast(archived ? '书籍已归档（含下属章节禁止浏览与引用）' : '书籍已取消归档', 'success');
    } catch (e: any) {
      if (!handleKBLockError(e, effectiveStorage, () => handleArchiveBook(id, archived, storage))) {
        dialog.toast(e?.message || '书籍归档操作失败', 'error');
      }
    }
  };

  const handleBatchArchiveBooks = async (targetBooks: Book[], archived: boolean) => {
    if (targetBooks.length === 0) return;
    const cloudIds = targetBooks.filter((b) => (b.storage || 'local') === 'cloud' || webCloudOnly).map((b) => b.id);
    const localIds = webCloudOnly ? [] : targetBooks.filter((b) => (b.storage || 'local') !== 'cloud').map((b) => b.id);
    if (cloudIds.length > 0 && !ensureCloudWriteAllowed('cloud')) return;
    try {
      let count = 0;
      if (cloudIds.length > 0) {
        const res = await api.batchArchiveCloudBooks(cloudIds, archived);
        count += res.length;
        await refreshAccount();
      }
      if (localIds.length > 0) {
        const res = await browserLocalStore.batchArchiveBooks(localIds, archived);
        count += res.length;
      }
      if (archived) {
        const bSet = new Set([...cloudIds, ...localIds]);
        setDocRefs((prev) => prev.filter((x) => !x.book_id || !bSet.has(x.book_id)));
        if (activeDoc?.book_id && bSet.has(activeDoc.book_id)) {
          setActiveDoc(null);
        }
      }
      await refreshCollections();
      await refreshBooks();
      await refreshDocs();
      dialog.toast(archived ? `已归档 ${count} 本书籍` : `已恢复 ${count} 本书籍`, 'success');
    } catch (e: any) {
      dialog.toast(e?.message || '批量归档书籍失败', 'error');
    }
  };

  const handleCreateCollection = async (payload: {
    title: string;
    author: string;
    cover: string;
    description: string;
    storage: 'local' | 'cloud';
  }) => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : payload.storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) {
      throw new Error('请先登录 Holos 账号');
    }
    try {
      if (effectiveStorage === 'cloud') {
        await api.createCloudCollection({
          title: payload.title,
          author: payload.author,
          cover: payload.cover,
          description: payload.description,
        });
        await refreshAccount();
      } else {
        await browserLocalStore.createCollection(payload);
      }
      await refreshCollections();
    } catch (e: any) {
      dialog.toast(e?.message || '创建合集失败', 'error');
      throw e;
    }
  };

  const handleUpdateCollection = async (
    id: string,
    payload: { title: string; author: string; cover: string; description: string },
    storage: 'local' | 'cloud' = 'local',
  ) => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) return;
    try {
      if (effectiveStorage === 'cloud') {
        await api.updateCloudCollection(id, payload);
        await refreshAccount();
      } else {
        await browserLocalStore.updateCollection(id, payload);
      }
      await refreshCollections();
      dialog.toast('合集信息已更新', 'success');
    } catch (e: any) {
      if (!handleKBLockError(e, effectiveStorage, () => handleUpdateCollection(id, payload, storage))) {
        dialog.toast(e?.message || '更新合集失败', 'error');
      }
    }
  };

  const handleDeleteCollection = async (id: string, deleteContents: boolean, storage: 'local' | 'cloud' = 'local') => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) return;
    try {
      const removedBookIds = new Set(booksRef.current.filter((b) => b.collection_id === id && (b.storage || 'local') === effectiveStorage).map((b) => b.id));
      if (effectiveStorage === 'cloud') {
        await api.deleteCloudCollection(id, deleteContents);
        await refreshAccount();
      } else {
        await browserLocalStore.deleteCollection(id, deleteContents);
      }
      await refreshCollections();
      await refreshBooks();
      const list = await refreshDocs();
      if (
        deleteContents &&
        activeDocRef.current &&
        (activeDocRef.current.storage || 'local') === effectiveStorage &&
        (activeDocRef.current.collection_id === id || (activeDocRef.current.book_id && removedBookIds.has(activeDocRef.current.book_id)))
      ) {
        const activeList = list.filter((d) => !isDocEffectivelyArchived(d, booksRef.current, collectionsRef.current));
        if (activeList.length > 0) {
          const next = pickInitialDoc(activeList) || activeList[0];
          await selectDoc(next.id, next.storage || (webCloudOnly ? 'cloud' : 'local'));
        } else {
          setActiveDoc(null);
        }
      }
      dialog.toast(deleteContents ? '合集及内部书籍文档已删除' : '合集已解散（内部书籍文档已移出到根目录）', 'info');
    } catch (e: any) {
      if (!handleKBLockError(e, effectiveStorage, () => handleDeleteCollection(id, deleteContents, storage))) {
        dialog.toast(e?.message || '删除合集失败', 'error');
      }
    }
  };

  const handleArchiveCollection = async (id: string, archived: boolean, storage: 'local' | 'cloud' = 'local') => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) return;
    try {
      if (effectiveStorage === 'cloud') {
        await api.setCloudCollectionArchived(id, archived);
        await refreshAccount();
      } else {
        await browserLocalStore.setCollectionArchived(id, archived);
      }
      if (archived) {
        const colBookIds = new Set(booksRef.current.filter((b) => b.collection_id === id && (b.storage || 'local') === effectiveStorage).map((b) => b.id));
        setDocRefs((prev) =>
          prev.filter((x) => {
            if ((x.storage || 'local') !== effectiveStorage) return true;
            return x.collection_id !== id && (!x.book_id || !colBookIds.has(x.book_id));
          }),
        );
        if (
          activeDocRef.current &&
          (activeDocRef.current.storage || 'local') === effectiveStorage &&
          (activeDocRef.current.collection_id === id || (activeDocRef.current.book_id && colBookIds.has(activeDocRef.current.book_id)))
        ) {
          setActiveDoc(null);
        }
      }
      await refreshCollections();
      await refreshBooks();
      await refreshDocs();
      dialog.toast(archived ? '合集已归档（含下属书籍与文档禁止浏览与引用）' : '合集已取消归档', 'success');
    } catch (e: any) {
      if (!handleKBLockError(e, effectiveStorage, () => handleArchiveCollection(id, archived, storage))) {
        dialog.toast(e?.message || '合集归档操作失败', 'error');
      }
    }
  };

  const handleMoveBookToCollection = async (bookId: string, collectionId: string, storage: 'local' | 'cloud' = 'local') => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) return;
    try {
      if (effectiveStorage === 'cloud') {
        await api.moveCloudBookToCollection(bookId, collectionId);
        await refreshAccount();
      } else {
        await browserLocalStore.moveBookToCollection(bookId, collectionId);
      }
      await refreshCollections();
      await refreshBooks();
      await refreshDocs();
      if (activeDocRef.current?.book_id === bookId) {
        const reloaded = await loadDocContent(activeDocRef.current);
        if (reloaded) setActiveDoc(reloaded);
      }
      dialog.toast(collectionId ? '已将书籍移入合集' : '已将书籍移出合集', 'success');
    } catch (e: any) {
      if (!handleKBLockError(e, effectiveStorage, () => handleMoveBookToCollection(bookId, collectionId, storage))) {
        dialog.toast(e?.message || '移动书籍所属合集失败', 'error');
      }
    }
  };

  const handleBatchMoveDocsToCollection = async (targetDocs: DocSummary[], collectionId: string) => {
    if (targetDocs.length === 0) return;
    const cloudIds = targetDocs.filter((d) => (d.storage || 'local') === 'cloud' || webCloudOnly).map((d) => d.id);
    const localIds = webCloudOnly ? [] : targetDocs.filter((d) => (d.storage || 'local') !== 'cloud').map((d) => d.id);
    if (cloudIds.length > 0 && !ensureCloudWriteAllowed('cloud')) return;
    try {
      if (cloudIds.length > 0) {
        await api.batchMoveCloudDocsToCollection(cloudIds, collectionId);
        await refreshAccount();
      }
      if (localIds.length > 0) {
        await browserLocalStore.batchMoveDocsToCollection(localIds, collectionId);
      }
      await refreshCollections();
      await refreshBooks();
      await refreshDocs();
      if (activeDocRef.current && targetDocs.some((d) => d.id === activeDocRef.current?.id)) {
        const reloaded = await loadDocContent(activeDocRef.current);
        if (reloaded) setActiveDoc(reloaded);
      }
      dialog.toast(collectionId ? '已将所选文档移入合集' : '已将所选文档移至根目录', 'success');
    } catch (e: any) {
      const errStorage: 'local' | 'cloud' = cloudIds.length > 0 && localIds.length === 0 ? 'cloud' : 'local';
      if (!handleKBLockError(e, errStorage, () => handleBatchMoveDocsToCollection(targetDocs, collectionId))) {
        dialog.toast(e?.message || '移动文档至合集失败', 'error');
      }
    }
  };

  const handleShareCollection = async (col: Collection) => {
    if (!cloudUser) {
      dialog.toast('请先登录 Holos 账号后再发布合集到共享区', 'warn');
      setShowAuth(true);
      return;
    }
    const cStorage = col.storage || 'local';
    const colBooksAll = booksRef.current.filter((b) => b.collection_id === col.id && (b.storage || 'local') === cStorage);
    const colBookIds = new Set(colBooksAll.map((b) => b.id));
    const colDocsAll = docsRef.current.filter(
      (d) => (d.storage || 'local') === cStorage && (d.collection_id === col.id || (d.book_id && colBookIds.has(d.book_id))),
    );
    if (
      col.has_password ||
      colBooksAll.some((b) => b.has_password) ||
      colDocsAll.some((d) => d.has_password) ||
      (cStorage === 'local' && (await browserLocalStore.isCollectionShareProtected(col.id)))
    ) {
      dialog.toast('包含密码保护的合集、下属书籍或文档不允许发布到共享区', 'warn');
      return;
    }
    try {
      const { booksPayload, docsPayload } = await collectCollectionSharePayload(col);
      setQuickSharePrefill({
        kind: 'collection',
        sourceCollectionId: col.id,
        sourceStorage: cStorage,
        title: col.title,
        author: col.author || cloudUser.display_name || cloudUser.username,
        cover: col.cover || '',
        description: col.description || '',
        tags: col.tags || [],
        collectionBooks: booksPayload,
        collectionDocs: docsPayload,
      });
    } catch (e: any) {
      if (!handleKBLockError(e, cStorage)) {
        dialog.toast(e?.message || '读取合集内容失败', 'error');
      }
    }
  };

  const handleShareDocSummary = async (d: DocSummary) => {
    if (!cloudUser) {
      dialog.toast('请先登录 Holos 账号后再发布文档到共享区', 'warn');
      setShowAuth(true);
      return;
    }
    const dStorage = d.storage || 'local';
    const parentBook = booksRef.current.find((b) => b.id === d.book_id);
    const effColId = d.collection_id || parentBook?.collection_id || '';
    const parentCol = collectionsRef.current.find((c) => c.id === effColId && (c.storage || 'local') === dStorage);
    if (
      d.has_password ||
      d.book_has_password ||
      d.collection_has_password ||
      parentBook?.has_password ||
      parentCol?.has_password ||
      (dStorage === 'local' && (await browserLocalStore.isDocShareProtected(d.id)))
    ) {
      dialog.toast('已设置密码保护的文档（含所属书籍/合集设密）不允许发布到共享区', 'warn');
      return;
    }
    let full: Document | null = null;
    try {
      full = await loadDocContent(d, undefined, true);
    } catch (e: any) {
      if (!handleKBLockError(e, dStorage, () => handleShareDocSummary(d))) {
        dialog.toast(e?.message || '读取文档内容失败', 'error');
      }
      return;
    }
    if (!full) {
      dialog.toast('读取文档内容失败', 'error');
      return;
    }
    setQuickSharePrefill({
      kind: 'doc',
      sourceDocId: full.id,
      sourceStorage: full.storage || 'local',
      title: full.title,
      tags: full.tags || [],
      content: full.content,
    });
  };

  const handlePullDocShareSummary = async (d: DocSummary) => {
    const full = await loadDocContent(d);
    if (!full) return;
    await handlePullDocShareUpdate(full);
  };

  const handlePushDocShareSummary = async (d: DocSummary, linkedShare: ShareItem) => {
    const full = await loadDocContent(d);
    if (!full) return;
    await handlePushDocShareUpdate(full, linkedShare);
  };

  const handleRevealDocSummary = async (d: DocSummary) => {
    await handleRevealDoc({ ...d, content: '', created_at: d.updated_at });
  };

  const handleReorderBookDocs = async (
    bookId: string,
    docIds: string[],
    sortMode: 'manual' | 'name' | 'date',
    storage: 'local' | 'cloud' = 'local',
  ) => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) return;
    try {
      if (effectiveStorage === 'cloud') {
        await api.reorderCloudBookDocs(bookId, docIds, sortMode);
      } else {
        await browserLocalStore.reorderBookDocs(bookId, docIds, sortMode);
      }
      await refreshBooks();
      await refreshDocs();
    } catch (e: any) {
      if (!handleKBLockError(e, effectiveStorage, () => handleReorderBookDocs(bookId, docIds, sortMode, storage))) {
        dialog.toast(e.message || '排序保存失败', 'error');
      }
    }
  };

  const handleRenameBookGroup = async (
    bookId: string,
    oldGroup: string,
    newGroup: string,
    storage: 'local' | 'cloud' = 'local',
  ) => {
    const effectiveStorage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : storage;
    if (!ensureCloudWriteAllowed(effectiveStorage)) return;
    try {
      if (effectiveStorage === 'cloud') {
        await api.renameCloudBookGroup(bookId, oldGroup, newGroup);
      } else {
        await browserLocalStore.renameBookGroup(bookId, oldGroup, newGroup);
      }
      await refreshDocs();
      if (activeDoc && activeDoc.book_id === bookId && (activeDoc.group_name || '') === oldGroup) {
        setActiveDoc({ ...activeDoc, group_name: newGroup });
      }
    } catch (e: any) {
      dialog.toast(e.message || '重命名分组失败', 'error');
    }
  };

  const handleManageBookPassword = useCallback(
    async (book: Book, mode: 'unlock' | 'set' | 'remove' | 'relock') => {
      const storage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : book.storage || 'local';
      if (!ensureCloudWriteAllowed(storage)) return;
      if (mode === 'relock') {
        try {
          if (storage === 'cloud') await api.securityRelock({ target_type: 'book', target_id: book.id });
          else await browserLocalStore.relockBook(book.id);
          for (const [k, d] of docCacheRef.current.entries()) {
            if (d.book_id === book.id && (d.storage || 'local') === storage) docCacheRef.current.delete(k);
          }
          if (activeDocRef.current?.book_id === book.id && (activeDocRef.current.storage || 'local') === storage) {
            setActiveDoc(null);
          }
          await refreshBooks();
          await refreshDocs();
          dialog.toast(`已立即锁定书籍《${book.title}》`, 'info');
        } catch (e: any) {
          dialog.toast(e?.message || '锁定失败', 'error');
        }
        return;
      }
      setKbPwdModal({
        open: true,
        mode,
        targetType: 'book',
        targetId: book.id,
        title: book.title,
        storage,
        hasExisting: !!book.has_password,
      });
    },
    [dialog, ensureCloudWriteAllowed, refreshBooks, refreshDocs, webCloudOnly],
  );

  const handleManageCollectionPassword = useCallback(
    async (col: Collection, mode: 'unlock' | 'set' | 'remove' | 'relock') => {
      const storage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : col.storage || 'local';
      if (!ensureCloudWriteAllowed(storage)) return;
      if (mode === 'relock') {
        try {
          if (storage === 'cloud') await api.securityRelock({ target_type: 'collection', target_id: col.id });
          else await browserLocalStore.relockCollection(col.id);
          const colBookIds = new Set(
            booksRef.current.filter((b) => b.collection_id === col.id && (b.storage || 'local') === storage).map((b) => b.id),
          );
          for (const [k, d] of docCacheRef.current.entries()) {
            if ((d.storage || 'local') === storage && (d.collection_id === col.id || (d.book_id && colBookIds.has(d.book_id)))) {
              docCacheRef.current.delete(k);
            }
          }
          if (
            activeDocRef.current &&
            (activeDocRef.current.storage || 'local') === storage &&
            (activeDocRef.current.collection_id === col.id ||
              (activeDocRef.current.book_id && colBookIds.has(activeDocRef.current.book_id)))
          ) {
            setActiveDoc(null);
          }
          await refreshCollections();
          await refreshBooks();
          await refreshDocs();
          dialog.toast(`已立即锁定合集《${col.title}》`, 'info');
        } catch (e: any) {
          dialog.toast(e?.message || '锁定失败', 'error');
        }
        return;
      }
      setKbPwdModal({
        open: true,
        mode,
        targetType: 'collection',
        targetId: col.id,
        title: col.title,
        storage,
        hasExisting: !!col.has_password,
      });
    },
    [dialog, ensureCloudWriteAllowed, refreshBooks, refreshCollections, refreshDocs, webCloudOnly],
  );

  const handleManageDocPassword = useCallback(
    async (doc: Pick<Document, 'id' | 'title' | 'storage' | 'has_password'>, mode: 'unlock' | 'set' | 'remove' | 'relock') => {
      const storage: 'local' | 'cloud' = webCloudOnly ? 'cloud' : doc.storage || 'local';
      if (!ensureCloudWriteAllowed(storage)) return;
      if (mode === 'relock') {
        try {
          if (storage === 'cloud') await api.securityRelock({ target_type: 'doc', target_id: doc.id });
          else await browserLocalStore.relockDoc(doc.id);
          docCacheRef.current.delete(`${storage}:${doc.id}`);
          if (activeDocRef.current?.id === doc.id && (activeDocRef.current.storage || 'local') === storage) {
            setActiveDoc(null);
          }
          await refreshBooks();
          await refreshDocs();
          dialog.toast(`已立即锁定文档《${doc.title}》`, 'info');
        } catch (e: any) {
          dialog.toast(e?.message || '锁定失败', 'error');
        }
        return;
      }
      setKbPwdModal({
        open: true,
        mode,
        targetType: 'doc',
        targetId: doc.id,
        title: doc.title,
        storage,
        hasExisting: !!doc.has_password,
      });
    },
    [dialog, ensureCloudWriteAllowed, refreshBooks, refreshDocs, webCloudOnly],
  );

  const handleExportBookPDF = async (book: Book, orderedDocs: DocSummary[]) => {
    const bStorage: 'local' | 'cloud' = book.storage || 'local';
    const totalSteps = Math.max(1, orderedDocs.length + 1);
    let cancelled = false;
    const taskId = taskStatus.start({
      title: `导出书籍 PDF《${book.title}》`,
      detail: `准备读取 ${orderedDocs.length} 个章节…`,
      current: 0,
      total: totalSteps,
      onCancel: () => {
        cancelled = true;
      },
    });
    try {
      const chapters: { title: string; group_name?: string; markdown: string }[] = [];
      for (let i = 0; i < orderedDocs.length; i++) {
        if (cancelled) return;
        const item = orderedDocs[i];
        taskStatus.update(taskId, {
          current: i,
          total: totalSteps,
          detail: `读取章节 ${i + 1}/${orderedDocs.length}：${item.title}`,
        });
        const full = await loadDocContent(item, undefined, true);
        if (cancelled) return;
        if (full) {
          chapters.push({
            title: full.title,
            group_name: full.group_name,
            markdown: full.content,
          });
        }
      }
      if (chapters.length === 0) {
        taskStatus.fail(taskId, '书籍内暂无文档可导出');
        dialog.toast('书籍内暂无文档可导出', 'warn');
        return;
      }
      taskStatus.update(taskId, {
        current: orderedDocs.length,
        total: totalSteps,
        detail: `正在排版生成 PDF（${chapters.length} 章）…`,
      });
      const res = await api.exportBookPDF({
        book_id: book.storage === 'cloud' ? book.id : undefined,
        title: book.title,
        author: book.author || 'Logos',
        cover: book.cover,
        description: book.description,
        docs: chapters,
      });
      if (cancelled) return;
      if (res?.pdf_url) {
        dispatchOpenFilePreview({
          filename: res.filename || `${book.title || 'logos_book'}.pdf`,
          url: resolveArtifactUrl(res.pdf_url),
          mimeType: 'application/pdf',
          exportPdfMeta: {
            pdf_url: res.pdf_url,
            pdf_path: res.pdf_path,
            filename: res.filename || `${book.title || 'logos_book'}.pdf`,
          },
        });
        taskStatus.finish(taskId, `书籍 PDF《${book.title}》导出完成`);
        dialog.toast('已生成书籍 PDF，已在窗口内打开', 'success');
      } else {
        taskStatus.finish(taskId, `书籍 PDF《${book.title}》处理完成`);
      }
    } catch (e: any) {
      if (handleKBLockError(e, bStorage, () => handleExportBookPDF(book, orderedDocs))) {
        taskStatus.fail(taskId, '含已锁定章节，等待输入密码解锁');
        return;
      }
      taskStatus.fail(taskId, e?.message || 'PDF 导出失败');
      dialog.toast('导出书籍 PDF 失败: ' + (e.message || '未知错误'), 'error');
    }
  };

  const handleSyncDocStorage = async (doc: Document, target: 'local' | 'cloud') => {
    if (webCloudOnly) {
      dialog.toast('网页端仅支持云端文档', 'info');
      return;
    }
    if (target === 'cloud' && !cloudUser) {
      setShowAuth(true);
      return;
    }
    try {
      const payload = { path: doc.path, title: doc.title, content: doc.content, tags: doc.tags };
      let created: Document;
      if (target === 'cloud') {
        created = await api.createCloudDoc(payload);
        await refreshAccount();
      } else {
        created = await browserLocalStore.createDoc(payload);
      }
      await refreshBooks();
      await refreshDocs();
      setActiveDoc(created);
      dialog.toast(target === 'cloud' ? '已同步备份到云端' : '已下载保存到本地', 'success');
    } catch (e: any) {
      dialog.toast(e.message || '同步失败', 'error');
    }
  };

  const handleRevealBook = async (b: Book) => {
    try {
      const res = await api.revealPath({ kind: 'book', id: b.id });
      if (res?.revealed_path) {
        dialog.toast(`已在资源管理器打开目录：${res.revealed_path}`, 'success');
      }
    } catch (e: any) {
      dialog.toast(e.message || '无法打开本地目录', 'error');
    }
  };

  const handleRevealDoc = async (d: Document) => {
    try {
      const res = await api.revealPath({ kind: 'doc', id: d.id });
      if (res?.revealed_path) {
        dialog.toast(`已在资源管理器定位文件：${res.revealed_path}`, 'success');
      }
    } catch (e: any) {
      dialog.toast(e.message || '无法打开本地文件路径', 'error');
    }
  };

  const handleApproveProposal = async (id: string, edited?: string) => {
    const res = await api.approveProposal(id, edited);
    await refreshProposals();
    await refreshCollections();
    await refreshBooks();
    await refreshDocs();
    await refreshAccount();
    if (res.doc) {
      setActiveDoc({ ...res.doc, storage: 'cloud' });
    }
  };

  const handleRejectProposal = async (id: string) => {
    await api.rejectProposal(id);
    await refreshProposals();
  };

  const handleInsertToActiveDoc = async (snippet: string) => {
    if (!activeDoc) return;
    const nextContent = activeDoc.content.trimEnd() + '\n' + snippet;
    await handleSaveDoc(
      activeDoc.id,
      activeDoc.book_id,
      activeDoc.group_name || '',
      activeDoc.title,
      activeDoc.path,
      nextContent,
      activeDoc.storage || 'local',
    );
    setCenterMode('kb');
    setMobilePane('center');
  };

  const handleReplaceDiagramInDoc = async (
    src: DiagramReplaceSource & { sourceContent?: string },
    nextEngine: string,
    nextCode: string,
  ): Promise<boolean> => {
    const targetDoc =
      activeDoc && activeDoc.id === src.docId && (activeDoc.storage || 'local') === src.storage
        ? { ...activeDoc, content: src.sourceContent ?? activeDoc.content }
        : await loadDocContent({ id: src.docId, storage: src.storage });
    if (!targetDoc) {
      dialog.toast('未能找到原文档，已无法替换原图，可改为插入当前文档。', 'error');
      return false;
    }
    const baseContent = src.sourceContent && targetDoc.id === src.docId ? src.sourceContent : targetDoc.content;
    const replaced = replaceDiagramOrImageInMarkdown(baseContent, src, nextEngine, nextCode);
    if (!replaced) {
      dialog.toast('未定位到文档中的原图块（可能已被手动修改），可点击“插入当前文档”。', 'info');
      return false;
    }
    await handleSaveDoc(
      targetDoc.id,
      targetDoc.book_id,
      targetDoc.group_name || '',
      targetDoc.title,
      targetDoc.path,
      replaced,
      targetDoc.storage || src.storage,
    );
    setCenterMode('kb');
    setMobilePane('center');
    return true;
  };

  const handleCreateDocFromTool = async (title: string, markdown: string): Promise<boolean> => {
    if (!ensureCloudWriteAllowed(webCloudOnly ? 'cloud' : cloudUser ? 'cloud' : 'local')) return false;
    const isPlan = hasPlanDocSuffix(title);
    const isSheet = !isPlan && hasSheetDocSuffix(title);
    const isQuotes = !isPlan && !isSheet && hasQuotesDocSuffix(title);
    const isResume = !isPlan && !isSheet && !isQuotes && isResumeMarkdownDoc(markdown || '', title);
    let normalizedContent = markdown || '';
    if (isResume) {
      const check = validateStrictResumeDoc(markdown, title);
      if (!check.valid || !check.body) {
        dialog.toast(check.error || '格式化文档格式不符合规范', 'error');
        return false;
      }
      normalizedContent = wrapResumeDocument(check.body);
    } else if (isSheet || isQuotes || isPlan) {
      normalizedContent = markdown || '';
    } else {
      const hasH1 = /^\s*#\s+[^\r\n]+/m.test(markdown || '');
      normalizedContent = hasH1 ? markdown : `# ${(title || '工具生成文档').trim()}\n\n${markdown || ''}`;
    }
    const forceExt: '.md' | '.fdoc.md' | '.sheet.md' | '.quotes.md' | '.plan.md' = isResume
      ? '.fdoc.md'
      : isSheet
        ? '.sheet.md'
        : isQuotes
          ? '.quotes.md'
          : isPlan
            ? '.plan.md'
            : '.md';
    const unified = deriveUnifiedDocMeta(
      normalizedContent,
      '',
      undefined,
      title || (isResume ? '格式化文档' : isSheet ? '数据表格' : isQuotes ? '智者知明' : isPlan ? '计划表' : '工具生成文档'),
      forceExt,
    );
    const dirPrefix = isResume ? '格式化文档' : isSheet ? '表格' : isQuotes ? '语录' : isPlan ? '计划' : '转换与输出';
    const payload = {
      path: `${dirPrefix}/${unified.path}`,
      title: unified.title,
      content: normalizedContent,
    };
    let created: Document;
    if (webCloudOnly || cloudUser) {
      created = await api.createCloudDoc(payload);
      await refreshAccount();
    } else {
      created = await browserLocalStore.createDoc(payload);
    }
    await refreshDocs('');
    setActiveDoc(created);
    if (isResume) {
      setPrefillTool({
        toolId: 'resume',
        input: { action: 'saved_kb', doc_id: created.id, title: created.title },
        nonce: Date.now(),
      });
    } else if (isQuotes) {
      setPrefillTool({
        toolId: 'sage_quotes',
        input: { action: 'saved_kb', doc_id: created.id, title: created.title, updated_at: created.updated_at },
        nonce: Date.now(),
      });
    }
    if (!isQuotes) {
      setCenterMode('kb');
      setMobilePane('center');
    }
    return true;
  };

  const handleUpdateKBDocFromTool = async (docId: string, title: string, markdown: string) => {
    const useCloud = webCloudOnly || !!cloudUser;
    if (!ensureCloudWriteAllowed(useCloud ? 'cloud' : 'local')) return;
    const existingSummary = docs.find((d) => d.id === docId);
    const check = validateStrictResumeDoc(markdown, existingSummary?.path);
    if (!check.valid) {
      throw new Error(check.error || '简历文档格式不符合规范');
    }
    const useDocCloud = existingSummary ? existingSummary.storage === 'cloud' : useCloud;
    const payload = {
      title: title || existingSummary?.title || '个人简历',
      content: check.isResume && check.body ? wrapResumeDocument(check.body) : markdown,
      summary: existingSummary && hasPlanDocSuffix(existingSummary.path)
        ? '在计划表工坊同步更新'
        : existingSummary && hasQuotesDocSuffix(existingSummary.path)
          ? '在智者知明工坊同步更新'
          : '在简历工坊同步更新',
    };
    const updated = useDocCloud
      ? await api.updateCloudDoc(docId, payload)
      : await browserLocalStore.updateDoc(docId, payload);
    if (useDocCloud) await refreshAccount();
    await refreshDocs('');
    if (activeDoc?.id === docId) setActiveDoc(updated);
  };

  const handleSaveQuizResultDoc = async (source: QuizSourceMeta, resultTitle: string, markdown: string) => {
    const saveToCloud = webCloudOnly || (source.storage === 'cloud' && !!cloudUser);
    if (!ensureCloudWriteAllowed(saveToCloud ? 'cloud' : 'local')) return;
    const normPath = (source.path || '').replace(/\\/g, '/');
    const parts = normPath.split('/');
    const dir = parts.length > 1 ? parts.slice(0, -1).join('/') : '';
    const hasH1 = /^\s*#\s+[^\r\n]+/m.test(markdown || '');
    const normalizedContent = hasH1 ? markdown : `# ${(resultTitle || '测验结果').trim()}\n\n${markdown || ''}`;
    const unified = deriveUnifiedDocMeta(normalizedContent, '', undefined, resultTitle);
    const nextPath = dir ? `${dir}/${unified.path}` : unified.path;

    const payload = {
      book_id: source.book_id || '',
      group_name: source.group_name || '',
      path: nextPath,
      title: unified.title,
      content: normalizedContent,
      tags: ['测验结果'],
    };

    if (saveToCloud && cloudUser) {
      await api.createCloudDoc(payload);
      await refreshAccount();
    } else {
      await browserLocalStore.createDoc(payload);
    }
    await refreshBooks();
    await refreshDocs();
  };

  const handleOpenWikiLink = async (target: string) => {
    const match = docs.find((d) => d.title === target || d.path === target || d.path.endsWith(`/${target}.md`));
    if (match) {
      if (isDocEffectivelyArchived(match, books, collections)) {
        dialog.toast(`《${match.title}》已归档，请先在知识库取消归档后再打开`, 'warn');
        return;
      }
      await selectDoc(match.id, match.storage || (webCloudOnly ? 'cloud' : 'local'));
    } else {
      if (!ensureCloudWriteAllowed(webCloudOnly || cloudUser ? 'cloud' : 'local')) return;
      const payload = { path: `${target}.md`, title: target, content: `# ${target}\n\n` };
      const created =
        webCloudOnly || cloudUser
          ? await api.createCloudDoc(payload)
          : await browserLocalStore.createDoc(payload);
      await refreshDocs('');
      setActiveDoc(created);
    }
  };

  // Pre-turn snapshot & abort rollback (#10)
  const handleBeforeTurnStart = useCallback(async () => {
    if (webCloudOnly) {
      localSnapRef.current = null;
      return;
    }
    try {
      const list = await browserLocalStore.listDocs('');
      const fullDocs: Document[] = [];
      for (const s of list) {
        fullDocs.push(await browserLocalStore.getDoc(s.id));
      }
      localSnapRef.current = fullDocs;
    } catch {
      localSnapRef.current = null;
    }
  }, [webCloudOnly]);

  const handleTurnRollback = useCallback(async () => {
    if (localSnapRef.current) {
      try {
        await browserLocalStore.restoreSnapshot(localSnapRef.current);
      } catch {
        // ignore
      }
      localSnapRef.current = null;
    }
    await refreshProposals();
    await refreshCollections();
    await refreshBooks();
    await refreshDocs();
    await refreshAccount();
    if (activeDocRef.current) {
      const reloaded = await loadDocContent(activeDocRef.current);
      if (reloaded) setActiveDoc(reloaded);
    }
  }, [loadDocContent, refreshAccount, refreshBooks, refreshDocs, refreshProposals]);

  useEffect(() => {
    clearSchedulerStoppedFlag();
    const unlockOnce = () => {
      unlockRingtoneAudio();
    };
    window.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', unlockOnce);
  }, []);

  useEffect(() => {
    if (!workbenchTools.scheduler) {
      syncTasksToNativeHost([], '', false);
      return;
    }
    const ownerKey = cloudUser?.id || 'guest';
    const useCloudSched = !IS_PORTABLE_EDITION && Boolean(cloudUser?.id);

    const refreshNativeSync = async () => {
      try {
        const list = useCloudSched ? await api.listSchedulerTasks() : loadLocalSchedulerTasks(ownerKey);
        syncTasksToNativeHost(list, useCloudSched ? getAuthToken() : '', isSchedulerStoppedByUser());
      } catch {}
    };
    void refreshNativeSync();

    const onBindPlan = async (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (!detail) return;
      const input = buildTaskFromPlanBindDetail(detail);
      try {
        if (useCloudSched) {
          await api.saveSchedulerTask(input);
        } else {
          upsertLocalSchedulerTask(ownerKey, input);
        }
        window.dispatchEvent(new CustomEvent('logos-scheduler-command', { detail: { action: 'refresh' } }));
        await refreshNativeSync();
      } catch (e: any) {
        dialog.toast(e?.message || '绑定定时任务失败', 'error');
      }
    };

    const onUnbindPlan = async (ev: Event) => {
      const schedId = String((ev as CustomEvent).detail?.sched_id || '').trim();
      if (!schedId) return;
      try {
        if (useCloudSched) {
          await api.deleteSchedulerTask(schedId);
        } else {
          removeLocalSchedulerTask(ownerKey, schedId);
        }
        window.dispatchEvent(new CustomEvent('logos-scheduler-command', { detail: { action: 'refresh' } }));
        await refreshNativeSync();
      } catch {}
    };

    const fireLocalTask = async (task: any, source: string, occKey = '') => {
      const nowIso = new Date().toISOString();
      const title = task.notify_title || task.title || '定时任务提醒';
      let summary = task.notify_body || task.description || title;
      if (task.action_type === 'run_assistant') {
        const prompt = task.action_config?.prompt || `请执行定时任务「${task.title}」`;
        setExternalPrompt(prompt);
        summary = `已派发至 AI 助手：${prompt.slice(0, 60)}`;
      }
      appendLocalSchedulerLog(ownerKey, {
        id: `slog_${Date.now().toString(36)}`,
        task_id: task.id,
        task_title: task.title,
        trigger_source: source,
        occurrence_key: occKey,
        status: 'success',
        summary,
        output_text: '',
        error_text: '',
        duration_ms: 1,
        executed_by: 'local_web',
        triggered_at: nowIso,
        finished_at: nowIso,
      });
      upsertLocalSchedulerTask(ownerKey, {
        ...task,
        last_run_at: nowIso,
        last_status: 'success',
        run_count: (task.run_count || 0) + 1,
        enabled: task.schedule_mode === 'once' ? false : task.enabled,
        next_run_at: task.schedule_mode === 'once' ? '' : computeLocalNextRunAt({ ...task, enabled: task.enabled }),
      });
      if (task.notify_enabled) {
        if (task.sound_enabled && task.ringtone !== 'silent') playRingtone(task.ringtone);
        dialog.toast(`${title}: ${summary}`, 'info');
        if (window.go?.main?.App?.TestDesktopAlert) {
          void window.go.main.App.TestDesktopAlert(title, summary, task.sound_enabled ? task.ringtone : 'silent');
        } else if (window.LogosAndroidBridge?.testAndroidRingtone) {
          window.LogosAndroidBridge.testAndroidRingtone(task.sound_enabled ? task.ringtone : 'silent', title, summary);
        }
      }
      window.dispatchEvent(new CustomEvent('logos-scheduler-command', { detail: { action: 'refresh' } }));
    };

    const onLocalTaskEvent = (ev: Event) => {
      if (useCloudSched || isSchedulerStoppedByUser()) return;
      const d = (ev as CustomEvent).detail || {};
      const evtType = String(d.event_type || '');
      if (!evtType) return;
      const hay = `${d.summary || ''} ${JSON.stringify(d)}`.toLowerCase();
      for (const task of loadLocalSchedulerTasks(ownerKey)) {
        if (!task.enabled || task.trigger_type !== 'event' || task.event_type !== evtType) continue;
        if (task.event_filter && !hay.includes(task.event_filter.toLowerCase())) continue;
        void fireLocalTask(task, 'event');
      }
    };

    window.addEventListener('logos-scheduler-bind-plan', onBindPlan as EventListener);
    window.addEventListener('logos-scheduler-unbind-plan', onUnbindPlan as EventListener);
    window.addEventListener('logos-local-task-event', onLocalTaskEvent as EventListener);

    let timer: number | undefined;
    if (!useCloudSched) {
      timer = window.setInterval(() => {
        if (isSchedulerStoppedByUser()) return;
        const nowMs = Date.now();
        for (const task of loadLocalSchedulerTasks(ownerKey)) {
          if (!task.enabled || task.trigger_type !== 'time' || !task.next_run_at) continue;
          const dueMs = new Date(task.next_run_at).getTime();
          if (!Number.isNaN(dueMs) && dueMs <= nowMs) {
            void fireLocalTask(task, 'time', `${task.id}@${task.next_run_at}`);
          }
        }
      }, 15_000);
    }

    return () => {
      window.removeEventListener('logos-scheduler-bind-plan', onBindPlan as EventListener);
      window.removeEventListener('logos-scheduler-unbind-plan', onUnbindPlan as EventListener);
      window.removeEventListener('logos-local-task-event', onLocalTaskEvent as EventListener);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [cloudUser?.id, dialog, workbenchTools.scheduler]);

  const handleTurnFinished = useCallback(async () => {
    window.dispatchEvent(new CustomEvent('logos-local-task-event', { detail: { event_type: 'assistant_done', summary: 'AI 助手回复完成' } }));
    localSnapRef.current = null;
    await refreshProposals();
    const [latestCols, latestBooks] = await Promise.all([refreshCollections(), refreshBooks()]);
    await refreshDocs();
    await refreshAccount();
    if (activeDocRef.current) {
      const reloaded = await loadDocContent(activeDocRef.current);
      if (reloaded && (archivePolicyRef.current.allow_read_edit || !isDocEffectivelyArchived(reloaded, latestBooks, latestCols))) {
        setActiveDoc(reloaded);
      } else {
        setActiveDoc(null);
      }
    }
    if (!IS_PORTABLE_EDITION && !cloudUserRef.current && notifyPrefsRef.current.enabled && notifyPrefsRef.current.assistant_done) {
      void dispatchDeviceNotification({
        id: `local_done_${Date.now()}`,
        user_id: '',
        kind: 'assistant_done',
        title: 'Logos 助手已完成对话',
        body: '后台任务执行完成，点击即可查看最新回复内容。',
        is_read: false,
        created_at: new Date().toISOString(),
      });
    }
  }, [dispatchDeviceNotification, loadDocContent, refreshAccount, refreshBooks, refreshDocs, refreshProposals]);

  const pendingCount = proposals.filter((p) => p.status === 'pending').length;
  const canRevealLocal = hasDesktopNativeVault();

  const hasExternalFiles = (e: React.DragEvent) => Array.from(e.dataTransfer?.types || []).includes('Files');

  const bindMdDropZone = (zone: 'sidebar' | 'center', enabled = true) => ({
    onDragEnter: (e: React.DragEvent) => {
      if (!enabled || !hasExternalFiles(e)) return;
      e.preventDefault();
      e.stopPropagation();
      dragDepthRef.current[zone] += 1;
      setDropZoneHover(zone);
    },
    onDragOver: (e: React.DragEvent) => {
      if (!enabled || !hasExternalFiles(e)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      if (dropZoneHover !== zone) setDropZoneHover(zone);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!enabled || !hasExternalFiles(e)) return;
      e.preventDefault();
      e.stopPropagation();
      dragDepthRef.current[zone] = Math.max(0, dragDepthRef.current[zone] - 1);
      if (dragDepthRef.current[zone] === 0) {
        setDropZoneHover((cur) => (cur === zone ? null : cur));
      }
    },
    onDrop: async (e: React.DragEvent) => {
      if (!enabled || !hasExternalFiles(e)) return;
      e.preventDefault();
      e.stopPropagation();
      dragDepthRef.current[zone] = 0;
      setDropZoneHover(null);

      const scanTaskId = taskStatus.start({ title: '读取拖入内容', detail: '正在解析文件夹与文件列表…' });
      let directories: Awaited<ReturnType<typeof inspectDataTransferEntries>>['directories'] = [];
      let looseFiles: File[] = [];
      try {
        const res = await inspectDataTransferEntries(e.dataTransfer);
        directories = res.directories;
        looseFiles = res.looseFiles;
      } catch (err: any) {
        taskStatus.fail(scanTaskId, err?.message || '读取拖入内容失败');
        return;
      }
      const mdBookDirs = directories.filter(isAllMarkdownDirectory);
      if (mdBookDirs.length > 0) {
        const targetStorage: 'local' | 'cloud' = !IS_PORTABLE_EDITION && (webCloudOnly || cloudUserRef.current) ? 'cloud' : 'local';
        if (!ensureCloudWriteAllowed(targetStorage)) {
          taskStatus.dismissRecent();
          return;
        }
        const expectedChapters = mdBookDirs.reduce(
          (sum, b) => sum + b.files.filter((item) => isMarkdownFilename(item.file.name, item.file.type)).length,
          0,
        );
        taskStatus.update(scanTaskId, {
          title: mdBookDirs.length === 1 ? `导入书籍《${mdBookDirs[0].dirName}》` : `导入 ${mdBookDirs.length} 个文件夹为书籍`,
          detail: `共 ${expectedChapters} 个 Markdown 章节`,
          current: 0,
          total: Math.max(1, expectedChapters),
        });
        setMdDropBusy(true);
        try {
          let totalBooks = 0;
          let totalChapters = 0;
          let firstCreatedDoc: Document | null = null;
          for (const bundle of mdBookDirs) {
            const bookTitle = (bundle.dirName || '导入书籍').trim();
            taskStatus.update(scanTaskId, {
              detail: `创建书籍《${bookTitle}》 (${totalChapters}/${expectedChapters})`,
              current: totalChapters,
              total: Math.max(1, expectedChapters),
            });
            const createdBook =
              targetStorage === 'cloud'
                ? await api.createCloudBook({ title: bookTitle, description: `由文件夹 ${bookTitle} 自动导入的 Markdown 书籍` })
                : await browserLocalStore.createBook({ title: bookTitle, description: `由文件夹 ${bookTitle} 自动导入的 Markdown 书籍` });
            totalBooks += 1;
            const sortedMdFiles = bundle.files
              .filter((item) => isMarkdownFilename(item.file.name, item.file.type))
              .sort((a, b) => a.relPath.localeCompare(b.relPath, undefined, { numeric: true, sensitivity: 'base' }));
            for (const item of sortedMdFiles) {
              taskStatus.update(scanTaskId, {
                detail: `导入《${bookTitle}》 · ${item.relPath} (${totalChapters + 1}/${expectedChapters})`,
                current: totalChapters,
                total: Math.max(1, expectedChapters),
              });
              const text = await item.file.text();
              const parts = item.relPath.split('/').filter(Boolean);
              const groupName = parts.length > 1 ? parts.slice(0, -1).join('/') : '';
              const strippedName = item.file.name.replace(/\.(md|markdown)$/i, '').trim();
              const headingMatch = text.match(/^\s*#\s+([^\r\n]+)/m);
              const chTitle = (headingMatch?.[1] || strippedName || '未命名章节').trim();
              const normalizedContent = /^\s*#\s+[^\r\n]+/m.test(text || '')
                ? text
                : `# ${chTitle}\n\n${text || ''}`;
              const unified = deriveUnifiedDocMeta(normalizedContent, item.file.name, chTitle);
              const payload = {
                book_id: createdBook.id,
                group_name: groupName,
                path: unified.path,
                title: unified.title,
                content: normalizedContent,
              };
              const createdDoc =
                targetStorage === 'cloud'
                  ? await api.createCloudDoc(payload)
                  : await browserLocalStore.createDoc(payload);
              totalChapters += 1;
              taskStatus.update(scanTaskId, {
                detail: `已写入《${bookTitle}》 · ${unified.title} (${totalChapters}/${expectedChapters})`,
                current: totalChapters,
                total: Math.max(1, expectedChapters),
              });
              if (!firstCreatedDoc) firstCreatedDoc = createdDoc;
            }
          }
          if (targetStorage === 'cloud') await refreshAccount();
          await refreshBooks();
          await refreshDocs('');
          if (firstCreatedDoc) setActiveDoc(firstCreatedDoc);
          switchCenterMode('kb');
          setMobilePane('center');
          const msg =
            totalBooks === 1
              ? t('kb.folderBookSuccess', { title: mdBookDirs[0].dirName, count: totalChapters })
              : `已成功导入 ${totalBooks} 个 Markdown 文件夹为书籍（共 ${totalChapters} 章节）`;
          taskStatus.finish(scanTaskId, msg);
          dialog.toast(msg, 'success');
        } catch (err: any) {
          taskStatus.fail(scanTaskId, err?.message || '文件夹导入失败');
          dialog.toast(err?.message || '文件夹导入失败', 'error');
        } finally {
          setMdDropBusy(false);
        }
        return;
      }

      const dirLoose = directories.flatMap((d) => d.files.map((x) => x.file));
      const allRawFiles = looseFiles.length > 0 ? looseFiles : dirLoose.length > 0 ? dirLoose : Array.from(e.dataTransfer?.files || []);
      if (directories.length > 0 && dirLoose.length > 0) {
        dialog.toast(t('kb.folderMixedWarn'), 'info');
      }
      const mdFiles = allRawFiles.filter((f) => isMarkdownFilename(f.name, f.type));
      if (mdFiles.length === 0) {
        taskStatus.finish(scanTaskId);
        taskStatus.dismissRecent();
        const previewTarget = allRawFiles[0];
        if (previewTarget) {
          dispatchOpenFilePreview({
            filename: previewTarget.name,
            file: previewTarget,
            mimeType: previewTarget.type,
            sizeBytes: previewTarget.size,
          });
        } else {
          dialog.toast('请拖入 .md 或支持程序内预览的文件，或全为 .md 的文件夹', 'warn');
        }
        return;
      }
      const parsed: DroppedMarkdownFile[] = [];
      for (let i = 0; i < mdFiles.length; i++) {
        const f = mdFiles[i];
        taskStatus.update(scanTaskId, {
          title: '解析 Markdown 文档',
          detail: `${f.name} (${i + 1}/${mdFiles.length})`,
          current: i + 1,
          total: mdFiles.length,
        });
        const text = await f.text();
        const headingMatch = text.match(/^\s*#\s+([^\r\n]+)/m);
        const strippedName = f.name.replace(/\.(md|markdown)$/i, '').trim();
        parsed.push({
          name: f.name,
          title: (headingMatch?.[1] || strippedName || '未命名导入文档').trim(),
          content: text,
        });
      }
      taskStatus.finish(scanTaskId, `已读取 ${parsed.length} 个 Markdown 文件`);
      setPendingMdDrop(parsed);
    },
  });

  const handleChooseMdDropAction = async (action: 'append' | 'replace' | 'new') => {
    if (!pendingMdDrop || pendingMdDrop.length === 0) return;
    const joinedContent = pendingMdDrop.map((f) => f.content).join('\n\n');
    const targetStorage: 'local' | 'cloud' = webCloudOnly || cloudUser ? 'cloud' : 'local';
    if (!ensureCloudWriteAllowed(action === 'new' ? targetStorage : activeDoc?.storage || targetStorage)) {
      return;
    }
    setMdDropBusy(true);
    try {
      if (action === 'append' || action === 'replace') {
        const curDoc = activeDocRef.current;
        if (!curDoc) {
          dialog.toast('当前未打开任何文档', 'warn');
          return;
        }
        const nextContent =
          action === 'append'
            ? (curDoc.content ? curDoc.content.replace(/\n+$/, '') + '\n\n' : '') + joinedContent
            : joinedContent;
        const ok = await handleSaveDoc(
          curDoc.id,
          curDoc.book_id || '',
          curDoc.group_name || '',
          curDoc.title,
          curDoc.path,
          nextContent,
          (webCloudOnly ? 'cloud' : curDoc.storage || 'local') as 'local' | 'cloud',
        );
        if (ok) {
          setCenterMode('kb');
          setMobilePane('center');
          setPendingMdDrop(null);
        }
        return;
      }

      let lastCreated: Document | null = null;
      const taskId = taskStatus.start({
        title: '导入 Markdown 文档',
        detail: `0/${pendingMdDrop.length}`,
        current: 0,
        total: pendingMdDrop.length,
      });
      try {
        for (let i = 0; i < pendingMdDrop.length; i++) {
          const f = pendingMdDrop[i];
          taskStatus.update(taskId, {
            current: i,
            total: pendingMdDrop.length,
            detail: `正在导入 ${f.title || f.name} (${i + 1}/${pendingMdDrop.length})`,
          });
          const hasH1 = /^\s*#\s+[^\r\n]+/m.test(f.content || '');
          const normalizedContent = hasH1 ? f.content : `# ${(f.title || '未命名导入文档').trim()}\n\n${f.content || ''}`;
          const unified = deriveUnifiedDocMeta(normalizedContent, f.name, f.title);
          const payload = { path: unified.path, title: unified.title, content: normalizedContent };
          if (targetStorage === 'cloud') {
            lastCreated = await api.createCloudDoc(payload);
          } else {
            lastCreated = await browserLocalStore.createDoc(payload);
          }
          taskStatus.update(taskId, { current: i + 1, total: pendingMdDrop.length });
        }
        if (targetStorage === 'cloud') await refreshAccount();
        await refreshBooks();
        await refreshDocs('');
        if (lastCreated) {
          setActiveDoc(lastCreated);
          setCenterMode('kb');
          setMobilePane('center');
        }
        const okMsg = pendingMdDrop.length > 1 ? `已新建 ${pendingMdDrop.length} 篇文档` : `已新建文档《${lastCreated?.title || ''}》`;
        taskStatus.finish(taskId, okMsg);
        dialog.toast(okMsg, 'success');
        setPendingMdDrop(null);
      } catch (innerErr: any) {
        taskStatus.fail(taskId, innerErr?.message || '导入 Markdown 文档失败');
        throw innerErr;
      }
    } catch (e: any) {
      dialog.toast(e?.message || '导入 Markdown 文档失败', 'error');
    } finally {
      setMdDropBusy(false);
    }
  };

  const anyModalOpen =
    showSettings ||
    showAuth ||
    showMembership ||
    showFriends ||
    showNotifications ||
    showApprovals ||
    showScanner ||
    Boolean(readingInfoTarget) ||
    Boolean(kbPwdModal?.open) ||
    Boolean(pendingMdDrop) ||
    Boolean(quickSharePrefill);

  const immersiveEligible =
    isMobileDevice &&
    readingPrefs.immersive_enabled &&
    !appBooting &&
    centerMode === 'kb' &&
    Boolean(activeDoc && !activeDoc.locked) &&
    !anyModalOpen &&
    mobilePane === 'center';

  const enterImmersiveMode = useCallback(() => {
    if (!immersiveEligible) return;
    if (Date.now() < immersiveGraceUntilRef.current) return;
    setImmersiveActive(true);
  }, [immersiveEligible]);

  const exitImmersiveMode = useCallback(() => {
    immersiveGraceUntilRef.current = Date.now() + 8000;
    setImmersiveGraceReady((n) => n + 1);
    setImmersiveActive(false);
    setImmersiveExitSeq((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!immersiveEligible && immersiveActive) {
      setImmersiveActive(false);
      setImmersiveExitSeq((n) => n + 1);
    }
  }, [immersiveEligible, immersiveActive]);

  useEffect(() => {
    if (!immersiveActive) return;

    const TAP_MOVE_THRESHOLD_PX = 10;
    const TAP_MAX_DURATION_MS = 500;
    let trackedPointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let downAt = 0;
    let dragOrScrollInvalidated = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        exitImmersiveMode();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (trackedPointerId !== null && trackedPointerId !== e.pointerId) {
        dragOrScrollInvalidated = true;
        return;
      }
      trackedPointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      downAt = Date.now();
      dragOrScrollInvalidated = false;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (trackedPointerId === null || e.pointerId !== trackedPointerId || dragOrScrollInvalidated) return;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > TAP_MOVE_THRESHOLD_PX) {
        dragOrScrollInvalidated = true;
      }
    };

    const onScrollOrCancel = () => {
      dragOrScrollInvalidated = true;
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (trackedPointerId === e.pointerId) {
        trackedPointerId = null;
      }
      dragOrScrollInvalidated = true;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (trackedPointerId === null || e.pointerId !== trackedPointerId) return;
      const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
      const elapsed = Date.now() - downAt;
      const validTap = !dragOrScrollInvalidated && dist <= TAP_MOVE_THRESHOLD_PX && elapsed <= TAP_MAX_DURATION_MS;
      trackedPointerId = null;
      if (!validTap) return;

      // Swallow the single synthetic click following pointerup so newly restored header/nav buttons are never misfired.
      const swallowSyntheticClick = (ev: MouseEvent) => {
        ev.preventDefault();
        ev.stopPropagation();
      };
      window.addEventListener('click', swallowSyntheticClick, { capture: true, once: true });
      window.setTimeout(() => {
        window.removeEventListener('click', swallowSyntheticClick, true);
      }, 350);

      exitImmersiveMode();
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointermove', onPointerMove, true);
    document.addEventListener('pointerup', onPointerUp, true);
    document.addEventListener('pointercancel', onPointerCancel, true);
    document.addEventListener('scroll', onScrollOrCancel, true);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointermove', onPointerMove, true);
      document.removeEventListener('pointerup', onPointerUp, true);
      document.removeEventListener('pointercancel', onPointerCancel, true);
      document.removeEventListener('scroll', onScrollOrCancel, true);
    };
  }, [immersiveActive, exitImmersiveMode]);

  return (
    <WebPreviewProvider>
    <FilePreviewProvider
      theme={theme}
      onCreateKBDoc={(docTitle, docMd) => {
        void handleCreateDocFromTool(docTitle, docMd);
      }}
    >
    <div className={`logos-shell${immersiveActive ? ' is-immersive-reading' : ''}`}>
      <div className={`logos-boot-screen ${appBooting ? '' : 'is-done'}`} role="status" aria-live="polite" aria-label="Logos 正在加载">
        <div className="logos-boot-emblem">
          <span className="logos-boot-ring"></span>
          <span className="logos-boot-ring inner"></span>
          <img src={logosIcon} alt="Logos" />
        </div>
        <div className="logos-boot-label">{tx('正在加载 Logos 工作区…', 'Loading Logos Workspace…')}</div>
      </div>
      <header className="topbar">
        <div className="brand">
          {(centerMode === 'kb' || centerMode === 'tools') && (
            <button
              type="button"
              className={`btn btn-icon btn-sm desktop-only-control ${leftCollapsed ? 'btn-primary' : ''}`}
              onClick={toggleLeftCollapsed}
              title={leftCollapsed ? tx('展开左侧知识库栏', 'Expand Library Sidebar') : tx('收起左侧知识库栏', 'Collapse Library Sidebar')}
              aria-label={leftCollapsed ? tx('展开左侧知识库栏', 'Expand Library Sidebar') : tx('收起左侧知识库栏', 'Collapse Library Sidebar')}
            >
              {leftCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
          )}
          <img src={logosIcon} alt="Logos" />
          <div className="brand-title">{t('app.name')}</div>
          {IS_PORTABLE_EDITION && (
            <span className="badge" style={{ marginLeft: 2 }}>
              {t('app.portableBadge')}
            </span>
          )}
          {!IS_PORTABLE_EDITION && connError && (
            <span className="badge badge-danger" style={{ marginLeft: 2 }}>
              {tx('离线', 'Offline')}
            </span>
          )}
        </div>

        <div className={`topbar-center ${IS_PORTABLE_EDITION ? 'is-portable-tabs' : 'is-formal-tabs'}`}>
          <button
            className={`mode-tab ${centerMode === 'kb' ? 'active' : ''}`}
            onClick={() => {
              switchCenterMode('kb');
              if (mobilePane === 'chat') setMobilePane('center');
            }}
          >
            <BookOpen size={14} /> {t('nav.kb')}
          </button>
          {!IS_PORTABLE_EDITION && (
            <>
              <button
                className={`mode-tab ${centerMode === 'resources' ? 'active' : ''}`}
                onClick={() => {
                  switchCenterMode('resources');
                  setMobilePane('center');
                }}
              >
                <HardDrive size={14} /> {t('nav.resources')}
              </button>
              <button
                className={`mode-tab ${centerMode === 'share' ? 'active' : ''}`}
                onClick={() => {
                  switchCenterMode('share');
                  setMobilePane('center');
                }}
              >
                <Globe size={14} /> {t('nav.share')}
              </button>
            </>
          )}
          <button
            className={`mode-tab ${centerMode === 'tools' ? 'active' : ''}`}
            onClick={() => {
              switchCenterMode('tools');
              setMobilePane('center');
            }}
          >
            <Wrench size={14} /> {t('nav.tools')}
          </button>
        </div>

        <div className="topbar-actions">
          {!IS_PORTABLE_EDITION && (
            <button
              className={`btn btn-sm ${cloudUser ? 'badge-ok' : ''}`}
              onClick={() => setShowAuth(true)}
              title={
                cloudUser
                  ? (cloudUser.quota_unlimited || cloudUser.is_admin || cloudUser.is_top_admin
                      ? tx(
                          `Holos 统一账号与云端空间配额（${(cloudUser.used_bytes / (1024 * 1024)).toFixed(1)} MB / 无限制）`,
                          `Holos Account & Cloud Quota (${(cloudUser.used_bytes / (1024 * 1024)).toFixed(1)} MB / Unlimited)`,
                        )
                      : tx(
                          `Holos 统一账号与云端空间配额（${(cloudUser.used_bytes / (1024 * 1024)).toFixed(1)} MB / ${((cloudUser.quota_bytes > 0 ? cloudUser.quota_bytes : 128 * 1024 * 1024) / (1024 * 1024)).toFixed(0)} MB）`,
                          `Holos Account & Cloud Quota (${(cloudUser.used_bytes / (1024 * 1024)).toFixed(1)} MB / ${((cloudUser.quota_bytes > 0 ? cloudUser.quota_bytes : 128 * 1024 * 1024) / (1024 * 1024)).toFixed(0)} MB)`,
                        ))
                  : tx('Holos 统一账号与云端空间配额', 'Holos Account & Cloud Quota')
              }
            >
              {cloudUser?.avatar_url ? (
                <img
                  src={cloudUser.avatar_url}
                  alt=""
                  style={{ width: 15, height: 15, borderRadius: '50%', objectFit: 'cover' }}
                />
              ) : cloudUser ? (
                <UserCheck size={14} />
              ) : (
                <Cloud size={14} />
              )}
              <span className="hide-xs-text topbar-account-label">
                {cloudUser
                  ? (() => {
                      if (cloudUser.quota_unlimited || cloudUser.is_admin || cloudUser.is_top_admin) {
                        return `${cloudUser.display_name || cloudUser.username || cloudUser.email} (${(cloudUser.used_bytes / (1024 * 1024)).toFixed(1)}MB/${tx('不限', '∞')})`;
                      }
                      const qBytes = cloudUser.quota_bytes > 0 ? cloudUser.quota_bytes : 128 * 1024 * 1024;
                      const qLabel =
                        qBytes >= 1024 * 1024 * 1024
                          ? `${(qBytes / (1024 * 1024 * 1024)).toFixed(qBytes % (1024 * 1024 * 1024) === 0 ? 0 : 1)}GB`
                          : `${Math.round(qBytes / (1024 * 1024))}MB`;
                      return `${cloudUser.display_name || cloudUser.username || cloudUser.email} (${(cloudUser.used_bytes / (1024 * 1024)).toFixed(1)}MB/${qLabel})`;
                    })()
                  : t('topbar.holosLogin')}
              </span>
            </button>
          )}
          {pendingCount > 0 && (
            <button
              className="btn btn-sm btn-primary"
              onClick={() => setShowApprovals(true)}
              title={t('topbar.approvals')}
            >
              <ShieldAlert size={14} />
              <span className="hide-xs-text">{t('topbar.approvals')}</span>
              <span className="badge badge-danger">{pendingCount}</span>
            </button>
          )}
          <button
            className={`btn btn-icon ${IS_PORTABLE_EDITION ? '' : 'hide-xs-control'}`}
            onClick={() => {
              const nextTheme = theme === 'dark' ? 'light' : 'dark';
              setTheme(nextTheme);
              void syncAccountPrefs({ theme: nextTheme });
            }}
            title={t('topbar.theme')}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          {!IS_PORTABLE_EDITION && (
            <>
              <button
                className={`btn btn-icon hide-xs-control mobile-only-btn ${window.LogosAndroidBridge ? 'android-force-show' : ''} ${showScanner ? 'btn-primary' : ''}`}
                onClick={() => setShowScanner(true)}
                title={t('topbar.scan')}
                aria-label={tx('扫一扫', 'Scan QR')}
              >
                <ScanLine size={16} />
              </button>
              <button
                className={`btn btn-icon ${showNotifications ? 'btn-primary' : ''}`}
                onClick={() => setShowNotifications(true)}
                title={t('topbar.notifications')}
                aria-label={tx('通知中心', 'Notifications')}
                style={{ position: 'relative' }}
              >
                <Bell size={16} />
                {notificationUnread > 0 && (
                  <span
                    className="badge badge-danger"
                    style={{ position: 'absolute', top: -4, right: -4, padding: '1px 5px', fontSize: 10, lineHeight: 1.2 }}
                  >
                    {notificationUnread > 99 ? '99+' : notificationUnread}
                  </span>
                )}
              </button>
              <button
                className={`btn btn-icon ${showFriends ? 'btn-primary' : ''}`}
                onClick={() => {
                  setFriendModalInitAdd('');
                  setFriendModalInitChat('');
                  setShowFriends(true);
                }}
                title={t('topbar.friends')}
                aria-label={tx('好友系统', 'Friends')}
                style={{ position: 'relative' }}
              >
                <Users size={16} />
                {(pendingFriendCount + friendUnreadCount) > 0 && (
                  <span
                    className="badge badge-danger"
                    style={{ position: 'absolute', top: -4, right: -4, padding: '1px 5px', fontSize: 10, lineHeight: 1.2 }}
                  >
                    {pendingFriendCount + friendUnreadCount}
                  </span>
                )}
              </button>
              <button
                className={`btn btn-icon hide-xs-control ${showMembership ? 'btn-primary' : ''}`}
                onClick={() => setShowMembership(true)}
                title={t('topbar.membership')}
                aria-label={tx('会员套餐与权益', 'Membership')}
              >
                <Crown size={16} />
              </button>
            </>
          )}
          <button
            className={`btn btn-icon ${IS_PORTABLE_EDITION ? '' : 'hide-xs-control'}`}
            onClick={() => setShowSettings(true)}
            title={t('topbar.settings')}
            aria-label={t('topbar.settings')}
          >
            <Settings size={16} />
          </button>
          {!IS_PORTABLE_EDITION && (
            <div ref={topbarMoreRef} className="show-xs-control" style={{ position: 'relative' }}>
              <button
                type="button"
                className={`btn btn-icon ${topbarMoreOpen ? 'btn-primary' : ''}`}
                onClick={() => setTopbarMoreOpen((v) => !v)}
                aria-label={tx('更多顶栏工具', 'More Tools')}
                title={tx('更多工具', 'More')}
              >
                <MoreVertical size={16} />
              </button>
              {topbarMoreOpen && (
                <div className="editor-mobile-more-menu topbar-mobile-more-menu" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => {
                      setTopbarMoreOpen(false);
                      const nextTheme = theme === 'dark' ? 'light' : 'dark';
                      setTheme(nextTheme);
                      void syncAccountPrefs({ theme: nextTheme });
                    }}
                  >
                    {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                    <span>{theme === 'dark' ? tx('切换浅色主题', 'Light Theme') : tx('切换深色主题', 'Dark Theme')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTopbarMoreOpen(false);
                      setShowScanner(true);
                    }}
                  >
                    <ScanLine size={14} />
                    <span>{tx('扫一扫', 'Scan QR')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTopbarMoreOpen(false);
                      setShowMembership(true);
                    }}
                  >
                    <Crown size={14} />
                    <span>{t('topbar.membership')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTopbarMoreOpen(false);
                      setShowSettings(true);
                    }}
                  >
                    <Settings size={14} />
                    <span>{t('topbar.settings')}</span>
                  </button>
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            className={`btn btn-icon desktop-only-control ${rightCollapsed ? 'btn-primary' : ''}`}
            onClick={toggleRightCollapsed}
            title={rightCollapsed ? tx('展开右侧助手栏', 'Expand Assistant Sidebar') : tx('收起右侧助手栏', 'Collapse Assistant Sidebar')}
            aria-label={rightCollapsed ? tx('展开右侧助手栏', 'Expand Assistant Sidebar') : tx('收起右侧助手栏', 'Collapse Assistant Sidebar')}
          >
            {rightCollapsed ? <PanelRightOpen size={15} /> : <PanelRightClose size={15} />}
          </button>
        </div>
      </header>

      {maintenance && maintenance.state !== 'normal' && (
        <div className="maintenance-banner" role="status" aria-live="polite">
          <span className="maintenance-dot" />
          <span>
            {maintenance.message ||
              (maintenance.state === 'updating'
                ? tx('服务器正在更新重启，进行中的任务进度已安全保护，完成后将自动重连恢复', 'Server is updating and restarting; active tasks are preserved and will reconnect automatically.')
                : tx('服务器即将进入更新维护，已暂停发起新 AI 任务，进行中任务不受影响', 'Server maintenance soon; new AI requests paused, active runs unaffected.'))}
          </span>
          {(maintenance.active_ai_runs || 0) > 0 && (
            <span className="badge">{tx('保护中 AI: ', 'Protected AI: ')}{maintenance.active_ai_runs}</span>
          )}
        </div>
      )}

      <main className="workspace">
        <aside
          className={`pane pane-sidebar ${leftCollapsed ? 'desktop-collapsed' : ''} ${centerMode === 'kb' && mobilePane === 'sidebar' ? 'mobile-active' : ''}`}
          style={{ width: leftWidth, position: 'relative', display: centerMode === 'share' || centerMode === 'resources' ? 'none' : undefined }}
          aria-hidden={centerMode === 'share' || centerMode === 'resources' || leftCollapsed}
          {...bindMdDropZone('sidebar', centerMode === 'kb' || centerMode === 'tools')}
        >
          {dropZoneHover === 'sidebar' && (centerMode === 'kb' || centerMode === 'tools') && (
            <div className="kb-drop-overlay">
              <strong style={{ fontSize: 13.5, color: 'var(--accent)' }}>{tx('释放以导入 .md 文档', 'Drop to Import .md')}</strong>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tx('可选追加、替换当前文档或新建文档', 'Append, replace, or create document')}</span>
            </div>
          )}
          <KnowledgeSidebar
            collections={collections}
            uiVis={uiVis}
            onRefreshKB={() => {
              void refreshCollections();
              void refreshBooks();
              void refreshDocs();
            }}
            books={books}
            docs={docs}
            activeId={activeDoc?.id || ''}
            searchQuery={searchQuery}
            cloudUser={cloudUser}
            canRevealLocal={canRevealLocal}
            webCloudOnly={webCloudOnly}
            myShares={myShares}
            shareItemsById={shareItemsById}
            syncingCollectionId={syncingCollectionId}
            syncingBookId={syncingBookId}
            archivePolicy={archivePolicy}
            onRequireAuth={() => setShowAuth(true)}
            onSearchChange={setSearchQuery}
            onSelectDoc={(id, storage) => {
              switchCenterMode('kb');
              void selectDoc(id, storage);
            }}
            onNewDoc={(bookId, storage, groupName, docKind, collectionId) => {
              switchCenterMode('kb');
              void handleNewDoc(bookId, storage, groupName, docKind, collectionId);
            }}
            onCreateCollection={handleCreateCollection}
            onUpdateCollection={handleUpdateCollection}
            onDeleteCollection={handleDeleteCollection}
            onArchiveCollection={handleArchiveCollection}
            onMoveBookToCollection={handleMoveBookToCollection}
            onBatchMoveDocsToCollection={handleBatchMoveDocsToCollection}
            onManageCollectionPassword={(c, mode) => void handleManageCollectionPassword(c, mode)}
            onShareCollection={IS_PORTABLE_EDITION ? undefined : (c) => void handleShareCollection(c)}
            onPullCollectionShareUpdate={IS_PORTABLE_EDITION ? undefined : handlePullCollectionShareUpdate}
            onPushCollectionShareUpdate={IS_PORTABLE_EDITION ? undefined : handlePushCollectionShareUpdate}
            onCreateBook={handleCreateBook}
            onUpdateBook={handleUpdateBook}
            onDeleteBook={handleDeleteBook}
            onReorderBookDocs={handleReorderBookDocs}
            onRenameBookGroup={handleRenameBookGroup}
            onExportBookPDF={handleExportBookPDF}
            onPullBookShareUpdate={IS_PORTABLE_EDITION ? undefined : handlePullBookShareUpdate}
            onPushBookShareUpdate={IS_PORTABLE_EDITION ? undefined : handlePushBookShareUpdate}
            onDeleteDoc={handleDeleteDoc}
            onArchiveDoc={handleArchiveDoc}
            onBatchMoveDocs={handleBatchMoveDocs}
            onBatchRenameDocs={handleBatchRenameDocs}
            onBatchDeleteDocs={handleBatchDeleteDocs}
            onBatchArchiveDocs={handleBatchArchiveDocs}
            onArchiveBook={handleArchiveBook}
            onBatchRenameBooks={handleBatchRenameBooks}
            onBatchDeleteBooks={handleBatchDeleteBooks}
            onBatchArchiveBooks={handleBatchArchiveBooks}
            onShareDoc={IS_PORTABLE_EDITION ? undefined : (d) => void handleShareDocSummary(d)}
            onPullDocShareUpdate={IS_PORTABLE_EDITION ? undefined : handlePullDocShareSummary}
            onPushDocShareUpdate={IS_PORTABLE_EDITION ? undefined : handlePushDocShareSummary}
            onRevealDoc={(d) => void handleRevealDocSummary(d)}
            onManageBookPassword={(b, mode) => void handleManageBookPassword(b, mode)}
            onManageDocPassword={(d, mode) => void handleManageDocPassword(d, mode)}
            onOpenReadingInfo={setReadingInfoTarget}
            onShareBook={IS_PORTABLE_EDITION ? undefined : async (b, orderedDocs) => {
              if (!cloudUser) {
                dialog.toast('请先登录 Holos 账号后再发布书籍到共享区', 'warn');
                setShowAuth(true);
                return;
              }
              const bStorage = b.storage || 'local';
              if (
                b.has_password ||
                orderedDocs.some((ch) => ch.has_password) ||
                (bStorage === 'local' && (await browserLocalStore.isBookShareProtected(b.id)))
              ) {
                dialog.toast('包含密码保护的书籍或章节禁止发布到共享区', 'warn');
                return;
              }
              try {
                const chapters = await Promise.all(
                  orderedDocs.map(async (ds) => {
                    const full =
                      bStorage === 'local'
                        ? await browserLocalStore.getDoc(ds.id)
                        : await api.getCloudDoc(ds.id);
                    return {
                      title: full.title,
                      group_name: full.group_name,
                      path: full.path,
                      content: full.content,
                      tags: full.tags,
                      word_count: full.word_count,
                    };
                  }),
                );
                setQuickSharePrefill({
                  kind: 'book',
                  sourceBookId: b.id,
                  sourceStorage: bStorage,
                  title: b.title,
                  author: b.author || cloudUser.display_name || cloudUser.username,
                  cover: b.cover || '',
                  description: b.description || '',
                  tags: b.tags || [],
                  chapters,
                });
              } catch (e: any) {
                if (!handleKBLockError(e, bStorage)) {
                  dialog.toast(e?.message || '读取书籍章节失败', 'error');
                }
              }
            }}
            onRevealBook={(b) => void handleRevealBook(b)}
          />
        </aside>

        <div
          className={`resizer-v ${leftCollapsed ? 'desktop-collapsed' : ''}`}
          style={{ display: centerMode === 'share' || centerMode === 'resources' ? 'none' : undefined }}
          onMouseDown={startResizeLeft}
          title={tx('拖动调整左侧栏宽度', 'Drag to resize left sidebar')}
        />

        <section
          className={`pane center-pane ${mobilePane === 'center' ? 'mobile-active' : ''}`}
          style={{ position: 'relative' }}
          {...bindMdDropZone('center', centerMode === 'kb')}
        >
          {dropZoneHover === 'center' && centerMode === 'kb' && (
            <div className="kb-drop-overlay">
              <strong style={{ fontSize: 15, color: 'var(--accent)' }}>{tx('释放以导入 .md 文档', 'Drop to Import .md')}</strong>
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{tx('可选择补充到当前文档末尾、替换当前内容或保存为新建文档', 'Append to active doc, replace content, or create new doc')}</span>
            </div>
          )}
          {visitedPanes.kb && (
            <div className={`center-pane-slot ${centerMode === 'kb' ? 'is-active' : 'is-hidden'}`} aria-hidden={centerMode !== 'kb'}>
              <KnowledgeEditorPane
                doc={activeDoc}
                uiVis={uiVis}
                books={books}
                allDocs={docs}
                accountKey={cloudUser?.id || 'guest'}
                cloudUser={cloudUser}
                isReadingActive={
                  centerMode === 'kb' &&
                  !showSettings &&
                  !showAuth &&
                  !showMembership &&
                  !showFriends &&
                  !showNotifications &&
                  !showApprovals &&
                  !showScanner &&
                  !readingInfoTarget &&
                  !kbPwdModal?.open &&
                  (typeof window === 'undefined' || window.innerWidth > 900 || mobilePane === 'center')
                }
                theme={theme}
                canRevealLocal={canRevealLocal}
                webCloudOnly={webCloudOnly}
                visualEditorEnabled={engineCaps.client_visual_editor !== false}
                archivePolicy={archivePolicy}
                syncedSplitPct={syncedSplitPct}
                mobileShowBack
                onMobileBack={() => setMobilePane('sidebar')}
                onSplitCommit={(pct) => void syncAccountPrefs({ prefs: { editor_split_pct: pct } })}
                onSave={handleSaveDoc}
                onDelete={handleDeleteDoc}
                onToggleArchive={handleArchiveDoc}
                onRevealDoc={(d) => void handleRevealDoc(d)}
                onSyncDocStorage={webCloudOnly || IS_PORTABLE_EDITION ? undefined : handleSyncDocStorage}
                myShares={myShares}
                shareItemsById={shareItemsById}
                syncingDocShare={syncingDocShare}
                onSyncDocFromShare={IS_PORTABLE_EDITION ? undefined : handlePullDocShareUpdate}
                onPushDocShareUpdate={IS_PORTABLE_EDITION ? undefined : handlePushDocShareUpdate}
                onManageDocPassword={(d, mode) => void handleManageDocPassword(d, mode)}
                onConvertHandwritingToMarkdown={async (mdTitle, markdown) => {
                  const st: 'local' | 'cloud' = webCloudOnly ? 'cloud' : (activeDoc?.storage || 'local');
                  const unified = deriveUnifiedDocMeta(markdown, '', undefined, mdTitle, '.md');
                  const payload = {
                    book_id: activeDoc?.book_id || '',
                    group_name: activeDoc?.group_name || '',
                    path: unified.path,
                    title: unified.title,
                    content: markdown,
                  };
                  try {
                    const created =
                      st === 'cloud'
                        ? await api.createCloudDoc(payload)
                        : await browserLocalStore.createDoc(payload);
                    if (st === 'cloud') await refreshAccount();
                    await refreshDocs();
                    setActiveDoc({ ...created, storage: st });
                  } catch (e: any) {
                    dialog.toast(e?.message || '创建转换后的 Markdown 文档失败', 'error');
                  }
                }}
                onShareDoc={IS_PORTABLE_EDITION ? undefined : (d) => {
                  if (!cloudUser) {
                    dialog.toast('请先登录 Holos 账号后再发布文档到共享区', 'warn');
                    setShowAuth(true);
                    return;
                  }
                  const dStorage = d.storage || 'local';
                  const pBook = booksRef.current.find((b) => b.id === d.book_id);
                  const effCol = d.collection_id || pBook?.collection_id || '';
                  const pCol = collectionsRef.current.find((c) => c.id === effCol && (c.storage || 'local') === dStorage);
                  if (d.has_password || d.book_has_password || d.collection_has_password || pBook?.has_password || pCol?.has_password) {
                    dialog.toast('已设置密码保护的文档（含所属书籍/合集设密）不允许发布到共享区', 'warn');
                    return;
                  }
                  void (async () => {
                    if (dStorage === 'local' && (await browserLocalStore.isDocShareProtected(d.id))) {
                      dialog.toast('已设置密码保护的文档（含所属书籍设密）不允许发布到共享区', 'warn');
                      return;
                    }
                    setQuickSharePrefill({
                      kind: 'doc',
                      sourceDocId: d.id,
                      sourceStorage: dStorage,
                      title: d.title,
                      tags: d.tags || [],
                      content: d.content,
                    });
                  })();
                }}
                onReferenceInChat={(doc) => {
                  setDocRefs((prev) => (prev.some((x) => x.id === doc.id) ? prev : [...prev, doc]));
                  setRightCollapsed(false);
                  setMobilePane('chat');
                }}
                onAskAssistant={(prompt, doc, featureKey) => {
                  if (doc) {
                    setDocRefs((prev) => (prev.some((x) => x.id === doc.id) ? prev : [...prev, doc]));
                  }
                  setExternalPromptFeatureKey(featureKey || null);
                  setExternalPrompt(prompt);
                  setRightCollapsed(false);
                  setMobilePane('chat');
                }}
                quizEnabled={workbenchTools.quiz}
                onOpenToolWithDoc={(toolId, doc) => {
                  if (toolId === 'quiz') {
                    if (!workbenchTools.quiz) {
                      dialog.toast('请先在「工作台」安装互动测验工具', 'warn');
                      return;
                    }
                    setPrefillTool({ toolId: 'quiz_engine', input: { markdown_content: doc.content, title: doc.title }, nonce: Date.now() });
                    setToolTab('quiz');
                  } else if (toolId === 'resume') {
                    setPrefillTool({ toolId: 'resume', input: { action: 'load_resume', title: doc.title, dsl: doc.content, doc_id: doc.id }, nonce: Date.now() });
                    setToolTab('resume');
                  } else if (toolId === 'planner') {
                    if (!workbenchTools.planner) {
                      dialog.toast('请先在「工作台」安装计划表工具', 'warn');
                      return;
                    }
                    setPrefillTool({ toolId: 'planner', input: { doc_id: doc.id, title: doc.title }, nonce: Date.now() });
                    setToolTab('planner');
                  } else {
                    setPrefillTool({ toolId: 'doc_convert', input: { mode: 'export_pdf', markdown_content: doc.content, title: doc.title }, nonce: Date.now() });
                    setToolTab('doc_convert');
                  }
                  switchCenterMode('tools');
                  setMobilePane('center');
                }}
                onEditDiagramInWorkbench={(target) => {
                  const replaceSource = activeDoc
                    ? {
                        docId: activeDoc.id,
                        docTitle: activeDoc.title,
                        storage: (activeDoc.storage || 'local') as 'local' | 'cloud',
                        kind: (target.imageSrc ? 'image' : 'diagram') as 'image' | 'diagram',
                        origLang: target.engine || '',
                        origCode: target.code || '',
                        occurrenceIndex: target.occurrenceIndex ?? -1,
                        origRawImageSrc: target.rawImageSrc || target.imageSrc || '',
                        imgOccurrenceIndex: target.imgOccurrenceIndex ?? -1,
                        sourceContent: target.sourceContent,
                      }
                    : undefined;
                  if (target.imageSrc) {
                    setPrefillTool({
                      toolId: 'image_to_diagram',
                      input: { image_src: target.imageSrc, replaceSource },
                      nonce: Date.now(),
                    });
                  } else {
                    const normEngine = target.engine === 'circuit' ? 'mechanics' : target.engine || 'mechanics';
                    setPrefillTool({
                      toolId: 'diagram_render',
                      input: { engine: normEngine, code: target.code || '', mode: 'visual', replaceSource },
                      nonce: Date.now(),
                    });
                  }
                  setToolTab('diagram_render');
                  switchCenterMode('tools');
                  setMobilePane('center');
                }}
                onCalculateFormulaInWorkbench={(latex) => {
                  if (!workbenchTools.calculator) {
                    dialog.toast('请先在「工作台」安装科学计算器', 'warn');
                    setToolTab('toolbox');
                    switchCenterMode('tools');
                    setMobilePane('center');
                    return;
                  }
                  setPrefillTool({
                    toolId: 'calculator',
                    input: { expr: latex },
                    nonce: Date.now(),
                  });
                  setToolTab('calculator');
                  switchCenterMode('tools');
                  setMobilePane('center');
                }}
                onOpenReadingInfo={setReadingInfoTarget}
                onReadingStatusChange={setReadingStatusText}
                immersiveEligible={immersiveEligible}
                immersiveActive={immersiveActive}
                immersiveExitSeq={immersiveExitSeq}
                onEnterImmersive={enterImmersiveMode}
                onOpenWikiLink={(target) => void handleOpenWikiLink(target)}
              />
            </div>
          )}
          {visitedPanes.tools && (
            <div className={`center-pane-slot ${centerMode === 'tools' ? 'is-active' : 'is-hidden'}`} aria-hidden={centerMode !== 'tools'}>
              <ToolWorkbenchPane
                ownerKey={cloudUser?.id || 'guest'}
                isMobileDevice={isMobileDevice}
                activeTab={toolTab}
                onTabChange={setToolTab}
                theme={theme}
                prefillTool={prefillTool}
                hasActiveDoc={!!activeDoc}
                activeDoc={activeDoc}
                activeDocContent={activeDoc?.content}
                activeDocTitle={activeDoc?.title}
                docs={docs}
                books={books}
                cloudUser={cloudUser}
                workbenchTools={workbenchTools}
                allowArchivedTools={archivePolicy.allow_tools}
                toolboxCatalog={toolboxCatalog}
                localToolboxStatus={localToolboxStatus}
                toolboxLoading={toolboxLoading}
                onRefreshToolbox={() => refreshToolboxCatalog(true)}
                onInstallTool={handleInstallToolboxTool}
                onUninstallTool={handleUninstallToolboxTool}
                onOpenToolDocs={(item) => {
                  setShareJumpTarget({
                    shareId: officialDocsShareId || undefined,
                    fallbackTitle: 'Logos 官方文档',
                    entryTitle: item.doc_title || item.name,
                    nonce: Date.now(),
                  });
                  switchCenterMode('share');
                  setMobilePane('center');
                }}
                onRequireAuth={() => setShowAuth(true)}
                onOpenFriends={() => setShowFriends(true)}
                onOpenKBDoc={(docId) => {
                  switchCenterMode('kb');
                  const targetDoc = docs.find((d) => d.id === docId);
                  void selectDoc(docId, targetDoc?.storage || (cloudUser ? 'cloud' : 'local'));
                }}
                onKBRefresh={() => {
                  void refreshCollections(true);
                  void refreshBooks(true);
                  void refreshDocs('', true);
                }}
                onLoadDocContent={async (summary) => {
                  const st = summary.storage || 'local';
                  try {
                    return await loadDocContent(summary, undefined, true);
                  } catch (e) {
                    handleKBLockError(e, st);
                    return null;
                  }
                }}
                onSaveQuizResultDoc={handleSaveQuizResultDoc}
                onInsertToDoc={(snip) => void handleInsertToActiveDoc(snip)}
                onReplaceInDoc={handleReplaceDiagramInDoc}
                onCreateDocFromTool={(title, md) => handleCreateDocFromTool(title, md)}
                onUpdateKBDoc={handleUpdateKBDocFromTool}
                onSendToAssistant={(prompt) => {
                  setExternalPrompt(prompt);
                  setRightCollapsed(false);
                  setMobilePane('chat');
                }}
                onShareImageBlob={IS_PORTABLE_EDITION ? undefined : (file, previewUrl, imgTitle) => {
                  if (!cloudUser) {
                    dialog.toast('请先登录 Holos 账号后再发布图像到共享区', 'warn');
                    setShowAuth(true);
                    return;
                  }
                  setQuickSharePrefill({
                    kind: 'image',
                    title: imgTitle,
                    imageFile: file,
                    imagePreviewUrl: previewUrl,
                  });
                }}
              />
            </div>
          )}
          {!IS_PORTABLE_EDITION && visitedPanes.resources && (
            <div className={`center-pane-slot ${centerMode === 'resources' ? 'is-active' : 'is-hidden'}`} aria-hidden={centerMode !== 'resources'}>
              <ResourceVaultPane
                user={cloudUser}
                onRequireAuth={() => setShowAuth(true)}
                onStorageChanged={(u) => {
                  if (u) setCloudUser(u);
                  void refreshCollections(true);
                  void refreshBooks(true);
                  void refreshDocs('', true);
                }}
                onOpenKBDoc={(docId) => {
                  switchCenterMode('kb');
                  const targetDoc = docs.find((d) => d.id === docId);
                  void selectDoc(docId, targetDoc?.storage || (cloudUser ? 'cloud' : 'local'));
                }}
                onOpenMembership={() => setShowMembership(true)}
                onSendToAssistant={(prompt) => {
                  setExternalPrompt(prompt);
                  setRightCollapsed(false);
                  setMobilePane('chat');
                }}
                onSendFileToTool={(toolId, file) => {
                  const dlUrl = api.getCloudStorageDownloadUrl(file.scope, file.rel_path, false);
                  if (toolId === 'image_to_diagram') {
                    setPrefillTool({ toolId: 'image_to_diagram', input: { image_src: dlUrl }, nonce: Date.now() });
                    setToolTab('diagram_render');
                  } else {
                    setPrefillTool({
                      toolId: 'doc_convert',
                      input: { mode: 'auto', file_path: file.rel_path, vault_file_url: dlUrl },
                      nonce: Date.now(),
                    });
                    setToolTab('doc_convert');
                  }
                  switchCenterMode('tools');
                  setMobilePane('center');
                }}
              />
            </div>
          )}
          {!IS_PORTABLE_EDITION && visitedPanes.share && (
            <div className={`center-pane-slot ${centerMode === 'share' ? 'is-active' : 'is-hidden'}`} aria-hidden={centerMode !== 'share'}>
              <SharedZonePane
                onReferenceInChat={handleReferenceShareFromPane}
                theme={theme}
                cloudUser={cloudUser}
                webCloudOnly={webCloudOnly}
                collections={collections}
                books={books}
                docs={docs}
                myShares={myShares}
                initialShareId={initialShareId}
                jumpTarget={shareJumpTarget}
                refreshSignal={shareRefreshSignal}
                onRequireAuth={() => setShowAuth(true)}
                onOpenFriendChat={(friendId) => {
                  setFriendModalInitChat(friendId);
                  setShowFriends(true);
                }}
                onKBUpdated={(target) => {
                  void refreshCollections(!!cloudUser);
                  void refreshBooks(!!cloudUser);
                  void refreshDocs('', !!cloudUser);
                  if (target?.docId) {
                    void selectDoc(target.docId, target.storage);
                    switchCenterMode('kb');
                  }
                }}
              />
            </div>
          )}
        </section>

        <div className={`resizer-v ${rightCollapsed ? 'desktop-collapsed' : ''}`} onMouseDown={startResizeRight} title="拖动调整右侧栏宽度" />

        <aside
          className={`pane pane-chat ${rightCollapsed ? 'desktop-collapsed' : ''} ${mobilePane === 'chat' ? 'mobile-active' : ''}`}
          style={{ width: rightWidth }}
          aria-hidden={rightCollapsed}
        >
          <ChatAssistantPane
            uiVis={uiVis}
            shareRefs={IS_PORTABLE_EDITION ? [] : shareRefs}
            onAddShareRef={IS_PORTABLE_EDITION ? undefined : handleAddShareRef}
            onRemoveShareRef={IS_PORTABLE_EDITION ? undefined : handleRemoveShareRef}
            shareCatalog={IS_PORTABLE_EDITION ? [] : Array.from(shareItemsById.values())}
            ownerKey={cloudUser?.id || 'guest'}
            docs={archivePolicy.allow_reference ? docs : docs.filter((d) => !isDocEffectivelyArchived(d, books, collections))}
            books={books}
            docRefs={archivePolicy.allow_reference ? docRefs : docRefs.filter((d) => !isDocEffectivelyArchived(d, books, collections))}
            onRefreshKnowledge={async () => {
              await refreshCollections();
              await refreshBooks();
              await refreshDocs();
            }}
            onRemoveDocRef={(id) => setDocRefs((prev) => prev.filter((d) => d.id !== id))}
            onAddDocRef={(doc) => {
              if (!archivePolicy.allow_reference && isDocEffectivelyArchived(doc, books, collections)) {
                dialog.toast('已归档合集、书籍或文档禁止引用，请在设置中开启或先取消归档', 'warn');
                return;
              }
              setDocRefs((prev) => (prev.some((x) => x.id === doc.id) ? prev : [...prev, doc]));
            }}
            onLoadDocContent={loadDocContent}
            proposals={proposals}
            onApproveProposal={handleApproveProposal}
            onRejectProposal={handleRejectProposal}
            onOpenInToolWorkbench={(toolId, input, output) => {
              setPrefillTool({ toolId, input, output, nonce: Date.now() });
              switchCenterMode('tools');
              setMobilePane('center');
            }}
            onBeforeTurnStart={handleBeforeTurnStart}
            onTurnRollback={handleTurnRollback}
            onTurnFinished={handleTurnFinished}
            onAssistantSettingsPatch={handleAssistantSettingsPatch}
            onAssistantMemoryCommand={handleAssistantMemoryCommand}
            onAssistantResumeCommand={handleAssistantResumeCommand}
            externalPrompt={externalPrompt}
            externalPromptFeatureKey={externalPromptFeatureKey}
            onConsumeExternalPrompt={() => {
              setExternalPrompt(null);
              setExternalPromptFeatureKey(null);
            }}
            externalSessionId={externalChatSessionId}
            onConsumeExternalSession={() => setExternalChatSessionId(null)}
            workbenchTools={workbenchTools}
            onMobileBack={() => setMobilePane('center')}
            theme={theme}
          />
        </aside>
      </main>

      <BottomStatusBar
        bookCount={books.length}
        docCount={docs.length}
        cloudConnected={!!cloudUser}
        connError={!!connError}
      />

      <nav className="mobile-nav">
        {centerMode === 'kb' && (
          <button
            className={`mobile-nav-btn ${mobilePane === 'sidebar' ? 'active' : ''}`}
            onClick={() => setMobilePane('sidebar')}
          >
            <Columns size={18} />
            <span>{tx('目录', 'Sidebar')}</span>
          </button>
        )}
        <button
          className={`mobile-nav-btn ${mobilePane === 'center' ? 'active' : ''}`}
          onClick={() => setMobilePane('center')}
        >
          {centerMode === 'kb' ? (
            <BookOpen size={18} />
          ) : centerMode === 'resources' ? (
            <HardDrive size={18} />
          ) : centerMode === 'tools' ? (
            <Wrench size={18} />
          ) : (
            <Globe size={18} />
          )}
          <span>{centerMode === 'kb' ? tx('正文', 'Editor') : centerMode === 'resources' ? tx('资源仓', 'Vault') : centerMode === 'tools' ? tx('工作台', 'Workbench') : tx('共享区', 'Shared')}</span>
        </button>
        <button
          className={`mobile-nav-btn ${mobilePane === 'chat' ? 'active' : ''}`}
          onClick={() => setMobilePane('chat')}
        >
          <MessageSquare size={18} />
          <span>{tx('AI 助手', 'Assistant')}</span>
          {pendingCount > 0 && (
            <span
              className="badge badge-danger"
              style={{ position: 'absolute', top: 4, right: 16, padding: '1px 5px', fontSize: 10 }}
            >
              {pendingCount}
            </span>
          )}
        </button>
      </nav>

      {immersiveActive && (
        <div className="immersive-wake-bottom" aria-hidden="true">
          <div className="immersive-mini-bar mono" title={tx('阅读量/阅读进度 时间估计/阅读时间（轻点任意位置恢复界面）', 'Volume/Progress Est./Elapsed (Tap anywhere to exit)')}>
            {readingStatusText || tx('0字/0% 约1分钟/0秒', '0w/0% ~1m/0s')}
          </div>
        </div>
      )}

      {!IS_PORTABLE_EDITION && quickSharePrefill && (
        <SharePublishModal
          collections={collections}
          books={books}
          docs={docs}
          cloudUser={cloudUser}
          webCloudOnly={webCloudOnly}
          myShares={myShares}
          prefill={quickSharePrefill}
          onRequireAuth={() => setShowAuth(true)}
          onClose={() => setQuickSharePrefill(null)}
          onPublished={() => {
            setQuickSharePrefill(null);
            setShareRefreshSignal((n) => n + 1);
            setCenterMode('share');
            setMobilePane('center');
          }}
        />
      )}

      {showApprovals && (
        <ApprovalQueueModal
          proposals={proposals}
          theme={theme}
          onClose={() => setShowApprovals(false)}
          onApprove={handleApproveProposal}
          onReject={handleRejectProposal}
        />
      )}

      {showSettings && (
        <SettingsModal
          cloudUser={cloudUser}
          onClose={() => setShowSettings(false)}
          onReconnected={() => void initialLoad()}
          onSettingsSynced={(us) => {
            if (cloudUser) applyAccountSettings(cloudUser, us);
            else setUiVis(loadLocalUIVisibility('guest', uiDeviceProfile));
          }}
        />
      )}
      <GlobalLoadingOverlay />

      {!IS_PORTABLE_EDITION && showMembership && (
        <MembershipModal
          user={cloudUser}
          onClose={() => setShowMembership(false)}
          onRequireAuth={() => setShowAuth(true)}
          onJumpToKB={() => switchCenterMode('kb')}
          onJumpToShare={() => switchCenterMode('share')}
          onUserUpdated={(u) => setCloudUser(u)}
        />
      )}

      {!IS_PORTABLE_EDITION && showFriends && (
        <FriendsModal
          user={cloudUser}
          theme={theme}
          initialAddFriendId={friendModalInitAdd}
          initialChatFriendId={friendModalInitChat}
          onClose={() => {
            setShowFriends(false);
            setFriendModalInitAdd('');
            setFriendModalInitChat('');
          }}
          onRequireAuth={() => setShowAuth(true)}
          onPendingCountChange={(c) => setPendingFriendCount(c)}
          onUnreadCountChange={(c) => setFriendUnreadCount(c)}
          onStartTeachingWithFriend={
            workbenchTools.teaching
              ? (friend) => {
                  setPrefillTool({ toolId: 'teaching', input: { friend_id: friend.friend_id }, nonce: Date.now() });
                  setToolTab('teaching');
                  switchCenterMode('tools');
                  setMobilePane('center');
                }
              : undefined
          }
          onStartCollabWithFriend={
            workbenchTools.collab
              ? (friend) => {
                  setPrefillTool({ toolId: 'collab', input: { friend_id: friend.friend_id }, nonce: Date.now() });
                  setToolTab('collab');
                  switchCenterMode('tools');
                  setMobilePane('center');
                }
              : undefined
          }
        />
      )}

      {!IS_PORTABLE_EDITION && showScanner && (
        <QRScannerModal
          onClose={() => setShowScanner(false)}
          onDetected={handleQrDetected}
        />
      )}

      {!IS_PORTABLE_EDITION && showNotifications && (
        <NotificationCenterModal
          user={cloudUser}
          onClose={() => setShowNotifications(false)}
          onRequireAuth={() => setShowAuth(true)}
          onUnreadCountChange={(c) => setNotificationUnread(c)}
          onSelectNotification={(n) => {
            setShowNotifications(false);
            handleNotificationNavigation(n.kind, n.payload);
          }}
        />
      )}

      {!IS_PORTABLE_EDITION && showAuth && (
        <AuthModal
          user={cloudUser}
          onClose={() => setShowAuth(false)}
          onAuthenticated={(u) => applyAuthenticatedSession(u)}
          onOpenResourceVault={() => {
            switchCenterMode('resources');
            setMobilePane('center');
          }}
          onOpenMembership={() => setShowMembership(true)}
        />
      )}
      <TTSFloatingBar accountKey={cloudUser?.id || ''} />
      <GlobalIMEDock
        ownerKey={cloudUser?.id || 'guest'}
        onSavePrefs={(nextIme) => {
          if (cloudUser?.id) {
            void api.updateUserSettings({ prefs: { ime_prefs: nextIme } }).catch(() => {});
          }
        }}
      />
      {pendingMdDrop && (
        <MdDropImportModal
          files={pendingMdDrop}
          activeDocTitle={activeDoc?.title}
          hasActiveDoc={!!activeDoc}
          webCloudOnly={webCloudOnly}
          cloudUser={cloudUser}
          busy={mdDropBusy}
          onClose={() => setPendingMdDrop(null)}
          onChoose={(act) => void handleChooseMdDropAction(act)}
        />
      )}
      {kbPwdModal?.open && (
        <PasswordModal
          open={kbPwdModal.open}
          mode={kbPwdModal.mode}
          targetType={kbPwdModal.targetType}
          targetId={kbPwdModal.targetId}
          title={kbPwdModal.title}
          storage={kbPwdModal.storage}
          hasExistingPassword={kbPwdModal.hasExisting}
          onClose={() => setKbPwdModal(null)}
          onSuccess={async (res) => {
            if (res.mode === 'set' || res.mode === 'remove') {
              const colBookIds =
                res.targetType === 'collection' && res.targetId
                  ? new Set(booksRef.current.filter((b) => b.collection_id === res.targetId && (b.storage || 'local') === kbPwdModal.storage).map((b) => b.id))
                  : null;
              if (res.targetType === 'doc' && res.targetId) {
                docCacheRef.current.delete(`${kbPwdModal.storage}:${res.targetId}`);
              } else if (res.targetType === 'book' && res.targetId) {
                for (const [k, d] of docCacheRef.current.entries()) {
                  if (d.book_id === res.targetId && (d.storage || 'local') === kbPwdModal.storage) {
                    docCacheRef.current.delete(k);
                  }
                }
              } else if (res.targetType === 'collection' && res.targetId && colBookIds) {
                for (const [k, d] of docCacheRef.current.entries()) {
                  if (
                    (d.storage || 'local') === kbPwdModal.storage &&
                    (d.collection_id === res.targetId || (d.book_id && colBookIds.has(d.book_id)))
                  ) {
                    docCacheRef.current.delete(k);
                  }
                }
              }
              if (res.mode === 'set') {
                if (
                  activeDocRef.current &&
                  (activeDocRef.current.storage || 'local') === kbPwdModal.storage &&
                  ((res.targetType === 'doc' && activeDocRef.current.id === res.targetId) ||
                    (res.targetType === 'book' && activeDocRef.current.book_id === res.targetId) ||
                    (res.targetType === 'collection' &&
                      colBookIds &&
                      (activeDocRef.current.collection_id === res.targetId ||
                        (activeDocRef.current.book_id && colBookIds.has(activeDocRef.current.book_id)))))
                ) {
                  setActiveDoc(null);
                }
              }
            }
            const msg =
              res.mode === 'unlock'
                ? '已解锁（1 小时内本人与助手均可免密操作）'
                : res.mode === 'remove'
                ? '已移除访问密码'
                : '密码已设置并立即生效锁定';
            dialog.toast(msg, 'success');
            const retry = kbPwdModal.retry;
            setKbPwdModal(null);
            await refreshCollections();
            await refreshBooks();
            await refreshDocs();
            if (activeDocRef.current && res.mode !== 'set') {
              const reloaded = await loadDocContent(activeDocRef.current);
              if (reloaded) setActiveDoc(reloaded);
            }
            if (retry) {
              await retry();
            }
          }}
        />
      )}
      {readingInfoTarget && (
        <ReadingInfoModal
          target={readingInfoTarget}
          activeDocId={activeDoc?.id}
          activeDocContent={
            readingInfoTarget.type === 'doc' && typeof readingInfoTarget.liveContent === 'string'
              ? readingInfoTarget.liveContent
              : activeDoc?.content
          }
          accountKey={cloudUser?.id || 'guest'}
          theme={theme}
          onClose={() => setReadingInfoTarget(null)}
        />
      )}
      {startupUpdate && !isWebCloudOnlyClient() && (
        <StartupUpdateModal
          manifest={startupUpdate.manifest}
          targetVersion={startupUpdate.targetVersion}
          onClose={() => setStartupUpdate(null)}
          onSkipVersion={(ver) => {
            localStorage.setItem('logos_skipped_update_ver_v1', ver);
            setStartupUpdate(null);
          }}
        />
      )}
      <DesktopFilePickerModal />
      <BystanderFloatingOverlay />
    </div>
    </FilePreviewProvider>
    </WebPreviewProvider>
  );
};
