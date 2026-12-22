import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { EXTRA_EN, EXTRA_ZH_CN } from './extra_dicts';
import { MN_MONG_DICT, MN_MONG_TX_MAP } from './mn_mong';
import { storagePrefix } from '../config/edition';

export type BuiltinLocale = 'zh-CN' | 'en' | 'mn-Mong';
export type LocaleChoice = BuiltinLocale | 'custom';

export interface CustomLanguagePack {
  name: string;
  author?: string;
  updated_at?: string;
  strings: Record<string, string>;
}

const STORAGE_LANG_KEY = () => storagePrefix('logos_ui_lang_v1');
const STORAGE_CUSTOM_LANG_KEY = () => storagePrefix('logos_custom_lang_pack_v1');

export const ZH_CN_DICT: Record<string, string> = {
  'app.name': 'Logos',
  'app.fullName': '知明 Logos',
  'app.portableBadge': '离线便携版',
  'nav.kb': '知识库',
  'nav.resources': '资源仓',
  'nav.share': '共享区',
  'nav.tools': '工作台',
  'nav.chat': '助手',
  'topbar.holosLogin': 'Holos 登录',
  'topbar.approvals': '审批',
  'topbar.theme': '切换深/浅主题',
  'topbar.scan': '扫一扫 · 添加好友 / 打开共享二维码',
  'topbar.notifications': '通知中心',
  'topbar.friends': '好友管理、消息与协作圈',
  'topbar.membership': '会员权益',
  'topbar.settings': '设置',
  'settings.title': '设置',
  'settings.saveAll': '保存全部设置',
  'settings.saving': '保存中...',
  'settings.tab.general': '语言与常规',
  'settings.tab.models': '模型配置',
  'settings.tab.assistant': '助手规则与技能',
  'settings.tab.archive': '已归档文档权限',
  'settings.tab.linguistics': '翻译与标音',
  'settings.tab.speech': '朗读配置',
  'settings.tab.search': '聚合搜索',
  'settings.tab.workbench': '工作台',
  'settings.tab.notifications': '通知与后台',
  'settings.tab.about': '关于与更新',
  'settings.lang.heading': '界面语言与本地化包',
  'settings.lang.select': '当前显示语言',
  'settings.lang.zh': '简体中文',
  'settings.lang.en': 'English',
  'settings.lang.mn': 'ᠮᠣᠩᠭᠣᠯ ᠬᠡᠯᠡ',
  'settings.lang.custom': '自定义语言文件',
  'settings.lang.importBtn': '导入语言 JSON',
  'settings.lang.exportBtn': '导出模板 JSON',
  'settings.lang.clearBtn': '移除自定义语言包',
  'settings.lang.loaded': '已加载语言包：',
  'settings.lang.none': '未导入自定义语言包，可点击导出模板后翻译并导入生效。',
  'settings.archive.heading': '已归档文档权限策略',
  'settings.archive.desc': '控制已归档的文档或归档书籍下属章节在各模块中的可见性与可用权限（默认全部关闭以隔离归档资料）。',
  'settings.archive.allowSearch': '允许被搜索（知识库检索与助手检索）',
  'settings.archive.allowReference': '允许被引用（助手对话 @ 引用与读取）',
  'settings.archive.allowReadEdit': '允许阅读和编辑（打开、修改与提案应用）',
  'settings.archive.allowTools': '允许在工具处使用（如测验工具等）',
  'settings.assistant.heading': 'Logos 助手前置规则与技能 (Skills)',
  'settings.assistant.rulesLabel': '前置提示词（全局规则）',
  'settings.assistant.rulesPlaceholder': '输入对 Logos 助手始终生效的全局规则、输出风格、工作流约定…',
  'settings.assistant.skillsLabel': '已安装技能（支持输入「/」快速触发）',
  'settings.assistant.importSkill': '安装技能 (.md / SKILL.md / .json)',
  'settings.assistant.addSkill': '新建技能',
  'settings.assistant.noSkills': '暂无已安装技能。可点击「安装技能」导入 SKILL.md，或「新建技能」手动编写并在对话中键入 / 调用。',
  'settings.about.introTitle': '关于知明 Logos',
  'settings.about.introBody': '知明 Logos 是一款融合本地与云端知识库（书籍 + 分组 + Markdown + LaTeX）、AI 助手与科学/学习工具引擎的一体化知识工作空间。',
  'settings.about.upstreamLabel': '上游账号与生态平台：',
  'settings.about.upstreamValue': '月印万川 Holos',
  'settings.about.devLabel': '开发者：',
  'settings.about.devValue': 'Nars',
  'settings.about.repoLabel': '开源仓库：',
  'settings.about.checkUpdate': '检查更新',
  'settings.about.checking': '检查中...',
  'settings.about.updateNow': '立即更新',
  'settings.about.downloading': '下载中...',
  'settings.about.releases': '历史版本',
  'chat.placeholder': '向 Logos 提问，可直接拖入或粘贴图片/文档，输入 / 查看快捷指令与技能',
  'chat.interjectPlaceholder': 'AI 正在运行，输入内容按回车或点击「插话」即可实时补充引导…',
  'chat.askConfirm': '确认回复',
  'chat.askCustomPlaceholder': '或输入您的自由补充回答…',
  'chat.askAnswered': '已回复',
  'share.viewGrid': '切换图标网格',
  'share.viewList': '切换详细列表',
  'share.publish': '发布共享',
  'share.importToKB': '移入知识库',
  'kb.undo': '撤销 (Ctrl+Z)',
  'kb.redo': '重做 (Ctrl+Y)',
  'kb.folderBookSuccess': '已将文件夹《{title}》作为书籍导入，共 {count} 个 Markdown 章节',
  'kb.folderMixedWarn': '拖入的文件夹包含非 Markdown 文件，已按常规文件尝试处理',
  'status.ready': '就绪',
  'status.running': '执行中',
  'status.moreTasks': '+{count} 项进行中',
  'status.taskCountTitle': '当前任务队列',
  'status.empty': '暂无运行中的后台任务',
  'status.stop': '停止任务',
  'status.delete': '删除任务',
  'status.booksDocs': '{books} 书籍 · {docs} 文档',
  ...EXTRA_ZH_CN,
};

