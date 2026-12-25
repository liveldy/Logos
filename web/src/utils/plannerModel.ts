export type PlanItemStatus = 'todo' | 'doing' | 'done';

export interface PlanItem {
  id: string;
  title: string;
  status: PlanItemStatus;
  time?: string;
  end_time?: string;
  repeat?: 'once' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'hourly' | string;
  priority?: 'high' | 'medium' | 'low' | string;
  tags?: string[];
  note?: string;
  sched_id?: string;
  line_index: number;
}

const RE_PLAN_TASK_LINE = /^\s*[-*+]\s+\[([ xX~-])\]\s+(.+)$/;
const RE_PLAN_FENCE = /^\s*(?:`{3,}|~{3,})/;

function hashHex8(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function stablePlanID(lineIdx: number, title: string): string {
  return `pl_${hashHex8(`${lineIdx}:${title.trim()}`)}`;
}

function cleanPlanTitle(raw: string): string {
  let s = raw.trim();
  if (s.startsWith('**') && s.endsWith('**') && s.length >= 4) {
    s = s.slice(2, -2).trim();
  }
  return s;
}

export function normalizePlanStatus(mark?: string): PlanItemStatus {
  const m = String(mark || '').trim().toLowerCase();
  if (m === 'x' || m === 'done' || m === 'completed') return 'done';
  if (m === '~' || m === '-' || m === 'doing' || m === 'in_progress') return 'doing';
  return 'todo';
}

function statusMark(status: PlanItemStatus): string {
  if (status === 'done') return 'x';
  if (status === 'doing') return '~';
  return ' ';
}

export function isPlanDocumentPath(docPath?: string): boolean {
  return String(docPath || '').trim().toLowerCase().endsWith('.plan.md');
}

export function parsePlanDocument(content: string): PlanItem[] {
  const norm = String(content || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = norm.split('\n');
  const items: PlanItem[] = [];
  let inFence = false;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const rawLine = lines[idx];
    if (RE_PLAN_FENCE.test(rawLine)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = RE_PLAN_TASK_LINE.exec(rawLine);
    if (!m) continue;
    const status = normalizePlanStatus(m[1]);
    const parts = m[2].split('|');
    const title = cleanPlanTitle(parts[0] || '');
    if (!title) continue;

    const item: PlanItem = {
      id: '',
      title,
      status,
      line_index: idx,
    };

    for (let j = 1; j < parts.length; j += 1) {
      const seg = parts[j].trim();
      if (!seg) continue;
      const low = seg.toLowerCase();
      if (low.startsWith('@time ')) {
        item.time = seg.slice(6).trim();
      } else if (low.startsWith('@end ')) {
        item.end_time = seg.slice(5).trim();
      } else if (low.startsWith('@repeat ')) {
        item.repeat = seg.slice(8).trim().toLowerCase();
      } else if (low.startsWith('@priority ')) {
        item.priority = seg.slice(10).trim().toLowerCase();
      } else if (low.startsWith('@tags ')) {
        item.tags = seg
          .slice(6)
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
      } else if (low.startsWith('@note ')) {
        item.note = seg.slice(6).trim().replace(/\\n/g, '\n');
      } else if (low.startsWith('@sched ')) {
        item.sched_id = seg.slice(7).trim();
      } else if (low.startsWith('@id ')) {
        item.id = seg.slice(4).trim();
      }
    }
    if (!item.id) {
      item.id = stablePlanID(idx, item.title);
    }
    items.push(item);
  }
  return items;
}

export function serializePlanItemLine(it: PlanItem): string {
  const segs: string[] = [
    `- [${statusMark(it.status)}] **${String(it.title || '').trim().replace(/\|/g, '/')}**`,
  ];
  if (it.time?.trim()) segs.push(`@time ${it.time.trim()}`);
  if (it.end_time?.trim()) segs.push(`@end ${it.end_time.trim()}`);
  if (it.repeat?.trim() && it.repeat !== 'once') segs.push(`@repeat ${it.repeat.trim()}`);
  if (it.priority?.trim()) segs.push(`@priority ${it.priority.trim()}`);
  if (it.tags && it.tags.length > 0) segs.push(`@tags ${it.tags.map((x) => x.trim()).filter(Boolean).join(',')}`);
  if (it.note?.trim()) {
    const encodedNote = it.note.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim().replace(/\n/g, '\\n').replace(/\|/g, '/');
    segs.push(`@note ${encodedNote}`);
  }
  if (it.sched_id?.trim()) segs.push(`@sched ${it.sched_id.trim()}`);
  if (it.id?.trim()) segs.push(`@id ${it.id.trim()}`);
  return segs.join(' | ');
}

export function defaultPlanDocumentContent(title = '我的计划表'): string {
  const safe = (title || '我的计划表').trim();
  return `# ${safe}\n\n> 计划表（.plan.md）支持与常规 Markdown 笔记、公式、绘图自由混用；支持为计划项设定时间、重复周期、长文本计划说明与绑定定时任务，并在日历视图中结合农历、节气与节假日统筹查看。\n\n## 日程计划\n\n`;
}

