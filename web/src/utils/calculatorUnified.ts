import type { MathJsInstance } from 'mathjs';
import nerdamer from 'nerdamer';

export type AngleUnit = 'rad' | 'deg' | 'grad';
export type UnitMode = 'common' | 'si' | 'raw';

export interface CalcStep {
  title: string;
  latex: string;
}

export interface CalcSettings {
  angleUnit: AngleUnit;
  showZhLabels: boolean;
  showSteps: boolean;
  bigNumberMode: boolean;
  precisionDigits: number;
  unitMode: UnitMode;
  preferExactLatex: boolean;
  autoPlotPreview: boolean;
}

export const DEFAULT_CALC_SETTINGS: CalcSettings = {
  angleUnit: 'rad',
  showZhLabels: false,
  showSteps: false,
  bigNumberMode: true,
  precisionDigits: 32,
  unitMode: 'common',
  preferExactLatex: true,
  autoPlotPreview: true,
};

export interface CalcPlotHint {
  engine: string;
  code: string;
  title: string;
}

export interface CalcEvalOutput {
  result: string;
  latex: string;
  numeric?: string;
  unit?: string;
  engine: string;
  steps?: CalcStep[];
  plotHint?: CalcPlotHint;
}

export const ANGLE_ZH_LABELS: Record<AngleUnit, string> = {
  rad: '弧度',
  deg: '角度',
  grad: '百分度',
};

export const SCI_ZH_LABELS: Record<string, string> = {
  '^': '幂次',
  'sqrt(': '开方',
  'pi': '圆周率',
  'e': '自然常数',
  'sin(': '正弦',
  'cos(': '余弦',
  'tan(': '正切',
  'ln(': '自然对数',
  'log10(': '常用对数',
  '!': '阶乘',
  'abs(': '绝对值',
  'factorial(': '阶乘',
  'ans': '上轮结果',
  'i': '虚数单位',
  '%': '百分比/余',
  '->': '换算单位',
};

export interface OperatorSymbolDef {
  id: string;
  sym: string;
  zh: string;
  insert: string;
  hint: string;
}

export const CAS_OPERATORS: OperatorSymbolDef[] = [
  { id: 'diff', sym: 'd/dx', zh: '求导', insert: 'diff(x^2 * sin(x), x)', hint: 'diff(f, x [, order, point])' },
  { id: 'int', sym: '∫', zh: '不定积分', insert: 'integrate(x^2 * sin(x), x)', hint: 'integrate(f, x)' },
  { id: 'defint', sym: '∫ₐᵇ', zh: '定积分', insert: 'integrate(sin(x), x, 0, pi)', hint: 'integrate(f, x, a, b)' },
  { id: 'limit', sym: 'lim', zh: '极限', insert: 'limit(sin(x)/x, x, 0)', hint: 'limit(f, x, point [, +-|+|-])' },
  { id: 'sum', sym: '∑', zh: '求和', insert: 'sum(k^2, k, 1, 10)', hint: 'sum(expr, var, lower, upper)' },
  { id: 'prod', sym: '∏', zh: '连乘', insert: 'prod(k, k, 1, 6)', hint: 'prod(expr, var, lower, upper)' },
  { id: 'taylor', sym: 'Taylor', zh: '泰勒展开', insert: 'taylor(exp(x), x, 0, 5)', hint: 'taylor(f, x, point, order)' },
  { id: 'solve', sym: 'solve', zh: '解方程', insert: 'solve(x^2 - 5*x + 6 = 0, x)', hint: 'solve(eq, x)' },
  { id: 'ode', sym: 'ODE', zh: '微分方程', insert: "dsolve(y''(x) + 4*y(x) = cos(2*x), y(x))", hint: 'dsolve(eq, y(x))' },
  { id: 'laplace', sym: 'ℒ', zh: '拉普拉斯', insert: 'laplace(t * exp(-2*t), t)', hint: 'laplace(f, t)' },
  { id: 'ilaplace', sym: 'ℒ⁻¹', zh: '逆拉氏', insert: 'inv_laplace(1/(s + 2)^2, s)', hint: 'inv_laplace(F, s)' },
  { id: 'simplify', sym: 'simp', zh: '化简', insert: 'simplify((x^2 - 1)/(x - 1))', hint: 'simplify(expr)' },
  { id: 'factor', sym: 'fact', zh: '因式分解', insert: 'factor(x^3 - 1)', hint: 'factor(expr)' },
  { id: 'apart', sym: 'apart', zh: '部分分式', insert: 'apart(1/(x^2 - 1), x)', hint: 'apart(expr, x)' },
];

export const MATRIX_OPERATORS: OperatorSymbolDef[] = [
  { id: 'det', sym: 'det', zh: '行列式', insert: 'det([[4,1,0],[1,4,1],[0,1,4]])', hint: 'det(A)' },
  { id: 'inv', sym: 'A⁻¹', zh: '逆矩阵', insert: 'inv([[4,1],[1,4]])', hint: 'inv(A)' },
  { id: 'transpose', sym: 'Aᵀ', zh: '转置', insert: 'transpose([[1,2,3],[4,5,6]])', hint: 'transpose(A)' },
  { id: 'rank', sym: 'rank', zh: '秩', insert: 'rank([[1,2,3],[2,4,6]])', hint: 'rank(A)' },
  { id: 'trace', sym: 'tr', zh: '迹', insert: 'trace([[4,1,0],[1,4,1],[0,1,4]])', hint: 'trace(A)' },
  { id: 'rref', sym: 'rref', zh: '行最简', insert: 'rref([[1,2,3],[2,4,6]])', hint: 'rref(A)' },
  { id: 'eigen', sym: 'eig', zh: '特征值', insert: 'eigen([[4,1],[1,4]])', hint: 'eigen(A)' },
  { id: 'lu', sym: 'LU', zh: 'LU分解', insert: 'lu([[4,1],[1,4]])', hint: 'lu(A)' },
  { id: 'qr', sym: 'QR', zh: 'QR分解', insert: 'qr([[4,1],[1,4]])', hint: 'qr(A)' },
  { id: 'linsolve', sym: 'Ax=b', zh: '解线性组', insert: 'linsolve([[2,1],[1,3]], [[5],[10]])', hint: 'linsolve(A, b)' },
];

