import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  CornerDownLeft,
  Delete,
  Keyboard,
  PenTool,
  Pin,
  Sigma,
  Space,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import {
  deleteCharInTarget,
  detectIMEArea,
  getIMEModeLabel,
  IME_AREA_SPECS,
  IMEAreaKey,
  IMEMode,
  IMEPrefs,
  insertTextIntoTarget,
  isEditableIMETarget,
  loadIMEPrefs,
  saveLocalIMEPrefs,
} from '../utils/imePrefs';
import { HandwritingPadIME } from './HandwritingPadIME';
import { MathFormulaKeyboard } from './MathFormulaKeyboard';

interface Props {
  ownerKey?: string;
  onSavePrefs?: (next: IMEPrefs) => void;
}

const EQUAL_ALPHA_ROWS: readonly string[][] = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

export const GlobalIMEDock: React.FC<Props> = ({ ownerKey = 'guest', onSavePrefs }) => {
  const { tx, lang } = useI18n();
  const uid = ownerKey === 'guest' ? '' : ownerKey;
  const [prefs, setPrefs] = useState<IMEPrefs>(() => loadIMEPrefs(null, uid));
  const [targetEl, setTargetEl] = useState<HTMLInputElement | HTMLTextAreaElement | HTMLElement | null>(null);
  const [area, setArea] = useState<IMEAreaKey>('general');
  const [activeMode, setActiveMode] = useState<IMEMode>('system');
  const [dockOpen, setDockOpen] = useState(false);
  const [upperCase, setUpperCase] = useState(false);
  const [dockWidth, setDockWidth] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('logos_ime_dock_w_v1'));
      if (Number.isFinite(v) && v >= 520 && v <= 1200) return v;
    } catch {}
    return 700;
  });
  const [dockBodyHeight, setDockBodyHeight] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('logos_ime_dock_h_v1'));
      if (Number.isFinite(v) && v >= 260 && v <= 640) return v;
    } catch {}
    return 300;
  });
  const savedInputModesRef = useRef<WeakMap<HTMLElement, string | null>>(new WeakMap());
  const resizeStateRef = useRef<{
    axis: 'n' | 'e' | 'w' | 'ne' | 'nw';
    startX: number;
    startY: number;
    startW: number;
    startH: number;
  } | null>(null);

  const startDockResize = (
    axis: 'n' | 'e' | 'w' | 'ne' | 'nw',
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    resizeStateRef.current = {
      axis,
      startX: e.clientX,
      startY: e.clientY,
      startW: dockWidth,
      startH: dockBodyHeight,
    };
    const onMove = (ev: PointerEvent) => {
      const st = resizeStateRef.current;
      if (!st) return;
      const dx = ev.clientX - st.startX;
      const dy = st.startY - ev.clientY; // dragging upward increases height
      if (st.axis === 'n' || st.axis === 'ne' || st.axis === 'nw') {
        const minH = window.innerWidth <= 640 ? 230 : 260;
        const maxH = Math.max(300, Math.round(window.innerHeight * 0.72));
        const nextH = Math.max(minH, Math.min(maxH, Math.round(st.startH + dy)));
        setDockBodyHeight(nextH);
        try {
          localStorage.setItem('logos_ime_dock_h_v1', String(nextH));
        } catch {}
      }
      if (st.axis === 'e' || st.axis === 'ne' || st.axis === 'w' || st.axis === 'nw') {
        const signedDx = st.axis === 'w' || st.axis === 'nw' ? -dx : dx;
        const maxW = Math.max(520, Math.min(1160, window.innerWidth - 20));
        // Centered panel: dragging one side moves half-width, so multiply by 2 for symmetric tracking
        const nextW = Math.max(520, Math.min(maxW, Math.round(st.startW + signedDx * 2)));
        setDockWidth(nextW);
        try {
          localStorage.setItem('logos_ime_dock_w_v1', String(nextW));
        } catch {}
      }
    };
    const onUp = () => {
      resizeStateRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  useEffect(() => {
    setPrefs(loadIMEPrefs(null, uid));
  }, [uid]);

  useEffect(() => {
    const onSettingsSync = () => setPrefs(loadIMEPrefs(null, uid));
    const onLocalChange = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail) setPrefs(detail);
      else setPrefs(loadIMEPrefs(null, uid));
    };
    window.addEventListener('logos-settings-synced', onSettingsSync);
    window.addEventListener('logos-ime-prefs-changed', onLocalChange);
    return () => {
      window.removeEventListener('logos-settings-synced', onSettingsSync);
      window.removeEventListener('logos-ime-prefs-changed', onLocalChange);
    };
  }, [uid]);

  const restoreTargetInputMode = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    if (!savedInputModesRef.current.has(el)) return;
    const prev = savedInputModesRef.current.get(el);
    if (prev === null || prev === undefined) {
      el.removeAttribute('inputmode');
    } else {
      el.setAttribute('inputmode', prev);
    }
    savedInputModesRef.current.delete(el);
  }, []);

  const suppressSystemKeyboard = useCallback((el: HTMLElement | null, suppress: boolean) => {
    if (!el) return;
    if (suppress) {
      if (!savedInputModesRef.current.has(el)) {
        savedInputModesRef.current.set(el, el.getAttribute('inputmode'));
      }
      el.setAttribute('inputmode', 'none');
    } else {
      restoreTargetInputMode(el);
    }
  }, [restoreTargetInputMode]);

  useEffect(() => {
    const onFocusIn = (ev: FocusEvent) => {
      const t = ev.target;
      if (t instanceof HTMLElement && t.closest('.global-ime-dock')) {
        return;
      }
      if (!isEditableIMETarget(t)) return;
      // Avoid double-opening inside Memory stage when Memory renders its own embedded 26-letter board
      const nextArea = detectIMEArea(t);
      const areaDefault = prefs.defaults[nextArea] || 'system';
      setTargetEl(t);
      setArea(nextArea);
      if (prefs.auto_popup && areaDefault !== 'system') {
        const isEmbeddedMem = nextArea === 'memory' && Boolean(t.closest('.mem-embedded-kb-host, .mem-stage-input'));
        const isQuizInline = nextArea === 'quiz' && Boolean(t.closest('[data-has-inline-math-kb="true"]'));
        if (!isEmbeddedMem && !isQuizInline) {
          setActiveMode(areaDefault);
          setDockOpen(true);
          suppressSystemKeyboard(t, true);
        } else {
          setDockOpen(false);
          setActiveMode(areaDefault);
          suppressSystemKeyboard(t, false);
        }
      } else {
        // Switching to a system-default area must collapse the floating IME panel (never show an empty window).
        setActiveMode(areaDefault);
        setDockOpen(false);
        suppressSystemKeyboard(t, false);
      }
    };
    document.addEventListener('focusin', onFocusIn, true);
    return () => document.removeEventListener('focusin', onFocusIn, true);
  }, [prefs, suppressSystemKeyboard]);

  useEffect(() => {
    if (!targetEl) return;
    suppressSystemKeyboard(targetEl, dockOpen && activeMode !== 'system');
  }, [targetEl, dockOpen, activeMode, suppressSystemKeyboard]);

  const handleSelectMode = (nextMode: IMEMode) => {
    setActiveMode(nextMode);
    if (nextMode === 'system') {
      setDockOpen(false);
      if (targetEl) {
        suppressSystemKeyboard(targetEl, false);
        try {
          targetEl.focus({ preventScroll: true });
        } catch {}
      }
    } else {
      setDockOpen(true);
      if (targetEl) {
        suppressSystemKeyboard(targetEl, true);
      }
    }
  };

  const handlePinDefaultForArea = () => {
    const nextPrefs: IMEPrefs = {
      ...prefs,
      defaults: { ...prefs.defaults, [area]: activeMode },
    };
    setPrefs(nextPrefs);
    saveLocalIMEPrefs(uid, nextPrefs);
    onSavePrefs?.(nextPrefs);
  };

  const handleInsert = useCallback(
    (txt: string, caretBack = 0) => {
      if (!targetEl) return;
      insertTextIntoTarget(targetEl, txt, caretBack);
    },
    [targetEl],
  );

  const handleBackspace = useCallback(() => {
    if (!targetEl) return;
    deleteCharInTarget(targetEl);
  }, [targetEl]);

  const handleEnter = useCallback(() => {
    if (!targetEl) return;
    if (targetEl instanceof HTMLTextAreaElement || targetEl.isContentEditable) {
      insertTextIntoTarget(targetEl, '\n');
    } else if (targetEl instanceof HTMLInputElement) {
      targetEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      targetEl.form?.requestSubmit?.();
    }
  }, [targetEl]);

  const noSteal = (e: React.PointerEvent<HTMLButtonElement>, fn: () => void) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    fn();
  };

  const areaSpec = IME_AREA_SPECS.find((x) => x.key === area) || IME_AREA_SPECS[IME_AREA_SPECS.length - 1];
  const areaLabel = lang === 'en' ? areaSpec.labelEn : areaSpec.labelZh;
  const isPinned = prefs.defaults[area] === activeMode;

  const panelVisible = dockOpen && activeMode !== 'system';

  if (!targetEl && !panelVisible) return null;

  return (
    <div
      className={`global-ime-dock${panelVisible ? ' is-open' : ' is-pill'}`}
      data-ime-ignore="true"
      style={
        panelVisible
          ? ({
              '--ime-dock-w': `${dockWidth}px`,
              '--ime-dock-body-h': `${dockBodyHeight}px`,
            } as React.CSSProperties)
          : undefined
      }
    >
      {!panelVisible ? (
        <button
          type="button"
          className="global-ime-fab"
          title={tx('打开输入法切换栏（字母 / 公式 / 手写 / 系统）', 'Open IME Dock (Alpha / Formula / Handwriting / System)')}
          onPointerDown={(e) => {
            e.preventDefault();
            const openMode: IMEMode = activeMode === 'system' ? 'handwriting' : activeMode;
            setActiveMode(openMode);
            setDockOpen(true);
          }}
        >
          <Keyboard size={14} />
          <span>{tx('输入法', 'IME')}</span>
        </button>
      ) : (
        <div className="global-ime-panel" role="region" aria-label={tx('全局输入法面板', 'Global Input Method Panel')}>
          <div
            className="global-ime-resize-top"
            title={tx('拖动调整输入法高度', 'Drag to resize height')}
            onPointerDown={(e) => startDockResize('n', e)}
          >
            <span className="global-ime-grab-bar" />
          </div>
          <div
            className="global-ime-resize-side is-left"
            title={tx('拖动调整宽度', 'Drag to resize width')}
            onPointerDown={(e) => startDockResize('w', e)}
          />
          <div
            className="global-ime-resize-side is-right"
            title={tx('拖动调整宽度', 'Drag to resize width')}
            onPointerDown={(e) => startDockResize('e', e)}
          />
          <div
            className="global-ime-resize-corner is-nw"
            title={tx('拖动调整大小', 'Drag to resize')}
            onPointerDown={(e) => startDockResize('nw', e)}
          />
          <div
            className="global-ime-resize-corner is-ne"
            title={tx('拖动调整大小', 'Drag to resize')}
            onPointerDown={(e) => startDockResize('ne', e)}
          />
          <div className="global-ime-bar">
            <div className="global-ime-switcher">
              {([
                ['system', tx('系统', 'Sys'), <Keyboard key="k" size={12} />],
                ['alpha', tx('字母', 'Alpha'), <span key="a" style={{ fontWeight: 700, fontSize: 11 }}>AZ</span>],
                ['math', tx('公式', 'Math'), <Sigma key="m" size={12} />],
                ['handwriting', tx('手写', 'Write'), <PenTool key="h" size={12} />],
              ] as Array<[IMEMode, string, React.ReactNode]>).map(([m, label, icon]) => (
                <button
                  key={m}
                  type="button"
                  className={`global-ime-mode-btn${activeMode === m ? ' is-active' : ''}`}
                  onPointerDown={(e) => noSteal(e, () => handleSelectMode(m))}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="global-ime-bar-right">
              <span className="global-ime-area-tag">{areaLabel}</span>
              {!isPinned && (
                <button
                  type="button"
                  className="global-ime-icon-btn"
                  title={tx(`设为「${areaLabel}」默认输入法（${getIMEModeLabel(activeMode)}）`, `Set as default for ${areaLabel}`)}
                  onPointerDown={(e) => noSteal(e, handlePinDefaultForArea)}
                >
                  <Pin size={12} />
                </button>
              )}
              <button
                type="button"
                className="global-ime-icon-btn"
                title={tx('收起输入法', 'Minimize IME')}
                onPointerDown={(e) =>
                  noSteal(e, () => {
                    setDockOpen(false);
                    if (targetEl) suppressSystemKeyboard(targetEl, false);
                  })
                }
              >
                <ChevronDown size={14} />
              </button>
              <button
                type="button"
                className="global-ime-icon-btn"
                title={tx('关闭', 'Close')}
                onPointerDown={(e) =>
                  noSteal(e, () => {
                    setDockOpen(false);
                    setTargetEl(null);
                    if (targetEl) suppressSystemKeyboard(targetEl, false);
                  })
                }
              >
                <X size={13} />
              </button>
            </div>
          </div>

          <div className="global-ime-body">
            {activeMode === 'alpha' && (
              <div className="global-alpha-board">
                {EQUAL_ALPHA_ROWS.map((row, rIdx) => (
                  <div
                    key={rIdx}
                    className="global-alpha-row is-letter-row"
                  >
                    {row.map((ch) => {
                      const out = upperCase ? ch.toUpperCase() : ch;
                      return (
                        <button
                          key={ch}
                          type="button"
                          className="global-alpha-key"
                          onPointerDown={(e) => noSteal(e, () => handleInsert(out))}
                        >
                          {out}
                        </button>
                      );
                    })}
                  </div>
                ))}
                <div className="global-alpha-row global-alpha-actions">
                  <button
                    type="button"
                    className={`global-alpha-key is-fn${upperCase ? ' is-active' : ''}`}
                    onPointerDown={(e) => noSteal(e, () => setUpperCase((u) => !u))}
                  >
                    {upperCase ? 'ABC' : 'abc'}
                  </button>
                  <button
                    type="button"
                    className="global-alpha-key is-space"
                    onPointerDown={(e) => noSteal(e, () => handleInsert(' '))}
                  >
                    <Space size={14} />
                  </button>
                  <button
                    type="button"
                    className="global-alpha-key is-fn"
                    onPointerDown={(e) => noSteal(e, handleBackspace)}
                    aria-label={tx('退格', 'Backspace')}
                  >
                    <Delete size={14} />
                  </button>
                  <button
                    type="button"
                    className="global-alpha-key is-enter"
                    onPointerDown={(e) => noSteal(e, handleEnter)}
                    aria-label={tx('回车', 'Enter')}
                  >
                    <CornerDownLeft size={14} />
                  </button>
                </div>
              </div>
            )}

            {activeMode === 'math' && (
              <MathFormulaKeyboard
                open
                compact
                value={targetEl instanceof HTMLInputElement || targetEl instanceof HTMLTextAreaElement ? targetEl.value : ''}
                onChange={() => {}}
                onDirectInsert={handleInsert}
                onDirectBackspace={handleBackspace}
                onClose={() => setDockOpen(false)}
              />
            )}

            {activeMode === 'handwriting' && (
              <HandwritingPadIME
                compact
                targetEl={targetEl}
                area={area}
                ownerKey={ownerKey}
                onInsert={(txt) => handleInsert(txt)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
