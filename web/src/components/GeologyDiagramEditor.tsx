import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Compass,
  Copy,
  Grid,
  ImagePlus,
  Map as MapIcon,
  MousePointer2,
  Redo2,
  RotateCcw,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { getDiagramPalette } from '../utils/engineeringSvg';
import { CustomSelect } from './CustomSelect';
import { translateText, useI18n } from '../i18n';
import {
  GEO_LINE_OPTIONS,
  GEO_LITHO_OPTIONS,
  GEO_MARKER_OPTIONS,
  GeoDocModel,
  GeoItem,
  geoDefaultFill,
  parseGeology,
  renderGeoElements,
  serializeGeology,
} from '../utils/geologySvg';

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

type GeoTool = 'select' | 'geoline' | 'map_poly' | 'strata_rect' | 'map_marker' | 'compass' | 'scalebar' | 'legend' | 'label';

const GEO_QUICK_COLORS = ['#dc2626', '#ea580c', '#d97706', '#16a34a', '#0284c7', '#7c3aed', '#111827', '#64748b'];

function fileToCompressedDataUrl(file: File, maxDim = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(translateText('读取图片失败', 'Failed to read image')));
    reader.onload = () => {
      const url = String(reader.result || '');
      if (file.type === 'image/svg+xml' || url.length < 180000) {
        resolve(url);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const cw = Math.max(1, Math.round(img.width * scale));
        const ch = Math.max(1, Math.round(img.height * scale));
        const cvs = document.createElement('canvas');
        cvs.width = cw;
        cvs.height = ch;
        const ctx = cvs.getContext('2d');
        if (!ctx) {
          resolve(url);
          return;
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve(cvs.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => resolve(url);
      img.src = url;
    };
    reader.readAsDataURL(file);
  });
}

const GEO_LABEL_EN: Record<string, string> = {
  sandstone: 'Sandstone',
  shale: 'Shale / Mudstone',
  limestone: 'Limestone',
  dolomite: 'Dolomite',
  conglomerate: 'Conglomerate',
  granite: 'Granite',
  basalt: 'Basalt',
  metamorphic: 'Metamorphic Rock',
  coal: 'Coal Seam',
  loess: 'Loess',
  evaporite: 'Evaporite',
  alluvium: 'Alluvium',
  solid: 'Solid Lithology',
  normal_fault: 'Normal Fault',
  reverse_fault: 'Reverse Fault',
  thrust: 'Thrust Fault',
  strike_slip: 'Strike-Slip Fault',
  fault: 'Measured Fault',
  inferred: 'Inferred / Concealed Boundary',
  anticline: 'Anticline Axis',
  syncline: 'Syncline Axis',
  unconformity: 'Unconformity',
  contact: 'Geological Contact',
  contour: 'Contour Line',
  section_line: 'Cross-Section Line A-A′',
  river: 'River / Drainage',
  strike_dip: 'Strike & Dip ┬',
  strike_vert: 'Vertical Bedding ┼',
  strike_horiz: 'Horizontal Bedding ⊕',
  overturned: 'Overturned Bedding',
  well: 'Borehole ☉',
  oil_well: 'Oil & Gas Well ◉',
  dry_well: 'Dry Well ⊕',
  volcano: 'Volcano ▲',
  earthquake: 'Epicenter / Station ✦',
  beachball: 'Focal Mechanism',
  mine: 'Mining Sample ⚒',
  fossil: 'Fossil Site',
  sample: 'Rock Sample ◆',
  spring: 'Spring',
  city: 'Station / City ◎',
};

