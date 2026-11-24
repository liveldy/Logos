// Bidirectional parsers, serializers, element catalogs, and layout helpers
// for Logos interactive Visual Scientific Diagram Editor.

import {
  BlockDocModel,
  GeometryDocModel,
  MechCircuitDocModel,
  MechCircuitItem,
  SFGDocModel,
} from './engineeringSvg';

export type DiagramToolCategory = 'common' | 'circuit' | 'mechanics';
export type MechItemShapeKind = 'two_point' | 'box' | 'circle' | 'point' | 'polyline';

export interface DiagramElementMeta {
  cmd: string;
  label: string;
  category: DiagramToolCategory;
  shapeKind: MechItemShapeKind;
  defaultLabel?: string;
  defaultFlags?: string[];
  supportedFlags: string[];
}

export const MECH_CIRCUIT_CATALOG: DiagramElementMeta[] = [
  // Common / Wiring
  { cmd: 'wire', label: '导线 Wire', category: 'common', shapeKind: 'two_point', supportedFlags: ['dashed', 'thick'] },
  { cmd: 'polyline', label: '折线 Polyline', category: 'common', shapeKind: 'polyline', supportedFlags: ['dashed', 'arrow'] },
  { cmd: 'node', label: '连接节点 Node', category: 'common', shapeKind: 'point', supportedFlags: [] },
  { cmd: 'terminal', label: '空心端钮 Terminal', category: 'common', shapeKind: 'point', defaultLabel: 'a', supportedFlags: ['left', 'right', 'bottom'] },
  { cmd: 'earth', label: '接地 Earth', category: 'common', shapeKind: 'point', supportedFlags: [] },
  { cmd: 'label', label: '文字标注 Label', category: 'common', shapeKind: 'point', defaultLabel: 'Text', supportedFlags: [] },

  // Circuit
  { cmd: 'resistor', label: '锯齿电阻 Resistor', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'R', supportedFlags: ['box'] },
  { cmd: 'rbox', label: '矩形电阻 RBox', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'R', supportedFlags: [] },
  { cmd: 'inductor', label: '电感 Inductor', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'L', supportedFlags: [] },
  { cmd: 'capacitor', label: '电容 Capacitor', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'C', supportedFlags: [] },
  { cmd: 'diode', label: '二极管 Diode', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'D', supportedFlags: [] },
  { cmd: 'switch', label: '开关 Switch', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'S', supportedFlags: ['closed'] },
  { cmd: 'voltage', label: '直流电压源 V_dc', category: 'circuit', shapeKind: 'point', defaultLabel: 'U_s', supportedFlags: [] },
  { cmd: 'ac_source', label: '交流源 V_ac', category: 'circuit', shapeKind: 'point', defaultLabel: 'V_s', supportedFlags: [] },
  { cmd: 'current', label: '电流源 I_s', category: 'circuit', shapeKind: 'point', defaultLabel: 'I_s', supportedFlags: ['down', 'left', 'right'] },
  { cmd: 'dep_source', label: '受控源 Dep', category: 'circuit', shapeKind: 'point', defaultLabel: 'μU_1', supportedFlags: ['current'] },
  { cmd: 'opamp', label: '运放 OpAmp', category: 'circuit', shapeKind: 'point', defaultLabel: '', supportedFlags: [] },
  { cmd: 'meter', label: '仪表 Meter', category: 'circuit', shapeKind: 'point', defaultLabel: 'V', supportedFlags: [] },
  { cmd: 'iarrow', label: '电流箭头 iarrow', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'i', supportedFlags: ['top', 'bottom'] },
  { cmd: 'vbar', label: '电压标尺 vbar', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'u', supportedFlags: [] },
  { cmd: 'polarity', label: '正负极性 +/-', category: 'circuit', shapeKind: 'two_point', defaultLabel: '', supportedFlags: [] },
  { cmd: 'network', label: '二端/多端网络框', category: 'circuit', shapeKind: 'box', defaultLabel: 'N', supportedFlags: ['round', 'dashed'] },

  // Mechanics
  { cmd: 'spring', label: '弹簧 Spring', category: 'mechanics', shapeKind: 'two_point', defaultLabel: 'k', supportedFlags: ['box'] },
  { cmd: 'damper', label: '阻尼器 Damper', category: 'mechanics', shapeKind: 'two_point', defaultLabel: 'c', supportedFlags: [] },
  { cmd: 'mass', label: '质量块 Mass', category: 'mechanics', shapeKind: 'box', defaultLabel: 'm', supportedFlags: ['round', 'dashed'] },
  { cmd: 'ceiling', label: '顶板墙 Ceiling', category: 'mechanics', shapeKind: 'two_point', supportedFlags: [] },
  { cmd: 'ground', label: '地面墙 Ground', category: 'mechanics', shapeKind: 'two_point', supportedFlags: [] },
  { cmd: 'arrow', label: '力/位移箭头', category: 'mechanics', shapeKind: 'two_point', defaultLabel: 'F', supportedFlags: ['dashed', 'both', 'left'] },
  { cmd: 'disp', label: '位移标尺 Disp', category: 'mechanics', shapeKind: 'two_point', defaultLabel: 'x(t)', supportedFlags: ['dashed'] },
  { cmd: 'circle', label: '滑轮/圆 Circle', category: 'mechanics', shapeKind: 'circle', defaultLabel: 'J', supportedFlags: ['fill', 'dashed'] },
  { cmd: 'rect', label: '矩形框 Rect', category: 'mechanics', shapeKind: 'box', defaultLabel: '', supportedFlags: ['round', 'dashed'] },
];

