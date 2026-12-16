import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Copy,
  Grid,
  Hand,
  Hash,
  LayoutGrid,
  Maximize2,
  MousePointer2,
  Plus,
  Redo2,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BLOCK_CELL_H,
  BLOCK_CELL_W,
  BlockNodeItem,
  CHEM_COLOR_SWATCHES,
  ChemItem,
  ChemItemKind,
  GeometryItem,
  MechCircuitItem,
  buildGeometryPointMap,
  computeSFGLayout,
  drawBlockConnSVG,
  drawBlockNodeSVG,
  drawChemistryItem,
  drawGeometryItem,
  drawMechanicsCircuitItem,
  drawSFGEdgeSVG,
  drawSFGNodeSVG,
  getChemNumericFlag,
  getDiagramPalette,
  getMechNumFlag,
  hasChemFlag,
  parseBlock,
  parseChemistry,
  parseGeometry,
  parseMechanicsCircuit,
  parseSFG,
} from '../utils/engineeringSvg';
import { CustomSelect } from './CustomSelect';
import { translateText, useI18n } from '../i18n';
import {
  CHEM_CATALOG,
  CHEM_FLAG_LABELS,
  FLAG_LABELS,
  GraphDirection,
  FlowGraphEdge,
  FlowGraphModel,
  FlowGraphNode,
  GraphEdgeStyle,
  GraphShape,
  LEADED_BODY_CMDS,
  MECH_CIRCUIT_CATALOG,
  TERMINAL_DIR_OPTIONS,
  applySmartAutoNumbering,
  chemItemBounds,
  compactMechanicsLayout,
  createChemItem,
  createMechItem,
  findMechSegmentIntersection,
  fmtNum,
  getChemElementMeta,
  getChemShapeKind,
  getMechElementMeta,
  getMechShapeKind,
  parseD2Graph,
  parseMermaidFlowchart,
  serializeBlock,
  serializeChemistry,
  serializeD2Graph,
  serializeGeometry,
  serializeMechanicsCircuit,
  serializeMermaidFlowchart,
  serializeSFG,
  snapCoord,
} from '../utils/diagramModel';
import { MarkdownLatexView } from './MarkdownLatexView';
import {
  ControlSimplificationResult,
  convertBlockToSFG,
  convertSFGToBlock,
  simplifyControlDiagram,
} from '../utils/controlDiagram';
import {
  MathPlotBuilder,
  Plot3DBuilder,
  VectorFieldBuilder,
  VegaLiteBuilder,
  WaveDromBuilder,
} from './ScientificBuilders';
import { GeologyDiagramEditor } from './GeologyDiagramEditor';
import { DrawDiagramEditor } from './DrawDiagramEditor';

interface Props {
  engine: string;
  code: string;
  theme: 'dark' | 'light';
  onChangeCode: (nextCode: string) => void;
  onSwitchEngineCode?: (nextEngine: string, nextCode: string, nextTitle?: string) => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onClearAll?: () => void;
}

const DIAG_LABEL_EN: Record<string, string> = {
  // Common / Wiring
  '导线': 'Wire',
  '折线': 'Polyline',
  '连接节点': 'Junction Node',
  '空心端钮': 'Terminal',
  '接地': 'Earth Ground',
  '文字标注': 'Text Label',
  // Circuit
  '锯齿电阻': 'Resistor (Zigzag)',
  '矩形电阻': 'Resistor (Box)',
  '电感': 'Inductor',
  '电容': 'Capacitor',
  '二极管': 'Diode',
  '开关': 'Switch',
  '直流电压源': 'DC Voltage Source',
  '交流电压源': 'AC Voltage Source',
  '电流源': 'Current Source',
  '受控源': 'Controlled Source',
  '运算放大器': 'Op-Amp',
  '仪表': 'Meter',
  '电流箭头': 'Current Arrow',
  '电压标尺': 'Voltage Arrow',
  '正负极性': 'Polarity (+/-)',
  '网络框': 'Network Block',
  // Mechanics
  '弹簧': 'Spring',
  '阻尼器': 'Damper',
  '质量块': 'Mass Block',
  '顶板墙': 'Ceiling Wall',
  '地面墙': 'Ground Wall',
  '力矢量': 'Force Vector',
  '位移标尺': 'Displacement',
  '滑轮 / 圆': 'Pulley / Circle',
  '矩形框': 'Rectangle Box',
  // Flags & Terminal Directions
  '矩形框样式': 'Box Style',
  '虚线': 'Dashed',
  '加粗': 'Thick',
  '圆角': 'Rounded',
  '闭合': 'Closed',
  '双向箭头': 'Bidirectional',
  '受控电流源': 'Controlled Current',
  '末端箭头': 'End Arrow',
  '内部填充': 'Filled',
  '正上方': 'Top',
  '右上': 'Top-Right',
  '正右方': 'Right',
  '右下': 'Bottom-Right',
  '正下方': 'Bottom',
  '左下': 'Bottom-Left',
  '正左方': 'Left',
  '左上': 'Top-Left',
  '朝下': 'Downward',
  // Chemistry Apparatus
  '烧杯': 'Beaker',
  '锥形瓶': 'Erlenmeyer Flask',
  '圆底烧瓶': 'Round-Bottom Flask',
  '量筒': 'Graduated Cylinder',
  '试管': 'Test Tube',
  '滴定管': 'Burette',
  '漏斗': 'Funnel',
  '集气瓶': 'Gas Jar',
  '水槽': 'Water Trough',
  '培养皿': 'Petri Dish',
  '坩埚': 'Crucible',
  '酒精灯 / 本生灯': 'Alcohol / Bunsen Burner',
  '三脚架': 'Tripod',
  '铁架台': 'Retort Stand',
  '铁夹': 'Clamp',
  '冷凝管': 'Condenser',
  '温度计': 'Thermometer',
  '天平': 'Balance',
  '导气管': 'Delivery Tube',
  '止水夹': 'Pinchcock / Valve',
  '气流箭头': 'Flow Arrow',
  '气泡': 'Bubbles',
  '滴液': 'Drop',
  '化学标注': 'Chem Equation',
  // Chemistry Flags
  '沸腾气泡': 'Boiling Bubbles',
  '固体粉末': 'Solid Powder',
  '玻璃棒': 'Stirring Rod',
  '塞子': 'Stopper',
  '蒸馏支管': 'Side Arm',
  '滴液落下': 'Dropping',
  '过滤漏斗': 'Filter Funnel',
  '分液漏斗': 'Separatory Funnel',
  '玻璃片/盖': 'Glass Lid',
  '倒置瓶': 'Inverted',
  '气相填充': 'Gas Fill',
  '点亮火焰': 'Flame On',
  '无火焰': 'No Flame',
  '本生灯': 'Bunsen Style',
  '石棉网': 'Wire Gauze',
  '关闭夹紧': 'Closed Valve',
  '高亮色': 'Accent Color',
};

const CHEM_LABEL_CHIPS = ['H_2O', 'O_2↑', 'CO_2↑', 'HCl', 'NaOH', 'KMnO_4', 'CuSO_4', '2H_2O -> 2H_2↑ + O_2↑'];
const FREQ_MC_LABELS_KEY = 'logos_diag_freq_labels_mc';
const TERMINAL_DIR_FLAG_SET = new Set(['top', 'tr', 'right', 'br', 'bottom', 'bl', 'left', 'tl', 'top-left', 'top-right', 'bottom-left', 'bottom-right']);
const BASE_W = 640;
const BASE_H = 380;

export const ScientificDiagramEditor: React.FC<Props> = ({
  engine,
  code,
  theme,
  onChangeCode,
  onSwitchEngineCode,
  canUndo: extCanUndo,
  canRedo: extCanRedo,
  onUndo: extOnUndo,
  onRedo: extOnRedo,
  onClearAll,
}) => {
  const pal = useMemo(() => getDiagramPalette(theme), [theme]);

  // Fallback internal history when external undo/redo handlers are not passed
  const histRef = useRef<{ stack: string[]; idx: number }>({ stack: [code], idx: 0 });
  const [, setHistTick] = useState(0);

  useEffect(() => {
    if (extOnUndo) return;
    const h = histRef.current;
    if (h.stack[h.idx] !== code) {
      const next = h.stack.slice(0, h.idx + 1);
      next.push(code);
      if (next.length > 60) next.shift();
      histRef.current = { stack: next, idx: next.length - 1 };
      setHistTick((t) => t + 1);
    }
  }, [code, extOnUndo]);

  const canUndo = extOnUndo ? Boolean(extCanUndo) : histRef.current.idx > 0;
  const canRedo = extOnRedo ? Boolean(extCanRedo) : histRef.current.idx < histRef.current.stack.length - 1;

  const commitCode = useCallback(
    (nextCode: string) => {
      if (nextCode === code) return;
      if (!extOnUndo) {
        const h = histRef.current;
        const next = h.stack.slice(0, h.idx + 1);
        next.push(nextCode);
        if (next.length > 60) next.shift();
        histRef.current = { stack: next, idx: next.length - 1 };
        setHistTick((t) => t + 1);
      }
      onChangeCode(nextCode);
    },
    [code, onChangeCode, extOnUndo],
  );

  const undo = useCallback(() => {
    if (extOnUndo) {
      extOnUndo();
      return;
    }
    const h = histRef.current;
    if (h.idx <= 0) return;
    h.idx -= 1;
    setHistTick((t) => t + 1);
    onChangeCode(h.stack[h.idx]);
  }, [extOnUndo, onChangeCode]);

  const redo = useCallback(() => {
    if (extOnRedo) {
      extOnRedo();
      return;
    }
    const h = histRef.current;
    if (h.idx >= h.stack.length - 1) return;
    h.idx += 1;
    setHistTick((t) => t + 1);
    onChangeCode(h.stack[h.idx]);
  }, [extOnRedo, onChangeCode]);

  // Structured non-canvas builders
  if (engine === 'mathplot' || engine === 'mathplot_py') {
    return (
      <div className="sde-shell">
        <MathPlotBuilder code={code} onChangeCode={commitCode} canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo} />
      </div>
    );
  }
  if (engine === 'plot3d') {
    return (
      <div className="sde-shell">
        <Plot3DBuilder code={code} onChangeCode={commitCode} canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo} />
      </div>
    );
  }
  if (engine === 'vectorfield') {
    return (
      <div className="sde-shell">
        <VectorFieldBuilder code={code} onChangeCode={commitCode} canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo} />
      </div>
    );
  }
  if (engine === 'wavedrom') {
    return (
      <div className="sde-shell">
        <WaveDromBuilder code={code} onChangeCode={commitCode} canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo} />
      </div>
    );
  }
  if (engine === 'vega-lite') {
    return (
      <div className="sde-shell">
        <VegaLiteBuilder code={code} onChangeCode={commitCode} canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo} />
      </div>
    );
  }

  if (engine === 'geology') {
    return (
      <GeologyDiagramEditor
        code={code}
        theme={theme}
        onChangeCode={commitCode}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        onClearAll={onClearAll}
      />
    );
  }
  if (engine === 'draw') {
    return (
      <DrawDiagramEditor
        code={code}
        theme={theme}
        onChangeCode={commitCode}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        onClearAll={onClearAll}
      />
    );
  }

  return (
    <VectorTopologyStudio
      engine={engine}
      code={code}
      theme={theme}
      pal={pal}
      canUndo={canUndo}
      canRedo={canRedo}
      onUndo={undo}
      onRedo={redo}
      onCommitCode={commitCode}
      onSwitchEngineCode={onSwitchEngineCode}
      onClearAll={onClearAll}
    />
  );
};

interface StudioProps {
  engine: string;
  code: string;
  theme: 'dark' | 'light';
  pal: ReturnType<typeof getDiagramPalette>;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onCommitCode: (next: string) => void;
  onSwitchEngineCode?: (nextEngine: string, nextCode: string, nextTitle?: string) => void;
  onClearAll?: () => void;
}

