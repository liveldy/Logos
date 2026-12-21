import { IS_PORTABLE_EDITION, storagePrefix } from '../config/edition';
import { translateText } from '../i18n';
import {
  FeatureModelKey,
  FeatureModelRoute,
  FeatureModelRoutes,
  LLMModelInfo,
  ModelLibraryProfile,
  ThinkingLevel,
} from '../types';

export interface LLMPresetSpec {
  id: string;
  name: string;
  url: string;
  model: string;
  models: string[];
}

export const LLM_PRESETS: LLMPresetSpec[] = [
  {
    id: 'tokendance',
    name: 'TokenDance',
    url: 'https://tokendance.space/gateway/v1',
    model: 'deepseek-v4.1-flash',
    models: ['deepseek-v4.1-flash', 'deepseek-v3.2', 'gpt-4o', 'claude-sonnet-4-5', 'gemini-2.5-flash'],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    url: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    id: 'gpt',
    name: 'GPT (OpenAI)',
    url: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    models: ['gpt-5', 'gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4o-mini', 'o3', 'o4-mini'],
  },
  {
    id: 'qwen',
    name: 'Qwen (通义千问)',
    url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    models: ['qwen3-max', 'qwen-plus', 'qwen-turbo', 'qwq-plus', 'qwen-vl-max', 'Qwen/Qwen2.5-72B-Instruct'],
  },
  {
    id: 'muse',
    name: 'Muse',
    url: 'https://api.muse.ai/v1',
    model: 'muse-chat',
    models: ['muse-pro', 'muse-chat', 'muse-reasoner', 'muse-vision'],
  },
  {
    id: 'claude',
    name: 'Claude (Anthropic)',
    url: 'https://api.anthropic.com/v1',
    model: 'claude-sonnet-4-5',
    models: ['claude-sonnet-4-5', 'claude-opus-4-1', 'claude-3-7-sonnet-latest', 'claude-3-5-haiku-latest'],
  },
  {
    id: 'glm',
    name: 'GLM (智谱清言)',
    url: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4.5',
    models: ['glm-4.5', 'glm-4.5-air', 'glm-4-plus', 'glm-4v-plus', 'glm-z1-air'],
  },
  {
    id: 'grok',
    name: 'Grok (xAI)',
    url: 'https://api.x.ai/v1',
    model: 'grok-3',
    models: ['grok-4', 'grok-3', 'grok-3-mini', 'grok-2-vision-1212'],
  },
  {
    id: 'gemini',
    name: 'Gemini (Google)',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-3-flash-preview'],
  },
  {
    id: 'ollama',
    name: 'Ollama (本地)',
    url: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5:7b',
    models: ['qwen2.5:7b', 'qwen3:8b', 'deepseek-r1:7b', 'llama3.2:latest'],
  },
  {
    id: 'custom',
    name: '自定义模型',
    url: '',
    model: '',
    models: [],
  },
];

export const THINKING_LEVEL_OPTIONS: Array<{ value: ThinkingLevel; label: string; shortLabel: string }> = [
  { value: 'auto', label: '自动（按模型默认）', shortLabel: '思考: 自动' },
  { value: 'off', label: '关闭思考', shortLabel: '思考: 关' },
  { value: 'low', label: '轻度思考 (Low)', shortLabel: '思考: 低' },
  { value: 'medium', label: '适中思考 (Medium)', shortLabel: '思考: 中' },
  { value: 'high', label: '深度思考 (High)', shortLabel: '思考: 高' },
];

export function getLLMPresets(): LLMPresetSpec[] {
  return LLM_PRESETS.map((p) => {
    if (p.id === 'qwen') return { ...p, name: translateText('Qwen (通义千问)', 'Qwen (Tongyi)') };
    if (p.id === 'glm') return { ...p, name: translateText('GLM (智谱清言)', 'GLM (Zhipu)') };
    if (p.id === 'ollama') return { ...p, name: translateText('Ollama (本地)', 'Ollama (Local)') };
    if (p.id === 'custom') return { ...p, name: translateText('自定义模型', 'Custom Model') };
    return p;
  });
}

export function getThinkingLevelOptions(): Array<{ value: ThinkingLevel; label: string; shortLabel: string }> {
  return [
    { value: 'auto', label: translateText('自动（按模型默认）', 'Auto (Model Default)'), shortLabel: translateText('思考: 自动', 'Think: Auto') },
    { value: 'off', label: translateText('关闭思考', 'Thinking Off'), shortLabel: translateText('思考: 关', 'Think: Off') },
    { value: 'low', label: translateText('轻度思考 (Low)', 'Light Thinking (Low)'), shortLabel: translateText('思考: 低', 'Think: Low') },
    { value: 'medium', label: translateText('适中思考 (Medium)', 'Medium Thinking (Medium)'), shortLabel: translateText('思考: 中', 'Think: Med') },
    { value: 'high', label: translateText('深度思考 (High)', 'Deep Thinking (High)'), shortLabel: translateText('思考: 高', 'Think: High') },
  ];
}