export const FLAG_LABELS: Record<string, string> = {
  box: '矩形样式 (box)',
  dashed: '虚线 (dashed)',
  thick: '加粗 (thick)',
  round: '圆角 (round)',
  closed: '闭合状态 (closed)',
  both: '双向箭头 (both)',
  current: '受控电流源 (current)',
  arrow: '末端箭头 (arrow)',
  fill: '内部填充 (fill)',
  top: '文字置顶 (top)',
  bottom: '文字置底 (bottom)',
  left: '左侧放置 (left)',
  right: '右侧放置 (right)',
  down: '朝下 (down)',
};

const CMD_META_MAP = new Map<string, DiagramElementMeta>(MECH_CIRCUIT_CATALOG.map((m) => [m.cmd, m]));

export function getMechElementMeta(cmd: string): DiagramElementMeta {
  const c = cmd.toLowerCase();
  const alias: Record<string, string> = {
    resistor_box: 'rbox',
    line: 'wire',
    force: 'arrow',
    current_arrow: 'iarrow',
    uarrow: 'vbar',
    dimarrow: 'vbar',
    csource: 'current',
    controlled: 'dep_source',
    port: 'terminal',
    open_node: 'terminal',
    box: 'mass',
  };
  return CMD_META_MAP.get(c) || CMD_META_MAP.get(alias[c] || '') || MECH_CIRCUIT_CATALOG[0];
}

export function getMechShapeKind(cmd: string): MechItemShapeKind {
  return getMechElementMeta(cmd).shapeKind;
}

