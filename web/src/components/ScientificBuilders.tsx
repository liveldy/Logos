import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Redo2, Trash2, Undo2 } from 'lucide-react';
import { CustomSelect } from './CustomSelect';
import { translateText, useI18n } from '../i18n';
import {
  MathPlotPoint,
  MathPlotSpec,
  Plot3DPoint,
  Plot3DSpec,
  VectorFieldSpec,
  VegaLiteSpecModel,
  WaveDromSpec,
  parseMathPlotSpec,
  parsePlot3DSpec,
  parseVectorFieldSpec,
  parseVegaLiteSpec,
  parseWaveDromSpec,
  serializeMathPlotSpec,
  serializeVegaLiteSpec,
  serializeWaveDromSpec,
} from '../utils/diagramModel';

interface PlotPointsEditorProps {
  title: string;
  points: Array<MathPlotPoint | Plot3DPoint>;
  allowZ?: boolean;
  defaultPrefix: string;
  onChange: (next: any[]) => void;
}

const PlotPointsEditor: React.FC<PlotPointsEditorProps> = ({ title, points, allowZ, defaultPrefix, onChange }) => {
  const { tx } = useI18n();
  return (
  <>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>{title}</span>
      <button
        type="button"
        className="btn btn-sm"
        onClick={() =>
          onChange([
            ...points,
            { x: 0, y: 0, label: `${defaultPrefix}${points.length + 1}`, color: '#ef4444' },
          ])
        }
      >
        <Plus size={12} /> {tx('添加标注点', 'Add Point')}
      </button>
    </div>
    {points.length > 0 && (
      <div className="sde-list-stack">
        {points.map((pt, idx) => (
          <div key={idx} className="sde-curve-row">
            <input
              type="color"
              value={pt.color && pt.color.startsWith('#') ? pt.color : '#ef4444'}
              onChange={(e) => onChange(points.map((p, i) => (i === idx ? { ...p, color: e.target.value } : p)))}
              style={{ width: 26, height: 26, padding: 1, borderRadius: 6, border: '1px solid var(--border)', background: 'transparent', cursor: 'pointer' }}
            />
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>x</span>
            <input
              type="number"
              step="any"
              className="input mono"
              style={{ width: allowZ ? 66 : 76 }}
              value={pt.x}
              onChange={(e) => onChange(points.map((p, i) => (i === idx ? { ...p, x: Number(e.target.value) || 0 } : p)))}
            />
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>y</span>
            <input
              type="number"
              step="any"
              className="input mono"
              style={{ width: allowZ ? 66 : 76 }}
              value={pt.y}
              onChange={(e) => onChange(points.map((p, i) => (i === idx ? { ...p, y: Number(e.target.value) || 0 } : p)))}
            />
            {allowZ && (
              <>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>z</span>
                <input
                  type="number"
                  step="any"
                  className="input mono"
                  style={{ width: 68 }}
                  value={(pt as Plot3DPoint).z ?? ''}
                  placeholder={tx('自动', 'Auto')}
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    const zVal = raw === '' ? undefined : Number(raw);
                    onChange(points.map((p, i) => (i === idx ? { ...p, z: zVal !== undefined && Number.isFinite(zVal) ? zVal : undefined } : p)));
                  }}
                />
              </>
            )}
            <input
              className="input"
              style={{ flex: 1 }}
              value={pt.label || ''}
              placeholder={tx('标注文字', 'Label')}
              onChange={(e) => onChange(points.map((p, i) => (i === idx ? { ...p, label: e.target.value } : p)))}
            />
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => onChange(points.filter((_, i) => i !== idx))}
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </div>
    )}
  </>
  );
};

interface BuilderProps {
  code: string;
  onChangeCode: (nextCode: string) => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
}

const HistoryButtons: React.FC<{ canUndo?: boolean; canRedo?: boolean; onUndo?: () => void; onRedo?: () => void }> = ({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}) => {
  const { tx } = useI18n();
  return onUndo || onRedo ? (
    <div className="sde-hist-btns">
      <button type="button" className="btn btn-sm" disabled={!canUndo} onClick={onUndo} title={tx('撤销', 'Undo')}>
        <Undo2 size={13} />
      </button>
      <button type="button" className="btn btn-sm" disabled={!canRedo} onClick={onRedo} title={tx('重做', 'Redo')}>
        <Redo2 size={13} />
      </button>
    </div>
  ) : null;
};

