import { loop } from './ui/ui.js';

const SVG_SFG = `
<svg width="420" height="132" viewBox="0 0 420 132" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="412" height="124" rx="8" fill="#0c1526"/>
  <defs>
    <marker id="lp-arr" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <path d="M0,0.8 L6.5,3.5 L0,6.2 z" fill="#38bdf8"/>
    </marker>
    <marker id="lp-arr-b" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <path d="M0,0.8 L6.5,3.5 L0,6.2 z" fill="#7dd3fc"/>
    </marker>
  </defs>
  <text x="210" y="20" text-anchor="middle" fill="#38bdf8" font-size="11.5" font-weight="600">闭环控制信号流图 (SFG)</text>
  <line x1="36" y1="62" x2="108" y2="62" stroke="#38bdf8" stroke-width="2" marker-end="url(#lp-arr)"/>
  <line x1="118" y1="62" x2="200" y2="62" stroke="#38bdf8" stroke-width="2" marker-end="url(#lp-arr)"/>
  <line x1="210" y1="62" x2="294" y2="62" stroke="#38bdf8" stroke-width="2" marker-end="url(#lp-arr)"/>
  <line x1="304" y1="62" x2="380" y2="62" stroke="#38bdf8" stroke-width="2" marker-end="url(#lp-arr)"/>
  <line x1="36" y1="62" x2="380" y2="62" stroke="#10b981" stroke-width="2.2" class="lp-signal-pulse" opacity="0.82"/>
  <path d="M 114,57 Q 205,18 296,57" fill="none" stroke="#7dd3fc" stroke-width="1.8" marker-end="url(#lp-arr-b)"/>
  <path d="M 299,67 Q 205,112 118,68" fill="none" stroke="#fb7185" stroke-width="1.8" marker-end="url(#lp-arr-b)"/>
  <circle cx="32" cy="62" r="5.5" fill="#111c2e" stroke="#38bdf8" stroke-width="2.2"/>
  <circle cx="113" cy="62" r="5.5" fill="#111c2e" stroke="#38bdf8" stroke-width="2.2"/>
  <circle cx="205" cy="62" r="5.5" fill="#111c2e" stroke="#38bdf8" stroke-width="2.2"/>
  <circle cx="299" cy="62" r="5.5" fill="#111c2e" stroke="#38bdf8" stroke-width="2.2"/>
  <circle cx="385" cy="62" r="5.5" fill="#111c2e" stroke="#10b981" stroke-width="2.2"/>
  <text x="32" y="82" text-anchor="middle" fill="#f1f5f9" font-size="10.5">R(s)</text>
  <text x="74" y="54" text-anchor="middle" fill="#7dd3fc" font-size="10.5">G₁</text>
  <text x="158" y="54" text-anchor="middle" fill="#7dd3fc" font-size="10.5">G₂</text>
  <text x="252" y="54" text-anchor="middle" fill="#7dd3fc" font-size="10.5">G₃</text>
  <text x="342" y="54" text-anchor="middle" fill="#7dd3fc" font-size="10.5">1</text>
  <text x="205" y="34" text-anchor="middle" fill="#7dd3fc" font-size="10.5">前馈 G₄</text>
  <text x="205" y="104" text-anchor="middle" fill="#fb7185" font-size="10.5">负反馈 -H₁</text>
  <text x="385" y="82" text-anchor="middle" fill="#34d399" font-size="10.5">Y(s)</text>
  <text x="210" y="122" text-anchor="middle" fill="#94a3b8" font-size="9.5">无边框矢量嵌入 · 支持滚动缩放与标题居中</text>
</svg>`;

