import { BlockConnItem, BlockDocModel, BlockNodeItem, parseBlock, parseSFG, SFGDocModel, SFGEdgeItem } from './engineeringSvg';

export interface ForwardPathInfo {
  id: string;
  nodes: string[];
  gain: string;
  cofactor: string;
}

export interface LoopInfo {
  id: string;
  nodes: string[];
  gain: string;
}

export interface ControlSimplificationResult {
  engine: 'block' | 'sfg';
  simplifiedCode: string;
  sfgCode: string;
  blockCode: string;
  inputNode: string;
  outputNode: string;
  forwardPaths: ForwardPathInfo[];
  loops: LoopInfo[];
  nonTouchingPairs: string[];
  delta: string;
  numerator: string;
  transferFunction: string;
  latex: string;
  steps: string[];
}

export function cleanGainToken(raw: string): string {
  const s = (raw || '').trim();
  return s === '' || s === '+' ? '1' : s;
}

function hasTopLevelAddSub(expr: string): boolean {
  let depth = 0;
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i];
    if (c === '(' || c === '{' || c === '[') depth++;
    else if (c === ')' || c === '}' || c === ']') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (c === '+' || (c === '-' && i > 0))) return true;
  }
  return false;
}

function unwrapOuterParens(expr: string): string {
  const s = expr.trim();
  if (!s.startsWith('(') || !s.endsWith(')')) return s;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')') depth--;
    if (depth === 0 && i < s.length - 1) return s;
  }
  return s.slice(1, -1).trim();
}

export function negateGain(raw: string): string {
  const s = cleanGainToken(raw);
  if (s === '0') return '0';
  if (s === '1') return '-1';
  if (s === '-1') return '1';
  if (s.startsWith('-')) {
    const inner = s.slice(1).trim();
    if (!hasTopLevelAddSub(inner)) return inner;
    return unwrapOuterParens(inner);
  }
  if (hasTopLevelAddSub(s)) return `-(${s})`;
  return `-${s}`;
}

export function multiplyGains(aRaw: string, bRaw: string): string {
  let a = cleanGainToken(aRaw);
  let b = cleanGainToken(bRaw);
  if (a === '0' || b === '0') return '0';
  if (a === '1') return b;
  if (b === '1') return a;

  let neg = false;
  if (a.startsWith('-')) {
    neg = !neg;
    a = unwrapOuterParens(a.slice(1).trim());
  }
  if (b.startsWith('-')) {
    neg = !neg;
    b = unwrapOuterParens(b.slice(1).trim());
  }
  const wrap = (x: string) => (hasTopLevelAddSub(x) ? `(${x})` : x);
  const core = a === '1' ? b : b === '1' ? a : `${wrap(a)} ${wrap(b)}`;
  if (!neg) return core;
  return hasTopLevelAddSub(core) ? `-(${core})` : `-${core}`;
}

export function addGains(termsRaw: string[]): string {
  const cleaned = termsRaw.map(cleanGainToken).filter((t) => t !== '0');
  if (cleaned.length === 0) return '0';
  // Cancel direct additive inverses e.g. G and -G
  const kept: string[] = [];
  for (const t of cleaned) {
    const inv = negateGain(t);
    const idx = kept.indexOf(inv);
    if (idx >= 0) {
      kept.splice(idx, 1);
    } else {
      kept.push(t);
    }
  }
  if (kept.length === 0) return '0';
  // Sort positive terms before negative terms for cleaner reading (e.g. G_2 - G_1)
  const pos = kept.filter((t) => !t.startsWith('-'));
  const neg = kept.filter((t) => t.startsWith('-'));
  const ordered = [...pos, ...neg];
  let res = ordered[0];
  for (let i = 1; i < ordered.length; i++) {
    const t = ordered[i];
    if (t.startsWith('-')) {
      res += ` - ${t.slice(1).trim()}`;
    } else {
      res += ` + ${t}`;
    }
  }
  return res;
}

function sanitizeNodeId(raw: string): string {
  const s = raw
    .trim()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return s || 'n';
}

function buildUniqueName(base: string, used: Set<string>): string {
  let candidate = base;
  let k = 1;
  while (used.has(candidate)) {
    candidate = `${base}_${k++}`;
  }
  used.add(candidate);
  return candidate;
}