const MATHPLOT_QUICK_SNIPPETS = ['sin(x)', 'cos(x)', 'exp(-0.2*x)*sin(4*x)', 'x^2', 'sqrt(abs(x))', '1/(1+x^2)'];

export const MathPlotBuilder: React.FC<BuilderProps> = ({ code, onChangeCode, canUndo, canRedo, onUndo, onRedo }) => {
  const { tx } = useI18n();
  const spec: MathPlotSpec = parseMathPlotSpec(code);
  const [activeCurveIdx, setActiveCurveIdx] = useState(0);

  const commit = (next: MathPlotSpec) => onChangeCode(serializeMathPlotSpec(next));

  return (
    <div className="sde-builder-panel">
      <div className="sde-builder-top">
        <div className="sde-builder-grid" style={{ flex: 1 }}>
          <input
            className="input"
            value={spec.title}
            onChange={(e) => commit({ ...spec, title: e.target.value })}
            placeholder={tx('标题', 'Title')}
          />
          <input
            className="input"
            value={spec.caption}
            onChange={(e) => commit({ ...spec, caption: e.target.value })}
            placeholder={tx('注脚', 'Caption')}
          />
        </div>
        <HistoryButtons canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} />
      </div>

      <div className="sde-builder-grid">
        <div className="sde-field">
          <span>X</span>
          <div className="sde-range-pair">
            <input
              type="number"
              className="input mono"
              value={spec.xDomain[0]}
              onChange={(e) => commit({ ...spec, xDomain: [Number(e.target.value) || 0, spec.xDomain[1]] })}
            />
            <span className="sde-range-sep">–</span>
            <input
              type="number"
              className="input mono"
              value={spec.xDomain[1]}
              onChange={(e) => commit({ ...spec, xDomain: [spec.xDomain[0], Number(e.target.value) || 0] })}
            />
          </div>
        </div>
        <div className="sde-field">
          <span>Y</span>
          <div className="sde-range-pair">
            <input
              type="number"
              className="input mono"
              value={spec.yDomain[0]}
              onChange={(e) => commit({ ...spec, yDomain: [Number(e.target.value) || 0, spec.yDomain[1]] })}
            />
            <span className="sde-range-sep">–</span>
            <input
              type="number"
              className="input mono"
              value={spec.yDomain[1]}
              onChange={(e) => commit({ ...spec, yDomain: [spec.yDomain[0], Number(e.target.value) || 0] })}
            />
          </div>
        </div>
      </div>

      <div className="sde-chip-row">
        {MATHPLOT_QUICK_SNIPPETS.map((fn) => (
          <button
            key={fn}
            type="button"
            className="btn btn-sm"
            onClick={() => {
              const targetIdx = Math.min(activeCurveIdx, Math.max(0, spec.data.length - 1));
              const nextData = spec.data.map((c, idx) => (idx === targetIdx ? { ...c, fn } : c));
              commit({ ...spec, data: nextData });
            }}
          >
            {fn}
          </button>
        ))}
        <button
          type="button"
          className="btn btn-sm btn-primary"
          style={{ marginLeft: 'auto' }}
          onClick={() => {
            const palette = ['#d49b27', '#0284c7', '#10b981', '#ec4899', '#8b5cf6'];
            const nextIdx = spec.data.length;
            setActiveCurveIdx(nextIdx);
            commit({
              ...spec,
              data: [...spec.data, { fn: 'cos(2*x)', color: palette[nextIdx % palette.length] }],
            });
          }}
        >
          <Plus size={13} /> {tx('添加曲线', 'Add Curve')}
        </button>
      </div>

      <div className="sde-list-stack">
        {spec.data.map((curve, idx) => (
          <div
            key={idx}
            className={`sde-curve-row ${activeCurveIdx === idx ? 'active' : ''}`}
            onClick={() => setActiveCurveIdx(idx)}
          >
            <input
              type="color"
              value={curve.color.startsWith('#') ? curve.color : '#d49b27'}
              onChange={(e) => {
                const next = spec.data.map((c, i) => (i === idx ? { ...c, color: e.target.value } : c));
                commit({ ...spec, data: next });
              }}
              style={{ width: 28, height: 28, padding: 1, borderRadius: 6, border: '1px solid var(--border)', background: 'transparent', cursor: 'pointer' }}
            />
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-faint)' }}>y =</span>
            <input
              className="input mono"
              style={{ flex: 1 }}
              value={curve.fn}
              onFocus={() => setActiveCurveIdx(idx)}
              onChange={(e) => {
                const next = spec.data.map((c, i) => (i === idx ? { ...c, fn: e.target.value } : c));
                commit({ ...spec, data: next });
              }}
              placeholder="sin(x)"
            />
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => commit({ ...spec, data: [...spec.data, { ...curve }] })}
            >
              <Copy size={12} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              disabled={spec.data.length <= 1}
              onClick={() => {
                const next = spec.data.filter((_, i) => i !== idx);
                if (next.length > 0) commit({ ...spec, data: next });
              }}
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </div>

      <PlotPointsEditor
        title={tx('标注点 (x, y)', 'Annotated Points (x, y)')}
        points={spec.points}
        defaultPrefix="P"
        onChange={(points) => commit({ ...spec, points })}
      />
    </div>
  );
};

