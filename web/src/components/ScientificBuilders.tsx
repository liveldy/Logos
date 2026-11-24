import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react';
import {
  MathPlotSpec,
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

interface BuilderProps {
  code: string;
  onChangeCode: (nextCode: string) => void;
}

const MATHPLOT_QUICK_SNIPPETS = ['sin(x)', 'cos(x)', 'exp(-0.2*x)*sin(4*x)', 'x^2', 'sqrt(abs(x))', '1/(1+x^2)'];

export const MathPlotBuilder: React.FC<BuilderProps> = ({ code, onChangeCode }) => {
  const spec: MathPlotSpec = parseMathPlotSpec(code);
  const [activeCurveIdx, setActiveCurveIdx] = useState(0);

  const commit = (next: MathPlotSpec) => onChangeCode(serializeMathPlotSpec(next));

  return (
    <div className="sde-builder-panel">
      <div className="sde-builder-grid">
        <label className="sde-field">
          <span>图表标题</span>
          <input
            className="input"
            value={spec.title}
            onChange={(e) => commit({ ...spec, title: e.target.value })}
            placeholder="例如：正弦阻尼响应"
          />
        </label>
        <label className="sde-field">
          <span>底部说明 (caption)</span>
          <input
            className="input"
            value={spec.caption}
            onChange={(e) => commit({ ...spec, caption: e.target.value })}
            placeholder="可选注释"
          />
        </label>
      </div>

      <div className="sde-builder-grid">
        <div className="sde-field">
          <span>X 定义域 [min, max]</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              type="number"
              className="input mono"
              value={spec.xDomain[0]}
              onChange={(e) => commit({ ...spec, xDomain: [Number(e.target.value) || 0, spec.xDomain[1]] })}
            />
            <input
              type="number"
              className="input mono"
              value={spec.xDomain[1]}
              onChange={(e) => commit({ ...spec, xDomain: [spec.xDomain[0], Number(e.target.value) || 0] })}
            />
          </div>
        </div>
        <div className="sde-field">
          <span>Y 值域 [min, max]</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              type="number"
              className="input mono"
              value={spec.yDomain[0]}
              onChange={(e) => commit({ ...spec, yDomain: [Number(e.target.value) || 0, spec.yDomain[1]] })}
            />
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
        <span className="sde-chip-label">快捷函数：</span>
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
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
        <strong style={{ fontSize: 12.5 }}>函数曲线列表 ({spec.data.length})</strong>
        <button
          type="button"
          className="btn btn-sm btn-primary"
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
          <Plus size={13} /> 添加曲线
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
              title="曲线颜色"
              style={{ width: 30, height: 28, padding: 1, borderRadius: 6, border: '1px solid var(--border)', background: 'transparent', cursor: 'pointer' }}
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
              placeholder="输入数学表达式，如 sin(x)"
            />
            <button
              type="button"
              className="btn btn-sm"
              title="复制曲线"
              onClick={() => commit({ ...spec, data: [...spec.data, { ...curve }] })}
            >
              <Copy size={12} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              disabled={spec.data.length <= 1}
              title="删除曲线"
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
    </div>
  );
};

const PLOT3D_PRESETS = [
  { label: '干涉波动', title: 'z = sin(sqrt(x^2 + y^2))', expr: 'sin(sqrt(x**2 + y**2))', lim: [-6, 6] as [number, number] },
  { label: '马鞍面', title: 'z = x^2 - y^2', expr: 'x**2 - y**2', lim: [-3, 3] as [number, number] },
  { label: '二维高斯波包', title: 'z = exp(-(x^2+y^2)/8)', expr: 'exp(-(x**2 + y**2)/8)', lim: [-5, 5] as [number, number] },
  { label: '驻波网格', title: 'z = cos(x)*sin(y)', expr: 'cos(x)*sin(y)', lim: [-4, 4] as [number, number] },
];

export const Plot3DBuilder: React.FC<BuilderProps> = ({ code, onChangeCode }) => {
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
        },
        null,
        2,
      ),
    );
  };

  return (
    <div className="sde-builder-panel">
      <div className="sde-chip-row">
        <span className="sde-chip-label">经典曲面模板：</span>
        {PLOT3D_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="btn btn-sm"
            onClick={() => commit({ ...spec, title: p.title, expr: p.expr, xlim: p.lim, ylim: p.lim })}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="sde-builder-grid">
        <label className="sde-field">
          <span>图表标题</span>
          <input className="input" value={spec.title} onChange={(e) => commit({ ...spec, title: e.target.value })} />
        </label>
        <label className="sde-field">
          <span>底部说明 (caption)</span>
          <input className="input" value={spec.caption} onChange={(e) => commit({ ...spec, caption: e.target.value })} />
        </label>
      </div>
      <label className="sde-field">
        <span>二元函数表达式 z = f(x, y)</span>
        <input className="input mono" value={spec.expr} onChange={(e) => commit({ ...spec, expr: e.target.value })} />
      </label>
      <div className="sde-builder-grid">
        <div className="sde-field">
          <span>X 采样区间 [xmin, xmax]</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <input type="number" className="input mono" value={spec.xlim[0]} onChange={(e) => commit({ ...spec, xlim: [Number(e.target.value) || 0, spec.xlim[1]] })} />
            <input type="number" className="input mono" value={spec.xlim[1]} onChange={(e) => commit({ ...spec, xlim: [spec.xlim[0], Number(e.target.value) || 0] })} />
          </div>
        </div>
        <div className="sde-field">
          <span>Y 采样区间 [ymin, ymax]</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <input type="number" className="input mono" value={spec.ylim[0]} onChange={(e) => commit({ ...spec, ylim: [Number(e.target.value) || 0, spec.ylim[1]] })} />
            <input type="number" className="input mono" value={spec.ylim[1]} onChange={(e) => commit({ ...spec, ylim: [spec.ylim[0], Number(e.target.value) || 0] })} />
          </div>
        </div>
      </div>
    </div>
  );
};