export const GeologyDiagramEditor: React.FC<Props> = ({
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
  const geoOptLabel = (opt: { value: string; label: string }) => tx(opt.label, GEO_LABEL_EN[opt.value] || opt.label);
  const doc = useMemo(() => parseGeology(code), [code]);
  const { defs, layers } = useMemo(() => renderGeoElements(doc, pal), [doc, pal]);

  const svgRef = useRef<SVGSVGElement>(null);
  const [tool, setTool] = useState<GeoTool>('select');
  const [activeLineKind, setActiveLineKind] = useState<string>('normal_fault');
  const [activeLitho, setActiveLitho] = useState<string>('sandstone');
  const [activeMarker, setActiveMarker] = useState<string>('strike_dip');
  const [selectedId, setSelectedId] = useState<string>('');
  const [snapGrid, setSnapGrid] = useState<boolean>(true);
  const [draftPts, setDraftPts] = useState<[number, number][]>([]);
  const [draftRect, setDraftRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [cursorPt, setCursorPt] = useState<[number, number]>([0, 0]);
  const dragRef = useRef<{
    kind: 'move' | 'resize' | 'vertex' | 'rect_draw';
    id?: string;
    vIdx?: number;
    startX: number;
    startY: number;
    origItem?: GeoItem;
  } | null>(null);

  const selected = doc.items.find((it) => it.id === selectedId) || null;
  const commitDoc = (next: GeoDocModel) => onChangeCode(serializeGeology(next));

  const toCanvasPt = (e: React.PointerEvent): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [0, 0];
    const r = svg.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return [0, 0];
    let x = ((e.clientX - r.left) / r.width) * doc.canvasW;
    let y = ((e.clientY - r.top) / r.height) * doc.canvasH;
    if (snapGrid) {
      x = Math.round(x / 5) * 5;
      y = Math.round(y / 5) * 5;
    }
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  };

  const makeItemBase = (cmd: GeoItem['cmd']): GeoItem => ({
    id: `g_${Date.now().toString(36)}`,
    cmd,
    kind: '',
    x: 80,
    y: 80,
    w: 160,
    h: 60,
    r: 20,
    points: [],
    label: '',
    litho: '',
    color: '',
    stroke: '',
    sw: 2.0,
    opacity: 0.92,
    dashed: false,
    graticule: true,
    strike: 25,
    dip: 32,
    sense: 'right',
    side: 'right',
    size: 1.0,
    fs: 13,
    bold: false,
    lat0: 15,
    lon0: 70,
    spanLat: 40,
    spanLon: 65,
    itemsRaw: '',
  });

  const handleUploadMapImage = async (file: File) => {
    const dataUri = await fileToCompressedDataUrl(file);
    const it: GeoItem = {
      ...makeItemBase('map_image'),
      x: 45,
      y: 30,
      w: Math.max(240, doc.canvasW - 90),
      h: Math.max(170, doc.canvasH - 65),
      label: dataUri,
      opacity: 0.9,
    };
    commitDoc({ ...doc, items: [it, ...doc.items] });
    setSelectedId(it.id);
    setTool('select');
  };

  const clearAllCanvas = () => {
    setDraftPts([]);
    setDraftRect(null);
    setSelectedId('');
    dragRef.current = null;
    onChangeCode(`canvas ${doc.canvasW || 680} ${doc.canvasH || 420}`);
    onClearAll?.();
  };

  const removeImportedBasemaps = () => {
    const nextItems = doc.items.filter((x) => x.cmd !== 'map_image' && x.cmd !== 'map_base');
    if (selected && (selected.cmd === 'map_image' || selected.cmd === 'map_base')) {
      setSelectedId('');
    }
    commitDoc({ ...doc, items: nextItems });
  };

  const insertLegendAuto = () => {
    const tokens: string[] = [];
    const seen = new Set<string>();
    for (const it of doc.items) {
      if ((it.cmd === 'strata_rect' || it.cmd === 'map_poly') && (it.litho || it.color)) {
        const name = (it.label || it.litho || tx('地层', 'Stratum')).slice(0, 12);
        const kind = it.litho || 'solid';
        const col = it.color || geoDefaultFill(kind);
        const key = `${name}:${kind}`;
        if (!seen.has(key)) {
          seen.add(key);
          tokens.push(`${name}:${kind}:${col}`);
        }
      } else if (it.cmd === 'geoline') {
        const meta = GEO_LINE_OPTIONS.find((l) => l.value === it.kind);
        const name = (it.label || (meta ? geoOptLabel(meta) : it.kind)).slice(0, 12);
        const col = it.stroke || meta?.color || '#dc2626';
        const key = `${name}:${it.kind}`;
        if (!seen.has(key)) {
          seen.add(key);
          tokens.push(`${name}:${it.kind}:${col}`);
        }
      } else if (it.cmd === 'map_marker') {
        const meta = GEO_MARKER_OPTIONS.find((m) => m.value === it.kind);
        const name = (it.label || (meta ? geoOptLabel(meta) : it.kind)).slice(0, 12);
        const key = `${name}:${it.kind}`;
        if (!seen.has(key)) {
          seen.add(key);
          tokens.push(`${name}:${it.kind}:${it.color || '#111827'}`);
        }
      }
      if (tokens.length >= 6) break;
    }
    const itemsRaw =
      tokens.length > 0
        ? tokens.join('; ')
        : tx('砂岩:sandstone:#fde68a; 灰岩:limestone:#bae6fd; 正断层:normal_fault:#dc2626', 'Sandstone:sandstone:#fde68a; Limestone:limestone:#bae6fd; Normal Fault:normal_fault:#dc2626');
    const it: GeoItem = {
      ...makeItemBase('legend'),
      x: doc.canvasW - 175,
      y: doc.canvasH - 145,
      w: 155,
      h: 120,
      label: tx('图例', 'Legend'),
      itemsRaw,
    };
    commitDoc({ ...doc, items: [...doc.items, it] });
    setSelectedId(it.id);
    setTool('select');
  };

  const finishDraftPoints = (ptsOverride?: [number, number][]) => {
    const pts = ptsOverride || draftPts;
    setDraftPts([]);
    if (tool === 'geoline' && pts.length >= 2) {
      const meta = GEO_LINE_OPTIONS.find((l) => l.value === activeLineKind);
      const it: GeoItem = {
        ...makeItemBase('geoline'),
        kind: activeLineKind,
        stroke: meta?.color || '#dc2626',
        points: pts,
        x: pts[0][0],
        y: pts[0][1],
      };
      commitDoc({ ...doc, items: [...doc.items, it] });
      setSelectedId(it.id);
    } else if (tool === 'map_poly' && pts.length >= 3) {
      const it: GeoItem = {
        ...makeItemBase('map_poly'),
        litho: activeLitho,
        color: geoDefaultFill(activeLitho),
        points: pts,
        x: pts[0][0],
        y: pts[0][1],
      };
      commitDoc({ ...doc, items: [...doc.items, it] });
      setSelectedId(it.id);
    }
  };

  const updateItem = (id: string, patch: Partial<GeoItem>) => {
    commitDoc({
      ...doc,
      items: doc.items.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    });
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const [x, y] = toCanvasPt(e);
    if (tool === 'select') {
      if (e.target === e.currentTarget) setSelectedId('');
      return;
    }
    if (tool === 'geoline' || tool === 'map_poly') {
      setDraftPts((prev) => [...prev, [x, y]]);
      return;
    }
    if (tool === 'strata_rect') {
      dragRef.current = { kind: 'rect_draw', startX: x, startY: y };
      setDraftRect({ x, y, w: 0, h: 0 });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (tool === 'map_marker') {
      const it: GeoItem = { ...makeItemBase('map_marker'), kind: activeMarker, x, y };
      commitDoc({ ...doc, items: [...doc.items, it] });
      setSelectedId(it.id);
      setTool('select');
    } else if (tool === 'compass') {
      const it: GeoItem = { ...makeItemBase('compass'), x, y, r: 22, label: 'N' };
      commitDoc({ ...doc, items: [...doc.items, it] });
      setSelectedId(it.id);
      setTool('select');
    } else if (tool === 'scalebar') {
      const it: GeoItem = { ...makeItemBase('scalebar'), x, y, w: 100, label: '50 km' };
      commitDoc({ ...doc, items: [...doc.items, it] });
      setSelectedId(it.id);
      setTool('select');
    } else if (tool === 'legend') {
      insertLegendAuto();
    } else if (tool === 'label') {
      const it: GeoItem = { ...makeItemBase('label'), x, y, label: tx('$J_2$ 地层', '$J_2$ Stratum'), fs: 13 };
      commitDoc({ ...doc, items: [...doc.items, it] });
      setSelectedId(it.id);
      setTool('select');
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const [x, y] = toCanvasPt(e);
    setCursorPt([x, y]);
    const dr = dragRef.current;
    if (!dr) return;

    if (dr.kind === 'rect_draw') {
      setDraftRect({
        x: Math.min(dr.startX, x),
        y: Math.min(dr.startY, y),
        w: Math.abs(x - dr.startX),
        h: Math.abs(y - dr.startY),
      });
      return;
    }
    const orig = dr.origItem;
    if (!orig) return;
    const dx = x - dr.startX;
    const dy = y - dr.startY;
    if (dr.kind === 'move') {
      if (orig.points.length > 0) {
        updateItem(orig.id, {
          x: orig.x + dx,
          y: orig.y + dy,
          points: orig.points.map(([px, py]) => [px + dx, py + dy]),
        });
      } else {
        updateItem(orig.id, { x: orig.x + dx, y: orig.y + dy });
      }
    } else if (dr.kind === 'resize') {
      updateItem(orig.id, {
        w: Math.max(24, orig.w + dx),
        h: Math.max(16, orig.h + dy),
      });
    } else if (dr.kind === 'vertex' && dr.vIdx !== undefined) {
      const nextPts = orig.points.map((p, idx) => (idx === dr.vIdx ? [x, y] as [number, number] : p));
      updateItem(orig.id, { points: nextPts, x: nextPts[0][0], y: nextPts[0][1] });
    }
  };

  const handleCanvasPointerUp = () => {
    const dr = dragRef.current;
    dragRef.current = null;
    if (dr?.kind === 'rect_draw' && draftRect) {
      const { x, y, w, h } = draftRect;
      setDraftRect(null);
      if (w >= 12 && h >= 10) {
        const it: GeoItem = {
          ...makeItemBase('strata_rect'),
          x,
          y,
          w,
          h,
          litho: activeLitho,
          color: geoDefaultFill(activeLitho),
          label: (() => {
            const opt = GEO_LITHO_OPTIONS.find((l) => l.value === activeLitho);
            return opt ? geoOptLabel(opt) : tx('砂岩', 'Sandstone');
          })(),
        };
        commitDoc({ ...doc, items: [...doc.items, it] });
        setSelectedId(it.id);
        setTool('select');
      }
    }
  };

  const moveSelectedOrder = (dir: -1 | 1) => {
    if (!selected) return;
    const idx = doc.items.findIndex((x) => x.id === selected.id);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= doc.items.length) return;
    const copy = [...doc.items];
    const [m] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, m);
    commitDoc({ ...doc, items: copy });
  };

  return (
    <div className="sde-shell">
      {/* Top toolbar */}
      <div className="sde-toolbar">
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className={`btn btn-sm ${tool === 'select' ? 'btn-primary' : ''}`} onClick={() => { setDraftPts([]); setTool('select'); }}>
            <MousePointer2 size={13} /> {tx('选择编辑', 'Select / Edit')}
          </button>
          <button type="button" className={`btn btn-sm ${tool === 'geoline' ? 'btn-primary' : ''}`} onClick={() => { setDraftPts([]); setTool('geoline'); }}>
            {tx('断层/线条', 'Faults / Lines')}
          </button>
          <button type="button" className={`btn btn-sm ${tool === 'strata_rect' ? 'btn-primary' : ''}`} onClick={() => { setDraftPts([]); setTool('strata_rect'); }}>
            {tx('地层柱/块', 'Strata Column / Block')}
          </button>
          <button type="button" className={`btn btn-sm ${tool === 'map_poly' ? 'btn-primary' : ''}`} onClick={() => { setDraftPts([]); setTool('map_poly'); }}>
            {tx('地质区多边形', 'Geo Polygon')}
          </button>
          <button type="button" className={`btn btn-sm ${tool === 'map_marker' ? 'btn-primary' : ''}`} onClick={() => { setDraftPts([]); setTool('map_marker'); }}>
            {tx('地质符号', 'Geo Symbol')}
          </button>
          <button type="button" className={`btn btn-sm ${tool === 'compass' ? 'btn-primary' : ''}`} onClick={() => setTool('compass')}>
            <Compass size={13} /> {tx('指北针', 'Compass')}
          </button>
          <button type="button" className={`btn btn-sm ${tool === 'scalebar' ? 'btn-primary' : ''}`} onClick={() => setTool('scalebar')}>
            {tx('比例尺', 'Scale Bar')}
          </button>
          <button type="button" className="btn btn-sm" onClick={insertLegendAuto}>
            {tx('+ 图例', '+ Legend')}
          </button>
          <button type="button" className={`btn btn-sm ${tool === 'label' ? 'btn-primary' : ''}`} onClick={() => setTool('label')}>
            <Type size={13} /> {tx('标注', 'Label')}
          </button>
        </div>

        <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginLeft: 'auto', flexWrap: 'wrap' }}>
          {draftPts.length > 0 && (
            <>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => finishDraftPoints()}>
                <Check size={13} /> {tx('完成绘制', 'Finish')} ({draftPts.length})
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setDraftPts([])}>
                <X size={13} /> {tx('取消', 'Cancel')}
              </button>
            </>
          )}
          <button type="button" className={`btn btn-sm ${snapGrid ? 'btn-primary' : ''}`} onClick={() => setSnapGrid(!snapGrid)} title={tx('5px 网格吸附', '5px Grid Snap')}>
            <Grid size={13} />
          </button>
          <button type="button" className="btn btn-sm" disabled={!canUndo} onClick={onUndo} title={tx('撤销', 'Undo')}>
            <Undo2 size={13} />
          </button>
          <button type="button" className="btn btn-sm" disabled={!canRedo} onClick={onRedo} title={tx('重做', 'Redo')}>
            <Redo2 size={13} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={clearAllCanvas}
            title={tx('清空全部地质绘图与底图', 'Clear all geology drawings & basemap')}
          >
            <Trash2 size={13} /> {tx('清空', 'Clear')}
          </button>
        </div>
      </div>

      <div className="sde-workbench">
        {/* Left Palette: User Map Import, Geological Lines, Lithology, Symbols */}
        <div className="sde-toolbox">
          <div className="sde-field" style={{ gap: 5 }}>
            <span style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
              <MapIcon size={12} /> {tx('自行导入地图底图', 'Import Basemap')}
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label className="btn btn-sm btn-primary" style={{ justifyContent: 'center', cursor: 'pointer', fontSize: 11.5 }}>
                <ImagePlus size={12} /> {tx('导入图片/卫星底图', 'Import Image / Satellite Map')}
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadMapImage(f);
                    e.target.value = '';
                  }}
                />
              </label>
              {doc.items.some((x) => x.cmd === 'map_image' || x.cmd === 'map_base') && (
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ justifyContent: 'center', fontSize: 11 }}
                  onClick={removeImportedBasemaps}
                >
                  {tx('移除已导入底图', 'Remove Basemap')}
                </button>
              )}
            </div>
          </div>

          <div className="sde-field" style={{ gap: 4, marginTop: 8 }}>
            <span style={{ fontWeight: 600 }}>{tx('断层与地质线条', 'Faults & Geological Lines')}</span>
            <CustomSelect
              className="select"
              style={{ fontSize: 11.5, padding: '4px 6px' }}
              sheetTitle={tx('选择断层与地质线条', 'Select Fault / Line Type')}
              value={activeLineKind}
              onChange={(e) => {
                setActiveLineKind(e.target.value);
                setTool('geoline');
                setDraftPts([]);
              }}
            >
              {GEO_LINE_OPTIONS.map((l) => (
                <option key={l.value} value={l.value}>{geoOptLabel(l)}</option>
              ))}
            </CustomSelect>
            <button type="button" className="btn btn-sm" style={{ fontSize: 11 }} onClick={() => { setDraftPts([]); setTool('geoline'); }}>
              {tx('在画布点选绘制线条', 'Click Canvas to Draw Line')}
            </button>
          </div>

          <div className="sde-field" style={{ gap: 4, marginTop: 8 }}>
            <span style={{ fontWeight: 600 }}>{tx('岩性花纹与地层填充', 'Lithology & Strata Fill')}</span>
            <CustomSelect
              className="select"
              style={{ fontSize: 11.5, padding: '4px 6px' }}
              sheetTitle={tx('选择岩性花纹', 'Select Lithology Pattern')}
              value={activeLitho}
              onChange={(e) => setActiveLitho(e.target.value)}
            >
              {GEO_LITHO_OPTIONS.map((l) => (
                <option key={l.value} value={l.value}>{geoOptLabel(l)}</option>
              ))}
            </CustomSelect>
            <div style={{ display: 'flex', gap: 4 }}>
              <button type="button" className="btn btn-sm" style={{ flex: 1, fontSize: 11 }} onClick={() => setTool('strata_rect')}>{tx('框选层块', 'Box Stratum')}</button>
              <button type="button" className="btn btn-sm" style={{ flex: 1, fontSize: 11 }} onClick={() => { setDraftPts([]); setTool('map_poly'); }}>{tx('绘多边形', 'Polygon')}</button>
            </div>
          </div>

          <div className="sde-field" style={{ gap: 4, marginTop: 8 }}>
            <span style={{ fontWeight: 600 }}>{tx('地质点状符号', 'Geological Point Symbols')}</span>
            <CustomSelect
              className="select"
              style={{ fontSize: 11.5, padding: '4px 6px' }}
              sheetTitle={tx('选择地质点状符号', 'Select Geological Symbol')}
              value={activeMarker}
              onChange={(e) => {
                setActiveMarker(e.target.value);
                setTool('map_marker');
              }}
            >
              {GEO_MARKER_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>{geoOptLabel(m)}</option>
              ))}
            </CustomSelect>
            <button type="button" className="btn btn-sm" style={{ fontSize: 11 }} onClick={() => setTool('map_marker')}>
              {tx('点击画布放置符号', 'Click Canvas to Place Symbol')}
            </button>
          </div>
        </div>

        {/* Center Interactive SVG Map & Geological Canvas */}
        <div className="sde-canvas-wrap">
          <svg
            ref={svgRef}
            className={`sde-canvas-svg ${tool !== 'select' ? 'is-crosshair' : ''}`}
            viewBox={`0 0 ${doc.canvasW} ${doc.canvasH}`}
            style={{ background: doc.customBg || pal.bg }}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onDoubleClick={() => {
              if (draftPts.length > 0) finishDraftPoints();
            }}
          >
            {defs && <defs dangerouslySetInnerHTML={{ __html: defs }} />}
            {snapGrid && (
              <g opacity={0.14} pointerEvents="none">
                {Array.from({ length: Math.floor(doc.canvasW / 40) + 1 }).map((_, i) => (
                  <line key={`vx${i}`} x1={i * 40} y1={0} x2={i * 40} y2={doc.canvasH} stroke={pal.muted} strokeWidth={0.7} />
                ))}
                {Array.from({ length: Math.floor(doc.canvasH / 40) + 1 }).map((_, i) => (
                  <line key={`hy${i}`} x1={0} y1={i * 40} x2={doc.canvasW} y2={i * 40} stroke={pal.muted} strokeWidth={0.7} />
                ))}
              </g>
            )}

            {layers.map((layer) => {
              const it = doc.items.find((x) => x.id === layer.id);
              if (!it) return null;
              const isSel = it.id === selectedId;
              return (
                <g
                  key={layer.id}
                  style={{ cursor: tool === 'select' ? 'move' : 'inherit' }}
                  onPointerDown={(ev) => {
                    if (tool !== 'select') return;
                    ev.stopPropagation();
                    setSelectedId(it.id);
                    const [px, py] = toCanvasPt(ev);
                    dragRef.current = { kind: 'move', id: it.id, startX: px, startY: py, origItem: { ...it, points: [...it.points] } };
                    svgRef.current?.setPointerCapture(ev.pointerId);
                  }}
                >
                  <g dangerouslySetInnerHTML={{ __html: layer.svg }} />
                  {it.points.length === 0 && (
                    <rect
                      x={it.x - (it.cmd === 'map_marker' || it.cmd === 'compass' ? 14 : 0)}
                      y={it.y - (it.cmd === 'map_marker' || it.cmd === 'compass' || it.cmd === 'label' ? 14 : 0)}
                      width={it.cmd === 'map_marker' || it.cmd === 'compass' ? 28 : it.cmd === 'label' ? 80 : it.w}
                      height={it.cmd === 'map_marker' || it.cmd === 'compass' ? 28 : it.cmd === 'label' ? 22 : it.cmd === 'scalebar' ? 18 : it.h}
                      fill="transparent"
                      stroke={isSel ? pal.accent : 'none'}
                      strokeWidth={1.5}
                      strokeDasharray={isSel ? '4,3' : undefined}
                    />
                  )}
                </g>
              );
            })}

            {/* Selection resize & vertex handles */}
            {selected && (selected.cmd === 'map_base' || selected.cmd === 'map_image' || selected.cmd === 'strata_rect' || selected.cmd === 'legend') && (
              <rect
                x={selected.x + selected.w - 5}
                y={selected.y + selected.h - 5}
                width={10}
                height={10}
                rx={2}
                fill={pal.accent}
                stroke="#fff"
                strokeWidth={1.5}
                style={{ cursor: 'nwse-resize' }}
                onPointerDown={(ev) => {
                  ev.stopPropagation();
                  const [px, py] = toCanvasPt(ev);
                  dragRef.current = { kind: 'resize', id: selected.id, startX: px, startY: py, origItem: { ...selected } };
                  svgRef.current?.setPointerCapture(ev.pointerId);
                }}
              />
            )}

            {selected && selected.points.map((pt, idx) => (
              <circle
                key={`v_${idx}`}
                cx={pt[0]}
                cy={pt[1]}
                r={5.5}
                fill={pal.accent}
                stroke="#fff"
                strokeWidth={1.5}
                style={{ cursor: 'grab' }}
                onPointerDown={(ev) => {
                  ev.stopPropagation();
                  const [px, py] = toCanvasPt(ev);
                  dragRef.current = { kind: 'vertex', id: selected.id, vIdx: idx, startX: px, startY: py, origItem: { ...selected, points: [...selected.points] } };
                  svgRef.current?.setPointerCapture(ev.pointerId);
                }}
              />
            ))}

            {/* Draft polyline / polygon / rect preview */}
            {draftPts.length > 0 && (
              <g pointerEvents="none">
                <polyline
                  points={[...draftPts, cursorPt].map(([x, y]) => `${x},${y}`).join(' ')}
                  fill={tool === 'map_poly' ? 'rgba(212,155,39,0.22)' : 'none'}
                  stroke={pal.accent}
                  strokeWidth={2}
                  strokeDasharray="5,3"
                />
                {draftPts.map(([x, y], i) => (
                  <circle key={i} cx={x} cy={y} r={4} fill={pal.accent} />
                ))}
              </g>
            )}
            {draftRect && (
              <rect
                x={draftRect.x}
                y={draftRect.y}
                width={draftRect.w}
                height={draftRect.h}
                fill="rgba(212,155,39,0.2)"
                stroke={pal.accent}
                strokeWidth={1.6}
                strokeDasharray="4,3"
                pointerEvents="none"
              />
            )}
          </svg>

          <div className="sde-canvas-hud">
            <span className="mono">{tx('坐标', 'Coords')}: ({cursorPt[0]}, {cursorPt[1]})</span>
            <span>{tx('画布', 'Canvas')}: {doc.canvasW}×{doc.canvasH}</span>
            {(tool === 'geoline' || tool === 'map_poly') && (
              <span style={{ color: 'var(--accent)' }}>{tx('单击添加控制点，双击或点顶部“完成绘制”结束', 'Click to add points; double-click or press "Finish"')}</span>
            )}
            {tool === 'strata_rect' && <span style={{ color: 'var(--accent)' }}>{tx('按住拖拽绘制地层矩形框', 'Drag to draw stratum rectangle')}</span>}
          </div>
        </div>

        {/* Right Property Inspector */}
        <div className="sde-inspector">
          {!selected ? (
            <div className="sde-insp-body">
              <div className="sde-insp-head"><strong>{tx(`地质图文档与图层 (${doc.items.length})`, `Geology Map & Layers (${doc.items.length})`)}</strong></div>
              <div className="sde-field">
                <span>{tx('标题', 'Title')}</span>
                <input className="input" value={doc.title} onChange={(e) => commitDoc({ ...doc, title: e.target.value })} placeholder={tx('图题', 'Map title')} />
              </div>
              <div className="sde-coord-grid">
                <div className="sde-field">
                  <span>{tx('画布宽', 'Canvas W')}</span>
                  <input type="number" className="input mono" value={doc.canvasW} onChange={(e) => commitDoc({ ...doc, canvasW: Math.max(240, Number(e.target.value) || 680) })} />
                </div>
                <div className="sde-field">
                  <span>{tx('画布高', 'Canvas H')}</span>
                  <input type="number" className="input mono" value={doc.canvasH} onChange={(e) => commitDoc({ ...doc, canvasH: Math.max(180, Number(e.target.value) || 420) })} />
                </div>
              </div>
              <div className="sde-outline-list" style={{ marginTop: 6 }}>
                {doc.items.map((it) => (
                  <button key={it.id} type="button" className="sde-outline-item" onClick={() => setSelectedId(it.id)}>
                    <span>{it.cmd}{it.kind ? `·${it.kind}` : ''}</span>
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-faint)' }}>{it.label ? it.label.slice(0, 10) : `(${Math.round(it.x)},${Math.round(it.y)})`}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="sde-insp-body">
              <div className="sde-insp-head">
                <strong>{selected.cmd} {selected.kind ? `(${selected.kind})` : ''}</strong>
                <div style={{ display: 'flex', gap: 3 }}>
                  <button type="button" className="btn btn-sm" onClick={() => moveSelectedOrder(-1)} title={tx('下移图层', 'Move Down')}><ArrowDown size={11} /></button>
                  <button type="button" className="btn btn-sm" onClick={() => moveSelectedOrder(1)} title={tx('上移图层', 'Move Up')}><ArrowUp size={11} /></button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      const clone = { ...selected, id: `g_${Date.now().toString(36)}`, x: selected.x + 15, y: selected.y + 15, points: selected.points.map(([px, py]) => [px + 15, py + 15] as [number, number]) };
                      commitDoc({ ...doc, items: [...doc.items, clone] });
                      setSelectedId(clone.id);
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

              <div className="sde-field">
                <span>{selected.cmd === 'map_image' ? tx('地图图片链接 / DataURI', 'Map Image URL / DataURI') : tx('标签文字 (支持 LaTeX)', 'Label Text (supports LaTeX)')}</span>
                <input className="input" value={selected.label} onChange={(e) => updateItem(selected.id, { label: e.target.value })} />
              </div>

              {selected.cmd === 'map_base' && (
                <>
                  <label className="sde-flag-chk">
                    <input type="checkbox" checked={selected.graticule} onChange={(e) => updateItem(selected.id, { graticule: e.target.checked })} />
                    {tx('显示经纬网与分度图框', 'Show Graticule & Graduated Frame')}
                  </label>
                  <div className="sde-coord-grid">
                    <div className="sde-field"><span>{tx('起始经度 lon0', 'Start Lon lon0')}</span><input type="number" className="input mono" value={selected.lon0} onChange={(e) => updateItem(selected.id, { lon0: Number(e.target.value) || 0 })} /></div>
                    <div className="sde-field"><span>{tx('经度跨度 span', 'Lon Span')}</span><input type="number" className="input mono" value={selected.spanLon} onChange={(e) => updateItem(selected.id, { spanLon: Number(e.target.value) || 0 })} /></div>
                    <div className="sde-field"><span>{tx('起始纬度 lat0', 'Start Lat lat0')}</span><input type="number" className="input mono" value={selected.lat0} onChange={(e) => updateItem(selected.id, { lat0: Number(e.target.value) || 0 })} /></div>
                    <div className="sde-field"><span>{tx('纬度跨度 span', 'Lat Span')}</span><input type="number" className="input mono" value={selected.spanLat} onChange={(e) => updateItem(selected.id, { spanLat: Number(e.target.value) || 0 })} /></div>
                  </div>
                </>
              )}

              {(selected.cmd === 'strata_rect' || selected.cmd === 'map_poly') && (
                <>
                  <div className="sde-field">
                    <span>{tx('岩性图案 (USGS Lithology)', 'Lithology Pattern (USGS)')}</span>
                    <CustomSelect className="select" sheetTitle={tx('选择岩性图案', 'Select Lithology Pattern')} value={selected.litho || 'solid'} onChange={(e) => updateItem(selected.id, { litho: e.target.value })}>
                      {GEO_LITHO_OPTIONS.map((l) => (
                        <option key={l.value} value={l.value}>{geoOptLabel(l)}</option>
                      ))}
                    </CustomSelect>
                  </div>
                  <div className="sde-coord-grid">
                    <div className="sde-field">
                      <span>{tx('填充底色', 'Fill Color')}</span>
                      <input type="color" value={selected.color || geoDefaultFill(selected.litho)} onChange={(e) => updateItem(selected.id, { color: e.target.value })} style={{ width: '100%', height: 28 }} />
                    </div>
                    <div className="sde-field">
                      <span>{tx(`透明度 (${Math.round(selected.opacity * 100)}%)`, `Opacity (${Math.round(selected.opacity * 100)}%)`)}</span>
                      <input type="range" min={0.1} max={1} step={0.05} value={selected.opacity} onChange={(e) => updateItem(selected.id, { opacity: Number(e.target.value) })} />
                    </div>
                  </div>
                </>
              )}

              {selected.cmd === 'geoline' && (
                <>
                  <div className="sde-field">
                    <span>{tx('线条类型', 'Line Type')}</span>
                    <CustomSelect className="select" sheetTitle={tx('选择线条类型', 'Select Line Type')} value={selected.kind} onChange={(e) => updateItem(selected.id, { kind: e.target.value })}>
                      {GEO_LINE_OPTIONS.map((l) => (
                        <option key={l.value} value={l.value}>{geoOptLabel(l)}</option>
                      ))}
                    </CustomSelect>
                  </div>
                  <div className="sde-coord-grid">
                    <div className="sde-field">
                      <span>{tx('线宽', 'Stroke W')}</span>
                      <input type="number" step={0.5} min={0.5} max={8} className="input mono" value={selected.sw} onChange={(e) => updateItem(selected.id, { sw: Number(e.target.value) || 2 })} />
                    </div>
                    <div className="sde-field">
                      <span>{tx('盘向/齿向', 'Wall / Tick Side')}</span>
                      <CustomSelect className="select" sheetTitle={tx('选择盘向/齿向', 'Select Wall / Tick Side')} value={selected.side} onChange={(e) => updateItem(selected.id, { side: e.target.value as 'left' | 'right' })}>
                        <option value="right">{tx('右/下盘', 'Right / Footwall')}</option>
                        <option value="left">{tx('左/上盘', 'Left / Hanging')}</option>
                      </CustomSelect>
                    </div>
                  </div>
                  <label className="sde-flag-chk">
                    <input type="checkbox" checked={selected.dashed} onChange={(e) => updateItem(selected.id, { dashed: e.target.checked })} />
                    {tx('虚线样式 (推测/隐伏)', 'Dashed Style (Inferred/Concealed)')}
                  </label>
                </>
              )}

              {selected.cmd === 'map_marker' && (
                <>
                  <div className="sde-field">
                    <span>{tx('符号类别', 'Symbol Category')}</span>
                    <CustomSelect className="select" sheetTitle={tx('选择符号类别', 'Select Symbol Category')} value={selected.kind} onChange={(e) => updateItem(selected.id, { kind: e.target.value })}>
                      {GEO_MARKER_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>{geoOptLabel(m)}</option>
                      ))}
                    </CustomSelect>
                  </div>
                  <div className="sde-coord-grid">
                    <div className="sde-field"><span>{tx('走向角 strike°', 'Strike°')}</span><input type="number" className="input mono" value={selected.strike} onChange={(e) => updateItem(selected.id, { strike: Number(e.target.value) || 0 })} /></div>
                    <div className="sde-field"><span>{tx('倾角 dip°', 'Dip°')}</span><input type="number" className="input mono" value={selected.dip} onChange={(e) => updateItem(selected.id, { dip: Number(e.target.value) || 0 })} /></div>
                    <div className="sde-field"><span>{tx('缩放 size', 'Scale')}</span><input type="number" step={0.1} min={0.5} max={3} className="input mono" value={selected.size} onChange={(e) => updateItem(selected.id, { size: Number(e.target.value) || 1 })} /></div>
                  </div>
                </>
              )}

              {selected.cmd === 'legend' && (
                <div className="sde-field">
                  <span>{tx('图例项 (`名称:类型:颜色; ...`)', 'Legend Items (`Name:Type:Color; ...`)')}</span>
                  <textarea className="textarea mono" rows={3} value={selected.itemsRaw} onChange={(e) => updateItem(selected.id, { itemsRaw: e.target.value })} />
                </div>
              )}

              <div className="sde-field">
                <span>{tx('快捷配色', 'Quick Palette')}</span>
                <div className="sde-color-row">
                  {GEO_QUICK_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="sde-color-dot"
                      style={{ background: c }}
                      onClick={() => updateItem(selected.id, selected.cmd === 'geoline' ? { stroke: c } : { color: c })}
                    />
                  ))}
                </div>
              </div>

              {(selected.cmd === 'map_base' || selected.cmd === 'map_image' || selected.cmd === 'strata_rect' || selected.cmd === 'legend') && (
                <div className="sde-coord-grid">
                  <div className="sde-field"><span>X</span><input type="number" className="input mono" value={selected.x} onChange={(e) => updateItem(selected.id, { x: Number(e.target.value) || 0 })} /></div>
                  <div className="sde-field"><span>Y</span><input type="number" className="input mono" value={selected.y} onChange={(e) => updateItem(selected.id, { y: Number(e.target.value) || 0 })} /></div>
                  <div className="sde-field"><span>{tx('宽 W', 'Width W')}</span><input type="number" className="input mono" value={selected.w} onChange={(e) => updateItem(selected.id, { w: Math.max(10, Number(e.target.value) || 40) })} /></div>
                  <div className="sde-field"><span>{tx('高 H', 'Height H')}</span><input type="number" className="input mono" value={selected.h} onChange={(e) => updateItem(selected.id, { h: Math.max(10, Number(e.target.value) || 30) })} /></div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
