import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderOutput,
  HelpCircle,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import { Book, DocSummary, Document, QuizGradeItem, QuizQuestion } from '../types';
import { useDialog } from './DialogContext';
import { MarkdownLatexView } from './MarkdownLatexView';

function parseQuizMarkdownClient(md: string): { title: string; questions: QuizQuestion[] } {
  let title = 'Markdown 测验';
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const questions: QuizQuestion[] = [];
  let cur: QuizQuestion | null = null;
  let section: 'prompt' | 'ans' | 'exp' = 'prompt';
  let inCode = false;

  const reHead = /^(?:#{1,4}\s*)?(?:第?\s*(\d+)\s*[题.、)]|(\d+)\s*[.、)])\s*(?:\[([^\]]+)\]|【([^】]+)】)?\s*(.*)$/;
  const reTag = /^(?:\[([^\]]+)\]|【([^】]+)】)\s*(.*)$/;
  const reOpt = /^(?:[-*+]\s*)?([A-H])[.、):]\s*(.+)$/;
  const reAns = /^(?:>\s*)?(?:\*\*)?(?:参考)?答案(?:\*\*)?\s*[:：]\s*(.+)$/;
  const reExp = /^(?:>\s*)?(?:\*\*)?(?:详细)?解析(?:\*\*)?\s*[:：]\s*(.+)$/;

  const normType = (tag: string): QuizQuestion['type'] | '' => {
    const t = tag.toLowerCase();
    if (t.includes('单选') || t === 'single') return 'single';
    if (t.includes('多选') || t === 'multiple') return 'multiple';
    if (t.includes('判断') || t === 'judge') return 'judge';
    if (t.includes('填空') || t === 'blank') return 'blank';
    if (t.includes('论述') || t.includes('简答') || t.includes('计算') || t === 'essay') return 'essay';
    return '';
  };

  const labelOf = (t: QuizQuestion['type']) =>
    t === 'single' ? '单选题' : t === 'multiple' ? '多选题' : t === 'judge' ? '判断题' : t === 'blank' ? '填空题' : '论述题';

  const appendSec = (line: string) => {
    if (!cur) return;
    const clean = line.replace(/^>\s?/, '');
    if (section === 'prompt') cur.prompt = cur.prompt ? `${cur.prompt}\n${line}` : line;
    else if (section === 'ans') cur.answer = cur.answer ? `${cur.answer}\n${clean.trim()}` : clean.trim();
    else cur.explanation = cur.explanation ? `${cur.explanation}\n${clean}` : clean;
  };

  const flush = () => {
    if (!cur) return;
    cur.prompt = cur.prompt.trim();
    cur.answer = cur.answer.trim();
    cur.explanation = cur.explanation.trim();
    if (!cur.type) {
      if ((cur.options?.length || 0) > 0) {
        const letters = cur.answer.toUpperCase().match(/[A-H]/g) || [];
        cur.type = letters.length > 1 ? 'multiple' : 'single';
      } else if (cur.prompt.includes('___') || (cur.answer && cur.answer.length < 60 && !cur.answer.includes('\n'))) {
        cur.type = 'blank';
      } else {
        cur.type = 'essay';
      }
    }
    cur.type_label = labelOf(cur.type);
    cur.points = cur.type === 'essay' ? 20 : 10;
    questions.push(cur);
    cur = null;
  };

  for (const rawLine of lines) {
    const trim = rawLine.trim();
    if (trim.startsWith('```')) {
      inCode = !inCode;
      if (cur) appendSec(rawLine);
      continue;
    }
    if (inCode) {
      if (cur) appendSec(rawLine);
      continue;
    }
    if (!cur && trim.startsWith('# ')) {
      title = trim.slice(2).trim();
      continue;
    }
    const hm = reHead.exec(trim);
    if (hm) {
      let tag = hm[3] || hm[4] || '';
      let body = hm[5] || '';
      if (!tag) {
        const tm = reTag.exec(body);
        if (tm) {
          tag = tm[1] || tm[2] || '';
          body = tm[3] || '';
        }
      }
      if (trim.startsWith('#') || tag || trim.startsWith('第')) {
        flush();
        const idx = Number(hm[1] || hm[2]) || questions.length + 1;
        cur = {
          id: `q${questions.length + 1}`,
          index: idx,
          type: (normType(tag) || '') as QuizQuestion['type'],
          type_label: '',
          prompt: body,
          options: [],
          answer: '',
          explanation: '',
          points: 10,
        };
        section = 'prompt';
        continue;
      }
    }
    if (!cur) continue;
    const am = reAns.exec(trim);
    if (am) {
      cur.answer = am[1];
      section = 'ans';
      continue;
    }
    const em = reExp.exec(trim);
    if (em) {
      cur.explanation = em[1];
      section = 'exp';
      continue;
    }
    if (section === 'prompt') {
      const om = reOpt.exec(trim);
      if (om) {
        cur.options?.push({ key: om[1].toUpperCase(), text: om[2].trim() });
        continue;
      }
    }
    if (!trim) {
      if (section === 'prompt' && cur.prompt) cur.prompt += '\n';
      continue;
    }
    appendSec(rawLine);
  }
  flush();
  return { title, questions };
}

