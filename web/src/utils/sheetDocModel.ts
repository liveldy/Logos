import { getChinaDateISO } from './chinaTime';
export type SheetAlign = 'left' | 'center' | 'right';
export type SheetNumberFormat = 'general' | 'number' | 'currency' | 'percent';

export interface SheetCell {
  raw: string;
  bold?: boolean;
  italic?: boolean;
  align?: SheetAlign;
  fg?: string;
  bg?: string;
  numFmt?: SheetNumberFormat;
  note?: string;
  colSpan?: number;
  rowSpan?: number;
}

export interface SheetTab {
  id: string;
  name: string;
  cols: number;
  rows: number;
  colWidths: Record<number, number>;
  colHeaders?: Record<number, string>;
  freezeRow?: boolean;
  freezeCol?: boolean;
  hiddenRows?: number[];
  hiddenCols?: number[];
  cells: Record<string, SheetCell>; // key: "A1", "B2", ...
}

export interface SheetDocSpec {
  title: string;
  activeTabId: string;
  tabs: SheetTab[];
}

export function hasSheetDocSuffix(docPath?: string): boolean {
  return String(docPath || '').trim().toLowerCase().endsWith('.sheet.md');
}

export function isSheetDocument(content?: string, docPath?: string): boolean {
  if (hasSheetDocSuffix(docPath)) return true;
  const norm = String(content || '').replace(/^\uFEFF/, '').trimStart();
  return /^@sheet(?:\s|$)/m.test(norm) || (/^@tab(?:\s|$)/m.test(norm) && /^@cell\s+[A-Z]+\d+/m.test(norm));
}