export const CODATA_CONSTANTS = [
  { sym: 'c', nameZh: '真空光速', nameEn: 'Speed of light', value: '299792458', unit: 'm/s', mathExpr: '(299792458 m/s)' },
  { sym: 'h', nameZh: '普朗克常数', nameEn: 'Planck constant', value: '6.62607015e-34', unit: 'J*s', mathExpr: '(6.62607015e-34 J*s)' },
  { sym: 'hbar', nameZh: '约化普朗克常数', nameEn: 'Reduced Planck', value: '1.054571817e-34', unit: 'J*s', mathExpr: '(1.054571817e-34 J*s)' },
  { sym: 'G', nameZh: '万有引力常数', nameEn: 'Gravitational constant', value: '6.67430e-11', unit: 'm^3/(kg*s^2)', mathExpr: '(6.67430e-11 m^3/(kg*s^2))' },
  { sym: 'N_A', nameZh: '阿伏伽德罗常数', nameEn: 'Avogadro constant', value: '6.02214076e23', unit: 'mol^-1', mathExpr: '(6.02214076e23 / mol)' },
  { sym: 'k_B', nameZh: '玻尔兹曼常数', nameEn: 'Boltzmann constant', value: '1.380649e-23', unit: 'J/K', mathExpr: '(1.380649e-23 J/K)' },
  { sym: 'R', nameZh: '摩尔气体常数', nameEn: 'Gas constant', value: '8.314462618', unit: 'J/(mol*K)', mathExpr: '(8.314462618 J/(mol*K))' },
  { sym: 'e_q', nameZh: '元电荷', nameEn: 'Elementary charge', value: '1.602176634e-19', unit: 'C', mathExpr: '(1.602176634e-19 C)' },
  { sym: 'm_e', nameZh: '电子静质量', nameEn: 'Electron mass', value: '9.1093837015e-31', unit: 'kg', mathExpr: '(9.1093837015e-31 kg)' },
  { sym: 'm_p', nameZh: '质子静质量', nameEn: 'Proton mass', value: '1.67262192369e-27', unit: 'kg', mathExpr: '(1.67262192369e-27 kg)' },
  { sym: 'g_0', nameZh: '标准重力加速度', nameEn: 'Standard gravity', value: '9.80665', unit: 'm/s^2', mathExpr: '(9.80665 m/s^2)' },
  { sym: 'eps_0', nameZh: '真空介电常数', nameEn: 'Vacuum permittivity', value: '8.8541878128e-12', unit: 'F/m', mathExpr: '(8.8541878128e-12 F/m)' },
  { sym: 'mu_0', nameZh: '真空磁导率', nameEn: 'Vacuum permeability', value: '1.25663706212e-6', unit: 'N/A^2', mathExpr: '(1.25663706212e-6 N/A^2)' },
  { sym: 'phi', nameZh: '黄金比例', nameEn: 'Golden ratio', value: '1.618033988749895', unit: '', mathExpr: '1.6180339887498948482' },
];

export const UNIT_GROUPS: Record<string, { labelZh: string; labelEn: string; units: string[] }> = {
  length: { labelZh: '长度', labelEn: 'Length', units: ['m', 'km', 'cm', 'mm', 'um', 'nm', 'inch', 'ft', 'yard', 'mile'] },
  mass: { labelZh: '质量', labelEn: 'Mass', units: ['kg', 'g', 'mg', 'tonne', 'lb', 'oz'] },
  time: { labelZh: '时间', labelEn: 'Time', units: ['s', 'ms', 'us', 'min', 'hour', 'day', 'week'] },
  speed: { labelZh: '速度', labelEn: 'Speed', units: ['m/s', 'km/h', 'mph', 'knot'] },
  temp: { labelZh: '温度', labelEn: 'Temperature', units: ['degC', 'degF', 'K'] },
  energy: { labelZh: '能量 / 功', labelEn: 'Energy', units: ['J', 'kJ', 'MJ', 'cal', 'kcal', 'Wh', 'kWh', 'eV', 'MeV'] },
  power: { labelZh: '功率', labelEn: 'Power', units: ['W', 'kW', 'MW', 'hp'] },
  pressure: { labelZh: '压强', labelEn: 'Pressure', units: ['Pa', 'kPa', 'MPa', 'bar', 'atm', 'psi', 'mmHg'] },
  force: { labelZh: '力', labelEn: 'Force', units: ['N', 'kN', 'lbf', 'dyn'] },
  data: { labelZh: '存储 / 进制', labelEn: 'Data / Base', units: ['bit', 'byte', 'KB', 'MB', 'GB', 'TB', 'hex', 'bin', 'oct', 'dec'] },
};

const KNOWN_UNIT_TOKENS = new Set<string>([
  ...Object.values(UNIT_GROUPS).flatMap((g) => g.units),
  'meter', 'sec', 'minute', 'mi', 'lbm', 'liter', 'L', 'mL', 'Hz', 'kHz', 'MHz', 'GHz', 'V', 'mV', 'kV', 'A', 'mA', 'ohm', 'F', 'C', 'mol', 'keV', 'GeV', 'kB', 'deg', 'rad', 'grad',
]);