function getPlot3DPresets() {
  return [
    { label: translateText('干涉波', 'Ripple'), title: 'z = sin(sqrt(x^2 + y^2))', expr: 'sin(sqrt(x**2 + y**2))', lim: [-6, 6] as [number, number] },
    { label: translateText('马鞍面', 'Saddle'), title: 'z = x^2 - y^2', expr: 'x**2 - y**2', lim: [-3, 3] as [number, number] },
    { label: translateText('高斯包', 'Gaussian'), title: 'z = exp(-(x^2+y^2)/8)', expr: 'exp(-(x**2 + y**2)/8)', lim: [-5, 5] as [number, number] },
    { label: translateText('驻波', 'Standing'), title: 'z = cos(x)*sin(y)', expr: 'cos(x)*sin(y)', lim: [-4, 4] as [number, number] },
  ];
}

export const Plot3DBuilder: React.FC<BuilderProps> = ({ code, onChangeCode, canUndo, canRedo, onUndo, onRedo }) => {
  const { tx } = useI18n();
  const spec: Plot3DSpec = parsePlot3DSpec(code);
  const commit = (next: Plot3DSpec) => {
    onChangeCode(
      JSON.stringify(
        {
          kind: '3d',
          title: next.title,
          ...(next.caption.trim() ? { caption: next.caption.trim() } : {}),
          expr: next.expr,
          xlim: next.xlim,
          ylim: next.ylim,
          ...(next.points.length > 0
            ? {
                points: next.points.map((pt) => ({
                  x: Number(pt.x) || 0,
                  y: Number(pt.y) || 0,
                  ...(pt.z !== undefined && Number.isFinite(pt.z) ? { z: pt.z } : {}),
                  ...(pt.label?.trim() ? { label: pt.label.trim() } : {}),
                  ...(pt.color ? { color: pt.color } : {}),
                })),
              }
            : {}),
        },
        null,
        2,
      ),
    );
  };

  return (
    <div className="sde-builder-panel">
      <div className="sde-builder-top">
        <div className="sde-chip-row" style={{ flex: 1 }}>
          {getPlot3DPresets().map((p) => (
            <button
              key={p.expr}
              type="button"
              className="btn btn-sm"
              onClick={() => commit({ ...spec, title: p.title, expr: p.expr, xlim: p.lim, ylim: p.lim })}
            >
              {p.label}
            </button>
          ))}
        </div>
        <HistoryButtons canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} />
      </div>

      <div className="sde-builder-grid">
        <input className="input" value={spec.title} onChange={(e) => commit({ ...spec, title: e.target.value })} placeholder={tx('标题', 'Title')} />
        <input className="input" value={spec.caption} onChange={(e) => commit({ ...spec, caption: e.target.value })} placeholder={tx('注脚', 'Caption')} />
      </div>

      <div className="sde-inline-eq">
        <span className="mono">z =</span>
        <input className="input mono" value={spec.expr} onChange={(e) => commit({ ...spec, expr: e.target.value })} />
      </div>

      <div className="sde-builder-grid">
        <div className="sde-field">
          <span>X</span>
          <div className="sde-range-pair">
            <input type="number" className="input mono" value={spec.xlim[0]} onChange={(e) => commit({ ...spec, xlim: [Number(e.target.value) || 0, spec.xlim[1]] })} />
            <span className="sde-range-sep">–</span>
            <input type="number" className="input mono" value={spec.xlim[1]} onChange={(e) => commit({ ...spec, xlim: [spec.xlim[0], Number(e.target.value) || 0] })} />
          </div>
        </div>
        <div className="sde-field">
          <span>Y</span>
          <div className="sde-range-pair">
            <input type="number" className="input mono" value={spec.ylim[0]} onChange={(e) => commit({ ...spec, ylim: [Number(e.target.value) || 0, spec.ylim[1]] })} />
            <span className="sde-range-sep">–</span>
            <input type="number" className="input mono" value={spec.ylim[1]} onChange={(e) => commit({ ...spec, ylim: [spec.ylim[0], Number(e.target.value) || 0] })} />
          </div>
        </div>
      </div>

      <PlotPointsEditor
        title={tx('标注点 (x, y, z)（z 留空自动落在曲面上）', 'Annotated Points (x, y, z) (blank z projects onto surface)')}
        points={spec.points}
        allowZ
        defaultPrefix="M"
        onChange={(points) => commit({ ...spec, points })}
      />
    </div>
  );
};