export interface FeatureModelSpec {
  key: FeatureModelKey;
  title: string;
  description: string;
}

export const ALL_FEATURE_MODEL_SPECS: FeatureModelSpec[] = [
  {
    key: 'doc_context',
    title: '文档右键 AI 操作',
    description: '文档编辑/预览右键菜单里的 AI 解析/润色/总结、AI 智能翻译、AI 音标标注',
  },
  {
    key: 'reading_study_time',
    title: '阅读信息 AI 学习时间',
    description: '知识库右键「阅读信息」中的 AI 学习完成时长分析与依据评估',
  },
  {
    key: 'assistant',
    title: 'Logos 助手（默认）',
    description: '助手对话默认使用配置，对话界面内仍可随时临时切换模型库与思考等级',
  },
  {
    key: 'quiz',
    title: '测验工坊（默认）',
    description: '客观题/简答/论述自动批改与学习评价默认使用的模型与思考等级',
  },
  {
    key: 'diagram_vision',
    title: '图像转科学绘图（默认）',
    description: '绘图工坊图片识别转 DSL 与辅助结构校正默认使用的模型配置',
  },
  {
    key: 'teaching',
    title: '1 对 1 教学工作室（默认）',
    description: 'AI 导师授课、苏格拉底追问、出题与课程计划生成默认使用配置',
  },
  {
    key: 'collab',
    title: '多方协同写作（默认）',
    description: '协作讨论、协助撰稿与全书一致性审校默认使用配置',
  },
];

export function getVisibleFeatureModelSpecs(): FeatureModelSpec[] {
  const base = IS_PORTABLE_EDITION
    ? ALL_FEATURE_MODEL_SPECS.filter((item) => item.key !== 'teaching' && item.key !== 'collab')
    : ALL_FEATURE_MODEL_SPECS;
  return base.map((item) => {
    switch (item.key) {
      case 'doc_context':
        return {
          ...item,
          title: translateText('文档右键 AI 操作', 'Doc Context Menu AI'),
          description: translateText(
            '文档编辑/预览右键菜单里的 AI 解析/润色/总结、AI 智能翻译、AI 音标标注',
            'Context-menu AI explain/polish/summarize, AI translate, and AI phonetic annotation in editor & preview',
          ),
        };
      case 'reading_study_time':
        return {
          ...item,
          title: translateText('阅读信息 AI 学习时间', 'Reading Info Study Time'),
          description: translateText(
            '知识库右键「阅读信息」中的 AI 学习完成时长分析与依据评估',
            'AI estimated study time & rationale analysis in Knowledge Base Reading Info',
          ),
        };
      case 'assistant':
        return {
          ...item,
          title: translateText('Logos 助手（默认）', 'Logos Assistant (Default)'),
          description: translateText(
            '助手对话默认使用配置，对话界面内仍可随时临时切换模型库与思考等级',
            'Default profile for Assistant chat (can be switched per turn in chat composer)',
          ),
        };
      case 'quiz':
        return {
          ...item,
          title: translateText('测验工坊（默认）', 'Quiz Workbench (Default)'),
          description: translateText(
            '客观题/简答/论述自动批改与学习评价默认使用的模型与思考等级',
            'Default model & thinking level for quiz auto-grading and learning evaluation',
          ),
        };
      case 'diagram_vision':
        return {
          ...item,
          title: translateText('图像转科学绘图（默认）', 'Image to Scientific Diagram (Default)'),
          description: translateText(
            '绘图工坊图片识别转 DSL 与辅助结构校正默认使用的模型配置',
            'Default model profile for image-to-DSL recognition and structural correction',
          ),
        };
      case 'teaching':
        return {
          ...item,
          title: translateText('1 对 1 教学工作室（默认）', '1-on-1 Teaching Studio (Default)'),
          description: translateText(
            'AI 导师授课、苏格拉底追问、出题与课程计划生成默认使用配置',
            'Default profile for AI tutor teaching, Socratic questioning, quizzes, and course planning',
          ),
        };
      case 'collab':
        return {
          ...item,
          title: translateText('多方协同写作（默认）', 'Collaborative Writing (Default)'),
          description: translateText(
            '协作讨论、协助撰稿与全书一致性审校默认使用配置',
            'Default profile for collab discussions, co-authoring, and book consistency review',
          ),
        };
      default:
        return item;
    }
  });
}