const VF_PRESETS = [
  { label: '旋涡场 (-y, x)', u: '-y', v: 'x', title: '旋转场 F = (-y, x)' },
  { label: '点源辐射 (x, y)', u: 'x', v: 'y', title: '点源发散场 F = (x, y)' },
  { label: '鞍点场 (x, -y)', u: 'x', v: '-y', title: '双曲鞍点场 F = (x, -y)' },
  { label: '阻尼单摆相轨', u: 'y', v: '-sin(x) - 0.25*y', title: '阻尼单摆相平面' },
];

export const VectorFieldBuilder: React.FC<BuilderProps> = ({ code, onChangeCode }) => {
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
      <div className="sde-chip-row">
        <span className="sde-chip-label">经典物理矢量场：</span>
        {VF_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="btn btn-sm"
            onClick={() => commit({ ...spec, title: p.title, u: p.u, v: p.v })}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="sde-builder-grid">
        <label className="sde-field">
          <span>图表标题</span>
          <input className="input" value={spec.title} onChange={(e) => commit({ ...spec, title: e.target.value })} />
        </label>
        <label className="sde-field">
          <span>底部说明 (caption)</span>
          <input className="input" value={spec.caption} onChange={(e) => commit({ ...spec, caption: e.target.value })} />
        </label>
      </div>
      <div className="sde-builder-grid">
        <label className="sde-field">
          <span>X 分量 u(x, y)</span>
          <input className="input mono" value={spec.u} onChange={(e) => commit({ ...spec, u: e.target.value })} />
        </label>
        <label className="sde-field">
          <span>Y 分量 v(x, y)</span>
          <input className="input mono" value={spec.v} onChange={(e) => commit({ ...spec, v: e.target.value })} />
        </label>
      </div>
      <div className="sde-builder-grid">
        <div className="sde-field">
          <span>X 区间</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <input type="number" className="input mono" value={spec.xlim[0]} onChange={(e) => commit({ ...spec, xlim: [Number(e.target.value) || 0, spec.xlim[1]] })} />
            <input type="number" className="input mono" value={spec.xlim[1]} onChange={(e) => commit({ ...spec, xlim: [spec.xlim[0], Number(e.target.value) || 0] })} />
          </div>
        </div>
        <div className="sde-field">
          <span>Y 区间</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <input type="number" className="input mono" value={spec.ylim[0]} onChange={(e) => commit({ ...spec, ylim: [Number(e.target.value) || 0, spec.ylim[1]] })} />
            <input type="number" className="input mono" value={spec.ylim[1]} onChange={(e) => commit({ ...spec, ylim: [spec.ylim[0], Number(e.target.value) || 0] })} />
          </div>
        </div>
      </div>
    </div>
  );
};

const WAVE_BRUSHES = [
  { ch: '0', label: '0 低电平' },
  { ch: '1', label: '1 高电平' },
  { ch: 'p', label: 'p 上升时钟' },
  { ch: 'n', label: 'n 下降时钟' },
  { ch: '3', label: '3 黄总线块' },
  { ch: '4', label: '4 蓝总线块' },
  { ch: '5', label: '5 绿总线块' },
  { ch: '=', label: '= 标准总线' },
  { ch: 'x', label: 'x 不定态' },
  { ch: 'z', label: 'z 高阻态' },
  { ch: '.', label: '. 延续拍' },
];

