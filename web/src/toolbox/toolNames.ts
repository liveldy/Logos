/**
 * Single source of truth for canonical Toolbox & Workbench tab display names (zh, en, mn-Mong).
 * Keeps Toolbox list cards, dependency badges, and Workspace top tabs 100% consistent.
 */
export interface ToolNamePair {
  zh: string;
  en: string;
  mn: string;
}

export const CANONICAL_TOOL_NAMES: Record<string, ToolNamePair> = {
  doc_convert: { zh: '文档转换器', en: 'Doc Converter', mn: 'ᠪᠢᠴᠢᠭ ᠬᠥᠷᠪᠡᠭᠦᠯᠦᠭᠴᠢ' },
  meta_search: { zh: '聚合搜索', en: 'MetaSearch', mn: 'ᠨᠡᠶᠢᠲᠡ ᠬᠠᠶᠢᠯᠲᠠ' },
  diagram_render: { zh: '科学绘图', en: 'Scientific Diagrams', mn: 'ᠰᠢᠨᠵᠢᠯᠡᠬᠦ ᠵᠢᠷᠤᠭ' },
  calculator: { zh: '科学计算器', en: 'Calculator', mn: 'ᠲᠣᠭᠠᠴᠠᠭᠠᠯᠠᠭᠴᠢ' },
  planner: { zh: '计划表', en: 'Planner', mn: 'ᠲᠥᠯᠥᠪᠯᠡᠭᠡ' },
  scheduler: { zh: '定时任务', en: 'Scheduler', mn: 'ᠴᠠᠭᠲᠤ ᠠᠵᠢᠯ' },
  infovault: { zh: '信息匣', en: 'InfoVault', mn: 'ᠮᠡᠳᠡᠭᠡᠯᠡᠯ ᠦᠨ ᠬᠠᠶᠢᠷᠴᠠᠭ' },
  resume: { zh: '格式化文档', en: 'Formatted Docs', mn: 'ᠵᠠᠭᠪᠤᠷ ᠪᠢᠴᠢᠭ' },
  sage_quotes: { zh: '智者知明', en: 'Sage Quotes', mn: 'ᠮᠡᠷᠭᠡᠨ ᠦᠭᠡ' },
  recorder: { zh: '记录器', en: 'Recorder', mn: 'ᠲᠡᠮᠳᠡᠭᠯᠡᠭᠴᠢ' },
  quiz: { zh: '互动测验', en: 'Quiz', mn: 'ᠰᠣᠷᠢᠯᠭ᠎ᠠ' },
  memory: { zh: '词汇记忆', en: 'Memory', mn: 'ᠦᠭᠡ ᠴᠡᠭᠡᠵᠢᠯᠡᠬᠦ' },
  teaching: { zh: '1 对 1 教学', en: 'Teaching', mn: 'ᠰᠤᠷᠭᠠᠯᠲᠠ' },
  collab: { zh: '协作圈', en: 'Collab', mn: 'ᠬᠠᠮᠲᠤᠷᠠᠯ' },
  toolbox: { zh: '工作台', en: 'Workbench', mn: 'ᠠᠵᠢᠯ ᠤᠨ ᠰᠢᠷᠡᠭᠡ' },
  history: { zh: '调用记录', en: 'History', mn: 'ᠠᠵᠢᠯ ᠤᠨ ᠲᠡᠮᠳᠡᠭᠯᠡᠯ' },
};

export function getCanonicalToolName(id: string, lang: string): string {
  const key = (id || '').trim().toLowerCase();
  const entry = CANONICAL_TOOL_NAMES[key];
  if (!entry) return id;
  if (lang === 'en') return entry.en;
  if (lang === 'mn-Mong') return entry.mn;
  return entry.zh;
}