export const EN_DICT: Record<string, string> = {
  'app.name': 'Logos',
  'app.fullName': 'Zhiming Logos',
  'app.portableBadge': 'Portable',
  'nav.kb': 'Library',
  'nav.resources': 'Vault',
  'nav.share': 'Shared',
  'nav.tools': 'Workbench',
  'nav.chat': 'Assistant',
  'topbar.holosLogin': 'Holos Sign In',
  'topbar.approvals': 'Approvals',
  'topbar.theme': 'Toggle Light/Dark Theme',
  'topbar.scan': 'Scan QR · Add Friend / Open Share',
  'topbar.notifications': 'Notifications',
  'topbar.friends': 'Friends & Collaboration',
  'topbar.membership': 'Membership',
  'topbar.settings': 'Settings',
  'settings.title': 'Settings',
  'settings.saveAll': 'Save All Settings',
  'settings.saving': 'Saving...',
  'settings.tab.general': 'Language & General',
  'settings.tab.models': 'Models & API',
  'settings.tab.assistant': 'Assistant Rules & Skills',
  'settings.tab.archive': 'Archived Doc Policy',
  'settings.tab.linguistics': 'Translation & Phonetics',
  'settings.tab.speech': 'Read Aloud (TTS)',
  'settings.tab.search': 'Meta Search',
  'settings.tab.workbench': 'Workbench',
  'settings.tab.notifications': 'Notifications',
  'settings.tab.about': 'About & Updates',
  'settings.lang.heading': 'Interface Language & Localization',
  'settings.lang.select': 'Display Language',
  'settings.lang.zh': '简体中文 (Chinese)',
  'settings.lang.en': 'English',
  'settings.lang.mn': 'ᠮᠣᠩᠭᠣᠯ ᠬᠡᠯᠡ',
  'settings.lang.custom': 'Custom Language File',
  'settings.lang.importBtn': 'Import Language JSON',
  'settings.lang.exportBtn': 'Export Template JSON',
  'settings.lang.clearBtn': 'Remove Custom Pack',
  'settings.lang.loaded': 'Loaded language pack: ',
  'settings.lang.none': 'No custom language pack imported. Export the JSON template, edit translations, and import it.',
  'settings.archive.heading': 'Archived Document Permissions',
  'settings.archive.desc': 'Configure what actions remain allowed on archived documents and archived books (all disabled by default).',
  'settings.archive.allowSearch': 'Allow Searching (KB search & assistant lookup)',
  'settings.archive.allowReference': 'Allow Referencing (@ citations & assistant read)',
  'settings.archive.allowReadEdit': 'Allow Reading & Editing (open, modify & approve edits)',
  'settings.archive.allowTools': 'Allow Using in Tools (e.g., Quiz / Workbench)',
  'settings.assistant.heading': 'Logos Assistant Global Rules & Skills',
  'settings.assistant.rulesLabel': 'Pre-Prompt (Global Rules)',
  'settings.assistant.rulesPlaceholder': 'Enter persistent instructions always injected into Logos Assistant…',
  'settings.assistant.skillsLabel': 'Installed Skills (Trigger via "/" in chat)',
  'settings.assistant.importSkill': 'Install Skill (.md / SKILL.md / .json)',
  'settings.assistant.addSkill': 'New Skill',
  'settings.assistant.noSkills': 'No skills installed yet. Import a SKILL.md file or create one to trigger with "/" in chat.',
  'settings.about.introTitle': 'About Zhiming Logos',
  'settings.about.introBody': 'Logos integrates structured Markdown + LaTeX knowledge books, an agentic AI assistant, and interactive scientific & study tools.',
  'settings.about.upstreamLabel': 'Upstream Platform: ',
  'settings.about.upstreamValue': 'Holos',
  'settings.about.devLabel': 'Developer: ',
  'settings.about.devValue': 'Nars',
  'settings.about.repoLabel': 'GitHub Repository: ',
  'settings.about.checkUpdate': 'Check Updates',
  'settings.about.checking': 'Checking...',
  'settings.about.updateNow': 'Update Now',
  'settings.about.downloading': 'Downloading...',
  'settings.about.releases': 'Releases',
  'chat.placeholder': 'Ask Logos, drop/paste images or files, or type "/" for commands & skills',
  'chat.interjectPlaceholder': 'AI is running — type and press Enter or click Interject to steer live…',
  'chat.askConfirm': 'Submit Answer',
  'chat.askCustomPlaceholder': 'Or enter a custom free-text response…',
  'chat.askAnswered': 'Answered',
  'share.viewGrid': 'Grid View',
  'share.viewList': 'Detailed List View',
  'share.publish': 'Publish',
  'share.importToKB': 'Import to Library',
  'kb.undo': 'Undo (Ctrl+Z)',
  'kb.redo': 'Redo (Ctrl+Y)',
  'kb.folderBookSuccess': 'Imported folder "{title}" as a book ({count} Markdown chapters)',
  'kb.folderMixedWarn': 'Dropped folder contains non-Markdown files; falling back to regular file handling',
  'status.ready': 'Ready',
  'status.running': 'Running',
  'status.moreTasks': '+{count} active',
  'status.taskCountTitle': 'Task Queue',
  'status.empty': 'No active background tasks',
  'status.stop': 'Stop task',
  'status.delete': 'Remove task',
  'status.booksDocs': '{books} books · {docs} docs',
  ...EXTRA_EN,
};

