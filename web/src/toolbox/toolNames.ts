/**
 * Single source of truth for canonical Toolbox & Workbench tab display names (zh & en).
 * Keeps Toolbox list cards, dependency badges, and Workspace top tabs 100% consistent.
 */
export interface ToolNamePair {
  zh: string;
  en: string;
}

export const CANONICAL_TOOL_NAMES: Record<string, ToolNamePair> = {
  doc_convert: { zh: '文档转换器', en: 'Doc Converter' },
  meta_search: { zh: '聚合搜索', en: 'MetaSearch' },
  diagram_render: { zh: '科学绘图', en: 'Scientific Diagrams' },
  calculator: { zh: '科学计算器', en: 'Calculator' },
  planner: { zh: '计划表', en: 'Planner' },
  scheduler: { zh: '定时任务', en: 'Scheduler' },
  infovault: { zh: '信息匣', en: 'InfoVault' },
  resume: { zh: '格式化文档', en: 'Formatted Docs' },
  sage_quotes: { zh: '智者知明', en: 'Sage Quotes' },
  quiz: { zh: '互动测验', en: 'Quiz' },
  memory: { zh: '词汇记忆', en: 'Memory' },
  teaching: { zh: '1 对 1 教学', en: 'Teaching' },
  collab: { zh: '协作圈', en: 'Collab' },
  toolbox: { zh: '工作台', en: 'Workbench' },
  history: { zh: '调用记录', en: 'History' },
};

export function getCanonicalToolName(id: string, lang: string): string {
  const key = (id || '').trim().toLowerCase();
  const entry = CANONICAL_TOOL_NAMES[key];
  if (!entry) return id;
  return lang === 'en' ? entry.en : entry.zh;
}
