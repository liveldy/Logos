import React, { useEffect, useMemo, useState } from 'react';
import { getChinaDateISO } from '../utils/chinaTime';
import {
  AlarmClock,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Clock,
  Edit3,
  Eye,
  FileText,
  FolderOpen,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { IS_PORTABLE_EDITION, storagePrefix } from '../config/edition';
import { useI18n } from '../i18n';
import { Book, CloudUser, DocSummary, Document } from '../types';
import { hasPlanDocSuffix, isDocEffectivelyArchived } from '../utils/bookUtils';
import {
  bindPlanItemSchedulerInDoc,
  defaultPlanDocumentContent,
  deletePlanItemInDoc,
  parsePlanDocument,
  PlanItem,
  PlanItemStatus,
  togglePlanItemInDoc,
  upsertPlanItemInDoc,
} from '../utils/plannerModel';
import {
  buildMonthCalendarGrid,
  CalendarDayInfo,
  extractTimeOnlyPart,
  getMonthLunarSpanLabel,
  matchPlanItemsForDate,
  todayDateKey,
} from '../utils/plannerCalendar';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { MarkdownLatexView } from './MarkdownLatexView';

interface Props {
  ownerKey?: string;
  cloudUser?: CloudUser | null;
  docs: DocSummary[];
  books: Book[];
  allowArchivedTools?: boolean;
  schedulerInstalled?: boolean;
  onLoadDocContent: (doc: DocSummary) => Promise<Document | null>;
  onCreateDocFromTool: (title: string, markdown: string) => Promise<boolean | void> | boolean | void;
  onUpdateKBDoc?: (docId: string, title: string, markdown: string) => Promise<void>;
  onOpenKBDoc?: (docId: string) => void;
  onOpenWorkbench?: () => void;
  onOpenScheduler?: () => void;
  onSendToAssistant: (prompt: string) => void;
  prefill?: Record<string, any>;
}

const PRIORITY_LABELS: Record<string, { zh: string; en: string; cls: string }> = {
  high: { zh: '高优先级', en: 'High', cls: 'badge-warn' },
  medium: { zh: '中优先级', en: 'Medium', cls: 'badge' },
  low: { zh: '低优先级', en: 'Low', cls: '' },
};

const REPEAT_OPTIONS = [
  { value: 'once', zh: '不重复', en: 'Once' },
  { value: 'daily', zh: '每天', en: 'Daily' },
  { value: 'weekdays', zh: '工作日', en: 'Weekdays' },
  { value: 'weekly', zh: '每周', en: 'Weekly' },
  { value: 'monthly', zh: '每月', en: 'Monthly' },
  { value: 'hourly', zh: '每小时', en: 'Hourly' },
];

export const PlannerWorkbenchPanel: React.FC<Props> = ({
  ownerKey = 'guest',
  cloudUser,
  docs,
  books,
  allowArchivedTools = false,
  schedulerInstalled = false,
  onLoadDocContent,
  onCreateDocFromTool,
  onUpdateKBDoc,
  onOpenKBDoc,
  onOpenWorkbench,
  onOpenScheduler,
  onSendToAssistant,
  prefill,
}) => {
  const { tx, lang } = useI18n();
  const dialog = useDialog();

  const planDocs = useMemo(
    () =>
      docs.filter(
        (d) =>
          hasPlanDocSuffix(d.path) &&
          (allowArchivedTools || !isDocEffectivelyArchived(d, books)),
      ),
    [docs, books, allowArchivedTools],
  );

  const [selectedDocId, setSelectedDocId] = useState<string>(() => {
    try {
      return localStorage.getItem(storagePrefix(`logos_planner_last_doc_${ownerKey}`)) || '';
    } catch {
      return '';
    }
  });
  const [activeDoc, setActiveDoc] = useState<Document | null>(null);
  const [docContent, setDocContent] = useState<string>(() => defaultPlanDocumentContent('我的计划表'));
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState<'agenda' | 'calendar' | 'preview' | 'source'>('agenda');
  const [statusFilter, setStatusFilter] = useState<'all' | PlanItemStatus>('all');
  const [expandedNoteIds, setExpandedNoteIds] = useState<Set<string>>(() => new Set());
  const nowInit = useMemo(() => new Date(), []);
  const [calYear, setCalYear] = useState<number>(nowInit.getFullYear());
  const [calMonth, setCalMonth] = useState<number>(nowInit.getMonth() + 1);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => todayDateKey());

  // New / Edit item composer
  const [editingId, setEditingId] = useState<string>('');
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('');
  const [newEndTime, setNewEndTime] = useState('');
  const [newRepeat, setNewRepeat] = useState('once');
  const [newPriority, setNewPriority] = useState('medium');
  const [newTags, setNewTags] = useState('');
  const [newNote, setNewNote] = useState('');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [creatingDoc, setCreatingDoc] = useState(false);

  useEffect(() => {
    if (prefill?.doc_id) {
      setSelectedDocId(String(prefill.doc_id));
    }
  }, [prefill?.doc_id]);

  useEffect(() => {
    if (!selectedDocId && planDocs.length > 0) {
      setSelectedDocId(planDocs[0].id);
    } else if (selectedDocId && !planDocs.some((d) => d.id === selectedDocId) && planDocs.length > 0) {
      setSelectedDocId(planDocs[0].id);
    }
  }, [planDocs, selectedDocId]);

  useEffect(() => {
    if (!selectedDocId) {
      setActiveDoc(null);
      return;
    }
    try {
      localStorage.setItem(storagePrefix(`logos_planner_last_doc_${ownerKey}`), selectedDocId);
    } catch {}
    const target = planDocs.find((d) => d.id === selectedDocId);
    if (!target) return;
    let cancelled = false;
    setLoadingDoc(true);
    void onLoadDocContent(target)
      .then((loaded) => {
        if (!cancelled && loaded) {
          setActiveDoc(loaded);
          setDocContent(loaded.content || '');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDoc(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDocId, ownerKey]);

  // Keep synced when background edits arrive via SSE/KB refresh
  useEffect(() => {
    const onRefresh = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (detail?.doc_id && detail.doc_id === selectedDocId) {
        const target = planDocs.find((d) => d.id === selectedDocId);
        if (target) {
          void onLoadDocContent(target).then((loaded) => {
            if (loaded) {
              setActiveDoc(loaded);
              setDocContent(loaded.content || '');
            }
          });
        }
      }
    };
    window.addEventListener('logos-planner-command', onRefresh);
    return () => window.removeEventListener('logos-planner-command', onRefresh);
  }, [selectedDocId, planDocs, onLoadDocContent]);

  const parsedItems = useMemo(() => parsePlanDocument(docContent), [docContent]);

  const filteredItems = useMemo(() => {
    if (statusFilter === 'all') return parsedItems;
    return parsedItems.filter((it) => it.status === statusFilter);
  }, [parsedItems, statusFilter]);

  const calendarCells = useMemo(() => buildMonthCalendarGrid(calYear, calMonth), [calYear, calMonth]);
  const monthLunarSpan = useMemo(() => getMonthLunarSpanLabel(calendarCells), [calendarCells]);
  const plansByDateKey = useMemo(() => {
    const map: Record<string, PlanItem[]> = {};
    for (const cell of calendarCells) {
      map[cell.dateKey] = matchPlanItemsForDate(parsedItems, cell);
    }
    return map;
  }, [calendarCells, parsedItems]);
  const selectedDayInfo: CalendarDayInfo = useMemo(() => {
    return calendarCells.find((c) => c.dateKey === selectedDateKey) || calendarCells.find((c) => c.isToday) || calendarCells[15];
  }, [calendarCells, selectedDateKey]);
  const selectedDayPlans = plansByDateKey[selectedDayInfo.dateKey] || [];
  const unscheduledItems = useMemo(() => parsedItems.filter((it) => !it.time && !it.end_time), [parsedItems]);

  const shiftMonth = (delta: number) => {
    const next = new Date(calYear, calMonth - 1 + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth() + 1);
  };

  const jumpToday = () => {
    const now = new Date();
    setCalYear(now.getFullYear());
    setCalMonth(now.getMonth() + 1);
    setSelectedDateKey(todayDateKey());
  };

  const toggleNoteExpand = (id: string) => {
    setExpandedNoteIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const startAddPlanOnDate = (dateKey: string) => {
    resetComposer();
    setNewTime(`${dateKey} 09:00`);
    setViewMode('agenda');
  };

  const counts = useMemo(() => {
    let todo = 0;
    let doing = 0;
    let done = 0;
    let bound = 0;
    for (const it of parsedItems) {
      if (it.status === 'done') done += 1;
      else if (it.status === 'doing') doing += 1;
      else todo += 1;
      if (it.sched_id) bound += 1;
    }
    return { todo, doing, done, bound, total: parsedItems.length };
  }, [parsedItems]);

  const persistDocContent = async (nextContent: string, toastMsg?: string) => {
    setDocContent(nextContent);
    if (activeDoc && onUpdateKBDoc) {
      setSaving(true);
      try {
        await onUpdateKBDoc(activeDoc.id, activeDoc.title, nextContent);
        if (toastMsg) dialog.toast(toastMsg, 'success');
      } catch (e: any) {
        dialog.toast(e?.message || tx('保存计划表失败', 'Failed to save plan'), 'error');
      } finally {
        setSaving(false);
      }
    }
  };

  const resetComposer = () => {
    setEditingId('');
    setNewTitle('');
    setNewTime('');
    setNewEndTime('');
    setNewRepeat('once');
    setNewPriority('medium');
    setNewTags('');
    setNewNote('');
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      dialog.toast(tx('请填写计划内容', 'Enter plan item title'), 'warn');
      return;
    }
    const tags = newTags
      .split(/[,，\s]+/)
      .map((x) => x.trim())
      .filter(Boolean);
    const { content: nextContent } = upsertPlanItemInDoc(docContent, {
      id: editingId || undefined,
      title: newTitle.trim(),
      time: newTime.trim() || undefined,
      end_time: newEndTime.trim() || undefined,
      repeat: newRepeat,
      priority: newPriority,
      tags,
      note: newNote.trim() || undefined,
    });
    resetComposer();
    if (!activeDoc) {
      const ok = await onCreateDocFromTool('我的计划表.plan.md', nextContent);
      if (ok !== false) dialog.toast(tx('已创建计划表并添加日程项', 'Created planner doc with item'), 'success');
      return;
    }
    await persistDocContent(nextContent, editingId ? tx('计划项已更新', 'Plan item updated') : tx('已添加计划项', 'Added plan item'));
  };

  const handleCreateNewPlanDoc = async () => {
    const stem = (newDocTitle.trim() || `计划表 ${getChinaDateISO()}`).replace(/\.plan\.md$/i, '');
    setCreatingDoc(true);
    try {
      const md = defaultPlanDocumentContent(stem);
      const ok = await onCreateDocFromTool(`${stem}.plan.md`, md);
      if (ok !== false) {
        setNewDocTitle('');
        dialog.toast(tx(`已新建计划表《${stem}.plan.md》`, `Created ${stem}.plan.md`), 'success');
      }
    } finally {
      setCreatingDoc(false);
    }
  };

  const handleCycleStatus = async (it: PlanItem) => {
    const next: PlanItemStatus = it.status === 'todo' ? 'doing' : it.status === 'doing' ? 'done' : 'todo';
    const nextContent = togglePlanItemInDoc(docContent, it.id, next);
    await persistDocContent(nextContent);
  };

  const handleEditItem = (it: PlanItem) => {
    setEditingId(it.id);
    setNewTitle(it.title);
    setNewTime(it.time || '');
    setNewEndTime(it.end_time || '');
    setNewRepeat(it.repeat || 'once');
    setNewPriority(it.priority || 'medium');
    setNewTags((it.tags || []).join(', '));
    setNewNote(it.note || '');
    setViewMode('agenda');
  };

  const handleDeleteItem = async (it: PlanItem) => {
    const nextContent = deletePlanItemInDoc(docContent, it.id);
    await persistDocContent(nextContent, tx('已移除计划项', 'Plan item removed'));
  };

  const handleBindScheduler = async (it: PlanItem) => {
    if (!schedulerInstalled) {
      dialog.toast(tx('请先在工作台安装「定时任务」后再绑定提醒', 'Install Scheduled Tasks in Workbench first'), 'warn');
      onOpenWorkbench?.();
      return;
    }
    if (it.sched_id) {
      const nextContent = bindPlanItemSchedulerInDoc(docContent, it.id, '');
      window.dispatchEvent(new CustomEvent('logos-scheduler-unbind-plan', { detail: { sched_id: it.sched_id } }));
      await persistDocContent(nextContent, tx('已解除定时任务绑定', 'Unbound scheduled task'));
      return;
    }
    const taskId = `sched_pl_${Date.now().toString(36)}`;
    const triggerAt = it.time?.trim() || `${getChinaDateISO()} 09:00`;
    window.dispatchEvent(
      new CustomEvent('logos-scheduler-bind-plan', {
        detail: {
          id: taskId,
          title: `计划提醒：${it.title}`,
          time: triggerAt,
          repeat: it.repeat || 'once',
          note: it.note || '',
          plan_doc_id: activeDoc?.id || '',
          plan_item_id: it.id,
        },
      }),
    );
    const nextContent = bindPlanItemSchedulerInDoc(docContent, it.id, taskId);
    await persistDocContent(nextContent, tx('已创建并绑定定时任务提醒', 'Bound to Scheduled Task'));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 16 }}>
      {/* Header & File Switcher */}
      <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="badge">{tx(`${counts.done}/${counts.total} 已完成`, `${counts.done}/${counts.total} Done`)}</span>
            {counts.bound > 0 && (
              <span className="badge badge-ok" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <AlarmClock size={11} /> {tx(`已定时 ${counts.bound}`, `${counts.bound} Scheduled`)}
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className={`btn btn-sm ${viewMode === 'agenda' ? 'btn-primary' : ''}`} onClick={() => setViewMode('agenda')}>
              <CalendarClock size={13} /> {tx('日程视图', 'Agenda')}
            </button>
            <button type="button" className={`btn btn-sm ${viewMode === 'calendar' ? 'btn-primary' : ''}`} onClick={() => setViewMode('calendar')}>
              <CalendarDays size={13} /> {tx('日历视图', 'Calendar')}
            </button>
            <button type="button" className={`btn btn-sm ${viewMode === 'preview' ? 'btn-primary' : ''}`} onClick={() => setViewMode('preview')}>
              <Eye size={13} /> {tx('混合文档预览', 'Mixed Preview')}
            </button>
            <button type="button" className={`btn btn-sm ${viewMode === 'source' ? 'btn-primary' : ''}`} onClick={() => setViewMode('source')}>
              <FileText size={13} /> {tx('源码', 'Source')}
            </button>
            {activeDoc && onOpenKBDoc && (
              <button type="button" className="btn btn-sm" onClick={() => onOpenKBDoc(activeDoc.id)}>
                <FolderOpen size={13} /> {tx('在知识库打开', 'Open in KB')}
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                onSendToAssistant(
                  activeDoc
                    ? tx(`请帮我梳理并优化当前计划表《${activeDoc.title}》中的日程安排与优先级。`, `Help me review and optimize my planner "${activeDoc.title}".`)
                    : tx('请帮我创建一份本周高效学习与工作的 .plan.md 计划表。', 'Help me create a weekly .plan.md planner.'),
                )
              }
            >
              <Sparkles size={13} /> {tx('助手规划', 'AI Plan')}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 220px', minWidth: 0 }}>
            <CustomSelect
              className="select"
              sheetTitle={tx('选择计划表文档 (.plan.md)', 'Select Planner Doc')}
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
            >
              {planDocs.length === 0 ? (
                <option value="">{tx('暂无 .plan.md 计划表（下方可新建）', 'No .plan.md documents yet')}</option>
              ) : (
                planDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.path})
                  </option>
                ))
              )}
            </CustomSelect>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flex: '1 1 220px' }}>
            <input
              className="input"
              value={newDocTitle}
              onChange={(e) => setNewDocTitle(e.target.value)}
              placeholder={tx('新计划表名称（自动 .plan.md 后缀）', 'New planner name (.plan.md)')}
              style={{ flex: 1, minWidth: 140 }}
            />
            <button type="button" className="btn btn-sm btn-primary" disabled={creatingDoc} onClick={() => void handleCreateNewPlanDoc()}>
              <Plus size={13} /> {creatingDoc ? tx('创建中…', 'Creating…') : tx('新建计划表', 'New Plan')}
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'agenda' && (
        <>
          {/* Add / Edit Item Form */}
          <form onSubmit={(e) => void handleSaveItem(e)} className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 13 }}>
                {editingId ? tx('编辑计划项', 'Edit Plan Item') : tx('新增计划项', 'Add Plan Item')}
              </strong>
              {editingId && (
                <button type="button" className="btn btn-sm" onClick={resetComposer}>
                  <X size={12} /> {tx('取消编辑', 'Cancel')}
                </button>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
              <input
                className="input"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={tx('计划内容（必填）', 'Plan item title (required)')}
              />
              <input
                className="input mono"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                placeholder={tx('开始时间 e.g. 2026-12-20 09:00', 'Start time e.g. 2026-12-20 09:00')}
              />
              <input
                className="input mono"
                value={newEndTime}
                onChange={(e) => setNewEndTime(e.target.value)}
                placeholder={tx('结束时间（可选）', 'End time (optional)')}
              />
              <CustomSelect className="select" sheetTitle={tx('重复周期', 'Repeat')} value={newRepeat} onChange={(e) => setNewRepeat(e.target.value)}>
                {REPEAT_OPTIONS.map((op) => (
                  <option key={op.value} value={op.value}>
                    {lang === 'en' ? op.en : op.zh}
                  </option>
                ))}
              </CustomSelect>
              <CustomSelect className="select" sheetTitle={tx('优先级', 'Priority')} value={newPriority} onChange={(e) => setNewPriority(e.target.value)}>
                <option value="high">{tx('高优先级', 'High Priority')}</option>
                <option value="medium">{tx('中优先级', 'Medium Priority')}</option>
                <option value="low">{tx('低优先级', 'Low Priority')}</option>
              </CustomSelect>
              <input
                className="input"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                placeholder={tx('标签（逗号分隔）', 'Tags (comma separated)')}
              />
            </div>
            <div className="planner-note-composer">
              <div className="planner-note-composer-head">
                <label htmlFor="planner-note-input" style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>
                  {tx('计划说明', 'Plan Description')}
                </label>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-faint)' }}>
                  {tx(`支持多行长文本 · ${newNote.length} 字`, `Multi-line · ${newNote.length} chars`)}
                </span>
              </div>
              <textarea
                id="planner-note-input"
                className="textarea planner-note-textarea"
                rows={3}
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder={tx('计划说明（支持详细背景、执行步骤、验收标准与多行长文本）', 'Plan description (supports detailed steps and multi-line long text)')}
              />
              <div className="planner-composer-actions">
                <button type="submit" className="btn btn-sm btn-primary" disabled={saving}>
                  <Plus size={13} /> {editingId ? tx('保存修改', 'Save Item') : tx('添加计划', 'Add Item')}
                </button>
              </div>
            </div>
          </form>

          {/* Filter Pills */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { id: 'all', label: tx(`全部 (${counts.total})`, `All (${counts.total})`) },
                { id: 'todo', label: tx(`待办 (${counts.todo})`, `To Do (${counts.todo})`) },
                { id: 'doing', label: tx(`进行中 (${counts.doing})`, `In Progress (${counts.doing})`) },
                { id: 'done', label: tx(`已完成 (${counts.done})`, `Done (${counts.done})`) },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  className={`btn btn-sm ${statusFilter === st.id ? 'btn-primary' : ''}`}
                  onClick={() => setStatusFilter(st.id as 'all' | PlanItemStatus)}
                >
                  {st.label}
                </button>
              ))}
            </div>
            {schedulerInstalled && onOpenScheduler && (
              <button type="button" className="btn btn-sm" onClick={onOpenScheduler}>
                <AlarmClock size={13} /> {tx('管理定时任务', 'Open Scheduler')}
              </button>
            )}
          </div>

          {/* Items List */}
          {loadingDoc ? (
            <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
              <RefreshCw size={15} className="spin" /> {tx('正在读取计划表…', 'Loading planner…')}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="msg-bubble" style={{ alignSelf: 'stretch', textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
              {tx('当前筛选下暂无计划项，请在上方新增计划项或切换到源码自由混写 Markdown。', 'No plan items match filter. Add one above or switch to Source mode.')}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filteredItems.map((it) => {
                const pr = PRIORITY_LABELS[it.priority || 'medium'] || PRIORITY_LABELS.medium;
                return (
                  <div
                    key={it.id}
                    className="msg-bubble"
                    style={{
                      alignSelf: 'stretch',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 10,
                      opacity: it.status === 'done' ? 0.72 : 1,
                    }}
                  >
                    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', minWidth: 0, flex: 1 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-icon"
                        onClick={() => void handleCycleStatus(it)}
                        title={tx('点击切换状态（待办 → 进行中 → 已完成）', 'Cycle status')}
                        style={{ marginTop: 2 }}
                      >
                        {it.status === 'done' ? (
                          <CheckCircle2 size={15} color="var(--success)" />
                        ) : it.status === 'doing' ? (
                          <Clock size={15} color="var(--accent)" />
                        ) : (
                          <Circle size={15} />
                        )}
                      </button>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 13.5, textDecoration: it.status === 'done' ? 'line-through' : 'none' }}>
                            {it.title}
                          </strong>
                          <span className={`badge ${pr.cls}`} style={{ fontSize: 10.5, padding: '1px 6px' }}>
                            {lang === 'en' ? pr.en : pr.zh}
                          </span>
                          {it.time && (
                            <span className="badge mono" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                              {it.time}{it.end_time ? ` ~ ${it.end_time}` : ''}
                            </span>
                          )}
                          {it.repeat && it.repeat !== 'once' && (
                            <span className="badge" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                              {REPEAT_OPTIONS.find((r) => r.value === it.repeat)?.[lang === 'en' ? 'en' : 'zh'] || it.repeat}
                            </span>
                          )}
                          {(it.tags || []).map((tg) => (
                            <span key={tg} className="badge" style={{ fontSize: 10.5, padding: '1px 5px', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                              <Tag size={9} /> {tg}
                            </span>
                          ))}
                        </div>
                        {it.note && (() => {
                          const isLong = it.note.length > 120 || it.note.split('\n').length > 3;
                          const expanded = expandedNoteIds.has(it.id);
                          return (
                            <div className="planner-item-note-wrap">
                              <div className={`planner-item-note ${isLong && !expanded ? 'is-clamped' : ''}`}>
                                {it.note}
                              </div>
                              {isLong && (
                                <button
                                  type="button"
                                  className="planner-note-toggle"
                                  onClick={() => toggleNoteExpand(it.id)}
                                >
                                  {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                  <span>{expanded ? tx('收起说明', 'Collapse') : tx('展开全部说明', 'Expand description')}</span>
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${it.sched_id ? 'btn-primary' : ''}`}
                        onClick={() => void handleBindScheduler(it)}
                        title={
                          schedulerInstalled
                            ? it.sched_id
                              ? tx('已绑定定时任务，点击解除', 'Bound to scheduler, click to unbind')
                              : tx('绑定到定时任务按时提醒', 'Bind to Scheduled Tasks')
                            : tx('需先在工作台安装定时任务', 'Install Scheduled Tasks in Workbench first')
                        }
                      >
                        <AlarmClock size={12} /> {it.sched_id ? tx('已定时', 'Scheduled') : tx('定时提醒', 'Remind')}
                      </button>
                      <button type="button" className="btn btn-sm btn-icon" onClick={() => handleEditItem(it)} title={tx('编辑', 'Edit')}>
                        <Edit3 size={12} />
                      </button>
                      <button type="button" className="btn btn-sm btn-icon btn-danger" onClick={() => void handleDeleteItem(it)} title={tx('删除', 'Delete')}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {viewMode === 'calendar' && (
        <div className="planner-cal-layout">
          <div className="planner-cal-main msg-bubble">
            <div className="planner-cal-toolbar">
              <div className="planner-cal-nav">
                <button type="button" className="btn btn-sm btn-icon" onClick={() => shiftMonth(-1)} title={tx('上个月', 'Previous month')}>
                  <ChevronLeft size={14} />
                </button>
                <div className="planner-cal-title-wrap">
                  <strong className="planner-cal-title">
                    {calYear} 年 {calMonth} 月
                  </strong>
                  <span className="planner-cal-lunar-span">{monthLunarSpan}</span>
                </div>
                <button type="button" className="btn btn-sm btn-icon" onClick={() => shiftMonth(1)} title={tx('下个月', 'Next month')}>
                  <ChevronRight size={14} />
                </button>
                <button type="button" className="btn btn-sm" onClick={jumpToday}>
                  {tx('今天', 'Today')}
                </button>
              </div>
              <div className="planner-cal-legend">
                <span className="pcal-leg"><i className="is-rest" />{tx('休', 'Rest')}</span>
                <span className="pcal-leg"><i className="is-work" />{tx('班', 'Work')}</span>
                <span className="pcal-leg"><i className="is-term" />{tx('节气', 'Term')}</span>
                <span className="pcal-leg"><i className="is-high" />{tx('高优', 'High')}</span>
              </div>
            </div>

            <div className="planner-cal-weekdays">
              {['一', '二', '三', '四', '五', '六', '日'].map((wd, idx) => (
                <div key={wd} className={`planner-cal-wd ${idx >= 5 ? 'is-weekend' : ''}`}>
                  {lang === 'en' ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][idx] : `周${wd}`}
                </div>
              ))}
            </div>

            <div className="planner-cal-grid">
              {calendarCells.map((cell) => {
                const dayPlans = plansByDateKey[cell.dateKey] || [];
                const isSelected = cell.dateKey === selectedDayInfo.dateKey;
                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    className={[
                      'planner-cal-cell',
                      cell.inCurrentMonth ? '' : 'is-out',
                      cell.isToday ? 'is-today' : '',
                      cell.isWeekend ? 'is-weekend' : '',
                      isSelected ? 'is-selected' : '',
                      cell.holidayBadge === 'rest' ? 'is-holiday-rest' : '',
                      cell.holidayBadge === 'work' ? 'is-holiday-work' : '',
                    ].filter(Boolean).join(' ')}
                    onClick={() => {
                      setSelectedDateKey(cell.dateKey);
                      if (!cell.inCurrentMonth) {
                        setCalYear(cell.year);
                        setCalMonth(cell.month);
                      }
                    }}
                  >
                    <div className="pcal-cell-top">
                      <span className="pcal-day-num">{cell.day}</span>
                      {cell.holidayBadge === 'rest' && <span className="pcal-badge is-rest">休</span>}
                      {cell.holidayBadge === 'work' && <span className="pcal-badge is-work">班</span>}
                    </div>
                    <div className={`pcal-sub is-${cell.subKind}`} title={cell.festivals.join(' / ') || cell.solarTerm || cell.lunarFull}>
                      {cell.subLabel}
                    </div>
                    {dayPlans.length > 0 && (
                      <>
                        <div className="pcal-chips-desktop">
                          {dayPlans.slice(0, 2).map((pl) => (
                            <span
                              key={pl.id}
                              className={`pcal-chip is-pr-${pl.priority || 'medium'} ${pl.status === 'done' ? 'is-done' : ''}`}
                              title={pl.title}
                            >
                              {extractTimeOnlyPart(pl.time) ? `${extractTimeOnlyPart(pl.time)} ` : ''}{pl.title}
                            </span>
                          ))}
                          {dayPlans.length > 2 && (
                            <span className="pcal-more">+{dayPlans.length - 2}</span>
                          )}
                        </div>
                        <div className="pcal-dots-mobile">
                          {dayPlans.slice(0, 4).map((pl) => (
                            <i
                              key={pl.id}
                              className={`pcal-dot is-pr-${pl.priority || 'medium'} ${pl.status === 'done' ? 'is-done' : ''}`}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <aside className="planner-cal-side msg-bubble">
            <div className="pcal-almanac-head">
              <div>
                <div className="pcal-almanac-date mono">
                  {selectedDayInfo.dateKey} · {lang === 'en' ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][selectedDayInfo.weekday - 1] : `星期${['一', '二', '三', '四', '五', '六', '日'][selectedDayInfo.weekday - 1]}`}
                </div>
                <div className="pcal-almanac-lunar">
                  {selectedDayInfo.lunarFull} · {selectedDayInfo.zodiac}年 · {selectedDayInfo.constellation}
                </div>
                <div className="pcal-almanac-meta">
                  {selectedDayInfo.ganZhi} · {tx(`第 ${selectedDayInfo.weekOfYear} 周`, `W${selectedDayInfo.weekOfYear}`)}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => startAddPlanOnDate(selectedDayInfo.dateKey)}
              >
                <Plus size={13} /> {tx('添加计划', 'Add')}
              </button>
            </div>

            {(selectedDayInfo.holidayName || selectedDayInfo.solarTerm || selectedDayInfo.festivals.length > 0) && (
              <div className="pcal-tags-row">
                {selectedDayInfo.holidayBadge === 'rest' && (
                  <span className="pcal-info-pill is-rest">
                    {selectedDayInfo.holidayName || tx('休', 'Rest')} · {tx('放假', 'Holiday')}
                  </span>
                )}
                {selectedDayInfo.holidayBadge === 'work' && (
                  <span className="pcal-info-pill is-work">
                    {selectedDayInfo.holidayName} · {tx('调休上班', 'Makeup Workday')}
                  </span>
                )}
                {selectedDayInfo.solarTerm && (
                  <span className="pcal-info-pill is-term">
                    {tx('节气', 'Term')} · {selectedDayInfo.solarTerm}
                  </span>
                )}
                {selectedDayInfo.festivals.map((f) => (
                  <span key={f} className="pcal-info-pill is-festival">
                    {f}
                  </span>
                ))}
              </div>
            )}

            {(selectedDayInfo.yi.length > 0 || selectedDayInfo.ji.length > 0) && (
              <div className="pcal-yiji">
                {selectedDayInfo.yi.length > 0 && (
                  <div className="pcal-yiji-row">
                    <span className="pcal-yiji-tag is-yi">宜</span>
                    <span>{selectedDayInfo.yi.join(' · ')}</span>
                  </div>
                )}
                {selectedDayInfo.ji.length > 0 && (
                  <div className="pcal-yiji-row">
                    <span className="pcal-yiji-tag is-ji">忌</span>
                    <span>{selectedDayInfo.ji.join(' · ')}</span>
                  </div>
                )}
              </div>
            )}

            <div className="pcal-day-plans">
              <div className="pcal-section-title">
                <span>{tx(`当日计划 (${selectedDayPlans.length})`, `Plans (${selectedDayPlans.length})`)}</span>
              </div>
              {selectedDayPlans.length === 0 ? (
                <div className="pcal-empty">
                  {tx('这一天暂无日程计划，点击右上「添加计划」快速安排。', 'No plans on this day yet.')}
                </div>
              ) : (
                <div className="pcal-plan-list">
                  {selectedDayPlans.map((pl) => {
                    const pr = PRIORITY_LABELS[pl.priority || 'medium'] || PRIORITY_LABELS.medium;
                    return (
                      <div key={pl.id} className={`pcal-plan-card ${pl.status === 'done' ? 'is-done' : ''}`}>
                        <div className="pcal-plan-top">
                          <button
                            type="button"
                            className="btn btn-sm btn-icon"
                            style={{ width: 24, height: 24, padding: 0 }}
                            onClick={() => void handleCycleStatus(pl)}
                          >
                            {pl.status === 'done' ? (
                              <CheckCircle2 size={14} color="var(--ok)" />
                            ) : pl.status === 'doing' ? (
                              <Clock size={14} color="var(--accent)" />
                            ) : (
                              <Circle size={14} />
                            )}
                          </button>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="pcal-plan-title">{pl.title}</div>
                            <div className="pcal-plan-meta mono">
                              {pl.time || tx('未指定时间', 'Unscheduled')}
                              {pl.repeat && pl.repeat !== 'once' ? ` · ${REPEAT_OPTIONS.find((r) => r.value === pl.repeat)?.[lang === 'en' ? 'en' : 'zh'] || pl.repeat}` : ''}
                              {' · '}
                              {lang === 'en' ? pr.en : pr.zh}
                            </div>
                          </div>
                          <button type="button" className="btn btn-sm btn-icon" style={{ width: 24, height: 24, padding: 0 }} onClick={() => handleEditItem(pl)}>
                            <Edit3 size={12} />
                          </button>
                        </div>
                        {pl.note && (
                          <div className="pcal-plan-note">{pl.note}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {unscheduledItems.length > 0 && (
                <div className="pcal-unsched">
                  <div className="pcal-section-title" style={{ marginTop: 10 }}>
                    <span>{tx(`未设日期的待办 (${unscheduledItems.length})`, `Unscheduled (${unscheduledItems.length})`)}</span>
                  </div>
                  <div className="pcal-plan-list">
                    {unscheduledItems.slice(0, 6).map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        className="pcal-unsched-row"
                        onClick={() => handleEditItem(pl)}
                      >
                        <span className="pcal-unsched-title">{pl.title}</span>
                        <span className="pcal-unsched-hint">{tx('点击排期', 'Schedule')}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {viewMode === 'preview' && (
        <div className="msg-bubble" style={{ alignSelf: 'stretch', padding: 16 }}>
          <MarkdownLatexView content={docContent} theme="light" />
        </div>
      )}

      {viewMode === 'source' && (
        <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {tx('可将常规 Markdown 笔记与 `- [ ] **计划** | @time YYYY-MM-DD HH:mm | @note 计划说明` 混排编写', 'Mix regular Markdown seamlessly with plan item lines.')}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={saving}
              onClick={() => void persistDocContent(docContent, tx('计划表源码已保存', 'Planner source saved'))}
            >
              <Save size={13} /> {saving ? tx('保存中…', 'Saving…') : tx('保存源码', 'Save Source')}
            </button>
          </div>
          <textarea
            className="textarea mono"
            rows={16}
            value={docContent}
            onChange={(e) => setDocContent(e.target.value)}
            style={{ width: '100%', fontSize: 12.5, lineHeight: 1.55 }}
          />
        </div>
      )}
    </div>
  );
};