export function applyLocaleDocumentAttr(lang: LocaleChoice) {
  if (typeof document === 'undefined' || !document.documentElement) return;
  document.documentElement.setAttribute('data-locale', lang);
  document.documentElement.lang = lang === 'custom' ? 'zh-CN' : lang;
}

export function getStoredLocale(): LocaleChoice {
  try {
    const raw = localStorage.getItem(STORAGE_LANG_KEY());
    if (raw === 'en' || raw === 'zh-CN' || raw === 'mn-Mong' || raw === 'custom') return raw;
  } catch {}
  return 'zh-CN';
}

export function saveStoredLocale(lang: LocaleChoice): LocaleChoice {
  try {
    localStorage.setItem(STORAGE_LANG_KEY(), lang);
  } catch {}
  applyLocaleDocumentAttr(lang);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('logos-language-changed', { detail: lang }));
  }
  return lang;
}

export function getCustomLanguagePack(): CustomLanguagePack | null {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_LANG_KEY());
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.strings && typeof parsed.strings === 'object') {
      return parsed as CustomLanguagePack;
    }
  } catch {}
  return null;
}

export function saveCustomLanguagePack(pack: CustomLanguagePack | null) {
  try {
    if (!pack) {
      localStorage.removeItem(STORAGE_CUSTOM_LANG_KEY());
    } else {
      localStorage.setItem(STORAGE_CUSTOM_LANG_KEY(), JSON.stringify(pack));
    }
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('logos-custom-lang-changed', { detail: pack }));
  }
}