export function upsertPlanItemInDoc(docContent: string, draft: Partial<PlanItem> & { title: string }): { content: string; item: PlanItem } {
  const base = String(docContent || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n') || defaultPlanDocumentContent();
  const existing = parsePlanDocument(base);
  const lines = base.split('\n');

  const hit = draft.id ? existing.find((x) => x.id === draft.id) : undefined;
  if (hit && hit.line_index >= 0 && hit.line_index < lines.length) {
    const merged: PlanItem = {
      ...hit,
      ...draft,
      id: hit.id,
      title: (draft.title || hit.title).trim(),
      status: normalizePlanStatus(draft.status || hit.status),
      line_index: hit.line_index,
    };
    lines[hit.line_index] = serializePlanItemLine(merged);
    return { content: lines.join('\n'), item: merged };
  }

  const nextItem: PlanItem = {
    id: draft.id?.trim() || `pl_${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 4)}`,
    title: draft.title.trim(),
    status: normalizePlanStatus(draft.status || 'todo'),
    time: draft.time?.trim() || undefined,
    end_time: draft.end_time?.trim() || undefined,
    repeat: draft.repeat?.trim() || undefined,
    priority: draft.priority?.trim() || undefined,
    tags: draft.tags,
    note: draft.note?.trim() || undefined,
    sched_id: draft.sched_id?.trim() || undefined,
    line_index: lines.length,
  };
  const lineStr = serializePlanItemLine(nextItem);
  let insertAt = -1;
  if (existing.length > 0) {
    insertAt = existing[existing.length - 1].line_index + 1;
  } else {
    insertAt = lines.findIndex((ln) => /^##\s*(日程|计划|schedule|tasks?)/i.test(ln.trim()));
    if (insertAt >= 0) insertAt += 1;
  }
  if (insertAt >= 0 && insertAt <= lines.length) {
    lines.splice(insertAt, 0, lineStr);
    nextItem.line_index = insertAt;
    return { content: lines.join('\n'), item: nextItem };
  }
  if (lines.length > 0 && lines[lines.length - 1].trim() !== '') {
    lines.push('');
  }
  nextItem.line_index = lines.length;
  lines.push(lineStr);
  return { content: lines.join('\n'), item: nextItem };
}

export function togglePlanItemInDoc(docContent: string, itemId: string, status: PlanItemStatus): string {
  const norm = String(docContent || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const items = parsePlanDocument(norm);
  const lines = norm.split('\n');
  const hit = items.find((it) => it.id === itemId);
  if (hit && hit.line_index >= 0 && hit.line_index < lines.length) {
    lines[hit.line_index] = serializePlanItemLine({ ...hit, status });
  }
  return lines.join('\n');
}

export function deletePlanItemInDoc(docContent: string, itemId: string): string {
  const norm = String(docContent || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const items = parsePlanDocument(norm);
  const lines = norm.split('\n');
  const hit = items.find((it) => it.id === itemId);
  if (hit && hit.line_index >= 0 && hit.line_index < lines.length) {
    lines.splice(hit.line_index, 1);
  }
  return lines.join('\n');
}

export function bindPlanItemSchedulerInDoc(docContent: string, itemId: string, schedId: string): string {
  const norm = String(docContent || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const items = parsePlanDocument(norm);
  const lines = norm.split('\n');
  const hit = items.find((it) => it.id === itemId);
  if (hit && hit.line_index >= 0 && hit.line_index < lines.length) {
    lines[hit.line_index] = serializePlanItemLine({ ...hit, sched_id: schedId || undefined });
  }
  return lines.join('\n');
}