const SVG_MECHANICS = `
<svg width="420" height="132" viewBox="0 0 420 132" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="412" height="124" rx="8" fill="#0c1526"/>
  <text x="210" y="18" text-anchor="middle" fill="#38bdf8" font-size="11.5" font-weight="600">质量-弹簧-阻尼动力学模型</text>
  <line x1="70" y1="28" x2="350" y2="28" stroke="#94a3b8" stroke-width="2.5"/>
  <line x1="138" y1="28" x2="138" y2="38" stroke="#38bdf8" stroke-width="1.8"/>
  <path d="M138,38 L128,43 L148,49 L128,55 L148,61 L138,66" fill="none" stroke="#38bdf8" stroke-width="1.8"/>
  <line x1="138" y1="66" x2="138" y2="78" stroke="#38bdf8" stroke-width="1.8"/>
  <text x="112" y="54" fill="#7dd3fc" font-size="11">k</text>
  <line x1="274" y1="28" x2="274" y2="48" stroke="#60a5fa" stroke-width="1.8"/>
  <line x1="262" y1="48" x2="286" y2="48" stroke="#60a5fa" stroke-width="2"/>
  <path d="M256,40 L256,64 L292,64 L292,40" fill="none" stroke="#60a5fa" stroke-width="1.8"/>
  <line x1="274" y1="64" x2="274" y2="78" stroke="#60a5fa" stroke-width="1.8"/>
  <text x="304" y="56" fill="#60a5fa" font-size="11">f</text>
  <rect x="110" y="78" width="196" height="30" rx="5" fill="#111c2e" stroke="#10b981" stroke-width="2"/>
  <text x="208" y="97" text-anchor="middle" fill="#f1f5f9" font-size="12" font-weight="600">质量块 m</text>
  <line x1="342" y1="78" x2="342" y2="108" stroke="#fb7185" stroke-width="2"/>
  <polygon points="342,114 337,104 347,104" fill="#fb7185"/>
  <text x="364" y="98" fill="#fb7185" font-size="11">y(t), F(t)</text>
  <text x="210" y="124" text-anchor="middle" fill="#94a3b8" font-size="9.5">m·y''(t) + f·y'(t) + k·y(t) = F(t)</text>
</svg>`;

const SVG_CIRCUIT = `
<svg width="420" height="132" viewBox="0 0 420 132" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="412" height="124" rx="8" fill="#0c1526"/>
  <text x="210" y="18" text-anchor="middle" fill="#38bdf8" font-size="11.5" font-weight="600">二阶 RLC 有源滤波电路原理图</text>
  <circle cx="54" cy="64" r="14" fill="#111c2e" stroke="#38bdf8" stroke-width="1.8"/>
  <text x="54" y="68" text-anchor="middle" fill="#7dd3fc" font-size="10">Uᵢ(s)</text>
  <line x1="68" y1="64" x2="105" y2="64" stroke="#94a3b8" stroke-width="1.8"/>
  <rect x="105" y="56" width="46" height="16" rx="3" fill="#111c2e" stroke="#60a5fa" stroke-width="1.8"/>
  <text x="128" y="49" text-anchor="middle" fill="#60a5fa" font-size="10">R₁ = 10kΩ</text>
  <line x1="151" y1="64" x2="190" y2="64" stroke="#94a3b8" stroke-width="1.8"/>
  <path d="M190,64 Q198,48 206,64 Q214,48 222,64 Q230,48 238,64" fill="none" stroke="#38bdf8" stroke-width="2"/>
  <text x="214" y="45" text-anchor="middle" fill="#7dd3fc" font-size="10">L = 20mH</text>
  <line x1="238" y1="64" x2="348" y2="64" stroke="#94a3b8" stroke-width="1.8"/>
  <line x1="286" y1="64" x2="286" y2="82" stroke="#10b981" stroke-width="1.8"/>
  <line x1="272" y1="82" x2="300" y2="82" stroke="#10b981" stroke-width="2.2"/>
  <line x1="272" y1="90" x2="300" y2="90" stroke="#10b981" stroke-width="2.2"/>
  <line x1="286" y1="90" x2="286" y2="106" stroke="#10b981" stroke-width="1.8"/>
  <text x="318" y="90" fill="#34d399" font-size="10">C = 1μF</text>
  <line x1="54" y1="78" x2="54" y2="106" stroke="#94a3b8" stroke-width="1.8"/>
  <line x1="54" y1="106" x2="348" y2="106" stroke="#94a3b8" stroke-width="1.8"/>
  <circle cx="354" cy="64" r="5" fill="#10b981"/>
  <text x="372" y="68" fill="#34d399" font-size="10.5">Uₒ(s)</text>
  <text x="210" y="122" text-anchor="middle" fill="#94a3b8" font-size="9.5">14 种科学矢量引擎 · 即时 SVG 渲染无编译延迟</text>
</svg>`;