/**
 * Converts a Block Diagram DSL (`block`) to a mathematically equivalent Signal Flow Graph DSL (`sfg`).
 */
export function convertBlockToSFG(code: string): { code: string; model: SFGDocModel; steps: string[] } {
  const model: BlockDocModel = parseBlock(code);
  const steps: string[] = [];
  if (model.nodes.length === 0) {
    return {
      code: 'nodes: R(s), Y(s)\nR(s) -> Y(s): 1',
      model: parseSFG('nodes: R(s), Y(s)\nR(s) -> Y(s): 1'),
      steps: ['源方框图为空，已生成默认单位传输信号流图'],
    };
  }

  const nodeById = new Map<string, BlockNodeItem>(model.nodes.map((n) => [n.id, n]));
  const inEdges = new Map<string, BlockConnItem[]>();
  const outEdges = new Map<string, BlockConnItem[]>();
  model.nodes.forEach((n) => {
    inEdges.set(n.id, []);
    outEdges.set(n.id, []);
  });
  model.conns.forEach((c) => {
    if (!inEdges.has(c.to)) inEdges.set(c.to, []);
    if (!outEdges.has(c.from)) outEdges.set(c.from, []);
    inEdges.get(c.to)!.push(c);
    outEdges.get(c.from)!.push(c);
  });

  // Sort nodes visually left-to-right, top-to-bottom so backbone order mirrors signal progression
  const sortedNodes = [...model.nodes].sort((a, b) => a.col - b.col || a.row - b.row);
  const usedNames = new Set<string>();
  const signalNameByBlk = new Map<string, string>();

  // Assign crisp SFG node names for non-box nodes (io, sum, dot)
  let seqIdx = 1;
  for (const n of sortedNodes) {
    if (n.kind === 'box') continue;
    let preferred = '';
    if (n.kind === 'io') {
      preferred = (n.label || n.id).trim();
    } else if (n.kind === 'sum') {
      const cleanLbl = (n.label || '').trim();
      preferred = cleanLbl && cleanLbl !== '+' && cleanLbl !== '-' ? cleanLbl : `x_${seqIdx++}`;
    } else {
      const cleanLbl = (n.label || '').trim();
      preferred = cleanLbl && cleanLbl !== '•' ? cleanLbl : `x_${seqIdx++}`;
    }
    signalNameByBlk.set(n.id, buildUniqueName(preferred, usedNames));
  }

  // Decide which `box` outputs need an explicit post-box intermediate signal node:
  // Any box whose outgoing fan-out != 1, or whose single target is another `box`, gets an intermediate signal node.
  const boxOutputNode = new Map<string, string>();
  for (const n of sortedNodes) {
    if (n.kind !== 'box') continue;
    const ins = inEdges.get(n.id) || [];
    const outs = outEdges.get(n.id) || [];
    if (ins.length === 1 && outs.length === 1) {
      const targetBlk = nodeById.get(outs[0].to);
      if (targetBlk && targetBlk.kind !== 'box') {
        continue; // Can contract directly onto target signal node
      }
    }
    const outSig = buildUniqueName(`x_${seqIdx++}`, usedNames);
    boxOutputNode.set(n.id, outSig);
  }

  const orderedSignals: string[] = [];
  const pushSignal = (name: string) => {
    if (!orderedSignals.includes(name)) orderedSignals.push(name);
  };
  for (const n of sortedNodes) {
    if (n.kind !== 'box') {
      pushSignal(signalNameByBlk.get(n.id)!);
    } else if (boxOutputNode.has(n.id)) {
      pushSignal(boxOutputNode.get(n.id)!);
    }
  }

  const edgeGain = (c: BlockConnItem): string => {
    const base = cleanGainToken(c.label);
    return c.sign === '-' ? negateGain(base) : base;
  };

  interface RawSFGEdge {
    from: string;
    to: string;
    gain: string;
  }
  const sfgEdges: RawSFGEdge[] = [];

  for (const n of sortedNodes) {
    if (n.kind === 'box') {
      const ins = inEdges.get(n.id) || [];
      const outs = outEdges.get(n.id) || [];
      const boxGain = cleanGainToken(n.label || n.id);
      const midSig = boxOutputNode.get(n.id);
      if (midSig) {
        for (const ic of ins) {
          const fromSig = signalNameByBlk.get(ic.from) || boxOutputNode.get(ic.from) || ic.from;
          sfgEdges.push({ from: fromSig, to: midSig, gain: multiplyGains(edgeGain(ic), boxGain) });
        }
        for (const oc of outs) {
          const toSig = signalNameByBlk.get(oc.to) || boxOutputNode.get(oc.to) || oc.to;
          const g = edgeGain(oc);
          sfgEdges.push({ from: midSig, to: toSig, gain: g });
        }
      } else if (ins.length === 1 && outs.length === 1) {
        const ic = ins[0];
        const oc = outs[0];
        const fromSig = signalNameByBlk.get(ic.from) || boxOutputNode.get(ic.from) || ic.from;
        const toSig = signalNameByBlk.get(oc.to) || boxOutputNode.get(oc.to) || oc.to;
        const combined = multiplyGains(multiplyGains(edgeGain(ic), boxGain), edgeGain(oc));
        sfgEdges.push({ from: fromSig, to: toSig, gain: combined });
        steps.push(`传递方框 ${boxGain} 化为支路增益 (${fromSig} → ${toSig}: ${combined})`);
      } else {
        // Standalone disconnected box fallback
        const inp = ins[0]?.from || buildUniqueName(`u_${seqIdx++}`, usedNames);
        const outp = outs[0]?.to || buildUniqueName(`v_${seqIdx++}`, usedNames);
        pushSignal(inp);
        pushSignal(outp);
        sfgEdges.push({ from: inp, to: outp, gain: boxGain });
      }
    } else {
      const fromSig = signalNameByBlk.get(n.id)!;
      for (const oc of outEdges.get(n.id) || []) {
        const target = nodeById.get(oc.to);
        if (!target || target.kind === 'box') continue; // Handled by target box contraction
        const toSig = signalNameByBlk.get(target.id)!;
        sfgEdges.push({ from: fromSig, to: toSig, gain: edgeGain(oc) });
      }
    }
  }

  // Merge exact parallel edges between same (from, to) if any share identical endpoints? Keep separate only if helpful, or sum them cleanly
  const nodePos = new Map<string, number>();
  orderedSignals.forEach((s, i) => nodePos.set(s, i));

  // Optional tidy collapse: if the output `io` has only 1 in-edge from an unnamed internal node `x_k` with gain 1 and `x_k` has only 1 out-edge (going to `io`), keep crisp as-is or preserve explicit nodes. Keeping orderedSignals as computed guarantees 100% loop separation!

  let fbArcIdx = 0;
  let ffArcIdx = 0;
  const edgeLines: string[] = [];
  for (const e of sfgEdges) {
    const fi = nodePos.get(e.from) ?? 0;
    const ti = nodePos.get(e.to) ?? 0;
    let side = '';
    if (ti <= fi) {
      side = ' | bottom';
      fbArcIdx++;
    } else if (ti - fi > 1) {
      side = ffArcIdx % 2 === 0 ? ' | top' : ' | bottom';
      ffArcIdx++;
    }
    edgeLines.push(`${e.from} -> ${e.to}: ${e.gain}${side}`);
  }
  if (fbArcIdx > 0) steps.push(`识别 ${fbArcIdx} 条反馈支路并标注负号/弯曲弧线`);

  const header: string[] = [];
  if (model.title) header.push(`title: ${model.title}`);
  if (model.caption) header.push(`caption: ${model.caption}`);
  header.push(`nodes: ${orderedSignals.join(', ')}`);
  const outCode = [...header, ...edgeLines].join('\n');
  return { code: outCode, model: parseSFG(outCode), steps };
}

