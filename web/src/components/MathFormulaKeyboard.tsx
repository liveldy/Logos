import React, { useEffect, useState } from 'react';
import { Check, CornerDownLeft, Delete, Keyboard, Send, X } from 'lucide-react';
import { useI18n } from '../i18n';

export type MathImeTab = 'basic' | 'template' | 'func' | 'symbol' | 'alpha';
export type MathOutputMode = 'latex' | 'unicode';

export interface MathKeyItem {
  label: string;
  hint?: string;
  latex?: string;
  unicode?: string;
  /** Cursor offset from end of inserted text when selection is collapsed (e.g. -1 lands inside `{}`). */
  caretBack?: number;
  /** Optional wrapper around selected text: wrapPrefix + selected + wrapSuffix (caret sits inside if empty). */
  wrapPrefix?: string;
  wrapSuffix?: string;
  wrapCaretBackIfEmpty?: number;
  title?: string;
  accent?: boolean;
}

export interface MathFormulaKeyboardProps {
  open: boolean;
  value: string;
  onChange: (nextVal: string) => void;
  targetRef?: React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  targetElement?: HTMLInputElement | HTMLTextAreaElement | null;
  defaultTab?: MathImeTab;
  defaultOutputMode?: MathOutputMode;
  allowMultiline?: boolean;
  suppressSystemKeyboard?: boolean;
  onToggleSuppressSystemKeyboard?: () => void;
  onClose?: () => void;
  onSubmit?: () => void;
  submitLabel?: string;
  compact?: boolean;
  title?: string;
  hideHeader?: boolean;
  onDirectInsert?: (text: string, caretBack?: number) => void;
  onDirectBackspace?: () => void;
}

const BASIC_KEYS: readonly MathKeyItem[] = [
  { label: '7' }, { label: '8' }, { label: '9' }, { label: '+' }, { label: '-' }, { label: '*' }, { label: '/' },
  { label: '4' }, { label: '5' }, { label: '6' }, { label: '^' }, { label: '(', wrapPrefix: '(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 }, { label: ')' }, { label: '=' },
  { label: '1' }, { label: '2' }, { label: '3' }, { label: 'x' }, { label: 'y' }, { label: 'z' }, { label: ',' },
  { label: '0' }, { label: '.' },
  { label: 'π', latex: '\\pi', unicode: 'π' },
  { label: 'e' },
  { label: '∞', latex: '\\infty', unicode: '∞' },
  { label: '√', latex: '\\sqrt{}', unicode: '√()', caretBack: 1, wrapPrefix: '\\sqrt{', wrapSuffix: '}', wrapCaretBackIfEmpty: 1 },
  { label: '|' },
  { label: '{' }, { label: '}' }, { label: '_' },
  { label: 'n' }, { label: 't' }, { label: 'C' },
  { label: '$·$', latex: '$$', unicode: '$$', caretBack: 1, wrapPrefix: '$', wrapSuffix: '$', wrapCaretBackIfEmpty: 1, accent: true, title: '行内 LaTeX 定界符 $...$' },
];