function initStudio(root) {
  const pills = [...root.querySelectorAll('[data-lp-stage]')];
  const docs = [...root.querySelectorAll('[data-lp-doc]')];
  const codeEl = root.querySelector('[data-lp-code]');
  const formulaEl = root.querySelector('[data-lp-formula]');
  const svgEl = root.querySelector('[data-lp-svg]');
  const statusEl = root.querySelector('[data-lp-status]');
  const diffEl = root.querySelector('[data-lp-diff]');
  if (!pills.length || !svgEl) return null;

  const frames = [
    {
      idx: 0,
      doc: 'sfg',
      code: '```sfg\ntitle: 闭环控制信号流图\nnodes: R(s), x1, x2, x3, Y(s)\nx1 -> x3: G_4 | top\nx3 -> x1: -H_1\n```',
      formula: 'T(s) = (1 / Δ) Σ Pₖ · Δₖ（梅森增益公式）',
      svg: SVG_SFG,
      status: '步骤 1/3 · 已将教材截图转为 Markdown + SFG 代码并提交审批',
      diffCls: '',
    },
    {
      idx: 1,
      doc: 'mech',
      code: '```mechanics\ntitle: 质量-弹簧-阻尼动力学模型\nwall: top | spring k | damper f\nmass: m | disp: y(t) | force: F(t)\n```',
      formula: 'm·ÿ(t) + f·ẏ(t) + k·y(t) = F(t)   [拉氏变换二阶系统]',
      svg: SVG_MECHANICS,
      status: '步骤 2/3 · 允许变更或随时「中断」自动回退至编辑前文档',
      diffCls: 'is-review',
    },
    {
      idx: 2,
      doc: 'circuit',
      code: '```circuit\ntitle: 二阶 RLC 有源滤波电路\nsource U_i -> R_1(10k) -> L(20mH) -> C(1uF)\noutput: U_o(s)\n```',
      formula: 'H(s) = ωₙ² / (s² + 2ζωₙs + ωₙ²)',
      svg: SVG_CIRCUIT,
      status: '步骤 3/3 · 审核发布至共享区（≤32MB），扫码访问并一键移入知识库',
      diffCls: 'is-applied',
    },
  ];

  const applyFrame = (i) => {
    const f = frames[i % frames.length];
    pills.forEach((p, idx) => p.classList.toggle('is-active', idx === f.idx));
    docs.forEach((d) => d.classList.toggle('is-active', d.dataset.lpDoc === f.doc));
    if (codeEl) codeEl.textContent = f.code;
    if (formulaEl) formulaEl.textContent = f.formula;
    svgEl.innerHTML = f.svg;
    if (statusEl) statusEl.textContent = f.status;
    if (diffEl) diffEl.dataset.state = f.diffCls;
  };

  applyFrame(0);
  let cur = 0;
  pills.forEach((p, idx) => {
    p.addEventListener('click', () => {
      cur = idx;
      applyFrame(cur);
    });
  });

  const still = () => applyFrame(0);
  return loop(root, async (api) => {
    for (let i = 0; i < frames.length; i++) {
      applyFrame(i);
      await api.wait(1100);
    }
  }, { still, rest: 700 });
}

function initConvertTool(root) {
  const beam = root.querySelector('[data-lt-beam]');
  const outCode = root.querySelector('[data-lt-conv-out]');
  const pageTag = root.querySelector('[data-lt-page]');
  const toastTag = root.querySelector('[data-lt-conv-toast]');
  if (!beam || !outCode) return null;

  const steps = [
    { top: '18%', page: '页码区间: 1-3', out: '$$\\int_{-\\infty}^{\\infty} e^{-x^2}\\mathrm{d}x = \\sqrt{\\pi}$$', toast: '公式识别完成' },
    { top: '62%', page: '插图联动', out: '```mechanics\nspring: k | damper: f | mass: m\n```', toast: '内嵌力学插图 -> 已自动调用科学绘图转换' },
    { top: '86%', page: '导出 PDF', out: '封面（知明Logos）→ 目录（真实页码）→ 正文', toast: '已导出并定位至所在文件夹' },
  ];

  const show = (i) => {
    const s = steps[i % steps.length];
    beam.style.top = s.top;
    if (pageTag) pageTag.textContent = s.page;
    outCode.textContent = s.out;
    if (toastTag) toastTag.textContent = s.toast;
  };
  show(1);

  return loop(root, async (api) => {
    for (let i = 0; i < steps.length; i++) {
      show(i);
      await api.wait(950);
    }
  }, { still: () => show(1), rest: 600 });
}