export function splitTopLevelArgs(inner: string): string[] {
  const args: string[] = [];
  let dp = 0;
  let db = 0;
  let dc = 0;
  let start = 0;
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (ch === '(') dp += 1;
    else if (ch === ')') dp = Math.max(0, dp - 1);
    else if (ch === '[') db += 1;
    else if (ch === ']') db = Math.max(0, db - 1);
    else if (ch === '{') dc += 1;
    else if (ch === '}') dc = Math.max(0, dc - 1);
    else if (ch === ',' && dp === 0 && db === 0 && dc === 0) {
      args.push(inner.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = inner.slice(start).trim();
  if (tail || args.length > 0) args.push(tail);
  return args;
}

export function splitTopLevelStatements(raw: string): string[] {
  const out: string[] = [];
  let dp = 0;
  let db = 0;
  let start = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '(') dp += 1;
    else if (ch === ')') dp = Math.max(0, dp - 1);
    else if (ch === '[') db += 1;
    else if (ch === ']') db = Math.max(0, db - 1);
    else if ((ch === ';' || ch === '\n') && dp === 0 && db === 0) {
      const seg = raw.slice(start, i).trim();
      if (seg) out.push(seg);
      start = i + 1;
    }
  }
  const tail = raw.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

export function matchOuterCall(expr: string): { fn: string; args: string[] } | null {
  const s = expr.trim();
  const m = s.match(/^([A-Za-z_][A-Za-z0-9_]*)\(/);
  if (!m) return null;
  const openIdx = s.indexOf('(');
  let depth = 0;
  for (let i = openIdx; i < s.length; i += 1) {
    if (s[i] === '(') depth += 1;
    else if (s[i] === ')') {
      depth -= 1;
      if (depth === 0) {
        if (i === s.length - 1) {
          return { fn: m[1], args: splitTopLevelArgs(s.slice(openIdx + 1, -1)) };
        }
        return null;
      }
    }
  }
  return null;
}

export function matrixToLatex(mat: (number | string)[][]): string {
  const rows = mat.map((row) => row.map((v) => String(v)).join(' & '));
  return `\\begin{bmatrix} ${rows.join(' \\\\ ')} \\end{bmatrix}`;
}

export function computeLocalMatrixRrefAndRank(mat: number[][]): {
  rref: number[][];
  rank: number;
  pivots: number[];
  steps: CalcStep[];
} {
  const rows = mat.length;
  const cols = mat[0]?.length || 0;
  const work = mat.map((r) => r.map((v) => (Math.abs(v) < 1e-12 ? 0 : Number(v))));
  const steps: CalcStep[] = [{ title: '初始矩阵 A', latex: `A = ${matrixToLatex(work)}` }];
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < cols && r < rows; c += 1) {
    let pivotRow = r;
    let maxAbs = Math.abs(work[r][c]);
    for (let i = r + 1; i < rows; i += 1) {
      if (Math.abs(work[i][c]) > maxAbs) {
        maxAbs = Math.abs(work[i][c]);
        pivotRow = i;
      }
    }
    if (maxAbs < 1e-10) continue;
    if (pivotRow !== r) {
      const tmp = work[r];
      work[r] = work[pivotRow];
      work[pivotRow] = tmp;
      steps.push({ title: `交换第 ${r + 1} 行与第 ${pivotRow + 1} 行`, latex: matrixToLatex(work) });
    }
    const pv = work[r][c];
    if (Math.abs(pv - 1) > 1e-10) {
      for (let j = c; j < cols; j += 1) {
        work[r][j] = Math.abs(work[r][j] / pv) < 1e-12 ? 0 : Number((work[r][j] / pv).toFixed(8));
      }
      steps.push({ title: `第 ${r + 1} 行归一化`, latex: matrixToLatex(work) });
    }
    let eliminated = false;
    for (let i = 0; i < rows; i += 1) {
      if (i === r) continue;
      const factor = work[i][c];
      if (Math.abs(factor) < 1e-12) continue;
      for (let j = c; j < cols; j += 1) {
        const nextVal = work[i][j] - factor * work[r][j];
        work[i][j] = Math.abs(nextVal) < 1e-12 ? 0 : Number(nextVal.toFixed(8));
      }
      eliminated = true;
    }
    if (eliminated) {
      steps.push({ title: `以第 ${r + 1} 行主元消去第 ${c + 1} 列`, latex: matrixToLatex(work) });
    }
    pivots.push(c);
    r += 1;
  }
  return { rref: work, rank: pivots.length, pivots, steps };
}

export function inferPlotHintFromExpr(rawExpr: string): CalcPlotHint | undefined {
  let s = (rawExpr || '').trim();
  if (!s || s.length > 200) return undefined;
  if (s.includes('->')) s = s.split('->')[0].trim();
  const call = matchOuterCall(s);
  if (call) {
    const fl = call.fn.toLowerCase();
    if (['diff', 'integrate', 'int', 'limit', 'lim', 'taylor', 'simplify', 'factor', 'expand', 'apart'].includes(fl)) {
      s = call.args[0] || s;
    } else if (fl === 'det' || fl === 'inv' || fl === 'rank' || fl === 'trace' || fl === 'rref' || fl === 'eigen' || fl === 'linreg' || fl === 'stats' || fl === 'fv' || fl === 'emi' || fl === 'pv') {
      return undefined;
    }
  }
  const body = s.includes('=') && !s.includes('==') ? s.split('=').slice(1).join('=').trim() : s;
  if (!body || body.includes('[')) return undefined;
  const hasX = /\bx\b/.test(body);
  const hasY = /\by\b/.test(body);
  const exprNorm = body.replace(/\*\*/g, '^');
  if (hasX && hasY) {
    return {
      engine: 'plot3d',
      title: `z = ${exprNorm}`,
      code: JSON.stringify({ kind: '3d', title: `z = ${exprNorm}`, expr: exprNorm, xlim: [-4, 4], ylim: [-4, 4] }, null, 2),
    };
  }
  if (hasX) {
    return {
      engine: 'mathplot',
      title: `y = ${exprNorm}`,
      code: JSON.stringify({ title: `y = ${exprNorm}`, caption: `y = ${exprNorm}`, xDomain: [-8, 8], grid: true, data: [{ fn: exprNorm, color: '#0284c7' }] }, null, 2),
    };
  }
  return undefined;
}

function parseVectorArg(raw: string, mathEngine: MathJsInstance): number[] {
  const s = (raw || '').trim().replace(/^\[|\]$/g, '');
  if (!s) return [];
  return s
    .split(/[\s,;]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => Number(mathEngine.evaluate(x)));
}

function parseMatrixArg(raw: string, mathEngine: MathJsInstance): number[][] {
  const s = (raw || '').trim();
  try {
    const parsed = JSON.parse(s);
    if (Array.isArray(parsed) && Array.isArray(parsed[0])) {
      return parsed.map((r: any[]) => r.map((v) => (typeof v === 'number' ? v : Number(mathEngine.evaluate(String(v))))));
    }
  } catch {}
  // Permissive parser for [[1/2, pi], [0, 4]]
  const inner = s.replace(/^\[/, '').replace(/\]$/, '').trim();
  const rows: number[][] = [];
  let dp = 0; let start = -1;
  for (let i = 0; i < inner.length; i += 1) {
    if (inner[i] === '[') {
      if (dp === 0) start = i + 1;
      dp += 1;
    } else if (inner[i] === ']') {
      dp -= 1;
      if (dp === 0 && start >= 0) {
        const rowItems = splitTopLevelArgs(inner.slice(start, i)).map((c) => Number(mathEngine.evaluate(c || '0')));
        rows.push(rowItems);
        start = -1;
      }
    }
  }
  return rows;
}

function tryMatrixLiteralLatex(s: string): string | null {
  const t = s.trim();
  if (!t.startsWith('[[')) return null;
  try {
    const parsed = JSON.parse(t);
    if (Array.isArray(parsed) && Array.isArray(parsed[0])) {
      return matrixToLatex(parsed);
    }
  } catch {}
  return null;
}

function subExprToLatex(raw: string, mathEngine?: MathJsInstance): string {
  const s = raw.trim();
  if (!s) return '';
  const mLtx = tryMatrixLiteralLatex(s);
  if (mLtx) return mLtx;

  if (s.includes('->')) {
    const idx = s.lastIndexOf('->');
    const lhs = subExprToLatex(s.slice(0, idx), mathEngine);
    const rhs = s.slice(idx + 2).trim();
    return `${lhs} \\;\\longrightarrow\\; \\mathrm{${rhs}}`;
  }

  const call = matchOuterCall(s);
  if (call) {
    const fl = call.fn.toLowerCase();
    const args = call.args;
    const f0 = subExprToLatex(args[0] || '', mathEngine);
    const v1 = (args[1] || 'x').trim();
    if (fl === 'diff') {
      const ord = args[2] && /^\d+$/.test(args[2]) ? Number(args[2]) : 1;
      const dSym = ord > 1 ? `\\frac{d^{${ord}}}{d${v1}^{${ord}}}` : `\\frac{d}{d${v1}}`;
      const base = `${dSym}\\left(${f0}\\right)`;
      return args[3] ? `\\left.${base}\\right|_{${v1}=${subExprToLatex(args[3], mathEngine)}}` : base;
    }
    if (fl === 'integrate' || fl === 'int') {
      if (args.length >= 4 && args[2] && args[3]) {
        return `\\int_{${subExprToLatex(args[2], mathEngine)}}^{${subExprToLatex(args[3], mathEngine)}} ${f0}\\,d${v1}`;
      }
      return `\\int ${f0}\\,d${v1}`;
    }
    if (fl === 'limit' || fl === 'lim') {
      const pt = subExprToLatex(args[2] || '0', mathEngine);
      const dir = args[3] === '+' ? '^+' : args[3] === '-' ? '^-' : '';
      return `\\lim_{${v1} \\to ${pt}${dir}} ${f0}`;
    }
    if (fl === 'sum') {
      return `\\sum_{${v1}=${subExprToLatex(args[2] || '1', mathEngine)}}^{${subExprToLatex(args[3] || 'n', mathEngine)}} ${f0}`;
    }
    if (fl === 'prod') {
      return `\\prod_{${v1}=${subExprToLatex(args[2] || '1', mathEngine)}}^{${subExprToLatex(args[3] || 'n', mathEngine)}} ${f0}`;
    }
    if (fl === 'taylor') {
      return `\\operatorname{Taylor}_{${v1}=${subExprToLatex(args[2] || '0', mathEngine)}}^{(${args[3] || '5'})}\\left(${f0}\\right)`;
    }
    if (fl === 'solve') return `\\operatorname{Solve}_{${v1 || 'x'}}\\left(${f0}\\right)`;
    if (fl === 'dsolve' || fl === 'ode') return `\\operatorname{ODE}\\left(${f0}\\right)`;
    if (fl === 'laplace') return `\\mathcal{L}\\left\\{${f0}\\right\\}(s)`;
    if (fl === 'inv_laplace' || fl === 'ilaplace') return `\\mathcal{L}^{-1}\\left\\{${f0}\\right\\}(t)`;
    if (fl === 'det') return `\\det\\left(${f0}\\right)`;
    if (fl === 'inv') return `\\left(${f0}\\right)^{-1}`;
    if (fl === 'transpose' || fl === 't') return `\\left(${f0}\\right)^{\\mathsf{T}}`;
    if (fl === 'rank') return `\\operatorname{rank}\\left(${f0}\\right)`;
    if (fl === 'trace' || fl === 'tr') return `\\operatorname{tr}\\left(${f0}\\right)`;
    if (fl === 'rref') return `\\operatorname{rref}\\left(${f0}\\right)`;
    if (fl === 'eigen' || fl === 'eig') return `\\operatorname{eig}\\left(${f0}\\right)`;
    if (fl === 'lu') return `\\operatorname{LU}\\left(${f0}\\right)`;
    if (fl === 'qr') return `\\operatorname{QR}\\left(${f0}\\right)`;
    if (fl === 'linsolve') return `\\operatorname{Solve}\\left(${f0} x = ${subExprToLatex(args[1] || '', mathEngine)}\\right)`;
    if (fl === 'linreg') return `\\operatorname{LinReg}\\left(X=${f0},\\; Y=${subExprToLatex(args[1] || '', mathEngine)}\\right)`;
    if (fl === 'fv') return `\\operatorname{FV}\\left(P=${args[0]},\\, r=${args[1]},\\, t=${args[2]}\\right)`;
    if (fl === 'emi') return `\\operatorname{EMI}\\left(P=${args[0]},\\, r=${args[1]},\\, t=${args[2]}\\right)`;
    if (fl === 'pv') return `\\operatorname{PV}\\left(FV=${args[0]},\\, r=${args[1]},\\, t=${args[2]}\\right)`;
  }

  // Try math.js algebraic AST -> TeX for crisp fractions, roots, powers, constants
  if (mathEngine) {
    try {
      const cleaned = s
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/−/g, '-')
        .replace(/π/g, 'pi')
        .replace(/\boo\b/g, 'Infinity')
        .replace(/\bln\(/g, 'log(')
        .replace(/\bkm\/h\b/g, 'km / h');
      const node = mathEngine.parse(cleaned);
      let tex = node.toTex({ parenthesis: 'keep' });
      tex = tex
        .replace(/\\mathrm\{eps\\_0\}/g, '\\varepsilon_0')
        .replace(/\\mathrm\{mu\\_0\}/g, '\\mu_0')
        .replace(/\\mathrm\{hbar\}/g, '\\hbar')
        .replace(/\\mathrm\{N\\_A\}/g, 'N_A')
        .replace(/\\mathrm\{k\\_B\}/g, 'k_B')
        .replace(/\\mathrm\{m\\_e\}/g, 'm_e')
        .replace(/\\mathrm\{m\\_p\}/g, 'm_p')
        .replace(/\\mathrm\{g\\_0\}/g, 'g_0')
        .replace(/\\mathrm\{e\\_q\}/g, 'e_q')
        .replace(/\blog\(/g, '\\ln(');
      return tex;
    } catch {}
  }

  return s
    .replace(/\*/g, ' \\cdot ')
    .replace(/\bpi\b|π/g, '\\pi ')
    .replace(/\bhbar\b/g, '\\hbar ')
    .replace(/\beps_0\b/g, '\\varepsilon_0 ')
    .replace(/\bmu_0\b/g, '\\mu_0 ')
    .replace(/sqrt\(([^()]+)\)/g, '\\sqrt{$1}')
    .replace(/->/g, '\\to ');
}

export function expressionToLatex(rawExpr: string, mathEngine?: MathJsInstance, targetUnit?: string): string {
  const s = (rawExpr || '').trim();
  if (!s) return '';
  const stmts = splitTopLevelStatements(s);
  const parts = stmts.map((seg) => {
    if (seg.includes('=') && !seg.includes('==') && !matchOuterCall(seg)) {
      const idx = seg.indexOf('=');
      return `${subExprToLatex(seg.slice(0, idx), mathEngine)} = ${subExprToLatex(seg.slice(idx + 1), mathEngine)}`;
    }
    return subExprToLatex(seg, mathEngine);
  });
  let joined = parts.join(' \\\\ ');
  if (targetUnit && !s.includes('->')) {
    joined += ` \\;\\longrightarrow\\; \\mathrm{${targetUnit.trim()}}`;
  }
  return joined;
}

function normalizeUnitsAndConstantsForMathjs(
  raw: string,
  userDefinedVars: Set<string>,
  preserveSymbolic = false,
): { normalized: string; usedConstants: typeof CODATA_CONSTANTS; hasUnits: boolean } {
  let text = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/(\d+(?:\.\d+)?)\s*%(?!\s*\d)/g, '($1 * 0.01)')
    .replace(/\bkm\/h\b/gi, 'km/hour')
    .replace(/\bmph\b/gi, 'mi/hour')
    .replace(/\bKB\b/g, 'kB')
    .replace(/\bcal\b/g, '(4.184 J)')
    .replace(/\bkcal\b/g, '(4184 J)')
    .replace(/\bMeV\b/g, '(1.602176634e-13 J)')
    .replace(/\bkeV\b/g, '(1.602176634e-16 J)')
    .replace(/\bGeV\b/g, '(1.602176634e-10 J)')
    .replace(/\beV\b/g, '(1.602176634e-19 J)')
    .replace(/(\d+(?:\.\d+)?)\s*\bh\b/g, '$1 hour')
    .replace(/(\d+(?:\.\d+)?)\s*\bmin\b/g, '$1 minute');

  const usedConstants: typeof CODATA_CONSTANTS = [];
  if (!preserveSymbolic) {
    for (const c of CODATA_CONSTANTS) {
      if (userDefinedVars.has(c.sym)) continue;
      // Avoid replacing `h` inside unit phrases like `100 km/h` (already handled) or `m_e` sub-matches
      const re = new RegExp(`(?<![A-Za-z0-9_.])${c.sym}(?![A-Za-z0-9_])`, 'g');
      if (re.test(text)) {
        usedConstants.push(c);
        text = text.replace(re, c.mathExpr);
      }
    }
  }

  const tokens = text.match(/\b[A-Za-z_][A-Za-z0-9_]*\b/g) || [];
  const hasUnits = tokens.some((tk) => KNOWN_UNIT_TOKENS.has(tk)) || usedConstants.some((c) => Boolean(c.unit));
  return { normalized: text, usedConstants, hasUnits };
}

function chooseCommonUnitForMathjs(unitVal: any, mathEngine: MathJsInstance, unitMode: UnitMode): string | null {
  if (unitMode === 'raw') return null;
  if (unitMode === 'si') {
    try {
      const si = unitVal.toSI();
      return mathEngine.format(si, { precision: 12 });
    } catch {
      return null;
    }
  }
  const candGroups = [
    ['km', 'm', 'cm', 'mm', 'um', 'nm'],
    ['tonne', 'kg', 'g', 'mg'],
    ['hour', 'minute', 's', 'ms'],
    ['km/hour', 'm/s'],
    ['kWh', 'MJ', 'kJ', 'J', 'eV'],
    ['MW', 'kW', 'W'],
    ['MPa', 'kPa', 'Pa'],
    ['kN', 'N', 'mN'],
    ['TB', 'GB', 'MB', 'kB', 'byte', 'bit'],
  ];
  for (const grp of candGroups) {
    for (const target of grp) {
      try {
        const converted = unitVal.to(target);
        const num = Math.abs(Number(converted.toNumber(target)));
        if (Number.isFinite(num) && num >= 0.1 && num < 10000) {
          return mathEngine.format(converted, { precision: 10 });
        }
      } catch {}
    }
    // fallback first convertible unit in matched dimension
    for (const target of grp) {
      try {
        const converted = unitVal.to(target);
        return mathEngine.format(converted, { precision: 10 });
      } catch {}
    }
  }
  return null;
}

function formatBaseNOutput(intVal: bigint, radixTarget: string, showSteps: boolean): CalcEvalOutput {
  const neg = intVal < 0n;
  const absV = neg ? -intVal : intVal;
  const prefix = neg ? '-' : '';
  const rad = radixTarget.toLowerCase();
  let result = '';
  let latex = '';
  if (rad === 'hex') {
    const body = absV.toString(16).toUpperCase();
    result = `${prefix}0x${body}`;
    latex = `${intVal.toString(10)}_{10} = ${prefix}\\texttt{${body}}_{16}`;
  } else if (rad === 'bin') {
    const body = absV.toString(2);
    result = `${prefix}0b${body}`;
    latex = `${intVal.toString(10)}_{10} = ${prefix}\\texttt{${body}}_{2}`;
  } else if (rad === 'oct') {
    const body = absV.toString(8);
    result = `${prefix}0o${body}`;
    latex = `${intVal.toString(10)}_{10} = ${prefix}\\texttt{${body}}_{8}`;
  } else {
    result = intVal.toString(10);
    latex = result;
  }
  const steps: CalcStep[] = showSteps
    ? [
        { title: '计算十进制整数值', latex: `n = ${intVal.toString(10)}` },
        { title: `转换为目标进制 (${rad.toUpperCase()})`, latex },
      ]
    : [];
  return { result, latex, numeric: intVal.toString(10), engine: 'local-base', steps: showSteps ? steps : undefined };
}

export function evaluateUnifiedLocally(
  rawExpr: string,
  mathEngine: MathJsInstance,
  settings: CalcSettings,
  targetUnitOverride: string,
  scopeIn: Record<string, any> = {},
): { output: CalcEvalOutput; nextScope: Record<string, any> } {
  let expr = (rawExpr || '').trim();
  let targetUnit = (targetUnitOverride || '').trim();
  if (!targetUnit && expr.includes('->')) {
    const idx = expr.lastIndexOf('->');
    const tail = expr.slice(idx + 2).trim();
    if (tail) {
      expr = expr.slice(0, idx).trim();
      targetUnit = tail;
    }
  } else if (!targetUnit) {
    const mIn = expr.match(/^(.*?)\s+\bin\s+([A-Za-z0-9_/*^\-]+)\s*$/);
    if (mIn && (['hex', 'bin', 'oct', 'dec'].includes(mIn[2].toLowerCase()) || KNOWN_UNIT_TOKENS.has(mIn[2]) || mIn[2].includes('/'))) {
      expr = mIn[1].trim();
      targetUnit = mIn[2].trim();
    }
  }

  const nextScope: Record<string, any> = {
    ...scopeIn,
    ans: scopeIn.ans ?? 0,
    oo: Infinity,
    inf: Infinity,
    phi: (1 + Math.sqrt(5)) / 2,
    E: Math.E,
    ln: (v: any) => mathEngine.log(v),
    cbrt: (v: any) => mathEngine.cbrt(v),
    log2: (v: any) => mathEngine.log(v, 2),
    ceiling: (v: any) => mathEngine.ceil(v),
    Abs: (v: any) => mathEngine.abs(v),
    nCr: (n: number, r: number) => mathEngine.combinations(n, r),
    nPr: (n: number, r: number) => mathEngine.permutations(n, r),
    binomial: (n: number, r: number) => mathEngine.combinations(n, r),
  };
  if (settings.angleUnit !== 'rad') {
    const factor = settings.angleUnit === 'deg' ? Math.PI / 180 : Math.PI / 200;
    const inv = settings.angleUnit === 'deg' ? 180 / Math.PI : 200 / Math.PI;
    nextScope.sin = (x: number) => Math.sin(Number(x) * factor);
    nextScope.cos = (x: number) => Math.cos(Number(x) * factor);
    nextScope.tan = (x: number) => Math.tan(Number(x) * factor);
    nextScope.cot = (x: number) => 1 / Math.tan(Number(x) * factor);
    nextScope.sec = (x: number) => 1 / Math.cos(Number(x) * factor);
    nextScope.csc = (x: number) => 1 / Math.sin(Number(x) * factor);
    nextScope.asin = (x: number) => Math.asin(Number(x)) * inv;
    nextScope.acos = (x: number) => Math.acos(Number(x)) * inv;
    nextScope.atan = (x: number) => Math.atan(Number(x)) * inv;
  }

  const outer = matchOuterCall(expr);
  if (outer) {
    const fl = outer.fn.toLowerCase();
    const args = outer.args;

    // 1. Matrix calls locally
    if (['det', 'inv', 'transpose', 't', 'rank', 'trace', 'tr', 'rref', 'eigen', 'eig', 'linsolve'].includes(fl)) {
      const matA = parseMatrixArg(args[0], mathEngine);
      const matB = args[1] && args[1].trim().startsWith('[') ? parseMatrixArg(args[1], mathEngine) : null;
      const aLtx = matrixToLatex(matA);
      const steps: CalcStep[] = settings.showSteps ? [{ title: '解析输入矩阵 A', latex: `A = ${aLtx}` }] : [];
      if (fl === 'det') {
        const d = mathEngine.det(matA);
        const ds = mathEngine.format(d, { precision: 10 });
        if (settings.showSteps) steps.push({ title: '计算方阵行列式', latex: `\\det(A) = ${ds}` });
        return { output: { result: ds, latex: `\\det(A) = ${ds}`, engine: 'mathjs-matrix', steps: settings.showSteps ? steps : undefined }, nextScope };
      }
      if (fl === 'inv') {
        const invM = mathEngine.inv(matA) as number[][];
        const ltx = matrixToLatex(invM.map((r) => r.map((v) => Number(Number(v).toFixed(8)))));
        if (settings.showSteps) steps.push({ title: '求得逆矩阵 A⁻¹', latex: `A^{-1} = ${ltx}` });
        return { output: { result: mathEngine.format(invM, { precision: 8 }), latex: `A^{-1} = ${ltx}`, engine: 'mathjs-matrix', steps: settings.showSteps ? steps : undefined }, nextScope };
      }
      if (fl === 'transpose' || fl === 't') {
        const tm = mathEngine.transpose(matA) as number[][];
        const ltx = matrixToLatex(tm);
        if (settings.showSteps) steps.push({ title: '矩阵行列互换转置', latex: `A^{\\mathsf{T}} = ${ltx}` });
        return { output: { result: mathEngine.format(tm, { precision: 8 }), latex: `A^{\\mathsf{T}} = ${ltx}`, engine: 'mathjs-matrix', steps: settings.showSteps ? steps : undefined }, nextScope };
      }
      if (fl === 'trace' || fl === 'tr') {
        const trVal = mathEngine.trace(matA);
        const trStr = mathEngine.format(trVal, { precision: 10 });
        if (settings.showSteps) {
          const diag = matA.map((r, idx) => r[idx] ?? 0).join(' + ');
          steps.push({ title: '对角线元素求和', latex: `\\operatorname{tr}(A) = ${diag} = ${trStr}` });
        }
        return { output: { result: trStr, latex: `\\operatorname{tr}(A) = ${trStr}`, engine: 'mathjs-matrix', steps: settings.showSteps ? steps : undefined }, nextScope };
      }
      if (fl === 'rank' || fl === 'rref') {
        const rr = computeLocalMatrixRrefAndRank(matA);
        if (fl === 'rank') {
          const allSteps = [...rr.steps, { title: `非零主元列数为 ${rr.rank}`, latex: `\\operatorname{rank}(A) = ${rr.rank}` }];
          return { output: { result: String(rr.rank), latex: `\\operatorname{rank}(A) = ${rr.rank}`, engine: 'local-gaussian', steps: settings.showSteps ? allSteps : undefined }, nextScope };
        }
        const rLtx = matrixToLatex(rr.rref);
        return { output: { result: `${JSON.stringify(rr.rref)} (pivots=${JSON.stringify(rr.pivots)})`, latex: `\\operatorname{rref}(A) = ${rLtx}`, engine: 'local-gaussian', steps: settings.showSteps ? rr.steps : undefined }, nextScope };
      }
      if (fl === 'eigen' || fl === 'eig') {
        const eig = mathEngine.eigs(matA);
        const vals = mathEngine.format(eig.values, { precision: 8 });
        if (settings.showSteps) steps.push({ title: '数值特征值求解', latex: `\\lambda = ${vals}` });
        return { output: { result: vals, latex: `\\lambda \\in \\{${vals}\\}`, engine: 'mathjs-matrix', steps: settings.showSteps ? steps : undefined }, nextScope };
      }
      if (fl === 'linsolve' && matB) {
        const vecB = matB.map((r) => [r[0] ?? 0]);
        const sol = mathEngine.lusolve(matA, vecB) as number[][];
        const ltx = matrixToLatex(sol.map((r) => [Number(Number(r[0]).toFixed(8))]));
        if (settings.showSteps) steps.push({ title: 'LU 分解求解 Ax = b', latex: `x = ${ltx}` });
        return { output: { result: mathEngine.format(sol, { precision: 8 }), latex: `x = ${ltx}`, engine: 'mathjs-matrix', steps: settings.showSteps ? steps : undefined }, nextScope };
      }
    }

    // 2. Stats & Regression locally
    if (['mean', 'median', 'std', 'var', 'stats', 'linreg'].includes(fl)) {
      const xs = parseVectorArg(args[0], mathEngine);
      const ys = args[1] && args[1].trim().startsWith('[') ? parseVectorArg(args[1], mathEngine) : [];
      const n = xs.length;
      const sum = xs.reduce((a, b) => a + b, 0);
      const mean = sum / n;
      const median = Number(mathEngine.median(xs));
      const stdSample = n > 1 ? Number(mathEngine.std(xs, 'unbiased')) : 0;
      const steps: CalcStep[] = settings.showSteps
        ? [{ title: '计算均值与样本标准差', latex: `\\bar{x} = \\frac{${sum.toFixed(6)}}{${n}} = ${mean.toFixed(6)},\\quad s = ${stdSample.toFixed(6)}` }]
        : [];
      if (ys.length === n && n >= 2) {
        const meanY = ys.reduce((a, b) => a + b, 0) / n;
        let sxx = 0; let sxy = 0; let syy = 0;
        for (let i = 0; i < n; i += 1) {
          sxx += (xs[i] - mean) ** 2;
          sxy += (xs[i] - mean) * (ys[i] - meanY);
          syy += (ys[i] - meanY) ** 2;
        }
        const slope = sxx > 0 ? sxy / sxx : 0;
        const intercept = meanY - slope * mean;
        const r = sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
        const r2 = r * r;
        const eq = `y = ${slope.toFixed(5)}x ${intercept >= 0 ? '+' : '-'} ${Math.abs(intercept).toFixed(5)}`;
        const ltx = `\\hat{y} = ${slope.toFixed(5)}x ${intercept >= 0 ? '+' : '-'} ${Math.abs(intercept).toFixed(5)},\\quad R^2 = ${r2.toFixed(4)}`;
        if (settings.showSteps) {
          steps.push({ title: '最小二乘法求回归斜率与截距', latex: `b = \\frac{S_{xy}}{S_{xx}} = ${slope.toFixed(6)},\\quad a = \\bar{y} - b\\bar{x} = ${intercept.toFixed(6)}` });
          steps.push({ title: '拟合直线方程与决定系数', latex: ltx });
        }
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const pad = (maxX - minX) * 0.15 || 2;
        return {
          output: {
            result: `${eq} (R²=${r2.toFixed(4)})`,
            latex: ltx,
            engine: 'local-stats',
            steps: settings.showSteps ? steps : undefined,
            plotHint: {
              engine: 'mathplot',
              title: eq,
              code: JSON.stringify({
                title: eq,
                caption: `线性回归 ${eq} (R² = ${r2.toFixed(4)})`,
                xDomain: [Number((minX - pad).toFixed(2)), Number((maxX + pad).toFixed(2))],
                grid: true,
                data: [{ fn: `${slope.toFixed(6)}*x + (${intercept.toFixed(6)})`, color: '#0284c7' }],
                points: xs.map((xv, i) => ({ x: xv, y: ys[i], color: '#ef4444' })),
              }, null, 2),
            },
          },
          nextScope,
        };
      }
      const statVal = fl === 'mean' ? mean : fl === 'median' ? median : fl === 'std' ? stdSample : fl === 'var' ? stdSample ** 2 : mean;
      const ltx = fl === 'stats'
        ? `\\bar{x} = ${mean.toFixed(6)},\\; \\mathrm{Med} = ${median.toFixed(6)},\\; s = ${stdSample.toFixed(6)},\\; n = ${n}`
        : `\\operatorname{${fl}}(X) = ${Number(statVal.toFixed(8))}`;
      return {
        output: {
          result: fl === 'stats' ? `mean=${mean.toFixed(6)}, std=${stdSample.toFixed(6)}, n=${n}` : String(Number(statVal.toFixed(8))),
          latex: ltx,
          engine: 'local-stats',
          steps: settings.showSteps ? steps : undefined,
          plotHint: {
            engine: 'vega-lite',
            title: `统计分布 (n=${n})`,
            code: JSON.stringify({
              $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
              title: `数据分布 (n=${n}, mean=${mean.toFixed(4)})`,
              data: { values: xs.map((v, idx) => ({ index: idx + 1, value: v })) },
              mark: 'bar',
              encoding: { x: { field: 'index', type: 'ordinal', title: '序号' }, y: { field: 'value', type: 'quantitative', title: '数值' } },
            }, null, 2),
          },
        },
        nextScope,
      };
    }

    // 3. Finance locally
    if (['fv', 'emi', 'pv'].includes(fl) && args.length >= 3) {
      const P = Number(mathEngine.evaluate(args[0]));
      const rNorm = args[1].includes('%') ? Number(mathEngine.evaluate(args[1].replace(/%/g, ''))) / 100 : (() => {
        const rv = Number(mathEngine.evaluate(args[1]));
        return rv >= 1 ? rv / 100 : rv;
      })();
      const t = Number(mathEngine.evaluate(args[2]));
      const n = Math.max(1, args[3] ? Number(mathEngine.evaluate(args[3])) : 12);
      if (fl === 'fv') {
        const fv = P * Math.pow(1 + rNorm / n, n * t);
        const ltx = `FV = ${P.toFixed(2)}\\left(1 + \\frac{${rNorm.toFixed(4)}}{${n}}\\right)^{${n}\\times ${t}} = ${fv.toFixed(2)}`;
        return {
          output: {
            result: fv.toFixed(2),
            latex: ltx,
            engine: 'local-finance',
            steps: settings.showSteps
              ? [
                  { title: '代入复利终值公式 FV = P(1+r/n)^{nt}', latex: ltx },
                  { title: '累计利息收益', latex: `I = ${fv.toFixed(2)} - ${P.toFixed(2)} = ${(fv - P).toFixed(2)}` },
                ]
              : undefined,
          },
          nextScope,
        };
      }
      if (fl === 'pv') {
        const pv = P / Math.pow(1 + rNorm / n, n * t);
        const ltx = `PV = ${pv.toFixed(2)}`;
        return { output: { result: pv.toFixed(2), latex: ltx, engine: 'local-finance' }, nextScope };
      }
      const months = Math.max(1, Math.round(t * 12));
      const mr = rNorm / 12;
      const emi = mr > 0 ? (P * mr * Math.pow(1 + mr, months)) / (Math.pow(1 + mr, months) - 1) : P / months;
      const ltx = `\\mathrm{EMI} = ${emi.toFixed(2)},\\quad \\mathrm{Total} = ${(emi * months).toFixed(2)}`;
      return {
        output: {
          result: emi.toFixed(2),
          latex: ltx,
          engine: 'local-finance',
          steps: settings.showSteps
            ? [
                { title: '换算月利率与总期数', latex: `r_m = ${mr.toFixed(6)},\\quad N = ${months}` },
                { title: '代入等额本息公式', latex: ltx },
              ]
            : undefined,
        },
        nextScope,
      };
    }

    // 4. Base-N functions
    if (['hex', 'bin', 'oct', 'dec'].includes(fl) && args.length >= 1) {
      const v = mathEngine.evaluate(args[0], nextScope);
      const bi = BigInt(Math.round(Number(v)));
      return { output: formatBaseNOutput(bi, fl, settings.showSteps), nextScope };
    }

    // 5. Nerdamer Symbolic CAS fallback (diff, integrate, limit, taylor, solve, laplace, inv_laplace, factor, simplify, apart, trigsimp, sum, prod)
    if (['diff', 'integrate', 'int', 'limit', 'lim', 'taylor', 'solve', 'laplace', 'inv_laplace', 'ilaplace', 'factor', 'simplify', 'expand', 'apart', 'trigsimp', 'sum', 'prod'].includes(fl)) {
      const fArg = args[0] || '';
      const vName = (args[1] || (fl.includes('laplace') ? (fl === 'laplace' ? 't' : 's') : fl === 'sum' || fl === 'prod' ? 'k' : 'x')).trim();
      let ndRes: any;
      const steps: CalcStep[] = settings.showSteps
        ? [{ title: '解析符号表达式', latex: expressionToLatex(expr, mathEngine) }]
        : [];

      if (fl === 'diff') {
        const ord = args[2] && /^\d+$/.test(args[2]) ? Math.max(1, Number(args[2])) : 1;
        ndRes = nerdamer.diff(fArg, vName, ord);
      } else if (fl === 'integrate' || fl === 'int') {
        if (args[2] && args[3]) {
          ndRes = nerdamer(`defint(${fArg}, ${args[2]}, ${args[3]}, ${vName})`);
        } else {
          ndRes = nerdamer.integrate(fArg, vName);
        }
      } else if (fl === 'limit' || fl === 'lim') {
        ndRes = nerdamer(`limit(${fArg}, ${vName}, ${args[2] || '0'})`);
      } else if (fl === 'taylor') {
        ndRes = nerdamer(`taylor(${fArg}, ${vName}, ${args[2] || '0'}, ${args[3] || '5'})`);
      } else if (fl === 'solve') {
        ndRes = nerdamer.solve(fArg, vName);
      } else if (fl === 'laplace') {
        ndRes = nerdamer(`laplace(${fArg}, ${vName}, s)`);
      } else if (fl === 'inv_laplace' || fl === 'ilaplace') {
        ndRes = nerdamer(`ilt(${fArg}, s, ${vName})`);
      } else if (fl === 'factor') {
        ndRes = nerdamer.factor(fArg);
      } else if (fl === 'apart') {
        ndRes = nerdamer.partfrac(fArg, vName);
      } else if (fl === 'expand') {
        ndRes = nerdamer.expand(fArg);
      } else if (fl === 'sum') {
        ndRes = nerdamer(`sum(${fArg}, ${vName}, ${args[2] || '1'}, ${args[3] || '10'})`);
      } else if (fl === 'prod') {
        ndRes = nerdamer(`product(${fArg}, ${vName}, ${args[2] || '1'}, ${args[3] || '5'})`);
      } else {
        ndRes = nerdamer.simplify(fArg);
      }
      const resText = ndRes.text();
      let ltx = typeof ndRes.toTeX === 'function' ? ndRes.toTeX() : resText;
      if ((fl === 'integrate' || fl === 'int') && (!args[2] || !args[3])) {
        ltx = `${ltx} + C`;
      }
      if (settings.showSteps) {
        steps.push({ title: '应用本地符号 CAS 规则化简得出结果', latex: ltx });
      }
      return {
        output: {
          result: resText,
          latex: ltx,
          engine: 'nerdamer (local)',
          steps: settings.showSteps ? steps : undefined,
          plotHint: inferPlotHintFromExpr(fArg),
        },
        nextScope,
      };
    }
  }

  // 6. Standard arithmetic / multi-statement / units & constants evaluation via math.js
  const stmts = splitTopLevelStatements(expr);
  const userDefinedVars = new Set<string>(Object.keys(nextScope));
  const steps: CalcStep[] = [];
  let lastVal: any = undefined;
  let usedConstsSum: typeof CODATA_CONSTANTS = [];
  let detectedUnits = false;

  for (const st of stmts) {
    const assignMatch = st.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(?!=)\s*(.+)$/);
    if (assignMatch) userDefinedVars.add(assignMatch[1]);
    const prep = normalizeUnitsAndConstantsForMathjs(st, userDefinedVars);
    if (prep.hasUnits) detectedUnits = true;
    if (prep.usedConstants.length > 0) usedConstsSum = [...usedConstsSum, ...prep.usedConstants];
    lastVal = mathEngine.evaluate(prep.normalized, nextScope);
    if (settings.showSteps) {
      steps.push({
        title: assignMatch ? `赋值并计算变量 ${assignMatch[1]}` : '求值当前表达式',
        latex: `${subExprToLatex(st, mathEngine)} = ${mathEngine.format(lastVal, { precision: 12 })}`,
      });
    }
  }

  if (targetUnit && ['hex', 'bin', 'oct', 'dec'].includes(targetUnit.toLowerCase())) {
    const bi = BigInt(Math.round(Number(lastVal)));
    return { output: formatBaseNOutput(bi, targetUnit, settings.showSteps), nextScope };
  }

  // Unit target conversion locally
  if (targetUnit && lastVal && typeof lastVal === 'object' && typeof lastVal.to === 'function') {
    const normTarget = normalizeUnitsAndConstantsForMathjs(targetUnit, userDefinedVars, true).normalized;
    const converted = lastVal.to(normTarget);
    const outStr = mathEngine.format(converted, { precision: Math.min(settings.precisionDigits, 14) });
    if (settings.showSteps) {
      steps.push({ title: `转换至目标单位 (${targetUnit})`, latex: `${outStr.replace(/ /g, '\\,')}` });
    }
    return {
      output: {
        result: outStr,
        latex: outStr.replace(/ /g, '\\,'),
        numeric: outStr.split(' ')[0],
        unit: targetUnit,
        engine: 'mathjs-units',
        steps: settings.showSteps ? steps : undefined,
      },
      nextScope,
    };
  }

  // Auto-select common unit if result is a dimensional Unit
  if (lastVal && typeof lastVal === 'object' && typeof lastVal.toSI === 'function') {
    const commonFormatted = chooseCommonUnitForMathjs(lastVal, mathEngine, settings.unitMode);
    const outStr = commonFormatted || mathEngine.format(lastVal, { precision: Math.min(settings.precisionDigits, 12) });
    if (settings.showSteps && usedConstsSum.length > 0) {
      steps.unshift({
        title: '代入 CODATA 物理常数',
        latex: usedConstsSum.slice(0, 3).map((c) => `${c.sym} = ${c.value}\\,\\mathrm{${c.unit}}`).join(',\\; '),
      });
    }
    return {
      output: {
        result: outStr,
        latex: outStr.replace(/\s+/g, '\\,'),
        engine: detectedUnits ? 'mathjs-units' : 'mathjs',
        steps: settings.showSteps ? steps : undefined,
      },
      nextScope,
    };
  }

  const formatted = mathEngine.format(lastVal, { precision: Math.min(settings.precisionDigits, 24) });
  nextScope.ans = lastVal;
  let ltxOut = String(formatted);
  try {
    const lastLine = stmts[stmts.length - 1] || expr;
    const node = mathEngine.parse(lastLine.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi'));
    ltxOut = `${node.toTex()} = ${String(formatted)}`;
  } catch {}
  if (settings.showSteps) {
    if (settings.angleUnit !== 'rad' && /\b(?:sin|cos|tan|cot|sec|csc|asin|acos|atan)\b/.test(expr)) {
      steps.unshift({
        title: `按 ${settings.angleUnit.toUpperCase()} (${ANGLE_ZH_LABELS[settings.angleUnit]}) 角度制转换`,
        latex: `\\theta_{\\mathrm{rad}} = \\theta \\cdot \\frac{\\pi}{${settings.angleUnit === 'deg' ? 180 : 200}}`,
      });
    }
  }
  return {
    output: {
      result: String(formatted),
      latex: ltxOut,
      numeric: String(formatted),
      engine: 'mathjs',
      steps: settings.showSteps ? steps : undefined,
      plotHint: inferPlotHintFromExpr(stmts[stmts.length - 1] || expr),
    },
    nextScope,
  };
}
