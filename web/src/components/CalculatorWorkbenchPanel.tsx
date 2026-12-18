import React, { useEffect, useMemo, useState } from 'react';
import {
  all as mathAll,
  create as createMath,
  type MathJsInstance,
} from 'mathjs';
import nerdamer from 'nerdamer';
import {
  Binary,
  Calculator,
  Copy,
  Delete,
  DollarSign,
  Eraser,
  FunctionSquare,
  Grid3x3,
  LineChart,
  PenTool,
  PlusCircle,
  RefreshCw,
  Scale,
  Sigma,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import { IS_PORTABLE_EDITION, storagePrefix } from '../config/edition';
import { useI18n } from '../i18n';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { MarkdownLatexView } from './MarkdownLatexView';

interface Props {
  ownerKey?: string;
  theme: 'dark' | 'light';
  hasActiveDoc?: boolean;
  onInsertToDoc?: (markdown: string) => void;
  onSendToAssistant?: (prompt: string) => void;
  onPlotInDiagram?: (engine: string, code: string, title?: string) => void;
  prefill?: Record<string, any>;
}

type CalcMode = 'scientific' | 'symbolic' | 'matrix' | 'stats' | 'programmer' | 'units' | 'finance';

interface CalcHistoryEntry {
  id: string;
  mode: CalcMode;
  input: string;
  output: string;
  latex?: string;
  plotHint?: { engine: string; code: string; title: string };
  ts: string;
}

const CODATA_CONSTANTS = [
  { sym: 'c', nameZh: '真空光速', nameEn: 'Speed of light', expr: '299792458', unit: 'm/s' },
  { sym: 'h', nameZh: '普朗克常数', nameEn: 'Planck constant', expr: '6.62607015e-34', unit: 'J·s' },
  { sym: 'hbar', nameZh: '约化普朗克常数', nameEn: 'Reduced Planck', expr: '1.054571817e-34', unit: 'J·s' },
  { sym: 'G', nameZh: '万有引力常数', nameEn: 'Gravitational constant', expr: '6.67430e-11', unit: 'm³/(kg·s²)' },
  { sym: 'N_A', nameZh: '阿伏伽德罗常数', nameEn: 'Avogadro constant', expr: '6.02214076e23', unit: 'mol⁻¹' },
  { sym: 'k_B', nameZh: '玻尔兹曼常数', nameEn: 'Boltzmann constant', expr: '1.380649e-23', unit: 'J/K' },
  { sym: 'R', nameZh: '摩尔气体常数', nameEn: 'Gas constant', expr: '8.314462618', unit: 'J/(mol·K)' },
  { sym: 'e_q', nameZh: '元电荷', nameEn: 'Elementary charge', expr: '1.602176634e-19', unit: 'C' },
  { sym: 'm_e', nameZh: '电子静质量', nameEn: 'Electron mass', expr: '9.1093837015e-31', unit: 'kg' },
  { sym: 'm_p', nameZh: '质子静质量', nameEn: 'Proton mass', expr: '1.67262192369e-27', unit: 'kg' },
  { sym: 'g_0', nameZh: '标准重力加速度', nameEn: 'Standard gravity', expr: '9.80665', unit: 'm/s²' },
  { sym: 'eps_0', nameZh: '真空介电常数', nameEn: 'Vacuum permittivity', expr: '8.8541878128e-12', unit: 'F/m' },
];

const UNIT_GROUPS: Record<string, { labelZh: string; labelEn: string; units: string[] }> = {
  length: { labelZh: '长度', labelEn: 'Length', units: ['m', 'km', 'cm', 'mm', 'um', 'nm', 'inch', 'ft', 'yard', 'mile'] },
  mass: { labelZh: '质量', labelEn: 'Mass', units: ['kg', 'g', 'mg', 'tonne', 'lb', 'oz'] },
  time: { labelZh: '时间', labelEn: 'Time', units: ['s', 'ms', 'us', 'minute', 'hour', 'day', 'week'] },
  speed: { labelZh: '速度', labelEn: 'Speed', units: ['m/s', 'km/h', 'mph', 'knot'] },
  temp: { labelZh: '温度', labelEn: 'Temperature', units: ['degC', 'degF', 'K'] },
  energy: { labelZh: '能量 / 功', labelEn: 'Energy', units: ['J', 'kJ', 'cal', 'kcal', 'Wh', 'kWh', 'eV'] },
  power: { labelZh: '功率', labelEn: 'Power', units: ['W', 'kW', 'MW', 'hp'] },
  pressure: { labelZh: '压强', labelEn: 'Pressure', units: ['Pa', 'kPa', 'MPa', 'bar', 'atm', 'psi', 'mmHg'] },
  force: { labelZh: '力', labelEn: 'Force', units: ['N', 'kN', 'lbf', 'dyn'] },
  angle: { labelZh: '角度', labelEn: 'Angle', units: ['rad', 'deg', 'grad', 'cycle'] },
  data: { labelZh: '信息存储', labelEn: 'Data', units: ['bit', 'byte', 'KB', 'MB', 'GB', 'TB'] },
};

const SCI_ZH_LABELS: Record<string, string> = {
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
  '%': '取余',
};

const MATRIX_OP_ZH: Record<string, string> = {
  det: '行列式',
  inv: '逆矩阵',
  transpose: '转置',
  trace: '迹',
  rank: '秩',
  rref: '行最简形',
  eigen: '特征值',
  lu: 'LU分解',
  qr: 'QR分解',
  add: '矩阵加',
  sub: '矩阵减',
  mul: '矩阵乘',
  solve: '解方程组',
};

function computeLocalMatrixRrefAndRank(mat: number[][]): { rref: number[][]; rank: number; pivots: number[] } {
  const rows = mat.length;
  const cols = mat[0]?.length || 0;
  const work = mat.map((r) => r.map((v) => (Math.abs(v) < 1e-12 ? 0 : Number(v))));
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < cols && r < rows; c++) {
    let pivotRow = r;
    let maxAbs = Math.abs(work[r][c]);
    for (let i = r + 1; i < rows; i++) {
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
    }
    const pv = work[r][c];
    for (let j = c; j < cols; j++) {
      work[r][j] = Math.abs(work[r][j] / pv) < 1e-12 ? 0 : Number((work[r][j] / pv).toFixed(10));
    }
    for (let i = 0; i < rows; i++) {
      if (i === r) continue;
      const factor = work[i][c];
      if (Math.abs(factor) < 1e-12) continue;
      for (let j = c; j < cols; j++) {
        const nextVal = work[i][j] - factor * work[r][j];
        work[i][j] = Math.abs(nextVal) < 1e-12 ? 0 : Number(nextVal.toFixed(10));
      }
    }
    pivots.push(c);
    r += 1;
  }
  return { rref: work, rank: pivots.length, pivots };
}