function initSearchTool(root) {
  const qEl = root.querySelector('[data-lt-q]');
  const rows = [...root.querySelectorAll('[data-lt-srow]')];
  const engs = [...root.querySelectorAll('[data-lt-eng]')];
  if (!qEl || !rows.length) return null;

  const queries = ['梅森增益公式 信号流图', '弹簧阻尼 系统传递函数'];
  const show = (qi, rowIdx) => {
    qEl.textContent = queries[qi % queries.length];
    rows.forEach((r, idx) => r.classList.toggle('active', idx === rowIdx % rows.length));
    engs.forEach((e, idx) => e.classList.toggle('hit', idx <= (rowIdx % engs.length) + 2));
  };
  show(0, 0);

  return loop(root, async (api) => {
    for (let step = 0; step < 4; step++) {
      show(step >= 2 ? 1 : 0, step % rows.length);
      await api.wait(720);
    }
  }, { still: () => show(0, 0), rest: 600 });
}

function initDiagramTool(root) {
  const stage = root.querySelector('[data-lt-diag-svg]');
  const badge = root.querySelector('[data-lt-diag-name]');
  if (!stage) return null;

  const items = [
    { name: 'SFG 信号流图', svg: SVG_SFG },
    { name: 'Mechanics 力学图', svg: SVG_MECHANICS },
    { name: 'Circuit 电路图', svg: SVG_CIRCUIT },
  ];

  const show = (i) => {
    const it = items[i % items.length];
    if (badge) badge.textContent = it.name;
    stage.innerHTML = it.svg;
  };
  show(0);

  return loop(root, async (api) => {
    for (let i = 0; i < items.length; i++) {
      show(i);
      await api.wait(950);
    }
  }, { still: () => show(0), rest: 600 });
}

function initQuizTool(root) {
  const statusEl = root.querySelector('[data-lt-quiz-status]');
  const evalEl = root.querySelector('[data-lt-quiz-eval]');
  const saveEl = root.querySelector('[data-lt-quiz-save]');
  if (!statusEl) return null;

  const phases = [
    { st: '导入知识库：自动控制随堂测验.md', ev: '作答中：单选 / 多选 / 填空 / 论述（共 4 题）', sv: '结果将归档至：第一章 / 同目录' },
    { st: '得分 92.5 / 100.0 · 批改完成', ev: 'AI 综合评价：传递函数概念清晰，梅森公式余因子推导完整。', sv: '保存：自动控制随堂测验-测试结果-2026-11-27.md' },
  ];

  const show = (i) => {
    const p = phases[i % phases.length];
    statusEl.textContent = p.st;
    if (evalEl) evalEl.textContent = p.ev;
    if (saveEl) saveEl.textContent = p.sv;
  };
  show(1);

  return loop(root, async (api) => {
    for (let i = 0; i < phases.length; i++) {
      show(i);
      await api.wait(1350);
    }
  }, { still: () => show(1), rest: 600 });
}

function initFaqChat(root) {
  const stepEl = root.querySelector('[data-lt-chat-step]');
  const msgEl = root.querySelector('[data-lt-chat-reply]');
  if (!stepEl || !msgEl) return null;

  const phases = [
    { step: '思考过程（已默认折叠 · 支持点击中断）', msg: '正在调用 doc_convert 解析「教材插图.png」中的公式与电路结构...' },
    { step: 'diagram_render + 权限审批已就绪', msg: '已提取拉氏公式并生成无边框电路 SVG 变更卡片，请确认写入或点击中断回退。' },
  ];

  const show = (i) => {
    const p = phases[i % phases.length];
    stepEl.textContent = p.step;
    msgEl.textContent = p.msg;
  };
  show(1);

  return loop(root, async (api) => {
    for (let i = 0; i < phases.length; i++) {
      show(i);
      await api.wait(1400);
    }
  }, { still: () => show(1), rest: 600 });
}

function mountAll() {
  document.querySelectorAll('[data-logos-studio]').forEach((el) => initStudio(el));
  document.querySelectorAll('[data-logos-tool="convert"]').forEach((el) => initConvertTool(el));
  document.querySelectorAll('[data-logos-tool="search"]').forEach((el) => initSearchTool(el));
  document.querySelectorAll('[data-logos-tool="diagram"]').forEach((el) => initDiagramTool(el));
  document.querySelectorAll('[data-logos-tool="quiz"]').forEach((el) => initQuizTool(el));
  document.querySelectorAll('[data-logos-tool="chat"]').forEach((el) => initFaqChat(el));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountAll, { once: true });
} else {
  mountAll();
}