const TEMPLATE_KEYS: readonly MathKeyItem[] = [
  { label: 'a/b', hint: '分式', latex: '\\frac{}{}', unicode: '()/( )', caretBack: 3, wrapPrefix: '\\frac{', wrapSuffix: '}{}', wrapCaretBackIfEmpty: 3 },
  { label: 'xⁿ', hint: '上标', latex: '^{}', unicode: '^()', caretBack: 1, wrapPrefix: '^{', wrapSuffix: '}', wrapCaretBackIfEmpty: 1 },
  { label: 'xₙ', hint: '下标', latex: '_{}', unicode: '_()', caretBack: 1, wrapPrefix: '_{', wrapSuffix: '}', wrapCaretBackIfEmpty: 1 },
  { label: '√x', hint: '平方根', latex: '\\sqrt{}', unicode: 'sqrt()', caretBack: 1, wrapPrefix: '\\sqrt{', wrapSuffix: '}', wrapCaretBackIfEmpty: 1 },
  { label: 'ⁿ√x', hint: 'n次根', latex: '\\sqrt[]{}', unicode: '^(1/)', caretBack: 3 },
  { label: '∫ₐᵇ', hint: '定积分', latex: '\\int_{}^{}\\,\\mathrm{d}x', unicode: '∫', caretBack: 15 },
  { label: '∮', hint: '环路积分', latex: '\\oint ', unicode: '∮' },
  { label: 'lim', hint: '极限', latex: '\\lim_{x \\to } ', unicode: 'lim(x->)', caretBack: 2 },
  { label: '∑', hint: '求和', latex: '\\sum_{}^{} ', unicode: '∑', caretBack: 4 },
  { label: '∏', hint: '连乘', latex: '\\prod_{}^{} ', unicode: '∏', caretBack: 4 },
  { label: 'd/dx', hint: '导数', latex: '\\frac{\\mathrm{d}}{\\mathrm{d}x}', unicode: 'd/dx', caretBack: 14 },
  { label: '∂/∂x', hint: '偏导', latex: '\\frac{\\partial }{\\partial }', unicode: '∂/∂x', caretBack: 12 },
  { label: '| x |', hint: '绝对值', latex: '\\left|  \\right|', unicode: '||', caretBack: 8, wrapPrefix: '\\left| ', wrapSuffix: ' \\right|', wrapCaretBackIfEmpty: 8 },
  { label: '( x )', hint: '大括号', latex: '\\left(  \\right)', unicode: '()', caretBack: 8, wrapPrefix: '\\left( ', wrapSuffix: ' \\right)', wrapCaretBackIfEmpty: 8 },
  { label: '[ · ]', hint: '矩阵', latex: '\\begin{pmatrix}  &  \\\\  &  \\end{pmatrix}', unicode: '[[, ], [, ]]', caretBack: 21 },
  { label: '{ 分段', hint: '多分支', latex: '\\begin{cases}  \\\\  \\end{cases}', unicode: '{ ; }', caretBack: 14 },
  { label: 'Cₙᵏ', hint: '组合数', latex: '\\binom{}{}', unicode: 'C(,)', caretBack: 3 },
  { label: 'x̄', hint: '共轭/均值', latex: '\\overline{}', unicode: 'x̄', caretBack: 1, wrapPrefix: '\\overline{', wrapSuffix: '}', wrapCaretBackIfEmpty: 1 },
  { label: 'x⃗', hint: '向量', latex: '\\vec{}', unicode: 'x⃗', caretBack: 1, wrapPrefix: '\\vec{', wrapSuffix: '}', wrapCaretBackIfEmpty: 1 },
  { label: "f'(x)", hint: '一阶导', latex: "f'(x)", unicode: "f'(x)" },
  { label: "f''(x)", hint: '二阶导', latex: "f''(x)", unicode: "f''(x)" },
  { label: 'dx', hint: '微分元', latex: '\\mathrm{d}x', unicode: 'dx' },
  { label: '$·$', hint: '行内公式', latex: '$$', unicode: '$$', caretBack: 1, wrapPrefix: '$', wrapSuffix: '$', wrapCaretBackIfEmpty: 1, accent: true },
  { label: '$$·$$', hint: '块级公式', latex: '$$$$', unicode: '$$$$', caretBack: 2, wrapPrefix: '$$', wrapSuffix: '$$', wrapCaretBackIfEmpty: 2, accent: true },
];

