// Bidirectional parsers, serializers, element catalogs, and layout helpers
// for Logos interactive Visual Scientific Diagram Editor.

import { DiagramReplaceSource } from '../types';
import {
  BlockDocModel,
  ChemDocModel,
  ChemItem,
  ChemItemKind,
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
  { cmd: 'wire', label: '导线', category: 'common', shapeKind: 'two_point', supportedFlags: ['dashed', 'thick'] },
  { cmd: 'polyline', label: '折线', category: 'common', shapeKind: 'polyline', supportedFlags: ['dashed', 'arrow'] },
  { cmd: 'node', label: '连接节点', category: 'common', shapeKind: 'point', supportedFlags: [] },
  { cmd: 'terminal', label: '空心端钮', category: 'common', shapeKind: 'point', defaultLabel: 'a', supportedFlags: [] },
  { cmd: 'earth', label: '接地', category: 'common', shapeKind: 'point', supportedFlags: [] },
  { cmd: 'label', label: '文字标注', category: 'common', shapeKind: 'point', defaultLabel: 'Text', supportedFlags: [] },

  // Circuit
  { cmd: 'resistor', label: '锯齿电阻', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'R', supportedFlags: ['box'] },
  { cmd: 'rbox', label: '矩形电阻', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'R', supportedFlags: [] },
  { cmd: 'inductor', label: '电感', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'L', supportedFlags: [] },
  { cmd: 'capacitor', label: '电容', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'C', supportedFlags: [] },
  { cmd: 'diode', label: '二极管', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'D', supportedFlags: [] },
  { cmd: 'switch', label: '开关', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'S', supportedFlags: ['closed'] },
  { cmd: 'voltage', label: '直流电压源', category: 'circuit', shapeKind: 'point', defaultLabel: 'U_s', supportedFlags: [] },
  { cmd: 'ac_source', label: '交流电压源', category: 'circuit', shapeKind: 'point', defaultLabel: 'V_s', supportedFlags: [] },
  { cmd: 'current', label: '电流源', category: 'circuit', shapeKind: 'point', defaultLabel: 'I_s', supportedFlags: ['down', 'left', 'right'] },
  { cmd: 'dep_source', label: '受控源', category: 'circuit', shapeKind: 'point', defaultLabel: 'μU_1', supportedFlags: ['current'] },
  { cmd: 'opamp', label: '运算放大器', category: 'circuit', shapeKind: 'point', defaultLabel: '', supportedFlags: [] },
  { cmd: 'meter', label: '仪表', category: 'circuit', shapeKind: 'point', defaultLabel: 'V', supportedFlags: [] },
  { cmd: 'iarrow', label: '电流箭头', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'i', supportedFlags: ['top', 'bottom'] },
  { cmd: 'vbar', label: '电压标尺', category: 'circuit', shapeKind: 'two_point', defaultLabel: 'u', supportedFlags: [] },
  { cmd: 'polarity', label: '正负极性', category: 'circuit', shapeKind: 'two_point', defaultLabel: '', supportedFlags: [] },
  { cmd: 'network', label: '网络框', category: 'circuit', shapeKind: 'box', defaultLabel: 'N', supportedFlags: ['round', 'dashed'] },

  // Mechanics
  { cmd: 'spring', label: '弹簧', category: 'mechanics', shapeKind: 'two_point', defaultLabel: 'k', supportedFlags: ['box'] },
  { cmd: 'damper', label: '阻尼器', category: 'mechanics', shapeKind: 'two_point', defaultLabel: 'c', supportedFlags: [] },
  { cmd: 'mass', label: '质量块', category: 'mechanics', shapeKind: 'box', defaultLabel: 'm', supportedFlags: ['round', 'dashed'] },
  { cmd: 'ceiling', label: '顶板墙', category: 'mechanics', shapeKind: 'two_point', supportedFlags: [] },
  { cmd: 'ground', label: '地面墙', category: 'mechanics', shapeKind: 'two_point', supportedFlags: [] },
  { cmd: 'arrow', label: '力矢量', category: 'mechanics', shapeKind: 'two_point', defaultLabel: 'F', supportedFlags: ['dashed', 'both', 'left'] },
  { cmd: 'disp', label: '位移标尺', category: 'mechanics', shapeKind: 'two_point', defaultLabel: 'x(t)', supportedFlags: ['dashed'] },
  { cmd: 'circle', label: '滑轮 / 圆', category: 'mechanics', shapeKind: 'circle', defaultLabel: 'J', supportedFlags: ['fill', 'dashed'] },
  { cmd: 'rect', label: '矩形框', category: 'mechanics', shapeKind: 'box', defaultLabel: '', supportedFlags: ['round', 'dashed'] },
];