export function fmtNum(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function snapCoord(v: number, snapStep: number): number {
  if (snapStep <= 0) return Math.round(v * 10) / 10;
  return Math.round(v / snapStep) * snapStep;
}

export function serializeMechanicsCircuit(model: MechCircuitDocModel): string {
  const lines: string[] = [];
  if (model.title.trim()) lines.push(`title: ${model.title.trim()}`);
  if (model.caption.trim()) lines.push(`caption: ${model.caption.trim()}`);

  for (const it of model.items) {
    const kind = getMechShapeKind(it.cmd);
    let body = '';
    if (kind === 'box') {
      body = `${it.cmd} (${fmtNum(it.x1)},${fmtNum(it.y1)}) ${fmtNum(it.w)} ${fmtNum(it.h)}`;
    } else if (kind === 'circle') {
      body = `${it.cmd} (${fmtNum(it.x1)},${fmtNum(it.y1)}) ${fmtNum(it.r)}`;
    } else if (kind === 'point') {
      body = `${it.cmd} (${fmtNum(it.x1)},${fmtNum(it.y1)})`;
    } else if (kind === 'polyline') {
      const pts = (it.points && it.points.length >= 2 ? it.points : [[it.x1, it.y1], [it.x2, it.y2]])
        .map(([x, y]) => `(${fmtNum(x)},${fmtNum(y)})`)
        .join(' -> ');
      body = `polyline ${pts}`;
    } else {
      body = `${it.cmd} (${fmtNum(it.x1)},${fmtNum(it.y1)}) -> (${fmtNum(it.x2)},${fmtNum(it.y2)})`;
    }
    const lbl = it.label.trim();
    const fl = it.flags.filter(Boolean);
    if (lbl) {
      body += ` : ${lbl}`;
      if (fl.length > 0) body += ` | ${fl.join(' | ')}`;
    } else if (fl.length > 0) {
      body += ` | ${fl.join(' | ')}`;
    }
    lines.push(body);
  }
  return lines.join('\n');
}

export function createMechItem(cmd: string, x1: number, y1: number, x2?: number, y2?: number): MechCircuitItem {
  const meta = getMechElementMeta(cmd);
  const ex2 = x2 ?? (meta.shapeKind === 'two_point' ? x1 + 90 : x1);
  const ey2 = y2 ?? y1;
  return {
    id: `mc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    cmd: meta.cmd,
    x1,
    y1,
    x2: ex2,
    y2: ey2,
    w: 76,
    h: 40,
    r: 22,
    points: meta.shapeKind === 'polyline' ? [[x1, y1], [x1 + 60, y1], [x1 + 60, y1 + 50]] : undefined,
    label: meta.defaultLabel || '',
    flags: meta.defaultFlags ? [...meta.defaultFlags] : [],
  };
}

export function serializeGeometry(model: GeometryDocModel): string {
  const lines: string[] = [];
  if (model.title.trim()) lines.push(`title: ${model.title.trim()}`);
  if (model.caption.trim()) lines.push(`caption: ${model.caption.trim()}`);
  for (const it of model.items) {
    let base = '';
    if (it.cmd === 'grid' || it.cmd === 'axes') {
      base = `${it.cmd} ${fmtNum(it.w)} ${fmtNum(it.h)}`;
    } else if (it.cmd === 'point') {
      base = `point ${it.name || 'P'} (${fmtNum(it.x1)},${fmtNum(it.y1)})`;
    } else if (it.cmd === 'segment' || it.cmd === 'line' || it.cmd === 'vector') {
      base = `${it.cmd} ${it.refs[0] || 'A'} -> ${it.refs[1] || 'B'}`;
    } else if (it.cmd === 'triangle' || it.cmd === 'polygon') {
      base = `${it.cmd} ${it.refs.join(' ')}`;
    } else if (it.cmd === 'circle') {
      base = `circle (${fmtNum(it.x1)},${fmtNum(it.y1)}) ${fmtNum(it.r)}`;
    } else if (it.cmd === 'angle') {
      base = `angle ${it.refs.slice(0, 3).join(' ')}`;
    }
    if (!base) continue;
    if (it.label.trim()) base += ` : ${it.label.trim()}`;
    if (it.dashed) base += ' | dashed';
    lines.push(base);
  }
  return lines.join('\n');
}

export function serializeBlock(model: BlockDocModel): string {
  const lines: string[] = [];
  if (model.title.trim()) lines.push(`title: ${model.title.trim()}`);
  if (model.caption.trim()) lines.push(`caption: ${model.caption.trim()}`);
  for (const n of model.nodes) {
    const lbl = n.label.trim();
    const spec = lbl ? `${n.kind} ${lbl}` : n.kind;
    lines.push(`${n.id}: ${spec} @(${fmtNum(n.col)},${fmtNum(n.row)})`);
  }
  if (model.nodes.length > 0 && model.conns.length > 0) lines.push('');
  for (const c of model.conns) {
    let s = `${c.from} -> ${c.to}`;
    if (c.label.trim()) s += ` : ${c.label.trim()}`;
    if (c.sign.trim()) s += ` | ${c.sign.trim()}`;
    lines.push(s);
  }
  return lines.join('\n');
}

export function serializeSFG(model: SFGDocModel): string {
  const lines: string[] = [];
  if (model.title.trim()) lines.push(`title: ${model.title.trim()}`);
  if (model.caption.trim()) lines.push(`caption: ${model.caption.trim()}`);
  if (model.nodes.length > 0) lines.push(`nodes: ${model.nodes.join(', ')}`);
  for (const e of model.edges) {
    let s = `${e.from} -> ${e.to}: ${e.label.trim() || '1'}`;
    if (e.side && e.side !== 'auto') s += ` | ${e.side}`;
    lines.push(s);
  }
  return lines.join('\n');
}

// ---------- D2 & Mermaid Visual Graph Models ----------

export type GraphShape = 'rect' | 'round' | 'diamond' | 'circle' | 'cylinder';
export type GraphDirection = 'LR' | 'TD' | 'RL' | 'BT';
export type GraphEdgeStyle = 'solid' | 'dashed' | 'thick' | 'both';

export interface FlowGraphNode {
  id: string;
  label: string;
  shape: GraphShape;
  x: number;
  y: number;
}

export interface FlowGraphEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  style: GraphEdgeStyle;
}

export interface FlowGraphModel {
  direction: GraphDirection;
  supported: boolean;
  unsupportedReason?: string;
  nodes: FlowGraphNode[];
  edges: FlowGraphEdge[];
}

function autoLayoutGraphNodes(nodes: FlowGraphNode[], edges: FlowGraphEdge[], dir: GraphDirection) {
  if (nodes.length === 0) return;
  const indeg = new Map<string, number>();
  const adj = new Map<string, string[]>();
  nodes.forEach((n) => {
    indeg.set(n.id, 0);
    adj.set(n.id, []);
  });
  edges.forEach((e) => {
    if (adj.has(e.from) && indeg.has(e.to) && e.from !== e.to) {
      adj.get(e.from)!.push(e.to);
      indeg.set(e.to, (indeg.get(e.to) || 0) + 1);
    }
  });
  const rank = new Map<string, number>();
  const q: string[] = [];
  nodes.forEach((n) => {
    if ((indeg.get(n.id) || 0) === 0) {
      rank.set(n.id, 0);
      q.push(n.id);
    }
  });
  if (q.length === 0 && nodes.length > 0) {
    rank.set(nodes[0].id, 0);
    q.push(nodes[0].id);
  }
  let head = 0;
  while (head < q.length) {
    const u = q[head++];
    const ru = rank.get(u) || 0;
    for (const v of adj.get(u) || []) {
      const nextR = Math.min(nodes.length, Math.max(rank.get(v) ?? 0, ru + 1));
      if (!rank.has(v)) {
        rank.set(v, nextR);
        q.push(v);
      } else if (nextR > rank.get(v)! && nextR < nodes.length) {
        rank.set(v, nextR);
      }
    }
  }
  nodes.forEach((n, idx) => {
    if (!rank.has(n.id)) rank.set(n.id, idx % 4);
  });

  const buckets = new Map<number, FlowGraphNode[]>();
  nodes.forEach((n) => {
    const r = rank.get(n.id) || 0;
    if (!buckets.has(r)) buckets.set(r, []);
    buckets.get(r)!.push(n);
  });
  const maxRank = Math.max(...Array.from(buckets.keys()), 0);
  buckets.forEach((list, r) => {
    const effR = dir === 'RL' || dir === 'BT' ? maxRank - r : r;
    list.forEach((n, idx) => {
      const laneOffset = idx - (list.length - 1) / 2;
      if (dir === 'LR' || dir === 'RL') {
        n.x = 110 + effR * 160;
        n.y = 180 + laneOffset * 92;
      } else {
        n.x = 290 + laneOffset * 160;
        n.y = 85 + effR * 105;
      }
    });
  });
}

export function parseD2Graph(code: string): FlowGraphModel {
  const lines = code.split('\n');
  let direction: GraphDirection = 'LR';
  const nodeMap = new Map<string, FlowGraphNode>();
  const nodes: FlowGraphNode[] = [];
  const edges: FlowGraphEdge[] = [];
  let eid = 1;

  for (const raw of lines) {
    const t = raw.trim();
    if (!t || t.startsWith('#')) continue;
    if (t.includes('{') || t.includes('}')) {
      return {
        direction,
        supported: false,
        unsupportedReason: '包含 D2 嵌套容器语法 {...}，为避免覆盖结构已安全保护源码；可在「源码编辑」修改，或点击切换至扁平可视模型。',
        nodes: [],
        edges: [],
      };
    }
  }

  const ensureNode = (id: string, label?: string) => {
    const cid = id.trim();
    if (!cid) return;
    if (!nodeMap.has(cid)) {
      const n: FlowGraphNode = { id: cid, label: (label || cid).replace(/^["']|["']$/g, ''), shape: 'rect', x: 0, y: 0 };
      nodeMap.set(cid, n);
      nodes.push(n);
    } else if (label !== undefined) {
      nodeMap.get(cid)!.label = label.replace(/^["']|["']$/g, '');
    }
  };

  for (const raw of lines) {
    const t = raw.trim();
    if (!t || t.startsWith('#')) continue;
    const dirM = /^direction:\s*(right|down|left|up)$/i.exec(t);
    if (dirM) {
      const d = dirM[1].toLowerCase();
      direction = d === 'right' ? 'LR' : d === 'left' ? 'RL' : d === 'up' ? 'BT' : 'TD';
      continue;
    }
    const shapeM = /^([A-Za-z0-9_-]+)\.shape:\s*(rectangle|circle|diamond|cylinder|oval)$/i.exec(t);
    if (shapeM) {
      ensureNode(shapeM[1]);
      const sh = shapeM[2].toLowerCase();
      const mapped: GraphShape = sh === 'oval' ? 'round' : sh === 'rectangle' ? 'rect' : (sh as GraphShape);
      nodeMap.get(shapeM[1])!.shape = mapped;
      continue;
    }
    if (t.includes('->') || t.includes('<->') || t.includes('--')) {
      let edgePart = t;
      let label = '';
      const cIdx = t.indexOf(':');
      if (cIdx >= 0) {
        edgePart = t.slice(0, cIdx).trim();
        label = t.slice(cIdx + 1).trim().replace(/^["']|["']$/g, '');
      }
      const style: GraphEdgeStyle = edgePart.includes('<->') ? 'both' : edgePart.includes('--') && !edgePart.includes('->') ? 'dashed' : 'solid';
      const sep = style === 'both' ? '<->' : style === 'dashed' ? '--' : '->';
      const parts = edgePart.split(sep).map((s) => s.trim()).filter(Boolean);
      for (let i = 0; i < parts.length - 1; i++) {
        ensureNode(parts[i]);
        ensureNode(parts[i + 1]);
        edges.push({
          id: `d2_e_${eid++}`,
          from: parts[i],
          to: parts[i + 1],
          label: i === parts.length - 2 ? label : '',
          style,
        });
      }
      continue;
    }
    const nodeM = /^([A-Za-z0-9_-]+)\s*:\s*(.+)$/.exec(t);
    if (nodeM) {
      ensureNode(nodeM[1], nodeM[2].trim());
    }
  }

  autoLayoutGraphNodes(nodes, edges, direction);
  return { direction, supported: true, nodes, edges };
}

export function serializeD2Graph(model: FlowGraphModel): string {
  const dirMap: Record<GraphDirection, string> = { LR: 'right', TD: 'down', RL: 'left', BT: 'up' };
  const lines: string[] = [`direction: ${dirMap[model.direction] || 'right'}`];
  const shapeD2Map: Record<GraphShape, string> = { rect: 'rectangle', round: 'oval', diamond: 'diamond', circle: 'circle', cylinder: 'cylinder' };
  for (const n of model.nodes) {
    const lbl = n.label.trim() || n.id;
    lines.push(`${n.id}: ${lbl}`);
    if (n.shape !== 'rect') {
      lines.push(`${n.id}.shape: ${shapeD2Map[n.shape]}`);
    }
  }
  for (const e of model.edges) {
    const op = e.style === 'both' ? '<->' : e.style === 'dashed' ? '--' : '->';
    const base = `${e.from} ${op} ${e.to}`;
    lines.push(e.label.trim() ? `${base}: ${e.label.trim()}` : base);
  }
  return lines.join('\n');
}

function parseMermaidNodeToken(tok: string): { id: string; label?: string; shape?: GraphShape } {
  const t = tok.trim();
  const patterns: [RegExp, GraphShape][] = [
    [/^([A-Za-z0-9_-]+)\(\((.+)\)\)$/, 'circle'],
    [/^([A-Za-z0-9_-]+)\(\[(.+)\]\)$/, 'round'],
    [/^([A-Za-z0-9_-]+)\[\((.+)\)\]$/, 'cylinder'],
    [/^([A-Za-z0-9_-]+)\{(.+)\}$/, 'diamond'],
    [/^([A-Za-z0-9_-]+)\((.+)\)$/, 'round'],
    [/^([A-Za-z0-9_-]+)\[(.+)\]$/, 'rect'],
  ];
  for (const [re, shape] of patterns) {
    const m = re.exec(t);
    if (m) {
      return { id: m[1], label: m[2].trim().replace(/^["']|["']$/g, ''), shape };
    }
  }
  return { id: t.replace(/[^A-Za-z0-9_-]/g, '') || t };
}

export function parseMermaidFlowchart(code: string): FlowGraphModel {
  const lines = code.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('%%'));
  const first = lines[0] || 'flowchart TD';
  const hdrM = /^(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)/i.exec(first);
  if (lines.length > 0 && !hdrM) {
    return {
      direction: 'TD',
      supported: false,
      unsupportedReason: '当前 Mermaid 为非 Flowchart 语法（如时序图 / 甘特图 / 状态图），已安全保留源码；可在「源码编辑」中修改，或切换为可视化流程图。',
      nodes: [],
      edges: [],
    };
  }
  const rawDir = (hdrM?.[1] || 'TD').toUpperCase();
  const direction: GraphDirection = rawDir === 'TB' ? 'TD' : (rawDir as GraphDirection);
  const nodeMap = new Map<string, FlowGraphNode>();
  const nodes: FlowGraphNode[] = [];
  const edges: FlowGraphEdge[] = [];
  let eid = 1;

  const ensureNode = (tok: string) => {
    const parsed = parseMermaidNodeToken(tok);
    if (!parsed.id) return '';
    if (!nodeMap.has(parsed.id)) {
      const n: FlowGraphNode = {
        id: parsed.id,
        label: parsed.label || parsed.id,
        shape: parsed.shape || 'rect',
        x: 0,
        y: 0,
      };
      nodeMap.set(parsed.id, n);
      nodes.push(n);
    } else {
      const ex = nodeMap.get(parsed.id)!;
      if (parsed.label) ex.label = parsed.label;
      if (parsed.shape) ex.shape = parsed.shape;
    }
    return parsed.id;
  };

  for (const line of lines.slice(1)) {
    if (line.startsWith('subgraph') || line === 'end' || line.startsWith('classDef') || line.startsWith('style ')) {
      continue;
    }
    const edgeRe = /^(.+?)\s*(-->|-\.->|==>|<-->)\s*(?:\|([^|]*)\|)?\s*(.+)$/;
    const m = edgeRe.exec(line);
    if (m) {
      const fromId = ensureNode(m[1]);
      const op = m[2];
      const lbl = (m[3] || '').trim().replace(/^["']|["']$/g, '');
      const toId = ensureNode(m[4]);
      const style: GraphEdgeStyle = op === '-.->' ? 'dashed' : op === '==>' ? 'thick' : op === '<-->' ? 'both' : 'solid';
      if (fromId && toId) {
        edges.push({ id: `mm_e_${eid++}`, from: fromId, to: toId, label: lbl, style });
      }
      continue;
    }
    ensureNode(line);
  }

  autoLayoutGraphNodes(nodes, edges, direction);
  return { direction, supported: true, nodes, edges };
}

export function serializeMermaidFlowchart(model: FlowGraphModel): string {
  const lines: string[] = [`flowchart ${model.direction}`];
  const fmtNode = (n: FlowGraphNode) => {
    const l = `"${(n.label || n.id).replace(/"/g, "'")}"`;
    if (n.shape === 'round') return `${n.id}(${l})`;
    if (n.shape === 'diamond') return `${n.id}{${l}}`;
    if (n.shape === 'circle') return `${n.id}((${l}))`;
    if (n.shape === 'cylinder') return `${n.id}[(${l})]`;
    return `${n.id}[${l}]`;
  };
  for (const n of model.nodes) {
    lines.push(`    ${fmtNode(n)}`);
  }
  for (const e of model.edges) {
    const op = e.style === 'dashed' ? '-.->' : e.style === 'thick' ? '==>' : e.style === 'both' ? '<-->' : '-->';
    const lbl = e.label.trim() ? `|"${e.label.trim().replace(/"/g, "'")}"|` : '';
    lines.push(`    ${e.from} ${op}${lbl} ${e.to}`);
  }
  return lines.join('\n');
}