export function colIndexToLetter(colIdx: number): string {
  let n = colIdx + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function colLetterToIndex(colStr: string): number {
  const s = colStr.toUpperCase().replace(/[^A-Z]/g, '');
  let val = 0;
  for (let i = 0; i < s.length; i += 1) {
    val = val * 26 + (s.charCodeAt(i) - 64);
  }
  return val - 1;
}

export function makeCellAddr(colIdx: number, rowIdx: number): string {
  return `${colIndexToLetter(colIdx)}${rowIdx + 1}`;
}

export function parseCellAddr(addr: string): { col: number; row: number } | null {
  const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(addr.trim());
  if (!m) return null;
  const col = colLetterToIndex(m[1]);
  const row = parseInt(m[2], 10) - 1;
  if (col < 0 || row < 0 || col > 200 || row > 2000) return null;
  return { col, row };
}

export function createEmptySheetDoc(title = '数据表格'): SheetDocSpec {
  return {
    title,
    activeTabId: 's1',
    tabs: [
      {
        id: 's1',
        name: '工作表1',
        cols: 6,
        rows: 14,
        colWidths: { 0: 170, 1: 100, 2: 110, 3: 120, 4: 110, 5: 140 },
        cells: {
          A1: { raw: '项目名称', bold: true, bg: '#f1f5f9' },
          B1: { raw: '数量', bold: true, align: 'right', bg: '#f1f5f9' },
          C1: { raw: '单价', bold: true, align: 'right', bg: '#f1f5f9' },
          D1: { raw: '小计', bold: true, align: 'right', bg: '#f1f5f9' },
          E1: { raw: '备注', bold: true, bg: '#f1f5f9' },
          A2: { raw: '示例条目 A' },
          B2: { raw: '2', align: 'right' },
          C2: { raw: '480', align: 'right' },
          D2: { raw: '=B2*C2', align: 'right' },
          E2: { raw: '月度' },
          A3: { raw: '示例条目 B' },
          B3: { raw: '5', align: 'right' },
          C3: { raw: '120', align: 'right' },
          D3: { raw: '=B3*C3', align: 'right' },
          E3: { raw: '按量' },
          A4: { raw: '合计', bold: true, bg: '#eff6ff' },
          B4: { raw: '=SUM(B2:B3)', bold: true, align: 'right', bg: '#eff6ff' },
          D4: { raw: '=SUM(D2:D3)', bold: true, align: 'right', bg: '#eff6ff' },
          E4: { raw: '自动汇总', bg: '#eff6ff' },
        },
      },
    ],
  };
}

function escapeAttr(s: string): string {
  return String(s || '').replace(/\r?\n/g, ' ').replace(/"/g, "'").trim();
}

function parseAttrs(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    out[m[1].toLowerCase()] = (m[2] ?? m[3] ?? m[4] ?? '').trim();
  }
  return out;
}

const RE_SAFE_HEX = /^#[0-9a-fA-F]{3,8}$/;

export function parseSheetDoc(raw: string): { spec: SheetDocSpec; error?: string } {
  const norm = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = norm.split('\n');
  const spec: SheetDocSpec = { title: '数据表格', activeTabId: '', tabs: [] };
  let curTab: SheetTab | null = null;
  let sawHeader = false;

  const flushTab = () => {
    if (!curTab) return;
    spec.tabs.push(curTab);
    curTab = null;
  };

  for (const rawLine of lines) {
    const tr = rawLine.trim();
    if (!tr || tr.startsWith('//')) continue;

    if (/^@sheet(?:\s|$)/i.test(tr)) {
      sawHeader = true;
      const attrs = parseAttrs(tr.replace(/^@sheet\s*/i, ''));
      if (attrs.title) spec.title = attrs.title;
      if (attrs.active) spec.activeTabId = attrs.active;
      continue;
    }

    if (/^@tab(?:\s|$)/i.test(tr)) {
      sawHeader = true;
      flushTab();
      const attrs = parseAttrs(tr.replace(/^@tab\s*/i, ''));
      const cols = Math.max(2, Math.min(40, parseInt(attrs.cols || '6', 10) || 6));
      const rows = Math.max(2, Math.min(500, parseInt(attrs.rows || '14', 10) || 14));
      const colWidths: Record<number, number> = {};
      if (attrs.colwidths) {
        attrs.colwidths.split(',').forEach((wRaw, idx) => {
          const w = parseInt(wRaw.trim(), 10);
          if (Number.isFinite(w) && w >= 48 && w <= 600) colWidths[idx] = w;
        });
      }
      const colHeaders: Record<number, string> = {};
      if (attrs.colheaders) {
        attrs.colheaders.split(',').forEach((pair) => {
          const ci = pair.indexOf(':');
          if (ci > 0) {
            const idx = parseInt(pair.slice(0, ci).trim(), 10);
            const label = decodeURIComponent(pair.slice(ci + 1).trim());
            if (Number.isFinite(idx) && idx >= 0 && label) colHeaders[idx] = label;
          }
        });
      }
      const parseIdxList = (v?: string) =>
        v
          ? v
              .split(',')
              .map((x) => parseInt(x.trim(), 10))
              .filter((n) => Number.isFinite(n) && n >= 0)
          : [];
      curTab = {
        id: attrs.id || `s${spec.tabs.length + 1}`,
        name: attrs.name || `工作表${spec.tabs.length + 1}`,
        cols,
        rows,
        colWidths,
        colHeaders: Object.keys(colHeaders).length > 0 ? colHeaders : undefined,
        freezeRow: attrs.freezerow === '1' || attrs.freezerow === 'true',
        freezeCol: attrs.freezecol === '1' || attrs.freezecol === 'true',
        hiddenRows: parseIdxList(attrs.hiddenrows),
        hiddenCols: parseIdxList(attrs.hiddencols),
        cells: {},
      };
      continue;
    }

    if (/^@end\s*$/i.test(tr)) {
      flushTab();
      continue;
    }

    if (/^@cell\s+/i.test(tr) && curTab) {
      const pipeIdx = tr.indexOf('|');
      const head = (pipeIdx >= 0 ? tr.slice(5, pipeIdx) : tr.slice(5)).trim();
      const body = pipeIdx >= 0 ? tr.slice(pipeIdx + 1).trimStart() : '';
      const parts = head.split(/\s+/).filter(Boolean);
      if (parts.length === 0) continue;
      const addr = parts[0].toUpperCase();
      const parsedAddr = parseCellAddr(addr);
      if (!parsedAddr) continue;
      curTab.cols = Math.max(curTab.cols, parsedAddr.col + 1);
      curTab.rows = Math.max(curTab.rows, parsedAddr.row + 1);
      const cell: SheetCell = { raw: body.replace(/\\n/g, '\n') };
      for (let i = 1; i < parts.length; i += 1) {
        const tok = parts[i];
        const eq = tok.indexOf('=');
        const k = (eq >= 0 ? tok.slice(0, eq) : tok).toLowerCase();
        const v = eq >= 0 ? tok.slice(eq + 1).replace(/^["']|["']$/g, '') : '1';
        if (k === 'b' || k === 'bold') cell.bold = v === '1' || v === 'true';
        else if (k === 'i' || k === 'italic') cell.italic = v === '1' || v === 'true';
        else if (k === 'align' && (v === 'left' || v === 'center' || v === 'right')) cell.align = v;
        else if (k === 'fg' && RE_SAFE_HEX.test(v)) cell.fg = v;
        else if (k === 'bg' && RE_SAFE_HEX.test(v)) cell.bg = v;
        else if (k === 'fmt' && ['general', 'number', 'currency', 'percent'].includes(v)) cell.numFmt = v as SheetNumberFormat;
        else if (k === 'cs') {
          const n = parseInt(v, 10);
          if (Number.isFinite(n) && n > 1 && n <= 30) cell.colSpan = n;
        } else if (k === 'rs') {
          const n = parseInt(v, 10);
          if (Number.isFinite(n) && n > 1 && n <= 100) cell.rowSpan = n;
        } else if (k === 'note') {
          try {
            cell.note = decodeURIComponent(v);
          } catch {
            cell.note = v;
          }
        }
      }
      curTab.cells[addr] = cell;
    }
  }
  flushTab();

  if (spec.tabs.length === 0) {
    if (!sawHeader && norm.trim()) {
      return { spec: createEmptySheetDoc(), error: '表格文档缺少 @sheet 或 @tab 指令头，请遵循 .sheet.md 格式规范' };
    }
    spec.tabs = createEmptySheetDoc(spec.title).tabs;
  }
  if (!spec.activeTabId || !spec.tabs.some((t) => t.id === spec.activeTabId)) {
    spec.activeTabId = spec.tabs[0].id;
  }
  return { spec };
}

export function serializeSheetDoc(spec: SheetDocSpec): string {
  const lines: string[] = [
    `@sheet title="${escapeAttr(spec.title || '数据表格')}" active="${escapeAttr(spec.activeTabId || spec.tabs[0]?.id || 's1')}"`,
  ];
  for (const tab of spec.tabs) {
    const cwArr: number[] = [];
    let maxCW = -1;
    for (const k of Object.keys(tab.colWidths)) {
      const idx = Number(k);
      if (Number.isFinite(idx) && idx > maxCW) maxCW = idx;
    }
    for (let c = 0; c <= maxCW; c += 1) {
      cwArr.push(Math.round(tab.colWidths[c] || 110));
    }
    const cwAttr = cwArr.length > 0 ? ` colWidths="${cwArr.join(',')}"` : '';
    const hdrEntries = Object.entries(tab.colHeaders || {}).filter(([, v]) => String(v || '').trim());
    const chAttr = hdrEntries.length > 0 ? ` colHeaders="${hdrEntries.map(([k, v]) => `${k}:${encodeURIComponent(String(v).trim())}`).join(',')}"` : '';
    const frAttr = tab.freezeRow ? ' freezeRow=1' : '';
    const fcAttr = tab.freezeCol ? ' freezeCol=1' : '';
    const hrAttr = tab.hiddenRows && tab.hiddenRows.length > 0 ? ` hiddenRows="${tab.hiddenRows.join(',')}"` : '';
    const hcAttr = tab.hiddenCols && tab.hiddenCols.length > 0 ? ` hiddenCols="${tab.hiddenCols.join(',')}"` : '';
    lines.push('');
    lines.push(`@tab id="${escapeAttr(tab.id)}" name="${escapeAttr(tab.name)}" cols="${tab.cols}" rows="${tab.rows}"${cwAttr}${chAttr}${frAttr}${fcAttr}${hrAttr}${hcAttr}`);
    const entries = Object.entries(tab.cells).filter(([, c]) => c && (c.raw !== '' || c.bold || c.italic || c.align || c.fg || c.bg || c.numFmt || c.note || (c.colSpan && c.colSpan > 1) || (c.rowSpan && c.rowSpan > 1)));
    entries.sort(([a], [b]) => {
      const pa = parseCellAddr(a);
      const pb = parseCellAddr(b);
      if (!pa || !pb) return a.localeCompare(b);
      if (pa.row !== pb.row) return pa.row - pb.row;
      return pa.col - pb.col;
    });
    for (const [addr, c] of entries) {
      const attrs: string[] = [];
      if (c.bold) attrs.push('b=1');
      if (c.italic) attrs.push('i=1');
      if (c.align) attrs.push(`align=${c.align}`);
      if (c.fg && RE_SAFE_HEX.test(c.fg)) attrs.push(`fg="${c.fg}"`);
      if (c.bg && RE_SAFE_HEX.test(c.bg)) attrs.push(`bg="${c.bg}"`);
      if (c.numFmt && c.numFmt !== 'general') attrs.push(`fmt=${c.numFmt}`);
      if (c.colSpan && c.colSpan > 1) attrs.push(`cs=${c.colSpan}`);
      if (c.rowSpan && c.rowSpan > 1) attrs.push(`rs=${c.rowSpan}`);
      if (c.note?.trim()) attrs.push(`note="${encodeURIComponent(c.note.trim())}"`);
      const attrStr = attrs.length ? ' ' + attrs.join(' ') : '';
      lines.push(`@cell ${addr}${attrStr} | ${String(c.raw || '').replace(/\r?\n/g, '\\n')}`);
    }
    lines.push('@end');
  }
  return lines.join('\n') + '\n';
}

// --- Safe recursive-descent formula evaluator (no eval / new Function) ---

type EvalVal = number | string;

function toNum(v: EvalVal): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const cleaned = String(v || '').replace(/,/g, '').trim();
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function tokenizeFormula(expr: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '"') {
      let s = '"';
      i += 1;
      while (i < expr.length && expr[i] !== '"') {
        s += expr[i++];
      }
      if (expr[i] === '"') i += 1;
      tokens.push(s + '"');
      continue;
    }
    if (i + 1 < expr.length && ['<>', '<=', '>='].includes(expr.slice(i, i + 2))) {
      tokens.push(expr.slice(i, i + 2));
      i += 2;
      continue;
    }
    if ('+-*/^(),:=<>'.includes(ch)) {
      tokens.push(ch);
      i += 1;
      continue;
    }
    let word = '';
    while (i < expr.length && /[A-Za-z0-9_.$]/.test(expr[i])) {
      word += expr[i++];
    }
    if (word) tokens.push(word);
    else i += 1;
  }
  return tokens;
}

export function evaluateSheetCell(
  tab: SheetTab,
  addr: string,
  visiting = new Set<string>(),
): string {
  const key = addr.toUpperCase();
  const cell = tab.cells[key];
  const raw = cell?.raw ?? '';
  if (!raw.startsWith('=')) return raw;
  if (visiting.has(key)) return '#CIRC!';
  const nextVisit = new Set(visiting);
  nextVisit.add(key);

  const tokens = tokenizeFormula(raw.slice(1));
  let pos = 0;
  const peek = () => tokens[pos] || '';
  const consume = () => tokens[pos++] || '';

  const expandArgValues = (argToken: string, restColon?: string): EvalVal[] => {
    if (restColon) {
      const a = parseCellAddr(argToken);
      const b = parseCellAddr(restColon);
      if (!a || !b) return [];
      const r0 = Math.min(a.row, b.row);
      const r1 = Math.max(a.row, b.row);
      const c0 = Math.min(a.col, b.col);
      const c1 = Math.max(a.col, b.col);
      const vals: EvalVal[] = [];
      for (let r = r0; r <= r1; r += 1) {
        for (let c = c0; c <= c1; c += 1) {
          const ev = evaluateSheetCell(tab, makeCellAddr(c, r), nextVisit);
          if (ev !== '') vals.push(ev);
        }
      }
      return vals;
    }
    return [argToken];
  };

  const parseComparison = (): EvalVal => {
    let left = parseAddSub();
    while (['=', '<>', '<', '>', '<=', '>='].includes(peek())) {
      const op = consume();
      const right = parseAddSub();
      const ln = toNum(left);
      const rn = toNum(right);
      const bothNum = left !== '' && right !== '' && !Number.isNaN(Number(left)) && !Number.isNaN(Number(right));
      if (op === '=') left = (bothNum ? ln === rn : String(left) === String(right)) ? 1 : 0;
      else if (op === '<>') left = (bothNum ? ln !== rn : String(left) !== String(right)) ? 1 : 0;
      else if (op === '<') left = ln < rn ? 1 : 0;
      else if (op === '>') left = ln > rn ? 1 : 0;
      else if (op === '<=') left = ln <= rn ? 1 : 0;
      else if (op === '>=') left = ln >= rn ? 1 : 0;
    }
    return left;
  };

  const parseAddSub = (): EvalVal => {
    let left = parseMulDiv();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseMulDiv();
      left = op === '+' ? toNum(left) + toNum(right) : toNum(left) - toNum(right);
    }
    return left;
  };

  const parseMulDiv = (): EvalVal => {
    let left = parsePow();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parsePow();
      if (op === '*') left = toNum(left) * toNum(right);
      else {
        const d = toNum(right);
        if (d === 0) throw new Error('#DIV/0!');
        left = toNum(left) / d;
      }
    }
    return left;
  };

  const parsePow = (): EvalVal => {
    let left = parseUnary();
    while (peek() === '^') {
      consume();
      const right = parseUnary();
      left = Math.pow(toNum(left), toNum(right));
    }
    return left;
  };

  const parseUnary = (): EvalVal => {
    if (peek() === '-') {
      consume();
      return -toNum(parseUnary());
    }
    if (peek() === '+') {
      consume();
      return toNum(parseUnary());
    }
    return parsePrimary();
  };

  const parseRangeAwareArg = (): EvalVal[] => {
    if (/^\$?[A-Za-z]+\$?\d+$/.test(peek()) && tokens[pos + 1] === ':' && /^\$?[A-Za-z]+\$?\d+$/.test(tokens[pos + 2] || '')) {
      const startTok = consume();
      consume(); // ':'
      const endTok = consume();
      return expandArgValues(startTok, endTok);
    }
    return [parseComparison()];
  };

  const parsePrimary = (): EvalVal => {
    const tok = peek();
    if (!tok) return 0;
    if (tok === '(') {
      consume();
      const val = parseComparison();
      if (peek() === ')') consume();
      return val;
    }
    if (tok.startsWith('"') && tok.endsWith('"')) {
      consume();
      return tok.slice(1, -1);
    }
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(tok) && tokens[pos + 1] === '(') {
      const fn = consume().toUpperCase();
      consume(); // '('
      const flatArgs: EvalVal[] = [];
      const rawArgs: EvalVal[][] = [];
      if (peek() !== ')') {
        while (pos < tokens.length) {
          const arg = parseRangeAwareArg();
          rawArgs.push(arg);
          flatArgs.push(...arg);
          if (peek() === ',') consume();
          else break;
        }
      }
      if (peek() === ')') consume();
      const nums = flatArgs.map((v) => Number(String(v).replace(/,/g, ''))).filter((n) => Number.isFinite(n));
      switch (fn) {
        case 'SUM':
          return nums.reduce((a, b) => a + b, 0);
        case 'AVERAGE':
        case 'AVG':
          return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
        case 'MEDIAN': {
          if (!nums.length) return 0;
          const sorted = [...nums].sort((a, b) => a - b);
          const mid = Math.floor(sorted.length / 2);
          return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
        }
        case 'STDEV': {
          if (nums.length < 2) return 0;
          const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
          const variance = nums.reduce((s, x) => s + (x - mean) * (x - mean), 0) / (nums.length - 1);
          return Math.sqrt(variance);
        }
        case 'MIN':
          return nums.length ? Math.min(...nums) : 0;
        case 'MAX':
          return nums.length ? Math.max(...nums) : 0;
        case 'COUNT':
          return nums.length;
        case 'ABS':
          return Math.abs(toNum(rawArgs[0]?.[0] ?? 0));
        case 'SQRT': {
          const x = toNum(rawArgs[0]?.[0] ?? 0);
          if (x < 0) throw new Error('#NUM!');
          return Math.sqrt(x);
        }
        case 'POWER':
          return Math.pow(toNum(rawArgs[0]?.[0] ?? 0), toNum(rawArgs[1]?.[0] ?? 1));
        case 'ROUND': {
          const x = toNum(rawArgs[0]?.[0] ?? 0);
          const d = Math.max(0, Math.min(8, Math.round(toNum(rawArgs[1]?.[0] ?? 0))));
          const f = Math.pow(10, d);
          return Math.round(x * f) / f;
        }
        case 'IF': {
          const cond = toNum(rawArgs[0]?.[0] ?? 0) !== 0;
          return cond ? (rawArgs[1]?.[0] ?? '') : (rawArgs[2]?.[0] ?? '');
        }
        case 'UPPER':
          return String(rawArgs[0]?.[0] ?? '').toUpperCase();
        case 'LOWER':
          return String(rawArgs[0]?.[0] ?? '').toLowerCase();
        case 'LEN':
          return String(rawArgs[0]?.[0] ?? '').length;
        case 'CONCAT':
          return flatArgs.map((v) => String(v ?? '')).join('');
        case 'TODAY':
          return getChinaDateISO();
        default:
          throw new Error('#NAME?');
      }
    }
    if (/^\$?[A-Za-z]+\$?\d+$/.test(tok)) {
      const refTok = consume();
      const p = parseCellAddr(refTok);
      if (!p) return 0;
      const ev = evaluateSheetCell(tab, makeCellAddr(p.col, p.row), nextVisit);
      if (ev.startsWith('#')) throw new Error(ev);
      const num = Number(ev.replace(/,/g, ''));
      return ev !== '' && Number.isFinite(num) ? num : ev;
    }
    consume();
    const n = Number(tok);
    return Number.isFinite(n) ? n : tok;
  };

  try {
    const res = parseComparison();
    if (typeof res === 'number') {
      if (!Number.isFinite(res)) return '#NUM!';
      return String(Math.round(res * 1e6) / 1e6);
    }
    return String(res);
  } catch (e: any) {
    const msg = String(e?.message || '#ERR!');
    return msg.startsWith('#') ? msg : '#ERR!';
  }
}