/**
 * Converts a Signal Flow Graph DSL (`sfg`) to a positioned Control Block Diagram DSL (`block`).
 */
export function convertSFGToBlock(code: string): { code: string; model: BlockDocModel; steps: string[] } {
  const sfg: SFGDocModel = parseSFG(code);
  const steps: string[] = [];
  if (sfg.nodes.length === 0) {
    const fallback = 'r: io R(s) @(0,0)\ng1: box G_1 @(1,0)\ny: io Y(s) @(2,0)\nr -> g1\ng1 -> y';
    return { code: fallback, model: parseBlock(fallback), steps: ['原信号流图为空，已生成默认方框图'] };
  }

  const inDeg = new Map<string, number>();
  const outDeg = new Map<string, number>();
  sfg.nodes.forEach((n) => {
    inDeg.set(n, 0);
    outDeg.set(n, 0);
  });
  sfg.edges.forEach((e) => {
    inDeg.set(e.to, (inDeg.get(e.to) || 0) + 1);
    outDeg.set(e.from, (outDeg.get(e.from) || 0) + 1);
  });

  const nodeOrder = new Map<string, number>();
  sfg.nodes.forEach((n, i) => nodeOrder.set(n, i));

  // Decide Block node representation for each SFG node
  const usedIds = new Set<string>();
  const sfgNodeToBlk = new Map<string, BlockNodeItem>();
  const nodes: BlockNodeItem[] = [];
  const conns: BlockConnItem[] = [];

  // Pre-build spine nodes along row = 1 if any upper parallel branch exists, or row = 0 otherwise
  const hasParallelForward = sfg.edges.some((e) => {
    const fi = nodeOrder.get(e.from) ?? 0;
    const ti = nodeOrder.get(e.to) ?? 0;
    return ti - fi > 1;
  });
  const spineRow = hasParallelForward ? 1 : 0;

  let nextCol = 0;
  const colBySfgNode = new Map<string, number>();

  for (let idx = 0; idx < sfg.nodes.length; idx++) {
    const name = sfg.nodes[idx];
    const idBase = sanitizeNodeId(name).toLowerCase();
    const bid = buildUniqueName(idBase, usedIds);
    const inc = inDeg.get(name) || 0;
    const outc = outDeg.get(name) || 0;
    let kind: BlockNodeItem['kind'] = 'dot';
    if (inc === 0 || outc === 0) {
      kind = 'io';
    } else if (inc >= 2) {
      kind = 'sum';
    } else {
      kind = 'dot';
    }
    const col = nextCol;
    colBySfgNode.set(name, col);
    const blk: BlockNodeItem = {
      id: bid,
      kind,
      label: kind === 'io' ? name : kind === 'sum' ? '+' : '',
      col,
      row: spineRow,
    };
    sfgNodeToBlk.set(name, blk);
    nodes.push(blk);

    // Reserve an intermediate column between consecutive nodes if any adjacent forward edge has non-unity gain
    const hasAdjGainBox = sfg.edges.some(
      (e) =>
        e.from === name &&
        idx + 1 < sfg.nodes.length &&
        e.to === sfg.nodes[idx + 1] &&
        cleanGainToken(e.label) !== '1'
    );
    nextCol += hasAdjGainBox ? 2 : 1;
  }

  let boxIdx = 1;
  let upperRowNext = 0;
  let lowerRowNext = spineRow + 1;
  const occupied = new Set<string>(nodes.map((n) => `${n.col},${n.row}`));
  const allocPos = (prefCol: number, prefRow: number, rowDir: -1 | 1): [number, number] => {
    let r = prefRow;
    while (occupied.has(`${prefCol},${r}`)) {
      r += rowDir;
    }
    occupied.add(`${prefCol},${r}`);
    return [prefCol, r];
  };

  let cid = 1;
  for (const e of sfg.edges) {
    const fi = nodeOrder.get(e.from) ?? 0;
    const ti = nodeOrder.get(e.to) ?? 0;
    const fromBlk = sfgNodeToBlk.get(e.from)!;
    const toBlk = sfgNodeToBlk.get(e.to)!;
    let gain = cleanGainToken(e.label);
    let sign: '+' | '-' = '+';
    if (toBlk.kind === 'sum' && gain.startsWith('-')) {
      sign = '-';
      gain = negateGain(gain);
      steps.push(`支路 ${e.from} → ${e.to} 的负增益转为求和点负输入 (-)`);
    }

    const isFeedback = ti <= fi;
    if (!isFeedback) {
      // Forward edge
      const directAdjacent = ti === fi + 1 && toBlk.col - fromBlk.col === 2;
      if (gain === '1' && ti === fi + 1) {
        conns.push({ id: `c_${cid++}`, from: fromBlk.id, to: toBlk.id, label: '', sign });
      } else if (directAdjacent && gain !== '1') {
        const bCol = (fromBlk.col + toBlk.col) / 2;
        const boxId = buildUniqueName(`g${boxIdx++}`, usedIds);
        occupied.add(`${bCol},${spineRow}`);
        nodes.push({ id: boxId, kind: 'box', label: gain, col: bCol, row: spineRow });
        conns.push({ id: `c_${cid++}`, from: fromBlk.id, to: boxId, label: '', sign: '+' });
        conns.push({ id: `c_${cid++}`, from: boxId, to: toBlk.id, label: '', sign });
      } else {
        // Non-adjacent feedforward branch (ti - fi > 1 or skipped): route above main spine if possible
        const midCol = Math.max(fromBlk.col, Math.min(toBlk.col, Math.round((fromBlk.col + toBlk.col) / 2)));
        const [bxCol, bxRow] = allocPos(midCol, upperRowNext, -1);
        const boxId = buildUniqueName(gain === '1' ? `d_ff${boxIdx++}` : `g${boxIdx++}`, usedIds);
        nodes.push({
          id: boxId,
          kind: gain === '1' ? 'dot' : 'box',
          label: gain === '1' ? '' : gain,
          col: bxCol,
          row: bxRow,
        });
        conns.push({ id: `c_${cid++}`, from: fromBlk.id, to: boxId, label: '', sign: '+' });
        conns.push({ id: `c_${cid++}`, from: boxId, to: toBlk.id, label: '', sign });
      }
    } else {
      // Feedback edge: always place element (block or relay dot if unity) below main spine so orthogonal routing avoids collision
      const midCol = Math.round((fromBlk.col + toBlk.col) / 2);
      const [bxCol, bxRow] = allocPos(midCol, lowerRowNext, 1);
      lowerRowNext = Math.max(lowerRowNext, bxRow + 1);
      const boxId = buildUniqueName(gain === '1' ? `fb${boxIdx++}` : `h${boxIdx++}`, usedIds);
      nodes.push({
        id: boxId,
        kind: gain === '1' ? 'dot' : 'box',
        label: gain === '1' ? '' : gain,
        col: bxCol,
        row: bxRow,
      });
      conns.push({ id: `c_${cid++}`, from: fromBlk.id, to: boxId, label: '', sign: '+' });
      conns.push({ id: `c_${cid++}`, from: boxId, to: toBlk.id, label: '', sign });
    }
  }

  // Re-normalize rows cleanly so min row is >= 0
  const minRow = Math.min(...nodes.map((n) => n.row));
  if (minRow !== 0) {
    nodes.forEach((n) => {
      n.row -= minRow;
    });
  }

  const lines: string[] = [];
  if (sfg.title) lines.push(`title: ${sfg.title}`);
  if (sfg.caption) lines.push(`caption: ${sfg.caption}`);
  nodes.forEach((n) => {
    const lblPart = n.label ? ` ${n.label}` : '';
    lines.push(`${n.id}: ${n.kind}${lblPart} @(${n.col},${n.row})`);
  });
  conns.forEach((c) => {
    lines.push(`${c.from} -> ${c.to}${c.sign === '-' ? ' | -' : ''}`);
  });
  steps.push(`已将 ${sfg.nodes.length} 个信号节点与 ${sfg.edges.length} 条支路映射为正交控制方框图`);

  const outCode = lines.join('\n');
  return { code: outCode, model: parseBlock(outCode), steps };
}