function getVectorFieldPresets() {
  return [
    { label: translateText('旋涡场', 'Vortex'), u: '-y', v: 'x', title: translateText('旋转场 F = (-y, x)', 'Rotational Field F = (-y, x)') },
    { label: translateText('点源场', 'Source'), u: 'x', v: 'y', title: translateText('点源发散场 F = (x, y)', 'Point Source F = (x, y)') },
    { label: translateText('鞍点场', 'Saddle'), u: 'x', v: '-y', title: translateText('双曲鞍点场 F = (x, -y)', 'Hyperbolic Saddle F = (x, -y)') },
    { label: translateText('阻尼摆', 'Pendulum'), u: 'y', v: '-sin(x) - 0.25*y', title: translateText('阻尼单摆相平面', 'Damped Pendulum Phase Plane') },
  ];
}

export const VectorFieldBuilder: React.FC<BuilderProps> = ({ code, onChangeCode, canUndo, canRedo, onUndo, onRedo }) => {
  const { tx } = useI18n();
  const spec: VectorFieldSpec = parseVectorFieldSpec(code);
  const commit = (next: VectorFieldSpec) => {
    onChangeCode(
      JSON.stringify(
        {
          kind: 'vector_field',
          title: next.title,
          ...(next.caption.trim() ? { caption: next.caption.trim() } : {}),
          u: next.u,
          v: next.v,
          xlim: next.xlim,
          ylim: next.ylim,
        },
        null,
        2,
      ),
    );
  };

  return (
    <div className="sde-builder-panel">
      <div className="sde-builder-top">
        <div className="sde-chip-row" style={{ flex: 1 }}>
          {getVectorFieldPresets().map((p) => (
            <button
              key={p.u + p.v}
              type="button"
              className="btn btn-sm"
              onClick={() => commit({ ...spec, title: p.title, u: p.u, v: p.v })}
            >
              {p.label}
            </button>
          ))}
        </div>
        <HistoryButtons canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} />
      </div>

      <div className="sde-builder-grid">
        <input className="input" value={spec.title} onChange={(e) => commit({ ...spec, title: e.target.value })} placeholder={tx('标题', 'Title')} />
        <input className="input" value={spec.caption} onChange={(e) => commit({ ...spec, caption: e.target.value })} placeholder={tx('注脚', 'Caption')} />
      </div>

      <div className="sde-builder-grid">
        <div className="sde-inline-eq">
          <span className="mono">u =</span>
          <input className="input mono" value={spec.u} onChange={(e) => commit({ ...spec, u: e.target.value })} />
        </div>
        <div className="sde-inline-eq">
          <span className="mono">v =</span>
          <input className="input mono" value={spec.v} onChange={(e) => commit({ ...spec, v: e.target.value })} />
        </div>
      </div>

      <div className="sde-builder-grid">
        <div className="sde-field">
          <span>X</span>
          <div className="sde-range-pair">
            <input type="number" className="input mono" value={spec.xlim[0]} onChange={(e) => commit({ ...spec, xlim: [Number(e.target.value) || 0, spec.xlim[1]] })} />
            <span className="sde-range-sep">–</span>
            <input type="number" className="input mono" value={spec.xlim[1]} onChange={(e) => commit({ ...spec, xlim: [spec.xlim[0], Number(e.target.value) || 0] })} />
          </div>
        </div>
        <div className="sde-field">
          <span>Y</span>
          <div className="sde-range-pair">
            <input type="number" className="input mono" value={spec.ylim[0]} onChange={(e) => commit({ ...spec, ylim: [Number(e.target.value) || 0, spec.ylim[1]] })} />
            <span className="sde-range-sep">–</span>
            <input type="number" className="input mono" value={spec.ylim[1]} onChange={(e) => commit({ ...spec, ylim: [spec.ylim[0], Number(e.target.value) || 0] })} />
          </div>
        </div>
      </div>
    </div>
  );
};

