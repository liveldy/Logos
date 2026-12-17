import React, { useEffect, useMemo, useState } from 'react';
import {
  Code2,
  Columns,
  Download,
  Eye,
  FilePlus2,
  FolderOpen,
  LayoutTemplate,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';
import { api, resolveArtifactUrl } from '../api';
import { storagePrefix } from '../config/edition';
import { useI18n } from '../i18n';
import { Book, CloudUser, DocSummary, Document } from '../types';
import { isDocEffectivelyArchived } from '../utils/bookUtils';
import {
  buildPresetResumeDSL,
  extractResumeBlock,
  isResumeMarkdownDoc,
  parseResumeDSL,
  renderResumeStandaloneHTML,
  RESUME_PRESETS,
  RESUME_THEME_PALETTES,
  ResumeBlock,
  ResumeSpec,
  serializeResumeSpec,
  validateStrictResumeDoc,
  wrapResumeDocument,
} from '../utils/resumeModel';
import { taskStatus } from '../utils/taskStatus';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { dispatchOpenFilePreview } from './FilePreviewModal';
import { ResumeRenderer } from './ResumeRenderer';

interface Props {
  ownerKey?: string;
  cloudUser?: CloudUser | null;
  docs: DocSummary[];
  books: Book[];
  allowArchivedTools?: boolean;
  onLoadDocContent: (doc: DocSummary) => Promise<Document | null>;
  onCreateDocFromTool: (title: string, markdown: string) => Promise<boolean | void> | boolean | void;
  onUpdateKBDoc?: (docId: string, title: string, markdown: string) => Promise<void>;
  onOpenKBDoc?: (docId: string) => void;
  onSendToAssistant: (prompt: string) => void;
  aiCommand?: { cmd: Record<string, any>; nonce: number } | null;
}

function getDraftStorageKey(ownerKey: string) {
  return storagePrefix(`logos_resume_draft_v1_${ownerKey || 'guest'}`);
}

export const ResumeWorkbenchPanel: React.FC<Props> = ({
  ownerKey = 'guest',
  cloudUser,
  docs,
  books,
  allowArchivedTools = false,
  onLoadDocContent,
  onCreateDocFromTool,
  onUpdateKBDoc,
  onOpenKBDoc,
  onSendToAssistant,
  aiCommand,
}) => {
  const dialog = useDialog();
  const { tx, lang } = useI18n();
  const isEn = lang === 'en';

  const [resumeTitle, setResumeTitle] = useState('个人简历');
  const [dslCode, setDslCode] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(getDraftStorageKey(ownerKey));
      if (saved) {
        const p = JSON.parse(saved);
        if (typeof p?.dsl === 'string' && p.dsl.trim()) return p.dsl;
      }
    } catch {}
    return buildPresetResumeDSL('classic_table');
  });
  const [linkedDocId, setLinkedDocId] = useState('');
  const [editorMode, setEditorMode] = useState<'form' | 'code'>('form');
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [showSyntaxHelp, setShowSyntaxHelp] = useState(false);
  const [showKBPicker, setShowKBPicker] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);

  // Sync persisted draft on owner change
  useEffect(() => {
    try {
      const raw = localStorage.getItem(getDraftStorageKey(ownerKey));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.title === 'string' && parsed.title) setResumeTitle(parsed.title);
        if (typeof parsed?.dsl === 'string' && parsed.dsl.trim()) setDslCode(parsed.dsl);
        if (typeof parsed?.linkedDocId === 'string') setLinkedDocId(parsed.linkedDocId);
        return;
      }
    } catch {}
    setResumeTitle(tx('个人简历', 'Curriculum Vitae'));
    setDslCode(buildPresetResumeDSL('classic_table'));
    setLinkedDocId('');
  }, [ownerKey]);

  useEffect(() => {
    try {
      localStorage.setItem(
        getDraftStorageKey(ownerKey),
        JSON.stringify({ title: resumeTitle, dsl: dslCode, linkedDocId }),
      );
    } catch {}
  }, [ownerKey, resumeTitle, dslCode, linkedDocId]);

  // Handle incoming commands from AI Assistant or Knowledge Base
  useEffect(() => {
    if (!aiCommand?.cmd) return;
    const cmd = aiCommand.cmd;
    if (cmd.action === 'load_resume') {
      if (typeof cmd.title === 'string' && cmd.title.trim()) {
        setResumeTitle(cmd.title.trim());
      }
      if (typeof cmd.dsl === 'string' && cmd.dsl.trim()) {
        const ex = extractResumeBlock(cmd.dsl);
        setDslCode(ex.isResume && !ex.error ? ex.body : cmd.dsl.trim());
      }
      if (typeof cmd.doc_id === 'string') {
        setLinkedDocId(cmd.doc_id);
      } else {
        setLinkedDocId('');
      }
    } else if (cmd.action === 'saved_kb' && typeof cmd.doc_id === 'string') {
      setLinkedDocId(cmd.doc_id);
      if (typeof cmd.title === 'string' && cmd.title.trim()) {
        setResumeTitle(cmd.title.trim());
      }
    }
  }, [aiCommand?.nonce]);

  const parsedForm = useMemo(() => parseResumeDSL(dslCode, false), [dslCode]);
  const parsedPreview = useMemo(() => parseResumeDSL(dslCode, true), [dslCode]);

  const applySpecUpdate = (mutator: (prev: ResumeSpec) => ResumeSpec) => {
    if (!parsedForm.spec) return;
    const clone: ResumeSpec = JSON.parse(JSON.stringify(parsedForm.spec));
    const next = mutator(clone);
    setDslCode(serializeResumeSpec(next));
  };

  const applyPreset = async (tplId: string) => {
    const ok = await dialog.confirm({
      title: tx('切换简历模板', 'Switch Resume Template'),
      message: tx(
        `切换为「${RESUME_PRESETS.find((x) => x.id === tplId)?.name || tplId}」模板并保留当前已填个人基础信息？`,
        `Switch to "${RESUME_PRESETS.find((x) => x.id === tplId)?.name_en || tplId}" while preserving profile details?`,
      ),
    });
    if (!ok) return;
    const curProf = parsedForm.spec?.profile;
    const presetInfo = RESUME_PRESETS.find((x) => x.id === tplId);
    setDslCode(buildPresetResumeDSL(tplId, curProf, presetInfo?.theme));
  };

  const handleExportPDF = async () => {
    if (!parsedPreview.spec) {
      dialog.toast(parsedPreview.error || tx('请先修正简历语法后再导出', 'Fix resume syntax before exporting PDF'), 'warn');
      return;
    }
    const check = validateStrictResumeDoc(wrapResumeDocument(dslCode));
    if (!check.valid) {
      dialog.toast(check.error || tx('简历格式检验未通过', 'Invalid resume format'), 'error');
      return;
    }
    setExporting(true);
    const titleSafe = resumeTitle.trim() || parsedPreview.spec.profile.name || tx('个人简历', 'Resume');
    const taskId = taskStatus.start({
      title: tx(`生成简历 PDF《${titleSafe}》`, `Exporting Resume PDF "${titleSafe}"`),
      detail: tx('正在排版 A4 简历…', 'Typesetting A4 Resume…'),
    });
    try {
      const htmlDoc = renderResumeStandaloneHTML(titleSafe, parsedPreview.spec);
      const canUseServer = !!cloudUser || (!window.go?.main?.App?.DesktopExportHTMLToPDF && !window.LogosAndroidBridge);
      if (cloudUser || (canUseServer && typeof window.go?.main?.App?.DesktopExportHTMLToPDF !== 'function')) {
        try {
          const res = await api.exportPDF({
            title: titleSafe,
            author: parsedPreview.spec.profile.name || 'Logos Resume',
            markdown: wrapResumeDocument(dslCode),
          });
          if (res?.pdf_url) {
            dispatchOpenFilePreview({
              filename: res.filename || `${titleSafe}.pdf`,
              url: resolveArtifactUrl(res.pdf_url),
              mimeType: 'application/pdf',
              exportPdfMeta: {
                pdf_url: res.pdf_url,
                pdf_path: res.pdf_path,
                filename: res.filename || `${titleSafe}.pdf`,
              },
            });
            taskStatus.finish(taskId, tx('简历 PDF 导出成功', 'Resume PDF exported'));
            dialog.toast(tx('A4 简历 PDF 已生成并在预览窗打开', 'A4 Resume PDF ready'), 'success');
            return;
          }
        } catch (srvErr: any) {
          if (!window.go?.main?.App?.DesktopExportHTMLToPDF) {
            throw srvErr;
          }
        }
      }

      if (window.go?.main?.App?.DesktopExportHTMLToPDF) {
        const outPath = await window.go.main.App.DesktopExportHTMLToPDF(`${titleSafe}.pdf`, htmlDoc);
        taskStatus.finish(taskId, tx('本地简历 PDF 导出完成', 'Local Resume PDF exported'));
        dialog.toast(tx(`已导出至本地：${outPath}`, `Saved locally: ${outPath}`), 'success');
        return;
      }

      // Offline browser print fallback
      const printIframe = document.createElement('iframe');
      printIframe.style.position = 'fixed';
      printIframe.style.right = '-9999px';
      printIframe.style.width = '794px';
      printIframe.style.height = '1123px';
      document.body.appendChild(printIframe);
      const docRef = printIframe.contentDocument;
      if (docRef) {
        docRef.open();
        docRef.write(htmlDoc);
        docRef.close();
        setTimeout(() => {
          try {
            printIframe.contentWindow?.focus();
            printIframe.contentWindow?.print();
          } finally {
            setTimeout(() => printIframe.remove(), 1200);
          }
        }, 250);
      }
      taskStatus.finish(taskId, tx('已呼出系统打印导出', 'Opened print dialog'));
    } catch (e: any) {
      taskStatus.fail(taskId, e?.message || tx('导出简历 PDF 失败', 'Resume PDF export failed'));
      dialog.toast(e?.message || tx('导出简历 PDF 失败', 'Resume PDF export failed'), 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleSaveToKB = async (asNew = false) => {
    const wrapped = wrapResumeDocument(dslCode);
    const check = validateStrictResumeDoc(wrapped);
    if (!check.valid) {
      dialog.toast(check.error || tx('简历格式不符合知识库保存规范', 'Invalid resume document format'), 'error');
      return;
    }
    const ttl = resumeTitle.trim() || parsedPreview.spec?.profile.name || tx('个人简历', 'Curriculum Vitae');
    setSaving(true);
    try {
      if (!asNew && linkedDocId && onUpdateKBDoc) {
        await onUpdateKBDoc(linkedDocId, ttl, wrapped);
        dialog.toast(tx(`已同步更新知识库简历《${ttl}》`, `Updated KB resume "${ttl}"`), 'success');
      } else {
        const res = await onCreateDocFromTool(ttl, wrapped);
        if (res === false) return;
        dialog.toast(tx(`已保存纯格式简历《${ttl}》至知识库`, `Saved pure resume "${ttl}" to Knowledge Base`), 'success');
      }
    } catch (e: any) {
      dialog.toast(e?.message || tx('保存简历至知识库失败', 'Failed to save resume to KB'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadKBDoc = async (d: DocSummary) => {
    const loaded = await onLoadDocContent(d);
    if (!loaded) return;
    if (!isResumeMarkdownDoc(loaded.content || '')) {
      dialog.toast(
        tx('该文档不是专用简历格式文档（缺少 ```resume 代码块）', 'Selected doc is not a dedicated resume document'),
        'warn',
      );
      return;
    }
    const ex = extractResumeBlock(loaded.content || '');
    if (ex.error || !ex.body) {
      dialog.toast(ex.error || tx('简历代码块解析失败', 'Failed to parse resume block'), 'error');
      return;
    }
    setResumeTitle(loaded.title || d.title || '个人简历');
    setDslCode(ex.body);
    setLinkedDocId(loaded.id);
    setShowKBPicker(false);
    dialog.toast(tx(`已载入简历《${loaded.title}》`, `Loaded resume "${loaded.title}"`), 'success');
  };

  const insertCodeSnippet = (snippet: string) => {
    setDslCode((prev) => `${prev.trimEnd()}\n\n${snippet.trim()}\n`);
    setEditorMode('code');
  };

  const handleAskAI = async () => {
    const req = await dialog.prompt({
      title: tx('让助手填写 / 定制简历', 'Ask AI to Fill / Customize Resume'),
      message: tx(
        '描述您希望 AI 助手如何填写、润色或定制独特表格简历布局（留空则按当前模板协助优化）',
        'Describe how AI should fill or customize the Resume DSL layout & tables:',
      ),
      defaultValue: tx('请根据以下背景，使用合适模板（或自定义合并单元格表格）生成一份高质量简历并加载到工作台。', 'Please fill and optimize my resume using Logos Resume DSL.'),
    });
    if (req === null) return;
    const promptText = `请调用 resume_list_presets 与 resume_build_and_preview 工具协助我处理简历。当前标题「${resumeTitle}」，需求：${req.trim() || '完善并优化当前简历框架与内容'}。\n\n当前简历 DSL 参考：\n\`\`\`resume\n${dslCode}\n\`\`\``;
    onSendToAssistant(promptText);
  };

  const eligibleKBDocs = useMemo(
    () => (allowArchivedTools ? docs : docs.filter((d) => !isDocEffectivelyArchived(d, books))),
    [docs, books, allowArchivedTools],
  );

  const renderBlockEditor = (blk: ResumeBlock, path: number[], splitSide?: 'left' | 'right') => {
    const mutateTargetBlock = (fn: (b: ResumeBlock) => ResumeBlock) => {
      applySpecUpdate((sp) => {
        if (splitSide && path.length === 2) {
          const splitBlk = sp.blocks[path[0]];
          const arr = splitSide === 'left' ? splitBlk.left_blocks || [] : splitBlk.right_blocks || [];
          arr[path[1]] = fn(arr[path[1]]);
          if (splitSide === 'left') splitBlk.left_blocks = arr;
          else splitBlk.right_blocks = arr;
        } else {
          sp.blocks[path[0]] = fn(sp.blocks[path[0]]);
        }
        return sp;
      });
    };

    const removeTargetBlock = () => {
      applySpecUpdate((sp) => {
        if (splitSide && path.length === 2) {
          const splitBlk = sp.blocks[path[0]];
          if (splitSide === 'left') {
            splitBlk.left_blocks = (splitBlk.left_blocks || []).filter((_, idx) => idx !== path[1]);
          } else {
            splitBlk.right_blocks = (splitBlk.right_blocks || []).filter((_, idx) => idx !== path[1]);
          }
        } else {
          sp.blocks = sp.blocks.filter((_, idx) => idx !== path[0]);
        }
        return sp;
      });
    };

    if (blk.kind === 'split') {
      return (
        <div key={path.join('-')} className="resume-form-card">
          <div className="resume-form-card-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Columns size={14} color="var(--accent)" />
              <strong>{tx('双栏分栏容器 (@split)', 'Split Column Container (@split)')}</strong>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                className="input mono"
                style={{ width: 110, padding: '3px 7px', fontSize: 11.5 }}
                value={(blk.cols || ['34%', '66%']).join(',')}
                onChange={(e) =>
                  mutateTargetBlock((b) => ({
                    ...b,
                    cols: e.target.value
                      .split(/[,\s]+/)
                      .map((x) => x.trim())
                      .filter(Boolean),
                  }))
                }
                title={tx('列宽比例（如 34%,66%）', 'Column ratio (e.g. 34%,66%)')}
              />
              <button type="button" className="icon-btn" onClick={removeTargetBlock} title={tx('删除分栏', 'Remove split')}>
                <Trash2 size={13} />
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)' }}>{tx('左栏模块 (@left)', 'Left Column (@left)')}</div>
            {(blk.left_blocks || []).map((lb, li) => renderBlockEditor(lb, [path[0], li], 'left'))}
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)', marginTop: 4 }}>{tx('右栏模块 (@right)', 'Right Column (@right)')}</div>
            {(blk.right_blocks || []).map((rb, ri) => renderBlockEditor(rb, [path[0], ri], 'right'))}
          </div>
        </div>
      );
    }

    const isTableBlock = blk.kind === 'table' || blk.layout === 'table' || blk.layout === 'kv_table';

    return (
      <div key={path.join('-')} className="resume-form-card">
        <div className="resume-form-card-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
            <Table2 size={14} color="var(--accent)" style={{ flexShrink: 0 }} />
            <input
              className="input"
              style={{ flex: 1, minWidth: 90, padding: '4px 8px', fontSize: 12.5, fontWeight: 600 }}
              value={blk.title || ''}
              placeholder={tx('模块标题（如 教育背景 / 基本档案）', 'Section title')}
              onChange={(e) => mutateTargetBlock((b) => ({ ...b, title: e.target.value }))}
            />
          </div>
          <button type="button" className="icon-btn" onClick={removeTargetBlock} title={tx('删除模块', 'Delete block')}>
            <Trash2 size={13} />
          </button>
        </div>

        {isTableBlock ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 11.5 }}>
              <span style={{ color: 'var(--text-muted)' }}>{tx('列宽:', 'Cols:')}</span>
              <input
                className="input mono"
                style={{ width: 150, padding: '2px 6px', fontSize: 11.5 }}
                value={(blk.cols || []).join(',')}
                placeholder="20%,30%,50%"
                onChange={(e) =>
                  mutateTargetBlock((b) => ({
                    ...b,
                    cols: e.target.value
                      .split(/[,\s]+/)
                      .map((x) => x.trim())
                      .filter(Boolean),
                  }))
                }
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  mutateTargetBlock((b) => {
                    const colCount = Math.max(2, b.rows?.[0]?.cells.length || 2);
                    const nextRows = [...(b.rows || [])];
                    nextRows.push({
                      cells: Array.from({ length: colCount }, () => ({ text: '' })),
                    });
                    return { ...b, rows: nextRows };
                  })
                }
              >
                <Plus size={12} /> {tx('添加行', 'Add Row')}
              </button>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="resume-edit-grid-table">
                <tbody>
                  {(blk.rows || []).map((row, rIdx) => (
                    <tr key={rIdx} className={row.is_header ? 'is-hdr-row' : ''}>
                      {row.cells.map((cell, cIdx) => (
                        <td key={cIdx}>
                          <input
                            className="input"
                            style={{ padding: '4px 6px', fontSize: 12, fontWeight: cell.bold || row.is_header ? 700 : 400 }}
                            value={cell.text}
                            placeholder={row.is_header ? tx('表头', 'Header') : tx('单元格', 'Cell')}
                            onChange={(e) =>
                              mutateTargetBlock((b) => {
                                const rows = [...(b.rows || [])];
                                const cells = [...rows[rIdx].cells];
                                cells[cIdx] = { ...cells[cIdx], text: e.target.value };
                                rows[rIdx] = { ...rows[rIdx], cells };
                                return { ...b, rows };
                              })
                            }
                          />
                        </td>
                      ))}
                      <td style={{ width: 32, textAlign: 'center' }}>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() =>
                            mutateTargetBlock((b) => ({
                              ...b,
                              rows: (b.rows || []).filter((_, i) => i !== rIdx),
                            }))
                          }
                          title={tx('删除该行', 'Remove row')}
                        >
                          <Trash2 size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : blk.layout === 'grid' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(blk.cards || []).map((cd, cIdx) => (
              <div key={cIdx} className="resume-subentry-box">
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <input
                    className="input"
                    style={{ flex: 2, minWidth: 120, padding: '4px 8px', fontSize: 12.5 }}
                    value={cd.title}
                    placeholder={tx('卡片标题', 'Card title')}
                    onChange={(e) =>
                      mutateTargetBlock((b) => {
                        const cards = [...(b.cards || [])];
                        cards[cIdx] = { ...cards[cIdx], title: e.target.value };
                        return { ...b, cards };
                      })
                    }
                  />
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 90, padding: '4px 8px', fontSize: 12.5 }}
                    value={cd.tag || ''}
                    placeholder={tx('指标标签', 'Metric tag')}
                    onChange={(e) =>
                      mutateTargetBlock((b) => {
                        const cards = [...(b.cards || [])];
                        cards[cIdx] = { ...cards[cIdx], tag: e.target.value };
                        return { ...b, cards };
                      })
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() =>
                      mutateTargetBlock((b) => ({
                        ...b,
                        cards: (b.cards || []).filter((_, i) => i !== cIdx),
                      }))
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
                <textarea
                  className="input"
                  rows={2}
                  style={{ fontSize: 12, padding: '5px 8px' }}
                  value={cd.body || ''}
                  placeholder={tx('卡片正文', 'Card description')}
                  onChange={(e) =>
                    mutateTargetBlock((b) => {
                      const cards = [...(b.cards || [])];
                      cards[cIdx] = { ...cards[cIdx], body: e.target.value };
                      return { ...b, cards };
                    })
                  }
                />
              </div>
            ))}
            <button
              type="button"
              className="btn btn-sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() =>
                mutateTargetBlock((b) => ({
                  ...b,
                  cards: [...(b.cards || []), { title: tx('新增亮点', 'Highlight'), tag: '', body: '' }],
                }))
              }
            >
              <Plus size={12} /> {tx('添加卡片', 'Add Card')}
            </button>
          </div>
        ) : blk.items && (blk.items.length > 0 || blk.layout === 'cards' || blk.layout === 'timeline') ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(blk.items || []).map((it, iIdx) => (
              <div key={iIdx} className="resume-subentry-box">
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 6 }}>
                  <input
                    className="input"
                    style={{ padding: '4px 8px', fontSize: 12 }}
                    value={it.title}
                    placeholder={tx('公司 / 院校 / 项目名称', 'Organization / Project')}
                    onChange={(e) =>
                      mutateTargetBlock((b) => {
                        const items = [...(b.items || [])];
                        items[iIdx] = { ...items[iIdx], title: e.target.value };
                        return { ...b, items };
                      })
                    }
                  />
                  <input
                    className="input"
                    style={{ padding: '4px 8px', fontSize: 12 }}
                    value={it.subtitle || ''}
                    placeholder={tx('岗位 / 专业 / 角色', 'Role / Major')}
                    onChange={(e) =>
                      mutateTargetBlock((b) => {
                        const items = [...(b.items || [])];
                        items[iIdx] = { ...items[iIdx], subtitle: e.target.value };
                        return { ...b, items };
                      })
                    }
                  />
                  <input
                    className="input"
                    style={{ padding: '4px 8px', fontSize: 12 }}
                    value={it.period || ''}
                    placeholder={tx('起止时间', 'Period')}
                    onChange={(e) =>
                      mutateTargetBlock((b) => {
                        const items = [...(b.items || [])];
                        items[iIdx] = { ...items[iIdx], period: e.target.value };
                        return { ...b, items };
                      })
                    }
                  />
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                  <textarea
                    className="input"
                    rows={2}
                    style={{ flex: 1, fontSize: 12, padding: '5px 8px' }}
                    value={(it.lines || []).join('\n')}
                    placeholder={tx('- 职责与成果要点（每行一条）', '- Key responsibilities & results (one per line)')}
                    onChange={(e) =>
                      mutateTargetBlock((b) => {
                        const items = [...(b.items || [])];
                        items[iIdx] = { ...items[iIdx], lines: e.target.value.split('\n') };
                        return { ...b, items };
                      })
                    }
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() =>
                      mutateTargetBlock((b) => ({
                        ...b,
                        items: (b.items || []).filter((_, i) => i !== iIdx),
                      }))
                    }
                    title={tx('删除此条目', 'Delete entry')}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              className="btn btn-sm"
              style={{ alignSelf: 'flex-start' }}
              onClick={() =>
                mutateTargetBlock((b) => ({
                  ...b,
                  items: [
                    ...(b.items || []),
                    {
                      title: tx('新条目', 'New Entry'),
                      subtitle: '',
                      period: '2025 - 至今',
                      lines: ['- ' + tx('核心工作内容与量化成果', 'Core deliverables and impact')],
                    },
                  ],
                }))
              }
            >
              <Plus size={12} /> {tx('新增经历条目', 'Add Entry')}
            </button>
          </div>
        ) : (
          <textarea
            className="input"
            rows={3}
            style={{ fontSize: 12.5 }}
            value={(blk.lines || []).join('\n')}
            onChange={(e) => mutateTargetBlock((b) => ({ ...b, lines: e.target.value.split('\n') }))}
          />
        )}
      </div>
    );
  };

  return (
    <div className="resume-workbench">
      {/* Top Action Toolbar */}
      <div className="resume-wb-toolbar">
        <div className="resume-wb-toolbar-group">
          <input
            className="input"
            style={{ width: 170, fontWeight: 600, fontSize: 13, padding: '5px 9px' }}
            value={resumeTitle}
            onChange={(e) => setResumeTitle(e.target.value)}
            placeholder={tx('简历名称', 'Resume Title')}
          />
          <CustomSelect
            value={parsedForm.spec?.meta.template || 'classic_table'}
            onChange={(e) => void applyPreset(e.target.value)}
            options={[
              ...RESUME_PRESETS.map((p) => ({
                value: p.id,
                label: isEn ? p.name_en : p.name,
              })),
              ...(parsedForm.spec?.meta.template === 'custom'
                ? [{ value: 'custom', label: tx('自定义代码框架', 'Custom DSL Layout') }]
                : []),
            ]}
            style={{ minWidth: 165 }}
          />
          <CustomSelect
            value={parsedForm.spec?.meta.theme || 'cobalt'}
            onChange={(e) =>
              applySpecUpdate((sp) => ({
                ...sp,
                meta: { ...sp.meta, theme: e.target.value },
              }))
            }
            options={Object.entries(RESUME_THEME_PALETTES).map(([k, v]) => ({
              value: k,
              label: isEn ? v.labelEn : v.label,
            }))}
            style={{ minWidth: 120 }}
          />
        </div>

        <div className="resume-wb-toolbar-group">
          <button
            type="button"
            className={`btn btn-sm ${editorMode === 'form' ? 'btn-primary' : ''}`}
            onClick={() => setEditorMode('form')}
          >
            <LayoutTemplate size={13} /> {tx('填表编辑', 'Form & Table')}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${editorMode === 'code' ? 'btn-primary' : ''}`}
            onClick={() => setEditorMode('code')}
          >
            <Code2 size={13} /> {tx('框架代码 (DSL)', 'Framework DSL')}
          </button>

          <button
            type="button"
            className="btn btn-sm resume-mobile-toggle-btn"
            onClick={() => setMobilePane((m) => (m === 'edit' ? 'preview' : 'edit'))}
          >
            <Eye size={13} /> {mobilePane === 'edit' ? tx('预览简历', 'Preview A4') : tx('返回编辑', 'Back to Edit')}
          </button>
        </div>

        <div className="resume-wb-toolbar-group">
          <button type="button" className="btn btn-sm" onClick={() => setShowKBPicker((v) => !v)}>
            <FolderOpen size={13} /> {tx('从知识库载入', 'Load KB')}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => void handleAskAI()}>
            <Sparkles size={13} /> {tx('AI 填写/定制', 'AI Customize')}
          </button>
          <button type="button" className="btn btn-sm" disabled={saving} onClick={() => void handleSaveToKB(false)}>
            <Save size={13} /> {linkedDocId ? tx('更新知识库简历', 'Update KB Resume') : tx('存至知识库', 'Save to KB')}
          </button>
          <button type="button" className="btn btn-sm btn-primary" disabled={exporting} onClick={() => void handleExportPDF()}>
            {exporting ? <Loader2 size={13} className="spin" /> : <Download size={13} />}
            <span>{tx('生成简历 PDF', 'Export PDF')}</span>
          </button>
        </div>
      </div>

      {linkedDocId && (
        <div className="resume-linked-bar">
          <span>
            {tx('已关联知识库简历文档（仅含纯净 ```resume 格式）', 'Linked KB Resume Document (strict ```resume only)')}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            {onOpenKBDoc && (
              <button type="button" className="btn btn-sm" onClick={() => onOpenKBDoc(linkedDocId)}>
                {tx('在知识库打开', 'Open in KB')}
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={() => void handleSaveToKB(true)}>
              <FilePlus2 size={12} /> {tx('另存新简历', 'Save as New')}
            </button>
          </div>
        </div>
      )}

      {showKBPicker && (
        <div className="resume-kb-picker-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <strong style={{ fontSize: 13 }}>{tx('选择知识库中的简历文档', 'Select a Resume Document from Knowledge Base')}</strong>
            <button type="button" className="btn btn-sm" onClick={() => setShowKBPicker(false)}>
              {tx('关闭', 'Close')}
            </button>
          </div>
          {eligibleKBDocs.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{tx('知识库暂无可用文档', 'No eligible documents found')}</div>
          ) : (
            <div className="ref-picker-list">
              {eligibleKBDocs.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`ref-picker-chip ${linkedDocId === d.id ? 'is-selected' : ''}`}
                  onClick={() => void handleLoadKBDoc(d)}
                >
                  {d.title || d.path}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Split Area (Editor / Code + Live A4 Preview) */}
      <div className={`resume-wb-split ${mobilePane === 'preview' ? 'is-mobile-preview' : 'is-mobile-edit'}`}>
        <div className="resume-wb-left">
          {editorMode === 'form' ? (
            parsedForm.spec ? (
              <div className="resume-form-scroll">
                {/* Profile Card */}
                <div className="resume-form-card">
                  <div className="resume-form-card-head">
                    <strong>{tx('基础个人档案 (@profile)', 'Profile Details (@profile)')}</strong>
                  </div>
                  <div className="resume-profile-grid">
                    <label className="resume-field">
                      <span>{tx('姓名', 'Name')}</span>
                      <input
                        className="input"
                        value={parsedForm.spec.profile.name}
                        onChange={(e) =>
                          applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, name: e.target.value } }))
                        }
                      />
                    </label>
                    <label className="resume-field">
                      <span>{tx('求职意向 / 岗位', 'Target Role')}</span>
                      <input
                        className="input"
                        value={parsedForm.spec.profile.role}
                        onChange={(e) =>
                          applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, role: e.target.value } }))
                        }
                      />
                    </label>
                    <label className="resume-field">
                      <span>{tx('联系电话', 'Phone')}</span>
                      <input
                        className="input"
                        value={parsedForm.spec.profile.phone}
                        onChange={(e) =>
                          applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, phone: e.target.value } }))
                        }
                      />
                    </label>
                    <label className="resume-field">
                      <span>{tx('电子邮箱', 'Email')}</span>
                      <input
                        className="input"
                        value={parsedForm.spec.profile.email}
                        onChange={(e) =>
                          applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, email: e.target.value } }))
                        }
                      />
                    </label>
                    <label className="resume-field">
                      <span>{tx('所在城市', 'Location')}</span>
                      <input
                        className="input"
                        value={parsedForm.spec.profile.location}
                        onChange={(e) =>
                          applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, location: e.target.value } }))
                        }
                      />
                    </label>
                    <label className="resume-field">
                      <span>{tx('主页 / GitHub', 'Website')}</span>
                      <input
                        className="input"
                        value={parsedForm.spec.profile.website}
                        onChange={(e) =>
                          applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, website: e.target.value } }))
                        }
                      />
                    </label>
                  </div>
                  <label className="resume-field" style={{ marginTop: 6 }}>
                    <span>{tx('个人简介 / 优势综述', 'Summary')}</span>
                    <textarea
                      className="input"
                      rows={2}
                      value={parsedForm.spec.profile.summary}
                      onChange={(e) =>
                        applySpecUpdate((sp) => ({ ...sp, profile: { ...sp.profile, summary: e.target.value } }))
                      }
                    />
                  </label>
                </div>

                {/* Structural Blocks */}
                {parsedForm.spec.blocks.map((blk, idx) => renderBlockEditor(blk, [idx]))}

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      applySpecUpdate((sp) => ({
                        ...sp,
                        blocks: [
                          ...sp.blocks,
                          {
                            kind: 'table',
                            layout: 'table',
                            title: tx('自定义表格', 'Custom Table'),
                            cols: ['25%', '25%', '50%'],
                            border: 'solid',
                            rows: [
                              { is_header: true, cells: [{ text: tx('项目', 'Item') }, { text: tx('时间', 'Period') }, { text: tx('说明', 'Details') }] },
                              { cells: [{ text: tx('示例内容', 'Sample') }, { text: '2025' }, { text: tx('填写具体内容', 'Fill details') }] },
                            ],
                          },
                        ],
                      }))
                    }
                  >
                    <Plus size={12} /> {tx('新增表格模块', 'Add Table')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      applySpecUpdate((sp) => ({
                        ...sp,
                        blocks: [
                          ...sp.blocks,
                          {
                            kind: 'section',
                            layout: 'cards',
                            title: tx('经历 / 项目模块', 'Experience / Projects'),
                            items: [
                              {
                                title: tx('组织 / 项目名', 'Organization / Project'),
                                subtitle: tx('担任角色', 'Role'),
                                period: '2024 - 2025',
                                lines: ['- ' + tx('重点职责与量化产出', 'Achievements & impact')],
                              },
                            ],
                          },
                        ],
                      }))
                    }
                  >
                    <Plus size={12} /> {tx('新增经历模块', 'Add Section')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="resume-error-box">
                {parsedForm.error || tx('当前代码存在语法问题，请切换至「框架代码 (DSL)」修正', 'Syntax issue in DSL; switch to Framework DSL tab to fix')}
              </div>
            )
          ) : (
            <div className="resume-code-pane">
              <div className="resume-code-snippets">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    insertCodeSnippet(`@table title="自定义多栏表格" cols="20%,30%,20%,30%" border="solid"\n| {bold}字段A | 内容1 | {bold}字段B | 内容2 |\n| {bold}综合说明 | {colspan=3}支持跨列 {colspan=N} 与跨行 {rowspan=N} 合并 |\n@end`)
                  }
                >
                  + @table
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    insertCodeSnippet(`@split cols="34%,66%"\n@left\n@section title="左侧栏" layout="bullets"\n- 核心技能 A\n@end\n@right\n@section title="右侧栏" layout="cards"\n@item title="经历名称" subtitle="职位" period="2024 - 至今"\n- 核心成绩\n@end\n@end\n@end`)
                  }
                >
                  + @split
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    insertCodeSnippet(`@section title="能力指标网格" layout="grid" cols="50%,50%"\n@card title="高并发治理" tag="P99 < 15ms"\n主导网关核心链路优化与压测保障。\n@end\n@card title="AI 工程" tag="+3x 提效"\n落地智能体工具与工作流编排。\n@end\n@end`)
                  }
                >
                  + @grid
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShowSyntaxHelp((v) => !v)}
                >
                  {showSyntaxHelp ? tx('收起语法参考', 'Hide DSL Guide') : tx('DSL 语法参考', 'DSL Reference')}
                </button>
              </div>
              {showSyntaxHelp && (
                <div className="resume-dsl-guide mono">
                  <div>{tx('区块：@resume ... @end | @profile ... @end | @split cols="34%,66%" @left ... @right ... @end', 'Blocks: @resume/@profile/@split/@table/@section ... @end')}</div>
                  <div>{tx('表格修饰：{colspan=2} {rowspan=2} {align=center} {bold} {bg=#f1f5f9} {{profile.name}}', 'Cell modifiers: {colspan=2} {rowspan=2} {align=center} {bold} {bg=#hex} {{profile.field}}')}</div>
                </div>
              )}
              <textarea
                className="input mono resume-dsl-textarea"
                spellCheck={false}
                value={dslCode}
                onChange={(e) => setDslCode(e.target.value)}
                placeholder="@resume ..."
              />
            </div>
          )}
        </div>

        {/* Right Column: Live A4 Preview */}
        <div className="resume-wb-right">
          <div className="resume-preview-scroll">
            <ResumeRenderer spec={parsedPreview.spec} code={parsedPreview.error ? dslCode : undefined} />
          </div>
        </div>
      </div>
    </div>
  );
};