export function sheetTabToCSV(tab: SheetTab): string {
  const esc = (v: string) => {
    if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
    return v;
  };
  const lines: string[] = [];
  for (let r = 0; r < tab.rows; r += 1) {
    const rowVals: string[] = [];
    let hasAny = false;
    for (let c = 0; c < tab.cols; c += 1) {
      const ev = evaluateSheetCell(tab, makeCellAddr(c, r));
      if (ev !== '') hasAny = true;
      rowVals.push(esc(ev));
    }
    if (hasAny || r < 5) lines.push(rowVals.join(','));
  }
  return lines.join('\r\n');
}

export function parseCSVRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQ = false;
  const s = csv.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (inQ) {
      if (ch === '"' && s[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') inQ = false;
      else cur += ch;
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ',') {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i += 1;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur !== '' || row.length > 0) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

export function formatSheetDisplayValue(val: string, fmt?: SheetNumberFormat): string {
  if (!fmt || fmt === 'general' || !val || val.startsWith('#')) return val;
  const num = Number(String(val).replace(/,/g, ''));
  if (!Number.isFinite(num)) return val;
  if (fmt === 'number') {
    return num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (fmt === 'currency') {
    return `¥${num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (fmt === 'percent') {
    return `${(num * 100).toFixed(2)}%`;
  }
  return val;
}

export function insertRowInTab(tab: SheetTab, atRow: number): SheetTab {
  const nextCells: Record<string, SheetCell> = {};
  for (const [addr, cell] of Object.entries(tab.cells)) {
    const p = parseCellAddr(addr);
    if (!p) continue;
    const nr = p.row >= atRow ? p.row + 1 : p.row;
    nextCells[makeCellAddr(p.col, nr)] = { ...cell };
  }
  return { ...tab, rows: Math.min(500, tab.rows + 1), cells: nextCells };
}

export function deleteRowInTab(tab: SheetTab, atRow: number): SheetTab {
  if (tab.rows <= 2) return tab;
  const nextCells: Record<string, SheetCell> = {};
  for (const [addr, cell] of Object.entries(tab.cells)) {
    const p = parseCellAddr(addr);
    if (!p || p.row === atRow) continue;
    const nr = p.row > atRow ? p.row - 1 : p.row;
    nextCells[makeCellAddr(p.col, nr)] = { ...cell };
  }
  return { ...tab, rows: tab.rows - 1, cells: nextCells };
}

export function insertColInTab(tab: SheetTab, atCol: number): SheetTab {
  const nextCells: Record<string, SheetCell> = {};
  for (const [addr, cell] of Object.entries(tab.cells)) {
    const p = parseCellAddr(addr);
    if (!p) continue;
    const nc = p.col >= atCol ? p.col + 1 : p.col;
    nextCells[makeCellAddr(nc, p.row)] = { ...cell };
  }
  const nextHeaders: Record<number, string> = {};
  for (const [k, v] of Object.entries(tab.colHeaders || {})) {
    const idx = Number(k);
    nextHeaders[idx >= atCol ? idx + 1 : idx] = v;
  }
  return { ...tab, cols: Math.min(40, tab.cols + 1), colHeaders: nextHeaders, cells: nextCells };
}

export function deleteColInTab(tab: SheetTab, atCol: number): SheetTab {
  if (tab.cols <= 2) return tab;
  const nextCells: Record<string, SheetCell> = {};
  for (const [addr, cell] of Object.entries(tab.cells)) {
    const p = parseCellAddr(addr);
    if (!p || p.col === atCol) continue;
    const nc = p.col > atCol ? p.col - 1 : p.col;
    nextCells[makeCellAddr(nc, p.row)] = { ...cell };
  }
  const nextHeaders: Record<number, string> = {};
  for (const [k, v] of Object.entries(tab.colHeaders || {})) {
    const idx = Number(k);
    if (idx === atCol) continue;
    nextHeaders[idx > atCol ? idx - 1 : idx] = v;
  }
  return { ...tab, cols: tab.cols - 1, colHeaders: nextHeaders, cells: nextCells };
}

export function sheetDocToMarkdownPreview(raw: string): string {
  const { spec } = parseSheetDoc(raw);
  const parts: string[] = [];
  for (const tab of spec.tabs) {
    if (spec.tabs.length > 1) parts.push(`### ${tab.name}\n`);
    let maxR = 0;
    let maxC = 0;
    for (const addr of Object.keys(tab.cells)) {
      const p = parseCellAddr(addr);
      if (!p) continue;
      if (tab.cells[addr]?.raw !== '') {
        if (p.row > maxR) maxR = p.row;
        if (p.col > maxC) maxC = p.col;
      }
    }
    const cols = Math.max(1, maxC + 1);
    const header = Array.from({ length: cols }, (_, c) => evaluateSheetCell(tab, makeCellAddr(c, 0)).replace(/\|/g, '\\|') || ' ');
    parts.push(`| ${header.join(' | ')} |`);
    parts.push(`| ${Array.from({ length: cols }, () => '---').join(' | ')} |`);
    for (let r = 1; r <= maxR; r += 1) {
      const vals = Array.from({ length: cols }, (_, c) => evaluateSheetCell(tab, makeCellAddr(c, r)).replace(/\|/g, '\\|'));
      parts.push(`| ${vals.join(' | ')} |`);
    }
    parts.push('');
  }
  return parts.join('\n');
}