/**
 * Applies Mason's Gain Formula + structural reduction on either a `block` or `sfg` diagram.
 */
export function simplifyControlDiagram(engine: 'block' | 'sfg', code: string): ControlSimplificationResult {
  let sfgCode = code;
  let blockCode = code;
  const steps: string[] = [];

  if (engine === 'block') {
    const conv = convertBlockToSFG(code);
    sfgCode = conv.code;
    steps.push('【步骤1】将控制方框图等价转换为信号流图：', ...conv.steps.map((s) => `  - ${s}`));
  } else {
    const conv = convertSFGToBlock(code);
    blockCode = conv.code;
  }

  const sfg = parseSFG(sfgCode);
  const nodes = sfg.nodes;
  if (nodes.length < 2 || sfg.edges.length === 0) {
    return {
      engine,
      simplifiedCode: code,
      sfgCode,
      blockCode,
      inputNode: nodes[0] || 'R(s)',
      outputNode: nodes[nodes.length - 1] || 'Y(s)',
      forwardPaths: [],
      loops: [],
      nonTouchingPairs: [],
      delta: '1',
      numerator: '0',
      transferFunction: '0',
      latex: 'T(s) = 0',
      steps: ['节点或连线不足，无法推导闭环传递函数'],
    };
  }

  const adj = new Map<string, SFGEdgeItem[]>();
  const inCount = new Map<string, number>();
  const outCount = new Map<string, number>();
  nodes.forEach((n) => {
    adj.set(n, []);
    inCount.set(n, 0);
    outCount.set(n, 0);
  });
  sfg.edges.forEach((e) => {
    if (!adj.has(e.from)) adj.set(e.from, []);
    adj.get(e.from)!.push(e);
    inCount.set(e.to, (inCount.get(e.to) || 0) + 1);
    outCount.set(e.from, (outCount.get(e.from) || 0) + 1);
  });

  const inputNode = nodes.find((n) => (inCount.get(n) || 0) === 0) || nodes[0];
  const outputNode = [...nodes].reverse().find((n) => (outCount.get(n) || 0) === 0 && n !== inputNode) || nodes[nodes.length - 1];

  const nodeBit = new Map<string, number>();
  nodes.forEach((n, i) => nodeBit.set(n, i));
  const maskOf = (path: string[]): bigint => {
    let m = 0n;
    for (const p of path) {
      const bit = nodeBit.get(p);
      if (bit !== undefined) m |= 1n << BigInt(bit);
    }
    return m;
  };

  // 1. Enumerate all simple forward paths from inputNode to outputNode
  const rawPaths: Array<{ nodes: string[]; mask: bigint; gain: string }> = [];
  const dfsPath = (cur: string, visited: Set<string>, pathNodes: string[], gains: string[]) => {
    if (rawPaths.length >= 48) return;
    if (cur === outputNode) {
      let g = '1';
      gains.forEach((x) => {
        g = multiplyGains(g, x);
      });
      rawPaths.push({ nodes: [...pathNodes], mask: maskOf(pathNodes), gain: g });
      return;
    }
    for (const e of adj.get(cur) || []) {
      if (!visited.has(e.to)) {
        visited.add(e.to);
        pathNodes.push(e.to);
        gains.push(cleanGainToken(e.label));
        dfsPath(e.to, visited, pathNodes, gains);
        gains.pop();
        pathNodes.pop();
        visited.delete(e.to);
      }
    }
  };
  dfsPath(inputNode, new Set([inputNode]), [inputNode], []);

  // 2. Enumerate all elementary directed cycles (canonicalized by minimum node index rotation)
  const rawLoops: Array<{ nodes: string[]; mask: bigint; gain: string }> = [];
  const seenCycles = new Set<string>();
  const dfsCycle = (start: string, startIdx: number, cur: string, visited: Set<string>, cycNodes: string[], gains: string[]) => {
    if (rawLoops.length >= 36) return;
    for (const e of adj.get(cur) || []) {
      const nextIdx = nodeBit.get(e.to) ?? 0;
      if (nextIdx < startIdx) continue;
      if (e.to === start) {
        const allGains = [...gains, cleanGainToken(e.label)];
        const key = `${cycNodes.join('->')}|${allGains.join('*')}`;
        // Deduplicate by exact edge-sequence node rotation
        if (!seenCycles.has(key)) {
          seenCycles.add(key);
          let g = '1';
          allGains.forEach((x) => {
            g = multiplyGains(g, x);
          });
          rawLoops.push({ nodes: [...cycNodes, start], mask: maskOf(cycNodes), gain: g });
        }
      } else if (!visited.has(e.to)) {
        visited.add(e.to);
        cycNodes.push(e.to);
        gains.push(cleanGainToken(e.label));
        dfsCycle(start, startIdx, e.to, visited, cycNodes, gains);
        gains.pop();
        cycNodes.pop();
        visited.delete(e.to);
      }
    }
  };
  for (let i = 0; i < nodes.length; i++) {
    const start = nodes[i];
    dfsCycle(start, i, start, new Set([start]), [start], []);
  }

  // 3. Compute Delta or cofactor Delta_k from non-touching subsets of allowed loops
  const computeDeterminant = (allowedMaskExclusion: bigint): { expr: string; higherSets: string[] } => {
    const eligible = rawLoops
      .map((l, idx) => ({ ...l, label: `L_${idx + 1}` }))
      .filter((l) => (l.mask & allowedMaskExclusion) === 0n);

    if (eligible.length === 0) return { expr: '1', higherSets: [] };

    const termsByOrder = new Map<number, string[]>();
    const higherSets: string[] = [];

    const backtrack = (startIdx: number, order: number, usedMask: bigint, curProd: string, labels: string[]) => {
      if (order > 0) {
        if (!termsByOrder.has(order)) termsByOrder.set(order, []);
        // Note sign in Mason formula: (-1)^order * product
        const signedTerm = order % 2 === 1 ? negateGain(curProd) : curProd;
        termsByOrder.get(order)!.push(signedTerm);
        if (order >= 2) {
          higherSets.push(`${labels.join('')} (${curProd})`);
        }
      }
      for (let i = startIdx; i < eligible.length; i++) {
        if ((usedMask & eligible[i].mask) === 0n) {
          const nextProd = order === 0 ? eligible[i].gain : multiplyGains(curProd, eligible[i].gain);
          backtrack(i + 1, order + 1, usedMask | eligible[i].mask, nextProd, [...labels, eligible[i].label]);
        }
      }
    };
    backtrack(0, 0, 0n, '1', []);

    const allTerms = ['1'];
    const orders = [...termsByOrder.keys()].sort((a, b) => a - b);
    orders.forEach((o) => {
      allTerms.push(...(termsByOrder.get(o) || []));
    });
    return { expr: addGains(allTerms), higherSets };
  };

  const { expr: delta, higherSets: nonTouchingPairs } = computeDeterminant(0n);

  const forwardPaths: ForwardPathInfo[] = rawPaths.map((p, idx) => {
    const { expr: cof } = computeDeterminant(p.mask);
    return {
      id: `P_${idx + 1}`,
      nodes: p.nodes,
      gain: p.gain,
      cofactor: cof,
    };
  });

  const loops: LoopInfo[] = rawLoops.map((l, idx) => ({
    id: `L_${idx + 1}`,
    nodes: l.nodes,
    gain: l.gain,
  }));

  const numTerms = forwardPaths.map((fp) => multiplyGains(fp.gain, fp.cofactor));
  const numerator = addGains(numTerms);
  const transferFunction =
    delta === '1'
      ? numerator
      : numerator === '0'
        ? '0'
        : `${hasTopLevelAddSub(numerator) ? `(${numerator})` : numerator} / (${delta})`;

  steps.push(`前向通路 (${forwardPaths.length} 条)：`);
  forwardPaths.forEach((fp) => {
    steps.push(`  - ${fp.id} (${fp.nodes.join(' → ')}): ${fp.gain}，余子式 Δ_${fp.id.slice(2)} = ${fp.cofactor}`);
  });
  steps.push(`独立回路 (${loops.length} 个)：`);
  if (loops.length === 0) {
    steps.push('  - 无闭合反馈回路（开环拓扑）');
  } else {
    loops.forEach((lp) => steps.push(`  - ${lp.id} (${lp.nodes.join(' → ')}): ${lp.gain}`));
  }
  if (nonTouchingPairs.length > 0) {
    steps.push(`互不接触回路组合：${nonTouchingPairs.join(', ')}`);
  }
  steps.push(`特征式 Δ = ${delta}`);
  steps.push(`等效闭环传递函数 T(s) = ${outputNode}/${inputNode} = ${transferFunction}`);

  const latex = `T(s) = \\frac{${outputNode}}{${inputNode}} = ${
    delta === '1' ? numerator : `\\frac{${numerator}}{${delta}}`
  }`;

  const simplifiedCode =
    engine === 'sfg'
      ? [
          sfg.title ? `title: ${sfg.title}（化简等效）` : 'title: 化简等效信号流图',
          `nodes: ${inputNode}, ${outputNode}`,
          `${inputNode} -> ${outputNode}: ${transferFunction}`,
        ].join('\n')
      : [
          `title: 等效化简闭环方框图`,
          `r: io ${inputNode} @(0,0)`,
          `eq: box ${transferFunction} @(1,0)`,
          `y: io ${outputNode} @(2,0)`,
          `r -> eq`,
          `eq -> y`,
        ].join('\n');

  return {
    engine,
    simplifiedCode,
    sfgCode,
    blockCode,
    inputNode,
    outputNode,
    forwardPaths,
    loops,
    nonTouchingPairs,
    delta,
    numerator,
    transferFunction,
    latex,
    steps,
  };
}