// ---------- JSON Scientific Plot & Chart Models ----------

export interface MathPlotCurve {
  fn: string;
  color: string;
}

export interface MathPlotSpec {
  title: string;
  caption: string;
  xDomain: [number, number];
  yDomain: [number, number];
  data: MathPlotCurve[];
}

export interface Plot3DSpec {
  kind: '3d';
  title: string;
  caption: string;
  expr: string;
  xlim: [number, number];
  ylim: [number, number];
}

export interface VectorFieldSpec {
  kind: 'vector_field';
  title: string;
  caption: string;
  u: string;
  v: string;
  xlim: [number, number];
  ylim: [number, number];
}

export interface WaveSignalRow {
  name: string;
  wave: string;
  data: string[];
}

export interface WaveDromSpec {
  title: string;
  hscale: number;
  signals: WaveSignalRow[];
}

export interface VegaLiteSpecModel {
  title: string;
  mark: 'bar' | 'line' | 'point' | 'area' | 'tick';
  xField: string;
  xType: 'nominal' | 'ordinal' | 'quantitative' | 'temporal';
  yField: string;
  yType: 'quantitative' | 'ordinal' | 'nominal' | 'temporal';
  colorField: string;
  columns: string[];
  rows: Record<string, string | number>[];
}

export function safeJsonObj(code: string): Record<string, any> | null {
  try {
    const parsed = JSON.parse(code || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function parseMathPlotSpec(code: string): MathPlotSpec {
  const obj = safeJsonObj(code) || {};
  const data = Array.isArray(obj.data)
    ? obj.data.map((d: any, idx: number) => ({
        fn: String(d?.fn || 'sin(x)'),
        color: String(d?.color || ['#d49b27', '#0284c7', '#10b981', '#ec4899'][idx % 4]),
      }))
    : [{ fn: 'sin(x)', color: '#d49b27' }];
  const xd = Array.isArray(obj.xDomain) && obj.xDomain.length === 2 ? [Number(obj.xDomain[0]) || -5, Number(obj.xDomain[1]) || 5] : [-5, 5];
  const yd = Array.isArray(obj.yDomain) && obj.yDomain.length === 2 ? [Number(obj.yDomain[0]) || -2, Number(obj.yDomain[1]) || 2] : [-2, 2];
  return {
    title: String(obj.title || ''),
    caption: String(obj.caption || obj.footer || ''),
    xDomain: xd as [number, number],
    yDomain: yd as [number, number],
    data,
  };
}

export function serializeMathPlotSpec(spec: MathPlotSpec): string {
  const out: any = {
    ...(spec.title.trim() ? { title: spec.title.trim() } : {}),
    ...(spec.caption.trim() ? { caption: spec.caption.trim() } : {}),
    xDomain: spec.xDomain,
    yDomain: spec.yDomain,
    data: spec.data.map((d) => ({ fn: d.fn, color: d.color })),
  };
  return JSON.stringify(out, null, 2);
}

export function parsePlot3DSpec(code: string): Plot3DSpec {
  const obj = safeJsonObj(code) || {};
  const xl = Array.isArray(obj.xlim) && obj.xlim.length === 2 ? [Number(obj.xlim[0]), Number(obj.xlim[1])] : [-5, 5];
  const yl = Array.isArray(obj.ylim) && obj.ylim.length === 2 ? [Number(obj.ylim[0]), Number(obj.ylim[1])] : [-5, 5];
  return {
    kind: '3d',
    title: String(obj.title || ''),
    caption: String(obj.caption || obj.footer || ''),
    expr: String(obj.expr || 'sin(sqrt(x**2 + y**2))'),
    xlim: [Number.isFinite(xl[0]) ? xl[0] : -5, Number.isFinite(xl[1]) ? xl[1] : 5],
    ylim: [Number.isFinite(yl[0]) ? yl[0] : -5, Number.isFinite(yl[1]) ? yl[1] : 5],
  };
}

export function parseVectorFieldSpec(code: string): VectorFieldSpec {
  const obj = safeJsonObj(code) || {};
  const xl = Array.isArray(obj.xlim) && obj.xlim.length === 2 ? [Number(obj.xlim[0]), Number(obj.xlim[1])] : [-3, 3];
  const yl = Array.isArray(obj.ylim) && obj.ylim.length === 2 ? [Number(obj.ylim[0]), Number(obj.ylim[1])] : [-3, 3];
  return {
    kind: 'vector_field',
    title: String(obj.title || ''),
    caption: String(obj.caption || obj.footer || ''),
    u: String(obj.u || '-y'),
    v: String(obj.v || 'x'),
    xlim: [Number.isFinite(xl[0]) ? xl[0] : -3, Number.isFinite(xl[1]) ? xl[1] : 3],
    ylim: [Number.isFinite(yl[0]) ? yl[0] : -3, Number.isFinite(yl[1]) ? yl[1] : 3],
  };
}

export function parseWaveDromSpec(code: string): WaveDromSpec {
  const obj = safeJsonObj(code) || {};
  const rawSigs = Array.isArray(obj.signal) ? obj.signal : [];
  const signals: WaveSignalRow[] = rawSigs
    .filter((s: any) => s && typeof s === 'object')
    .map((s: any) => ({
      name: String(s.name || 'SIG'),
      wave: String(s.wave || '010101'),
      data: Array.isArray(s.data) ? s.data.map(String) : [],
    }));
  if (signals.length === 0) {
    signals.push(
      { name: 'CLK', wave: 'p......', data: [] },
      { name: 'DATA', wave: 'x.345.x', data: ['CMD', 'ADDR', 'DATA'] },
    );
  }
  return {
    title: String(obj.head?.text || ''),
    hscale: Number(obj.config?.hscale) || 1,
    signals,
  };
}

export function serializeWaveDromSpec(spec: WaveDromSpec): string {
  const out: any = {
    signal: spec.signals.map((s) => ({
      name: s.name,
      wave: s.wave,
      ...(s.data.length > 0 ? { data: s.data } : {}),
    })),
    ...(spec.hscale !== 1 ? { config: { hscale: spec.hscale } } : {}),
    ...(spec.title.trim() ? { head: { text: spec.title.trim() } } : {}),
  };
  return JSON.stringify(out, null, 2);
}

export function parseVegaLiteSpec(code: string): VegaLiteSpecModel {
  const obj = safeJsonObj(code) || {};
  const markRaw = typeof obj.mark === 'string' ? obj.mark : obj.mark?.type || 'bar';
  const mark = (['bar', 'line', 'point', 'area', 'tick'].includes(markRaw) ? markRaw : 'bar') as VegaLiteSpecModel['mark'];
  const values: Record<string, any>[] = Array.isArray(obj.data?.values) && obj.data.values.length > 0
    ? obj.data.values
    : [
        { category: 't1', value: 28 },
        { category: 't2', value: 55 },
        { category: 't3', value: 43 },
        { category: 't4', value: 82 },
      ];
  const cols = Array.from(new Set(values.flatMap((r) => Object.keys(r || {}))));
  const xField = String(obj.encoding?.x?.field || cols[0] || 'category');
  const yField = String(obj.encoding?.y?.field || cols[1] || cols[0] || 'value');
  return {
    title: String(obj.title || ''),
    mark,
    xField,
    xType: obj.encoding?.x?.type || 'nominal',
    yField,
    yType: obj.encoding?.y?.type || 'quantitative',
    colorField: String(obj.encoding?.color?.field || ''),
    columns: cols.length > 0 ? cols : ['category', 'value'],
    rows: values,
  };
}

export function serializeVegaLiteSpec(spec: VegaLiteSpecModel): string {
  const out: any = {
    ...(spec.title.trim() ? { title: spec.title.trim() } : {}),
    data: { values: spec.rows },
    mark: { type: spec.mark, tooltip: true },
    encoding: {
      x: { field: spec.xField, type: spec.xType },
      y: { field: spec.yField, type: spec.yType },
      ...(spec.colorField.trim() ? { color: { field: spec.colorField.trim(), type: 'nominal' } } : {}),
    },
  };
  return JSON.stringify(out, null, 2);
}