function localDateStamp(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface QuizSourceMeta {
  id?: string;
  title: string;
  book_id: string;
  group_name?: string;
  path: string;
  storage?: 'local' | 'cloud';
}

interface Props {
  theme: 'dark' | 'light';
  initialMarkdown?: string;
  docs: DocSummary[];
  books: Book[];
  activeDoc: Document | null;
  onLoadDocContent: (doc: DocSummary) => Promise<Document | null>;
  onSaveQuizResultDoc: (source: QuizSourceMeta, resultTitle: string, markdown: string) => Promise<void>;
  onSendToAssistant: (prompt: string) => void;
}

export const QuizWorkbenchPanel: React.FC<Props> = ({
  theme,
  initialMarkdown,
  docs,
  books,
  activeDoc,
  onLoadDocContent,
  onSaveQuizResultDoc,
  onSendToAssistant,
}) => {
  const dialog = useDialog();
  const [selectedDocId, setSelectedDocId] = useState('');
  const [importedMeta, setImportedMeta] = useState<QuizSourceMeta | null>(null);
  const [quizMd, setQuizMd] = useState(initialMarkdown || '');
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [showSpec, setShowSpec] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [grading, setGrading] = useState(false);
  const [savingResult, setSavingResult] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [gradeErr, setGradeErr] = useState('');
  const [gradeResult, setGradeResult] = useState<{
    title: string;
    total_score: number;
    max_score: number;
    items: QuizGradeItem[];
    overall_evaluation: string;
  } | null>(null);

  useEffect(() => {
    if (initialMarkdown) {
      setQuizMd(initialMarkdown);
      setAnswers({});
      setGradeResult(null);
      setGradeErr('');
      setSavedNotice('');
      if (activeDoc) {
        setImportedMeta({
          id: activeDoc.id,
          title: activeDoc.title,
          book_id: activeDoc.book_id,
          group_name: activeDoc.group_name,
          path: activeDoc.path,
          storage: activeDoc.storage,
        });
      }
    }
  }, [initialMarkdown]);

  const parsed = useMemo(() => (quizMd ? parseQuizMarkdownClient(quizMd) : { title: '', questions: [] }), [quizMd]);

  const bookMap = useMemo(() => {
    const m = new Map<string, string>();
    books.forEach((b) => m.set(b.id, b.title));
    return m;
  }, [books]);

  const importFromSummary = async (summary: DocSummary) => {
    setLoadingDoc(true);
    setGradeErr('');
    setSavedNotice('');
    try {
      const full = await onLoadDocContent(summary);
      if (!full) {
        dialog.toast('未能读取选中文档内容', 'error');
        return;
      }
      setSelectedDocId(full.id);
      setImportedMeta({
        id: full.id,
        title: full.title,
        book_id: full.book_id,
        group_name: full.group_name,
        path: full.path,
        storage: full.storage,
      });
      setQuizMd(full.content || '');
      setAnswers({});
      setGradeResult(null);
    } finally {
      setLoadingDoc(false);
    }
  };

  const handleSelectChange = async (docId: string) => {
    setSelectedDocId(docId);
    if (!docId) return;
    const summary = docs.find((d) => d.id === docId);
    if (summary) await importFromSummary(summary);
  };

  const toggleMulti = (qId: string, optKey: string) => {
    const cur = (answers[qId] || '').split(',').map((s) => s.trim()).filter(Boolean);
    const exists = cur.includes(optKey);
    const next = exists ? cur.filter((k) => k !== optKey) : [...cur, optKey].sort();
    setAnswers((prev) => ({ ...prev, [qId]: next.join(',') }));
  };

  const handleGrade = async () => {
    setGrading(true);
    setGradeErr('');
    setSavedNotice('');
    try {
      const res = await api.executeTool('quiz_engine', {
        mode: 'grade',
        markdown_content: quizMd,
        answers,
      });
      if (res.data) {
        setGradeResult({
          title: res.data.title || parsed.title || importedMeta?.title || '测验',
          total_score: Number(res.data.total_score || 0),
          max_score: Number(res.data.max_score || 0),
          items: (res.data.items || []) as QuizGradeItem[],
          overall_evaluation: String(res.data.overall_evaluation || ''),
        });
      }
    } catch (e: any) {
      setGradeErr(e.message || '批改失败');
    } finally {
      setGrading(false);
    }
  };

  const buildResultMarkdown = (): { resultTitle: string; md: string; source: QuizSourceMeta } => {
    const baseSource: QuizSourceMeta = importedMeta || (activeDoc
      ? {
          id: activeDoc.id,
          title: activeDoc.title,
          book_id: activeDoc.book_id,
          group_name: activeDoc.group_name,
          path: activeDoc.path,
          storage: activeDoc.storage,
        }
      : {
          title: gradeResult?.title || parsed.title || '测验试题',
          book_id: '',
          group_name: '',
          path: '',
          storage: 'local',
        });

    const cleanBaseName = (baseSource.title || '测验').replace(/\.md$/i, '');
    const today = localDateStamp();
    const resultTitle = `${cleanBaseName}-测试结果-${today}`;
    const itemByQ = new Map<string, QuizGradeItem>();
    gradeResult?.items.forEach((it) => itemByQ.set(it.id, it));

    const rate =
      gradeResult && gradeResult.max_score > 0
        ? ((gradeResult.total_score / gradeResult.max_score) * 100).toFixed(1)
        : '0.0';

    const lines: string[] = [
      `# ${resultTitle}`,
      '',
      `- **原测验文档**：${cleanBaseName}`,
      `- **测试时间**：${new Date().toLocaleString('zh-CN', { hour12: false })}`,
      `- **最终得分**：**${gradeResult?.total_score.toFixed(1)} / ${gradeResult?.max_score.toFixed(1)}**（得分率 ${rate}%）`,
      '',
    ];

    if (gradeResult?.overall_evaluation) {
      lines.push('## AI 综合评价', '', gradeResult.overall_evaluation.trim(), '');
    }

    lines.push('## 逐题作答记录与解析', '');
    parsed.questions.forEach((q) => {
      const g = itemByQ.get(q.id);
      const verdictText = !g
        ? '未判分'
        : g.verdict === 'correct'
          ? '正确'
          : g.verdict === 'partial'
            ? '部分正确'
            : '待改进';
      const userAns = (answers[q.id] || '').trim() || '（未作答）';
      lines.push(`### 第 ${q.index} 题 · [${q.type_label}] · ${verdictText}（${g ? `${g.score.toFixed(1)}/${g.max_score}` : `${q.points}分`}）`);
      lines.push('');
      lines.push(q.prompt);
      if (q.options && q.options.length > 0) {
        lines.push('');
        q.options.forEach((opt) => lines.push(`- ${opt.key}. ${opt.text}`));
      }
      lines.push('');
      lines.push(`- **你的作答**：${userAns}`);
      lines.push(`- **参考答案**：${g?.ref_answer || q.answer || '详见解析'}`);
      if (g?.ai_feedback) {
        lines.push(`- **AI 评分点评**：${g.ai_feedback}`);
      }
      if (g?.explanation || q.explanation) {
        lines.push(`- **详细解析**：${g?.explanation || q.explanation}`);
      }
      lines.push('');
    });

    return { resultTitle, md: lines.join('\n'), source: baseSource };
  };

  const handleSaveResultDoc = async () => {
    if (!gradeResult) return;
    setSavingResult(true);
    try {
      const { resultTitle, md, source } = buildResultMarkdown();
      await onSaveQuizResultDoc(source, resultTitle, md);
      setSavedNotice(`已保存至同目录：《${resultTitle}》`);
      dialog.toast(`测试结果已保存到同目录：《${resultTitle}》`, 'success');
    } catch (e: any) {
      dialog.toast(e.message || '保存测试结果失败', 'error');
    } finally {
      setSavingResult(false);
    }
  };

  const itemByQ = new Map<string, QuizGradeItem>();
  gradeResult?.items.forEach((it) => itemByQ.set(it.id, it));

  const targetLocationDesc = useMemo(() => {
    if (!importedMeta) return activeDoc ? `当前目录（${activeDoc.storage === 'cloud' ? '云端' : '本地'}）` : '本地根目录';
    const bName = importedMeta.book_id ? bookMap.get(importedMeta.book_id) || '所属书籍' : '根目录';
    const gPart = importedMeta.group_name ? ` / ${importedMeta.group_name}` : '';
    return `${importedMeta.storage === 'cloud' ? '云端' : '本地'} · ${bName}${gPart}`;
  }, [importedMeta, activeDoc, bookMap]);

  return (
    <>
      <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', flex: '1 1 280px' }}>
            <ClipboardCheck size={16} color="var(--accent)" />
            <select
              className="select"
              style={{ flex: '1 1 220px', maxWidth: 360 }}
              value={selectedDocId}
              disabled={loadingDoc}
              onChange={(e) => void handleSelectChange(e.target.value)}
            >
              <option value="">选择知识库测验文档导入...</option>
              {docs.map((d) => {
                const b = d.book_id ? bookMap.get(d.book_id) : '';
                const scope = d.storage === 'cloud' ? '云端' : '本地';
                const prefix = b ? `${b}${d.group_name ? `/${d.group_name}` : ''} · ` : '';
                return (
                  <option key={d.id} value={d.id}>
                    [{scope}] {prefix}
                    {d.title}
                  </option>
                );
              })}
            </select>
            {activeDoc && (
              <button
                className="btn btn-sm"
                disabled={loadingDoc}
                onClick={() => void importFromSummary(activeDoc)}
              >
                <FileText size={13} /> 导入当前文档
              </button>
            )}
            <button
              className="btn btn-sm"
              onClick={() =>
                onSendToAssistant(
                  '请在知识库中帮我创建一份符合测验格式规范（含 ## 1. [单选]/[多选]/[填空]/[论述] 与 > 答案: / > 解析:）的 Markdown+LaTeX 测验文档。',
                )
              }
            >
              <Sparkles size={13} /> AI 出题存入知识库
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => setShowSpec((v) => !v)}>
              <HelpCircle size={13} /> 格式规范
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {parsed.questions.length > 0 && (
              <>
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setAnswers({});
                    setGradeResult(null);
                    setGradeErr('');
                    setSavedNotice('');
                  }}
                >
                  <RotateCcw size={13} /> 重做
                </button>
                <button className="btn btn-sm btn-primary" disabled={grading} onClick={handleGrade}>
                  <Play size={13} /> {grading ? '批改评阅中...' : `提交交卷 (${parsed.questions.length} 题)`}
                </button>
              </>
            )}
          </div>
        </div>

        {importedMeta && (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <span>
              已导入试题：<strong style={{ color: 'var(--text)' }}>{importedMeta.title}</strong> · {parsed.questions.length} 道题目
            </span>
            <span>结果保存目录：{targetLocationDesc}</span>
          </div>
        )}

        {showSpec && (
          <div
            style={{
              padding: 10,
              borderRadius: 8,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border)',
              fontSize: 12,
              lineHeight: 1.6,
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 4 }}>知识库测验文档格式规范（直接在知识库新建或编辑文档后导入即可）</div>
            <pre className="mono" style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 11.5 }}>{`# 测验标题
## 1. [单选] 题干支持 $LaTeX$ 公式
- A. 选项一
- B. 选项二
> 答案: B
> 解析: 详细推导过程...

## 2. [多选] 题干...
- A. ...
> 答案: A, B

## 3. [填空] 表达式为 $___$
> 答案: mc^2

## 4. [论述] 请推导或论述...
> 答案: 核心参考答案
> 解析: 评分要点`}</pre>
          </div>
        )}
      </div>

      {gradeErr && <div style={{ color: 'var(--danger)', fontSize: 13 }}>{gradeErr}</div>}

      {gradeResult && (
        <div
          className="msg-bubble"
          style={{
            alignSelf: 'stretch',
            borderColor: 'var(--accent)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <strong>《{gradeResult.title}》测验结果</strong>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                目标位置：{targetLocationDesc} · 文件名：{((importedMeta?.title || gradeResult.title).replace(/\.md$/i, ''))}-测试结果-{localDateStamp()}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--accent)' }}>
                {gradeResult.total_score.toFixed(1)} / {gradeResult.max_score.toFixed(1)} 分
              </div>
              <button className="btn btn-sm btn-primary" disabled={savingResult} onClick={() => void handleSaveResultDoc()}>
                <FolderOutput size={13} /> {savingResult ? '保存中...' : '保存测试结果到同目录'}
              </button>
            </div>
          </div>

          {gradeResult.overall_evaluation && (
            <div
              style={{
                padding: 10,
                borderRadius: 8,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                fontSize: 13,
                lineHeight: 1.65,
              }}
            >
              <strong style={{ color: 'var(--accent)' }}>AI 综合评价：</strong>
              <div style={{ marginTop: 4 }}>
                <MarkdownLatexView content={gradeResult.overall_evaluation} theme={theme} />
              </div>
            </div>
          )}

          {savedNotice && <div style={{ fontSize: 12.5, color: 'var(--ok)' }}>{savedNotice}</div>}
        </div>
      )}

      {!quizMd ? (
        <div className="msg-bubble" style={{ alignSelf: 'stretch', color: 'var(--text-muted)', textAlign: 'center', padding: '32px 16px' }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)', marginBottom: 6 }}>从知识库导入测验文档开始作答</div>
          <div style={{ fontSize: 13 }}>
            测验工具不单独保存文本。请在上方选择知识库中已有的测验文档，或导入当前打开的文档；完成提交后可将作答明细与 AI 综合评价保存回原文档同目录。
          </div>
        </div>
      ) : parsed.questions.length === 0 ? (
        <div className="msg-bubble" style={{ alignSelf: 'stretch', color: 'var(--warn)' }}>
          当前导入文档未识别出符合规范的题目。可点击上方「格式规范」确认题号（如 `## 1. [单选] ...`）与 `&gt; 答案:` 写法。
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {parsed.questions.map((q) => {
            const graded = itemByQ.get(q.id);
            const val = answers[q.id] || '';
            return (
              <div key={q.id} className="msg-bubble" style={{ alignSelf: 'stretch' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="badge">{q.type_label}</span>
                    <strong>第 {q.index} 题</strong>
                    <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>({q.points} 分)</span>
                  </div>
                  {graded && (
                    <span
                      className={`badge ${
                        graded.verdict === 'correct' ? 'badge-ok' : graded.verdict === 'partial' ? 'badge-warn' : 'badge-danger'
                      }`}
                    >
                      {graded.verdict === 'correct' ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                      &nbsp;{graded.verdict === 'correct' ? '正确' : graded.verdict === 'partial' ? '部分正确' : '待改进'} ·{' '}
                      {graded.score.toFixed(1)}/{graded.max_score}
                    </span>
                  )}
                </div>

                <div style={{ marginBottom: 10 }}>
                  <MarkdownLatexView content={q.prompt} theme={theme} />
                </div>

                {(q.type === 'single' || q.type === 'judge') && q.options && q.options.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {q.options.map((opt) => (
                      <label
                        key={opt.key}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '6px 10px',
                          borderRadius: 8,
                          border: `1px solid ${val === opt.key ? 'var(--accent)' : 'var(--border)'}`,
                          background: val === opt.key ? 'rgba(231, 200, 115, 0.08)' : 'transparent',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="radio"
                          name={`quiz_${q.id}`}
                          checked={val === opt.key}
                          onChange={() => setAnswers((p) => ({ ...p, [q.id]: opt.key }))}
                        />
                        <strong style={{ minWidth: 18 }}>{opt.key}.</strong>
                        <div style={{ flex: 1 }}>
                          <MarkdownLatexView content={opt.text} theme={theme} />
                        </div>
                      </label>
                    ))}
                  </div>
                )}

                {q.type === 'multiple' && q.options && q.options.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {q.options.map((opt) => {
                      const checked = val.split(',').includes(opt.key);
                      return (
                        <label
                          key={opt.key}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '6px 10px',
                            borderRadius: 8,
                            border: `1px solid ${checked ? 'var(--accent)' : 'var(--border)'}`,
                            background: checked ? 'rgba(231, 200, 115, 0.08)' : 'transparent',
                            cursor: 'pointer',
                          }}
                        >
                          <input type="checkbox" checked={checked} onChange={() => toggleMulti(q.id, opt.key)} />
                          <strong style={{ minWidth: 18 }}>{opt.key}.</strong>
                          <div style={{ flex: 1 }}>
                            <MarkdownLatexView content={opt.text} theme={theme} />
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}

                {q.type === 'blank' && (
                  <input
                    className="input mono"
                    value={val}
                    onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                    placeholder="请输入填空答案（支持公式如 mc^2）"
                  />
                )}

                {q.type === 'essay' && (
                  <textarea
                    className="textarea"
                    rows={4}
                    value={val}
                    onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                    placeholder="请输入你的推导或论述过程，提交后 AI 将实时对照解析批改点评..."
                  />
                )}

                {graded && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: 10,
                      borderRadius: 8,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                      fontSize: 13,
                    }}
                  >
                    <div style={{ marginBottom: 4 }}>
                      <strong>参考答案：</strong>
                      <span style={{ color: 'var(--accent)' }}>{graded.ref_answer || '详见解析'}</span>
                    </div>
                    {graded.ai_feedback && (
                      <div style={{ marginBottom: 6, color: 'var(--ok)' }}>
                        <strong>AI 实时批改点评：</strong>
                        {graded.ai_feedback}
                      </div>
                    )}
                    {graded.explanation && (
                      <div>
                        <strong>详细解析：</strong>
                        <MarkdownLatexView content={graded.explanation} theme={theme} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