const FUNC_KEYS: readonly MathKeyItem[] = [
  { label: 'sin(', wrapPrefix: 'sin(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'cos(', wrapPrefix: 'cos(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'tan(', wrapPrefix: 'tan(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'cot(', wrapPrefix: 'cot(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'sec(', wrapPrefix: 'sec(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'csc(', wrapPrefix: 'csc(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'arcsin(', wrapPrefix: 'arcsin(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'arccos(', wrapPrefix: 'arccos(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'arctan(', wrapPrefix: 'arctan(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'sinh(', wrapPrefix: 'sinh(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'cosh(', wrapPrefix: 'cosh(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'tanh(', wrapPrefix: 'tanh(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'ln(', wrapPrefix: 'ln(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'log(', wrapPrefix: 'log(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'exp(', wrapPrefix: 'exp(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'sqrt(', wrapPrefix: 'sqrt(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'abs(', wrapPrefix: 'abs(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'max(', wrapPrefix: 'max(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'min(', wrapPrefix: 'min(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'det(', wrapPrefix: 'det(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'rank(', wrapPrefix: 'rank(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'tr(', wrapPrefix: 'tr(', wrapSuffix: ')', wrapCaretBackIfEmpty: 1 },
  { label: 'dt', latex: 'dt', unicode: 'dt' },
  { label: 'du', latex: 'du', unicode: 'du' },
];

const SYMBOL_KEYS: readonly MathKeyItem[] = [
  { label: 'α', latex: '\\alpha', unicode: 'α' },
  { label: 'β', latex: '\\beta', unicode: 'β' },
  { label: 'γ', latex: '\\gamma', unicode: 'γ' },
  { label: 'δ', latex: '\\delta', unicode: 'δ' },
  { label: 'ε', latex: '\\varepsilon', unicode: 'ε' },
  { label: 'θ', latex: '\\theta', unicode: 'θ' },
  { label: 'λ', latex: '\\lambda', unicode: 'λ' },
  { label: 'μ', latex: '\\mu', unicode: 'μ' },
  { label: 'ξ', latex: '\\xi', unicode: 'ξ' },
  { label: 'ρ', latex: '\\rho', unicode: 'ρ' },
  { label: 'σ', latex: '\\sigma', unicode: 'σ' },
  { label: 'φ', latex: '\\varphi', unicode: 'φ' },
  { label: 'ψ', latex: '\\psi', unicode: 'ψ' },
  { label: 'ω', latex: '\\omega', unicode: 'ω' },
  { label: 'Γ', latex: '\\Gamma', unicode: 'Γ' },
  { label: 'Δ', latex: '\\Delta', unicode: 'Δ' },
  { label: 'Θ', latex: '\\Theta', unicode: 'Θ' },
  { label: 'Λ', latex: '\\Lambda', unicode: 'Λ' },
  { label: 'Σ', latex: '\\Sigma', unicode: 'Σ' },
  { label: 'Φ', latex: '\\Phi', unicode: 'Φ' },
  { label: 'Ω', latex: '\\Omega', unicode: 'Ω' },
  { label: '≤', latex: '\\le ', unicode: '≤' },
  { label: '≥', latex: '\\ge ', unicode: '≥' },
  { label: '≠', latex: '\\ne ', unicode: '≠' },
  { label: '≈', latex: '\\approx ', unicode: '≈' },
  { label: '≡', latex: '\\equiv ', unicode: '≡' },
  { label: '±', latex: '\\pm ', unicode: '±' },
  { label: '∓', latex: '\\mp ', unicode: '∓' },
  { label: '→', latex: '\\to ', unicode: '→' },
  { label: '⇒', latex: '\\Rightarrow ', unicode: '⇒' },
  { label: '⇔', latex: '\\Leftrightarrow ', unicode: '⇔' },
  { label: '∀', latex: '\\forall ', unicode: '∀' },
  { label: '∃', latex: '\\exists ', unicode: '∃' },
  { label: '∈', latex: '\\in ', unicode: '∈' },
  { label: '∉', latex: '\\notin ', unicode: '∉' },
  { label: '⊂', latex: '\\subset ', unicode: '⊂' },
  { label: '⊆', latex: '\\subseteq ', unicode: '⊆' },
  { label: '∪', latex: '\\cup ', unicode: '∪' },
  { label: '∩', latex: '\\cap ', unicode: '∩' },
  { label: '∅', latex: '\\emptyset ', unicode: '∅' },
  { label: '∂', latex: '\\partial ', unicode: '∂' },
  { label: '∇', latex: '\\nabla ', unicode: '∇' },
  { label: '·', latex: '\\cdot ', unicode: '·' },
  { label: '×', latex: '\\times ', unicode: '×' },
  { label: '÷', latex: '\\div ', unicode: '÷' },
  { label: '⊥', latex: '\\perp ', unicode: '⊥' },
  { label: '∥', latex: '\\parallel ', unicode: '∥' },
  { label: '°', latex: '^\\circ', unicode: '°' },
  { label: '∞', latex: '\\infty', unicode: '∞' },
];

const ALPHA_ROWS_LOWER: readonly string[][] = [
  ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
  ['h', 'i', 'j', 'k', 'l', 'm', 'n'],
  ['o', 'p', 'q', 'r', 's', 't', 'u'],
  ['v', 'w', 'x', 'y', 'z', ';', ':'],
];

export const MathFormulaKeyboard: React.FC<MathFormulaKeyboardProps> = ({
  open,
  value,
  onChange,
  targetRef,
  targetElement,
  defaultTab = 'basic',
  defaultOutputMode = 'latex',
  allowMultiline = false,
  suppressSystemKeyboard = false,
  onToggleSuppressSystemKeyboard,
  onClose,
  onSubmit,
  submitLabel,
  compact = false,
  title,
  hideHeader = false,
  onDirectInsert,
  onDirectBackspace,
}) => {
  const { tx } = useI18n();
  const [tab, setTab] = useState<MathImeTab>(defaultTab);
  const [outputMode, setOutputMode] = useState<MathOutputMode>(defaultOutputMode);
  const [upperAlpha, setUpperAlpha] = useState(false);

  useEffect(() => {
    setOutputMode(defaultOutputMode);
  }, [defaultOutputMode]);

  if (!open) return null;

  const getTarget = (): HTMLInputElement | HTMLTextAreaElement | null => {
    return targetElement ?? targetRef?.current ?? null;
  };

  const applyEdit = (fn: (curVal: string, selStart: number, selEnd: number) => { nextVal: string; nextCaret: number }) => {
    const el = getTarget();
    const cur = value ?? '';
    const rawStart = el && typeof el.selectionStart === 'number' ? el.selectionStart : cur.length;
    const rawEnd = el && typeof el.selectionEnd === 'number' ? el.selectionEnd : cur.length;
    const start = Math.max(0, Math.min(cur.length, rawStart));
    const end = Math.max(start, Math.min(cur.length, rawEnd));

    const { nextVal, nextCaret } = fn(cur, start, end);
    onChange(nextVal);

    window.requestAnimationFrame(() => {
      const targetAfter = getTarget();
      if (!targetAfter) return;
      try {
        targetAfter.focus({ preventScroll: true });
        targetAfter.setSelectionRange(nextCaret, nextCaret);
      } catch {
        // ignore selection restoration errors on unsupported inputs
      }
    });
  };

  const handleInsertItem = (item: MathKeyItem) => {
    if (onDirectInsert) {
      const useLatex = outputMode === 'latex';
      const rawInsert = useLatex ? (item.latex ?? item.label) : (item.unicode ?? item.label);
      const back = useLatex ? (item.caretBack ?? 0) : (item.unicode && item.unicode.endsWith('()') ? 1 : 0);
      onDirectInsert(rawInsert, back);
      return;
    }
    applyEdit((cur, start, end) => {
      const selected = cur.slice(start, end);
      const useLatex = outputMode === 'latex';

      if (item.wrapPrefix !== undefined && (selected.length > 0 || (useLatex && !item.latex))) {
        const prefix = item.wrapPrefix;
        const suffix = item.wrapSuffix ?? '';
        const nextVal = cur.slice(0, start) + prefix + selected + suffix + cur.slice(end);
        const caret = selected.length > 0
          ? start + prefix.length + selected.length + suffix.length
          : start + prefix.length + suffix.length - (item.wrapCaretBackIfEmpty ?? 0);
        return { nextVal, nextCaret: Math.max(0, caret) };
      }

      const rawInsert = useLatex
        ? (item.latex ?? item.label)
        : (item.unicode ?? item.label);
      const nextVal = cur.slice(0, start) + rawInsert + cur.slice(end);
      const back = useLatex ? (item.caretBack ?? 0) : (item.unicode && item.unicode.endsWith('()') ? 1 : 0);
      const nextCaret = Math.max(0, start + rawInsert.length - back);
      return { nextVal, nextCaret };
    });
  };

  const handleInsertPlain = (txt: string) => {
    if (onDirectInsert) {
      onDirectInsert(txt, 0);
      return;
    }
    applyEdit((cur, start, end) => ({
      nextVal: cur.slice(0, start) + txt + cur.slice(end),
      nextCaret: start + txt.length,
    }));
  };

  const handleBackspace = () => {
    if (onDirectBackspace) {
      onDirectBackspace();
      return;
    }
    applyEdit((cur, start, end) => {
      if (start !== end) {
        return {
          nextVal: cur.slice(0, start) + cur.slice(end),
          nextCaret: start,
        };
      }
      if (start <= 0) return { nextVal: cur, nextCaret: 0 };
      const nextVal = cur.slice(0, start - 1) + cur.slice(end);
      return { nextVal, nextCaret: start - 1 };
    });
  };

  const handleMoveCaret = (delta: number) => {
    const el = getTarget();
    const cur = value ?? '';
    const pos = el && typeof el.selectionStart === 'number' ? el.selectionStart : cur.length;
    let step = delta;
    if (delta === 1 && cur.slice(pos, pos + 2) === '}{') {
      step = 2;
    } else if (delta === -1 && pos >= 2 && cur.slice(pos - 2, pos) === '}{') {
      step = -2;
    }
    const nextPos = Math.max(0, Math.min(cur.length, pos + step));
    window.requestAnimationFrame(() => {
      const targetAfter = getTarget();
      if (!targetAfter) return;
      try {
        targetAfter.setSelectionRange(nextPos, nextPos);
      } catch {
        // ignore
      }
    });
  };

  const noStealMouse = (e: React.PointerEvent<HTMLButtonElement>, action: () => void) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    action();
  };

  return (
    <div
      className={`math-ime-dock ${compact ? 'is-compact' : ''}`}
      role="group"
      aria-label={title || tx('数学公式与符号专用输入法', 'Dedicated Math Formula & Symbol IME')}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).tagName !== 'BUTTON') {
          e.preventDefault();
        }
      }}
    >
      {!hideHeader && <div className="math-ime-head">
        <div className="math-ime-tabs">
          {(
            [
              { id: 'basic', zh: '常用', en: 'Basic' },
              { id: 'template', zh: '模板', en: 'Tpl' },
              { id: 'func', zh: '函数', en: 'Fn' },
              { id: 'symbol', zh: '符号', en: 'Sym' },
              { id: 'alpha', zh: 'A-Z', en: 'A-Z' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              className={`math-ime-tab ${tab === t.id ? 'is-active' : ''}`}
              onPointerDown={(e) => noStealMouse(e, () => setTab(t.id))}
              onClick={(e) => {
                if (e.detail === 0) setTab(t.id);
              }}
            >
              {tx(t.zh, t.en)}
            </button>
          ))}
        </div>

        <div className="math-ime-head-actions">
          <button
            type="button"
            className="math-ime-pill-btn"
            title={tx('切换输出格式：LaTeX 公式代码（如 \\frac、\\alpha）或直观符号（如 α、≤）', 'Toggle output mode: LaTeX syntax vs Unicode symbols')}
            onPointerDown={(e) => noStealMouse(e, () => setOutputMode((m) => (m === 'latex' ? 'unicode' : 'latex')))}
            onClick={(e) => {
              if (e.detail === 0) setOutputMode((m) => (m === 'latex' ? 'unicode' : 'latex'));
            }}
          >
            {outputMode === 'latex' ? 'LaTeX' : tx('符号', 'Sym')}
          </button>

          {onToggleSuppressSystemKeyboard && (
            <button
              type="button"
              className={`math-ime-pill-btn ${suppressSystemKeyboard ? 'is-active' : ''}`}
              title={
                suppressSystemKeyboard
                  ? tx('当前屏蔽系统键盘（点此恢复呼出系统键盘）', 'System keyboard suppressed (click to allow)')
                  : tx('点此屏蔽系统键盘，专注用数学面板输入', 'Suppress system OS keyboard while using Math IME')
              }
              onPointerDown={(e) => noStealMouse(e, onToggleSuppressSystemKeyboard)}
              onClick={(e) => {
                if (e.detail === 0) onToggleSuppressSystemKeyboard();
              }}
            >
              <Keyboard size={12} />
              <span>{suppressSystemKeyboard ? tx('仅数', 'IME') : tx('系统', 'Sys')}</span>
            </button>
          )}

          {onClose && (
            <button
              type="button"
              className="math-ime-pill-btn"
              aria-label={tx('收起数学输入法', 'Hide Math Keyboard')}
              onPointerDown={(e) => noStealMouse(e, onClose)}
              onClick={(e) => {
                if (e.detail === 0) onClose();
              }}
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>}

      <div className="math-ime-body">
        {tab === 'basic' && (
          <div className="math-ime-grid is-cols-7">
            {BASIC_KEYS.map((item, idx) => (
              <button
                key={idx}
                type="button"
                className={`math-ime-key ${item.accent ? 'is-accent' : ''}`}
                title={item.title || item.latex || item.label}
                onPointerDown={(e) => noStealMouse(e, () => handleInsertItem(item))}
                onClick={(e) => {
                  if (e.detail === 0) handleInsertItem(item);
                }}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}

        {tab === 'template' && (
          <div className="math-ime-grid is-cols-4">
            {TEMPLATE_KEYS.map((item, idx) => (
              <button
                key={idx}
                type="button"
                className={`math-ime-key is-template ${item.accent ? 'is-accent' : ''}`}
                title={item.latex || item.label}
                onPointerDown={(e) => noStealMouse(e, () => handleInsertItem(item))}
                onClick={(e) => {
                  if (e.detail === 0) handleInsertItem(item);
                }}
              >
                <span className="math-ime-key-main">{item.label}</span>
                {item.hint && <span className="math-ime-key-hint">{item.hint}</span>}
              </button>
            ))}
          </div>
        )}

        {tab === 'func' && (
          <div className="math-ime-grid is-cols-4">
            {FUNC_KEYS.map((item, idx) => (
              <button
                key={idx}
                type="button"
                className="math-ime-key is-func"
                title={item.latex || item.label}
                onPointerDown={(e) => noStealMouse(e, () => handleInsertItem(item))}
                onClick={(e) => {
                  if (e.detail === 0) handleInsertItem(item);
                }}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}

        {tab === 'symbol' && (
          <div className="math-ime-grid is-cols-7">
            {SYMBOL_KEYS.map((item, idx) => (
              <button
                key={idx}
                type="button"
                className="math-ime-key"
                title={outputMode === 'latex' ? item.latex || item.label : item.unicode || item.label}
                onPointerDown={(e) => noStealMouse(e, () => handleInsertItem(item))}
                onClick={(e) => {
                  if (e.detail === 0) handleInsertItem(item);
                }}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}

        {tab === 'alpha' && (
          <div className="math-ime-alpha-wrap">
            {ALPHA_ROWS_LOWER.map((row, rIdx) => (
              <div key={rIdx} className="math-ime-grid is-cols-7">
                {row.map((ch) => {
                  const charOut = upperAlpha && /^[a-z]$/.test(ch) ? ch.toUpperCase() : ch;
                  return (
                    <button
                      key={ch}
                      type="button"
                      className="math-ime-key"
                      onPointerDown={(e) => noStealMouse(e, () => handleInsertPlain(charOut))}
                      onClick={(e) => {
                        if (e.detail === 0) handleInsertPlain(charOut);
                      }}
                    >
                      <span>{charOut}</span>
                    </button>
                  );
                })}
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginTop: 4 }}>
              <button
                type="button"
                className={`math-ime-pill-btn ${upperAlpha ? 'is-active' : ''}`}
                onPointerDown={(e) => noStealMouse(e, () => setUpperAlpha((v) => !v))}
                onClick={(e) => {
                  if (e.detail === 0) setUpperAlpha((v) => !v);
                }}
              >
                {upperAlpha ? tx('切换小写 a-z', 'Lowercase a-z') : tx('切换大写 A-Z', 'Uppercase A-Z')}
              </button>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {tx('严格英文半角输出，避免全角误判', 'Strict half-width ASCII output')}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="math-ime-footer">
        <button
          type="button"
          className="math-ime-action-key"
          title={tx('光标左移', 'Move caret left')}
          onPointerDown={(e) => noStealMouse(e, () => handleMoveCaret(-1))}
          onClick={(e) => {
            if (e.detail === 0) handleMoveCaret(-1);
          }}
        >
          ←
        </button>
        <button
          type="button"
          className="math-ime-action-key"
          title={tx('光标右移', 'Move caret right')}
          onPointerDown={(e) => noStealMouse(e, () => handleMoveCaret(1))}
          onClick={(e) => {
            if (e.detail === 0) handleMoveCaret(1);
          }}
        >
          →
        </button>
        <button
          type="button"
          className="math-ime-action-key is-space"
          onPointerDown={(e) => noStealMouse(e, () => handleInsertPlain(' '))}
          onClick={(e) => {
            if (e.detail === 0) handleInsertPlain(' ');
          }}
        >
          {tx('空格', 'Space')}
        </button>
        {allowMultiline && (
          <button
            type="button"
            className="math-ime-action-key"
            title={tx('换行', 'New Line')}
            onPointerDown={(e) => noStealMouse(e, () => handleInsertPlain('\n'))}
            onClick={(e) => {
              if (e.detail === 0) handleInsertPlain('\n');
            }}
          >
            <CornerDownLeft size={14} />
          </button>
        )}
        <button
          type="button"
          className="math-ime-action-key"
          title={tx('退格删除', 'Backspace')}
          onPointerDown={(e) => noStealMouse(e, handleBackspace)}
          onClick={(e) => {
            if (e.detail === 0) handleBackspace();
          }}
        >
          <Delete size={14} />
        </button>
        <button
          type="button"
          className="math-ime-action-key"
          title={tx('清空当前输入', 'Clear input')}
          onPointerDown={(e) => noStealMouse(e, () => onChange(''))}
          onClick={(e) => {
            if (e.detail === 0) onChange('');
          }}
        >
          {tx('清空', 'Clear')}
        </button>
        {onSubmit ? (
          <button
            type="button"
            className="math-ime-action-key is-submit"
            onPointerDown={(e) => noStealMouse(e, onSubmit)}
            onClick={(e) => {
              if (e.detail === 0) onSubmit();
            }}
          >
            <Send size={13} />
            <span>{submitLabel || tx('发送', 'Send')}</span>
          </button>
        ) : onClose ? (
          <button
            type="button"
            className="math-ime-action-key is-submit"
            onPointerDown={(e) => noStealMouse(e, onClose)}
            onClick={(e) => {
              if (e.detail === 0) onClose();
            }}
          >
            <Check size={13} />
            <span>{tx('完成', 'Done')}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
};
