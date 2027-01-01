import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatChinaTime } from '../utils/chinaTime';
import {
  all as mathAll,
  create as createMath,
  type MathJsInstance,
} from 'mathjs';
import {
  Atom,
  BookOpenCheck,
  Copy,
  Delete,
  Eraser,
  Grid3x3,
  ListChecks,
  PenTool,
  PlusCircle,
  RefreshCw,
  Settings,
  Sigma,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api';
import { IS_PORTABLE_EDITION, storagePrefix } from '../config/edition';
import { useI18n } from '../i18n';
import {
  ANGLE_ZH_LABELS,
  AngleUnit,
  CalcEvalOutput,
  CalcPlotHint,
  CalcSettings,
  CAS_OPERATORS,
  CODATA_CONSTANTS,
  DEFAULT_CALC_SETTINGS,
  evaluateUnifiedLocally,
  expressionToLatex,
  inferPlotHintFromExpr,
  MATRIX_OPERATORS,
  SCI_ZH_LABELS,
  splitTopLevelStatements,
  UNIT_GROUPS,
  UnitMode,
} from '../utils/calculatorUnified';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { MarkdownLatexView } from './MarkdownLatexView';

interface Props {
  ownerKey?: string;
  theme: 'dark' | 'light';
  hasActiveDoc?: boolean;
  onInsertToDoc?: (markdown: string) => void;
  onSendToAssistant?: (prompt: string) => void;
  onPlotInDiagram?: (engine: string, code: string, title?: string) => void;
  prefill?: Record<string, any>;
}

interface CalcHistoryEntry {
  id: string;
  input: string;
  targetUnit?: string;
  output: string;
  latex: string;
  plotHint?: CalcPlotHint;
  ts: string;
}

export const CalculatorWorkbenchPanel: React.FC<Props> = ({
  ownerKey = 'guest',
  theme,
  hasActiveDoc = false,
  onInsertToDoc,
  onSendToAssistant,
  onPlotInDiagram,
  prefill,
}) => {
  const { tx, lang } = useI18n();
  const dialog = useDialog();
  const exprRef = useRef<HTMLTextAreaElement>(null);
  const resultSectionRef = useRef<HTMLDivElement>(null);

  const settingsKey = storagePrefix(`logos_calc_settings_v2_${ownerKey}`);
  const [settings, setSettings] = useState<CalcSettings>(() => {
    try {
      const raw = localStorage.getItem(settingsKey);
      if (raw) {
        return { ...DEFAULT_CALC_SETTINGS, ...JSON.parse(raw) };
      }
    } catch {}
    return DEFAULT_CALC_SETTINGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(settingsKey, JSON.stringify(settings));
    } catch {}
  }, [settingsKey, settings]);

  const updateSetting = <K extends keyof CalcSettings>(key: K, val: CalcSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: val }));
  };

  // Math.js instance configured cleanly per precision settings
  const mathEngine: MathJsInstance = useMemo(
    () =>
      createMath(mathAll, {
        number: settings.bigNumberMode ? 'BigNumber' : 'number',
        precision: settings.precisionDigits,
      }),
    [settings.bigNumberMode, settings.precisionDigits],
  );

  // Persistent History
  const histKey = storagePrefix(`logos_calc_history_v2_${ownerKey}`);
  const [history, setHistory] = useState<CalcHistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(histKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const pushHistory = (entry: Omit<CalcHistoryEntry, 'id' | 'ts'>) => {
    const full: CalcHistoryEntry = {
      ...entry,
      id: `ch_${Date.now().toString(36)}`,
      ts: formatChinaTime(),
    };
    setHistory((prev) => {
      const next = [full, ...prev].slice(0, 60);
      try {
        localStorage.setItem(histKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Unified Expression State
  const [expr, setExpr] = useState('sin(pi/4)^2 + sqrt(169) / log10(1000)');
  const [targetUnit, setTargetUnit] = useState('');
  const [calcOut, setCalcOut] = useState<CalcEvalOutput | null>(null);
  const [calcErr, setCalcErr] = useState('');
  const [calcBusy, setCalcBusy] = useState(false);
  const [memoryVal, setMemoryVal] = useState('0');
  const [scope, setScope] = useState<Record<string, any>>({});
  const [inlinePlot, setInlinePlot] = useState<CalcPlotHint | null>(null);

  // Popover / Modal states (NOT tabs/pages — clean overlay helpers inside single calculator)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activePopover, setActivePopover] = useState<null | 'units' | 'matrix' | 'templates'>(null);
  const [matRows, setMatRows] = useState(3);
  const [matCols, setMatCols] = useState(3);
  const [matGrid, setMatGrid] = useState<string[][]>([
    ['4', '1', '0'],
    ['1', '4', '1'],
    ['0', '1', '4'],
  ]);
  const [matFunc, setMatFunc] = useState('det');

  useEffect(() => {
    if (prefill?.expr) {
      setExpr(String(prefill.expr));
    }
    if (prefill?.target_unit) {
      setTargetUnit(String(prefill.target_unit));
    }
  }, [prefill?.expr, prefill?.target_unit]);

  // Real-time LaTeX preview of current mathematical formula
  const livePreviewLatex = useMemo(
    () => expressionToLatex(expr, mathEngine, targetUnit),
    [expr, mathEngine, targetUnit],
  );

  const insertAtCursor = (snippet: string, replaceWhole = false) => {
    if (replaceWhole) {
      setExpr(snippet);
      requestAnimationFrame(() => exprRef.current?.focus());
      return;
    }
    const el = exprRef.current;
    if (!el) {
      setExpr((prev) => `${prev}${snippet}`);
      return;
    }
    const s = el.selectionStart ?? expr.length;
    const e = el.selectionEnd ?? expr.length;
    const next = `${expr.slice(0, s)}${snippet}${expr.slice(e)}`;
    setExpr(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = s + snippet.length;
      try {
        el.setSelectionRange(pos, pos);
      } catch {}
    });
  };

  const evaluateUnified = async (overrideExpr?: string, overrideTargetUnit?: string) => {
    const raw = (overrideExpr ?? expr).trim();
    const tgt = (overrideTargetUnit ?? targetUnit).trim();
    if (!raw) return;

    setCalcErr('');
    setCalcBusy(true);
    try {
      const stmts = splitTopLevelStatements(raw);
      const hasMultiAssign = stmts.length > 1 || /^\s*[A-Za-z_][A-Za-z0-9_]*\s*=(?!=)/.test(raw);

      // Prefer online SymPy backend when available for exact symbolic CAS, matrix proofs, physical constants/units, and rich steps
      if (!IS_PORTABLE_EDITION && !hasMultiAssign) {
        try {
          const srv = await api.evaluateCalculator({
            op: 'eval',
            expr: raw,
            variable: 'x',
            precision: settings.precisionDigits,
            angle_unit: settings.angleUnit,
            target_unit: tgt,
            unit_mode: settings.unitMode,
            show_steps: settings.showSteps,
          });
          if (srv && srv.result !== undefined) {
            const pHint = srv.plot_hint || inferPlotHintFromExpr(raw);
            const out: CalcEvalOutput = {
              result: String(srv.result),
              latex: String(srv.latex || srv.result),
              numeric: srv.numeric ? String(srv.numeric) : undefined,
              unit: srv.unit ? String(srv.unit) : undefined,
              engine: String(srv.engine || 'sympy'),
              steps: Array.isArray(srv.steps) ? srv.steps : undefined,
              plotHint: pHint,
            };
            setCalcOut(out);
            setInlinePlot(settings.autoPlotPreview && pHint ? pHint : null);
            pushHistory({
              input: raw,
              targetUnit: tgt || undefined,
              output: out.result,
              latex: out.latex,
              plotHint: pHint,
            });
            return;
          }
        } catch {
          // Graceful fallback directly to unified local engine (mathjs + nerdamer + Gaussian solver)
        }
      }

      const localRes = evaluateUnifiedLocally(raw, mathEngine, settings, tgt, scope);
      setScope(localRes.nextScope);
      setCalcOut(localRes.output);
      const pHint = localRes.output.plotHint || inferPlotHintFromExpr(raw);
      setInlinePlot(settings.autoPlotPreview && pHint ? pHint : null);
      pushHistory({
        input: raw,
        targetUnit: tgt || undefined,
        output: localRes.output.result,
        latex: localRes.output.latex,
        plotHint: pHint,
      });
    } catch (e: any) {
      const pHint = inferPlotHintFromExpr(raw);
      if (pHint) {
        setInlinePlot(pHint);
        setCalcOut({
          result: pHint.title,
          latex: expressionToLatex(raw, mathEngine, tgt),
          engine: 'plot-preview',
          plotHint: pHint,
        });
        setCalcErr('');
        return;
      }
      setCalcErr(e?.message || tx('计算表达式解析失败，请检查语法', 'Evaluation failed'));
    } finally {
      setCalcBusy(false);
      requestAnimationFrame(() => {
        resultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  };

  const sendPlotHint = (hint: CalcPlotHint) => {
    if (onPlotInDiagram) {
      onPlotInDiagram(hint.engine, hint.code, hint.title);
      dialog.toast(tx(`已发送至科学绘图 (${hint.engine})`, `Sent to Diagrams (${hint.engine})`), 'success');
    }
  };

  const resizeMatrixGrid = (nextR: number, nextC: number) => {
    const r = Math.max(1, Math.min(12, Math.round(nextR) || 1));
    const c = Math.max(1, Math.min(12, Math.round(nextC) || 1));
    setMatRows(r);
    setMatCols(c);
    if (r !== c && ['det', 'inv', 'trace', 'eigen'].includes(matFunc)) {
      setMatFunc('rref');
    }
    setMatGrid((prev) =>
      Array.from({ length: r }, (_, ri) =>
        Array.from({ length: c }, (_, ci) => prev[ri]?.[ci] ?? (ri === ci ? '1' : '0')),
      ),
    );
  };

  const buildMatrixFormulaString = (wrapOp?: string) => {
    const matLiteral =
      '[' +
      matGrid
        .map((row) => '[' + row.map((cell) => (cell.trim() === '' ? '0' : cell.trim())).join(',') + ']')
        .join(',') +
      ']';
    return wrapOp ? `${wrapOp}(${matLiteral})` : matLiteral;
  };

  const keypadButtons = [
    ['(', ')', '^', 'sqrt(', 'pi', 'e'],
    ['sin(', 'cos(', 'tan(', 'ln(', 'log10(', '!'],
    ['7', '8', '9', '/', 'x', 'y'],
    ['4', '5', '6', '*', 'abs(', '->'],
    ['1', '2', '3', '-', 'ans', 'i'],
    ['0', '.', '%', '+', ',', '='],
  ];

  const showZh = settings.showZhLabels;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: 16 }}>
      {/* Top Unified Control Bar (Headerless, NO tabs/pagination) */}
      <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {/* RAD / DEG / GRAD with optional Chinese Labels */}
          <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
            {(['rad', 'deg', 'grad'] as AngleUnit[]).map((u) => {
              const zhLbl = ANGLE_ZH_LABELS[u];
              const active = settings.angleUnit === u;
              return (
                <button
                  key={u}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                  title={`${u.toUpperCase()} · ${zhLbl}`}
                  style={{
                    minHeight: showZh ? 36 : 30,
                    padding: showZh ? '3px 9px' : '0 9px',
                    display: 'inline-flex',
                    flexDirection: showZh ? 'column' : 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 1,
                    lineHeight: 1.15,
                  }}
                  onClick={() => updateSetting('angleUnit', u)}
                >
                  <span className="mono" style={{ fontWeight: 700, fontSize: 12 }}>{u.toUpperCase()}</span>
                  {showZh && (
                    <span style={{ fontSize: 9.5, opacity: active ? 0.92 : 0.72 }}>{zhLbl}</span>
                  )}
                </button>
              );
            })}

            {/* Memory quick controls */}
            <div style={{ display: 'inline-flex', gap: 4, marginLeft: 4 }}>
              <button type="button" className="btn btn-sm" onClick={() => setMemoryVal('0')} title={tx('清除记忆 M', 'Memory Clear')}>MC</button>
              <button type="button" className="btn btn-sm" onClick={() => insertAtCursor(memoryVal)} title={tx(`读取记忆 (${memoryVal})`, `Recall (${memoryVal})`)}>MR</button>
              <button
                type="button"
                className="btn btn-sm"
                title={tx('累加当前结果到记忆 M+', 'Add result to M')}
                onClick={() => {
                  if (calcOut?.numeric || calcOut?.result) {
                    try {
                      const cand = calcOut.numeric || calcOut.result.split(' ')[0];
                      setMemoryVal(String(mathEngine.evaluate(`(${memoryVal}) + (${cand})`)));
                      dialog.toast(tx('已累加到记忆 M', 'Added to Memory'), 'info');
                    } catch {}
                  }
                }}
              >
                M+
              </button>
            </div>
          </div>

          {/* Right controls: Target Output Unit + Popovers + Settings + Ask AI */}
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginLeft: 'auto' }}>
            <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
              <input
                className="input mono"
                value={targetUnit}
                onChange={(e) => setTargetUnit(e.target.value)}
                placeholder={tx('结果单位 (自动常用 / 如 m/s, kWh, hex)', 'Target unit (auto / e.g. m/s, hex)')}
                style={{ width: 205, maxWidth: '58vw', paddingRight: targetUnit ? 24 : 8, fontSize: 12, height: 30 }}
                aria-label={tx('指定结果输出单位', 'Target output unit')}
              />
              {targetUnit && (
                <button
                  type="button"
                  onClick={() => setTargetUnit('')}
                  title={tx('恢复默认常用单位自动输出', 'Reset to auto common unit')}
                  style={{
                    position: 'absolute',
                    right: 4,
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: 2,
                    display: 'inline-flex',
                  }}
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <button
              type="button"
              className={`btn btn-sm ${activePopover === 'units' ? 'btn-primary' : ''}`}
              onClick={() => setActivePopover((p) => (p === 'units' ? null : 'units'))}
              title={tx('插入物理常数或物理单位', 'Insert CODATA constants or units')}
            >
              <Atom size={13} /> {tx('常数/单位', 'Units & Consts')}
            </button>

            <button
              type="button"
              className={`btn btn-sm ${activePopover === 'matrix' ? 'btn-primary' : ''}`}
              onClick={() => setActivePopover((p) => (p === 'matrix' ? null : 'matrix'))}
              title={tx('可视化构建矩阵并插入公式', 'Build matrix expression')}
            >
              <Grid3x3 size={13} /> {tx('矩阵输入', 'Matrix')}
            </button>

            <button
              type="button"
              className={`btn btn-sm ${activePopover === 'templates' ? 'btn-primary' : ''}`}
              onClick={() => setActivePopover((p) => (p === 'templates' ? null : 'templates'))}
              title={tx('统计回归与金融复利快捷模板', 'Stats & Finance templates')}
            >
              <Sigma size={13} /> {tx('统计/金融', 'Stats/Fin')}
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setSettingsOpen(true)}
              title={tx('计算器设置（中文标识、分步计算过程、精度与单位）', 'Calculator Settings')}
            >
              <Settings size={13} /> {tx('设置', 'Settings')}
            </button>

            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                onSendToAssistant?.(
                  tx(
                    `请使用科学计算器工具帮我高精度计算并给出完整推导${expr ? `：${expr}` : ''}`,
                    `Use calculator tools to compute & derive${expr ? `: ${expr}` : ''}`,
                  ),
                )
              }
            >
              <Sparkles size={13} /> {tx('助手协同', 'Ask AI')}
            </button>
          </div>
        </div>

        {/* Inline Helper Drawers (Lightweight popovers for Units/Constants, Matrix Builder, Stats/Finance Templates) */}
        {activePopover === 'units' && (
          <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 12.5 }}>{tx('CODATA 物理常数（可直接输入字母/简写指代）与单位', 'CODATA Constants & Physical Units')}</strong>
              <button type="button" className="btn btn-sm btn-icon" onClick={() => setActivePopover(null)} aria-label={tx('关闭', 'Close')}>
                <X size={13} />
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {CODATA_CONSTANTS.map((c) => (
                <button
                  key={c.sym}
                  type="button"
                  className="btn btn-sm"
                  style={{ height: 'auto', padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  title={`${lang === 'en' ? c.nameEn : c.nameZh} = ${c.value} ${c.unit}`}
                  onClick={() => insertAtCursor(c.sym)}
                >
                  <strong className="mono">{c.sym}</strong>
                  {showZh && <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{c.nameZh}</span>}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {Object.entries(UNIT_GROUPS).map(([gk, g]) => (
                <div key={gk} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', minWidth: 64 }}>
                    {lang === 'en' ? g.labelEn : g.labelZh}
                  </span>
                  {g.units.map((u) => (
                    <button
                      key={u}
                      type="button"
                      className="btn btn-sm mono"
                      style={{ padding: '2px 7px', fontSize: 11.5 }}
                      onClick={() => insertAtCursor(` ${u}`)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setTargetUnit(u);
                        dialog.toast(tx(`已设置输出单位: ${u}`, `Target unit set: ${u}`), 'info');
                      }}
                      title={tx('左键插入表达式 · 右键设为目标输出单位', 'Click to insert · Right-click to set target unit')}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {activePopover === 'matrix' && (
          <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 12.5 }}>{tx('矩阵快捷输入', 'Matrix Builder')}</strong>
                {[
                  [2, 2],
                  [3, 3],
                  [4, 4],
                  [2, 3],
                  [3, 4],
                ].map(([r, c]) => (
                  <button
                    key={`${r}x${c}`}
                    type="button"
                    className={`btn btn-sm ${matRows === r && matCols === c ? 'btn-primary' : ''}`}
                    onClick={() => resizeMatrixGrid(r, c)}
                  >
                    {r}×{c}
                  </button>
                ))}
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 6px', borderRadius: 8, background: 'var(--bg-panel)', border: '1px solid var(--border)' }}>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tx('行', 'R')}</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '0 6px', height: 24, minWidth: 24 }}
                    onClick={() => resizeMatrixGrid(matRows - 1, matCols)}
                    aria-label={tx('减少行数', 'Decrease rows')}
                  >
                    −
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={12}
                    className="input mono"
                    style={{ width: 44, height: 24, padding: '0 4px', textAlign: 'center', fontSize: 12 }}
                    value={matRows}
                    aria-label={tx('自定义矩阵行数', 'Custom matrix rows')}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!Number.isNaN(val)) resizeMatrixGrid(val, matCols);
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '0 6px', height: 24, minWidth: 24 }}
                    onClick={() => resizeMatrixGrid(matRows + 1, matCols)}
                    aria-label={tx('增加行数', 'Increase rows')}
                  >
                    +
                  </button>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', padding: '0 2px' }}>×</span>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tx('列', 'C')}</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '0 6px', height: 24, minWidth: 24 }}
                    onClick={() => resizeMatrixGrid(matRows, matCols - 1)}
                    aria-label={tx('减少列数', 'Decrease columns')}
                  >
                    −
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={12}
                    className="input mono"
                    style={{ width: 44, height: 24, padding: '0 4px', textAlign: 'center', fontSize: 12 }}
                    value={matCols}
                    aria-label={tx('自定义矩阵列数', 'Custom matrix columns')}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!Number.isNaN(val)) resizeMatrixGrid(matRows, val);
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '0 6px', height: 24, minWidth: 24 }}
                    onClick={() => resizeMatrixGrid(matRows, matCols + 1)}
                    aria-label={tx('增加列数', 'Increase columns')}
                  >
                    +
                  </button>
                </div>
                <CustomSelect
                  className="select"
                  style={{ width: 145, height: 28, fontSize: 12 }}
                  sheetTitle={tx('矩阵运算', 'Matrix Op')}
                  value={matFunc}
                  onChange={(e) => setMatFunc(e.target.value)}
                >
                  <option value="">{tx('仅插矩阵 [[...]]', 'Raw Matrix [[...]]')}</option>
                  {MATRIX_OPERATORS.filter((o) => o.id !== 'linsolve').map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.id}{showZh ? ` · ${op.zh}` : ''}
                    </option>
                  ))}
                </CustomSelect>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    insertAtCursor(buildMatrixFormulaString(matFunc || undefined));
                    setActivePopover(null);
                  }}
                >
                  {tx('写入输入框', 'Insert')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    const defaultOp = matRows === matCols ? 'det' : 'rref';
                    const formula = buildMatrixFormulaString(matFunc || defaultOp);
                    setExpr(formula);
                    setActivePopover(null);
                    void evaluateUnified(formula);
                  }}
                >
                  {tx('直接计算', 'Compute')}
                </button>
                <button type="button" className="btn btn-sm btn-icon" onClick={() => setActivePopover(null)} aria-label={tx('关闭', 'Close')}>
                  <X size={13} />
                </button>
              </div>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {tx(`当前维度：${matRows} × ${matCols}`, `Dimensions: ${matRows} × ${matCols}`)}
              {matRows !== matCols
                ? tx('（非方阵支持 transpose / rank / rref / lu / qr）', ' (Rectangular supports transpose/rank/rref/lu/qr)')
                : ''}
            </div>
            <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${matCols}, minmax(48px, 1fr))`, gap: 5, width: matCols > 5 ? 'max-content' : '100%', maxWidth: matCols > 5 ? 'none' : 520 }}>
                {matGrid.map((row, ri) =>
                  row.map((val, ci) => (
                    <input
                      key={`${ri}-${ci}`}
                      className="input mono"
                      style={{ textAlign: 'center', padding: '4px 6px', fontSize: 12.5, minWidth: 48 }}
                      value={val}
                      onChange={(e) => {
                        const v = e.target.value;
                        setMatGrid((prev) =>
                          prev.map((pr, rIdx) => (rIdx === ri ? pr.map((pc, cIdx) => (cIdx === ci ? v : pc)) : pr)),
                        );
                      }}
                    />
                  )),
                )}
              </div>
            </div>
          </div>
        )}

        {activePopover === 'templates' && (
          <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 12.5 }}>{tx('统一语法示例模板（统计 / 线性回归 / 金融 / 物理单位 / CAS）', 'Unified Formula Templates')}</strong>
              <button type="button" className="btn btn-sm btn-icon" onClick={() => setActivePopover(null)} aria-label={tx('关闭', 'Close')}>
                <X size={13} />
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { lbl: tx('线性回归拟合', 'Linear Regression'), val: 'linreg([1,2,3,4,5], [2.1,4.0,5.9,8.2,10.1])' },
                { lbl: tx('样本统计分布', 'Sample Stats'), val: 'stats([12, 15, 18, 22, 25, 28, 30])' },
                { lbl: tx('复利终值 FV', 'Compound FV'), val: 'fv(100000, 4.5%, 10, 12)' },
                { lbl: tx('等额本息月供 EMI', 'Monthly EMI'), val: 'emi(500000, 3.8%, 20)' },
                { lbl: tx('电子质能 E=mₑc²', 'Physics m_e*c^2'), val: 'm_e * c^2 -> MeV' },
                { lbl: tx('速度换算 km/h→m/s', 'Speed Unit'), val: '120 km/h -> m/s' },
                { lbl: tx('进制转换 Hex', 'Base-16 Hex'), val: '255 -> hex' },
              ].map((tpl) => (
                <button
                  key={tpl.lbl}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setExpr(tpl.val);
                    setActivePopover(null);
                    void evaluateUnified(tpl.val, '');
                  }}
                >
                  {tpl.lbl}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main Unified Workspace: Responsive 2-col Desktop / 1-col Mobile */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))',
          gap: 12,
          alignItems: 'start',
        }}
      >
        {/* Left: Input + Live LaTeX + CAS/Matrix Operator Strips + Results + Step-by-Step + Keypad */}
        <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Unified Calculus / CAS & Matrix Symbol Operator Bar */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
              {CAS_OPERATORS.map((op) => (
                <button
                  key={op.id}
                  type="button"
                  className="btn btn-sm"
                  title={`${op.hint} · ${op.zh}`}
                  style={{
                    minHeight: showZh ? 36 : 26,
                    padding: showZh ? '2px 7px' : '2px 8px',
                    display: 'inline-flex',
                    flexDirection: showZh ? 'column' : 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 1,
                    fontSize: 11.5,
                  }}
                  onClick={() => insertAtCursor(op.insert, true)}
                >
                  <span className="mono" style={{ fontWeight: 600 }}>{op.sym}</span>
                  {showZh && <span style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{op.zh}</span>}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
              {MATRIX_OPERATORS.map((op) => (
                <button
                  key={op.id}
                  type="button"
                  className="btn btn-sm"
                  title={`${op.hint} · ${op.zh}`}
                  style={{
                    minHeight: showZh ? 36 : 26,
                    padding: showZh ? '2px 7px' : '2px 8px',
                    display: 'inline-flex',
                    flexDirection: showZh ? 'column' : 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 1,
                    fontSize: 11.5,
                  }}
                  onClick={() => insertAtCursor(op.insert, true)}
                >
                  <span className="mono" style={{ fontWeight: 600 }}>{op.sym}</span>
                  {showZh && <span style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{op.zh}</span>}
                </button>
              ))}
            </div>
          </div>

          {/* Live LaTeX Mathematical Formula Display */}
          {livePreviewLatex && (
            <div
              style={{
                padding: '6px 10px',
                borderRadius: 10,
                background: 'var(--bg)',
                border: '1px solid var(--border)',
                minHeight: 40,
                overflowX: 'auto',
              }}
            >
              <MarkdownLatexView content={`$$${livePreviewLatex}$$`} theme={theme} />
            </div>
          )}

          {/* Main Input Box */}
          <textarea
            ref={exprRef}
            className="textarea mono"
            rows={3}
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void evaluateUnified();
              }
            }}
            placeholder={tx(
              '统一输入算式、物理单位与常数（如 120 km/h -> m/s、m_e*c^2）、微积分（integrate(x^2*sin(x), x)）、矩阵（rank([[1,2],[2,4]])）或函数图像（sin(x)*exp(-0.15*x)）',
              'Enter math, units/constants, CAS calculus, matrices, stats, finance, or f(x)...',
            )}
            style={{ width: '100%', fontSize: 13.5 }}
          />

          {/* 6-Column Keypad */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6 }}>
            {keypadButtons.flat().map((key) => {
              const zhSub = showZh ? SCI_ZH_LABELS[key] : '';
              return (
                <button
                  key={key}
                  type="button"
                  className={`btn btn-sm mono ${key === '=' ? 'btn-primary' : ''}`}
                  title={zhSub ? `${key} · ${zhSub}` : key}
                  style={{
                    minHeight: showZh ? 44 : 34,
                    height: 'auto',
                    padding: showZh && zhSub ? '3px 2px' : '0 4px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 1,
                    minWidth: 0,
                    overflow: 'hidden',
                  }}
                  onClick={() => {
                    if (key === '=') {
                      void evaluateUnified();
                    } else {
                      insertAtCursor(key);
                    }
                  }}
                >
                  <span
                    style={{
                      fontSize: showZh && zhSub ? 11.5 : 13,
                      lineHeight: 1.15,
                      maxWidth: '100%',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {key}
                  </span>
                  {zhSub && (
                    <span
                      style={{
                        fontSize: 9.5,
                        lineHeight: 1.1,
                        fontFamily: 'var(--font-sans, sans-serif)',
                        color: key === '=' ? 'rgba(255,255,255,0.88)' : 'var(--text-muted)',
                        maxWidth: '100%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {zhSub}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: 6, justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={() => setExpr((p) => p.slice(0, -1))}>
                <Delete size={13} /> {tx('退格', 'Backspace')}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setExpr('');
                  setTargetUnit('');
                  setCalcOut(null);
                  setCalcErr('');
                  setInlinePlot(null);
                }}
              >
                <Eraser size={13} /> {tx('清空', 'Clear')}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const ex = 'sin(x) * exp(-0.15 * x)';
                  setExpr(ex);
                  setInlinePlot(inferPlotHintFromExpr(ex) || null);
                }}
              >
                {tx('示例函数', 'Example f(x)')}
              </button>
            </div>
            <button type="button" className="btn btn-sm btn-primary" disabled={calcBusy} onClick={() => void evaluateUnified()}>
              {calcBusy ? <RefreshCw size={13} className="spin" /> : null}
              {calcBusy ? tx('计算中…', 'Evaluating…') : tx('= 计算执行', '= Evaluate')}
            </button>
          </div>
        </div>

        {/* Right: Plot Linkage Preview + LaTeX History */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {inlinePlot && (
            <div className="msg-bubble" style={{ alignSelf: 'stretch' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 12.5 }}>{tx('科学绘图预览联动', 'Plot Linkage Preview')}</strong>
                {onPlotInDiagram && (
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => sendPlotHint(inlinePlot)}>
                    <PenTool size={12} /> {tx('转到科学绘图', 'Open in Diagrams')}
                  </button>
                )}
              </div>
              <MarkdownLatexView content={`\`\`\`${inlinePlot.engine}\n${inlinePlot.code}\n\`\`\``} theme={theme} />
            </div>
          )}

          <div className="msg-bubble" style={{ alignSelf: 'stretch', flex: 1, minHeight: 220 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 13 }}>{tx('计算记录', 'History')}</strong>
              {history.length > 0 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setHistory([]);
                    try { localStorage.removeItem(histKey); } catch {}
                  }}
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-faint)', textAlign: 'center', padding: 20 }}>
                {tx('计算结果将以 LaTeX 记录于此，点击可快速回填', 'LaTeX calculation history appears here')}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 420, overflowY: 'auto' }}>
                {history.map((h) => (
                  <div
                    key={h.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setExpr(h.input);
                      setTargetUnit(h.targetUnit || '');
                    }}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 8,
                      background: 'var(--bg)',
                      border: '1px solid var(--border)',
                      cursor: 'pointer',
                      fontSize: 12,
                    }}
                  >
                    <div className="mono" style={{ color: 'var(--text-muted)', wordBreak: 'break-all', fontSize: 11.5 }}>
                      {h.input}{h.targetUnit ? ` -> ${h.targetUnit}` : ''}
                    </div>
                    <div style={{ marginTop: 4, overflowX: 'auto' }}>
                      <MarkdownLatexView content={`$$${h.latex || h.output}$$`} theme={theme} />
                    </div>
                    {h.plotHint && onPlotInDiagram && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ marginTop: 4, padding: '1px 6px', fontSize: 11 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          sendPlotHint(h.plotHint!);
                        }}
                      >
                        <PenTool size={10} /> {tx('绘图', 'Plot')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Unified Output Section: Step-by-Step Derivation & Calculation Result */}
      <div ref={resultSectionRef} className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {calcErr && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{calcErr}</div>}

        {calcOut ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <strong style={{ fontSize: 13 }}>{tx('计算结果与过程', 'Result & Derivation')}</strong>
                <span className="badge badge-ok">{calcOut.engine}</span>
                {settings.showSteps && (
                  <span className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <ListChecks size={11} /> {tx('分步计算已开启', 'Steps ON')}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    void navigator.clipboard?.writeText(calcOut.latex ? `$$${calcOut.latex}$$` : calcOut.result);
                    dialog.toast(tx('已复制 LaTeX 结果', 'Copied LaTeX result'), 'success');
                  }}
                >
                  <Copy size={12} /> {tx('复制 LaTeX', 'Copy LaTeX')}
                </button>
                {hasActiveDoc && onInsertToDoc && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      const stepsMd =
                        settings.showSteps && calcOut.steps?.length
                          ? calcOut.steps.map((s, idx) => `${idx + 1}. **${s.title}**\n\n$$${s.latex}$$`).join('\n\n')
                          : `$$${calcOut.latex || calcOut.result}$$`;
                      onInsertToDoc(`\n\n${stepsMd}\n`);
                    }}
                  >
                    <PlusCircle size={12} /> {tx('插入文档', 'Insert')}
                  </button>
                )}
                {onPlotInDiagram && (calcOut.plotHint || /\bx\b/.test(expr)) && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      const h = calcOut.plotHint || inferPlotHintFromExpr(expr);
                      if (h) sendPlotHint(h);
                    }}
                  >
                    <PenTool size={12} /> {tx('发送绘图', 'Plot')}
                  </button>
                )}
              </div>
            </div>

            {/* Step-by-Step Detailed Calculation Process (when enabled in Settings) */}
            {settings.showSteps && calcOut.steps && calcOut.steps.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 10px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <BookOpenCheck size={13} /> {tx('分步计算过程', 'Step-by-Step Derivation')}
                </div>
                {calcOut.steps.map((st, idx) => (
                  <div
                    key={`${idx}-${st.title}`}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 6,
                      background: 'var(--bg-panel)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>
                      {tx(`步骤 ${idx + 1}：${st.title}`, `Step ${idx + 1}: ${st.title}`)}
                    </div>
                    <div style={{ overflowX: 'auto' }}>
                      <MarkdownLatexView content={`$$${st.latex}$$`} theme={theme} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Final Highlighted LaTeX Result */}
            <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--accent-dim)' }}>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>
                {tx('计算结果', 'Final Result')}
              </div>
              <div style={{ overflowX: 'auto' }}>
                <MarkdownLatexView content={`$$${calcOut.latex || calcOut.result}$$`} theme={theme} />
              </div>
              {calcOut.numeric && calcOut.numeric !== calcOut.result && (
                <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', wordBreak: 'break-all', marginTop: 4 }}>
                  ≈ {calcOut.numeric}{calcOut.unit ? ` ${calcOut.unit}` : ''}
                </div>
              )}
            </div>
          </>
        ) : !calcErr ? (
          <div style={{ fontSize: 12, color: 'var(--text-faint)', textAlign: 'center', padding: '6px 8px' }}>
            {tx('计算结果与分步计算过程将在点击「= 计算执行」后显示于此处（底部输出区）', 'Calculation result and step-by-step derivation will appear at the bottom here after evaluation')}
          </div>
        ) : null}
      </div>

      {/* Calculator Settings Modal */}
      {settingsOpen && (
        <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <div className="modal-card" style={{ width: 'min(480px, 94vw)' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Settings size={16} color="var(--accent)" />
                <strong style={{ fontSize: 14.5 }}>{tx('科学计算器设置', 'Calculator Settings')}</strong>
              </div>
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setSettingsOpen(false)}
                title={tx('关闭', 'Close')}
                aria-label={tx('关闭', 'Close')}
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, cursor: 'pointer' }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{tx('显示中文标识', 'Show Chinese Annotations')}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {tx('为 RAD/DEG/GRAD、微积分算符、矩阵算符及按键标注中文名称（默认关闭）', 'Display Chinese sub-labels on angle modes, CAS/matrix ops, and keys')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.showZhLabels}
                  onChange={(e) => updateSetting('showZhLabels', e.target.checked)}
                />
              </label>

              <label style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, cursor: 'pointer' }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{tx('显示计算过程', 'Show Step-by-Step Process')}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {tx('勾选后，每次计算将分步展示详细推导步骤与 LaTeX 公式（默认不勾选）', 'Display detailed step-by-step LaTeX derivations instead of final answer only')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.showSteps}
                  onChange={(e) => updateSetting('showSteps', e.target.checked)}
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                    {tx('默认角度单位', 'Default Angle Unit')}
                  </label>
                  <CustomSelect
                    className="select"
                    sheetTitle={tx('默认角度单位', 'Angle Unit')}
                    value={settings.angleUnit}
                    onChange={(e) => updateSetting('angleUnit', e.target.value as AngleUnit)}
                  >
                    <option value="rad">RAD · {tx('弧度', 'Radian')}</option>
                    <option value="deg">DEG · {tx('角度', 'Degree')}</option>
                    <option value="grad">GRAD · {tx('百分度', 'Gradian')}</option>
                  </CustomSelect>
                </div>

                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                    {tx('物理单位输出策略', 'Unit Output Mode')}
                  </label>
                  <CustomSelect
                    className="select"
                    sheetTitle={tx('单位输出策略', 'Unit Output')}
                    value={settings.unitMode}
                    onChange={(e) => updateSetting('unitMode', e.target.value as UnitMode)}
                  >
                    <option value="common">{tx('常用单位自动（推荐）', 'Common Units Auto')}</option>
                    <option value="si">{tx('国际标准单位 (SI)', 'SI Base Units')}</option>
                    <option value="raw">{tx('保持原始表达式单位', 'Raw Input Units')}</option>
                  </CustomSelect>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, alignItems: 'center' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={settings.bigNumberMode}
                    onChange={(e) => updateSetting('bigNumberMode', e.target.checked)}
                  />
                  <span>{tx('BigNumber 高精度小数', 'BigNumber Precision')}</span>
                </label>

                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                    {tx('有效计算精度位数', 'Precision Digits')}
                  </label>
                  <CustomSelect
                    className="select"
                    sheetTitle={tx('有效位数', 'Precision')}
                    value={String(settings.precisionDigits)}
                    onChange={(e) => updateSetting('precisionDigits', Number(e.target.value) || 32)}
                  >
                    <option value="12">12 {tx('位', 'digits')}</option>
                    <option value="20">20 {tx('位', 'digits')}</option>
                    <option value="32">32 {tx('位', 'digits')}</option>
                    <option value="64">64 {tx('位', 'digits')}</option>
                  </CustomSelect>
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, cursor: 'pointer' }}>
                <span style={{ fontSize: 12.5 }}>{tx('自动联动生成科学绘图预览', 'Auto-show plot linkage preview')}</span>
                <input
                  type="checkbox"
                  checked={settings.autoPlotPreview}
                  onChange={(e) => updateSetting('autoPlotPreview', e.target.checked)}
                />
              </label>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setHistory([]);
                    try { localStorage.removeItem(histKey); } catch {}
                    dialog.toast(tx('已清空计算历史记录', 'Calculator history cleared'), 'info');
                  }}
                >
                  <Trash2 size={13} /> {tx('清空计算记录', 'Clear History')}
                </button>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => setSettingsOpen(false)}>
                  {tx('完成', 'Done')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