export function translateKey(
  key: string,
  lang: LocaleChoice,
  customPack: CustomLanguagePack | null,
  params?: Record<string, string | number>,
): string {
  let tpl =
    (lang === 'custom' && customPack?.strings?.[key]) ||
    (lang === 'mn-Mong' ? (MN_MONG_DICT[key] || EN_DICT[key] || ZH_CN_DICT[key]) : undefined) ||
    (lang === 'en' ? EN_DICT[key] : ZH_CN_DICT[key]) ||
    ZH_CN_DICT[key] ||
    key;
  if (params) {
    for (const [pk, pv] of Object.entries(params)) {
      tpl = tpl.split(`{{${pk}}}`).join(String(pv)).split(`{${pk}}`).join(String(pv));
    }
  }
  return tpl;
}

export function translateText(
  zh: string,
  en?: string,
  lang: LocaleChoice = getStoredLocale(),
  customPack: CustomLanguagePack | null = getCustomLanguagePack(),
  params?: Record<string, string | number>,
): string {
  let tpl =
    (lang === 'custom' && (customPack?.strings?.[zh] || (en && customPack?.strings?.[en]))) ||
    (lang === 'mn-Mong' ? (MN_MONG_TX_MAP[zh] || MN_MONG_TX_MAP[zh.trim()] || en || zh) : undefined) ||
    (lang === 'en' ? (en || zh) : zh);
  if (params) {
    for (const [pk, pv] of Object.entries(params)) {
      tpl = tpl.split(`{{${pk}}}`).join(String(pv)).split(`{${pk}}`).join(String(pv));
    }
  }
  return tpl;
}

export interface I18nCtxValue {
  lang: LocaleChoice;
  setLang: (next: LocaleChoice) => void;
  customPack: CustomLanguagePack | null;
  importCustomPack: (pack: CustomLanguagePack) => void;
  clearCustomPack: () => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  tx: (zh: string, en?: string, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nCtxValue>({
  lang: 'zh-CN',
  setLang: () => {},
  customPack: null,
  importCustomPack: () => {},
  clearCustomPack: () => {},
  t: (k) => ZH_CN_DICT[k] || k,
  tx: (zh) => zh,
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<LocaleChoice>(() => getStoredLocale());
  const [customPack, setCustomPackState] = useState<CustomLanguagePack | null>(() => getCustomLanguagePack());

  const setLang = useCallback((next: LocaleChoice) => {
    saveStoredLocale(next);
    setLangState(next);
  }, []);

  const importCustomPack = useCallback((pack: CustomLanguagePack) => {
    saveCustomLanguagePack(pack);
    setCustomPackState(pack);
    saveStoredLocale('custom');
    setLangState('custom');
  }, []);

  const clearCustomPack = useCallback(() => {
    saveCustomLanguagePack(null);
    setCustomPackState(null);
    if (getStoredLocale() === 'custom') {
      saveStoredLocale('zh-CN');
      setLangState('zh-CN');
    }
  }, []);

  useEffect(() => {
    applyLocaleDocumentAttr(lang);
  }, [lang]);

  useEffect(() => {
    const onLang = (e: Event) => {
      const next = (e as CustomEvent<LocaleChoice>).detail;
      if (next === 'zh-CN' || next === 'en' || next === 'mn-Mong' || next === 'custom') {
        applyLocaleDocumentAttr(next);
        setLangState(next);
      }
    };
    const onPack = () => setCustomPackState(getCustomLanguagePack());
    window.addEventListener('logos-language-changed', onLang);
    window.addEventListener('logos-custom-lang-changed', onPack);
    return () => {
      window.removeEventListener('logos-language-changed', onLang);
      window.removeEventListener('logos-custom-lang-changed', onPack);
    };
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => translateKey(key, lang, customPack, params),
    [lang, customPack],
  );

  const tx = useCallback(
    (zh: string, en?: string, params?: Record<string, string | number>) =>
      translateText(zh, en, lang, customPack, params),
    [lang, customPack],
  );

  return React.createElement(
    I18nContext.Provider,
    { value: { lang, setLang, customPack, importCustomPack, clearCustomPack, t, tx } },
    children,
  );
};

export function useI18n(): I18nCtxValue {
  return useContext(I18nContext);
}