function inferPlotHintFromExpr(rawExpr: string): { engine: string; code: string; title: string } | undefined {
  const s = (rawExpr || '').trim();
  if (!s || s.length > 180) return undefined;
  const body = s.includes('=') ? s.split('=').slice(1).join('=').trim() : s;
  if (!body) return undefined;
  const hasX = /\bx\b/.test(body);
  const hasY = /\by\b/.test(body);
  const exprNorm = body.replace(/\*\*/g, '^');
  if (hasX && hasY) {
    return {
      engine: 'plot3d',
      title: `z = ${exprNorm}`,
      code: JSON.stringify(
        {
          kind: '3d',
          title: `z = ${exprNorm}`,
          expr: exprNorm,
          xlim: [-4, 4],
          ylim: [-4, 4],
        },
        null,
        2,
      ),
    };
  }
  if (hasX) {
    return {
      engine: 'mathplot',
      title: `y = ${exprNorm}`,
      code: JSON.stringify(
        {
          title: `y = ${exprNorm}`,
          caption: `y = ${exprNorm}`,
          xDomain: [-8, 8],
          grid: true,
          data: [{ fn: exprNorm, color: '#0284c7' }],
        },
        null,
        2,
      ),
    };
  }
  return undefined;
}

export const CalculatorWorkbenchPanel: React.FC<Props> = ({
  ownerKey = 'guest',
  theme,
  hasActiveDoc = false,
  onInsertToDoc,
  onSendToAssistant,
  onPlotInDiagram,
  prefill,
}) => {
  const { tx, lang } = useI18n();
  const dialog = useDialog();

  const [mode, setMode] = useState<CalcMode>('scientific');
  const [angleUnit, setAngleUnit] = useState<'rad' | 'deg' | 'grad'>('rad');
  const [bigNumberMode, setBigNumberMode] = useState<boolean>(true);
  const [precisionDigits, setPrecisionDigits] = useState<number>(32);
  const [showZhLabels, setShowZhLabels] = useState<boolean>(false);

  // Math.js instance configured cleanly per precision settings
  const mathEngine: MathJsInstance = useMemo(
    () =>
      createMath(mathAll, {
        number: bigNumberMode ? 'BigNumber' : 'number',
        precision: precisionDigits,
      }),
    [bigNumberMode, precisionDigits],
  );

  // History persisted locally
  const histKey = storagePrefix(`logos_calc_history_v1_${ownerKey}`);
  const [history, setHistory] = useState<CalcHistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(histKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const pushHistory = (entry: Omit<CalcHistoryEntry, 'id' | 'ts'>) => {
    const full: CalcHistoryEntry = {
      ...entry,
      id: `ch_${Date.now().toString(36)}`,
      ts: new Date().toLocaleTimeString(),
    };
    setHistory((prev) => {
      const next = [full, ...prev].slice(0, 60);
      try {
        localStorage.setItem(histKey, JSON.stringify(next));
      } catch {}
      return next;
    });
    return full;
  };

  // --- Mode 1: Scientific Evaluator ---
  const [sciExpr, setSciExpr] = useState('sin(pi/4)^2 + sqrt(169) / log10(1000)');
  const [sciResult, setSciResult] = useState('');
  const [sciLatex, setSciLatex] = useState('');
  const [sciErr, setSciErr] = useState('');
  const [sciMemory, setSciMemory] = useState('0');
  const [sciScope, setSciScope] = useState<Record<string, any>>({});
  const [inlinePlot, setInlinePlot] = useState<{ engine: string; code: string; title: string } | null>(null);

  useEffect(() => {
    if (prefill?.expr) {
      setSciExpr(String(prefill.expr));
    }
  }, [prefill?.expr]);

  const evalScientific = (overrideExpr?: string) => {
    const input = (overrideExpr ?? sciExpr).trim();
    if (!input) return;
    setSciErr('');
    try {
      const scope: Record<string, any> = {
        ...sciScope,
        ans: sciScope.ans ?? 0,
        ln: (v: any) => mathEngine.log(v),
      };
      if (angleUnit !== 'rad') {
        const factor = angleUnit === 'deg' ? Math.PI / 180 : Math.PI / 200;
        const inv = angleUnit === 'deg' ? 180 / Math.PI : 200 / Math.PI;
        scope.sin = (x: number) => Math.sin(Number(x) * factor);
        scope.cos = (x: number) => Math.cos(Number(x) * factor);
        scope.tan = (x: number) => Math.tan(Number(x) * factor);
        scope.asin = (x: number) => Math.asin(Number(x)) * inv;
        scope.acos = (x: number) => Math.acos(Number(x)) * inv;
        scope.atan = (x: number) => Math.atan(Number(x)) * inv;
      }

      const normInput = input.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi');
      const lines = normInput.split(/\n|;/).map((s) => s.trim()).filter(Boolean);
      let lastVal: any = undefined;
      for (const ln of lines) {
        lastVal = mathEngine.evaluate(ln, scope);
      }
      const formatted = mathEngine.format(lastVal, { precision: Math.min(precisionDigits, 24) });
      let texStr = '';
      try {
        const node = mathEngine.parse(lines[lines.length - 1]);
        texStr = `${node.toTex()} = ${String(formatted)}`;
      } catch {
        texStr = String(formatted);
      }
      scope.ans = lastVal;
      setSciScope(scope);
      setSciResult(String(formatted));
      setSciLatex(texStr);
      const pHint = inferPlotHintFromExpr(lines[lines.length - 1]);
      setInlinePlot(pHint || null);
      pushHistory({
        mode: 'scientific',
        input,
        output: String(formatted),
        latex: texStr,
        plotHint: pHint,
      });
    } catch (e: any) {
      const lastLine = input.split(/\n|;/).map((s) => s.trim()).filter(Boolean).pop() || '';
      const pHint = inferPlotHintFromExpr(lastLine);
      if (pHint) {
        setInlinePlot(pHint);
        setSciResult(pHint.title);
        setSciLatex('');
        setSciErr('');
        return;
      }
      setSciErr(e?.message || tx('表达式计算失败', 'Evaluation failed'));
    }
  };

  // --- Mode 2: Symbolic CAS (nerdamer offline + optional SymPy worker) ---
  const [casOp, setCasOp] = useState<'diff' | 'integrate' | 'limit' | 'solve' | 'ode' | 'taylor' | 'laplace' | 'inv_laplace' | 'factor' | 'simplify' | 'apart'>('integrate');
  const [casExpr, setCasExpr] = useState('x^2 * sin(x)');
  const [casVar, setCasVar] = useState('x');
  const [casPoint, setCasPoint] = useState('0');
  const [casLower, setCasLower] = useState('');
  const [casUpper, setCasUpper] = useState('');
  const [casOrder, setCasOrder] = useState('4');
  const [casBusy, setCasBusy] = useState(false);
  const [casOut, setCasOut] = useState<{ result: string; numeric?: string; latex?: string; plotHint?: { engine: string; code: string; title: string }; engine?: string } | null>(null);
  const [casErr, setCasErr] = useState('');

  const runSymbolicCAS = async () => {
    setCasErr('');
    setCasBusy(true);
    try {
      const exprNorm = casExpr.trim();
      const vName = casVar.trim() || 'x';

      // Use SymPy server worker first when online & non-portable, OR for ODE/apart/definite-limits where SymPy excels
      let usedServer = false;
      if (!IS_PORTABLE_EDITION) {
        try {
          const srvRes = await api.evaluateCalculator({
            op: casOp,
            expr: exprNorm,
            variable: vName,
            point: casPoint.trim(),
            lower: casLower.trim(),
            upper: casUpper.trim(),
            order: parseInt(casOrder, 10) || 1,
            precision: precisionDigits,
          });
          if (srvRes?.result !== undefined) {
            const pHint = srvRes.plot_hint || inferPlotHintFromExpr(exprNorm);
            setCasOut({
              result: String(srvRes.result),
              numeric: srvRes.numeric ? String(srvRes.numeric) : undefined,
              latex: srvRes.latex ? String(srvRes.latex) : undefined,
              plotHint: pHint,
              engine: srvRes.engine || 'sympy',
            });
            pushHistory({
              mode: 'symbolic',
              input: `[${casOp}] ${exprNorm}`,
              output: String(srvRes.result),
              latex: srvRes.latex ? String(srvRes.latex) : undefined,
              plotHint: pHint,
            });
            usedServer = true;
          }
        } catch {
          // Graceful fallback directly to local open-source nerdamer JS CAS!
        }
      }
      if (usedServer) return;

      // Offline / Instant Local CAS via Nerdamer
      if (casOp === 'ode') {
        throw new Error(tx('常微分方程解析求解 (dsolve) 需要连接 SymPy 服务端引擎', 'ODE dsolve requires online SymPy backend'));
      }
      let ndRes: any;
      if (casOp === 'diff') {
        const ord = Math.max(1, parseInt(casOrder, 10) || 1);
        ndRes = nerdamer.diff(exprNorm, vName, ord);
      } else if (casOp === 'integrate') {
        if (casLower.trim() && casUpper.trim()) {
          ndRes = nerdamer(`defint(${exprNorm}, ${casLower.trim()}, ${casUpper.trim()}, ${vName})`);
        } else {
          ndRes = nerdamer.integrate(exprNorm, vName);
        }
      } else if (casOp === 'limit') {
        ndRes = nerdamer(`limit(${exprNorm}, ${vName}, ${casPoint.trim() || '0'})`);
      } else if (casOp === 'solve') {
        ndRes = nerdamer.solve(exprNorm, vName);
      } else if (casOp === 'taylor') {
        const ord = Math.max(1, parseInt(casOrder, 10) || 5);
        ndRes = nerdamer(`taylor(${exprNorm}, ${vName}, ${casPoint.trim() || '0'}, ${ord})`);
      } else if (casOp === 'laplace') {
        ndRes = nerdamer(`laplace(${exprNorm}, ${vName || 't'}, s)`);
      } else if (casOp === 'inv_laplace') {
        ndRes = nerdamer(`ilt(${exprNorm}, s, ${vName || 't'})`);
      } else if (casOp === 'factor') {
        ndRes = nerdamer.factor(exprNorm);
      } else if (casOp === 'apart') {
        ndRes = nerdamer.partfrac(exprNorm, vName);
      } else {
        ndRes = nerdamer.simplify(exprNorm);
      }
      const resText = ndRes.text();
      const ltx = typeof ndRes.toTeX === 'function' ? ndRes.toTeX() : resText;
      const pHint = inferPlotHintFromExpr(exprNorm);
      setCasOut({
        result: resText,
        latex: casOp === 'integrate' && (!casLower.trim() || !casUpper.trim()) ? `${ltx} + C` : ltx,
        plotHint: pHint,
        engine: 'nerdamer (local)',
      });
      pushHistory({
        mode: 'symbolic',
        input: `[${casOp}] ${exprNorm}`,
        output: resText,
        latex: ltx,
        plotHint: pHint,
      });
    } catch (e: any) {
      setCasErr(e?.message || tx('符号计算失败，请检查表达式语法', 'Symbolic calculation failed'));
    } finally {
      setCasBusy(false);
    }
  };

  // --- Mode 3: Matrix & Linear Algebra ---
  const [matRows, setMatRows] = useState(3);
  const [matCols, setMatCols] = useState(3);
  const [matA, setMatA] = useState<string[][]>([
    ['4', '1', '0'],
    ['1', '4', '1'],
    ['0', '1', '4'],
  ]);
  const [matB, setMatB] = useState<string[][]>([
    ['1', '0', '0'],
    ['0', '1', '0'],
    ['0', '0', '1'],
  ]);
  const [matOut, setMatOut] = useState<{ title: string; text: string; latex?: string } | null>(null);
  const [matErr, setMatErr] = useState('');

  const resizeMatrixGrid = (r: number, c: number) => {
    setMatRows(r);
    setMatCols(c);
    const resizeOne = (m: string[][], defIdent: boolean) =>
      Array.from({ length: r }, (_, ri) =>
        Array.from({ length: c }, (_, ci) => m[ri]?.[ci] ?? (defIdent && ri === ci ? '1' : '0')),
      );
    setMatA((prev) => resizeOne(prev, true));
    setMatB((prev) => resizeOne(prev, true));
  };

  const runMatrixOp = async (op: string) => {
    setMatErr('');
    try {
      // Connect online server SymPy first for exact rational/symbolic matrices (rank, trace, rref, eigen, lu, qr, det, inv, solve, ...)
      if (!IS_PORTABLE_EDITION) {
        try {
          const srv = await api.evaluateCalculator({
            op: 'matrix',
            matrix_op: op,
            matrix_a: matA,
            matrix_b: matB,
          });
          setMatOut({
            title: showZhLabels && MATRIX_OP_ZH[op] ? `${op.toUpperCase()} (${MATRIX_OP_ZH[op]})` : op.toUpperCase(),
            text: String(srv.result || ''),
            latex: srv.latex ? String(srv.latex) : undefined,
          });
          pushHistory({ mode: 'matrix', input: `Matrix ${op}(${matRows}x${matCols})`, output: String(srv.result || '') });
          return;
        } catch {
          // fallback cleanly to local math.js / Gaussian solver when offline
        }
      }

      const toNumMat = (g: string[][]) => g.map((row) => row.map((v) => Number(mathEngine.evaluate(v || '0'))));
      const aNums = toNumMat(matA);
      const bNums = toNumMat(matB);

      let res: any;
      if (op === 'det') res = mathEngine.det(aNums);
      else if (op === 'inv') res = mathEngine.inv(aNums);
      else if (op === 'transpose') res = mathEngine.transpose(aNums);
      else if (op === 'trace') res = mathEngine.trace(aNums);
      else if (op === 'rank') {
        res = computeLocalMatrixRrefAndRank(aNums).rank;
      } else if (op === 'rref') {
        const rr = computeLocalMatrixRrefAndRank(aNums);
        res = rr.rref;
      } else if (op === 'add') res = mathEngine.add(aNums, bNums);
      else if (op === 'sub') res = mathEngine.subtract(aNums, bNums);
      else if (op === 'mul') res = mathEngine.multiply(aNums, bNums);
      else if (op === 'eigen') {
        const eig = mathEngine.eigs(aNums);
        const vals = mathEngine.format(eig.values, { precision: 8 });
        setMatOut({ title: showZhLabels ? 'EIGENVALUES (特征值)' : 'EIGENVALUES', text: vals });
        return;
      } else if (op === 'solve') {
        const vecB = bNums.map((r) => [r[0] ?? 0]);
        res = mathEngine.lusolve(aNums, vecB);
      } else {
        throw new Error(tx(`离线模式暂不支持 ${op}（请连接服务端后使用）`, `Matrix op ${op} requires server connection`));
      }
      const txt = mathEngine.format(res, { precision: 8 });
      setMatOut({
        title: showZhLabels && MATRIX_OP_ZH[op] ? `${op.toUpperCase()} (${MATRIX_OP_ZH[op]})` : op.toUpperCase(),
        text: txt,
      });
      pushHistory({ mode: 'matrix', input: `Matrix ${op}(${matRows}x${matCols})`, output: txt });
    } catch (e: any) {
      setMatErr(e?.message || tx('矩阵运算失败（检查矩阵维度或奇异性）', 'Matrix operation error'));
    }
  };

  // --- Mode 4: Statistics & Regression ---
  const [statXRaw, setStatXRaw] = useState('1, 2, 3, 4, 5, 6, 7');
  const [statYRaw, setStatYRaw] = useState('2.1, 4.0, 5.9, 8.2, 10.1, 11.8, 14.3');
  const [statOut, setStatOut] = useState<Record<string, any> | null>(null);

  const runStatistics = () => {
    const parseNums = (s: string) =>
      s
        .split(/[\s,;\n]+/)
        .map((x) => Number(x.trim()))
        .filter((n) => Number.isFinite(n));
    const xs = parseNums(statXRaw);
    const ys = parseNums(statYRaw);
    if (xs.length === 0) {
      dialog.toast(tx('请输入至少一个有效 X 数值', 'Enter at least one valid X number'), 'warn');
      return;
    }
    const sorted = [...xs].sort((a, b) => a - b);
    const n = xs.length;
    const sum = xs.reduce((a, b) => a + b, 0);
    const mean = Number(mathEngine.mean(xs));
    const median = Number(mathEngine.median(xs));
    const stdSample = n > 1 ? Number(mathEngine.std(xs, 'unbiased')) : 0;
    const stdPop = Number(mathEngine.std(xs, 'uncorrected'));
    const variance = stdSample ** 2;

    const out: Record<string, any> = {
      count: n,
      sum: Number(sum.toFixed(8)),
      mean: Number(mean.toFixed(8)),
      median: Number(median.toFixed(8)),
      min: sorted[0],
      max: sorted[sorted.length - 1],
      stdev_sample: Number(stdSample.toFixed(8)),
      stdev_pop: Number(stdPop.toFixed(8)),
      variance: Number(variance.toFixed(8)),
    };

    if (ys.length === n && n >= 2) {
      const meanY = ys.reduce((a, b) => a + b, 0) / n;
      let sxx = 0;
      let sxy = 0;
      let syy = 0;
      for (let i = 0; i < n; i += 1) {
        const dx = xs[i] - mean;
        const dy = ys[i] - meanY;
        sxx += dx * dx;
        sxy += dx * dy;
        syy += dy * dy;
      }
      const slope = sxx > 0 ? sxy / sxx : 0;
      const intercept = meanY - slope * mean;
      const r = sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
      const r2 = r * r;
      const eq = `y = ${slope.toFixed(5)}x ${intercept >= 0 ? '+' : '-'} ${Math.abs(intercept).toFixed(5)}`;
      const pad = (out.max - out.min) * 0.15 || 2;
      out.regression = {
        equation: eq,
        slope: Number(slope.toFixed(6)),
        intercept: Number(intercept.toFixed(6)),
        r: Number(r.toFixed(6)),
        r2: Number(r2.toFixed(6)),
      };
      out.plotHint = {
        engine: 'mathplot',
        title: `线性回归 ${eq}`,
        code: `title: 线性回归 ${eq} (R² = ${r2.toFixed(4)})\nxrange: ${(out.min - pad).toFixed(2)}, ${(out.max + pad).toFixed(2)}\ny: ${slope.toFixed(6)}*x + (${intercept.toFixed(6)})`,
      };
    } else {
      const valsJson = JSON.stringify(xs.map((v, i) => ({ index: i + 1, value: v })));
      out.plotHint = {
        engine: 'vega-lite',
        title: `统计分布柱状图 (n=${n})`,
        code: JSON.stringify(
          {
            $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
            title: `数据分布 (n=${n}, mean=${out.mean})`,
            data: { values: JSON.parse(valsJson) },
            mark: 'bar',
            encoding: {
              x: { field: 'index', type: 'ordinal', title: '序号' },
              y: { field: 'value', type: 'quantitative', title: '数值' },
            },
          },
          null,
          2,
        ),
      };
    }
    setStatOut(out);
    pushHistory({
      mode: 'stats',
      input: `Stats n=${n}`,
      output: out.regression ? `${out.regression.equation} (R²=${out.regression.r2})` : `mean=${out.mean}, std=${out.stdev_sample}`,
      plotHint: out.plotHint,
    });
  };

  // --- Mode 5: Programmer Base-N ---
  const [progInput, setProgInput] = useState('255');
  const [progBase, setProgBase] = useState<2 | 8 | 10 | 16>(10);
  const progBigInt = useMemo(() => {
    try {
      const clean = progInput.trim().replace(/[\s_]/g, '');
      if (!clean) return 0n;
      const prefix = progBase === 16 ? '0x' : progBase === 8 ? '0o' : progBase === 2 ? '0b' : '';
      return BigInt(prefix ? `${prefix}${clean.replace(/^0[xob]/i, '')}` : clean);
    } catch {
      return null;
    }
  }, [progInput, progBase]);

  // --- Mode 6: Units & Constants ---
  const [unitCat, setUnitCat] = useState('length');
  const [unitVal, setUnitVal] = useState('1');
  const [unitFrom, setUnitFrom] = useState('km');
  const [unitTo, setUnitTo] = useState('mile');
  const unitConverted = useMemo(() => {
    try {
      const v = Number(unitVal);
      if (!Number.isFinite(v)) return '—';
      const u = mathEngine.unit(v, unitFrom).to(unitTo);
      return mathEngine.format(u, { precision: 10 });
    } catch (e: any) {
      return e?.message || '—';
    }
  }, [mathEngine, unitVal, unitFrom, unitTo]);

  // --- Mode 7: Finance ---
  const [finPrincipal, setFinPrincipal] = useState('100000');
  const [finRatePct, setFinRatePct] = useState('4.5');
  const [finYears, setFinYears] = useState('10');
  const [finCompoundFreq, setFinCompoundFreq] = useState('12');

  const finSummary = useMemo(() => {
    const P = parseFloat(finPrincipal) || 0;
    const r = (parseFloat(finRatePct) || 0) / 100;
    const t = parseFloat(finYears) || 0;
    const n = Math.max(1, parseFloat(finCompoundFreq) || 12);
    const futureVal = P * Math.pow(1 + r / n, n * t);
    const months = Math.max(1, Math.round(t * 12));
    const mr = r / 12;
    const emi = mr > 0 ? (P * mr * Math.pow(1 + mr, months)) / (Math.pow(1 + mr, months) - 1) : P / months;
    const totalLoanPay = emi * months;
    return {
      futureVal: futureVal.toFixed(2),
      interestGain: (futureVal - P).toFixed(2),
      emi: emi.toFixed(2),
      totalLoanPay: totalLoanPay.toFixed(2),
      totalLoanInterest: (totalLoanPay - P).toFixed(2),
    };
  }, [finPrincipal, finRatePct, finYears, finCompoundFreq]);

  const sendPlotHint = (hint: { engine: string; code: string; title: string }) => {
    if (onPlotInDiagram) {
      onPlotInDiagram(hint.engine, hint.code, hint.title);
      dialog.toast(tx(`已发送至科学绘图 (${hint.engine})`, `Sent to Diagrams (${hint.engine})`), 'success');
    }
  };

  const sciButtons = [
    ['(', ')', '^', 'sqrt(', 'pi', 'e'],
    ['sin(', 'cos(', 'tan(', 'ln(', 'log10(', '!'],
    ['7', '8', '9', '/', 'x', 'y'],
    ['4', '5', '6', '*', 'abs(', 'factorial('],
    ['1', '2', '3', '-', 'ans', 'i'],
    ['0', '.', '%', '+', ',', '='],
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 16 }}>
      {/* Top Mode Bar (headerless layout + Chinese labels toggle) */}
      <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {[
              { id: 'scientific', icon: <Calculator size={13} />, label: tx('科学高精度', 'Scientific') },
              { id: 'symbolic', icon: <FunctionSquare size={13} />, label: tx('微积分与方程 CAS', 'Symbolic CAS') },
              { id: 'matrix', icon: <Grid3x3 size={13} />, label: tx('矩阵线性代数', 'Matrix') },
              { id: 'stats', icon: <LineChart size={13} />, label: tx('统计与回归', 'Statistics') },
              { id: 'programmer', icon: <Binary size={13} />, label: tx('程序员进制', 'Programmer') },
              { id: 'units', icon: <Scale size={13} />, label: tx('单位与常数', 'Units & Constants') },
              { id: 'finance', icon: <DollarSign size={13} />, label: tx('金融复利', 'Finance') },
            ].map((tItem) => (
              <button
                key={tItem.id}
                type="button"
                className={`btn btn-sm ${mode === tItem.id ? 'btn-primary' : ''}`}
                onClick={() => setMode(tItem.id as CalcMode)}
              >
                {tItem.icon} {tItem.label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginLeft: 'auto' }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 12,
                color: 'var(--text-muted)',
                cursor: 'pointer',
                userSelect: 'none',
                whiteSpace: 'nowrap',
              }}
            >
              <input
                type="checkbox"
                checked={showZhLabels}
                onChange={(e) => setShowZhLabels(e.target.checked)}
              />
              {tx('显示中文标识', 'Chinese Labels')}
            </label>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onSendToAssistant?.(tx('请使用科学计算器工具帮我高精度计算并绘制结果图像：', 'Use calculator tools to compute & plot: '))}
            >
              <Sparkles size={13} /> {tx('助手协同求解', 'Ask AI + Calc')}
            </button>
          </div>
        </div>
      </div>

      {/* Mode 1: Scientific */}
      {mode === 'scientific' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(240px, 0.9fr)', gap: 12 }}>
          <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: 4 }}>
                {(['rad', 'deg', 'grad'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    className={`btn btn-sm ${angleUnit === u ? 'btn-primary' : ''}`}
                    onClick={() => setAngleUnit(u)}
                  >
                    {u.toUpperCase()}
                  </button>
                ))}
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <input type="checkbox" checked={bigNumberMode} onChange={(e) => setBigNumberMode(e.target.checked)} />
                <span>{tx('BigNumber 高精度', 'BigNumber')}</span>
              </label>
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="btn btn-sm" onClick={() => setSciMemory('0')}>MC</button>
                <button type="button" className="btn btn-sm" onClick={() => setSciExpr((p) => `${p}${sciMemory}`)}>MR</button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    if (sciResult) setSciMemory(String(mathEngine.evaluate(`(${sciMemory}) + (${sciResult})`)));
                  }}
                >
                  M+
                </button>
              </div>
            </div>

            <textarea
              className="textarea mono"
              rows={3}
              value={sciExpr}
              onChange={(e) => setSciExpr(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  evalScientific();
                }
              }}
              placeholder={tx('支持多行赋值与科学公式，例如: a = 3; sin(pi/4)^2 + sqrt(a^2+16) 或直接写 sin(x)*exp(-0.2*x) 绘制函数图', 'Enter formula or f(x) expression...')}
              style={{ width: '100%', fontSize: 14 }}
            />

            {sciErr && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{sciErr}</div>}

            {sciResult && (
              <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tx('计算结果', 'Result')}</span>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        void navigator.clipboard?.writeText(sciResult);
                        dialog.toast(tx('已复制结果', 'Copied result'), 'success');
                      }}
                    >
                      <Copy size={12} /> {tx('复制', 'Copy')}
                    </button>
                    {hasActiveDoc && onInsertToDoc && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onInsertToDoc(`\n\n$$${sciLatex || sciResult}$$\n`)}
                      >
                        <PlusCircle size={12} /> {tx('插入文档', 'Insert')}
                      </button>
                    )}
                    {onPlotInDiagram && (inlinePlot || /\bx\b/.test(sciExpr)) && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          const h = inlinePlot || inferPlotHintFromExpr(sciExpr);
                          if (h) sendPlotHint(h);
                        }}
                      >
                        <PenTool size={12} /> {tx('发送到科学绘图', 'Send to Plot')}
                      </button>
                    )}
                  </div>
                </div>
                <div className="mono" style={{ fontSize: 18, fontWeight: 700, wordBreak: 'break-all' }}>
                  {sciResult}
                </div>
                {sciLatex && <div style={{ marginTop: 6 }}><MarkdownLatexView content={`$$${sciLatex}$$`} theme={theme} /></div>}
              </div>
            )}

            {/*Keypad Grid*/}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6 }}>
              {sciButtons.flat().map((key) => {
                const zhSub = showZhLabels ? SCI_ZH_LABELS[key] : '';
                return (
                  <button
                    key={key}
                    type="button"
                    className={`btn btn-sm mono ${key === '=' ? 'btn-primary' : ''}`}
                    title={zhSub ? `${key} · ${zhSub}` : key}
                    style={{
                      minHeight: showZhLabels ? 44 : 34,
                      height: 'auto',
                      padding: showZhLabels && zhSub ? '3px 2px' : '0 4px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 1,
                      minWidth: 0,
                      overflow: 'hidden',
                    }}
                    onClick={() => {
                      if (key === '=') {
                        evalScientific();
                      } else {
                        setSciExpr((p) => `${p}${key}`);
                      }
                    }}
                  >
                    <span
                      style={{
                        fontSize: showZhLabels && zhSub ? 11.5 : 13,
                        lineHeight: 1.15,
                        maxWidth: '100%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {key}
                    </span>
                    {zhSub && (
                      <span
                        style={{
                          fontSize: 9.5,
                          lineHeight: 1.1,
                          fontFamily: 'var(--font-sans, sans-serif)',
                          color: key === '=' ? 'rgba(255,255,255,0.88)' : 'var(--text-muted)',
                          maxWidth: '100%',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {zhSub}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 6, justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn-sm" onClick={() => setSciExpr((p) => p.slice(0, -1))}>
                  <Delete size={13} /> {tx('退格', 'Backspace')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setSciExpr('');
                    setSciResult('');
                    setSciLatex('');
                    setInlinePlot(null);
                  }}
                >
                  <Eraser size={13} /> {tx('清空', 'Clear')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    const ex = 'sin(x) * exp(-0.15 * x)';
                    setSciExpr(ex);
                    setInlinePlot(inferPlotHintFromExpr(ex) || null);
                  }}
                >
                  {tx('示例函数图像', 'Plot Example')}
                </button>
              </div>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => evalScientific()}>
                {tx('= 计算执行', '= Evaluate')}
              </button>
            </div>
          </div>

          {/* Right Panel: History + Live Plot Hint */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {inlinePlot && (
              <div className="msg-bubble" style={{ alignSelf: 'stretch' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <strong style={{ fontSize: 12.5 }}>{tx('科学绘图预览联动', 'Plot Linkage Preview')}</strong>
                  {onPlotInDiagram && (
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => sendPlotHint(inlinePlot)}>
                      <PenTool size={12} /> {tx('转到科学绘图', 'Open in Diagrams')}
                    </button>
                  )}
                </div>
                <MarkdownLatexView content={`\`\`\`${inlinePlot.engine}\n${inlinePlot.code}\n\`\`\``} theme={theme} />
              </div>
            )}

            <div className="msg-bubble" style={{ alignSelf: 'stretch', flex: 1, minHeight: 200 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong style={{ fontSize: 13 }}>{tx('计算记录', 'History')}</strong>
                {history.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setHistory([]);
                      try { localStorage.removeItem(histKey); } catch {}
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
              {history.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-faint)', textAlign: 'center', padding: 20 }}>
                  {tx('计算结果将在此记录，可点击快速回填', 'Calculations appear here')}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 340, overflowY: 'auto' }}>
                  {history.map((h) => (
                    <div
                      key={h.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (h.mode === 'scientific') setSciExpr(h.input);
                      }}
                      style={{
                        padding: '6px 8px',
                        borderRadius: 8,
                        background: 'var(--bg)',
                        border: '1px solid var(--border)',
                        cursor: 'pointer',
                        fontSize: 12,
                      }}
                    >
                      <div className="mono" style={{ color: 'var(--text-muted)', wordBreak: 'break-all' }}>{h.input}</div>
                      <div className="mono" style={{ fontWeight: 700, marginTop: 2 }}>= {h.output}</div>
                      {h.plotHint && onPlotInDiagram && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ marginTop: 4, padding: '1px 6px', fontSize: 11 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            sendPlotHint(h.plotHint!);
                          }}
                        >
                          <PenTool size={10} /> {tx('绘图', 'Plot')}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mode 2: Symbolic CAS */}
      {mode === 'symbolic' && (
        <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('符号运算类型', 'Operation')}</label>
              <CustomSelect className="select" sheetTitle={tx('符号运算类型', 'Operation')} value={casOp} onChange={(e) => setCasOp(e.target.value as any)}>
                <option value="diff">{showZhLabels ? '求导数 (diff)' : 'diff(f, x)'}</option>
                <option value="integrate">{showZhLabels ? '不定/定积分 (integrate)' : 'integrate(f, x)'}</option>
                <option value="limit">{showZhLabels ? '极限 (limit)' : 'limit(f, x → a)'}</option>
                <option value="taylor">{showZhLabels ? '泰勒展开 (taylor)' : 'taylor(f, x)'}</option>
                <option value="solve">{showZhLabels ? '解方程 / 方程组 (solve)' : 'solve(eq, x)'}</option>
                <option value="ode">{showZhLabels ? '常微分方程 (ODE dsolve)' : 'dsolve (ODE)'}</option>
                <option value="laplace">{showZhLabels ? '拉普拉斯变换 (Laplace)' : 'laplace(f, t → s)'}</option>
                <option value="inv_laplace">{showZhLabels ? '逆拉普拉斯变换 (Inv Laplace)' : 'inv_laplace(F, s → t)'}</option>
                <option value="simplify">{showZhLabels ? '化简 (simplify)' : 'simplify(expr)'}</option>
                <option value="factor">{showZhLabels ? '因式分解 (factor)' : 'factor(expr)'}</option>
                <option value="apart">{showZhLabels ? '部分分式展开 (apart)' : 'apart(expr, x)'}</option>
              </CustomSelect>
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('变量', 'Variable')}</label>
              <input className="input mono" value={casVar} onChange={(e) => setCasVar(e.target.value)} placeholder="x" />
            </div>
            {(casOp === 'limit' || casOp === 'taylor' || casOp === 'diff') && (
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                  {casOp === 'diff' ? tx('估值点 (可选)', 'Point (optional)') : tx('趋近点 / 展开中心', 'Point / Center')}
                </label>
                <input className="input mono" value={casPoint} onChange={(e) => setCasPoint(e.target.value)} placeholder="0" />
              </div>
            )}
            {(casOp === 'diff' || casOp === 'taylor') && (
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('阶数', 'Order')}</label>
                <input className="input mono" type="number" min={1} max={12} value={casOrder} onChange={(e) => setCasOrder(e.target.value)} />
              </div>
            )}
            {casOp === 'integrate' && (
              <>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('下限 (留空=不定积分)', 'Lower (blank=indef)')}</label>
                  <input className="input mono" value={casLower} onChange={(e) => setCasLower(e.target.value)} placeholder="0" />
                </div>
                <div>
                  <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('上限', 'Upper')}</label>
                  <input className="input mono" value={casUpper} onChange={(e) => setCasUpper(e.target.value)} placeholder="pi" />
                </div>
              </>
            )}
          </div>

          <textarea
            className="textarea mono"
            rows={2}
            value={casExpr}
            onChange={(e) => setCasExpr(e.target.value)}
            placeholder={tx('例如: x^2 * sin(x) 或 x^2 - 5*x + 6 = 0 或 y\'\'(x) + 4*y(x) = cos(2*x)', 'Expression or equation...')}
          />

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { lbl: showZhLabels ? '积分 ∫ x²sin(x)' : '∫ x²sin(x)', op: 'integrate', ex: 'x^2 * sin(x)' },
                { lbl: showZhLabels ? '极限 lim sin(x)/x' : 'lim sin(x)/x', op: 'limit', ex: 'sin(x)/x' },
                { lbl: showZhLabels ? "微分方程 y''+4y=cos(2x)" : "y''+4y=cos(2x)", op: 'ode', ex: "y''(x) + 4*y(x) = cos(2*x)" },
                { lbl: showZhLabels ? '泰勒展开 Taylor e^x' : 'Taylor e^x', op: 'taylor', ex: 'exp(x)' },
              ].map((pr) => (
                <button
                  key={pr.lbl}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setCasOp(pr.op as any);
                    setCasExpr(pr.ex);
                  }}
                >
                  {pr.lbl}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-sm btn-primary" disabled={casBusy} onClick={() => void runSymbolicCAS()}>
              <RefreshCw size={13} className={casBusy ? 'spin' : ''} /> {casBusy ? tx('求解中…', 'Solving…') : tx('符号求解', 'Compute CAS')}
            </button>
          </div>

          {casErr && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{casErr}</div>}

          {casOut && (
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="badge badge-ok">{casOut.engine || 'CAS'}</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {hasActiveDoc && onInsertToDoc && (
                    <button type="button" className="btn btn-sm" onClick={() => onInsertToDoc(`\n\n$$${casOut.latex || casOut.result}$$\n`)}>
                      <PlusCircle size={12} /> {tx('插入文档', 'Insert')}
                    </button>
                  )}
                  {casOut.plotHint && onPlotInDiagram && (
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => sendPlotHint(casOut.plotHint!)}>
                      <PenTool size={12} /> {tx('联动科学绘图', 'Plot in Diagrams')}
                    </button>
                  )}
                </div>
              </div>
              <div className="mono" style={{ fontSize: 14, fontWeight: 700, wordBreak: 'break-all' }}>{casOut.result}</div>
              {casOut.numeric && <div className="mono" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>≈ {casOut.numeric}</div>}
              {casOut.latex && <MarkdownLatexView content={`$$${casOut.latex}$$`} theme={theme} />}
            </div>
          )}
        </div>
      )}

      {/* Mode 3: Matrix & Linear Algebra */}
      {mode === 'matrix' && (
        <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 12.5 }}>{tx('维度:', 'Dimensions:')}</span>
              {[2, 3, 4, 5].map((dim) => (
                <button key={dim} type="button" className={`btn btn-sm ${matRows === dim && matCols === dim ? 'btn-primary' : ''}`} onClick={() => resizeMatrixGrid(dim, dim)}>
                  {dim}×{dim}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {['det', 'inv', 'transpose', 'trace', 'rank', 'rref', 'eigen', 'lu', 'qr', 'add', 'sub', 'mul', 'solve'].map((op) => {
                const zh = MATRIX_OP_ZH[op];
                return (
                  <button
                    key={op}
                    type="button"
                    className="btn btn-sm"
                    title={zh ? `${op.toUpperCase()} · ${zh}` : op.toUpperCase()}
                    style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    onClick={() => void runMatrixOp(op)}
                  >
                    <span>{op.toUpperCase()}</span>
                    {showZhLabels && zh && (
                      <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>· {zh}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>
            {[
              { label: tx('矩阵 A', 'Matrix A'), mat: matA, setter: setMatA },
              { label: tx('矩阵 B / 右端向量 b（第一列）', 'Matrix B / RHS Vector b'), mat: matB, setter: setMatB },
            ].map((mBox) => (
              <div key={mBox.label} style={{ padding: 10, borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>{mBox.label}</div>
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${matCols}, minmax(0, 1fr))`, gap: 5 }}>
                  {mBox.mat.map((row, ri) =>
                    row.map((val, ci) => (
                      <input
                        key={`${ri}-${ci}`}
                        className="input mono"
                        style={{ textAlign: 'center', padding: '4px 6px' }}
                        value={val}
                        onChange={(e) => {
                          const v = e.target.value;
                          mBox.setter((prev) =>
                            prev.map((pr, rIdx) => (rIdx === ri ? pr.map((pc, cIdx) => (cIdx === ci ? v : pc)) : pr)),
                          );
                        }}
                      />
                    )),
                  )}
                </div>
              </div>
            ))}
          </div>

          {matErr && <div style={{ color: 'var(--danger)', fontSize: 12.5 }}>{matErr}</div>}
          {matOut && (
            <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>{matOut.title}</div>
              <pre className="mono" style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 13 }}>{matOut.text}</pre>
              {matOut.latex && <div style={{ marginTop: 8 }}><MarkdownLatexView content={`$$${matOut.latex}$$`} theme={theme} /></div>}
            </div>
          )}
        </div>
      )}

      {/* Mode 4: Statistics & Regression */}
      {mode === 'stats' && (
        <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('样本 X 数据（逗号或空格分隔）', 'Sample X (comma/space separated)')}</label>
              <textarea className="textarea mono" rows={3} value={statXRaw} onChange={(e) => setStatXRaw(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('因变量 Y 数据（可选，配对做线性回归）', 'Optional Y (for linear regression)')}</label>
              <textarea className="textarea mono" rows={3} value={statYRaw} onChange={(e) => setStatYRaw(e.target.value)} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            {statOut?.plotHint && onPlotInDiagram && (
              <button type="button" className="btn btn-sm" onClick={() => sendPlotHint(statOut.plotHint)}>
                <PenTool size={13} /> {tx('发送图表到科学绘图', 'Send Chart to Diagrams')}
              </button>
            )}
            <button type="button" className="btn btn-sm btn-primary" onClick={runStatistics}>
              <Sigma size={13} /> {tx('统计分析与拟合', 'Analyze & Fit')}
            </button>
          </div>
          {statOut && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
              {[
                { k: tx('样本数 n', 'Count'), v: statOut.count },
                { k: tx('均值 Mean', 'Mean'), v: statOut.mean },
                { k: tx('中位数 Median', 'Median'), v: statOut.median },
                { k: tx('样本标准差', 'Std (Sample)'), v: statOut.stdev_sample },
                { k: tx('方差 Var', 'Variance'), v: statOut.variance },
                { k: tx('最小值 / 最大值', 'Min / Max'), v: `${statOut.min} .. ${statOut.max}` },
                ...(statOut.regression
                  ? [
                      { k: tx('回归方程', 'Regression'), v: statOut.regression.equation },
                      { k: tx('相关系数 R / R²', 'r / R²'), v: `${statOut.regression.r} / ${statOut.regression.r2}` },
                    ]
                  : []),
              ].map((cell) => (
                <div key={cell.k} style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{cell.k}</div>
                  <div className="mono" style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>{String(cell.v)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Mode 5: Programmer Base-N */}
      {mode === 'programmer' && (
        <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <CustomSelect className="select" style={{ width: 140 }} sheetTitle={tx('输入进制', 'Input Radix')} value={String(progBase)} onChange={(e) => setProgBase(Number(e.target.value) as any)}>
              <option value="10">DEC (10)</option>
              <option value="16">HEX (16)</option>
              <option value="8">OCT (8)</option>
              <option value="2">BIN (2)</option>
            </CustomSelect>
            <input
              className="input mono"
              style={{ flex: 1, minWidth: 180, fontSize: 15 }}
              value={progInput}
              onChange={(e) => setProgInput(e.target.value)}
              placeholder={tx('输入整数或 0xHEX / 0bBIN', 'Enter integer in selected radix')}
            />
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            {([16, 10, 8, 2] as const).map((rad) => {
              const label = rad === 16 ? 'HEX' : rad === 10 ? 'DEC' : rad === 8 ? 'OCT' : 'BIN';
              const valStr =
                progBigInt === null
                  ? tx('格式无效', 'Invalid')
                  : rad === 2
                    ? (progBigInt < 0n ? '-' : '') + (progBigInt < 0n ? -progBigInt : progBigInt).toString(2).replace(/(.{4})/g, '$1 ').trim()
                    : progBigInt.toString(rad).toUpperCase();
              return (
                <div key={rad} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
                  <span className="badge mono">{label}</span>
                  <span className="mono" style={{ fontWeight: 700, fontSize: 14, wordBreak: 'break-all' }}>{valStr}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Mode 6: Units & Constants */}
      {mode === 'units' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ fontSize: 13.5 }}>{tx('物理单位实时换算', 'Unit Converter')}</strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
              <CustomSelect
                className="select"
                sheetTitle={tx('物理量类别', 'Category')}
                value={unitCat}
                onChange={(e) => {
                  const cat = e.target.value;
                  setUnitCat(cat);
                  const list = UNIT_GROUPS[cat]?.units || ['m', 'km'];
                  setUnitFrom(list[0]);
                  setUnitTo(list[1] || list[0]);
                }}
              >
                {Object.entries(UNIT_GROUPS).map(([k, v]) => (
                  <option key={k} value={k}>{lang === 'en' ? v.labelEn : v.labelZh}</option>
                ))}
              </CustomSelect>
              <input className="input mono" type="number" value={unitVal} onChange={(e) => setUnitVal(e.target.value)} />
              <CustomSelect className="select" sheetTitle={tx('源单位', 'From')} value={unitFrom} onChange={(e) => setUnitFrom(e.target.value)}>
                {(UNIT_GROUPS[unitCat]?.units || []).map((u) => <option key={u} value={u}>{u}</option>)}
              </CustomSelect>
              <CustomSelect className="select" sheetTitle={tx('目标单位', 'To')} value={unitTo} onChange={(e) => setUnitTo(e.target.value)}>
                {(UNIT_GROUPS[unitCat]?.units || []).map((u) => <option key={u} value={u}>{u}</option>)}
              </CustomSelect>
            </div>
            <div className="mono" style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)', fontSize: 16, fontWeight: 700 }}>
              {unitVal || 0} {unitFrom} = {unitConverted}
            </div>
          </div>

          <div className="msg-bubble" style={{ alignSelf: 'stretch' }}>
            <strong style={{ fontSize: 13.5, display: 'block', marginBottom: 8 }}>{tx('CODATA 物理与化学常数库（点击写入计算框）', 'CODATA Physical Constants (Click to Use)')}</strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 8 }}>
              {CODATA_CONSTANTS.map((c) => (
                <button
                  key={c.sym}
                  type="button"
                  className="btn"
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', padding: '8px 10px', textAlign: 'left', height: 'auto' }}
                  onClick={() => {
                    setSciExpr((p) => (p ? `${p} * ${c.expr}` : c.expr));
                    setMode('scientific');
                    dialog.toast(tx(`已插入 ${c.nameZh} (${c.expr})`, `Inserted ${c.sym}`), 'info');
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                    <strong className="mono">{c.sym}</strong>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.unit}</span>
                  </div>
                  <div style={{ fontSize: 12, marginTop: 2 }}>{lang === 'en' ? c.nameEn : c.nameZh}</div>
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--accent)', marginTop: 2 }}>{c.expr}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mode 7: Finance */}
      {mode === 'finance' && (
        <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('本金 / 贷款额', 'Principal')}</label>
              <input className="input mono" type="number" value={finPrincipal} onChange={(e) => setFinPrincipal(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('年化利率 (%)', 'Annual Rate (%)')}</label>
              <input className="input mono" type="number" step="0.1" value={finRatePct} onChange={(e) => setFinRatePct(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('期限 (年)', 'Years')}</label>
              <input className="input mono" type="number" value={finYears} onChange={(e) => setFinYears(e.target.value)} />
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{tx('年复利次数', 'Compounds / Year')}</label>
              <CustomSelect className="select" sheetTitle={tx('复利频率', 'Compounding')} value={finCompoundFreq} onChange={(e) => setFinCompoundFreq(e.target.value)}>
                <option value="1">{tx('按年复利 (1)', 'Annually (1)')}</option>
                <option value="4">{tx('按季复利 (4)', 'Quarterly (4)')}</option>
                <option value="12">{tx('按月复利 (12)', 'Monthly (12)')}</option>
                <option value="365">{tx('按日复利 (365)', 'Daily (365)')}</option>
              </CustomSelect>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 8 }}>
            <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{tx('复利终值', 'Compound Future Value')}</div>
              <div className="mono" style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>{finSummary.futureVal}</div>
            </div>
            <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{tx('复利总收益', 'Interest Gained')}</div>
              <div className="mono" style={{ fontSize: 16, fontWeight: 700, marginTop: 2, color: 'var(--success)' }}>{finSummary.interestGain}</div>
            </div>
            <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{tx('等额本息月供', 'Monthly EMI Payment')}</div>
              <div className="mono" style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>{finSummary.emi}</div>
            </div>
            <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>{tx('还款总额 / 总利息', 'Total Pay / Interest')}</div>
              <div className="mono" style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>{finSummary.totalLoanPay} ({finSummary.totalLoanInterest})</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