export const FLAG_LABELS: Record<string, string> = {
  box: '矩形框样式',
  dashed: '虚线',
  thick: '加粗',
  round: '圆角',
  closed: '闭合',
  both: '双向箭头',
  current: '受控电流源',
  arrow: '末端箭头',
  fill: '内部填充',
  top: '正上方',
  tr: '右上',
  right: '正右方',
  br: '右下',
  bottom: '正下方',
  bl: '左下',
  left: '正左方',
  tl: '左上',
  down: '朝下',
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
        unsupportedReason: '当前含 D2 嵌套容器，仅支持源码编辑或重置为扁平画布。',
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
      unsupportedReason: '非 Mermaid 流程图语法，仅支持源码编辑或重置为可视化流程图。',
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

export interface MathPlotPoint {
  x: number;
  y: number;
  label?: string;
  color?: string;
}

export interface MathPlotSpec {
  title: string;
  caption: string;
  xDomain: [number, number];
  yDomain: [number, number];
  data: MathPlotCurve[];
  points: MathPlotPoint[];
}

export interface Plot3DPoint {
  x: number;
  y: number;
  z?: number;
  label?: string;
  color?: string;
}

export interface Plot3DSpec {
  kind: '3d';
  title: string;
  caption: string;
  expr: string;
  xlim: [number, number];
  ylim: [number, number];
  points: Plot3DPoint[];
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
    ? obj.data
        .filter((d: any) => d?.fn || (!d?.fnType && !d?.points && !d?.location))
        .map((d: any, idx: number) => ({
          fn: String(d?.fn || 'sin(x)'),
          color: String(d?.color || ['#d49b27', '#0284c7', '#10b981', '#ec4899'][idx % 4]),
        }))
    : [{ fn: 'sin(x)', color: '#d49b27' }];
  if (data.length === 0) data.push({ fn: 'sin(x)', color: '#d49b27' });
  const rawPts = Array.isArray(obj.points) ? obj.points : [];
  const points: MathPlotPoint[] = rawPts
    .map((p: any): MathPlotPoint | null => {
      if (Array.isArray(p) && p.length >= 2) {
        return {
          x: Number(p[0]) || 0,
          y: Number(p[1]) || 0,
          label: p[2] !== undefined ? String(p[2]) : '',
          color: '#ef4444',
        };
      }
      if (p && typeof p === 'object') {
        const cx = Array.isArray(p.coords) ? Number(p.coords[0]) : Number(p.x);
        const cy = Array.isArray(p.coords) ? Number(p.coords[1]) : Number(p.y);
        return {
          x: Number.isFinite(cx) ? cx : 0,
          y: Number.isFinite(cy) ? cy : 0,
          label: p.label !== undefined ? String(p.label) : '',
          color: String(p.color || '#ef4444'),
        };
      }
      return null;
    })
    .filter((p: MathPlotPoint | null): p is MathPlotPoint => p !== null);
  const xd = Array.isArray(obj.xDomain) && obj.xDomain.length === 2 ? [Number(obj.xDomain[0]) || -5, Number(obj.xDomain[1]) || 5] : [-5, 5];
  const yd = Array.isArray(obj.yDomain) && obj.yDomain.length === 2 ? [Number(obj.yDomain[0]) || -2, Number(obj.yDomain[1]) || 2] : [-2, 2];
  return {
    title: String(obj.title || ''),
    caption: String(obj.caption || obj.footer || ''),
    xDomain: xd as [number, number],
    yDomain: yd as [number, number],
    data,
    points,
  };
}

export function serializeMathPlotSpec(spec: MathPlotSpec): string {
  const out: any = {
    ...(spec.title.trim() ? { title: spec.title.trim() } : {}),
    ...(spec.caption.trim() ? { caption: spec.caption.trim() } : {}),
    xDomain: spec.xDomain,
    yDomain: spec.yDomain,
    data: spec.data.map((d) => ({ fn: d.fn, color: d.color })),
    ...(spec.points.length > 0
      ? {
          points: spec.points.map((pt) => ({
            x: Number(pt.x) || 0,
            y: Number(pt.y) || 0,
            ...(pt.label?.trim() ? { label: pt.label.trim() } : {}),
            ...(pt.color ? { color: pt.color } : {}),
          })),
        }
      : {}),
  };
  return JSON.stringify(out, null, 2);
}

export function parsePlot3DSpec(code: string): Plot3DSpec {
  const obj = safeJsonObj(code) || {};
  const xl = Array.isArray(obj.xlim) && obj.xlim.length === 2 ? [Number(obj.xlim[0]), Number(obj.xlim[1])] : [-5, 5];
  const yl = Array.isArray(obj.ylim) && obj.ylim.length === 2 ? [Number(obj.ylim[0]), Number(obj.ylim[1])] : [-5, 5];
  const rawPts = Array.isArray(obj.points) ? obj.points : [];
  const points: Plot3DPoint[] = rawPts
    .map((p: any): Plot3DPoint | null => {
      if (Array.isArray(p) && p.length >= 2) {
        const zVal = p.length >= 3 && p[2] !== null && p[2] !== undefined && p[2] !== '' ? Number(p[2]) : undefined;
        return {
          x: Number(p[0]) || 0,
          y: Number(p[1]) || 0,
          z: zVal !== undefined && Number.isFinite(zVal) ? zVal : undefined,
          label: p[3] !== undefined ? String(p[3]) : '',
          color: '#ef4444',
        };
      }
      if (p && typeof p === 'object') {
        const zVal = p.z !== null && p.z !== undefined && p.z !== '' ? Number(p.z) : undefined;
        return {
          x: Number(p.x) || 0,
          y: Number(p.y) || 0,
          z: zVal !== undefined && Number.isFinite(zVal) ? zVal : undefined,
          label: p.label !== undefined ? String(p.label) : '',
          color: String(p.color || '#ef4444'),
        };
      }
      return null;
    })
    .filter((p: Plot3DPoint | null): p is Plot3DPoint => p !== null);
  return {
    kind: '3d',
    title: String(obj.title || ''),
    caption: String(obj.caption || obj.footer || ''),
    expr: String(obj.expr || 'sin(sqrt(x**2 + y**2))'),
    xlim: [Number.isFinite(xl[0]) ? xl[0] : -5, Number.isFinite(xl[1]) ? xl[1] : 5],
    ylim: [Number.isFinite(yl[0]) ? yl[0] : -5, Number.isFinite(yl[1]) ? yl[1] : 5],
    points,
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

// ============================================================================
// Chemistry Experiment Engine Model & Serializer
// ============================================================================

export type ChemShapeKind = 'box' | 'two_point' | 'polyline' | 'point';

export interface ChemElementMeta {
  cmd: ChemItemKind;
  label: string;
  category: 'vessel' | 'support' | 'reaction';
  shapeKind: ChemShapeKind;
  defaultW?: number;
  defaultH?: number;
  defaultLabel?: string;
  supportedFlags: string[];
}

export const CHEM_CATALOG: ChemElementMeta[] = [
  // Vessels & Glassware
  { cmd: 'beaker', label: '烧杯', category: 'vessel', shapeKind: 'box', defaultW: 64, defaultH: 78, defaultLabel: '溶液', supportedFlags: ['boil', 'solid', 'stir'] },
  { cmd: 'flask', label: '锥形瓶', category: 'vessel', shapeKind: 'box', defaultW: 68, defaultH: 86, defaultLabel: '反应液', supportedFlags: ['boil', 'solid', 'stopper'] },
  { cmd: 'round_flask', label: '圆底烧瓶', category: 'vessel', shapeKind: 'box', defaultW: 66, defaultH: 86, defaultLabel: '混合液', supportedFlags: ['boil', 'solid', 'stopper', 'sidearm'] },
  { cmd: 'grad_cyl', label: '量筒', category: 'vessel', shapeKind: 'box', defaultW: 34, defaultH: 108, defaultLabel: '50 mL', supportedFlags: [] },
  { cmd: 'test_tube', label: '试管', category: 'vessel', shapeKind: 'box', defaultW: 24, defaultH: 92, defaultLabel: '', supportedFlags: ['boil', 'solid', 'stopper'] },
  { cmd: 'burette', label: '滴定管', category: 'vessel', shapeKind: 'box', defaultW: 26, defaultH: 134, defaultLabel: '标准液', supportedFlags: ['drop'] },
  { cmd: 'funnel', label: '漏斗', category: 'vessel', shapeKind: 'box', defaultW: 58, defaultH: 84, defaultLabel: '', supportedFlags: ['filter', 'sep'] },
  { cmd: 'gas_jar', label: '集气瓶', category: 'vessel', shapeKind: 'box', defaultW: 56, defaultH: 88, defaultLabel: 'O2', supportedFlags: ['lid', 'invert', 'gas'] },
  { cmd: 'water_bath', label: '水槽', category: 'vessel', shapeKind: 'box', defaultW: 160, defaultH: 74, defaultLabel: '水槽', supportedFlags: [] },
  { cmd: 'petri', label: '培养皿', category: 'vessel', shapeKind: 'box', defaultW: 74, defaultH: 22, defaultLabel: '', supportedFlags: ['solid'] },
  { cmd: 'crucible', label: '坩埚', category: 'vessel', shapeKind: 'box', defaultW: 46, defaultH: 36, defaultLabel: '', supportedFlags: ['lid'] },

  // Support & Heating
  { cmd: 'burner', label: '酒精灯 / 本生灯', category: 'support', shapeKind: 'box', defaultW: 52, defaultH: 62, defaultLabel: '酒精灯', supportedFlags: ['flame', 'bunsen', 'noflame'] },
  { cmd: 'tripod', label: '三脚架', category: 'support', shapeKind: 'box', defaultW: 84, defaultH: 68, defaultLabel: '', supportedFlags: ['gauze'] },
  { cmd: 'stand', label: '铁架台', category: 'support', shapeKind: 'box', defaultW: 92, defaultH: 210, defaultLabel: '', supportedFlags: [] },
  { cmd: 'clamp', label: '铁夹', category: 'support', shapeKind: 'two_point', supportedFlags: [] },
  { cmd: 'condenser', label: '冷凝管', category: 'support', shapeKind: 'two_point', defaultLabel: '冷凝管', supportedFlags: [] },
  { cmd: 'thermometer', label: '温度计', category: 'support', shapeKind: 'box', defaultW: 20, defaultH: 104, defaultLabel: '78°C', supportedFlags: [] },
  { cmd: 'balance', label: '天平', category: 'support', shapeKind: 'box', defaultW: 110, defaultH: 62, defaultLabel: '天平', supportedFlags: [] },

  // Tubing & Reaction
  { cmd: 'tube', label: '导气管', category: 'reaction', shapeKind: 'polyline', supportedFlags: ['dashed'] },
  { cmd: 'valve', label: '止水夹', category: 'reaction', shapeKind: 'point', supportedFlags: ['closed'] },
  { cmd: 'gas_arrow', label: '气流箭头', category: 'reaction', shapeKind: 'two_point', defaultLabel: '进水', supportedFlags: ['accent'] },
  { cmd: 'bubble', label: '气泡', category: 'reaction', shapeKind: 'point', defaultLabel: 'O2', supportedFlags: [] },
  { cmd: 'drop', label: '滴液', category: 'reaction', shapeKind: 'point', supportedFlags: [] },
  { cmd: 'chem_eq', label: '化学标注', category: 'reaction', shapeKind: 'point', defaultLabel: '2H2O -> 2H2↑ + O2↑', supportedFlags: [] },
];

export const CHEM_FLAG_LABELS: Record<string, string> = {
  boil: '沸腾气泡',
  solid: '固体粉末',
  stir: '玻璃棒',
  stopper: '塞子',
  sidearm: '蒸馏支管',
  drop: '滴液落下',
  filter: '过滤漏斗',
  sep: '分液漏斗',
  lid: '玻璃片/盖',
  invert: '倒置瓶',
  gas: '气相填充',
  flame: '点亮火焰',
  noflame: '无火焰',
  bunsen: '本生灯',
  gauze: '石棉网',
  closed: '关闭夹紧',
  dashed: '虚线',
  accent: '高亮色',
};

const CHEM_META_MAP = new Map<string, ChemElementMeta>(CHEM_CATALOG.map((m) => [m.cmd, m]));

export function getChemElementMeta(cmd: string): ChemElementMeta {
  return CHEM_META_MAP.get(cmd) || CHEM_CATALOG[0];
}

export function getChemShapeKind(cmd: string): ChemShapeKind {
  return getChemElementMeta(cmd).shapeKind;
}

export function chemHasTwoPoints(it: ChemItem): boolean {
  const sk = getChemShapeKind(it.kind);
  return sk === 'two_point';
}

export function serializeChemistry(model: ChemDocModel): string {
  const lines: string[] = [];
  if (model.title.trim()) lines.push(`title: ${model.title.trim()}`);
  if (model.caption.trim()) lines.push(`caption: ${model.caption.trim()}`);

  for (const it of model.items) {
    const sk = getChemShapeKind(it.kind);
    let body = '';
    if (sk === 'polyline') {
      const pts = it.points && it.points.length >= 2 ? it.points : [[it.x1, it.y1], [it.x2 ?? it.x1 + 60, it.y2 ?? it.y1]];
      body = `${it.kind} ${pts.map((p) => `(${fmtNum(p[0])},${fmtNum(p[1])})`).join(', ')}`;
    } else if (sk === 'two_point') {
      body = `${it.kind} (${fmtNum(it.x1)},${fmtNum(it.y1)}) -> (${fmtNum(it.x2 ?? it.x1 + 60)},${fmtNum(it.y2 ?? it.y1)})`;
    } else if (sk === 'box') {
      const meta = getChemElementMeta(it.kind);
      const w = it.w ?? meta.defaultW ?? 56;
      const h = it.h ?? meta.defaultH ?? 70;
      body = `${it.kind} (${fmtNum(it.x1)},${fmtNum(it.y1)}) ${fmtNum(w)} ${fmtNum(h)}`;
    } else {
      body = `${it.kind} (${fmtNum(it.x1)},${fmtNum(it.y1)})`;
    }
    if (it.label.trim()) body += ` : ${it.label.trim()}`;
    if (it.flags.length > 0) body += ` | ${it.flags.join(',')}`;
    lines.push(body);
  }
  return lines.join('\n');
}

export function chemItemBounds(it: ChemItem): [number, number, number, number] {
  const sk = getChemShapeKind(it.kind);
  if (sk === 'polyline' && it.points && it.points.length >= 2) {
    const xs = it.points.map((p) => p[0]);
    const ys = it.points.map((p) => p[1]);
    return [Math.min(...xs) - 8, Math.min(...ys) - 8, Math.max(...xs) + 8, Math.max(...ys) + 8];
  }
  if (sk === 'two_point') {
    const x2 = it.x2 ?? it.x1 + 60;
    const y2 = it.y2 ?? it.y1;
    return [Math.min(it.x1, x2) - 14, Math.min(it.y1, y2) - 14, Math.max(it.x1, x2) + 14, Math.max(it.y1, y2) + 14];
  }
  if (sk === 'box') {
    const meta = getChemElementMeta(it.kind);
    const w = it.w ?? meta.defaultW ?? 56;
    const h = it.h ?? meta.defaultH ?? 70;
    return [it.x1 - w / 2 - 4, it.y1 - h / 2 - 4, it.x1 + w / 2 + 4, it.y1 + h / 2 + 12];
  }
  return [it.x1 - 24, it.y1 - 20, it.x1 + 24, it.y1 + 20];
}

export function createChemItem(cmd: ChemItemKind, x: number, y: number, x2?: number, y2?: number): ChemItem {
  const meta = getChemElementMeta(cmd);
  const id = `ch_new_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const flags: string[] = [];
  if (cmd === 'beaker' || cmd === 'flask' || cmd === 'round_flask' || cmd === 'grad_cyl' || cmd === 'test_tube' || cmd === 'burette') {
    flags.push('liquid=50', 'color=blue');
  } else if (cmd === 'water_bath') {
    flags.push('liquid=72', 'color=clear');
  } else if (cmd === 'burner') {
    flags.push('flame');
  } else if (cmd === 'tripod') {
    flags.push('gauze');
  }
  if (meta.shapeKind === 'polyline') {
    return {
      id,
      lineIndex: -1,
      kind: cmd,
      x1: x,
      y1: y,
      x2: x + 90,
      y2: y + 40,
      points: [
        [x, y],
        [x + 45, y],
        [x + 45, y + 40],
        [x + 90, y + 40],
      ],
      label: '',
      flags,
    };
  }
  if (meta.shapeKind === 'two_point') {
    return {
      id,
      lineIndex: -1,
      kind: cmd,
      x1: x,
      y1: y,
      x2: x2 ?? x + 90,
      y2: y2 ?? (cmd === 'condenser' ? y + 45 : y),
      label: meta.defaultLabel || '',
      flags,
    };
  }
  return {
    id,
    lineIndex: -1,
    kind: cmd,
    x1: x,
    y1: y,
    w: meta.defaultW ?? 56,
    h: meta.defaultH ?? 70,
    label: meta.defaultLabel || '',
    flags,
  };
}

// ---------- v1.2.2 Mechanics / Circuit Intelligence & Doc Replacement ----------

export const TERMINAL_DIR_OPTIONS: Array<{ value: string; label: string; glyph: string }> = [
  { value: 'tl', label: '左上', glyph: '↖' },
  { value: 'top', label: '正上', glyph: '↑' },
  { value: 'tr', label: '右上', glyph: '↗' },
  { value: 'left', label: '正左', glyph: '←' },
  { value: 'right', label: '正右', glyph: '→' },
  { value: 'bl', label: '左下', glyph: '↙' },
  { value: 'bottom', label: '正下', glyph: '↓' },
  { value: 'br', label: '右下', glyph: '↘' },
];

export const LEADED_BODY_CMDS = new Set([
  'resistor',
  'rbox',
  'spring',
  'inductor',
  'capacitor',
  'diode',
  'switch',
  'damper',
]);

// Commands that skip automatic numbering because they are wiring/structural rather than numbered components.
const NON_NUMBERED_MECH_CMDS = new Set([
  'wire',
  'polyline',
  'node',
  'terminal',
  'earth',
  'ceiling',
  'ground',
  'label',
  'polarity',
  'rect',
]);

function normalizeNumberBase(cmd: string, defaultLabel: string): string {
  const c = cmd.toLowerCase();
  if (c === 'resistor' || c === 'rbox') return 'R';
  if (c === 'inductor') return 'L';
  if (c === 'capacitor') return 'C';
  if (c === 'diode') return 'D';
  if (c === 'switch') return 'S';
  if (c === 'voltage') return 'U';
  if (c === 'ac_source') return 'V';
  if (c === 'current') return 'I';
  if (c === 'spring') return 'k';
  if (c === 'damper') return 'c';
  if (c === 'mass') return 'm';
  if (c === 'arrow') return 'F';
  if (c === 'iarrow') return 'i';
  if (c === 'vbar') return 'u';
  if (c === 'disp') return 'x';
  if (c === 'circle') return 'J';
  if (c === 'network') return 'N';
  if (c === 'meter') return 'V';
  return (defaultLabel || c[0]?.toUpperCase() || 'X').replace(/_.*$/, '');
}

/**
 * When auto-numbering is enabled, sequentially suffixes repeatable component labels
 * when an item of the same base type already exists on the canvas (e.g. R -> R_1, R_2).
 */
export function applySmartAutoNumbering(
  item: MechCircuitItem,
  existing: MechCircuitItem[],
): { item: MechCircuitItem; updatedExisting?: MechCircuitItem[] } {
  const cmd = item.cmd.toLowerCase();
  if (NON_NUMBERED_MECH_CMDS.has(cmd) || !item.label.trim()) {
    return { item };
  }
  const base = normalizeNumberBase(cmd, item.label.trim());
  const matchesGroup = (it: MechCircuitItem): boolean => {
    const ic = it.cmd.toLowerCase();
    if (cmd === 'resistor' || cmd === 'rbox') return ic === 'resistor' || ic === 'rbox';
    return ic === cmd;
  };
  const sameKind = existing.filter(matchesGroup);
  if (sameKind.length === 0) {
    return { item };
  }

  // Upgrade an un-numbered single existing label like "R" -> "R_1" (or "U_s" -> "U_{s1}") on second placement
  const bareIdxPat = new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:_\\{?([A-Za-z]*)(\\d+)\\}?)?$`);
  let updatedExisting: MechCircuitItem[] | undefined;
  const usedNums = new Set<number>();

  const nextExisting = existing.map((it) => {
    if (!matchesGroup(it)) return it;
    const lbl = it.label.trim();
    const cleanLbl = lbl.replace(/^[$\s*`]+|[$\s*`]+$/g, '');
    const numMatch = /(?:_\{?[A-Za-z]*(\d+)\}?|(\d+))$/.exec(cleanLbl);
    if (numMatch) {
      usedNums.add(Number(numMatch[1] || numMatch[2]));
      return it;
    }
    if (sameKind.length === 1 && (cleanLbl === item.label.trim() || cleanLbl === base || bareIdxPat.test(cleanLbl))) {
      usedNums.add(1);
      updatedExisting = existing; // flag modified below
      return { ...it, label: lbl.includes('_') ? `${lbl}1` : `${lbl}_1` };
    }
    return it;
  });

  let nextNum = 1;
  while (usedNums.has(nextNum) || (updatedExisting && nextNum === 1)) {
    nextNum += 1;
  }
  if (!updatedExisting && usedNums.size === 0) {
    nextNum = sameKind.length + 1;
  }

  const rawLbl = item.label.trim();
  const nextLabel = rawLbl.includes('_') ? `${rawLbl}${nextNum}` : `${base}_${nextNum}`;
  return {
    item: { ...item, label: nextLabel },
    updatedExisting: updatedExisting ? nextExisting : undefined,
  };
}

/**
 * Finds the nearest geometric crossing / T-junction between distinct wire/lead segments
 * within `tolerance` world pixels of `(wx, wy)`.
 */
export function findMechSegmentIntersection(
  model: MechCircuitDocModel,
  wx: number,
  wy: number,
  tolerance = 28,
): [number, number] | null {
  interface Seg {
    itemId: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }
  const segs: Seg[] = [];
  for (const it of model.items) {
    const sk = getMechShapeKind(it.cmd);
    if (sk === 'two_point' && (it.x1 !== it.x2 || it.y1 !== it.y2)) {
      segs.push({ itemId: it.id, x1: it.x1, y1: it.y1, x2: it.x2, y2: it.y2 });
    } else if (sk === 'polyline' && it.points && it.points.length >= 2) {
      for (let i = 0; i < it.points.length - 1; i++) {
        const a = it.points[i];
        const b = it.points[i + 1];
        if (a[0] !== b[0] || a[1] !== b[1]) {
          segs.push({ itemId: it.id, x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
        }
      }
    }
  }

  let bestDist = tolerance;
  let bestPt: [number, number] | null = null;
  const eps = 0.04;

  for (let i = 0; i < segs.length; i++) {
    const a = segs[i];
    const dax = a.x2 - a.x1;
    const day = a.y2 - a.y1;
    for (let j = i + 1; j < segs.length; j++) {
      const b = segs[j];
      if (a.itemId === b.itemId) continue;
      const dbx = b.x2 - b.x1;
      const dby = b.y2 - b.y1;
      const denom = dax * dby - day * dbx;
      if (Math.abs(denom) < 1e-6) continue;
      const t = ((b.x1 - a.x1) * dby - (b.y1 - a.y1) * dbx) / denom;
      const u = ((b.x1 - a.x1) * day - (b.y1 - a.y1) * dax) / denom;
      if (t >= -eps && t <= 1 + eps && u >= -eps && u <= 1 + eps) {
        const tc = Math.max(0, Math.min(1, t));
        const ix = Math.round(a.x1 + tc * dax);
        const iy = Math.round(a.y1 + tc * day);
        const d = Math.hypot(ix - wx, iy - wy);
        if (d < bestDist) {
          bestDist = d;
          bestPt = [ix, iy];
        }
      }
    }
  }
  return bestPt;
}

/**
 * Compacts excess whitespace in a mechanics/circuit diagram while strictly preserving
 * relative X/Y ordering, orthogonal/collinear alignments, and all connections.
 */
export function compactMechanicsLayout(model: MechCircuitDocModel): MechCircuitDocModel {
  if (model.items.length === 0) return model;

  const xs: number[] = [];
  const ys: number[] = [];
  for (const it of model.items) {
    const sk = getMechShapeKind(it.cmd);
    if (sk === 'polyline' && it.points?.length) {
      it.points.forEach(([px, py]) => {
        xs.push(px);
        ys.push(py);
      });
    } else if (sk === 'two_point') {
      xs.push(it.x1, it.x2);
      ys.push(it.y1, it.y2);
    } else {
      xs.push(it.x1);
      ys.push(it.y1);
    }
  }

  const buildCompactAxis = (
    vals: number[],
    axis: 'x' | 'y',
    padStart: number,
  ): ((v: number) => number) => {
    const sorted = [...vals].sort((a, b) => a - b);
    if (sorted.length === 0) return (v) => v;
    const clusters: number[][] = [];
    for (const v of sorted) {
      const last = clusters[clusters.length - 1];
      if (!last || v - last[last.length - 1] > 14) {
        clusters.push([v]);
      } else {
        last.push(v);
      }
    }
    const means = clusters.map((c) => c.reduce((s, v) => s + v, 0) / c.length);
    const hasSpannedComponent = (lo: number, hi: number): boolean =>
      model.items.some((it) => {
        if (getMechShapeKind(it.cmd) !== 'two_point') return false;
        const cmd = it.cmd.toLowerCase();
        if (cmd === 'wire' || cmd === 'ceiling' || cmd === 'ground') return false;
        const a = axis === 'x' ? Math.min(it.x1, it.x2) : Math.min(it.y1, it.y2);
        const b = axis === 'x' ? Math.max(it.x1, it.x2) : Math.max(it.y1, it.y2);
        return a <= lo + 16 && b >= hi - 16 && b - a > 16;
      });

    const mappedMeans: number[] = [padStart];
    for (let i = 1; i < means.length; i++) {
      const gap = means[i] - means[i - 1];
      let targetGap: number;
      if (gap <= 28) {
        targetGap = Math.max(20, Math.round(gap / 5) * 5);
      } else if (hasSpannedComponent(means[i - 1], means[i])) {
        targetGap = axis === 'x' ? 90 : 80;
      } else if (gap > 110) {
        targetGap = axis === 'x' ? 90 : 80;
      } else {
        targetGap = Math.max(50, Math.round((gap * 0.8) / 10) * 10);
      }
      mappedMeans.push(mappedMeans[i - 1] + targetGap);
    }

    return (raw: number) => {
      let bestIdx = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < means.length; i++) {
        const d = Math.abs(raw - means[i]);
        if (d < bestDiff) {
          bestDiff = d;
          bestIdx = i;
        }
      }
      return mappedMeans[bestIdx];
    };
  };

  const mapX = buildCompactAxis(xs, 'x', 60);
  const mapY = buildCompactAxis(ys, 'y', 55);

  const nextItems = model.items.map((it) => {
    const sk = getMechShapeKind(it.cmd);
    if (sk === 'polyline' && it.points) {
      const pts = it.points.map(([px, py]) => [mapX(px), mapY(py)] as [number, number]);
      return {
        ...it,
        x1: pts[0]?.[0] ?? mapX(it.x1),
        y1: pts[0]?.[1] ?? mapY(it.y1),
        points: pts,
      };
    }
    if (sk === 'two_point') {
      return { ...it, x1: mapX(it.x1), y1: mapY(it.y1), x2: mapX(it.x2), y2: mapY(it.y2) };
    }
    return { ...it, x1: mapX(it.x1), y1: mapY(it.y1) };
  });

  return { ...model, items: nextItems };
}

const DIAGRAM_REPLACE_LANG_ALIAS: Record<string, string> = {
  circuit: 'mechanics',
};

/**
 * Replaces the matched diagram code fence or image link in `markdown` in-place
 * with the updated diagram fence.
 */
export function replaceDiagramOrImageInMarkdown(
  markdown: string,
  src: DiagramReplaceSource,
  nextEngine: string,
  nextCode: string,
): string | null {
  const newFence = `\`\`\`${nextEngine}\n${nextCode.trim()}\n\`\`\``;
  const eol = markdown.includes('\r\n') ? '\r\n' : '\n';
  const normOut = newFence.replace(/\r?\n/g, eol);

  if (src.kind === 'diagram') {
    const diagLangs = new Set([
      'sfg', 'block', 'mechanics', 'circuit', 'chemistry', 'geology', 'geometry',
      'plot3d', 'vectorfield', 'mathplot_py', 'd2', 'mermaid',
      'mathplot', 'wavedrom', 'vega-lite', 'draw',
    ]);
    const fenceRe = /```([\w-]+)?\r?\n([\s\S]*?)```/g;
    const candidates: Array<{ start: number; end: number; lang: string; body: string; diagIdx: number }> = [];
    let diagIdx = 0;
    let m: RegExpExecArray | null;
    while ((m = fenceRe.exec(markdown)) !== null) {
      const lang = (m[1] || '').trim().toLowerCase();
      if (diagLangs.has(lang)) {
        candidates.push({
          start: m.index,
          end: m.index + m[0].length,
          lang,
          body: m[2].replace(/\r\n/g, '\n').trim(),
          diagIdx,
        });
        diagIdx += 1;
      }
    }
    if (candidates.length === 0) return null;

    const targetLangNorm = DIAGRAM_REPLACE_LANG_ALIAS[src.origLang || ''] || (src.origLang || '');
    const targetCodeNorm = (src.origCode || '').replace(/\r\n/g, '\n').trim();
    const occ = src.occurrenceIndex ?? -1;

    // 1. Prefer exact occurrence index if its language matches
    let chosen = occ >= 0 && occ < candidates.length ? candidates[occ] : null;
    if (chosen && targetLangNorm) {
      const chosenNorm = DIAGRAM_REPLACE_LANG_ALIAS[chosen.lang] || chosen.lang;
      if (chosenNorm !== targetLangNorm && chosen.body !== targetCodeNorm) {
        chosen = null;
      }
    }
    // 2. Fallback to exact body match
    if (!chosen && targetCodeNorm) {
      chosen = candidates.find((c) => c.body === targetCodeNorm) || null;
    }
    if (!chosen) return null;
    return markdown.slice(0, chosen.start) + normOut + markdown.slice(chosen.end);
  }

  // Replacing a markdown/HTML image reference
  const rawTarget = (src.origRawImageSrc || '').trim();
  const imgOcc = src.imgOccurrenceIndex ?? -1;
  const imgRe = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)|<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi;
  const imgs: Array<{ start: number; end: number; url: string; idx: number }> = [];
  let idx = 0;
  let im: RegExpExecArray | null;
  while ((im = imgRe.exec(markdown)) !== null) {
    imgs.push({ start: im.index, end: im.index + im[0].length, url: (im[1] || im[2] || '').trim(), idx });
    idx += 1;
  }
  if (imgs.length === 0) return null;

  const baseOf = (u: string) => u.split('?')[0].split('/').pop() || '';
  const targetBase = baseOf(rawTarget);
  let chosenImg =
    (imgOcc >= 0 && imgOcc < imgs.length && (rawTarget === '' || imgs[imgOcc].url === rawTarget || baseOf(imgs[imgOcc].url) === targetBase)
      ? imgs[imgOcc]
      : null) ||
    imgs.find((x) => x.url === rawTarget) ||
    (targetBase ? imgs.find((x) => baseOf(x.url) === targetBase) : undefined) ||
    null;

  if (!chosenImg) return null;
  return markdown.slice(0, chosenImg.start) + normOut + markdown.slice(chosenImg.end);
}
