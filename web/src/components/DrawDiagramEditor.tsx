import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Circle,
  Copy,
  Diamond,
  Eraser,
  Grid,
  Minus,
  MousePointer2,
  Pencil,
  Redo2,
  RotateCcw,
  Square,
  Star,
  Trash2,
  Triangle,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { getDiagramPalette } from '../utils/engineeringSvg';
import { DrawDocModel, DrawItem, parseDraw, renderDrawItemSVG, serializeDraw } from '../utils/drawSvg';
import { useI18n } from '../i18n';

interface Props {
  code: string;
  theme: 'dark' | 'light';
  onChangeCode: (next: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClearAll?: () => void;
}

type PaintTool =
  | 'select'
  | 'pen'
  | 'eraser'
  | 'line'
  | 'arrow'
  | 'polyline'
  | 'polygon'
  | 'rect'
  | 'round_rect'
  | 'ellipse'
  | 'triangle'
  | 'diamond'
  | 'star'
  | 'text';

const PAINT_SWATCHES = [
  '#111827', '#64748b', '#ef4444', '#f97316', '#eab308',
  '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#ffffff',
];

function simplifyFreehand(pts: [number, number][], minDist = 4.5): [number, number][] {
  if (pts.length <= 2) return pts;
  const out: [number, number][] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = out[out.length - 1];
    if (Math.hypot(pts[i][0] - prev[0], pts[i][1] - prev[1]) >= minDist) {
      out.push(pts[i]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function itemBoundingBox(it: DrawItem): { x: number; y: number; w: number; h: number } {
  if (it.points.length > 0) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [px, py] of it.points) {
      minX = Math.min(minX, px);
      minY = Math.min(minY, py);
      maxX = Math.max(maxX, px);
      maxY = Math.max(maxY, py);
    }
    return { x: minX - 4, y: minY - 4, w: Math.max(12, maxX - minX + 8), h: Math.max(12, maxY - minY + 8) };
  }
  if (it.cmd === 'line' || it.cmd === 'arrow') {
    const x = Math.min(it.x1, it.x2);
    const y = Math.min(it.y1, it.y2);
    return { x: x - 4, y: y - 4, w: Math.max(12, Math.abs(it.x2 - it.x1) + 8), h: Math.max(12, Math.abs(it.y2 - it.y1) + 8) };
  }
  if (it.cmd === 'ellipse') {
    return { x: it.x1 - it.w, y: it.y1 - it.h, w: it.w * 2, h: it.h * 2 };
  }
  if (it.cmd === 'circle' || it.cmd === 'star') {
    return { x: it.x1 - it.r, y: it.y1 - it.r, w: it.r * 2, h: it.r * 2 };
  }
  if (it.cmd === 'text') {
    return { x: it.x1 - 4, y: it.y1 - it.fs, w: Math.max(48, (it.label.length || 2) * it.fs * 0.72), h: it.fs * 1.4 };
  }
  return { x: it.x1, y: it.y1, w: it.w, h: it.h };
}

export const DrawDiagramEditor: React.FC<Props> = ({
  code,
  theme,
  onChangeCode,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClearAll,
}) => {
  const { tx } = useI18n();
  const pal = useMemo(() => getDiagramPalette(theme), [theme]);
  const doc = useMemo(() => parseDraw(code, pal.ink), [code, pal.ink]);

  const svgRef = useRef<SVGSVGElement>(null);
  const [tool, setTool] = useState<PaintTool>('pen');
  const [strokeCol, setStrokeCol] = useState<string>(pal.ink);
  const [fillCol, setFillCol] = useState<string>('none');
  const [strokeW, setStrokeW] = useState<number>(2.5);
  const [dashed, setDashed] = useState<boolean>(false);
  const [opacity, setOpacity] = useState<number>(1);
  const [selectedId, setSelectedId] = useState<string>('');
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [polyDraft, setPolyDraft] = useState<[number, number][]>([]);
  const [cursorPt, setCursorPt] = useState<[number, number]>([0, 0]);
  const [livePreview, setLivePreview] = useState<DrawItem | null>(null);
  const erasingRef = useRef<boolean>(false);
  const dragRef = useRef<{
    kind: 'pen' | 'shape' | 'move';
    startX: number;
    startY: number;
    pts?: [number, number][];
    origItem?: DrawItem;
  } | null>(null);

  const selected = doc.items.find((x) => x.id === selectedId) || null;
  const commitDoc = (next: DrawDocModel) => onChangeCode(serializeDraw(next));

  const toCanvasPt = (e: React.PointerEvent, shiftKey = false, anchor?: [number, number]): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [0, 0];
    const r = svg.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return [0, 0];
    let x = ((e.clientX - r.left) / r.width) * doc.canvasW;
    let y = ((e.clientY - r.top) / r.height) * doc.canvasH;
    if (showGrid && tool !== 'pen') {
      x = Math.round(x / 10) * 10;
      y = Math.round(y / 10) * 10;
    }
    if (shiftKey && anchor) {
      const dx = x - anchor[0];
      const dy = y - anchor[1];
      if (tool === 'line' || tool === 'arrow') {
        const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        const d = Math.hypot(dx, dy);
        x = anchor[0] + d * Math.cos(ang);
        y = anchor[1] + d * Math.sin(ang);
      } else {
        const s = Math.max(Math.abs(dx), Math.abs(dy));
        x = anchor[0] + (dx >= 0 ? s : -s);
        y = anchor[1] + (dy >= 0 ? s : -s);
      }
    }
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  };

  const makeDraftItem = (cmd: DrawItem['cmd'], round = 0): DrawItem => ({
    id: `d_${Date.now().toString(36)}`,
    cmd,
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    w: 0,
    h: 0,
    r: 0,
    points: [],
    label: '',
    stroke: strokeCol,
    fill: fillCol,
    sw: strokeW,
    dashed,
    both: false,
    arrow: cmd === 'arrow',
    round,
    opacity,
    fs: 16,
    bold: false,
    dir: 'up',
    pts: 5,
  });

  const buildShapeFromDrag = (sx: number, sy: number, ex: number, ey: number): DrawItem => {
    const x = Math.min(sx, ex);
    const y = Math.min(sy, ey);
    const w = Math.max(2, Math.abs(ex - sx));
    const h = Math.max(2, Math.abs(ey - sy));
    if (tool === 'line' || tool === 'arrow') {
      return { ...makeDraftItem(tool), x1: sx, y1: sy, x2: ex, y2: ey };
    }
    if (tool === 'ellipse') {
      return { ...makeDraftItem('ellipse'), x1: (sx + ex) / 2, y1: (sy + ey) / 2, w: w / 2, h: h / 2 };
    }
    if (tool === 'star') {
      return { ...makeDraftItem('star'), x1: (sx + ex) / 2, y1: (sy + ey) / 2, r: Math.max(6, Math.max(w, h) / 2) };
    }
    if (tool === 'round_rect') {
      return { ...makeDraftItem('rect', 12), x1: x, y1: y, w, h };
    }
    if (tool === 'triangle' || tool === 'diamond') {
      return { ...makeDraftItem(tool), x1: x, y1: y, w, h };
    }
    return { ...makeDraftItem('rect'), x1: x, y1: y, w, h };
  };

  const finishPolyDraft = () => {
    const pts = polyDraft;
    setPolyDraft([]);
    if (tool === 'polyline' && pts.length >= 2) {
      const it: DrawItem = { ...makeDraftItem('polyline'), points: pts, x1: pts[0][0], y1: pts[0][1], arrow: false };
      commitDoc({ ...doc, items: [...doc.items, it] });
      setSelectedId(it.id);
    } else if (tool === 'polygon' && pts.length >= 3) {
      const it: DrawItem = { ...makeDraftItem('polygon'), points: pts, x1: pts[0][0], y1: pts[0][1] };
      commitDoc({ ...doc, items: [...doc.items, it] });
      setSelectedId(it.id);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const [x, y] = toCanvasPt(e);
    if (tool === 'eraser') {
      erasingRef.current = true;
      return;
    }
    if (tool === 'select') {
      if (e.target === e.currentTarget) setSelectedId('');
      return;
    }
    if (tool === 'text') {
      const it: DrawItem = { ...makeDraftItem('text'), x1: x, y1: y, label: tx('文本标注', 'Text Label'), stroke: strokeCol };
      commitDoc({ ...doc, items: [...doc.items, it] });
      setSelectedId(it.id);
      setTool('select');
      return;
    }
    if (tool === 'polyline' || tool === 'polygon') {
      setPolyDraft((p) => [...p, [x, y]]);
      return;
    }
    if (tool === 'pen') {
      const pts: [number, number][] = [[x, y]];
      dragRef.current = { kind: 'pen', startX: x, startY: y, pts };
      setLivePreview({ ...makeDraftItem('pen'), points: pts });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    dragRef.current = { kind: 'shape', startX: x, startY: y };
    setLivePreview(buildShapeFromDrag(x, y, x + 1, y + 1));
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const dr = dragRef.current;
    const anchor = dr ? ([dr.startX, dr.startY] as [number, number]) : undefined;
    const [x, y] = toCanvasPt(e, e.shiftKey, anchor);
    setCursorPt([x, y]);
    if (!dr) return;

    if (dr.kind === 'pen' && dr.pts) {
      dr.pts.push([x, y]);
      setLivePreview({ ...makeDraftItem('pen'), points: [...dr.pts] });
    } else if (dr.kind === 'shape') {
      setLivePreview(buildShapeFromDrag(dr.startX, dr.startY, x, y));
    } else if (dr.kind === 'move' && dr.origItem) {
      const dx = x - dr.startX;
      const dy = y - dr.startY;
      const orig = dr.origItem;
      const moved: DrawItem =
        orig.points.length > 0
          ? { ...orig, x1: orig.x1 + dx, y1: orig.y1 + dy, points: orig.points.map(([px, py]) => [px + dx, py + dy]) }
          : orig.cmd === 'line' || orig.cmd === 'arrow'
            ? { ...orig, x1: orig.x1 + dx, y1: orig.y1 + dy, x2: orig.x2 + dx, y2: orig.y2 + dy }
            : { ...orig, x1: orig.x1 + dx, y1: orig.y1 + dy };
      commitDoc({ ...doc, items: doc.items.map((it) => (it.id === orig.id ? moved : it)) });
    }
  };

  const handlePointerUp = () => {
    erasingRef.current = false;
    const dr = dragRef.current;
    dragRef.current = null;
    if (dr?.kind === 'pen' && dr.pts) {
      setLivePreview(null);
      const simp = simplifyFreehand(dr.pts);
      const it: DrawItem = { ...makeDraftItem('pen'), points: simp, x1: simp[0][0], y1: simp[0][1] };
      commitDoc({ ...doc, items: [...doc.items, it] });
      setSelectedId(it.id);
    } else if (dr?.kind === 'shape' && livePreview) {
      const done = livePreview;
      setLivePreview(null);
      const box = itemBoundingBox(done);
      if (box.w >= 5 || box.h >= 5) {
        commitDoc({ ...doc, items: [...doc.items, done] });
        setSelectedId(done.id);
      }
    }
  };

  const updateSelected = (patch: Partial<DrawItem>) => {
    if (!selected) return;
    commitDoc({
      ...doc,
      items: doc.items.map((x) => (x.id === selected.id ? { ...x, ...patch } : x)),
    });
  };

  const moveOrder = (dir: -1 | 1) => {
    if (!selected) return;
    const idx = doc.items.findIndex((x) => x.id === selected.id);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= doc.items.length) return;
    const copy = [...doc.items];
    const [m] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, m);
    commitDoc({ ...doc, items: copy });
  };

  const TOOLS: Array<{ id: PaintTool; label: string; icon: React.ReactNode }> = [
    { id: 'select', label: tx('选择/移动', 'Select/Move'), icon: <MousePointer2 size={13} /> },
    { id: 'pen', label: tx('画笔', 'Pen'), icon: <Pencil size={13} /> },
    { id: 'eraser', label: tx('橡皮', 'Eraser'), icon: <Eraser size={13} /> },
    { id: 'line', label: tx('直线', 'Line'), icon: <Minus size={13} /> },
    { id: 'arrow', label: tx('箭头', 'Arrow'), icon: <ArrowUpRight size={13} /> },
    { id: 'polyline', label: tx('折线', 'Polyline'), icon: <Minus size={13} /> },
    { id: 'polygon', label: tx('多边形', 'Polygon'), icon: <Triangle size={13} /> },
    { id: 'rect', label: tx('矩形', 'Rect'), icon: <Square size={13} /> },
    { id: 'round_rect', label: tx('圆角框', 'Rounded Box'), icon: <Square size={13} /> },
    { id: 'ellipse', label: tx('椭圆/圆', 'Ellipse/Circle'), icon: <Circle size={13} /> },
    { id: 'triangle', label: tx('三角', 'Triangle'), icon: <Triangle size={13} /> },
    { id: 'diamond', label: tx('菱形', 'Diamond'), icon: <Diamond size={13} /> },
    { id: 'star', label: tx('星形', 'Star'), icon: <Star size={13} /> },
    { id: 'text', label: tx('文字', 'Text'), icon: <Type size={13} /> },
  ];

  return (
    <div className="sde-shell">
      <div className="sde-toolbar">
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`btn btn-sm ${tool === t.id ? 'btn-primary' : ''}`}
              onClick={() => {
                setPolyDraft([]);
                setTool(t.id);
              }}
              title={t.label}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginLeft: 'auto', flexWrap: 'wrap' }}>
          {polyDraft.length > 0 && (
            <>
              <button type="button" className="btn btn-sm btn-primary" onClick={finishPolyDraft}>
                <Check size={13} /> {tx('完成', 'Finish')} ({polyDraft.length})
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setPolyDraft([])}>
                <X size={13} /> {tx('取消', 'Cancel')}
              </button>
            </>
          )}
          <button type="button" className={`btn btn-sm ${showGrid ? 'btn-primary' : ''}`} onClick={() => setShowGrid(!showGrid)} title={tx('参考网格与吸附', 'Grid & Snap')}>
            <Grid size={13} />
          </button>
          <button type="button" className="btn btn-sm" disabled={!canUndo} onClick={onUndo} title={tx('撤销', 'Undo')}><Undo2 size={13} /></button>
          <button type="button" className="btn btn-sm" disabled={!canRedo} onClick={onRedo} title={tx('重做', 'Redo')}><Redo2 size={13} /></button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={() => {
              onChangeCode(`title: ${doc.title || tx('自定义绘图', 'Custom Drawing')}\ncanvas ${doc.canvasW} ${doc.canvasH}`);
              setSelectedId('');
              onClearAll?.();
            }}
            title={tx('清空画板', 'Clear Canvas')}
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      <div className="sde-workbench">
        {/* Left Paint Brushes & Colors Panel */}
        <div className="sde-toolbox">
          <div className="sde-field" style={{ gap: 5 }}>
            <span style={{ fontWeight: 600 }}>{tx('描边颜色 (颜色 1)', 'Stroke (Color 1)')}</span>
            <div className="sde-color-row">
              {PAINT_SWATCHES.map((c) => (
                <button
                  key={`s_${c}`}
                  type="button"
                  className={`sde-color-dot ${strokeCol === c ? 'active' : ''}`}
                  style={{ background: c, borderColor: c === '#ffffff' ? '#cbd5e1' : 'transparent' }}
                  onClick={() => {
                    setStrokeCol(c);
                    if (selected) updateSelected({ stroke: c });
                  }}
                />
              ))}
              <input
                type="color"
                value={strokeCol.startsWith('#') ? strokeCol : '#111827'}
                onChange={(e) => {
                  setStrokeCol(e.target.value);
                  if (selected) updateSelected({ stroke: e.target.value });
                }}
                style={{ width: 22, height: 22, padding: 0, border: 'none', background: 'transparent' }}
              />
            </div>
          </div>

          <div className="sde-field" style={{ gap: 5, marginTop: 10 }}>
            <span style={{ fontWeight: 600 }}>{tx('图形填充 (颜色 2)', 'Fill (Color 2)')}</span>
            <button
              type="button"
              className={`btn btn-sm ${fillCol === 'none' ? 'btn-primary' : ''}`}
              onClick={() => {
                setFillCol('none');
                if (selected) updateSelected({ fill: 'none' });
              }}
            >
              {tx('透明 (无填充)', 'Transparent (No Fill)')}
            </button>
            <div className="sde-color-row">
              {PAINT_SWATCHES.map((c) => (
                <button
                  key={`f_${c}`}
                  type="button"
                  className={`sde-color-dot ${fillCol === c ? 'active' : ''}`}
                  style={{ background: c, borderColor: c === '#ffffff' ? '#cbd5e1' : 'transparent' }}
                  onClick={() => {
                    setFillCol(c);
                    if (selected) updateSelected({ fill: c });
                  }}
                />
              ))}
              <input
                type="color"
                value={fillCol.startsWith('#') ? fillCol : '#fef08a'}
                onChange={(e) => {
                  setFillCol(e.target.value);
                  if (selected) updateSelected({ fill: e.target.value });
                }}
                style={{ width: 22, height: 22, padding: 0, border: 'none', background: 'transparent' }}
              />
            </div>
          </div>

          <div className="sde-field" style={{ gap: 4, marginTop: 10 }}>
            <span style={{ fontWeight: 600 }}>{tx(`粗细 (${strokeW} px)`, `Width (${strokeW} px)`)}</span>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {[1, 2.5, 4, 6, 9].map((w) => (
                <button
                  key={w}
                  type="button"
                  className={`btn btn-sm ${Math.abs(strokeW - w) < 0.3 ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setStrokeW(w);
                    if (selected) updateSelected({ sw: w });
                  }}
                >
                  {w}
                </button>
              ))}
            </div>
            <label className="sde-flag-chk" style={{ marginTop: 4 }}>
              <input
                type="checkbox"
                checked={dashed}
                onChange={(e) => {
                  setDashed(e.target.checked);
                  if (selected) updateSelected({ dashed: e.target.checked });
                }}
              />
              {tx('虚线轮廓', 'Dashed Stroke')}
            </label>
            <div className="sde-field" style={{ marginTop: 4 }}>
              <span>{tx(`不透明度 (${Math.round(opacity * 100)}%)`, `Opacity (${Math.round(opacity * 100)}%)`)}</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={opacity}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setOpacity(val);
                  if (selected) updateSelected({ opacity: val });
                }}
              />
            </div>
          </div>
        </div>

        {/* Center MSPaint Interactive Canvas */}
        <div className="sde-canvas-wrap">
          <svg
            ref={svgRef}
            className={`sde-canvas-svg ${tool !== 'select' ? 'is-crosshair' : ''}`}
            viewBox={`0 0 ${doc.canvasW} ${doc.canvasH}`}
            style={{ background: doc.customBg || pal.bg }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onDoubleClick={() => {
              if (polyDraft.length > 0) finishPolyDraft();
            }}
          >
            {showGrid && (
              <g opacity={0.16} pointerEvents="none">
                {Array.from({ length: Math.floor(doc.canvasW / 20) + 1 }).map((_, i) => (
                  <line key={`vx${i}`} x1={i * 20} y1={0} x2={i * 20} y2={doc.canvasH} stroke={pal.muted} strokeWidth={i % 2 === 0 ? 0.8 : 0.4} />
                ))}
                {Array.from({ length: Math.floor(doc.canvasH / 20) + 1 }).map((_, i) => (
                  <line key={`hy${i}`} x1={0} y1={i * 20} x2={doc.canvasW} y2={i * 20} stroke={pal.muted} strokeWidth={i % 2 === 0 ? 0.8 : 0.4} />
                ))}
              </g>
            )}

            {doc.items.map((it) => {
              const box = itemBoundingBox(it);
              const isSel = it.id === selectedId;
              return (
                <g
                  key={it.id}
                  style={{ cursor: tool === 'select' ? 'move' : tool === 'eraser' ? 'cell' : 'inherit' }}
                  onPointerEnter={() => {
                    if (tool === 'eraser' && erasingRef.current) {
                      commitDoc({ ...doc, items: doc.items.filter((x) => x.id !== it.id) });
                    }
                  }}
                  onPointerDown={(ev) => {
                    if (tool === 'eraser') {
                      ev.stopPropagation();
                      erasingRef.current = true;
                      commitDoc({ ...doc, items: doc.items.filter((x) => x.id !== it.id) });
                      return;
                    }
                    if (tool !== 'select') return;
                    ev.stopPropagation();
                    setSelectedId(it.id);
                    const [px, py] = toCanvasPt(ev);
                    dragRef.current = { kind: 'move', startX: px, startY: py, origItem: { ...it, points: [...it.points] } };
                    svgRef.current?.setPointerCapture(ev.pointerId);
                  }}
                >
                  <g dangerouslySetInnerHTML={{ __html: renderDrawItemSVG(it) }} />
                  <rect
                    x={box.x}
                    y={box.y}
                    width={box.w}
                    height={box.h}
                    fill="transparent"
                    stroke={isSel ? pal.accent : 'none'}
                    strokeWidth={1.4}
                    strokeDasharray={isSel ? '4,3' : undefined}
                  />
                </g>
              );
            })}

            {livePreview && <g pointerEvents="none" dangerouslySetInnerHTML={{ __html: renderDrawItemSVG(livePreview) }} />}
            {polyDraft.length > 0 && (
              <polyline
                points={[...polyDraft, cursorPt].map(([x, y]) => `${x},${y}`).join(' ')}
                fill={tool === 'polygon' && fillCol !== 'none' ? fillCol : 'none'}
                fillOpacity={0.25}
                stroke={strokeCol}
                strokeWidth={strokeW}
                strokeDasharray="5,3"
                pointerEvents="none"
              />
            )}
          </svg>

          <div className="sde-canvas-hud">
            <span className="mono">({cursorPt[0]}, {cursorPt[1]})</span>
            <span>{tx('画布', 'Canvas')}: {doc.canvasW} × {doc.canvasH} px</span>
            <span>{tx('图形数', 'Shapes')}: {doc.items.length}</span>
            <span style={{ color: 'var(--text-faint)' }}>{tx('提示: 按住 Shift 绘制正圆/正方形/水平垂直线', 'Tip: Hold Shift for circles, squares, or 45° lines')}</span>
          </div>
        </div>

        {/* Right Layer & Properties Inspector */}
        <div className="sde-inspector">
          {!selected ? (
            <div className="sde-insp-body">
              <div className="sde-insp-head"><strong>{tx('画板属性与图层', 'Canvas & Layers')}</strong></div>
              <div className="sde-field">
                <span>{tx('标题', 'Title')}</span>
                <input className="input" value={doc.title} onChange={(e) => commitDoc({ ...doc, title: e.target.value })} placeholder={tx('画板标题', 'Canvas title')} />
              </div>
              <div className="sde-coord-grid">
                <div className="sde-field"><span>{tx('宽 W', 'Width')}</span><input type="number" className="input mono" value={doc.canvasW} onChange={(e) => commitDoc({ ...doc, canvasW: Math.max(160, Number(e.target.value) || 640) })} /></div>
                <div className="sde-field"><span>{tx('高 H', 'Height')}</span><input type="number" className="input mono" value={doc.canvasH} onChange={(e) => commitDoc({ ...doc, canvasH: Math.max(120, Number(e.target.value) || 400) })} /></div>
              </div>
              <div className="sde-field">
                <span>{tx('画布背景色', 'Canvas Background')}</span>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input type="color" value={doc.customBg || '#ffffff'} onChange={(e) => commitDoc({ ...doc, customBg: e.target.value })} />
                  <button type="button" className="btn btn-sm" onClick={() => commitDoc({ ...doc, customBg: '' })}>{tx('跟随主题', 'Follow Theme')}</button>
                </div>
              </div>
              <div className="sde-outline-list" style={{ marginTop: 6 }}>
                {doc.items.map((it) => (
                  <button key={it.id} type="button" className="sde-outline-item" onClick={() => setSelectedId(it.id)}>
                    <span>{it.cmd}</span>
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>{it.label ? it.label.slice(0, 10) : `sw=${it.sw}`}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="sde-insp-body">
              <div className="sde-insp-head">
                <strong>{tx('选中', 'Selected')}: {selected.cmd}</strong>
                <div style={{ display: 'flex', gap: 3 }}>
                  <button type="button" className="btn btn-sm" onClick={() => moveOrder(-1)} title={tx('下移一层', 'Move Down')}><ArrowDown size={11} /></button>
                  <button type="button" className="btn btn-sm" onClick={() => moveOrder(1)} title={tx('上移一层', 'Move Up')}><ArrowUp size={11} /></button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      const c = { ...selected, id: `d_${Date.now().toString(36)}`, x1: selected.x1 + 14, y1: selected.y1 + 14, x2: selected.x2 + 14, y2: selected.y2 + 14, points: selected.points.map(([px, py]) => [px + 14, py + 14] as [number, number]) };
                      commitDoc({ ...doc, items: [...doc.items, c] });
                      setSelectedId(c.id);
                    }}
                    title={tx('复制', 'Duplicate')}
                  >
                    <Copy size={11} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => {
                      commitDoc({ ...doc, items: doc.items.filter((x) => x.id !== selected.id) });
                      setSelectedId('');
                    }}
                    title={tx('删除', 'Delete')}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>

              {(selected.cmd !== 'pen' && selected.cmd !== 'polyline' && selected.cmd !== 'polygon') && (
                <div className="sde-field">
                  <span>{selected.cmd === 'text' ? tx('文字内容 (支持 $LaTeX$)', 'Text (supports $LaTeX$)') : tx('内置标注文字', 'Embedded Label')}</span>
                  <input className="input" value={selected.label} onChange={(e) => updateSelected({ label: e.target.value })} />
                </div>
              )}

              <div className="sde-coord-grid">
                <div className="sde-field"><span>{tx('描边色', 'Stroke')}</span><input type="color" value={selected.stroke.startsWith('#') ? selected.stroke : '#111827'} onChange={(e) => updateSelected({ stroke: e.target.value })} style={{ width: '100%', height: 26 }} /></div>
                {selected.cmd !== 'pen' && selected.cmd !== 'line' && selected.cmd !== 'arrow' && selected.cmd !== 'polyline' && selected.cmd !== 'text' && (
                  <div className="sde-field">
                    <span>{tx('填充色', 'Fill')}</span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <input type="color" value={selected.fill.startsWith('#') ? selected.fill : '#fef08a'} onChange={(e) => updateSelected({ fill: e.target.value })} style={{ flex: 1, height: 26 }} />
                      <button type="button" className="btn btn-sm" onClick={() => updateSelected({ fill: 'none' })}>{tx('无', 'None')}</button>
                    </div>
                  </div>
                )}
              </div>

              {selected.cmd === 'text' ? (
                <div className="sde-coord-grid">
                  <div className="sde-field"><span>{tx('字号', 'Font Size')}</span><input type="number" className="input mono" value={selected.fs} onChange={(e) => updateSelected({ fs: Math.max(9, Number(e.target.value) || 15) })} /></div>
                  <label className="sde-flag-chk" style={{ alignSelf: 'end', paddingBottom: 4 }}>
                    <input type="checkbox" checked={selected.bold} onChange={(e) => updateSelected({ bold: e.target.checked })} />
                    {tx('粗体', 'Bold')}
                  </label>
                </div>
              ) : (
                <div className="sde-coord-grid">
                  <div className="sde-field"><span>{tx('线宽', 'Stroke W')}</span><input type="number" step={0.5} min={0.5} max={16} className="input mono" value={selected.sw} onChange={(e) => updateSelected({ sw: Math.max(0.5, Number(e.target.value) || 2) })} /></div>
                  <label className="sde-flag-chk" style={{ alignSelf: 'end', paddingBottom: 4 }}>
                    <input type="checkbox" checked={selected.dashed} onChange={(e) => updateSelected({ dashed: e.target.checked })} />
                    {tx('虚线', 'Dashed')}
                  </label>
                </div>
              )}

              {(selected.cmd === 'rect' || selected.cmd === 'triangle' || selected.cmd === 'diamond' || selected.cmd === 'ellipse') && (
                <div className="sde-coord-grid">
                  <div className="sde-field"><span>X</span><input type="number" className="input mono" value={selected.x1} onChange={(e) => updateSelected({ x1: Number(e.target.value) || 0 })} /></div>
                  <div className="sde-field"><span>Y</span><input type="number" className="input mono" value={selected.y1} onChange={(e) => updateSelected({ y1: Number(e.target.value) || 0 })} /></div>
                  <div className="sde-field"><span>{selected.cmd === 'ellipse' ? 'Rx' : tx('宽 W', 'W')}</span><input type="number" className="input mono" value={selected.w} onChange={(e) => updateSelected({ w: Math.max(4, Number(e.target.value) || 20) })} /></div>
                  <div className="sde-field"><span>{selected.cmd === 'ellipse' ? 'Ry' : tx('高 H', 'H')}</span><input type="number" className="input mono" value={selected.h} onChange={(e) => updateSelected({ h: Math.max(4, Number(e.target.value) || 20) })} /></div>
                </div>
              )}

              {selected.cmd === 'rect' && (
                <div className="sde-field"><span>{tx('圆角半径', 'Corner Radius')}</span><input type="number" min={0} className="input mono" value={selected.round} onChange={(e) => updateSelected({ round: Math.max(0, Number(e.target.value) || 0) })} /></div>
              )}
              {(selected.cmd === 'circle' || selected.cmd === 'star') && (
                <div className="sde-coord-grid">
                  <div className="sde-field"><span>{tx('半径 R', 'Radius R')}</span><input type="number" min={4} className="input mono" value={selected.r} onChange={(e) => updateSelected({ r: Math.max(4, Number(e.target.value) || 20) })} /></div>
                  {selected.cmd === 'star' && <div className="sde-field"><span>{tx('角数', 'Points')}</span><input type="number" min={3} max={12} className="input mono" value={selected.pts} onChange={(e) => updateSelected({ pts: Math.max(3, Number(e.target.value) || 5) })} /></div>}
                </div>
              )}
              {(selected.cmd === 'arrow' || selected.cmd === 'line') && (
                <label className="sde-flag-chk">
                  <input type="checkbox" checked={selected.both} onChange={(e) => updateSelected({ both: e.target.checked, cmd: e.target.checked ? 'arrow' : selected.cmd })} />
                  {tx('双向箭头', 'Bidirectional Arrow')}
                </label>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