export const WaveDromBuilder: React.FC<BuilderProps> = ({ code, onChangeCode }) => {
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
      <div className="sde-builder-grid">
        <label className="sde-field">
          <span>时序图标题</span>
          <input className="input" value={spec.title} onChange={(e) => commit({ ...spec, title: e.target.value })} placeholder="例如：SPI 总线读写时序" />
        </label>
        <label className="sde-field">
          <span>周期宽倍数 (hscale)</span>
          <select className="select" value={String(spec.hscale)} onChange={(e) => commit({ ...spec, hscale: Number(e.target.value) || 1 })}>
            <option value="1">1x (紧凑)</option>
            <option value="1.5">1.5x (标准)</option>
            <option value="2">2x (加宽)</option>
          </select>
        </label>
      </div>

      <div className="sde-chip-row">
        <span className="sde-chip-label">波形画笔（点击下方格子填涂）：</span>
        {WAVE_BRUSHES.map((b) => (
          <button
            key={b.ch}
            type="button"
            className={`btn btn-sm ${brush === b.ch ? 'btn-primary' : ''}`}
            onClick={() => setBrush(b.ch)}
          >
            {b.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <strong style={{ fontSize: 12.5 }}>交互式波形节拍网格 ({maxLen} 拍)</strong>
          <button type="button" className="btn btn-sm" onClick={() => adjustLength(-1)}>-1 拍</button>
          <button type="button" className="btn btn-sm" onClick={() => adjustLength(1)}>+1 拍</button>
        </div>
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
          <Plus size={13} /> 添加信号轨
        </button>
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
                  style={{ width: 96, padding: '4px 6px', fontSize: 12 }}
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
                      title={`第 ${cIdx} 拍：${ch}（点击涂为 ${brush}）`}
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
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>总线文本标签（逗号分隔）：</span>
                  <input
                    className="input mono"
                    style={{ flex: 1, padding: '3px 7px', fontSize: 11.5 }}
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

export const VegaLiteBuilder: React.FC<BuilderProps> = ({ code, onChangeCode }) => {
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
      <div className="sde-builder-grid">
        <label className="sde-field">
          <span>图表标题</span>
          <input className="input" value={spec.title} onChange={(e) => commit({ ...spec, title: e.target.value })} placeholder="实验统计图" />
        </label>
        <div className="sde-field">
          <span>图形类型</span>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {(['bar', 'line', 'point', 'area', 'tick'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`btn btn-sm ${spec.mark === m ? 'btn-primary' : ''}`}
                onClick={() => commit({ ...spec, mark: m })}
              >
                {m === 'bar' ? '柱状' : m === 'line' ? '折线' : m === 'point' ? '散点' : m === 'area' ? '面积' : '刻度'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="sde-builder-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        <label className="sde-field">
          <span>X 轴字段 / 类型</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <select className="select" value={spec.xField} onChange={(e) => commit({ ...spec, xField: e.target.value })}>
              {spec.columns.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className="select" value={spec.xType} onChange={(e) => commit({ ...spec, xType: e.target.value as any })}>
              <option value="nominal">分类</option>
              <option value="ordinal">有序</option>
              <option value="quantitative">数值</option>
              <option value="temporal">时间</option>
            </select>
          </div>
        </label>
        <label className="sde-field">
          <span>Y 轴字段 / 类型</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <select className="select" value={spec.yField} onChange={(e) => commit({ ...spec, yField: e.target.value })}>
              {spec.columns.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className="select" value={spec.yType} onChange={(e) => commit({ ...spec, yType: e.target.value as any })}>
              <option value="quantitative">数值</option>
              <option value="nominal">分类</option>
              <option value="ordinal">有序</option>
              <option value="temporal">时间</option>
            </select>
          </div>
        </label>
        <label className="sde-field">
          <span>颜色分组字段（可选）</span>
          <select className="select" value={spec.colorField} onChange={(e) => commit({ ...spec, colorField: e.target.value })}>
            <option value="">不分组</option>
            {spec.columns.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input
            className="input"
            style={{ width: 110, padding: '4px 7px', fontSize: 12 }}
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            placeholder="新列名"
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
            + 加列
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
          <Plus size={13} /> 添加数据行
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
              <th style={{ width: 42 }}>操作</th>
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