export function normalizeProviderId(raw?: string): string {
  const low = (raw || '').trim().toLowerCase();
  if (!low) return 'deepseek';
  if (low === 'openai') return 'gpt';
  if (low === 'siliconflow' || low === 'dashscope') return 'qwen';
  if (LLM_PRESETS.some((p) => p.id === low)) return low;
  return 'custom';
}

export function normalizeThinkingLevel(raw?: string): ThinkingLevel {
  switch ((raw || '').trim().toLowerCase()) {
    case 'off':
    case 'none':
    case 'disabled':
    case 'false':
    case '0':
      return 'off';
    case 'low':
    case 'minimal':
      return 'low';
    case 'medium':
    case 'med':
      return 'medium';
    case 'high':
    case 'max':
      return 'high';
    default:
      return 'auto';
  }
}

function scopedLibraryKey(uid = ''): string {
  return storagePrefix(uid ? `logos_model_library_v1_u_${uid}` : 'logos_model_library_v1_guest');
}

function scopedFeatureRoutesKey(uid = ''): string {
  return storagePrefix(uid ? `logos_feature_models_v1_u_${uid}` : 'logos_feature_models_v1_guest');
}

export function makeDefaultProfileFromLegacy(legacy?: {
  provider?: string;
  base_url?: string;
  api_key?: string;
  api_key_set?: boolean;
  api_key_masked?: string;
  model?: string;
  thinking_level?: string;
} | null): ModelLibraryProfile {
  const pid = normalizeProviderId(legacy?.provider);
  const preset = LLM_PRESETS.find((x) => x.id === pid) || LLM_PRESETS[1];
  const baseUrl = (legacy?.base_url || preset.url || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
  const model = (legacy?.model || preset.model || 'deepseek-chat').trim();
  const presetModels: LLMModelInfo[] = preset.models.map((id) => ({
    id,
    owned_by: preset.name,
    capabilities: [],
  }));
  if (model && !presetModels.some((m) => m.id === model)) {
    presetModels.unshift({ id: model, owned_by: preset.name, capabilities: [] });
  }
  return {
    id: 'lib_default',
    name: translateText('{{name}}（默认）', '{{name}} (Default)', undefined, undefined, { name: preset.name }),
    provider: pid,
    base_url: baseUrl,
    ...(legacy?.api_key ? { api_key: legacy.api_key } : {}),
    api_key_set: Boolean(legacy?.api_key_set || legacy?.api_key),
    api_key_masked: legacy?.api_key_masked || '',
    model,
    models: presetModels,
    thinking_level: normalizeThinkingLevel(legacy?.thinking_level),
    is_default: true,
  };
}

function normalizeModelList(raw: any, provider: string, activeModel: string): LLMModelInfo[] {
  const out: LLMModelInfo[] = [];
  const seen = new Set<string>();
  const add = (m: Partial<LLMModelInfo> & { id?: string }) => {
    const id = String(m?.id || '').trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    out.push({
      id,
      owned_by: m.owned_by ? String(m.owned_by) : undefined,
      capabilities: Array.isArray(m.capabilities) ? m.capabilities.map(String) : [],
    });
  };
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') add({ id: item });
      else if (item && typeof item === 'object') add(item);
    }
  }
  const preset = LLM_PRESETS.find((x) => x.id === normalizeProviderId(provider));
  if (preset) {
    for (const pid of preset.models) {
      add({ id: pid, owned_by: preset.name, capabilities: [] });
    }
  }
  if (activeModel.trim()) {
    add({ id: activeModel.trim(), owned_by: preset?.name || provider, capabilities: [] });
  }
  return out;
}

export function normalizeProfileList(
  rawList: any[],
  uid = '',
  legacyFallback?: Parameters<typeof makeDefaultProfileFromLegacy>[0],
): ModelLibraryProfile[] {
  const valid: ModelLibraryProfile[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < rawList.length; i++) {
    const r = rawList[i];
    if (!r || typeof r !== 'object') continue;
    let id = String(r.id || '').trim();
    if (!id || seenIds.has(id)) {
      id = `lib_${i + 1}_${Date.now().toString(36)}`;
    }
    seenIds.add(id);
    const provider = normalizeProviderId(r.provider);
    const preset = LLM_PRESETS.find((x) => x.id === provider);
    const base_url = String(r.base_url ?? preset?.url ?? '').trim().replace(/\/+$/, '');
    const model = String(r.model ?? preset?.model ?? '').trim();
    const name = String(r.name || preset?.name || translateText(`模型配置 ${valid.length + 1}`, `Model Profile ${valid.length + 1}`)).trim();
    const api_key = uid ? undefined : typeof r.api_key === 'string' && !r.api_key.includes('****') ? r.api_key : undefined;
    valid.push({
      id,
      name,
      provider,
      base_url,
      ...(api_key ? { api_key } : {}),
      api_key_set: Boolean(r.api_key_set || api_key),
      api_key_masked: typeof r.api_key_masked === 'string' ? r.api_key_masked : '',
      model,
      models: normalizeModelList(r.models, provider, model),
      thinking_level: normalizeThinkingLevel(r.thinking_level),
      is_default: Boolean(r.is_default),
    });
  }
  if (valid.length === 0) {
    return [makeDefaultProfileFromLegacy(legacyFallback)];
  }
  if (!valid.some((x) => x.is_default)) {
    valid[0].is_default = true;
  } else {
    let seenDefault = false;
    for (const item of valid) {
      if (item.is_default) {
        if (seenDefault) item.is_default = false;
        seenDefault = true;
      }
    }
  }
  return valid;
}