const VectorTopologyStudio: React.FC<StudioProps> = ({
  engine,
  code,
  theme,
  pal,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onCommitCode: pushCommitCode,
  onSwitchEngineCode,
  onClearAll,
}) => {
  const { tx } = useI18n();
  const diagLabel = useCallback((raw: string) => tx(raw, DIAG_LABEL_EN[raw] || raw), [tx]);
  const isMC = engine === 'circuit' || engine === 'mechanics';
  const isChem = engine === 'chemistry';
  const isGeo = engine === 'geometry';
  const isBlk = engine === 'block';
  const isSFG = engine === 'sfg';
  const isGraph = engine === 'd2' || engine === 'mermaid';

  const svgRef = useRef<SVGSVGElement>(null);
  const [tool, setTool] = useState<string>('select');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [snapStep, setSnapStep] = useState<number>(10);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [cursorPt, setCursorPt] = useState<[number, number]>([0, 0]);
  const [catFilter, setCatFilter] = useState<'all' | 'circuit' | 'mechanics' | 'common'>(
    engine === 'circuit' ? 'circuit' : 'all',
  );
  const [chemCat, setChemCat] = useState<'all' | 'vessel' | 'support' | 'reaction'>('all');
  const [pendingPick, setPendingPick] = useState<string[]>([]);
  const [clipboardMC, setClipboardMC] = useState<MechCircuitItem[]>([]);
  const [clipboardChem, setClipboardChem] = useState<ChemItem[]>([]);
  const [masonRes, setMasonRes] = useState<ControlSimplificationResult | null>(null);
  const [graphPosMap, setGraphPosMap] = useState<Record<string, { x: number; y: number }>>({});
  const [addGraphShape, setAddGraphShape] = useState<GraphShape>('rect');
  const [autoNumber, setAutoNumber] = useState<boolean>(() => localStorage.getItem('logos_diag_auto_num') !== '0');
  const [freqMcLabels, setFreqMcLabels] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(FREQ_MC_LABELS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore
    }
    return {};
  });
  const [hudNotice, setHudNotice] = useState<string>('');
  const hudTimerRef = useRef<number | null>(null);
  const labelCommitTimerRef = useRef<number | null>(null);

  const showHudNotice = useCallback((msg: string) => {
    setHudNotice(msg);
    if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => setHudNotice(''), 2600);
  }, []);

  const recordFreqMcLabel = useCallback((rawLabel: string) => {
    const clean = rawLabel.trim();
    if (!clean) return;
    setFreqMcLabels((prev) => {
      const next = { ...prev, [clean]: (prev[clean] || 0) + 1 };
      // Prune to top 24 labels so storage stays small
      const entries = Object.entries(next).sort((a, b) => b[1] - a[1]).slice(0, 24);
      const compacted = Object.fromEntries(entries);
      try {
        localStorage.setItem(FREQ_MC_LABELS_KEY, JSON.stringify(compacted));
      } catch {
        // ignore
      }
      return compacted;
    });
  }, []);

  const topFreqMcChips = useMemo(
    () => Object.entries(freqMcLabels).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k]) => k),
    [freqMcLabels],
  );

  // Parse models cleanly from current code
  const mcModel = useMemo(() => (isMC ? parseMechanicsCircuit(code) : null), [isMC, code]);
  const chemModel = useMemo(() => (isChem ? parseChemistry(code) : null), [isChem, code]);
  const geoModel = useMemo(() => (isGeo ? parseGeometry(code) : null), [isGeo, code]);
  const blkModel = useMemo(() => (isBlk ? parseBlock(code) : null), [isBlk, code]);
  const sfgModel = useMemo(() => (isSFG ? parseSFG(code) : null), [isSFG, code]);
  const graphModel = useMemo<FlowGraphModel | null>(() => {
    if (!isGraph) return null;
    const base = engine === 'd2' ? parseD2Graph(code) : parseMermaidFlowchart(code);
    if (!base.supported) return base;
    return {
      ...base,
      nodes: base.nodes.map((n) => (graphPosMap[n.id] ? { ...n, x: graphPosMap[n.id].x, y: graphPosMap[n.id].y } : n)),
    };
  }, [isGraph, engine, code, graphPosMap]);

  // Track self-committed edits so external preset/engine/import loads auto-fit without jumping while dragging
  const selfCodeRef = useRef<string | null>(null);
  const onCommitCode = useCallback(
    (next: string) => {
      selfCodeRef.current = next;
      pushCommitCode(next);
    },
    [pushCommitCode],
  );

  // Reset tool/selection/category when engine switches
  useEffect(() => {
    setTool('select');
    setSelectedIds([]);
    setPendingPick([]);
    setGraphPosMap({});
    setMasonRes(null);
    if (engine === 'circuit') setCatFilter('circuit');
    else setCatFilter('all');
    setChemCat('all');
  }, [engine]);

  // Active drag state
  const dragRef = useRef<{
    kind:
      | 'pan'
      | 'marquee'
      | 'mc_move'
      | 'mc_p1'
      | 'mc_p2'
      | 'mc_box_resize'
      | 'mc_circle_r'
      | 'mc_poly_pt'
      | 'mc_create'
      | 'chem_move'
      | 'chem_p1'
      | 'chem_p2'
      | 'chem_box_resize'
      | 'chem_poly_pt'
      | 'chem_create'
      | 'geo_point'
      | 'geo_circle_move'
      | 'geo_circle_r'
      | 'blk_node'
      | 'sfg_node'
      | 'graph_node';
    startWorld: [number, number];
    startClient: [number, number];
    startPan: { x: number; y: number };
    itemId?: string;
    ptIndex?: number;
    origMC?: MechCircuitItem[];
    origChem?: ChemItem[];
    createCmd?: string;
    moved?: boolean;
  } | null>(null);

  const [marqueeRect, setMarqueeRect] = useState<[number, number, number, number] | null>(null);
  const [ghostLine, setGhostLine] = useState<[number, number, number, number] | null>(null);

  const clientToWorld = (clientX: number, clientY: number): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [0, 0];
    const ctm = svg.getScreenCTM();
    if (!ctm) return [0, 0];
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const res = pt.matrixTransform(ctm.inverse());
    return [res.x, res.y];
  };

  // Compute Block/SFG layouts when applicable
  const blkLayout = useMemo(() => {
    if (!blkModel || blkModel.nodes.length === 0) {
      return { minC: 0, maxC: 4, minR: 0, maxR: 2, pos: (n: { col: number; row: number }): [number, number] => [80 + n.col * BLOCK_CELL_W, 80 + n.row * BLOCK_CELL_H], nodeMap: new Map<string, BlockNodeItem>() };
    }
    let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
    const nodeMap = new Map<string, BlockNodeItem>();
    for (const n of blkModel.nodes) {
      minC = Math.min(minC, n.col);
      maxC = Math.max(maxC, n.col);
      minR = Math.min(minR, n.row);
      maxR = Math.max(maxR, n.row);
      nodeMap.set(n.id, n);
    }
    const pos = (n: { col: number; row: number }): [number, number] => [80 + (n.col - minC) * BLOCK_CELL_W, 75 + (n.row - minR) * BLOCK_CELL_H];
    return { minC, maxC, minR, maxR, pos, nodeMap };
  }, [blkModel]);

  const sfgLayout = useMemo(() => (sfgModel ? computeSFGLayout(sfgModel) : null), [sfgModel]);
  const geoPoints = useMemo(() => (geoModel ? buildGeometryPointMap(geoModel.items) : new Map<string, [number, number]>()), [geoModel]);

  // Precompute rendered SVG & hit boxes for circuit/mechanics and chemistry
  const mcRendered = useMemo(() => {
    if (!mcModel) return [];
    return mcModel.items.map((it) => ({ item: it, ...drawMechanicsCircuitItem(it, pal) }));
  }, [mcModel, pal]);

  const chemRendered = useMemo(() => {
    if (!chemModel) return [];
    return chemModel.items.map((it) => ({
      item: it,
      svg: drawChemistryItem(it, pal),
      bounds: chemItemBounds(it),
    }));
  }, [chemModel, pal]);

  const geoRendered = useMemo(() => {
    if (!geoModel) return [];
    return geoModel.items.map((it) => ({ item: it, ...drawGeometryItem(it, geoPoints, pal) }));
  }, [geoModel, geoPoints, pal]);

  const fitToContent = useCallback(() => {
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    const ex = (x1: number, y1: number, x2: number, y2: number) => {
      minX = Math.min(minX, x1);
      minY = Math.min(minY, y1);
      maxX = Math.max(maxX, x2);
      maxY = Math.max(maxY, y2);
    };
    if (isMC) mcRendered.forEach((r) => ex(...r.bounds));
    else if (isChem) chemRendered.forEach((r) => ex(...r.bounds));
    else if (isGeo) geoRendered.forEach((r) => ex(...r.bounds));
    else if (isBlk && blkModel) {
      blkModel.nodes.forEach((n) => {
        const [x, y] = blkLayout.pos(n);
        ex(x - 40, y - 30, x + 40, y + 30);
      });
    } else if (isSFG && sfgModel && sfgLayout) {
      ex(0, 0, sfgLayout.w, sfgLayout.h);
    } else if (isGraph && graphModel && graphModel.nodes.length > 0) {
      graphModel.nodes.forEach((n) => ex(n.x - 65, n.y - 30, n.x + 65, n.y + 30));
    }
    if (minX > maxX) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const pad = 45;
    const cw = Math.max(180, maxX - minX + pad * 2);
    const ch = Math.max(120, maxY - minY + pad * 2);
    const nextZoom = Math.max(0.35, Math.min(2.5, Math.min(BASE_W / cw, BASE_H / ch)));
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({
      x: Math.round(minX - pad - (BASE_W / nextZoom - cw) / 2),
      y: Math.round(minY - pad - (BASE_H / nextZoom - ch) / 2),
    });
  }, [isMC, isChem, isGeo, isBlk, isSFG, isGraph, mcRendered, chemRendered, geoRendered, blkModel, blkLayout, sfgModel, sfgLayout, graphModel]);

  useEffect(() => {
    if (selfCodeRef.current === code) {
      return;
    }
    selfCodeRef.current = code;
    const raf = requestAnimationFrame(() => {
      fitToContent();
    });
    return () => cancelAnimationFrame(raf);
  }, [engine, code, fitToContent]);

  // Delete selected items
  const deleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const delSet = new Set(selectedIds);
    if (isMC && mcModel) {
      onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.filter((i) => !delSet.has(i.id)) }));
    } else if (isChem && chemModel) {
      onCommitCode(serializeChemistry({ ...chemModel, items: chemModel.items.filter((i) => !delSet.has(i.id)) }));
    } else if (isGeo && geoModel) {
      onCommitCode(serializeGeometry({ ...geoModel, items: geoModel.items.filter((i) => !delSet.has(i.id)) }));
    } else if (isBlk && blkModel) {
      const remNodes = blkModel.nodes.filter((n) => !delSet.has(n.id));
      const remNodeIds = new Set(remNodes.map((n) => n.id));
      const remConns = blkModel.conns.filter((c) => !delSet.has(c.id) && remNodeIds.has(c.from) && remNodeIds.has(c.to));
      onCommitCode(serializeBlock({ ...blkModel, nodes: remNodes, conns: remConns }));
    } else if (isSFG && sfgModel) {
      const remNodes = sfgModel.nodes.filter((n) => !delSet.has(`sfg_n_${n}`));
      const remSet = new Set(remNodes);
      const remEdges = sfgModel.edges.filter((e) => !delSet.has(e.id) && remSet.has(e.from) && remSet.has(e.to));
      onCommitCode(serializeSFG({ ...sfgModel, nodes: remNodes, edges: remEdges }));
    } else if (isGraph && graphModel && graphModel.supported) {
      const remNodes = graphModel.nodes.filter((n) => !delSet.has(n.id));
      const remIds = new Set(remNodes.map((n) => n.id));
      const remEdges = graphModel.edges.filter((e) => !delSet.has(e.id) && remIds.has(e.from) && remIds.has(e.to));
      const nextModel = { ...graphModel, nodes: remNodes, edges: remEdges };
      onCommitCode(engine === 'd2' ? serializeD2Graph(nextModel) : serializeMermaidFlowchart(nextModel));
    }
    setSelectedIds([]);
  }, [selectedIds, isMC, mcModel, isChem, chemModel, isGeo, geoModel, isBlk, blkModel, isSFG, sfgModel, isGraph, graphModel, engine, onCommitCode]);

  const duplicateSelected = useCallback(() => {
    const set = new Set(selectedIds);
    if (isMC && mcModel && selectedIds.length > 0) {
      const clones: MechCircuitItem[] = [];
      for (const it of mcModel.items) {
        if (!set.has(it.id)) continue;
        const copy: MechCircuitItem = {
          ...it,
          id: `mc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          x1: it.x1 + 20,
          y1: it.y1 + 20,
          x2: it.x2 + 20,
          y2: it.y2 + 20,
          points: it.points?.map(([px, py]) => [px + 20, py + 20]),
          flags: [...it.flags],
        };
        clones.push(copy);
      }
      if (clones.length > 0) {
        const baseIdx = mcModel.items.length;
        onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: [...mcModel.items, ...clones] }));
        setSelectedIds(clones.map((_, idx) => `mc_${baseIdx + idx + 1}`));
      }
    } else if (isChem && chemModel && selectedIds.length > 0) {
      const clones: ChemItem[] = [];
      for (const it of chemModel.items) {
        if (!set.has(it.id)) continue;
        const copy: ChemItem = {
          ...it,
          id: `ch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          x1: it.x1 + 20,
          y1: it.y1 + 20,
          x2: it.x2 !== undefined ? it.x2 + 20 : undefined,
          y2: it.y2 !== undefined ? it.y2 + 20 : undefined,
          points: it.points?.map(([px, py]) => [px + 20, py + 20] as [number, number]),
          flags: [...it.flags],
        };
        clones.push(copy);
      }
      if (clones.length > 0) {
        const baseIdx = chemModel.items.length;
        onCommitCode(serializeChemistry({ ...chemModel, items: [...chemModel.items, ...clones] }));
        setSelectedIds(clones.map((_, idx) => `ch_${baseIdx + idx + 1}`));
      }
    }
  }, [isMC, mcModel, isChem, chemModel, selectedIds, onCommitCode]);

  // Alignment for multi-selected MC or Chemistry items
  const alignSelected = (mode: 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom') => {
    if (selectedIds.length < 2) return;
    const set = new Set(selectedIds);
    if (isChem && chemModel) {
      const targets = chemRendered.filter((r) => set.has(r.item.id));
      if (targets.length < 2) return;
      const minX = Math.min(...targets.map((t) => t.bounds[0]));
      const maxX = Math.max(...targets.map((t) => t.bounds[2]));
      const minY = Math.min(...targets.map((t) => t.bounds[1]));
      const maxY = Math.max(...targets.map((t) => t.bounds[3]));
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;
      const dMap = new Map<string, [number, number]>();
      for (const t of targets) {
        const [bx1, by1, bx2, by2] = t.bounds;
        let dx = 0, dy = 0;
        if (mode === 'left') dx = minX - bx1;
        else if (mode === 'right') dx = maxX - bx2;
        else if (mode === 'hcenter') dx = midX - (bx1 + bx2) / 2;
        else if (mode === 'top') dy = minY - by1;
        else if (mode === 'bottom') dy = maxY - by2;
        else if (mode === 'vcenter') dy = midY - (by1 + by2) / 2;
        dMap.set(t.item.id, [dx, dy]);
      }
      const nextItems = chemModel.items.map((it) => {
        const d = dMap.get(it.id);
        if (!d) return it;
        return {
          ...it,
          x1: snapCoord(it.x1 + d[0], snapStep || 1),
          y1: snapCoord(it.y1 + d[1], snapStep || 1),
          x2: it.x2 !== undefined ? snapCoord(it.x2 + d[0], snapStep || 1) : undefined,
          y2: it.y2 !== undefined ? snapCoord(it.y2 + d[1], snapStep || 1) : undefined,
          points: it.points?.map(([px, py]) => [snapCoord(px + d[0], snapStep || 1), snapCoord(py + d[1], snapStep || 1)] as [number, number]),
        };
      });
      onCommitCode(serializeChemistry({ ...chemModel, items: nextItems }));
      return;
    }
    if (!isMC || !mcModel) return;
    const targets = mcRendered.filter((r) => set.has(r.item.id));
    if (targets.length < 2) return;
    const minX = Math.min(...targets.map((t) => t.bounds[0]));
    const maxX = Math.max(...targets.map((t) => t.bounds[2]));
    const minY = Math.min(...targets.map((t) => t.bounds[1]));
    const maxY = Math.max(...targets.map((t) => t.bounds[3]));
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    const deltaMap = new Map<string, [number, number]>();
    for (const t of targets) {
      const [bx1, by1, bx2, by2] = t.bounds;
      let dx = 0, dy = 0;
      if (mode === 'left') dx = minX - bx1;
      else if (mode === 'right') dx = maxX - bx2;
      else if (mode === 'hcenter') dx = midX - (bx1 + bx2) / 2;
      else if (mode === 'top') dy = minY - by1;
      else if (mode === 'bottom') dy = maxY - by2;
      else if (mode === 'vcenter') dy = midY - (by1 + by2) / 2;
      deltaMap.set(t.item.id, [dx, dy]);
    }
    const nextItems = mcModel.items.map((it) => {
      const d = deltaMap.get(it.id);
      if (!d) return it;
      return {
        ...it,
        x1: snapCoord(it.x1 + d[0], snapStep || 1),
        y1: snapCoord(it.y1 + d[1], snapStep || 1),
        x2: snapCoord(it.x2 + d[0], snapStep || 1),
        y2: snapCoord(it.y2 + d[1], snapStep || 1),
        points: it.points?.map(([px, py]) => [snapCoord(px + d[0], snapStep || 1), snapCoord(py + d[1], snapStep || 1)] as [number, number]),
      };
    });
    onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
  };

  const reorderSelected = (dir: 'up' | 'down') => {
    if (selectedIds.length !== 1) return;
    if (isChem && chemModel) {
      const idx = chemModel.items.findIndex((i) => i.id === selectedIds[0]);
      if (idx < 0) return;
      const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= chemModel.items.length) return;
      const next = [...chemModel.items];
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
      onCommitCode(serializeChemistry({ ...chemModel, items: next }));
      setSelectedIds([`ch_${targetIdx + 1}`]);
      return;
    }
    if (!isMC || !mcModel) return;
    const idx = mcModel.items.findIndex((i) => i.id === selectedIds[0]);
    if (idx < 0) return;
    const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
    if (targetIdx < 0 || targetIdx >= mcModel.items.length) return;
    const next = [...mcModel.items];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: next }));
    setSelectedIds([`mc_${targetIdx + 1}`]);
  };

  // Keyboard shortcuts scoped cleanly away from inputs/textareas
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const tgt = ev.target as HTMLElement | null;
      if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.tagName === 'SELECT' || tgt.isContentEditable)) {
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) onRedo();
        else onUndo();
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') {
        ev.preventDefault();
        onRedo();
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'c' && isChem && chemModel && selectedIds.length > 0) {
        setClipboardChem(chemModel.items.filter((i) => selectedIds.includes(i.id)));
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'v' && isChem && chemModel && clipboardChem.length > 0) {
        ev.preventDefault();
        const clones = clipboardChem.map((it) => ({
          ...it,
          id: `ch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          x1: it.x1 + 20,
          y1: it.y1 + 20,
          x2: it.x2 !== undefined ? it.x2 + 20 : undefined,
          y2: it.y2 !== undefined ? it.y2 + 20 : undefined,
          points: it.points?.map(([px, py]) => [px + 20, py + 20] as [number, number]),
        }));
        const baseIdx = chemModel.items.length;
        onCommitCode(serializeChemistry({ ...chemModel, items: [...chemModel.items, ...clones] }));
        setSelectedIds(clones.map((_, idx) => `ch_${baseIdx + idx + 1}`));
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'c' && isMC && mcModel && selectedIds.length > 0) {
        setClipboardMC(mcModel.items.filter((i) => selectedIds.includes(i.id)));
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'v' && isMC && mcModel && clipboardMC.length > 0) {
        ev.preventDefault();
        const clones = clipboardMC.map((it) => ({
          ...it,
          id: `mc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          x1: it.x1 + 20,
          y1: it.y1 + 20,
          x2: it.x2 + 20,
          y2: it.y2 + 20,
          points: it.points?.map(([px, py]) => [px + 20, py + 20] as [number, number]),
        }));
        const baseIdx = mcModel.items.length;
        onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: [...mcModel.items, ...clones] }));
        setSelectedIds(clones.map((_, idx) => `mc_${baseIdx + idx + 1}`));
      } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
        if (selectedIds.length > 0) {
          ev.preventDefault();
          deleteSelected();
        }
      } else if (ev.key === 'Escape') {
        setTool('select');
        setPendingPick([]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onUndo, onRedo, isMC, mcModel, isChem, chemModel, selectedIds, clipboardMC, clipboardChem, deleteSelected, onCommitCode]);

  const appendMechItem = (baseItem: MechCircuitItem) => {
    if (!mcModel) return;
    let baseList = mcModel.items;
    let finalItem = baseItem;
    if (autoNumber) {
      const res = applySmartAutoNumbering(baseItem, baseList);
      finalItem = res.item;
      if (res.updatedExisting) baseList = res.updatedExisting;
    }
    const nextId = `mc_${baseList.length + 1}`;
    onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: [...baseList, finalItem] }));
    setSelectedIds([nextId]);
  };

  // Quick-insert helper centered in viewport
  const quickInsertMC = (cmd: string) => {
    if (!mcModel) return;
    const cx = snapCoord(pan.x + BASE_W / (2 * zoom) - 45, snapStep || 10);
    const cy = snapCoord(pan.y + BASE_H / (2 * zoom), snapStep || 10);
    appendMechItem(createMechItem(cmd, cx, cy));
    setTool('select');
  };

  const quickInsertChem = (cmd: ChemItemKind) => {
    if (!chemModel) return;
    const cx = snapCoord(pan.x + BASE_W / (2 * zoom), snapStep || 10);
    const cy = snapCoord(pan.y + BASE_H / (2 * zoom), snapStep || 10);
    const item = createChemItem(cmd, cx, cy);
    const nextId = `ch_${chemModel.items.length + 1}`;
    onCommitCode(serializeChemistry({ ...chemModel, items: [...chemModel.items, item] }));
    setSelectedIds([nextId]);
    setTool('select');
  };

  // Next available letter point name A..Z
  const nextGeoPointName = () => {
    const used = new Set(Array.from(geoPoints.keys()));
    for (let c = 65; c <= 90; c++) {
      const ch = String.fromCharCode(c);
      if (!used.has(ch)) return ch;
    }
    return `P${used.size + 1}`;
  };

  // Canvas pointer handlers
  const onCanvasMouseDown = (ev: React.MouseEvent<SVGSVGElement>) => {
    if (ev.button === 1 || tool === 'pan') {
      ev.preventDefault();
      dragRef.current = { kind: 'pan', startWorld: [0, 0], startClient: [ev.clientX, ev.clientY], startPan: { ...pan } };
      return;
    }
    const world = clientToWorld(ev.clientX, ev.clientY);
    const wx = snapCoord(world[0], snapStep);
    const wy = snapCoord(world[1], snapStep);

    // Creation / placement tool modes
    if (isMC && mcModel && tool !== 'select') {
      const meta = getMechElementMeta(tool);
      if (meta.shapeKind === 'point' || meta.shapeKind === 'box' || meta.shapeKind === 'circle' || meta.shapeKind === 'polyline') {
        appendMechItem(createMechItem(tool, wx, wy));
        setTool('select');
      } else {
        dragRef.current = {
          kind: 'mc_create',
          startWorld: [wx, wy],
          startClient: [ev.clientX, ev.clientY],
          startPan: pan,
          createCmd: tool,
        };
        setGhostLine([wx, wy, wx + 90, wy]);
      }
      return;
    }

    if (isChem && chemModel && tool !== 'select') {
      const meta = getChemElementMeta(tool);
      if (meta.shapeKind === 'two_point') {
        dragRef.current = {
          kind: 'chem_create',
          startWorld: [wx, wy],
          startClient: [ev.clientX, ev.clientY],
          startPan: pan,
          createCmd: tool,
        };
        setGhostLine([wx, wy, wx + 90, wy]);
      } else {
        const item = createChemItem(tool as ChemItemKind, wx, wy);
        const nextId = `ch_${chemModel.items.length + 1}`;
        onCommitCode(serializeChemistry({ ...chemModel, items: [...chemModel.items, item] }));
        setSelectedIds([nextId]);
        setTool('select');
      }
      return;
    }

    if (isGeo && geoModel && tool !== 'select') {
      if (tool === 'point') {
        const name = nextGeoPointName();
        const np: GeometryItem = { id: `geo_new_${Date.now()}`, cmd: 'point', name, x1: wx, y1: wy, w: 0, h: 0, r: 4, refs: [], label: name, dashed: false };
        onCommitCode(serializeGeometry({ ...geoModel, items: [...geoModel.items, np] }));
        setSelectedIds([np.id]);
        return;
      }
      if (tool === 'circle') {
        const nc: GeometryItem = { id: `geo_new_${Date.now()}`, cmd: 'circle', x1: wx, y1: wy, w: 0, h: 0, r: 45, refs: [], label: 'O', dashed: false };
        onCommitCode(serializeGeometry({ ...geoModel, items: [...geoModel.items, nc] }));
        setSelectedIds([nc.id]);
        setTool('select');
        return;
      }
    }

    if (isBlk && blkModel && tool.startsWith('add_')) {
      const kind = tool.slice(4) as BlockNodeItem['kind'];
      const col = Number(((world[0] - 80) / BLOCK_CELL_W + blkLayout.minC).toFixed(1));
      const row = Number(((world[1] - 75) / BLOCK_CELL_H + blkLayout.minR).toFixed(1));
      const newId = `${kind}_${Date.now().toString().slice(-4)}`;
      const node: BlockNodeItem = {
        id: newId,
        kind,
        label: kind === 'sum' || kind === 'dot' ? '' : kind === 'io' ? 'U(s)' : 'G(s)',
        col: Math.round(col * 2) / 2,
        row: Math.round(row * 2) / 2,
      };
      onCommitCode(serializeBlock({ ...blkModel, nodes: [...blkModel.nodes, node] }));
      setSelectedIds([newId]);
      setTool('select');
      return;
    }

    if (isGraph && graphModel && graphModel.supported && tool === 'add_node') {
      const newId = `N${graphModel.nodes.length + 1}`;
      const nn: FlowGraphNode = { id: newId, label: tx(`节点 ${graphModel.nodes.length + 1}`, `Node ${graphModel.nodes.length + 1}`), shape: addGraphShape, x: wx, y: wy };
      setGraphPosMap((prev) => ({ ...prev, [newId]: { x: wx, y: wy } }));
      const nextM = { ...graphModel, nodes: [...graphModel.nodes, nn] };
      onCommitCode(engine === 'd2' ? serializeD2Graph(nextM) : serializeMermaidFlowchart(nextM));
      setSelectedIds([newId]);
      setTool('select');
      return;
    }

    // Empty canvas click starts marquee or deselects
    if (!ev.shiftKey) setSelectedIds([]);
    setPendingPick([]);
    dragRef.current = { kind: 'marquee', startWorld: world, startClient: [ev.clientX, ev.clientY], startPan: pan };
  };

  const onCanvasMouseMove = (ev: React.MouseEvent<SVGSVGElement>) => {
    const world = clientToWorld(ev.clientX, ev.clientY);
    setCursorPt([Math.round(world[0]), Math.round(world[1])]);
    const d = dragRef.current;
    if (!d) return;

    if (d.kind === 'pan') {
      const dx = (ev.clientX - d.startClient[0]) / zoom;
      const dy = (ev.clientY - d.startClient[1]) / zoom;
      setPan({ x: Math.round(d.startPan.x - dx), y: Math.round(d.startPan.y - dy) });
      return;
    }

    if (d.kind === 'marquee') {
      setMarqueeRect([
        Math.min(d.startWorld[0], world[0]),
        Math.min(d.startWorld[1], world[1]),
        Math.abs(world[0] - d.startWorld[0]),
        Math.abs(world[1] - d.startWorld[1]),
      ]);
      return;
    }

    const wx = snapCoord(world[0], snapStep);
    const wy = snapCoord(world[1], snapStep);
    const dx = snapCoord(world[0] - d.startWorld[0], snapStep);
    const dy = snapCoord(world[1] - d.startWorld[1], snapStep);

    if (d.kind === 'mc_create' || d.kind === 'chem_create') {
      let ex = wx, ey = wy;
      if (ev.shiftKey) {
        if (Math.abs(ex - d.startWorld[0]) >= Math.abs(ey - d.startWorld[1])) ey = d.startWorld[1];
        else ex = d.startWorld[0];
      }
      setGhostLine([d.startWorld[0], d.startWorld[1], ex, ey]);
      return;
    }

    if (isChem && chemModel && d.origChem) {
      d.moved = true;
      if (d.kind === 'chem_move') {
        const moveSet = new Set(d.origChem.map((o) => o.id));
        const origById = new Map(d.origChem.map((o) => [o.id, o]));
        const nextItems = chemModel.items.map((it) => {
          if (!moveSet.has(it.id)) return it;
          const o = origById.get(it.id)!;
          return {
            ...it,
            x1: o.x1 + dx,
            y1: o.y1 + dy,
            x2: o.x2 !== undefined ? o.x2 + dx : undefined,
            y2: o.y2 !== undefined ? o.y2 + dy : undefined,
            points: o.points?.map(([px, py]) => [px + dx, py + dy] as [number, number]),
          };
        });
        onCommitCode(serializeChemistry({ ...chemModel, items: nextItems }));
      } else if ((d.kind === 'chem_p1' || d.kind === 'chem_p2') && d.itemId) {
        const nextItems = chemModel.items.map((it) => {
          if (it.id !== d.itemId) return it;
          let tx = wx, ty = wy;
          if (ev.shiftKey) {
            const ox = d.kind === 'chem_p1' ? (it.x2 ?? it.x1 + 60) : it.x1;
            const oy = d.kind === 'chem_p1' ? (it.y2 ?? it.y1) : it.y1;
            if (Math.abs(tx - ox) >= Math.abs(ty - oy)) ty = oy;
            else tx = ox;
          }
          return d.kind === 'chem_p1' ? { ...it, x1: tx, y1: ty } : { ...it, x2: tx, y2: ty };
        });
        onCommitCode(serializeChemistry({ ...chemModel, items: nextItems }));
      } else if (d.kind === 'chem_box_resize' && d.itemId) {
        const nextItems = chemModel.items.map((it) => {
          if (it.id !== d.itemId) return it;
          return { ...it, w: Math.max(16, Math.round(Math.abs(wx - it.x1) * 2)), h: Math.max(16, Math.round(Math.abs(wy - it.y1) * 2)) };
        });
        onCommitCode(serializeChemistry({ ...chemModel, items: nextItems }));
      } else if (d.kind === 'chem_poly_pt' && d.itemId && d.ptIndex !== undefined) {
        const nextItems = chemModel.items.map((it) => {
          if (it.id !== d.itemId || !it.points) return it;
          const pts = it.points.map(([px, py], idx) => (idx === d.ptIndex ? ([wx, wy] as [number, number]) : ([px, py] as [number, number])));
          return { ...it, points: pts };
        });
        onCommitCode(serializeChemistry({ ...chemModel, items: nextItems }));
      }
      return;
    }

    if (isMC && mcModel && d.origMC) {
      d.moved = true;
      if (d.kind === 'mc_move') {
        const moveSet = new Set(d.origMC.map((o) => o.id));
        const origById = new Map(d.origMC.map((o) => [o.id, o]));
        const nextItems = mcModel.items.map((it) => {
          if (!moveSet.has(it.id)) return it;
          const o = origById.get(it.id)!;
          return {
            ...it,
            x1: o.x1 + dx,
            y1: o.y1 + dy,
            x2: o.x2 + dx,
            y2: o.y2 + dy,
            points: o.points?.map(([px, py]) => [px + dx, py + dy] as [number, number]),
          };
        });
        onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
      } else if ((d.kind === 'mc_p1' || d.kind === 'mc_p2') && d.itemId) {
        const nextItems = mcModel.items.map((it) => {
          if (it.id !== d.itemId) return it;
          let tx = wx, ty = wy;
          if (ev.shiftKey) {
            const ox = d.kind === 'mc_p1' ? it.x2 : it.x1;
            const oy = d.kind === 'mc_p1' ? it.y2 : it.y1;
            if (Math.abs(tx - ox) >= Math.abs(ty - oy)) ty = oy;
            else tx = ox;
          }
          return d.kind === 'mc_p1' ? { ...it, x1: tx, y1: ty } : { ...it, x2: tx, y2: ty };
        });
        onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
      } else if (d.kind === 'mc_box_resize' && d.itemId) {
        const nextItems = mcModel.items.map((it) => {
          if (it.id !== d.itemId) return it;
          return { ...it, w: Math.max(24, Math.round(Math.abs(wx - it.x1) * 2)), h: Math.max(20, Math.round(Math.abs(wy - it.y1) * 2)) };
        });
        onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
      } else if (d.kind === 'mc_circle_r' && d.itemId) {
        const nextItems = mcModel.items.map((it) => (it.id !== d.itemId ? it : { ...it, r: Math.max(8, Math.round(Math.hypot(wx - it.x1, wy - it.y1))) }));
        onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
      } else if (d.kind === 'mc_poly_pt' && d.itemId && d.ptIndex !== undefined) {
        const nextItems = mcModel.items.map((it) => {
          if (it.id !== d.itemId || !it.points) return it;
          const pts = it.points.map(([px, py], idx) => (idx === d.ptIndex ? ([wx, wy] as [number, number]) : ([px, py] as [number, number])));
          return { ...it, points: pts };
        });
        onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
      }
      return;
    }

    if (isGeo && geoModel && d.itemId) {
      d.moved = true;
      const nextItems = geoModel.items.map((it) => {
        if (it.id !== d.itemId) return it;
        if (d.kind === 'geo_circle_r') return { ...it, r: Math.max(8, Math.round(Math.hypot(wx - it.x1, wy - it.y1))) };
        return { ...it, x1: wx, y1: wy };
      });
      onCommitCode(serializeGeometry({ ...geoModel, items: nextItems }));
      return;
    }

    if (isBlk && blkModel && d.itemId) {
      d.moved = true;
      const col = Math.round(((world[0] - 80) / BLOCK_CELL_W + blkLayout.minC) * 2) / 2;
      const row = Math.round(((world[1] - 75) / BLOCK_CELL_H + blkLayout.minR) * 2) / 2;
      const nextNodes = blkModel.nodes.map((n) => (n.id === d.itemId ? { ...n, col, row } : n));
      onCommitCode(serializeBlock({ ...blkModel, nodes: nextNodes }));
      return;
    }

    if (isGraph && d.kind === 'graph_node' && d.itemId) {
      setGraphPosMap((prev) => ({ ...prev, [d.itemId!]: { x: wx, y: wy } }));
    }
  };

  const onCanvasMouseUp = (ev: React.MouseEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;

    if (d.kind === 'mc_create' && mcModel && d.createCmd) {
      const world = clientToWorld(ev.clientX, ev.clientY);
      let ex = snapCoord(world[0], snapStep);
      let ey = snapCoord(world[1], snapStep);
      if (ev.shiftKey) {
        if (Math.abs(ex - d.startWorld[0]) >= Math.abs(ey - d.startWorld[1])) ey = d.startWorld[1];
        else ex = d.startWorld[0];
      }
      if (Math.hypot(ex - d.startWorld[0], ey - d.startWorld[1]) < 12) {
        ex = d.startWorld[0] + 90;
        ey = d.startWorld[1];
      }
      appendMechItem(createMechItem(d.createCmd, d.startWorld[0], d.startWorld[1], ex, ey));
      setGhostLine(null);
      setTool('select');
      return;
    }

    if (d.kind === 'chem_create' && chemModel && d.createCmd) {
      const world = clientToWorld(ev.clientX, ev.clientY);
      let ex = snapCoord(world[0], snapStep);
      let ey = snapCoord(world[1], snapStep);
      if (ev.shiftKey) {
        if (Math.abs(ex - d.startWorld[0]) >= Math.abs(ey - d.startWorld[1])) ey = d.startWorld[1];
        else ex = d.startWorld[0];
      }
      if (Math.hypot(ex - d.startWorld[0], ey - d.startWorld[1]) < 12) {
        ex = d.startWorld[0] + 90;
        ey = d.createCmd === 'condenser' ? d.startWorld[1] + 45 : d.startWorld[1];
      }
      const created = createChemItem(d.createCmd as ChemItemKind, d.startWorld[0], d.startWorld[1], ex, ey);
      const nextId = `ch_${chemModel.items.length + 1}`;
      onCommitCode(serializeChemistry({ ...chemModel, items: [...chemModel.items, created] }));
      setSelectedIds([nextId]);
      setGhostLine(null);
      setTool('select');
      return;
    }

    if (d.kind === 'marquee' && marqueeRect) {
      const [rx, ry, rw, rh] = marqueeRect;
      setMarqueeRect(null);
      if (rw > 6 && rh > 6 && isMC) {
        const hit = mcRendered
          .filter(({ bounds: [bx1, by1, bx2, by2] }) => bx2 >= rx && bx1 <= rx + rw && by2 >= ry && by1 <= ry + rh)
          .map((r) => r.item.id);
        setSelectedIds(hit);
      } else if (rw > 6 && rh > 6 && isChem) {
        const hit = chemRendered
          .filter(({ bounds: [bx1, by1, bx2, by2] }) => bx2 >= rx && bx1 <= rx + rw && by2 >= ry && by1 <= ry + rh)
          .map((r) => r.item.id);
        setSelectedIds(hit);
      }
    }
  };

  // Interactive click logic for Geometry / Block / SFG / Graph nodes
  const handlePickConnectNode = (pickKey: string) => {
    if (isBlk && blkModel && tool === 'connect') {
      const next = [...pendingPick, pickKey];
      if (next.length < 2) {
        setPendingPick(next);
        return;
      }
      const [from, to] = next;
      const toNode = blkModel.nodes.find((n) => n.id === to);
      const newConn = { id: `blk_c_${Date.now()}`, from, to, label: '', sign: toNode?.kind === 'sum' ? '+' : '' };
      onCommitCode(serializeBlock({ ...blkModel, conns: [...blkModel.conns, newConn] }));
      setSelectedIds([newConn.id]);
      setPendingPick([]);
      setTool('select');
      return;
    }

    if (isSFG && sfgModel && tool === 'connect') {
      const next = [...pendingPick, pickKey];
      if (next.length < 2) {
        setPendingPick(next);
        return;
      }
      const [from, to] = next;
      const newEdge = { id: `sfg_e_${Date.now()}`, from, to, label: 'G_1', side: 'auto' as const };
      onCommitCode(serializeSFG({ ...sfgModel, edges: [...sfgModel.edges, newEdge] }));
      setSelectedIds([newEdge.id]);
      setPendingPick([]);
      setTool('select');
      return;
    }

    if (isGraph && graphModel && graphModel.supported && tool === 'connect') {
      const next = [...pendingPick, pickKey];
      if (next.length < 2) {
        setPendingPick(next);
        return;
      }
      const [from, to] = next;
      const newEdge: FlowGraphEdge = { id: `g_e_${Date.now()}`, from, to, label: '', style: 'solid' };
      const nextM = { ...graphModel, edges: [...graphModel.edges, newEdge] };
      onCommitCode(engine === 'd2' ? serializeD2Graph(nextM) : serializeMermaidFlowchart(nextM));
      setSelectedIds([newEdge.id]);
      setPendingPick([]);
      setTool('select');
      return;
    }

    if (isGeo && geoModel && (tool === 'segment' || tool === 'line' || tool === 'vector' || tool === 'triangle' || tool === 'angle')) {
      const needCount = tool === 'triangle' || tool === 'angle' ? 3 : 2;
      const next = [...pendingPick, pickKey];
      if (next.length < needCount) {
        setPendingPick(next);
        return;
      }
      const item: GeometryItem = {
        id: `geo_${Date.now()}`,
        cmd: tool as GeometryItem['cmd'],
        x1: 0,
        y1: 0,
        w: 0,
        h: 0,
        r: 24,
        refs: next.slice(0, needCount),
        label: tool === 'angle' ? '\\theta' : '',
        dashed: false,
      };
      onCommitCode(serializeGeometry({ ...geoModel, items: [...geoModel.items, item] }));
      setSelectedIds([item.id]);
      setPendingPick([]);
      setTool('select');
    }
  };

  // Single selected item lookup for Inspector
  const singleId = selectedIds.length === 1 ? selectedIds[0] : null;
  const selMC = isMC && mcModel && singleId ? mcModel.items.find((i) => i.id === singleId) || null : null;
  const selChem = isChem && chemModel && singleId ? chemModel.items.find((i) => i.id === singleId) || null : null;
  const selGeo = isGeo && geoModel && singleId ? geoModel.items.find((i) => i.id === singleId) || null : null;
  const selBlkNode = isBlk && blkModel && singleId ? blkModel.nodes.find((n) => n.id === singleId) || null : null;
  const selBlkConn = isBlk && blkModel && singleId ? blkModel.conns.find((c) => c.id === singleId) || null : null;
  const selSFGNode = isSFG && sfgModel && singleId && singleId.startsWith('sfg_n_') ? singleId.slice(6) : null;
  const selSFGEdge = isSFG && sfgModel && singleId ? sfgModel.edges.find((e) => e.id === singleId) || null : null;
  const selGraphNode = isGraph && graphModel && singleId ? graphModel.nodes.find((n) => n.id === singleId) || null : null;
  const selGraphEdge = isGraph && graphModel && singleId ? graphModel.edges.find((e) => e.id === singleId) || null : null;

  const docTitleVal = mcModel?.title ?? chemModel?.title ?? geoModel?.title ?? blkModel?.title ?? sfgModel?.title ?? '';
  const docCapVal = mcModel?.caption ?? chemModel?.caption ?? geoModel?.caption ?? blkModel?.caption ?? sfgModel?.caption ?? '';

  const updateTitleCaption = (nextTitle: string, nextCaption: string) => {
    if (isMC && mcModel) onCommitCode(serializeMechanicsCircuit({ ...mcModel, title: nextTitle, caption: nextCaption }));
    else if (isChem && chemModel) onCommitCode(serializeChemistry({ ...chemModel, title: nextTitle, caption: nextCaption }));
    else if (isGeo && geoModel) onCommitCode(serializeGeometry({ ...geoModel, title: nextTitle, caption: nextCaption }));
    else if (isBlk && blkModel) onCommitCode(serializeBlock({ ...blkModel, title: nextTitle, caption: nextCaption }));
    else if (isSFG && sfgModel) onCommitCode(serializeSFG({ ...sfgModel, title: nextTitle, caption: nextCaption }));
  };

  const vbX = pan.x;
  const vbY = pan.y;
  const vbW = BASE_W / zoom;
  const vbH = BASE_H / zoom;

  if (isGraph && graphModel && !graphModel.supported) {
    return (
      <div className="sde-shell">
        <div className="sde-unsupported">
          <div>{graphModel.unsupportedReason}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                const sample: FlowGraphModel = {
                  direction: 'LR',
                  supported: true,
                  nodes: [
                    { id: 'A', label: tx('输入模块', 'Input'), shape: 'round', x: 110, y: 180 },
                    { id: 'B', label: tx('核心处理', 'Process'), shape: 'rect', x: 270, y: 180 },
                    { id: 'C', label: tx('判定决策', 'Decision'), shape: 'diamond', x: 430, y: 180 },
                  ],
                  edges: [
                    { id: 'e1', from: 'A', to: 'B', label: tx('数据', 'data'), style: 'solid' },
                    { id: 'e2', from: 'B', to: 'C', label: tx('校验', 'check'), style: 'solid' },
                  ],
                };
                onCommitCode(engine === 'd2' ? serializeD2Graph(sample) : serializeMermaidFlowchart(sample));
              }}
            >
              {tx('转为扁平画布', 'Convert to Flat Canvas')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="sde-shell">
      {/* Top Studio Bar */}
      <div className="sde-toolbar">
        {!isGraph ? (
          <div className="sde-meta-inputs">
            <input
              className="input"
              style={{ width: 165, padding: '4px 8px', fontSize: 12 }}
              value={docTitleVal}
              onChange={(e) => updateTitleCaption(e.target.value, docCapVal)}
              placeholder={tx('标题', 'Title')}
            />
            <input
              className="input"
              style={{ width: 145, padding: '4px 8px', fontSize: 12 }}
              value={docCapVal}
              onChange={(e) => updateTitleCaption(docTitleVal, e.target.value)}
              placeholder={tx('注脚', 'Caption')}
            />
          </div>
        ) : (
          <div className="sde-meta-inputs">
            <CustomSelect
              className="select"
              style={{ width: 118, padding: '4px 8px', fontSize: 12 }}
              sheetTitle={tx('选择流图方向', 'Select Flow Direction')}
              value={graphModel?.direction || 'LR'}
              onChange={(e) => {
                if (!graphModel) return;
                const dir = e.target.value as GraphDirection;
                const next = { ...graphModel, direction: dir };
                setGraphPosMap({});
                onCommitCode(engine === 'd2' ? serializeD2Graph(next) : serializeMermaidFlowchart(next));
              }}
            >
              <option value="LR">{tx('→ 左到右', '→ Left to Right')}</option>
              <option value="TD">{tx('↓ 上到下', '↓ Top to Bottom')}</option>
              <option value="RL">{tx('← 右到左', '← Right to Left')}</option>
              <option value="BT">{tx('↑ 下到上', '↑ Bottom to Top')}</option>
            </CustomSelect>
          </div>
        )}

        <div className="sde-tool-actions">
          <button type="button" className="btn btn-sm" disabled={!canUndo} onClick={onUndo} title={tx('撤销', 'Undo')}><Undo2 size={13} /></button>
          <button type="button" className="btn btn-sm" disabled={!canRedo} onClick={onRedo} title={tx('重做', 'Redo')}><Redo2 size={13} /></button>
          {(isMC || isChem) && (
            <button type="button" className="btn btn-sm" disabled={selectedIds.length === 0} onClick={duplicateSelected} title={tx('复制', 'Duplicate')}>
              <Copy size={13} />
            </button>
          )}
          <button type="button" className="btn btn-sm btn-danger" disabled={selectedIds.length === 0} onClick={deleteSelected} title={tx('删除', 'Delete')}>
            <Trash2 size={13} />
          </button>

          {isMC && mcModel && (
            <>
              <button
                type="button"
                className={`btn btn-sm ${autoNumber ? 'btn-primary' : ''}`}
                aria-pressed={autoNumber}
                onClick={() => {
                  const next = !autoNumber;
                  setAutoNumber(next);
                  localStorage.setItem('logos_diag_auto_num', next ? '1' : '0');
                }}
                title={tx('自动编号', 'Auto Number')}
              >
                <Hash size={13} /> {tx('自动编号', 'Auto Number')}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const compacted = compactMechanicsLayout(mcModel);
                  onCommitCode(serializeMechanicsCircuit(compacted));
                  showHudNotice(tx('已重排', 'Auto-arranged'));
                }}
                title={tx('自动排版', 'Auto Layout')}
              >
                <LayoutGrid size={13} /> {tx('自动排版', 'Auto Layout')}
              </button>
            </>
          )}

          {(isBlk || isSFG) && (
            <>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  if (isBlk) {
                    const res = convertBlockToSFG(code);
                    if (onSwitchEngineCode) onSwitchEngineCode('sfg', res.code);
                    else onCommitCode(res.code);
                  } else {
                    const res = convertSFGToBlock(code);
                    if (onSwitchEngineCode) onSwitchEngineCode('block', res.code);
                    else onCommitCode(res.code);
                  }
                }}
              >
                <ArrowLeftRight size={13} /> {isBlk ? tx('转为信号流图', 'Convert to SFG') : tx('转为方框图', 'Convert to Block')}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${masonRes ? 'btn-primary' : ''}`}
                onClick={() => setMasonRes(simplifyControlDiagram(isBlk ? 'block' : 'sfg', code))}
              >
                <Sparkles size={13} /> {tx('化简·梅森求解', 'Simplify · Mason')}
              </button>
            </>
          )}

          {(isMC || isChem) && selectedIds.length >= 2 && (
            <div className="sde-align-group">
              <button type="button" className="btn btn-sm" onClick={() => alignSelected('left')} title={tx('左对齐', 'Align Left')}><AlignStartVertical size={13} /></button>
              <button type="button" className="btn btn-sm" onClick={() => alignSelected('hcenter')} title={tx('水平居中', 'Align H-Center')}><AlignCenterVertical size={13} /></button>
              <button type="button" className="btn btn-sm" onClick={() => alignSelected('right')} title={tx('右对齐', 'Align Right')}><AlignEndVertical size={13} /></button>
              <button type="button" className="btn btn-sm" onClick={() => alignSelected('top')} title={tx('顶对齐', 'Align Top')}><AlignStartHorizontal size={13} /></button>
              <button type="button" className="btn btn-sm" onClick={() => alignSelected('vcenter')} title={tx('垂直居中', 'Align V-Center')}><AlignCenterHorizontal size={13} /></button>
              <button type="button" className="btn btn-sm" onClick={() => alignSelected('bottom')} title={tx('底对齐', 'Align Bottom')}><AlignEndHorizontal size={13} /></button>
            </div>
          )}

          {(isMC || isChem) && selectedIds.length === 1 && (
            <>
              <button type="button" className="btn btn-sm" onClick={() => reorderSelected('up')} title={tx('上移图层', 'Move Up')}><ArrowUp size={13} /></button>
              <button type="button" className="btn btn-sm" onClick={() => reorderSelected('down')} title={tx('下移图层', 'Move Down')}><ArrowDown size={13} /></button>
            </>
          )}

          <button type="button" className={`btn btn-sm ${showGrid ? 'btn-primary' : ''}`} onClick={() => setShowGrid((g) => !g)} title={tx('网格', 'Grid')}>
            <Grid size={13} />
          </button>
          <CustomSelect
            className="select"
            style={{ width: 68, padding: '3px 6px', fontSize: 11.5 }}
            sheetTitle={tx('网格吸附步长', 'Grid Snap Step')}
            value={String(snapStep)}
            onChange={(e) => setSnapStep(Number(e.target.value))}
          >
            <option value="0">{tx('自由', 'Free')}</option>
            <option value="5">5px</option>
            <option value="10">10px</option>
            <option value="20">20px</option>
          </CustomSelect>

          <button type="button" className="btn btn-sm" onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))} title={tx('缩小', 'Zoom Out')}><ZoomOut size={13} /></button>
          <span className="mono" style={{ fontSize: 11.5, minWidth: 38, textAlign: 'center', color: 'var(--text-muted)' }}>{Math.round(zoom * 100)}%</span>
          <button type="button" className="btn btn-sm" onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.15).toFixed(2))))} title={tx('放大', 'Zoom In')}><ZoomIn size={13} /></button>
          <button type="button" className="btn btn-sm" onClick={fitToContent} title={tx('适应画布', 'Fit Canvas')}><Maximize2 size={13} /></button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            title={tx('重置视角', 'Reset View')}
          >
            <RotateCcw size={13} />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={() => {
              setSelectedIds([]);
              if (isMC && mcModel) onCommitCode(serializeMechanicsCircuit({ ...mcModel, title: '', caption: '', items: [] }));
              else if (isChem && chemModel) onCommitCode(serializeChemistry({ ...chemModel, title: '', caption: '', items: [] }));
              else if (isGeo && geoModel) onCommitCode(serializeGeometry({ ...geoModel, title: '', caption: '', items: [] }));
              else if (isBlk && blkModel) onCommitCode(serializeBlock({ ...blkModel, title: '', caption: '', nodes: [], conns: [] }));
              else if (isSFG && sfgModel) onCommitCode(serializeSFG({ ...sfgModel, title: '', caption: '', nodes: ['R(s)', 'Y(s)'], edges: [] }));
              else if (isGraph && graphModel) {
                setGraphPosMap({});
                onCommitCode(engine === 'd2' ? serializeD2Graph({ ...graphModel, nodes: [], edges: [] }) : serializeMermaidFlowchart({ ...graphModel, nodes: [], edges: [] }));
              }
              onClearAll?.();
            }}
          >
            {tx('清空', 'Clear')}
          </button>
        </div>
      </div>

      {masonRes && (isBlk || isSFG) && (() => {
        const fpMd = masonRes.forwardPaths.map((p, idx) => `$P_{${idx + 1}}=${p.gain}$ ($\\Delta_{${idx + 1}}=${p.cofactor}$)`).join(tx('； ', '; ')) || tx('无', 'None');
        const loopMd = masonRes.loops.map((l, idx) => `$L_{${idx + 1}}=${l.gain}$`).join(tx('； ', '; ')) || tx('无', 'None');
        const masonMd = `$$T(s) = ${masonRes.transferFunction}$$\n\n- **${tx('前向通路：', 'Forward Paths: ')}** ${fpMd}\n- **${tx('特征回路：', 'Feedback Loops: ')}** ${loopMd}${tx('，', ', ')}$\\Delta = ${masonRes.delta}$`;
        return (
          <div className="sde-mason-drawer">
            <div className="sde-mason-head">
              <strong>{tx('梅森求解', "Mason's Gain Solver")}</strong>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    onCommitCode(masonRes.simplifiedCode);
                    setMasonRes(null);
                  }}
                >
                  {tx('应用化简', 'Apply Simplified')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    if (onSwitchEngineCode) {
                      onSwitchEngineCode(isBlk ? 'sfg' : 'block', isBlk ? masonRes.sfgCode : masonRes.blockCode);
                    }
                    setMasonRes(null);
                  }}
                >
                  {isBlk ? tx('在信号流图打开', 'Open in SFG') : tx('在方框图打开', 'Open in Block')}
                </button>
                <button type="button" className="btn btn-sm" onClick={() => setMasonRes(null)} title={tx('关闭', 'Close')}>
                  <X size={13} />
                </button>
              </div>
            </div>
            <div className="sde-mason-md">
              <MarkdownLatexView content={masonMd} theme={theme} />
            </div>
          </div>
        );
      })()}

      {/* Main 3-Pane Visual Studio */}
      <div className="sde-workbench">
        {/* Left Palette */}
        <aside className="sde-toolbox">
          <div className="sde-base-tools">
            <button
              type="button"
              className={`btn btn-sm ${tool === 'select' ? 'btn-primary' : ''}`}
              onClick={() => { setTool('select'); setPendingPick([]); }}
            >
              <MousePointer2 size={13} /> {tx('选择', 'Select')}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tool === 'pan' ? 'btn-primary' : ''}`}
              onClick={() => { setTool('pan'); setPendingPick([]); }}
            >
              <Hand size={13} /> {tx('平移', 'Pan')}
            </button>
          </div>

          {isMC && (
            <>
              <div className="sde-cat-tabs">
                {(['all', 'circuit', 'mechanics', 'common'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`sde-cat-pill ${catFilter === cat ? 'active' : ''}`}
                    onClick={() => setCatFilter(cat)}
                  >
                    {cat === 'all' ? tx('全部', 'All') : cat === 'circuit' ? tx('电路', 'Circuit') : cat === 'mechanics' ? tx('力学', 'Mechanics') : tx('基础', 'Basic')}
                  </button>
                ))}
              </div>
              <div className="sde-palette-list">
                {MECH_CIRCUIT_CATALOG.filter((m) => catFilter === 'all' || m.category === catFilter).map((m) => (
                  <div key={m.cmd} className={`sde-pal-row ${tool === m.cmd ? 'active' : ''}`}>
                    <button
                      type="button"
                      className="sde-pal-pick"
                      onClick={() => setTool(m.cmd)}
                    >
                      {diagLabel(m.label)}
                    </button>
                    <button
                      type="button"
                      className="sde-pal-quick"
                      onClick={() => quickInsertMC(m.cmd)}
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {isChem && (
            <>
              <div className="sde-cat-tabs">
                {(['all', 'vessel', 'support', 'reaction'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`sde-cat-pill ${chemCat === cat ? 'active' : ''}`}
                    onClick={() => setChemCat(cat)}
                  >
                    {cat === 'all' ? tx('全部', 'All') : cat === 'vessel' ? tx('容器', 'Vessel') : cat === 'support' ? tx('支撑', 'Support') : tx('反应', 'Reaction')}
                  </button>
                ))}
              </div>
              <div className="sde-palette-list">
                {CHEM_CATALOG.filter((m) => chemCat === 'all' || m.category === chemCat).map((m) => (
                  <div key={m.cmd} className={`sde-pal-row ${tool === m.cmd ? 'active' : ''}`}>
                    <button
                      type="button"
                      className="sde-pal-pick"
                      onClick={() => setTool(m.cmd)}
                    >
                      {diagLabel(m.label)}
                    </button>
                    <button
                      type="button"
                      className="sde-pal-quick"
                      onClick={() => quickInsertChem(m.cmd)}
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {isGeo && (
            <div className="sde-palette-list">
              {[
                { k: 'point', label: tx('点', 'Point') },
                { k: 'circle', label: tx('圆', 'Circle') },
                { k: 'segment', label: tx('线段', 'Segment') },
                { k: 'line', label: tx('直线', 'Line') },
                { k: 'vector', label: tx('向量', 'Vector') },
                { k: 'triangle', label: tx('三角形', 'Triangle') },
                { k: 'angle', label: tx('角弧', 'Angle') },
              ].map((g) => (
                <button
                  key={g.k}
                  type="button"
                  className={`btn btn-sm ${tool === g.k ? 'btn-primary' : ''}`}
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => { setTool(g.k); setPendingPick([]); }}
                >
                  {g.label}
                </button>
              ))}
              {geoModel && !geoModel.items.some((i) => i.cmd === 'grid' || i.cmd === 'axes') && (
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() =>
                    onCommitCode(
                      serializeGeometry({
                        ...geoModel,
                        items: [{ id: `geo_grid_${Date.now()}`, cmd: 'grid', x1: 0, y1: 0, w: 320, h: 240, r: 0, refs: [], label: '', dashed: false }, ...geoModel.items],
                      }),
                    )
                  }
                >
                  <Plus size={12} /> {tx('参考网格', 'Ref Grid')}
                </button>
              )}
            </div>
          )}

          {isBlk && (
            <div className="sde-palette-list">
              <button type="button" className={`btn btn-sm ${tool === 'connect' ? 'btn-primary' : ''}`} onClick={() => { setTool('connect'); setPendingPick([]); }}>
                <ArrowLeftRight size={13} /> {tx('连线', 'Connect')}
              </button>
              <button type="button" className={`btn btn-sm ${tool === 'add_box' ? 'btn-primary' : ''}`} onClick={() => setTool('add_box')}>{tx('+ 传函方框', '+ Block')}</button>
              <button type="button" className={`btn btn-sm ${tool === 'add_sum' ? 'btn-primary' : ''}`} onClick={() => setTool('add_sum')}>{tx('+ 求和点', '+ Sum')}</button>
              <button type="button" className={`btn btn-sm ${tool === 'add_dot' ? 'btn-primary' : ''}`} onClick={() => setTool('add_dot')}>{tx('+ 分支点', '+ Pickoff')}</button>
              <button type="button" className={`btn btn-sm ${tool === 'add_io' ? 'btn-primary' : ''}`} onClick={() => setTool('add_io')}>{tx('+ 输入输出', '+ I/O')}</button>
            </div>
          )}

          {isSFG && sfgModel && (
            <div className="sde-palette-list">
              <button type="button" className={`btn btn-sm ${tool === 'connect' ? 'btn-primary' : ''}`} onClick={() => { setTool('connect'); setPendingPick([]); }}>
                <ArrowLeftRight size={13} /> {tx('添加支路', 'Add Branch')}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  const name = `x${sfgModel.nodes.length + 1}`;
                  onCommitCode(serializeSFG({ ...sfgModel, nodes: [...sfgModel.nodes, name] }));
                  setSelectedIds([`sfg_n_${name}`]);
                }}
              >
                <Plus size={13} /> {tx('节点', 'Node')}
              </button>
            </div>
          )}

          {isGraph && graphModel && (
            <div className="sde-palette-list">
              <button type="button" className={`btn btn-sm ${tool === 'connect' ? 'btn-primary' : ''}`} onClick={() => { setTool('connect'); setPendingPick([]); }}>
                <ArrowLeftRight size={13} /> {tx('连线', 'Connect')}
              </button>
              <CustomSelect className="select" sheetTitle={tx('选择节点形状', 'Select Node Shape')} value={addGraphShape} onChange={(e) => setAddGraphShape(e.target.value as GraphShape)}>
                <option value="rect">{tx('矩形', 'Rectangle')}</option>
                <option value="round">{tx('圆角', 'Rounded')}</option>
                <option value="diamond">{tx('菱形', 'Diamond')}</option>
                <option value="circle">{tx('圆形', 'Circle')}</option>
                <option value="cylinder">{tx('圆柱', 'Cylinder')}</option>
              </CustomSelect>
              <button type="button" className={`btn btn-sm ${tool === 'add_node' ? 'btn-primary' : ''}`} onClick={() => setTool('add_node')}>
                <Plus size={13} /> {tx('节点', 'Node')}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => { setGraphPosMap({}); fitToContent(); }}>
                {tx('重排', 'Re-layout')}
              </button>
            </div>
          )}
        </aside>

        {/* Center Interactive SVG Canvas */}
        <div className="sde-canvas-wrap">
          <svg
            ref={svgRef}
            className={`sde-canvas-svg ${tool === 'pan' ? 'is-pan' : tool !== 'select' ? 'is-crosshair' : ''}`}
            viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
            onMouseDown={onCanvasMouseDown}
            onMouseMove={onCanvasMouseMove}
            onMouseUp={onCanvasMouseUp}
            onContextMenu={(e) => {
              if (!isMC || !mcModel) return;
              e.preventDefault();
              e.stopPropagation();
              const world = clientToWorld(e.clientX, e.clientY);
              const hit = findMechSegmentIntersection(mcModel, world[0], world[1], 28);
              if (!hit) {
                showHudNotice(tx('未检测到导线交点', 'No wire intersection detected'));
                return;
              }
              const exists = mcModel.items.some(
                (it) => it.cmd === 'node' && Math.hypot(it.x1 - hit[0], it.y1 - hit[1]) < 6,
              );
              if (exists) {
                showHudNotice(tx(`(${hit[0]}, ${hit[1]}) 已有节点`, `Node already exists at (${hit[0]}, ${hit[1]})`));
                return;
              }
              const nd = createMechItem('node', hit[0], hit[1]);
              nd.label = '';
              const nextId = `mc_${mcModel.items.length + 1}`;
              onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: [...mcModel.items, nd] }));
              setSelectedIds([nextId]);
              showHudNotice(tx(`已添加节点 (${hit[0]}, ${hit[1]})`, `Added node (${hit[0]}, ${hit[1]})`));
            }}
            onWheel={(e) => {
              if (!e.ctrlKey && !e.metaKey) return;
              e.preventDefault();
              const factor = e.deltaY < 0 ? 1.1 : 0.9;
              setZoom((z) => Math.max(0.35, Math.min(3, Number((z * factor).toFixed(2)))));
            }}
          >
            <defs>
              <pattern id="sdeGridSmall" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M 10 0 L 0 0 0 10" fill="none" stroke={pal.muted} strokeOpacity="0.1" strokeWidth="0.7" />
              </pattern>
              <pattern id="sdeGridMajor" width="50" height="50" patternUnits="userSpaceOnUse">
                <rect width="50" height="50" fill="url(#sdeGridSmall)" />
                <path d="M 50 0 L 0 0 0 50" fill="none" stroke={pal.muted} strokeOpacity="0.22" strokeWidth="1" />
              </pattern>
            </defs>

            <rect x={vbX - 2000} y={vbY - 2000} width={vbW + 4000} height={vbH + 4000} fill={pal.bg} />
            {showGrid && <rect x={vbX - 2000} y={vbY - 2000} width={vbW + 4000} height={vbH + 4000} fill="url(#sdeGridMajor)" />}

            {/* Block background slots */}
            {isBlk && blkModel && Array.from({ length: 12 }).map((_, c) =>
              Array.from({ length: 6 }).map((__, r) => {
                const gx = 80 + c * BLOCK_CELL_W;
                const gy = 75 + r * BLOCK_CELL_H;
                return <circle key={`bg_${c}_${r}`} cx={gx} cy={gy} r={1.8} fill={pal.muted} fillOpacity="0.25" />;
              }),
            )}

            {/* CIRCUIT / MECHANICS SVG Elements + Handles */}
            {isMC && mcRendered.map(({ item, svg, bounds }) => {
              const selected = selectedIds.includes(item.id);
              const hovered = hoverId === item.id;
              const shapeKind = getMechShapeKind(item.cmd);
              const pad = 6;
              return (
                <g key={item.id}>
                  <g
                    style={{ cursor: tool === 'select' ? 'move' : 'inherit' }}
                    dangerouslySetInnerHTML={{ __html: svg }}
                  />
                  {/* Generous transparent hit target for thin wires & small nodes */}
                  <rect
                    x={bounds[0] - pad}
                    y={bounds[1] - pad}
                    width={Math.max(18, bounds[2] - bounds[0] + pad * 2)}
                    height={Math.max(18, bounds[3] - bounds[1] + pad * 2)}
                    fill="transparent"
                    stroke={selected ? '#d49b27' : hovered ? pal.accent : 'none'}
                    strokeOpacity={selected ? 0.95 : 0.45}
                    strokeWidth={selected ? 1.5 : 1}
                    strokeDasharray={selected ? '4,3' : undefined}
                    rx={3}
                    style={{ cursor: tool === 'select' ? 'move' : 'inherit' }}
                    onMouseEnter={() => setHoverId(item.id)}
                    onMouseLeave={() => setHoverId((h) => (h === item.id ? null : h))}
                    onMouseDown={(e) => {
                      if (tool !== 'select' || !mcModel) return;
                      e.stopPropagation();
                      const nextSel = e.shiftKey
                        ? (selectedIds.includes(item.id) ? selectedIds : [...selectedIds, item.id])
                        : (selectedIds.includes(item.id) ? selectedIds : [item.id]);
                      setSelectedIds(nextSel);
                      dragRef.current = {
                        kind: 'mc_move',
                        startWorld: clientToWorld(e.clientX, e.clientY),
                        startClient: [e.clientX, e.clientY],
                        startPan: pan,
                        origMC: mcModel.items.filter((i) => nextSel.includes(i.id)).map((i) => ({ ...i, points: i.points?.map((p) => [...p] as [number, number]) })),
                      };
                    }}
                  />
                  {selected && shapeKind === 'two_point' && (
                    <>
                      <circle
                        cx={item.x1}
                        cy={item.y1}
                        r={5.2}
                        fill="#d49b27"
                        stroke="#0b1e29"
                        strokeWidth={1.5}
                        style={{ cursor: 'crosshair' }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          dragRef.current = { kind: 'mc_p1', itemId: item.id, startWorld: [item.x1, item.y1], startClient: [e.clientX, e.clientY], startPan: pan, origMC: [item] };
                        }}
                      />
                      <circle
                        cx={item.x2}
                        cy={item.y2}
                        r={5.2}
                        fill="#d49b27"
                        stroke="#0b1e29"
                        strokeWidth={1.5}
                        style={{ cursor: 'crosshair' }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          dragRef.current = { kind: 'mc_p2', itemId: item.id, startWorld: [item.x2, item.y2], startClient: [e.clientX, e.clientY], startPan: pan, origMC: [item] };
                        }}
                      />
                    </>
                  )}
                  {selected && shapeKind === 'box' && (
                    <rect
                      x={item.x1 + item.w / 2 - 4}
                      y={item.y1 + item.h / 2 - 4}
                      width={8}
                      height={8}
                      fill="#d49b27"
                      stroke="#0b1e29"
                      strokeWidth={1.2}
                      style={{ cursor: 'nwse-resize' }}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        dragRef.current = { kind: 'mc_box_resize', itemId: item.id, startWorld: [item.x1 + item.w / 2, item.y1 + item.h / 2], startClient: [e.clientX, e.clientY], startPan: pan, origMC: [item] };
                      }}
                    />
                  )}
                  {selected && shapeKind === 'circle' && (
                    <circle
                      cx={item.x1 + item.r}
                      cy={item.y1}
                      r={5}
                      fill="#d49b27"
                      stroke="#0b1e29"
                      strokeWidth={1.4}
                      style={{ cursor: 'ew-resize' }}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        dragRef.current = { kind: 'mc_circle_r', itemId: item.id, startWorld: [item.x1 + item.r, item.y1], startClient: [e.clientX, e.clientY], startPan: pan, origMC: [item] };
                      }}
                    />
                  )}
                  {selected && shapeKind === 'polyline' && item.points?.map(([px, py], pIdx) => (
                    <circle
                      key={pIdx}
                      cx={px}
                      cy={py}
                      r={5}
                      fill="#d49b27"
                      stroke="#0b1e29"
                      strokeWidth={1.4}
                      style={{ cursor: 'crosshair' }}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        dragRef.current = { kind: 'mc_poly_pt', itemId: item.id, ptIndex: pIdx, startWorld: [px, py], startClient: [e.clientX, e.clientY], startPan: pan, origMC: [item] };
                      }}
                    />
                  ))}
                </g>
              );
            })}

            {/* CHEMISTRY APPARATUS SVG Elements + Interactive Handles */}
            {isChem && chemRendered.map(({ item, svg, bounds }) => {
              const selected = selectedIds.includes(item.id);
              const hovered = hoverId === item.id;
              const sk = getChemShapeKind(item.kind);
              const pad = 6;
              return (
                <g key={item.id}>
                  <g
                    style={{ cursor: tool === 'select' ? 'move' : 'inherit' }}
                    dangerouslySetInnerHTML={{ __html: svg }}
                  />
                  <rect
                    x={bounds[0] - pad}
                    y={bounds[1] - pad}
                    width={Math.max(20, bounds[2] - bounds[0] + pad * 2)}
                    height={Math.max(20, bounds[3] - bounds[1] + pad * 2)}
                    fill="transparent"
                    stroke={selected ? '#d49b27' : hovered ? pal.accent : 'none'}
                    strokeOpacity={selected ? 0.95 : 0.45}
                    strokeWidth={selected ? 1.5 : 1}
                    strokeDasharray={selected ? '4,3' : undefined}
                    rx={4}
                    style={{ cursor: tool === 'select' ? 'move' : 'inherit' }}
                    onMouseEnter={() => setHoverId(item.id)}
                    onMouseLeave={() => setHoverId((h) => (h === item.id ? null : h))}
                    onMouseDown={(e) => {
                      if (tool !== 'select' || !chemModel) return;
                      e.stopPropagation();
                      const nextSel = e.shiftKey
                        ? (selectedIds.includes(item.id) ? selectedIds : [...selectedIds, item.id])
                        : (selectedIds.includes(item.id) ? selectedIds : [item.id]);
                      setSelectedIds(nextSel);
                      dragRef.current = {
                        kind: 'chem_move',
                        startWorld: clientToWorld(e.clientX, e.clientY),
                        startClient: [e.clientX, e.clientY],
                        startPan: pan,
                        origChem: chemModel.items
                          .filter((i) => nextSel.includes(i.id))
                          .map((i) => ({ ...i, points: i.points?.map((p) => [...p] as [number, number]), flags: [...i.flags] })),
                      };
                    }}
                  />
                  {selected && sk === 'two_point' && (
                    <>
                      <circle
                        cx={item.x1}
                        cy={item.y1}
                        r={5.2}
                        fill="#d49b27"
                        stroke="#0b1e29"
                        strokeWidth={1.5}
                        style={{ cursor: 'crosshair' }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          dragRef.current = { kind: 'chem_p1', itemId: item.id, startWorld: [item.x1, item.y1], startClient: [e.clientX, e.clientY], startPan: pan, origChem: [item] };
                        }}
                      />
                      <circle
                        cx={item.x2 ?? item.x1 + 60}
                        cy={item.y2 ?? item.y1}
                        r={5.2}
                        fill="#d49b27"
                        stroke="#0b1e29"
                        strokeWidth={1.5}
                        style={{ cursor: 'crosshair' }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          dragRef.current = {
                            kind: 'chem_p2',
                            itemId: item.id,
                            startWorld: [item.x2 ?? item.x1 + 60, item.y2 ?? item.y1],
                            startClient: [e.clientX, e.clientY],
                            startPan: pan,
                            origChem: [item],
                          };
                        }}
                      />
                    </>
                  )}
                  {selected && sk === 'box' && (
                    <rect
                      x={item.x1 + (item.w ?? 56) / 2 - 4}
                      y={item.y1 + (item.h ?? 70) / 2 - 4}
                      width={8}
                      height={8}
                      fill="#d49b27"
                      stroke="#0b1e29"
                      strokeWidth={1.2}
                      style={{ cursor: 'nwse-resize' }}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        dragRef.current = {
                          kind: 'chem_box_resize',
                          itemId: item.id,
                          startWorld: [item.x1 + (item.w ?? 56) / 2, item.y1 + (item.h ?? 70) / 2],
                          startClient: [e.clientX, e.clientY],
                          startPan: pan,
                          origChem: [item],
                        };
                      }}
                    />
                  )}
                  {selected && sk === 'polyline' && item.points?.map(([px, py], pIdx) => (
                    <circle
                      key={pIdx}
                      cx={px}
                      cy={py}
                      r={5}
                      fill="#d49b27"
                      stroke="#0b1e29"
                      strokeWidth={1.4}
                      style={{ cursor: 'crosshair' }}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        dragRef.current = {
                          kind: 'chem_poly_pt',
                          itemId: item.id,
                          ptIndex: pIdx,
                          startWorld: [px, py],
                          startClient: [e.clientX, e.clientY],
                          startPan: pan,
                          origChem: [item],
                        };
                      }}
                    />
                  ))}
                </g>
              );
            })}

            {/* GEOMETRY SVG Elements + Linked Drag Points */}
            {isGeo && geoRendered.map(({ item, svg, bounds }) => {
              const selected = selectedIds.includes(item.id);
              const pickTarget = item.cmd === 'point' && item.name ? item.name : '';
              const isPicked = Boolean(pickTarget && pendingPick.includes(pickTarget));
              return (
                <g key={item.id}>
                  <g dangerouslySetInnerHTML={{ __html: svg }} />
                  {item.cmd !== 'grid' && item.cmd !== 'axes' && (
                    <rect
                      x={bounds[0] - 6}
                      y={bounds[1] - 6}
                      width={Math.max(16, bounds[2] - bounds[0] + 12)}
                      height={Math.max(16, bounds[3] - bounds[1] + 12)}
                      fill="transparent"
                      stroke={isPicked ? '#22c55e' : selected ? '#d49b27' : 'none'}
                      strokeWidth={1.5}
                      strokeDasharray={selected ? '4,3' : undefined}
                      style={{ cursor: item.cmd === 'point' ? 'move' : 'pointer' }}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        if (tool !== 'select' && pickTarget) {
                          handlePickConnectNode(pickTarget);
                          return;
                        }
                        setSelectedIds([item.id]);
                        if (item.cmd === 'point') {
                          dragRef.current = { kind: 'geo_point', itemId: item.id, startWorld: [item.x1, item.y1], startClient: [e.clientX, e.clientY], startPan: pan };
                        } else if (item.cmd === 'circle') {
                          dragRef.current = { kind: 'geo_circle_move', itemId: item.id, startWorld: [item.x1, item.y1], startClient: [e.clientX, e.clientY], startPan: pan };
                        }
                      }}
                    />
                  )}
                  {selected && item.cmd === 'circle' && (
                    <circle
                      cx={item.x1 + item.r}
                      cy={item.y1}
                      r={5}
                      fill="#d49b27"
                      stroke="#0b1e29"
                      strokeWidth={1.4}
                      style={{ cursor: 'ew-resize' }}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        dragRef.current = { kind: 'geo_circle_r', itemId: item.id, startWorld: [item.x1 + item.r, item.y1], startClient: [e.clientX, e.clientY], startPan: pan };
                      }}
                    />
                  )}
                </g>
              );
            })}

            {/* BLOCK DIAGRAM Elements */}
            {isBlk && blkModel && (
              <>
                {blkModel.conns.map((c) => {
                  const a = blkLayout.nodeMap.get(c.from);
                  const b = blkLayout.nodeMap.get(c.to);
                  if (!a || !b) return null;
                  const svg = drawBlockConnSVG(c, a, b, blkLayout.pos, pal);
                  const [ax, ay] = blkLayout.pos(a);
                  const [bx, by] = blkLayout.pos(b);
                  const selected = selectedIds.includes(c.id);
                  return (
                    <g key={c.id} onMouseDown={(e) => { e.stopPropagation(); setSelectedIds([c.id]); }} style={{ cursor: 'pointer' }}>
                      <g dangerouslySetInnerHTML={{ __html: svg }} />
                      <line x1={ax} y1={ay} x2={bx} y2={by} stroke={selected ? '#d49b27' : 'transparent'} strokeOpacity={0.35} strokeWidth={12} />
                    </g>
                  );
                })}
                {blkModel.nodes.map((n) => {
                  const [x, y] = blkLayout.pos(n);
                  const svg = drawBlockNodeSVG(n, x, y, pal);
                  const selected = selectedIds.includes(n.id);
                  const picked = pendingPick.includes(n.id);
                  return (
                    <g key={n.id}>
                      <g dangerouslySetInnerHTML={{ __html: svg }} />
                      <rect
                        x={x - 32}
                        y={y - 22}
                        width={64}
                        height={44}
                        fill="transparent"
                        rx={6}
                        stroke={picked ? '#22c55e' : selected ? '#d49b27' : 'none'}
                        strokeWidth={1.6}
                        strokeDasharray={selected ? '4,3' : undefined}
                        style={{ cursor: tool === 'connect' ? 'crosshair' : 'move' }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          if (tool === 'connect') {
                            handlePickConnectNode(n.id);
                            return;
                          }
                          setSelectedIds([n.id]);
                          dragRef.current = { kind: 'blk_node', itemId: n.id, startWorld: [x, y], startClient: [e.clientX, e.clientY], startPan: pan };
                        }}
                      />
                    </g>
                  );
                })}
              </>
            )}

            {/* SFG Elements */}
            {isSFG && sfgModel && sfgLayout && (
              <>
                {sfgModel.edges.map((e) => {
                  const i1 = sfgLayout.nodeIdx.get(e.from);
                  const i2 = sfgLayout.nodeIdx.get(e.to);
                  if (i1 === undefined || i2 === undefined) return null;
                  const svg = drawSFGEdgeSVG(e, sfgLayout.nodeIdx, sfgLayout.marginX, sfgLayout.step, sfgLayout.baseY, pal);
                  const selected = selectedIds.includes(e.id);
                  const x1 = sfgLayout.marginX + i1 * sfgLayout.step;
                  const x2 = sfgLayout.marginX + i2 * sfgLayout.step;
                  const midX = (x1 + x2) / 2;
                  const span = Math.abs(i2 - i1);
                  const side = e.side === 'auto' ? (i2 < i1 ? 'bottom' : span > 1 ? 'top' : 'line') : e.side;
                  const hitY = span === 0 ? sfgLayout.baseY - 34 : side === 'bottom' ? sfgLayout.baseY + (34 + span * 24) * 0.5 : side === 'top' ? sfgLayout.baseY - (34 + span * 24) * 0.5 : sfgLayout.baseY;
                  return (
                    <g key={e.id} onMouseDown={(ev) => { ev.stopPropagation(); setSelectedIds([e.id]); }} style={{ cursor: 'pointer' }}>
                      <g dangerouslySetInnerHTML={{ __html: svg }} />
                      <circle cx={midX} cy={hitY} r={14} fill="transparent" stroke={selected ? '#d49b27' : 'none'} strokeWidth={1.6} strokeDasharray="3,2" />
                    </g>
                  );
                })}
                {sfgModel.nodes.map((n, i) => {
                  const svg = drawSFGNodeSVG(n, i, sfgModel.nodes.length, sfgLayout.marginX, sfgLayout.step, sfgLayout.baseY, pal);
                  const nx = sfgLayout.marginX + i * sfgLayout.step;
                  const nid = `sfg_n_${n}`;
                  const selected = selectedIds.includes(nid);
                  const picked = pendingPick.includes(n);
                  return (
                    <g
                      key={n}
                      style={{ cursor: tool === 'connect' ? 'crosshair' : 'pointer' }}
                      onMouseDown={(ev) => {
                        ev.stopPropagation();
                        if (tool === 'connect') {
                          handlePickConnectNode(n);
                          return;
                        }
                        setSelectedIds([nid]);
                      }}
                    >
                      <g dangerouslySetInnerHTML={{ __html: svg }} />
                      <circle cx={nx} cy={sfgLayout.baseY} r={14} fill="transparent" stroke={picked ? '#22c55e' : selected ? '#d49b27' : 'none'} strokeWidth={1.6} />
                    </g>
                  );
                })}
              </>
            )}

            {/* D2 / MERMAID Interactive Flow Graph */}
            {isGraph && graphModel && graphModel.supported && (
              <>
                {graphModel.edges.map((e) => {
                  const fromN = graphModel.nodes.find((n) => n.id === e.from);
                  const toN = graphModel.nodes.find((n) => n.id === e.to);
                  if (!fromN || !toN) return null;
                  const dx = toN.x - fromN.x;
                  const dy = toN.y - fromN.y;
                  const dist = Math.hypot(dx, dy) || 1;
                  const ux = dx / dist, uy = dy / dist;
                  const sx = fromN.x + ux * 42;
                  const sy = fromN.y + uy * 20;
                  const ex = toN.x - ux * 48;
                  const ey = toN.y - uy * 24;
                  const selected = selectedIds.includes(e.id);
                  const col = selected ? '#d49b27' : pal.ink;
                  return (
                    <g key={e.id} onMouseDown={(ev) => { ev.stopPropagation(); setSelectedIds([e.id]); }} style={{ cursor: 'pointer' }}>
                      <line
                        x1={sx}
                        y1={sy}
                        x2={ex}
                        y2={ey}
                        stroke={col}
                        strokeWidth={e.style === 'thick' ? 2.8 : 1.7}
                        strokeDasharray={e.style === 'dashed' ? '6,4' : undefined}
                      />
                      <polygon
                        points={`${ex},${ey} ${ex - ux * 8 - uy * 4},${ey - uy * 8 + ux * 4} ${ex - ux * 8 + uy * 4},${ey - uy * 8 - ux * 4}`}
                        fill={col}
                      />
                      {e.label && (
                        <text x={(sx + ex) / 2} y={(sy + ey) / 2 - 7} textAnchor="middle" fill={pal.muted} fontSize={12}>
                          {e.label}
                        </text>
                      )}
                      <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="transparent" strokeWidth={14} />
                    </g>
                  );
                })}
                {graphModel.nodes.map((n) => {
                  const selected = selectedIds.includes(n.id);
                  const picked = pendingPick.includes(n.id);
                  const strokeCol = picked ? '#22c55e' : selected ? '#d49b27' : pal.ink;
                  const sw = selected || picked ? 2.2 : 1.6;
                  return (
                    <g
                      key={n.id}
                      style={{ cursor: tool === 'connect' ? 'crosshair' : 'move' }}
                      onMouseDown={(ev) => {
                        ev.stopPropagation();
                        if (tool === 'connect') {
                          handlePickConnectNode(n.id);
                          return;
                        }
                        setSelectedIds([n.id]);
                        dragRef.current = { kind: 'graph_node', itemId: n.id, startWorld: [n.x, n.y], startClient: [ev.clientX, ev.clientY], startPan: pan };
                      }}
                    >
                      {n.shape === 'diamond' ? (
                        <polygon points={`${n.x},${n.y - 26} ${n.x + 56},${n.y} ${n.x},${n.y + 26} ${n.x - 56},${n.y}`} fill={pal.boxBg} stroke={strokeCol} strokeWidth={sw} />
                      ) : n.shape === 'circle' ? (
                        <circle cx={n.x} cy={n.y} r={30} fill={pal.boxBg} stroke={strokeCol} strokeWidth={sw} />
                      ) : (
                        <rect x={n.x - 52} y={n.y - 21} width={104} height={42} rx={n.shape === 'round' ? 18 : 5} fill={pal.boxBg} stroke={strokeCol} strokeWidth={sw} />
                      )}
                      <text x={n.x} y={n.y + 4} textAnchor="middle" fill={pal.ink} fontSize={12.5} fontWeight={500}>
                        {n.label.slice(0, 14)}
                      </text>
                    </g>
                  );
                })}
              </>
            )}

            {ghostLine && (
              <line
                x1={ghostLine[0]}
                y1={ghostLine[1]}
                x2={ghostLine[2]}
                y2={ghostLine[3]}
                stroke="#d49b27"
                strokeWidth={2}
                strokeDasharray="5,4"
              />
            )}
            {marqueeRect && (
              <rect
                x={marqueeRect[0]}
                y={marqueeRect[1]}
                width={marqueeRect[2]}
                height={marqueeRect[3]}
                fill="rgba(212,155,39,0.12)"
                stroke="#d49b27"
                strokeWidth={1.2}
                strokeDasharray="4,3"
              />
            )}
          </svg>

          <div className="sde-canvas-hud">
            <span className="mono">({cursorPt[0]}, {cursorPt[1]})</span>
            {selectedIds.length > 0 && <span>· {tx('已选', 'Selected')} {selectedIds.length}</span>}
            {hudNotice ? (
              <span style={{ color: 'var(--accent)', fontWeight: 600 }}>· {hudNotice}</span>
            ) : pendingPick.length > 0 ? (
              <span style={{ color: 'var(--accent)', fontWeight: 600 }}>· {pendingPick.join(' → ')}</span>
            ) : tool !== 'select' ? (
              <span style={{ color: 'var(--accent)', fontWeight: 600 }}>· {tool}</span>
            ) : null}
          </div>
        </div>

        {/* Right Property Inspector & Outline */}
        <aside className="sde-inspector">
          {selMC && mcModel && (() => {
            const selMeta = getMechElementMeta(selMC.cmd);
            const isTerminal = selMeta.cmd === 'terminal';
            const isLeaded = LEADED_BODY_CMDS.has(selMeta.cmd);
            const curLDist = getMechNumFlag(selMC.flags, 'ldist') ?? getMechNumFlag(selMC.flags, 'dist');
            const curBodyPos = getMechNumFlag(selMC.flags, 'pos') ?? 0.5;
            const curBodyLen = getMechNumFlag(selMC.flags, 'body');
            const curTermDir = selMC.flags.find((f) => TERMINAL_DIR_FLAG_SET.has(f.toLowerCase()))?.toLowerCase() || 'tr';
            const setMCPrefixFlag = (prefix: string, val: string | null) => {
              const lowP = `${prefix.toLowerCase()}=`;
              const filtered = selMC.flags.filter((f) => !f.toLowerCase().startsWith(lowP) && !(prefix === 'ldist' && f.toLowerCase().startsWith('dist=')));
              const nextFlags = val !== null ? [...filtered, `${prefix}=${val}`] : filtered;
              const nextItems = mcModel.items.map((it) => (it.id === selMC.id ? { ...it, flags: nextFlags } : it));
              onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
            };
            const setMCTerminalDir = (dir: string) => {
              const filtered = selMC.flags.filter((f) => !TERMINAL_DIR_FLAG_SET.has(f.toLowerCase()));
              const nextFlags = [...filtered, dir];
              const nextItems = mcModel.items.map((it) => (it.id === selMC.id ? { ...it, flags: nextFlags } : it));
              onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
            };
            const showLDist = selMeta.cmd !== 'ceiling' && selMeta.cmd !== 'ground' && selMeta.cmd !== 'earth';

            return (
              <div className="sde-insp-body">
                <div className="sde-insp-head">
                  <strong>{diagLabel(selMeta.label)}</strong>
                  <button type="button" className="btn btn-sm btn-danger" onClick={deleteSelected}><Trash2 size={12} /></button>
                </div>
                <CustomSelect
                  className="select"
                  sheetTitle={tx('更改力学/电路元件', 'Change Mechanics / Circuit Part')}
                  value={selMeta.cmd}
                  onChange={(e) => {
                    const nextCmd = e.target.value;
                    const nextItems = mcModel.items.map((it) => (it.id === selMC.id ? { ...it, cmd: nextCmd } : it));
                    onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
                  }}
                >
                  {MECH_CIRCUIT_CATALOG.filter((m) => m.shapeKind === getMechShapeKind(selMC.cmd)).map((m) => (
                    <option key={m.cmd} value={m.cmd}>{diagLabel(m.label)}</option>
                  ))}
                </CustomSelect>

                <label className="sde-field">
                  <span>{tx('标注', 'Label')}</span>
                  <input
                    className="input mono"
                    value={selMC.label}
                    onChange={(e) => {
                      const val = e.target.value;
                      const nextItems = mcModel.items.map((it) => (it.id === selMC.id ? { ...it, label: val } : it));
                      onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
                      if (labelCommitTimerRef.current !== null) window.clearTimeout(labelCommitTimerRef.current);
                      if (val.trim()) {
                        labelCommitTimerRef.current = window.setTimeout(() => recordFreqMcLabel(val), 600);
                      }
                    }}
                    onBlur={(e) => {
                      if (labelCommitTimerRef.current !== null) {
                        window.clearTimeout(labelCommitTimerRef.current);
                        labelCommitTimerRef.current = null;
                      }
                      recordFreqMcLabel(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        if (labelCommitTimerRef.current !== null) {
                          window.clearTimeout(labelCommitTimerRef.current);
                          labelCommitTimerRef.current = null;
                        }
                        recordFreqMcLabel((e.currentTarget as HTMLInputElement).value);
                        (e.currentTarget as HTMLInputElement).blur();
                      }
                    }}
                  />
                </label>

                {topFreqMcChips.length > 0 && (
                  <div className="sde-chip-row">
                    {topFreqMcChips.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        className="sde-chip mono"
                        onClick={() => {
                          recordFreqMcLabel(ch);
                          const nextItems = mcModel.items.map((it) => (it.id === selMC.id ? { ...it, label: ch } : it));
                          onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
                        }}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                )}

                {showLDist && (
                  <label className="sde-field">
                    <div className="sde-field-head">
                      <span>{tx('标签距离', 'Label Distance')}</span>
                      <div className="sde-field-val">
                        <span className="mono">{Math.round(curLDist ?? 15)}px</span>
                        {curLDist !== undefined && Math.round(curLDist) !== 15 && (
                          <button type="button" className="sde-chip" onClick={() => setMCPrefixFlag('ldist', null)} title={tx('恢复默认 15px', 'Reset to 15px')}>
                            <RotateCcw size={10} />
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="range"
                      min={6}
                      max={64}
                      step={1}
                      value={curLDist ?? 15}
                      onChange={(e) => setMCPrefixFlag('ldist', e.target.value)}
                    />
                  </label>
                )}

                {isTerminal && (
                  <div className="sde-field">
                    <span>{tx('标注方位', 'Label Direction')}</span>
                    <div className="sde-terminal-compass">
                      {TERMINAL_DIR_OPTIONS.slice(0, 3).map((d) => (
                        <button
                          key={d.value}
                          type="button"
                          className={`btn btn-sm ${curTermDir === d.value ? 'btn-primary' : ''}`}
                          onClick={() => setMCTerminalDir(d.value)}
                          title={diagLabel(d.label)}
                        >
                          {d.glyph}
                        </button>
                      ))}
                      <button
                        type="button"
                        className={`btn btn-sm ${curTermDir === 'left' ? 'btn-primary' : ''}`}
                        onClick={() => setMCTerminalDir('left')}
                        title={tx('正左', 'Left')}
                      >
                        ←
                      </button>
                      <span className="sde-compass-center">○</span>
                      <button
                        type="button"
                        className={`btn btn-sm ${curTermDir === 'right' ? 'btn-primary' : ''}`}
                        onClick={() => setMCTerminalDir('right')}
                        title={tx('正右', 'Right')}
                      >
                        →
                      </button>
                      {TERMINAL_DIR_OPTIONS.slice(5).map((d) => (
                        <button
                          key={d.value}
                          type="button"
                          className={`btn btn-sm ${curTermDir === d.value ? 'btn-primary' : ''}`}
                          onClick={() => setMCTerminalDir(d.value)}
                          title={diagLabel(d.label)}
                        >
                          {d.glyph}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {isLeaded && (
                  <div className="sde-flags-box">
                    <label className="sde-field">
                      <div className="sde-field-head">
                        <span>{tx('本体位置', 'Body Position')}</span>
                        <div className="sde-field-val">
                          <span className="mono">{Math.round(curBodyPos * 100)}%</span>
                          {Math.abs(curBodyPos - 0.5) > 0.01 && (
                            <button type="button" className="sde-chip" onClick={() => setMCPrefixFlag('pos', null)} title={tx('居中', 'Center')}>
                              <RotateCcw size={10} />
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0.15}
                        max={0.85}
                        step={0.05}
                        value={curBodyPos}
                        onChange={(e) => setMCPrefixFlag('pos', Number(e.target.value).toFixed(2))}
                      />
                    </label>
                    <label className="sde-field">
                      <div className="sde-field-head">
                        <span>{tx('本体长度', 'Body Length')}</span>
                        <div className="sde-field-val">
                          <span className="mono">{curBodyLen !== undefined ? `${Math.round(curBodyLen)}px` : tx('自动', 'Auto')}</span>
                          {curBodyLen !== undefined && (
                            <button type="button" className="sde-chip" onClick={() => setMCPrefixFlag('body', null)} title={tx('自动', 'Auto')}>
                              <RotateCcw size={10} />
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={6}
                        max={140}
                        step={2}
                        value={curBodyLen ?? (selMeta.cmd === 'capacitor' ? 10 : 44)}
                        onChange={(e) => setMCPrefixFlag('body', e.target.value)}
                      />
                    </label>
                  </div>
                )}

                {getMechShapeKind(selMC.cmd) === 'two_point' && (
                  <>
                    <div className="sde-coord-grid">
                      <label className="sde-field"><span>X1</span><input type="number" className="input mono" value={selMC.x1} onChange={(e) => onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.map((i) => i.id === selMC.id ? { ...i, x1: Number(e.target.value) || 0 } : i) }))} /></label>
                      <label className="sde-field"><span>Y1</span><input type="number" className="input mono" value={selMC.y1} onChange={(e) => onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.map((i) => i.id === selMC.id ? { ...i, y1: Number(e.target.value) || 0 } : i) }))} /></label>
                      <label className="sde-field"><span>X2</span><input type="number" className="input mono" value={selMC.x2} onChange={(e) => onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.map((i) => i.id === selMC.id ? { ...i, x2: Number(e.target.value) || 0 } : i) }))} /></label>
                      <label className="sde-field"><span>Y2</span><input type="number" className="input mono" value={selMC.y2} onChange={(e) => onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.map((i) => i.id === selMC.id ? { ...i, y2: Number(e.target.value) || 0 } : i) }))} /></label>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        const nextItems = mcModel.items.map((it) => (it.id === selMC.id ? { ...it, x1: it.x2, y1: it.y2, x2: it.x1, y2: it.y1 } : it));
                        onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
                      }}
                    >
                      <ArrowLeftRight size={12} /> {tx('交换端点', 'Swap Endpoints')}
                    </button>
                  </>
                )}

                {getMechShapeKind(selMC.cmd) === 'point' && (
                  <div className="sde-coord-grid">
                    <label className="sde-field"><span>X</span><input type="number" className="input mono" value={selMC.x1} onChange={(e) => onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.map((i) => i.id === selMC.id ? { ...i, x1: Number(e.target.value) || 0 } : i) }))} /></label>
                    <label className="sde-field"><span>Y</span><input type="number" className="input mono" value={selMC.y1} onChange={(e) => onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.map((i) => i.id === selMC.id ? { ...i, y1: Number(e.target.value) || 0 } : i) }))} /></label>
                  </div>
                )}

                {getMechShapeKind(selMC.cmd) === 'box' && (
                  <div className="sde-coord-grid">
                    <label className="sde-field"><span>X</span><input type="number" className="input mono" value={selMC.x1} onChange={(e) => onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.map((i) => i.id === selMC.id ? { ...i, x1: Number(e.target.value) || 0 } : i) }))} /></label>
                    <label className="sde-field"><span>Y</span><input type="number" className="input mono" value={selMC.y1} onChange={(e) => onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.map((i) => i.id === selMC.id ? { ...i, y1: Number(e.target.value) || 0 } : i) }))} /></label>
                    <label className="sde-field"><span>{tx('宽', 'W')}</span><input type="number" className="input mono" value={selMC.w} onChange={(e) => onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.map((i) => i.id === selMC.id ? { ...i, w: Math.max(16, Number(e.target.value) || 16) } : i) }))} /></label>
                    <label className="sde-field"><span>{tx('高', 'H')}</span><input type="number" className="input mono" value={selMC.h} onChange={(e) => onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.map((i) => i.id === selMC.id ? { ...i, h: Math.max(14, Number(e.target.value) || 14) } : i) }))} /></label>
                  </div>
                )}

                {getMechShapeKind(selMC.cmd) === 'circle' && (
                  <div className="sde-coord-grid">
                    <label className="sde-field"><span>X</span><input type="number" className="input mono" value={selMC.x1} onChange={(e) => onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.map((i) => i.id === selMC.id ? { ...i, x1: Number(e.target.value) || 0 } : i) }))} /></label>
                    <label className="sde-field"><span>Y</span><input type="number" className="input mono" value={selMC.y1} onChange={(e) => onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.map((i) => i.id === selMC.id ? { ...i, y1: Number(e.target.value) || 0 } : i) }))} /></label>
                    <label className="sde-field"><span>{tx('半径', 'Radius')}</span><input type="number" className="input mono" value={selMC.r} onChange={(e) => onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: mcModel.items.map((i) => i.id === selMC.id ? { ...i, r: Math.max(6, Number(e.target.value) || 6) } : i) }))} /></label>
                  </div>
                )}

                {getMechShapeKind(selMC.cmd) === 'polyline' && selMC.points && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        const last = selMC.points![selMC.points!.length - 1];
                        const nextItems = mcModel.items.map((i) => i.id === selMC.id ? { ...i, points: [...(i.points || []), [last[0] + 40, last[1]] as [number, number]] } : i);
                        onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
                      }}
                    >
                      {tx('+ 拐点', '+ Vertex')}
                    </button>
                    {selMC.points.length > 2 && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          const nextItems = mcModel.items.map((i) => i.id === selMC.id ? { ...i, points: i.points!.slice(0, -1) } : i);
                          onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
                        }}
                      >
                        {tx('- 末点', '- End Pt')}
                      </button>
                    )}
                  </div>
                )}

                {selMeta.supportedFlags.length > 0 && (
                  <div className="sde-flags-box">
                    {selMeta.supportedFlags.map((fl) => (
                      <label key={fl} className="sde-flag-chk">
                        <input
                          type="checkbox"
                          checked={selMC.flags.includes(fl)}
                          onChange={(e) => {
                            const nextFlags = e.target.checked ? [...selMC.flags, fl] : selMC.flags.filter((x) => x !== fl);
                            const nextItems = mcModel.items.map((i) => (i.id === selMC.id ? { ...i, flags: nextFlags } : i));
                            onCommitCode(serializeMechanicsCircuit({ ...mcModel, items: nextItems }));
                          }}
                        />
                        <span>{diagLabel(FLAG_LABELS[fl] || fl)}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {selChem && chemModel && (() => {
            const cMeta = getChemElementMeta(selChem.kind);
            const cShape = getChemShapeKind(selChem.kind);
            const hasLiquidSupport = ['beaker', 'flask', 'round_flask', 'grad_cyl', 'test_tube', 'burette', 'funnel', 'gas_jar', 'water_bath'].includes(selChem.kind);
            const hasTiltSupport = ['test_tube', 'flask', 'round_flask', 'beaker', 'grad_cyl', 'funnel', 'gas_jar'].includes(selChem.kind);
            const curLiquid = getChemNumericFlag(selChem.flags, 'liquid', 0);
            const curTilt = getChemNumericFlag(selChem.flags, 'tilt', 0);
            const curTemp = getChemNumericFlag(selChem.flags, 'temp', 60);
            const setPrefixFlag = (prefix: string, val: string | null) => {
              const filtered = selChem.flags.filter((f) => !f.trim().toLowerCase().startsWith(`${prefix}=`));
              const nextFlags = val !== null ? [...filtered, `${prefix}=${val}`] : filtered;
              const nextItems = chemModel.items.map((it) => (it.id === selChem.id ? { ...it, flags: nextFlags } : it));
              onCommitCode(serializeChemistry({ ...chemModel, items: nextItems }));
            };
            const curColorEntry = selChem.flags.find((f) => f.trim().toLowerCase().startsWith('color='));
            const curColorVal = curColorEntry ? curColorEntry.trim().slice(6).toLowerCase() : '';
            return (
              <div className="sde-insp-body">
                <div className="sde-insp-head">
                  <strong>{diagLabel(cMeta.label)}</strong>
                  <button type="button" className="btn btn-sm btn-danger" onClick={deleteSelected}><Trash2 size={12} /></button>
                </div>
                <CustomSelect
                  className="select"
                  sheetTitle={tx('更改化学实验器材', 'Change Chemistry Apparatus')}
                  value={cMeta.cmd}
                  onChange={(e) => {
                    const nextCmd = e.target.value as ChemItemKind;
                    const nextItems = chemModel.items.map((it) => (it.id === selChem.id ? { ...it, kind: nextCmd } : it));
                    onCommitCode(serializeChemistry({ ...chemModel, items: nextItems }));
                  }}
                >
                  {CHEM_CATALOG.filter((m) => m.shapeKind === cShape).map((m) => (
                    <option key={m.cmd} value={m.cmd}>{diagLabel(m.label)}</option>
                  ))}
                </CustomSelect>

                <label className="sde-field">
                  <span>{tx('标注', 'Label')}</span>
                  <input
                    className="input mono"
                    value={selChem.label}
                    onChange={(e) => {
                      const nextItems = chemModel.items.map((it) => (it.id === selChem.id ? { ...it, label: e.target.value } : it));
                      onCommitCode(serializeChemistry({ ...chemModel, items: nextItems }));
                    }}
                  />
                </label>
                <div className="sde-chip-row">
                  {CHEM_LABEL_CHIPS.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      className="sde-chip mono"
                      onClick={() => {
                        const nextItems = chemModel.items.map((it) => (it.id === selChem.id ? { ...it, label: ch } : it));
                        onCommitCode(serializeChemistry({ ...chemModel, items: nextItems }));
                      }}
                    >
                      {ch}
                    </button>
                  ))}
                </div>

                {cShape === 'two_point' ? (
                  <>
                    <div className="sde-coord-grid">
                      <label className="sde-field"><span>X1</span><input type="number" className="input mono" value={selChem.x1} onChange={(e) => onCommitCode(serializeChemistry({ ...chemModel, items: chemModel.items.map((i) => i.id === selChem.id ? { ...i, x1: Number(e.target.value) || 0 } : i) }))} /></label>
                      <label className="sde-field"><span>Y1</span><input type="number" className="input mono" value={selChem.y1} onChange={(e) => onCommitCode(serializeChemistry({ ...chemModel, items: chemModel.items.map((i) => i.id === selChem.id ? { ...i, y1: Number(e.target.value) || 0 } : i) }))} /></label>
                      <label className="sde-field"><span>X2</span><input type="number" className="input mono" value={selChem.x2 ?? selChem.x1 + 60} onChange={(e) => onCommitCode(serializeChemistry({ ...chemModel, items: chemModel.items.map((i) => i.id === selChem.id ? { ...i, x2: Number(e.target.value) || 0 } : i) }))} /></label>
                      <label className="sde-field"><span>Y2</span><input type="number" className="input mono" value={selChem.y2 ?? selChem.y1} onChange={(e) => onCommitCode(serializeChemistry({ ...chemModel, items: chemModel.items.map((i) => i.id === selChem.id ? { ...i, y2: Number(e.target.value) || 0 } : i) }))} /></label>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        const nextItems = chemModel.items.map((it) => (it.id === selChem.id ? { ...it, x1: it.x2 ?? it.x1 + 60, y1: it.y2 ?? it.y1, x2: it.x1, y2: it.y1 } : it));
                        onCommitCode(serializeChemistry({ ...chemModel, items: nextItems }));
                      }}
                    >
                      <ArrowLeftRight size={12} /> {tx('交换端点', 'Swap Endpoints')}
                    </button>
                  </>
                ) : cShape === 'box' ? (
                  <div className="sde-coord-grid">
                    <label className="sde-field"><span>X</span><input type="number" className="input mono" value={selChem.x1} onChange={(e) => onCommitCode(serializeChemistry({ ...chemModel, items: chemModel.items.map((i) => i.id === selChem.id ? { ...i, x1: Number(e.target.value) || 0 } : i) }))} /></label>
                    <label className="sde-field"><span>Y</span><input type="number" className="input mono" value={selChem.y1} onChange={(e) => onCommitCode(serializeChemistry({ ...chemModel, items: chemModel.items.map((i) => i.id === selChem.id ? { ...i, y1: Number(e.target.value) || 0 } : i) }))} /></label>
                    <label className="sde-field"><span>{tx('宽', 'W')}</span><input type="number" className="input mono" value={selChem.w ?? 56} onChange={(e) => onCommitCode(serializeChemistry({ ...chemModel, items: chemModel.items.map((i) => i.id === selChem.id ? { ...i, w: Math.max(16, Number(e.target.value) || 16) } : i) }))} /></label>
                    <label className="sde-field"><span>{tx('高', 'H')}</span><input type="number" className="input mono" value={selChem.h ?? 70} onChange={(e) => onCommitCode(serializeChemistry({ ...chemModel, items: chemModel.items.map((i) => i.id === selChem.id ? { ...i, h: Math.max(16, Number(e.target.value) || 16) } : i) }))} /></label>
                  </div>
                ) : cShape === 'polyline' && selChem.points ? (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        const last = selChem.points![selChem.points!.length - 1];
                        const nextItems = chemModel.items.map((i) => i.id === selChem.id ? { ...i, points: [...(i.points || []), [last[0] + 40, last[1]] as [number, number]] } : i);
                        onCommitCode(serializeChemistry({ ...chemModel, items: nextItems }));
                      }}
                    >
                      {tx('+ 拐点', '+ Vertex')}
                    </button>
                    {selChem.points.length > 2 && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          const nextItems = chemModel.items.map((i) => i.id === selChem.id ? { ...i, points: i.points!.slice(0, -1) } : i);
                          onCommitCode(serializeChemistry({ ...chemModel, items: nextItems }));
                        }}
                      >
                        {tx('- 末点', '- End Pt')}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="sde-coord-grid">
                    <label className="sde-field"><span>X</span><input type="number" className="input mono" value={selChem.x1} onChange={(e) => onCommitCode(serializeChemistry({ ...chemModel, items: chemModel.items.map((i) => i.id === selChem.id ? { ...i, x1: Number(e.target.value) || 0 } : i) }))} /></label>
                    <label className="sde-field"><span>Y</span><input type="number" className="input mono" value={selChem.y1} onChange={(e) => onCommitCode(serializeChemistry({ ...chemModel, items: chemModel.items.map((i) => i.id === selChem.id ? { ...i, y1: Number(e.target.value) || 0 } : i) }))} /></label>
                  </div>
                )}

                {hasLiquidSupport && (
                  <div className="sde-flags-box">
                    <label className="sde-field">
                      <div className="sde-field-head">
                        <span>{tx('液位', 'Liquid Level')}</span>
                        <span className="mono">{Math.round(curLiquid)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={90}
                        value={curLiquid}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setPrefixFlag('liquid', v > 0 ? String(v) : null);
                        }}
                      />
                    </label>
                    <div className="sde-color-row">
                      {CHEM_COLOR_SWATCHES.map((sw) => (
                        <button
                          key={sw.key}
                          type="button"
                          className={`sde-color-dot ${curColorVal === sw.key ? 'active' : ''}`}
                          style={{ background: sw.fill, borderColor: sw.stroke }}
                          title={sw.label}
                          onClick={() => setPrefixFlag('color', sw.key)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {hasTiltSupport && (
                  <label className="sde-field">
                    <div className="sde-field-head">
                      <span>{tx('倾角', 'Tilt')}</span>
                      <div className="sde-field-val">
                        <span className="mono">{Math.round(curTilt)}°</span>
                        {curTilt !== 0 && (
                          <button type="button" className="sde-chip" onClick={() => setPrefixFlag('tilt', null)} title={tx('归零', 'Zero')}>
                            <RotateCcw size={10} />
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="range"
                      min={-80}
                      max={80}
                      value={curTilt}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setPrefixFlag('tilt', v === 0 ? null : String(v));
                      }}
                    />
                  </label>
                )}

                {selChem.kind === 'thermometer' && (
                  <label className="sde-field">
                    <div className="sde-field-head">
                      <span>{tx('刻度', 'Reading')}</span>
                      <span className="mono">{Math.round(curTemp)}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={95}
                      value={curTemp}
                      onChange={(e) => setPrefixFlag('temp', e.target.value)}
                    />
                  </label>
                )}

                {cMeta.supportedFlags.length > 0 && (
                  <div className="sde-flags-box">
                    {cMeta.supportedFlags.map((fl) => (
                      <label key={fl} className="sde-flag-chk">
                        <input
                          type="checkbox"
                          checked={hasChemFlag(selChem.flags, fl)}
                          onChange={(e) => {
                            let nextFlags = e.target.checked
                              ? [...selChem.flags.filter((x) => x.toLowerCase() !== fl), fl]
                              : selChem.flags.filter((x) => x.toLowerCase() !== fl);
                            if (e.target.checked && fl === 'sep') nextFlags = nextFlags.filter((x) => x !== 'filter');
                            if (e.target.checked && fl === 'filter') nextFlags = nextFlags.filter((x) => x !== 'sep');
                            if (e.target.checked && fl === 'flame') nextFlags = nextFlags.filter((x) => x !== 'noflame');
                            if (e.target.checked && fl === 'noflame') nextFlags = nextFlags.filter((x) => x !== 'flame');
                            const nextItems = chemModel.items.map((i) => (i.id === selChem.id ? { ...i, flags: nextFlags } : i));
                            onCommitCode(serializeChemistry({ ...chemModel, items: nextItems }));
                          }}
                        />
                        <span>{diagLabel(CHEM_FLAG_LABELS[fl] || fl)}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {selGeo && geoModel && (
            <div className="sde-insp-body">
              <div className="sde-insp-head">
                <strong>{selGeo.cmd}</strong>
                <button type="button" className="btn btn-sm btn-danger" onClick={deleteSelected}><Trash2 size={12} /></button>
              </div>
              {selGeo.cmd === 'point' && (
                <>
                  <label className="sde-field">
                    <span>{tx('名称', 'Name')}</span>
                    <input
                      className="input mono"
                      value={selGeo.name || ''}
                      onChange={(e) => {
                        const oldN = selGeo.name || '';
                        const newN = e.target.value.trim();
                        const nextItems = geoModel.items.map((i) => {
                          if (i.id === selGeo.id) return { ...i, name: newN };
                          if (oldN && newN && i.refs.includes(oldN)) {
                            return { ...i, refs: i.refs.map((r) => (r === oldN ? newN : r)) };
                          }
                          return i;
                        });
                        onCommitCode(serializeGeometry({ ...geoModel, items: nextItems }));
                      }}
                    />
                  </label>
                  <div className="sde-coord-grid">
                    <label className="sde-field"><span>X</span><input type="number" className="input mono" value={selGeo.x1} onChange={(e) => onCommitCode(serializeGeometry({ ...geoModel, items: geoModel.items.map((i) => i.id === selGeo.id ? { ...i, x1: Number(e.target.value) || 0 } : i) }))} /></label>
                    <label className="sde-field"><span>Y</span><input type="number" className="input mono" value={selGeo.y1} onChange={(e) => onCommitCode(serializeGeometry({ ...geoModel, items: geoModel.items.map((i) => i.id === selGeo.id ? { ...i, y1: Number(e.target.value) || 0 } : i) }))} /></label>
                  </div>
                </>
              )}
              {selGeo.cmd === 'circle' && (
                <div className="sde-coord-grid">
                  <label className="sde-field"><span>X</span><input type="number" className="input mono" value={selGeo.x1} onChange={(e) => onCommitCode(serializeGeometry({ ...geoModel, items: geoModel.items.map((i) => i.id === selGeo.id ? { ...i, x1: Number(e.target.value) || 0 } : i) }))} /></label>
                  <label className="sde-field"><span>Y</span><input type="number" className="input mono" value={selGeo.y1} onChange={(e) => onCommitCode(serializeGeometry({ ...geoModel, items: geoModel.items.map((i) => i.id === selGeo.id ? { ...i, y1: Number(e.target.value) || 0 } : i) }))} /></label>
                  <label className="sde-field"><span>{tx('半径', 'Radius')}</span><input type="number" className="input mono" value={selGeo.r} onChange={(e) => onCommitCode(serializeGeometry({ ...geoModel, items: geoModel.items.map((i) => i.id === selGeo.id ? { ...i, r: Math.max(6, Number(e.target.value) || 6) } : i) }))} /></label>
                </div>
              )}
              <label className="sde-field">
                <span>{tx('标注', 'Label')}</span>
                <input className="input mono" value={selGeo.label} onChange={(e) => onCommitCode(serializeGeometry({ ...geoModel, items: geoModel.items.map((i) => i.id === selGeo.id ? { ...i, label: e.target.value } : i) }))} />
              </label>
              <label className="sde-flag-chk">
                <input type="checkbox" checked={selGeo.dashed} onChange={(e) => onCommitCode(serializeGeometry({ ...geoModel, items: geoModel.items.map((i) => i.id === selGeo.id ? { ...i, dashed: e.target.checked } : i) }))} />
                <span>{tx('虚线', 'Dashed')}</span>
              </label>
            </div>
          )}

          {selBlkNode && blkModel && (
            <div className="sde-insp-body">
              <div className="sde-insp-head">
                <strong>{selBlkNode.id}</strong>
                <button type="button" className="btn btn-sm btn-danger" onClick={deleteSelected}><Trash2 size={12} /></button>
              </div>
              <CustomSelect className="select" sheetTitle={tx('更改节点类型', 'Change Node Type')} value={selBlkNode.kind} onChange={(e) => onCommitCode(serializeBlock({ ...blkModel, nodes: blkModel.nodes.map((n) => n.id === selBlkNode.id ? { ...n, kind: e.target.value as any } : n) }))}>
                <option value="box">{tx('传函方框', 'Transfer Block')}</option>
                <option value="sum">{tx('求和点', 'Summing Point')}</option>
                <option value="dot">{tx('分支点', 'Pickoff Point')}</option>
                <option value="io">{tx('输入输出', 'Input / Output')}</option>
              </CustomSelect>
              <label className="sde-field">
                <span>{tx('标注', 'Label')}</span>
                <input className="input mono" value={selBlkNode.label} onChange={(e) => onCommitCode(serializeBlock({ ...blkModel, nodes: blkModel.nodes.map((n) => n.id === selBlkNode.id ? { ...n, label: e.target.value } : n) }))} />
              </label>
              <div className="sde-coord-grid">
                <label className="sde-field"><span>{tx('列', 'Col')}</span><input type="number" step="0.5" className="input mono" value={selBlkNode.col} onChange={(e) => onCommitCode(serializeBlock({ ...blkModel, nodes: blkModel.nodes.map((n) => n.id === selBlkNode.id ? { ...n, col: Number(e.target.value) || 0 } : n) }))} /></label>
                <label className="sde-field"><span>{tx('行', 'Row')}</span><input type="number" step="0.5" className="input mono" value={selBlkNode.row} onChange={(e) => onCommitCode(serializeBlock({ ...blkModel, nodes: blkModel.nodes.map((n) => n.id === selBlkNode.id ? { ...n, row: Number(e.target.value) || 0 } : n) }))} /></label>
              </div>
            </div>
          )}

          {selBlkConn && blkModel && (
            <div className="sde-insp-body">
              <div className="sde-insp-head">
                <strong>{selBlkConn.from} → {selBlkConn.to}</strong>
                <button type="button" className="btn btn-sm btn-danger" onClick={deleteSelected}><Trash2 size={12} /></button>
              </div>
              <div className="sde-field">
                <span>{tx('极性', 'Sign')}</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {['', '+', '-'].map((s) => (
                    <button key={s || 'none'} type="button" className={`btn btn-sm ${selBlkConn.sign === s ? 'btn-primary' : ''}`} onClick={() => onCommitCode(serializeBlock({ ...blkModel, conns: blkModel.conns.map((c) => c.id === selBlkConn.id ? { ...c, sign: s } : c) }))}>
                      {s || tx('无', 'None')}
                    </button>
                  ))}
                </div>
              </div>
              <label className="sde-field">
                <span>{tx('标注', 'Label')}</span>
                <input className="input mono" value={selBlkConn.label} onChange={(e) => onCommitCode(serializeBlock({ ...blkModel, conns: blkModel.conns.map((c) => c.id === selBlkConn.id ? { ...c, label: e.target.value } : c) }))} />
              </label>
            </div>
          )}

          {selSFGNode && sfgModel && (
            <div className="sde-insp-body">
              <div className="sde-insp-head">
                <strong>{selSFGNode}</strong>
                <button type="button" className="btn btn-sm btn-danger" onClick={deleteSelected}><Trash2 size={12} /></button>
              </div>
              <label className="sde-field">
                <span>{tx('名称', 'Name')}</span>
                <input
                  className="input mono"
                  value={selSFGNode}
                  onChange={(e) => {
                    const nextName = e.target.value.trim() || selSFGNode;
                    if (nextName === selSFGNode) return;
                    const nextNodes = sfgModel.nodes.map((n) => (n === selSFGNode ? nextName : n));
                    const nextEdges = sfgModel.edges.map((ed) => ({
                      ...ed,
                      from: ed.from === selSFGNode ? nextName : ed.from,
                      to: ed.to === selSFGNode ? nextName : ed.to,
                    }));
                    onCommitCode(serializeSFG({ ...sfgModel, nodes: nextNodes, edges: nextEdges }));
                    setSelectedIds([`sfg_n_${nextName}`]);
                  }}
                />
              </label>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={sfgModel.nodes.indexOf(selSFGNode) <= 0}
                  onClick={() => {
                    const idx = sfgModel.nodes.indexOf(selSFGNode);
                    const next = [...sfgModel.nodes];
                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                    onCommitCode(serializeSFG({ ...sfgModel, nodes: next }));
                  }}
                >
                  {tx('← 左移', '← Move Left')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={sfgModel.nodes.indexOf(selSFGNode) >= sfgModel.nodes.length - 1}
                  onClick={() => {
                    const idx = sfgModel.nodes.indexOf(selSFGNode);
                    const next = [...sfgModel.nodes];
                    [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                    onCommitCode(serializeSFG({ ...sfgModel, nodes: next }));
                  }}
                >
                  {tx('右移 →', 'Move Right →')}
                </button>
              </div>
            </div>
          )}

          {selSFGEdge && sfgModel && (
            <div className="sde-insp-body">
              <div className="sde-insp-head">
                <strong>{selSFGEdge.from} → {selSFGEdge.to}</strong>
                <button type="button" className="btn btn-sm btn-danger" onClick={deleteSelected}><Trash2 size={12} /></button>
              </div>
              <label className="sde-field">
                <span>{tx('增益', 'Gain')}</span>
                <input className="input mono" value={selSFGEdge.label} onChange={(e) => onCommitCode(serializeSFG({ ...sfgModel, edges: sfgModel.edges.map((ed) => ed.id === selSFGEdge.id ? { ...ed, label: e.target.value } : ed) }))} />
              </label>
              <label className="sde-field">
                <span>{tx('弧向', 'Arc Side')}</span>
                <CustomSelect className="select" sheetTitle={tx('选择弧线方向', 'Select Arc Side')} value={selSFGEdge.side} onChange={(e) => onCommitCode(serializeSFG({ ...sfgModel, edges: sfgModel.edges.map((ed) => ed.id === selSFGEdge.id ? { ...ed, side: e.target.value as any } : ed) }))}>
                  <option value="auto">{tx('自动', 'Auto')}</option>
                  <option value="line">{tx('直连', 'Straight')}</option>
                  <option value="top">{tx('上弧', 'Top Arc')}</option>
                  <option value="bottom">{tx('下弧', 'Bottom Arc')}</option>
                </CustomSelect>
              </label>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onCommitCode(serializeSFG({ ...sfgModel, edges: sfgModel.edges.map((ed) => ed.id === selSFGEdge.id ? { ...ed, from: ed.to, to: ed.from } : ed) }))}
              >
                <ArrowLeftRight size={12} /> {tx('反向', 'Reverse')}
              </button>
            </div>
          )}

          {selGraphNode && graphModel && (
            <div className="sde-insp-body">
              <div className="sde-insp-head">
                <strong>{selGraphNode.id}</strong>
                <button type="button" className="btn btn-sm btn-danger" onClick={deleteSelected}><Trash2 size={12} /></button>
              </div>
              <label className="sde-field">
                <span>{tx('文本', 'Label')}</span>
                <input
                  className="input"
                  value={selGraphNode.label}
                  onChange={(e) => {
                    const nextM = { ...graphModel, nodes: graphModel.nodes.map((n) => n.id === selGraphNode.id ? { ...n, label: e.target.value } : n) };
                    onCommitCode(engine === 'd2' ? serializeD2Graph(nextM) : serializeMermaidFlowchart(nextM));
                  }}
                />
              </label>
              <label className="sde-field">
                <span>{tx('形状', 'Shape')}</span>
                <CustomSelect
                  className="select"
                  sheetTitle={tx('选择节点形状', 'Select Node Shape')}
                  value={selGraphNode.shape}
                  onChange={(e) => {
                    const nextM = { ...graphModel, nodes: graphModel.nodes.map((n) => n.id === selGraphNode.id ? { ...n, shape: e.target.value as GraphShape } : n) };
                    onCommitCode(engine === 'd2' ? serializeD2Graph(nextM) : serializeMermaidFlowchart(nextM));
                  }}
                >
                  <option value="rect">{tx('矩形', 'Rectangle')}</option>
                  <option value="round">{tx('圆角', 'Rounded')}</option>
                  <option value="diamond">{tx('菱形', 'Diamond')}</option>
                  <option value="circle">{tx('圆形', 'Circle')}</option>
                  <option value="cylinder">{tx('圆柱', 'Cylinder')}</option>
                </CustomSelect>
              </label>
            </div>
          )}

          {selGraphEdge && graphModel && (
            <div className="sde-insp-body">
              <div className="sde-insp-head">
                <strong>{selGraphEdge.from} → {selGraphEdge.to}</strong>
                <button type="button" className="btn btn-sm btn-danger" onClick={deleteSelected}><Trash2 size={12} /></button>
              </div>
              <label className="sde-field">
                <span>{tx('标注', 'Label')}</span>
                <input
                  className="input"
                  value={selGraphEdge.label}
                  onChange={(e) => {
                    const nextM = { ...graphModel, edges: graphModel.edges.map((ed) => ed.id === selGraphEdge.id ? { ...ed, label: e.target.value } : ed) };
                    onCommitCode(engine === 'd2' ? serializeD2Graph(nextM) : serializeMermaidFlowchart(nextM));
                  }}
                />
              </label>
              <label className="sde-field">
                <span>{tx('线型', 'Style')}</span>
                <CustomSelect
                  className="select"
                  sheetTitle={tx('选择连线样式', 'Select Edge Style')}
                  value={selGraphEdge.style}
                  onChange={(e) => {
                    const nextM = { ...graphModel, edges: graphModel.edges.map((ed) => ed.id === selGraphEdge.id ? { ...ed, style: e.target.value as GraphEdgeStyle } : ed) };
                    onCommitCode(engine === 'd2' ? serializeD2Graph(nextM) : serializeMermaidFlowchart(nextM));
                  }}
                >
                  <option value="solid">{tx('实线箭头', 'Solid Arrow')}</option>
                  <option value="dashed">{tx('虚线', 'Dashed')}</option>
                  <option value="thick">{tx('加粗箭头', 'Thick Arrow')}</option>
                  <option value="both">{tx('双向箭头', 'Bidirectional')}</option>
                </CustomSelect>
              </label>
            </div>
          )}

          {selectedIds.length !== 1 && (
            <div className="sde-insp-body">
              <div className="sde-insp-head">
                <strong>{tx('大纲', 'Outline')}</strong>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-faint)' }}>
                  {isMC
                    ? (mcModel?.items.length ?? 0)
                    : isChem
                      ? (chemModel?.items.length ?? 0)
                      : isGeo
                        ? (geoModel?.items.length ?? 0)
                        : isBlk
                          ? (blkModel?.nodes.length ?? 0)
                          : isSFG
                            ? (sfgModel?.edges.length ?? 0)
                            : (graphModel?.nodes.length ?? 0)}
                </span>
              </div>
              <div className="sde-outline-list">
                {isMC && mcModel?.items.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    className={`sde-outline-item ${selectedIds.includes(it.id) ? 'active' : ''}`}
                    onClick={() => setSelectedIds([it.id])}
                  >
                    <span>{diagLabel(getMechElementMeta(it.cmd).label)}</span>
                    <span className="mono" style={{ color: 'var(--text-faint)' }}>{it.label || `(${fmtNum(it.x1)},${fmtNum(it.y1)})`}</span>
                  </button>
                ))}
                {isChem && chemModel?.items.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    className={`sde-outline-item ${selectedIds.includes(it.id) ? 'active' : ''}`}
                    onClick={() => setSelectedIds([it.id])}
                  >
                    <span>{diagLabel(getChemElementMeta(it.kind).label)}</span>
                    <span className="mono" style={{ color: 'var(--text-faint)' }}>{it.label || `(${fmtNum(it.x1)},${fmtNum(it.y1)})`}</span>
                  </button>
                ))}
                {isGeo && geoModel?.items.map((it) => (
                  <button key={it.id} type="button" className={`sde-outline-item ${selectedIds.includes(it.id) ? 'active' : ''}`} onClick={() => setSelectedIds([it.id])}>
                    <span>{it.cmd}</span>
                    <span className="mono" style={{ color: 'var(--text-faint)' }}>{it.name || it.label || it.refs.join(' ')}</span>
                  </button>
                ))}
                {isBlk && blkModel?.nodes.map((n) => (
                  <button key={n.id} type="button" className={`sde-outline-item ${selectedIds.includes(n.id) ? 'active' : ''}`} onClick={() => setSelectedIds([n.id])}>
                    <span>{n.kind} · {n.id}</span>
                    <span className="mono" style={{ color: 'var(--text-faint)' }}>{n.label || `@(${n.col},${n.row})`}</span>
                  </button>
                ))}
                {isSFG && sfgModel?.edges.map((ed) => (
                  <button key={ed.id} type="button" className={`sde-outline-item ${selectedIds.includes(ed.id) ? 'active' : ''}`} onClick={() => setSelectedIds([ed.id])}>
                    <span>{ed.from} → {ed.to}</span>
                    <span className="mono" style={{ color: 'var(--text-faint)' }}>{ed.label}</span>
                  </button>
                ))}
                {isGraph && graphModel?.nodes.map((n) => (
                  <button key={n.id} type="button" className={`sde-outline-item ${selectedIds.includes(n.id) ? 'active' : ''}`} onClick={() => setSelectedIds([n.id])}>
                    <span>{n.id}</span>
                    <span style={{ color: 'var(--text-faint)' }}>{n.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