function getWaveBrushes() {
  return [
    { ch: '0', label: '0', tip: translateText('低电平', 'Low (0)') },
    { ch: '1', label: '1', tip: translateText('高电平', 'High (1)') },
    { ch: 'p', label: 'p ↑', tip: translateText('上升时钟', 'Pos Clock') },
    { ch: 'n', label: 'n ↓', tip: translateText('下降时钟', 'Neg Clock') },
    { ch: '3', label: '3', tip: translateText('黄总线', 'Bus 3') },
    { ch: '4', label: '4', tip: translateText('蓝总线', 'Bus 4') },
    { ch: '5', label: '5', tip: translateText('绿总线', 'Bus 5') },
    { ch: '=', label: '=', tip: translateText('默认总线', 'Default Bus') },
    { ch: 'x', label: 'x', tip: translateText('不定态', 'Unknown (x)') },
    { ch: 'z', label: 'z', tip: translateText('高阻态', 'High-Z (z)') },
    { ch: '.', label: '.', tip: translateText('延续拍', 'Continue (.)') },
  ];
}

export const WaveDromBuilder: React.FC<BuilderProps> = ({ code, onChangeCode, canUndo, canRedo, onUndo, onRedo }) => {
  const { tx } = useI18n();
  const spec: WaveDromSpec = parseWaveDromSpec(code);
  const [brush, setBrush] = useState<string>('1');
  const commit = (next: WaveDromSpec) => onChangeCode(serializeWaveDromSpec(next));

  const maxLen = Math.max(6, ...spec.signals.map((s) => s.wave.length));

  const paintCell = (sigIdx: number, colIdx: number) => {
    const sig = spec.signals[sigIdx];
    const chars = sig.wave.padEnd(colIdx + 1, '.').split('');
    chars[colIdx] = brush;
    const nextSignals = spec.signals.map((s, i) => (i === sigIdx ? { ...s, wave: chars.join('') } : s));
    commit({ ...spec, signals: nextSignals });
  };

  const adjustLength = (delta: number) => {
    const nextLen = Math.max(2, Math.min(32, maxLen + delta));
    const nextSignals = spec.signals.map((s) => ({
      ...s,
      wave: delta > 0 ? s.wave.padEnd(nextLen, '.') : s.wave.slice(0, nextLen),
    }));
    commit({ ...spec, signals: nextSignals });
  };

  return (
    <div className="sde-builder-panel">
      <div className="sde-builder-top">
        <input className="input" style={{ flex: 1, minWidth: 140 }} value={spec.title} onChange={(e) => commit({ ...spec, title: e.target.value })} placeholder={tx('标题', 'Title')} />
        <CustomSelect className="select" style={{ width: 92 }} sheetTitle={tx('选择缩放倍数', 'Select Time Scale')} value={String(spec.hscale)} onChange={(e) => commit({ ...spec, hscale: Number(e.target.value) || 1 })}>
          <option value="1">1x</option>
          <option value="1.5">1.5x</option>
          <option value="2">2x</option>
        </CustomSelect>
        <HistoryButtons canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} />
      </div>

      <div className="sde-builder-top">
        <div className="sde-chip-row" style={{ flex: 1 }}>
          {getWaveBrushes().map((b) => (
            <button
              key={b.ch}
              type="button"
              className={`btn btn-sm mono ${brush === b.ch ? 'btn-primary' : ''}`}
              title={b.tip}
              onClick={() => setBrush(b.ch)}
            >
              {b.label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexShrink: 0 }}>
          <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tx(`${maxLen}拍`, `${maxLen} cyc`)}</span>
          <button type="button" className="btn btn-sm" onClick={() => adjustLength(-1)}>-1</button>
          <button type="button" className="btn btn-sm" onClick={() => adjustLength(1)}>+1</button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() =>
              commit({
                ...spec,
                signals: [...spec.signals, { name: `SIG_${spec.signals.length}`, wave: '01'.repeat(Math.ceil(maxLen / 2)).slice(0, maxLen), data: [] }],
              })
            }
          >
            <Plus size={13} /> {tx('信号', 'Signal')}
          </button>
        </div>
      </div>

      <div className="sde-wave-grid">
        {spec.signals.map((sig, sIdx) => {
          const chars = sig.wave.padEnd(maxLen, '.').split('');
          const hasBus = /[=2-9]/.test(sig.wave);
          return (
            <div key={sIdx} className="sde-wave-row">
              <div className="sde-wave-meta">
                <input
                  className="input mono"
                  style={{ width: 92, padding: '4px 6px', fontSize: 12 }}
                  value={sig.name}
                  onChange={(e) => {
                    const next = spec.signals.map((s, i) => (i === sIdx ? { ...s, name: e.target.value } : s));
                    commit({ ...spec, signals: next });
                  }}
                />
                <div className="sde-wave-cells">
                  {chars.map((ch, cIdx) => (
                    <button
                      key={cIdx}
                      type="button"
                      className={`sde-wave-cell wave-ch-${ch === '=' ? 'eq' : ch === '.' ? 'dot' : ch}`}
                      onClick={() => paintCell(sIdx, cIdx)}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={sIdx === 0}
                    onClick={() => {
                      const next = [...spec.signals];
                      [next[sIdx - 1], next[sIdx]] = [next[sIdx], next[sIdx - 1]];
                      commit({ ...spec, signals: next });
                    }}
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={sIdx === spec.signals.length - 1}
                    onClick={() => {
                      const next = [...spec.signals];
                      [next[sIdx + 1], next[sIdx]] = [next[sIdx], next[sIdx + 1]];
                      commit({ ...spec, signals: next });
                    }}
                  >
                    <ArrowDown size={12} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    disabled={spec.signals.length <= 1}
                    onClick={() => commit({ ...spec, signals: spec.signals.filter((_, i) => i !== sIdx) })}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
              {hasBus && (
                <div style={{ marginTop: 5 }}>
                  <input
                    className="input mono"
                    style={{ width: '100%', padding: '3px 7px', fontSize: 11.5 }}
                    value={sig.data.join(', ')}
                    onChange={(e) => {
                      const arr = e.target.value.split(',').map((x) => x.trim()).filter(Boolean);
                      const next = spec.signals.map((s, i) => (i === sIdx ? { ...s, data: arr } : s));
                      commit({ ...spec, signals: next });
                    }}
                    placeholder="CMD, ADDR, DATA"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const VegaLiteBuilder: React.FC<BuilderProps> = ({ code, onChangeCode, canUndo, canRedo, onUndo, onRedo }) => {
  const { tx } = useI18n();
  const spec: VegaLiteSpecModel = parseVegaLiteSpec(code);
  const [newColName, setNewColName] = useState('');
  const commit = (next: VegaLiteSpecModel) => onChangeCode(serializeVegaLiteSpec(next));

  const updateCell = (rowIdx: number, col: string, raw: string) => {
    const trimmed = raw.trim();
    const num = trimmed !== '' && Number.isFinite(Number(trimmed)) ? Number(trimmed) : raw;
    const nextRows = spec.rows.map((r, i) => (i === rowIdx ? { ...r, [col]: num } : r));
    commit({ ...spec, rows: nextRows });
  };

  return (
    <div className="sde-builder-panel">
      <div className="sde-builder-top">
        <input className="input" style={{ flex: 1, minWidth: 140 }} value={spec.title} onChange={(e) => commit({ ...spec, title: e.target.value })} placeholder={tx('标题', 'Title')} />
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {(['bar', 'line', 'point', 'area', 'tick'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={`btn btn-sm ${spec.mark === m ? 'btn-primary' : ''}`}
              onClick={() => commit({ ...spec, mark: m })}
            >
              {m === 'bar' ? tx('柱状', 'Bar') : m === 'line' ? tx('折线', 'Line') : m === 'point' ? tx('散点', 'Scatter') : m === 'area' ? tx('面积', 'Area') : tx('刻度', 'Tick')}
            </button>
          ))}
        </div>
        <HistoryButtons canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} />
      </div>

      <div className="sde-builder-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        <div className="sde-field">
          <span>X</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <CustomSelect className="select" sheetTitle={tx('选择 X 字段', 'Select X Field')} value={spec.xField} onChange={(e) => commit({ ...spec, xField: e.target.value })}>
              {spec.columns.map((c) => <option key={c} value={c}>{c}</option>)}
            </CustomSelect>
            <CustomSelect className="select" sheetTitle={tx('选择 X 类型', 'Select X Type')} value={spec.xType} onChange={(e) => commit({ ...spec, xType: e.target.value as any })}>
              <option value="nominal">{tx('分类', 'Nominal')}</option>
              <option value="ordinal">{tx('有序', 'Ordinal')}</option>
              <option value="quantitative">{tx('数值', 'Quantitative')}</option>
              <option value="temporal">{tx('时间', 'Temporal')}</option>
            </CustomSelect>
          </div>
        </div>
        <div className="sde-field">
          <span>Y</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <CustomSelect className="select" sheetTitle={tx('选择 Y 字段', 'Select Y Field')} value={spec.yField} onChange={(e) => commit({ ...spec, yField: e.target.value })}>
              {spec.columns.map((c) => <option key={c} value={c}>{c}</option>)}
            </CustomSelect>
            <CustomSelect className="select" sheetTitle={tx('选择 Y 类型', 'Select Y Type')} value={spec.yType} onChange={(e) => commit({ ...spec, yType: e.target.value as any })}>
              <option value="quantitative">{tx('数值', 'Quantitative')}</option>
              <option value="nominal">{tx('分类', 'Nominal')}</option>
              <option value="ordinal">{tx('有序', 'Ordinal')}</option>
              <option value="temporal">{tx('时间', 'Temporal')}</option>
            </CustomSelect>
          </div>
        </div>
        <div className="sde-field">
          <span>{tx('分组', 'Group')}</span>
          <CustomSelect className="select" sheetTitle={tx('选择分组字段', 'Select Group Field')} value={spec.colorField} onChange={(e) => commit({ ...spec, colorField: e.target.value })}>
            <option value="">{tx('无', 'None')}</option>
            {spec.columns.map((c) => <option key={c} value={c}>{c}</option>)}
          </CustomSelect>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input
            className="input"
            style={{ width: 100, padding: '4px 7px', fontSize: 12 }}
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            placeholder={tx('新列', 'New col')}
          />
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              const col = newColName.trim() || `col_${spec.columns.length + 1}`;
              if (spec.columns.includes(col)) return;
              setNewColName('');
              commit({
                ...spec,
                columns: [...spec.columns, col],
                rows: spec.rows.map((r) => ({ ...r, [col]: 0 })),
              });
            }}
          >
            {tx('+ 列', '+ Col')}
          </button>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => {
            const newRow: Record<string, string | number> = {};
            spec.columns.forEach((c) => { newRow[c] = c === spec.xField ? `item_${spec.rows.length + 1}` : 10; });
            commit({ ...spec, rows: [...spec.rows, newRow] });
          }}
        >
          <Plus size={13} /> {tx('行', 'Row')}
        </button>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table className="sde-data-table">
          <thead>
            <tr>
              {spec.columns.map((c) => (
                <th key={c}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                    <span className="mono">{c}</span>
                    {spec.columns.length > 2 && (
                      <button
                        type="button"
                        className="sde-mini-del"
                        onClick={() => {
                          const cols = spec.columns.filter((x) => x !== c);
                          const rows = spec.rows.map((r) => {
                            const copy = { ...r };
                            delete copy[c];
                            return copy;
                          });
                          commit({
                            ...spec,
                            columns: cols,
                            xField: spec.xField === c ? cols[0] : spec.xField,
                            yField: spec.yField === c ? cols[1] || cols[0] : spec.yField,
                            colorField: spec.colorField === c ? '' : spec.colorField,
                            rows,
                          });
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th style={{ width: 38 }} />
            </tr>
          </thead>
          <tbody>
            {spec.rows.map((r, rIdx) => (
              <tr key={rIdx}>
                {spec.columns.map((c) => (
                  <td key={c}>
                    <input
                      className="input mono"
                      style={{ padding: '3px 6px', fontSize: 12 }}
                      value={String(r[c] ?? '')}
                      onChange={(e) => updateCell(rIdx, c, e.target.value)}
                    />
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    disabled={spec.rows.length <= 1}
                    onClick={() => commit({ ...spec, rows: spec.rows.filter((_, i) => i !== rIdx) })}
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
  );
};