export function getModelsForProfile(profile?: ModelLibraryProfile | null): LLMModelInfo[] {
  if (!profile) return [];
  return normalizeModelList(profile.models, profile.provider, profile.model);
}

export function getDefaultProfileFromList(libs: ModelLibraryProfile[]): ModelLibraryProfile {
  return libs.find((x) => x.is_default) || libs[0];
}

export function loadModelLibrary(
  serverPrefs?: Record<string, any> | null,
  uid = '',
  legacyFallback?: Parameters<typeof makeDefaultProfileFromLegacy>[0],
): ModelLibraryProfile[] {
  const srvLibs = serverPrefs && typeof serverPrefs === 'object' && Array.isArray(serverPrefs.model_library)
    ? serverPrefs.model_library
    : null;
  if (srvLibs && srvLibs.length > 0) {
    return normalizeProfileList(srvLibs, uid, legacyFallback);
  }
  try {
    const raw = localStorage.getItem(scopedLibraryKey(uid));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return normalizeProfileList(parsed, uid, legacyFallback);
      }
    }
  } catch {
    // ignore storage parse failure
  }
  return [makeDefaultProfileFromLegacy(legacyFallback)];
}

export function saveLocalModelLibrary(
  libs: ModelLibraryProfile[],
  uid = '',
): ModelLibraryProfile[] {
  const normalized = normalizeProfileList(libs, uid);
  const forStorage = normalized.map((p) => ({
    ...p,
    api_key: uid ? undefined : p.api_key,
    clear_api_key: undefined,
  }));
  try {
    localStorage.setItem(scopedLibraryKey(uid), JSON.stringify(forStorage));
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('logos-settings-synced'));
  }
  return normalized;
}

export function loadFeatureModelRoutes(
  serverPrefs?: Record<string, any> | null,
  uid = '',
): FeatureModelRoutes {
  let local: FeatureModelRoutes = {};
  try {
    const raw = localStorage.getItem(scopedFeatureRoutesKey(uid));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') local = parsed;
    }
  } catch {
    // ignore
  }
  const srv = serverPrefs && typeof serverPrefs === 'object' && serverPrefs.feature_models && typeof serverPrefs.feature_models === 'object'
    ? serverPrefs.feature_models
    : null;
  const src = srv || local;
  const out: FeatureModelRoutes = {};
  for (const spec of ALL_FEATURE_MODEL_SPECS) {
    const r = (src as Record<string, any>)[spec.key];
    if (r && typeof r === 'object') {
      const next: FeatureModelRoute = {};
      if (typeof r.profile_id === 'string' && r.profile_id.trim()) next.profile_id = r.profile_id.trim();
      if (typeof r.model === 'string' && r.model.trim()) next.model = r.model.trim();
      if (typeof r.thinking_level === 'string' && r.thinking_level.trim()) {
        next.thinking_level = normalizeThinkingLevel(r.thinking_level);
      }
      if (next.profile_id || next.model || (next.thinking_level && next.thinking_level !== 'auto')) {
        out[spec.key] = next;
      }
    }
  }
  return out;
}

export function saveLocalFeatureModelRoutes(routes: FeatureModelRoutes, uid = ''): FeatureModelRoutes {
  const clean: FeatureModelRoutes = {};
  for (const spec of ALL_FEATURE_MODEL_SPECS) {
    const r = routes[spec.key];
    if (!r) continue;
    const next: FeatureModelRoute = {};
    if (r.profile_id?.trim()) next.profile_id = r.profile_id.trim();
    if (r.model?.trim()) next.model = r.model.trim();
    if (r.thinking_level && r.thinking_level !== 'auto') next.thinking_level = r.thinking_level;
    else if (r.thinking_level === 'auto') next.thinking_level = 'auto';
    if (next.profile_id || next.model || next.thinking_level) {
      clean[spec.key] = next;
    }
  }
  try {
    localStorage.setItem(scopedFeatureRoutesKey(uid), JSON.stringify(clean));
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('logos-settings-synced'));
  }
  return clean;
}
