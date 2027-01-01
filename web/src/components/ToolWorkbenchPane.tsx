import React, { useEffect, useRef, useState } from 'react';
import { formatChinaDateTime } from '../utils/chinaTime';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  Brain,
  Calculator,
  CalendarClock,
  CalendarDays,
  Camera,
  ChevronDown,
  ClipboardCheck,
  ClipboardPaste,
  Code2,
  Download,
  Eye,
  FileDown,
  FileText,
  FileUp,
  FolderOpen,
  Globe,
  GraduationCap,
  History,
  IdCard,
  Image as ImageIcon,
  MessageSquarePlus,
  Package,
  PenTool,
  Play,
  PlusCircle,
  Save,
  ScrollText,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api, DEFAULT_WORKBENCH_TOOLS, getEffectiveMetaSearchPresets, handlePDFExportDelivery, isAbortError, loadMetaSearchPrefs, localizeMetaSearchLabel, resolveArtifactUrl, saveBlobToDevice } from '../api';
import { IS_PORTABLE_EDITION } from '../config/edition';
import { translateText, useI18n } from '../i18n';
import { getCanonicalToolName } from '../toolbox/toolNames';
import { parseLockError } from '../services/localLock';
import { dispatchOpenFilePreview } from './FilePreviewModal';
import { isDesktopCustomPickerAvailable, pickDesktopPreviewFile } from '../utils/desktopFilePicker';
import { Book, CloudUser, DiagramReplaceSource, DocSummary, Document, FeatureModelRoute, LocalToolboxPackageStatus, LockDescriptor, MetaSearchPrefs, ToolboxCatalogItem, ToolExecutionRecord, ToolJob, ToolResult, ToolWorkbenchTab, WorkbenchToolsConfig } from '../types';
import { isDocEffectivelyArchived } from '../utils/bookUtils';
import { taskStatus } from '../utils/taskStatus';
import { CustomSelect } from './CustomSelect';
import { useDialog } from './DialogContext';
import { MarkdownLatexView, renderDiagramToSVGString } from './MarkdownLatexView';
import type { QuizSourceMeta, TeachingQuizContextMeta } from './QuizWorkbenchPanel';
import { ModelRoutePicker } from './ModelRoutePicker';
import { ScientificDiagramEditor } from './ScientificDiagramEditor';
import { PasswordModal } from './PasswordModal';
import { ToolboxPanel } from './ToolboxPanel';
import { ToolboxPluginMount } from '../toolbox/pluginLoader';
import { convertBlockToSFG, convertSFGToBlock, simplifyControlDiagram } from '../utils/controlDiagram';

function getDiagramEngineGroups(): Array<Array<{ value: string; label: string }>> {
  return [
    [
      { value: 'd2', label: translateText('D2Go · 方框图', 'D2Go · Block Diagram') },
      { value: 'mermaid', label: translateText('Mermaid · 流程图', 'Mermaid · Flowchart') },
    ],
    [
      { value: 'mathplot', label: translateText('MathPlot2D · 2D函数图像', 'MathPlot2D · 2D Function Plot') },
      { value: 'plot3d', label: translateText('MathPlot3D · 3D函数图像', 'MathPlot3D · 3D Surface Plot') },
      { value: 'geometry', label: translateText('Geometry · 欧氏几何作图', 'Geometry · Euclidean Construction') },
      { value: 'vega-lite', label: translateText('VegaLite · 统计图表', 'VegaLite · Statistical Chart') },
    ],
    [
      { value: 'mechanics', label: translateText('Mechanics · 电学-力学图', 'Mechanics · Circuit & Mechanics') },
      { value: 'vectorfield', label: translateText('Vectorfield · 电磁向量场', 'Vectorfield · EM Vector Field') },
      { value: 'wavedrom', label: translateText('WaveDrom · 数字逻辑时序', 'WaveDrom · Timing Diagram') },
      { value: 'chemistry', label: translateText('Chemistry · 化学实验装置', 'Chemistry · Lab Apparatus') },
      { value: 'geology', label: translateText('Geology · 地质学绘图', 'Geology · Geological Profile') },
      { value: 'block', label: translateText('Block · 控制学方框图', 'Block · Control Block Diagram') },
      { value: 'sfg', label: translateText('SFG · 信号流图', 'SFG · Signal Flow Graph') },
    ],
    [
      { value: 'draw', label: translateText('Draw · 自定义绘图', 'Draw · Freehand & Vector') },
    ],
  ];
}

function getDiagramEngineLabel(val: string): string {
  for (const grp of getDiagramEngineGroups()) {
    const hit = grp.find((x) => x.value === val);
    if (hit) return hit.label;
  }
  return val;
}

interface DiagramPreset {
  label: string;
  engine: string;
  code: string;
}

const DIAGRAM_PRESETS: DiagramPreset[] = [
  {
    label: '控制信号流图 (SFG)',
    engine: 'sfg',
    code: `title: 梅森公式多回路信号流图
nodes: R(s), x1, x2, x3, x4, x5, x6, x7, Y(s)
R(s) -> x1: G_1
x1 -> x2: G_2
x2 -> x3: G_3
x3 -> x4: G_4
x4 -> x5: G_5
x5 -> x6: G_6
x6 -> x7: 1
x7 -> Y(s): 1
x1 -> x3: G_7 | top
x2 -> x6: G_8 | top
x4 -> x5: G_9 | top
x4 -> x3: -H_1 | bottom
x6 -> x5: -H_2 | bottom
x7 -> x1: -H_3 | bottom`,
  },
  {
    label: '控制工程方框图',
    engine: 'block',
    code: `title: 多回路反馈控制方框图
r: io R(s) @(0,1)
sum1: sum @(1,1)
d1: dot @(1.6,1)
g2: box G_2 @(2.3,1)
d2: dot @(2.9,1)
g3: box G_3 @(3.6,1)
g7: box G_7 @(2.6,0)
sum2: sum @(4.4,1)
g4: box G_4 @(5.2,1)
d3: dot @(5.8,1)
g5: box G_5 @(6.5,1)
g9: box G_9 @(6.5,0)
sum3: sum @(7.3,1)
g6: box G_6 @(8.1,1)
d4: dot @(8.7,1)
sum4: sum @(9.4,1)
y: io Y(s) @(10.2,1)
h1: box H_1 @(4.4,2)
h2: box H_2 @(7.3,2)
g8: box G_8 @(6.0,3)
h3: box H_3 @(4.4,4)

r -> sum1 | +
sum1 -> d1
d1 -> g2
d1 -> g7
g7 -> sum2 | +
g2 -> d2
d2 -> g3
g3 -> sum2 | +
sum2 -> g4
g4 -> d3
d3 -> g5
d3 -> g9
g9 -> sum3 | +
g5 -> sum3 | +
sum3 -> g6
g6 -> d4
d4 -> sum4 | +
sum4 -> y
d3 -> h1
h1 -> sum2 | -
d4 -> h2
h2 -> sum3 | -
d2 -> g8
g8 -> sum4 | +
d4 -> h3
h3 -> sum1 | -`,
  },
  {
    label: '力学结构图 (弹簧阻尼)',
    engine: 'mechanics',
    code: `title: 弹簧-质量-阻尼受迫振动系统
ceiling (80,40) -> (240,40)
spring (160,40) -> (160,115) : k
arrow (106,58) -> (106,105) : F(t)
mass (160,138) 84 44 : m
damper (160,160) -> (160,248) : f
disp (228,148) -> (228,205) : y(t)
ground (80,248) -> (240,248)`,
  },
  {
    label: '电路-力学混合图',
    engine: 'mechanics',
    code: `title: 机电耦合混合系统 (电枢回路 + 机械负载)
voltage (70,135) : U_a(t)
wire (70,120) -> (70,65)
resistor (70,65) -> (160,65) : R_a
inductor (160,65) -> (245,65) : L_a
wire (245,65) -> (245,115)
mass (245,138) 70 44 : M / J
wire (245,160) -> (245,210)
wire (70,150) -> (70,210)
wire (70,210) -> (245,210)
wire (280,138) -> (330,138)
spring (330,138) -> (415,138) : k
damper (330,185) -> (415,185) : c
wire (330,138) -> (330,185)
wire (415,120) -> (415,205)
ground (395,205) -> (435,205)
arrow (255,96) -> (325,96) : F_em = Bli`,
  },
  {
    label: '函数图像 (2D 交互)',
    engine: 'mathplot',
    code: JSON.stringify(
      {
        title: '正弦阻尼与包络线',
        xDomain: [-1, 10],
        yDomain: [-1.2, 1.2],
        data: [
          { fn: 'exp(-0.25*x) * cos(4*x)', color: '#d49b27' },
          { fn: 'exp(-0.25*x)', color: '#0284c7' },
          { fn: '-exp(-0.25*x)', color: '#0284c7' },
        ],
        points: [
          { x: 0, y: 1, label: 'P0(0, 1)', color: '#ef4444' },
          { x: 1.57, y: 0.675, label: '极值点', color: '#10b981' },
        ],
      },
      null,
      2,
    ),
  },
  {
    label: '3D 曲面 (即时矢量)',
    engine: 'plot3d',
    code: JSON.stringify(
      {
        kind: '3d',
        title: 'z = sin(sqrt(x^2 + y^2))',
        expr: 'sin(sqrt(x**2 + y**2))',
        xlim: [-6, 6],
        ylim: [-6, 6],
        points: [
          { x: 0, y: 0, z: 0, label: 'O(0,0,0)', color: '#0284c7' },
          { x: 1.57, y: 0, label: '波峰 M1', color: '#ef4444' },
        ],
      },
      null,
      2,
    ),
  },
  {
    label: '电磁向量场 (即时矢量)',
    engine: 'vectorfield',
    code: JSON.stringify(
      {
        kind: 'vector_field',
        title: '旋转场 F = (-y, x)',
        u: '-y',
        v: 'x',
        xlim: [-3, 3],
        ylim: [-3, 3],
      },
      null,
      2,
    ),
  },
  {
    label: '欧氏几何作图 (Geometry)',
    engine: 'geometry',
    code: `title: 几何高线与角度作图
grid 320 240
point A (50,200) : A
point B (270,200) : B
point C (130,65) : C
point H (130,200) : H
triangle A B C
segment C -> H : h | dashed
circle (150,150) 42 : O
angle B A C : \\theta`,
  },
  {
    label: 'RLC 电路图 (Mechanics)',
    engine: 'mechanics',
    code: `title: RLC 二阶串联谐振电路
ac_source (60,120) : V_s
wire (60,105) -> (60,60)
resistor (60,60) -> (150,60) : R = 100Ω
inductor (150,60) -> (245,60) : L = 10mH
capacitor (245,60) -> (245,180) : C = 10μF
wire (60,135) -> (60,180)
wire (60,180) -> (245,180)
node (150,180)
earth (150,180)`,
  },
  {
    label: '模拟运放电路 (Mechanics)',
    engine: 'mechanics',
    code: `title: 反相比例放大器电路
node (45,92) : V_in
resistor (45,92) -> (135,92) : R_1
node (135,92)
wire (135,92) -> (165,92)
wire (135,92) -> (135,42)
resistor (135,42) -> (240,42) : R_f
wire (240,42) -> (240,105)
opamp (193,105)
wire (165,120) -> (145,120)
wire (145,120) -> (145,165)
earth (145,165)
wire (221,105) -> (275,105)
node (275,105) : V_out`,
  },
  {
    label: '开源二端网络 (Mechanics)',
    engine: 'mechanics',
    code: `title: 电阻支路参考方向网络
terminal (60,70)
rbox (64,70) -> (296,70) : R
terminal (300,70)
iarrow (220,100) -> (270,100) : i_R
vbar (60,136) -> (300,136) : u_R`,
  },
  {
    label: '制取氧气装置 (Chemistry)',
    engine: 'chemistry',
    code: `title: 实验室高锰酸钾制取氧气（排水法）
stand (90,175) 84 210
clamp (90,102) -> (145,108)
test_tube (172,110) 24 92 : KMnO4 | tilt=-74,solid,stopper
burner (198,186) 52 62 : 酒精灯 | flame
tube (128,98), (108,92), (108,168), (262,168), (298,215)
water_bath (318,212) 150 72 : 水槽 | liquid=72,color=clear
gas_jar (318,162) 56 86 : O2 | invert,gas
bubble (306,204)
chem_eq (230,275) : 2KMnO4 ==[\\Delta]== K2MnO4 + MnO2 + O2↑`,
  },
  {
    label: '酸碱中和滴定 (Chemistry)',
    engine: 'chemistry',
    code: `title: 酸碱中和滴定实验装置
stand (92,176) 86 210
clamp (92,112) -> (146,112)
burette (146,126) 26 134 : NaOH标准液 | liquid=68,color=clear,drop
flask (146,256) 68 86 : 酚酞+HCl | liquid=46,color=pink
grad_cyl (246,244) 34 108 : 量筒 | liquid=55,color=blue
beaker (316,258) 64 78 : 废液杯 | liquid=35,color=amber
chem_eq (245,120) : HCl + NaOH -> NaCl + H2O`,
  },
  {
    label: '系统架构 (D2 Go)',
    engine: 'd2',
    code: `direction: right
r: 参考输入
pid: PID 控制器
plant: 被控对象 G(s)
y: 输出响应
r -> pid -> plant -> y
y -> pid: 负反馈`,
  },
  {
    label: '系统流程图 (Mermaid)',
    engine: 'mermaid',
    code: `flowchart TD
    A["原始文档 / 公式截图"] --> B{"文档转换器"}
    B -->|"图像 / PDF"| C["Pix2Text OCR + LaTeX"]
    B -->|"DOCX"| D["OMML 转 LaTeX"]
    C --> E["Markdown + LaTeX 知识库"]
    D --> E`,
  },
  {
    label: '数字总线时序 (WaveDrom)',
    engine: 'wavedrom',
    code: JSON.stringify(
      {
        signal: [
          { name: 'CLK', wave: 'p......' },
          { name: 'CS_N', wave: '10...1.' },
          { name: 'MOSI', wave: 'x.345.x', data: ['CMD', 'ADDR', 'DATA'] },
        ],
      },
      null,
      2,
    ),
  },
  {
    label: '科学统计图表 (Vega-Lite)',
    engine: 'vega-lite',
    code: JSON.stringify(
      {
        title: '实验对比数据柱状图',
        data: {
          values: [
            { group: 'PID', score: 78 },
            { group: 'LQR', score: 91 },
            { group: 'MPC', score: 96 },
            { group: 'Fuzzy', score: 85 },
          ],
        },
        mark: { type: 'bar', tooltip: true },
        encoding: {
          x: { field: 'group', type: 'nominal' },
          y: { field: 'score', type: 'quantitative' },
          color: { field: 'group', type: 'nominal' },
        },
      },
      null,
      2,
    ),
  },
  {
    label: '地层剖面柱与断裂构造 (Geology)',
    engine: 'geology',
    code: `title: 地层岩性与断层柱状示意
canvas 640 400
strata_rect (120,40) 200 62 : Q 第四系黄土冲积 | litho=loess,color=#fef08a
geoline unconformity (105,102), (335,102) : 不整合面 | stroke=#b45309
strata_rect (120,102) 200 66 : K_1 早白垩砂岩 | litho=sandstone,color=#fde68a
strata_rect (120,168) 200 58 : J_2 泥页岩含煤 | litho=shale,color=#cbd5e1
strata_rect (120,226) 200 68 : C-P 海相灰岩 | litho=limestone,color=#bae6fd
strata_rect (120,294) 200 66 : \\gamma_5 花岗岩基底 | litho=granite,color=#fecaca
geoline normal_fault (210,108), (245,356) : F_1 正断层 | stroke=#dc2626,side=right
map_marker oil_well (285,36) : 钻孔 ZK1 | color=#16a34a
legend (370,60) 195 165 : 地层图例 | items=黄土:loess:#fef08a;砂岩:sandstone:#fde68a;页岩:shale:#cbd5e1;灰岩:limestone:#bae6fd;花岗岩:granite:#fecaca`,
  },
  {
    label: '自由手绘与几何草图 (Draw)',
    engine: 'draw',
    code: `title: 自由手绘与几何标注画板
canvas 640 400
rect (55,55) 170 95 : 输入模块 | stroke=#0284c7,fill=#e0f2fe,sw=2,round=10
diamond (275,55) 115 95 : 条件判断 | stroke=#0f766e,fill=#ccfbf1,sw=2
ellipse (505,102) 72 45 : 输出结论 | stroke=#059669,fill=#d1fae5,sw=2
arrow (225,102) -> (275,102) | stroke=#334155,sw=2.2
arrow (390,102) -> (433,102) | stroke=#334155,sw=2.2
triangle (85,220) 110 90 : \\Delta ABC | stroke=#1d4ed8,fill=#dbeafe,sw=2
pen (270,275), (305,235), (355,290), (410,245), (465,270) | stroke=#dc2626,sw=3
text (270,320) : 自由画笔与公式标注 $y = f(x)$ | color=#dc2626,fs=14,bold`,
  },
];

interface Props {
  ownerKey?: string;
  isMobileDevice?: boolean;
  activeTab: ToolWorkbenchTab;
  onTabChange: (t: ToolWorkbenchTab) => void;
  theme: 'dark' | 'light';
  prefillTool?: { toolId: string; input: Record<string, any>; output?: ToolResult; nonce?: number } | null;
  hasActiveDoc: boolean;
  activeDoc: Document | null;
  activeDocContent?: string;
  activeDocTitle?: string;
  docs: DocSummary[];
  books: Book[];
  onLoadDocContent: (doc: DocSummary) => Promise<Document | null>;
  onSaveQuizResultDoc: (source: QuizSourceMeta, resultTitle: string, markdown: string) => Promise<void>;
  onInsertToDoc: (markdown: string) => void;
  onReplaceInDoc?: (
    source: DiagramReplaceSource & { sourceContent?: string },
    nextEngine: string,
    nextCode: string,
  ) => Promise<boolean>;
  onCreateDocFromTool: (title: string, markdown: string) => Promise<boolean | void> | boolean | void;
  onUpdateKBDoc?: (docId: string, title: string, markdown: string) => Promise<void>;
  onSendToAssistant: (prompt: string) => void;
  onShareImageBlob?: (file: File, previewUrl: string, title: string) => void;
  cloudUser?: CloudUser | null;
  workbenchTools?: WorkbenchToolsConfig;
  allowArchivedTools?: boolean;
  onRequireAuth?: () => void;
  onOpenFriends?: () => void;
  onOpenKBDoc?: (docId: string) => void;
  onKBRefresh?: () => void;
  toolboxCatalog?: ToolboxCatalogItem[];
  localToolboxStatus?: Record<string, LocalToolboxPackageStatus>;
  toolboxLoading?: boolean;
  onRefreshToolbox?: () => Promise<any> | void;
  onInstallTool?: (toolId: string) => Promise<void>;
  onUninstallTool?: (toolId: string, clearData?: boolean) => Promise<void>;
  onOpenToolDocs?: (item: ToolboxCatalogItem) => void;
}

export const ToolWorkbenchPane: React.FC<Props> = ({
  ownerKey = 'guest',
  isMobileDevice = false,
  activeTab,
  onTabChange,
  theme,
  prefillTool,
  hasActiveDoc,
  activeDoc,
  activeDocContent,
  activeDocTitle,
  docs,
  books,
  onLoadDocContent,
  onSaveQuizResultDoc,
  onInsertToDoc,
  onReplaceInDoc,
  onCreateDocFromTool,
  onUpdateKBDoc,
  onSendToAssistant,
  onShareImageBlob,
  cloudUser = null,
  workbenchTools = DEFAULT_WORKBENCH_TOOLS,
  allowArchivedTools = false,
  onRequireAuth,
  onOpenFriends,
  onOpenKBDoc,
  onKBRefresh,
  toolboxCatalog = [],
  localToolboxStatus = {},
  toolboxLoading = false,
  onRefreshToolbox,
  onInstallTool,
  onUninstallTool,
  onOpenToolDocs,
}) => {
  const { tx, lang } = useI18n();
  const dialog = useDialog();
  const [teachingFriendPrefill, setTeachingFriendPrefill] = useState('');
  const [collabFriendPrefill, setCollabFriendPrefill] = useState('');
  // 1. Document Converter (Import & PDF Export)
  const [convDir, setConvDir] = useState<'import' | 'export_pdf'>('import');
  const [convFile, setConvFile] = useState<{ filename: string; file_path: string; rel_path?: string; localFile?: File } | null>(null);
  const [convMode, setConvMode] = useState('auto');
  const [pageRange, setPageRange] = useState('');
  const [convDragOver, setConvDragOver] = useState(false);
  const [convBusy, setConvBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [convJob, setConvJob] = useState<ToolJob | null>(null);
  const [convRes, setConvRes] = useState<ToolResult | null>(null);
  const [convErr, setConvErr] = useState('');
  const [toolPwdModal, setToolPwdModal] = useState<{ lock: LockDescriptor; retry?: () => Promise<void> | void } | null>(null);
  const convJobIdRef = useRef<string>('');
  const convTaskIdRef = useRef<string>('');
  const convUploadAbortRef = useRef<AbortController | null>(null);

  const cancelConvertById = async (jid: string) => {
    if (!jid) return;
    try {
      await api.cancelConvertJob(jid);
      convJobIdRef.current = '';
      setConvJob(null);
      setConvBusy(false);
      setUploadProgress(null);
      setConvErr('已取消转换任务');
      if (convTaskIdRef.current) {
        taskStatus.cancel(convTaskIdRef.current, '文档转换已取消');
        convTaskIdRef.current = '';
      }
    } catch (e: any) {
      setConvErr(e.message || '取消转换失败');
    }
  };

  const applyConvertJob = (job: ToolJob | null | undefined, fromRestore = false) => {
    if (!job) return;
    if (job.status === 'running') {
      convJobIdRef.current = job.id;
      setConvJob(job);
      setConvBusy(true);
      setConvErr('');
      if (job.filename) {
        setConvFile((prev) => prev || { filename: job.filename, file_path: '' });
      }
      const pageDesc =
        job.total_pages > 0
          ? tx('{{stage}} ({{done}}/{{total}} 页)', '{{stage}} ({{done}}/{{total}} pages)', {
              stage: job.stage || tx('转换中', 'Converting'),
              done: job.processed_pages,
              total: job.total_pages,
            })
          : job.stage || tx('正在转换处理…', 'Converting…');
      if (!convTaskIdRef.current) {
        convTaskIdRef.current = taskStatus.start({
          title: tx('文档转换：{{name}}', 'Convert Doc: {{name}}', { name: job.filename || tx('处理中', 'Processing') }),
          detail: pageDesc,
          progress: job.progress,
          onCancel: () => {
            void cancelConvertById(job.id);
          },
        });
      } else {
        taskStatus.update(convTaskIdRef.current, {
          title: `文档转换：${job.filename || '处理中'}`,
          detail: pageDesc,
          progress: job.progress,
          onCancel: () => {
            void cancelConvertById(job.id);
          },
        });
      }
      return;
    }
    if (job.status === 'completed') {
      if (fromRestore && convRes) return;
      if (!job.result) {
        api.getConvertJob(job.id)
          .then((fullJob) => applyConvertJob(fullJob, fromRestore))
          .catch(() => {
            convJobIdRef.current = '';
            setConvJob(null);
            setConvBusy(false);
            setUploadProgress(null);
            if (convTaskIdRef.current) {
              taskStatus.finish(convTaskIdRef.current);
              convTaskIdRef.current = '';
            }
          });
        return;
      }
      convJobIdRef.current = '';
      setConvJob(null);
      setConvBusy(false);
      setUploadProgress(null);
      setConvRes(job.result);
      if (job.filename) {
        setConvFile((prev) => prev || { filename: job.filename, file_path: '' });
      }
      if (convTaskIdRef.current) {
        taskStatus.finish(convTaskIdRef.current, `文档转换完成：${job.filename || ''}`);
        convTaskIdRef.current = '';
      }
      return;
    }
    if (fromRestore) return;
    convJobIdRef.current = '';
    setConvJob(null);
    setConvBusy(false);
    setUploadProgress(null);
    if (job.status === 'canceled') {
      setConvErr('转换任务已取消');
      if (convTaskIdRef.current) {
        taskStatus.finish(convTaskIdRef.current, '文档转换已取消');
        convTaskIdRef.current = '';
      }
    } else if (job.status === 'error') {
      setConvErr(job.error || '转换失败');
      if (convTaskIdRef.current) {
        taskStatus.fail(convTaskIdRef.current, job.error || '转换失败');
        convTaskIdRef.current = '';
      }
    }
  };

  useEffect(() => {
    let cancelled = false;
    api.getActiveConvertJob()
      .then((job) => {
        if (!cancelled && job) applyConvertJob(job, true);
      })
      .catch(() => {});

    const onSSE = (ev: Event) => {
      const detail = (ev as CustomEvent<{ type: string; data: ToolJob & { job_id?: string } }>).detail;
      if (detail?.type !== 'convert_job_updated' || !detail.data) return;
      const incomingId = detail.data.id || detail.data.job_id || '';
      if (!incomingId) return;
      const incoming: ToolJob = { ...detail.data, id: incomingId };
      if (!convJobIdRef.current || convJobIdRef.current === incoming.id || incoming.status === 'running') {
        applyConvertJob(incoming, false);
      }
    };
    window.addEventListener('logos-sse-event', onSSE);
    return () => {
      cancelled = true;
      window.removeEventListener('logos-sse-event', onSSE);
    };
  }, [ownerKey]);

  useEffect(() => {
    if (!convJob || convJob.status !== 'running') return;
    let alive = true;
    const timer = window.setInterval(async () => {
      try {
        const latest = await api.getConvertJob(convJob.id);
        if (alive) applyConvertJob(latest, false);
      } catch {
        // transient polling glitch; keep waiting cleanly
      }
    }, 1800);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [convJob?.id, convJob?.status]);
  const [pdfTitle, setPdfTitle] = useState('Logos 导出文档');
  const [pdfAuthor, setPdfAuthor] = useState('Logos');
  const [pdfMarkdown, setPdfMarkdown] = useState('# 导出 PDF 示例\n\n高斯积分：$$\\int_{-\\infty}^{\\infty} e^{-x^2}\\,\\mathrm{d}x = \\sqrt{\\pi}$$\n');

  // 2. MetaSearch state
  const [searchQ, setSearchQ] = useState('');
  const [msPrefsState, setMsPrefsState] = useState<MetaSearchPrefs>(() => loadMetaSearchPrefs());
  const searchPresets = getEffectiveMetaSearchPresets(msPrefsState);
  const [searchPreset, setSearchPreset] = useState<string>(() => loadMetaSearchPrefs().default_preset);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchRes, setSearchRes] = useState<ToolResult | null>(null);
  const [searchErr, setSearchErr] = useState('');

  useEffect(() => {
    const syncSearchPrefs = () => {
      const next = loadMetaSearchPrefs();
      setMsPrefsState(next);
      setSearchPreset(next.default_preset);
    };
    window.addEventListener('logos-metasearch-prefs-changed', syncSearchPrefs);
    return () => window.removeEventListener('logos-metasearch-prefs-changed', syncSearchPrefs);
  }, []);

  // 3. Diagram state (interactive visual editor + source code + image-to-code mode)
  const defaultDiagramPreset = DIAGRAM_PRESETS.find((p) => p.engine === 'mathplot') || DIAGRAM_PRESETS[0];
  const [diagMode, setDiagMode] = useState<'visual' | 'code' | 'from_image'>('visual');
  const [diagEngine, setDiagEngine] = useState(defaultDiagramPreset.engine);
  const [diagCode, setRawDiagCode] = useState(defaultDiagramPreset.code);
  const diagHistRef = useRef<{ stack: { engine: string; code: string }[]; idx: number }>({
    stack: [{ engine: defaultDiagramPreset.engine, code: defaultDiagramPreset.code }],
    idx: 0,
  });
  const [, setDiagHistTick] = useState(0);
  const setDiagCode = (nextCode: string, nextEng?: string) => {
    const targetEng = nextEng || diagEngine;
    const h = diagHistRef.current;
    const cur = h.stack[h.idx];
    if (!cur || cur.code !== nextCode || cur.engine !== targetEng) {
      const sliced = h.stack.slice(0, h.idx + 1);
      sliced.push({ engine: targetEng, code: nextCode });
      if (sliced.length > 60) sliced.shift();
      diagHistRef.current = { stack: sliced, idx: sliced.length - 1 };
      setDiagHistTick((t) => t + 1);
    }
    if (nextEng) setDiagEngine(nextEng);
    setRawDiagCode(nextCode);
  };
  const canUndoDiag = diagHistRef.current.idx > 0;
  const canRedoDiag = diagHistRef.current.idx < diagHistRef.current.stack.length - 1;
  const undoDiag = () => {
    const h = diagHistRef.current;
    if (h.idx <= 0) return;
    h.idx -= 1;
    setDiagHistTick((t) => t + 1);
    const snap = h.stack[h.idx];
    setDiagEngine(snap.engine);
    setRawDiagCode(snap.code);
  };
  const redoDiag = () => {
    const h = diagHistRef.current;
    if (h.idx >= h.stack.length - 1) return;
    h.idx += 1;
    setDiagHistTick((t) => t + 1);
    const snap = h.stack[h.idx];
    setDiagEngine(snap.engine);
    setRawDiagCode(snap.code);
  };
  const [diagTitle, setDiagTitle] = useState('正弦阻尼与包络线');
  const [diagErr, setDiagErr] = useState('');
  const [diagImgFile, setDiagImgFile] = useState<{ filename: string; file_path: string; previewUrl?: string } | null>(null);
  const [diagImgTarget, setDiagImgTarget] = useState('auto');
  const [diagImgHints, setDiagImgHints] = useState('');
  const [diagImgUseLLM, setDiagImgUseLLM] = useState(true);
  const [diagModelRoute, setDiagModelRoute] = useState<FeatureModelRoute>(() => ({}));
  const [diagImgVisionModel, setDiagImgVisionModel] = useState(() => localStorage.getItem('logos_diag_vision_model') || '');
  const [diagImgBusy, setDiagImgBusy] = useState(false);
  const [diagImgSummary, setDiagImgSummary] = useState('');
  const [diagDragOver, setDiagDragOver] = useState(false);
  const [engineMenuOpen, setEngineMenuOpen] = useState(false);
  const engineMenuRef = useRef<HTMLDivElement>(null);
  const diagPreviewRef = useRef<HTMLDivElement>(null);
  const diagPreviewCardRef = useRef<HTMLDivElement>(null);
  const [diagCtrlNote, setDiagCtrlNote] = useState('');
  const [diagReplaceSource, setDiagReplaceSource] = useState<(DiagramReplaceSource & { sourceContent?: string }) | null>(null);
  const [diagReplaceBusy, setDiagReplaceBusy] = useState(false);

  useEffect(() => {
    if (!engineMenuOpen) return;
    const onDocDown = (ev: MouseEvent) => {
      if (engineMenuRef.current && !engineMenuRef.current.contains(ev.target as Node)) {
        setEngineMenuOpen(false);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setEngineMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [engineMenuOpen]);

  // Keep opened workbench plugin panels mounted so switching tabs preserves state (e.g. Quiz, Calculator)
  const [visitedTools, setVisitedTools] = useState<Record<string, boolean>>(() => ({ [activeTab]: true }));
  useEffect(() => {
    setVisitedTools((prev) => (prev[activeTab] ? prev : { ...prev, [activeTab]: true }));
  }, [activeTab]);

  // 4. Quiz & Memory AI state & Teaching->Quiz round-trip state
  const [quizImportMd, setQuizImportMd] = useState<string | undefined>(undefined);
  const [quizImportNonce, setQuizImportNonce] = useState<number>(0);
  const [memoryAiCmd, setMemoryAiCmd] = useState<{ cmd: Record<string, any>; nonce: number } | null>(null);
  const [resumeAiCmd, setResumeAiCmd] = useState<{ cmd: Record<string, any>; nonce: number } | null>(null);
  const [teachingQuizSession, setTeachingQuizSession] = useState<TeachingQuizContextMeta | null>(null);
  const [teachingAnalyzeTrigger, setTeachingAnalyzeTrigger] = useState<{
    courseId: string;
    lessonId?: string;
    prompt: string;
    seq: number;
  } | null>(null);

  // 5. Unified History
  const [history, setHistory] = useState<ToolExecutionRecord[]>([]);
  const historyAbortRef = useRef<AbortController | null>(null);
  const prevOwnerRef = useRef<string>(ownerKey);

  useEffect(() => {
    if (!prefillTool) return;
    const { toolId, input, output } = prefillTool;
    if (toolId === 'doc_convert') {
      onTabChange('doc_convert');
      if (input.mode === 'export_pdf') {
        setConvDir('export_pdf');
        if (input.markdown_content) setPdfMarkdown(input.markdown_content);
        if (input.title) setPdfTitle(input.title);
      } else {
        setConvDir('import');
        if (input.mode) setConvMode(input.mode);
        if (typeof input.page_range === 'string') setPageRange(input.page_range);
        if (input.vault_file_url) {
          const vUrl = String(input.vault_file_url);
          const fname = String(input.file_path || 'vault_file').split(/[\\/]/).pop() || 'vault_file';
          fetch(vUrl)
            .then((r) => {
              if (!r.ok) throw new Error('无法读取资源仓文件');
              return r.blob();
            })
            .then((blob) => {
              const f = new File([blob], fname, { type: blob.type || 'application/octet-stream' });
              void handleFileUpload(f);
            })
            .catch((er: any) => setConvErr(er?.message || '加载资源仓文件失败'));
        } else if (input.file_path) {
          setConvFile({ filename: input.file_path.split(/[\\/]/).pop() || 'file', file_path: input.file_path });
        }
      }
      if (output) setConvRes(output);
    } else if (toolId === 'meta_search') {
      onTabChange('meta_search');
      if (input.query) setSearchQ(input.query);
      if (input.preset) setSearchPreset(input.preset);
      if (output) setSearchRes(output);
    } else if (toolId === 'diagram_render' || toolId === 'image_to_diagram' || toolId === 'control_diagram_transform') {
      onTabChange('diagram_render');
      setDiagErr('');
      setDiagCtrlNote('');
      setDiagReplaceSource(input.replaceSource || null);
      const rawEng = output?.data?.engine || input.engine || (toolId === 'control_diagram_transform' ? (String(input.mode || '').includes('sfg') ? 'sfg' : 'block') : '');
      const resEngine = rawEng === 'circuit' ? 'mechanics' : rawEng;
      const resCode = output?.data?.code || input.code;
      if (resCode !== undefined && resCode !== '') {
        setDiagCode(resCode, resEngine || undefined);
      } else if (resEngine) {
        setDiagEngine(resEngine);
      }
      if (input.title) setDiagTitle(input.title);
      if (input.mode === 'visual' || input.mode === 'code') {
        setDiagMode(input.mode);
      }
      if (toolId === 'image_to_diagram') {
        setDiagMode('from_image');
        if (input.target_engine) {
          setDiagImgTarget(input.target_engine === 'circuit' ? 'mechanics' : input.target_engine);
        }
        if (input.hints) setDiagImgHints(input.hints);
        if (output?.summary) setDiagImgSummary(output.summary);
        if (input.image_src) {
          const srcUrl = String(input.image_src);
          fetch(srcUrl)
            .then((r) => {
              if (!r.ok) throw new Error('无法读取该图像资源');
              return r.blob();
            })
            .then((blob) => {
              const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
              const fname = srcUrl.startsWith('data:') ? `preview_diagram.${ext}` : (srcUrl.split('/').pop()?.split('?')[0] || `preview_diagram.${ext}`);
              const f = new File([blob], fname, { type: blob.type || 'image/png' });
              void handleDiagClipboardImageFile(f);
            })
            .catch((err: any) => {
              setDiagErr(err?.message || '自动导入预览图片失败，请手动上传或截图粘贴');
            });
        }
      }
    } else if (toolId === 'quiz_engine') {
      onTabChange('quiz');
      if (input.markdown_content) {
        setQuizImportMd(input.markdown_content);
        setQuizImportNonce((n) => n + 1);
      }
    } else if (toolId === 'memory') {
      onTabChange('memory');
      if (input && Object.keys(input).length > 0) {
        setMemoryAiCmd({ cmd: input, nonce: prefillTool.nonce || Date.now() });
      }
    } else if (toolId === 'resume') {
      onTabChange('resume');
      if (input && Object.keys(input).length > 0) {
        setResumeAiCmd({ cmd: input, nonce: prefillTool.nonce || Date.now() });
      }
    } else if (toolId === 'teaching') {
      onTabChange('teaching');
      if (input.friend_id) setTeachingFriendPrefill(String(input.friend_id));
    } else if (toolId === 'collab') {
      onTabChange('collab');
      if (input.friend_id) setCollabFriendPrefill(String(input.friend_id));
    } else if (toolId === 'calculator') {
      onTabChange('calculator');
    } else if (toolId === 'planner') {
      onTabChange('planner');
    } else if (toolId === 'scheduler') {
      onTabChange('scheduler');
    } else if (toolId === 'toolbox') {
      onTabChange('toolbox');
    } else {
      onTabChange('history');
    }
  }, [prefillTool]);

  const loadHistory = async () => {
    historyAbortRef.current?.abort();
    const ctrl = new AbortController();
    historyAbortRef.current = ctrl;
    try {
      const list = await api.toolHistory(ctrl.signal);
      if (!ctrl.signal.aborted) {
        setHistory(list);
      }
    } catch (e) {
      if (isAbortError(e)) return;
    }
  };

  useEffect(() => {
    if (prevOwnerRef.current !== ownerKey) {
      prevOwnerRef.current = ownerKey;
      setHistory([]);
    }
    if (activeTab === 'history') {
      void loadHistory();
    }
    return () => {
      historyAbortRef.current?.abort();
    };
  }, [activeTab, ownerKey]);

  const convertUploadedImageToDiagram = async (uploaded: { filename: string; file_path: string }, previewUrl?: string) => {
    setDiagErr('');
    setDiagImgSummary('');
    setDiagImgFile((prev) => {
      if (prev?.previewUrl && prev.previewUrl.startsWith('blob:') && prev.previewUrl !== previewUrl) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return { filename: uploaded.filename, file_path: uploaded.file_path, previewUrl };
    });
    setDiagImgBusy(true);
    const ctrl = new AbortController();
    const taskId = taskStatus.start({
      title: '图像识别转绘图',
      detail: `正在解析 ${uploaded.filename}…`,
      onCancel: () => ctrl.abort(),
    });
    try {
      const vm = diagImgVisionModel.trim();
      const hasDiagOv = Boolean(diagModelRoute.profile_id || diagModelRoute.model || diagModelRoute.thinking_level || vm);
      const llmOv = hasDiagOv ? { ...diagModelRoute, ...(vm ? { model: vm } : {}) } : undefined;
      const res = await api.executeTool('image_to_diagram', {
        file_path: uploaded.file_path,
        target_engine: diagImgTarget,
        hints: diagImgHints.trim(),
        theme,
        use_llm: diagImgUseLLM,
        ...(llmOv ? { llm: llmOv } : {}),
      }, 'user', ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (res.data?.code) setDiagCode(res.data.code, res.data?.engine || diagEngine);
      else if (res.data?.engine) setDiagEngine(res.data.engine);
      setDiagTitle(res.data?.engine ? `图像转 ${String(res.data.engine).toUpperCase()}` : uploaded.filename);
      setDiagImgSummary(res.summary || '图像转绘图编码完成');
      taskStatus.finish(taskId, '图像识别转绘图完成');
    } catch (e: any) {
      if (ctrl.signal.aborted || e?.name === 'AbortError') {
        taskStatus.cancel(taskId, '已取消图像识别转绘图');
      } else {
        taskStatus.fail(taskId, e?.message || '图像识别转换失败');
        setDiagErr(e.message || '图像识别转换失败');
      }
    } finally {
      setDiagImgBusy(false);
    }
  };

  const handleDiagImageUpload = async (file: File) => {
    setDiagErr('');
    const previewUrl = URL.createObjectURL(file);
    setDiagImgBusy(true);
    try {
      const uploaded = await api.uploadFile(file);
      await convertUploadedImageToDiagram(uploaded, previewUrl);
    } catch (e: any) {
      URL.revokeObjectURL(previewUrl);
      setDiagErr(e.message || '图片上传失败');
      setDiagImgBusy(false);
    }
  };

  const rerunDiagImage = async () => {
    if (!diagImgFile) return;
    await convertUploadedImageToDiagram(diagImgFile, diagImgFile.previewUrl);
  };

  const handleDiagClipboardImageFile = async (file: File) => {
    setDiagMode('from_image');
    await handleDiagImageUpload(file);
  };

  const handleDiagClipboardPaste = async () => {
    if (diagImgBusy) return;
    setDiagErr('');
    // 1. Desktop Wails Win32 native clipboard reader handles Win+Shift+S / Office / DIB screenshots seamlessly
    const nativeRead = window.go?.main?.App?.LocalReadClipboardImage;
    if (nativeRead) {
      try {
        const b64 = await nativeRead();
        if (b64) {
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const blob = new Blob([bytes], { type: 'image/png' });
          const file = new File([blob], 'clipboard_diagram.png', { type: 'image/png' });
          await handleDiagClipboardImageFile(file);
          return;
        }
      } catch (e: any) {
        setDiagErr(e?.message || '剪贴板中未检测到图片');
        return;
      }
    }

    // 2. Web Clipboard API fallback
    if (navigator.clipboard?.read) {
      try {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgMime = item.types.find((t) => t.startsWith('image/'));
          if (imgMime) {
            const blob = await item.getType(imgMime);
            const ext = imgMime.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
            const file = new File([blob], `clipboard_diagram.${ext}`, { type: imgMime });
            await handleDiagClipboardImageFile(file);
            return;
          }
        }
        setDiagErr('剪贴板中未检测到图片，请先截图或复制图片后再点击（或按 Ctrl+V 粘贴）。');
        return;
      } catch {
        setDiagErr('无法直接读取浏览器剪贴板权限，请在本工具页内直接按 Ctrl+V 粘贴图片。');
        return;
      }
    }
    setDiagErr('当前环境不支持直接读取剪贴板，请按 Ctrl+V 粘贴图片或选择本地文件导入。');
  };

  useEffect(() => {
    if (activeTab !== 'diagram_render') return;
    const onPaste = (ev: ClipboardEvent) => {
      const cd = ev.clipboardData;
      if (!cd) return;
      let imgFile: File | null = null;
      if (cd.items) {
        for (const item of Array.from(cd.items)) {
          if (item.type.startsWith('image/')) {
            const f = item.getAsFile();
            if (f) {
              imgFile = f;
              break;
            }
          }
        }
      }
      if (!imgFile && cd.files) {
        for (const f of Array.from(cd.files)) {
          if (f.type.startsWith('image/')) {
            imgFile = f;
            break;
          }
        }
      }
      if (!imgFile) return;
      ev.preventDefault();
      void handleDiagClipboardImageFile(imgFile);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [activeTab, diagImgTarget, diagImgHints, diagImgUseLLM, diagImgVisionModel, diagModelRoute, theme]);

  useEffect(() => {
    const handler = async (ev: Event) => {
      if (window.__LOGOS_QR_CAPTURING__) return;
      const detail = (ev as CustomEvent<{ filename: string; base64: string }>).detail;
      if (!detail?.base64) return;
      if (activeTab === 'diagram_render') {
        setDiagMode('from_image');
        setDiagErr('');
        setDiagImgBusy(true);
        try {
          const vm = diagImgVisionModel.trim();
          const hasDiagOv = Boolean(diagModelRoute.profile_id || diagModelRoute.model || diagModelRoute.thinking_level || vm);
          const llmOv = hasDiagOv ? { ...diagModelRoute, ...(vm ? { model: vm } : {}) } : undefined;
          const res = await api.executeTool('image_to_diagram', {
            file_base64: detail.base64,
            filename: detail.filename || 'diagram.jpg',
            target_engine: diagImgTarget,
            hints: diagImgHints.trim(),
            theme,
            use_llm: diagImgUseLLM,
            ...(llmOv ? { llm: llmOv } : {}),
          });
          if (res.data?.engine) setDiagEngine(res.data.engine);
          if (res.data?.code) setDiagCode(res.data.code);
          setDiagImgSummary(res.summary || '拍照转绘图编码完成');
        } catch (e: any) {
          setDiagErr(e.message || '拍照识别失败');
        } finally {
          setDiagImgBusy(false);
        }
        return;
      }
      onTabChange('doc_convert');
      setConvDir('import');
      setConvErr('');
      setConvBusy(true);
      try {
        const res = await api.executeTool('doc_convert', {
          file_base64: detail.base64,
          filename: detail.filename || 'camera.jpg',
          mode: convMode,
          page_range: pageRange.trim(),
          convert_diagrams: true,
        });
        setConvRes(res);
      } catch (e: any) {
        setConvErr(e.message || '拍照识别失败');
      } finally {
        setConvBusy(false);
      }
    };
    window.addEventListener('logos-android-file', handler);
    return () => window.removeEventListener('logos-android-file', handler);
  }, [activeTab, convMode, diagImgTarget, diagImgHints, diagImgUseLLM, diagImgVisionModel, pageRange, theme]);

  const pickDesktopFileAsFile = async (): Promise<File | null | 'fallback'> => {
    if (!isDesktopCustomPickerAvailable()) return 'fallback';
    try {
      const res = await pickDesktopPreviewFile({ title: tx('选择要转换或识别的本地文件', 'Select local file to convert') });
      if (!res || res.cancelled || !res.url) {
        if (res?.error) setConvErr(String(res.error));
        return null;
      }
      const resp = await fetch(res.url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      return new File([blob], res.filename || 'document', { type: res.mimeType || blob.type || 'application/octet-stream' });
    } catch (e: any) {
      setConvErr(e?.message || tx('读取本地文件失败', 'Failed to read local file'));
      return null;
    }
  };

  const handleFileUpload = async (file: File) => {
    setConvErr('');
    setConvRes(null);
    setConvJob(null);
    convJobIdRef.current = '';
    setUploadProgress(0);
    setConvBusy(true);
    convUploadAbortRef.current?.abort();
    const uploadCtrl = new AbortController();
    convUploadAbortRef.current = uploadCtrl;
    convTaskIdRef.current = taskStatus.start({
      title: `上传并转换 ${file.name}`,
      detail: '准备上传文件…',
      progress: 0,
      onCancel: () => {
        uploadCtrl.abort();
        setUploadProgress(null);
        setConvBusy(false);
        setConvErr('已取消上传');
      },
    });
    try {
      const uploaded = await api.uploadFile(file, undefined, (pct) => {
        setUploadProgress(pct);
        if (convTaskIdRef.current) {
          taskStatus.update(convTaskIdRef.current, { progress: pct, detail: `上传文件中 (${pct}%)` });
        }
      }, uploadCtrl.signal);
      if (uploadCtrl.signal.aborted) return;
      convUploadAbortRef.current = null;
      setUploadProgress(null);
      if (convTaskIdRef.current) {
        taskStatus.update(convTaskIdRef.current, { progress: undefined, detail: '正在启动文档转换引擎…' });
      }
      setConvFile({
        filename: uploaded.filename,
        file_path: uploaded.file_path,
        rel_path: uploaded.rel_path || uploaded.file_path.replace(/\\/g, '/').split('/').pop(),
        localFile: file,
      });
      const job = await api.startConvertJob({
        file_path: uploaded.file_path,
        filename: uploaded.filename,
        mode: convMode,
        page_range: pageRange.trim(),
        convert_diagrams: true,
      });
      applyConvertJob(job, false);
    } catch (e: any) {
      convUploadAbortRef.current = null;
      if (uploadCtrl.signal.aborted || e?.name === 'AbortError') {
        if (convTaskIdRef.current) {
          taskStatus.cancel(convTaskIdRef.current, '已取消上传');
          convTaskIdRef.current = '';
        }
        setConvErr('已取消上传');
        setUploadProgress(null);
        setConvBusy(false);
        return;
      }
      if (convTaskIdRef.current) {
        taskStatus.fail(convTaskIdRef.current, e?.message || '上传或转换失败');
        convTaskIdRef.current = '';
      }
      const lock = parseLockError(e, 'cloud');
      if (lock) {
        setToolPwdModal({ lock, retry: () => handleFileUpload(file) });
      }
      setConvErr(e.message || '转换失败');
      setUploadProgress(null);
      setConvBusy(false);
    }
  };

  const runConvert = async () => {
    if (!convFile || !convFile.file_path) {
      setConvErr('请重新选择本地文件后再执行转换');
      return;
    }
    setConvErr('');
    setConvRes(null);
    setConvJob(null);
    convJobIdRef.current = '';
    setUploadProgress(null);
    setConvBusy(true);
    try {
      const job = await api.startConvertJob({
        file_path: convFile.file_path,
        filename: convFile.filename,
        mode: convMode,
        page_range: pageRange.trim(),
        convert_diagrams: true,
      });
      applyConvertJob(job, false);
    } catch (e: any) {
      const lock = parseLockError(e, 'cloud');
      if (lock) {
        setToolPwdModal({ lock, retry: runConvert });
      }
      setConvErr(e.message || '转换失败');
      setConvBusy(false);
    }
  };

  const cancelConvert = async () => {
    const jid = convJob?.id || convJobIdRef.current;
    if (!jid) {
      convUploadAbortRef.current?.abort();
      return;
    }
    await cancelConvertById(jid);
  };

  const runExportPDF = async () => {
    if (!pdfMarkdown.trim()) return;
    setConvErr('');
    setConvBusy(true);
    const taskId = taskStatus.start({ title: `工作台导出 PDF《${pdfTitle || 'logos_export'}》`, detail: '正在渲染排版…' });
    try {
      const res = await api.executeTool('doc_convert', {
        mode: 'export_pdf',
        title: pdfTitle,
        author: pdfAuthor,
        markdown_content: pdfMarkdown,
      });
      setConvRes(res);
      if (res.data?.pdf_url) {
        dispatchOpenFilePreview({
          filename: `${pdfTitle || 'logos_export'}.pdf`,
          url: resolveArtifactUrl(res.data.pdf_url),
          mimeType: 'application/pdf',
          exportPdfMeta: {
            pdf_url: res.data.pdf_url,
            pdf_path: res.data.pdf_path,
            filename: `${pdfTitle || 'logos_export'}.pdf`,
          },
        });
      }
      taskStatus.finish(taskId, '工作台 PDF 导出完成');
    } catch (e: any) {
      taskStatus.fail(taskId, e?.message || 'PDF 导出失败');
      setConvErr(e.message || 'PDF 导出失败');
    } finally {
      setConvBusy(false);
    }
  };

  const runSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!searchQ.trim()) return;
    setSearchErr('');
    setSearchBusy(true);
    const ctrl = new AbortController();
    const taskId = taskStatus.start({
      title: '聚合检索',
      detail: `正在检索：${searchQ.trim()}`,
      onCancel: () => ctrl.abort(),
    });
    try {
      const msPrefs = loadMetaSearchPrefs();
      const presetsList = getEffectiveMetaSearchPresets(msPrefs);
      const activeCombo = presetsList.find((p) => p.id === searchPreset);
      const res = await api.executeTool('meta_search', {
        query: searchQ.trim(),
        preset: searchPreset,
        limit: activeCombo?.limit || msPrefs.default_limit,
        metasearch: msPrefs,
      }, 'user', ctrl.signal);
      if (ctrl.signal.aborted) return;
      setSearchRes(res);
      taskStatus.finish(taskId, `聚合检索完成：${searchQ.trim()}`);
    } catch (err: any) {
      if (ctrl.signal.aborted || err?.name === 'AbortError') {
        taskStatus.cancel(taskId, '已取消聚合检索');
      } else {
        taskStatus.fail(taskId, err?.message || '搜索失败');
        setSearchErr(err.message || '搜索失败');
      }
    } finally {
      setSearchBusy(false);
    }
  };

  const downloadSVG = async () => {
    setDiagErr('');
    try {
      const xml = await renderDiagramToSVGString(diagEngine, diagCode, theme, diagTitle);
      const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
      const res = await saveBlobToDevice(blob, `${diagTitle || diagEngine}.svg`);
      if (res.savedPath) dialog.toast(`已保存 SVG：${res.savedPath}`, 'success');
    } catch (e: any) {
      setDiagErr(e?.message || '导出 SVG 失败');
    }
  };

  const renderDiagramPNGBlob = async (): Promise<Blob | null> => {
    const xml = await renderDiagramToSVGString(diagEngine, diagCode, theme, diagTitle);
    const doc = new DOMParser().parseFromString(xml, 'image/svg+xml');
    const svgEl = doc.documentElement;
    const vb = svgEl.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
    const attrW = Number.parseFloat(svgEl.getAttribute('width') || '');
    const attrH = Number.parseFloat(svgEl.getAttribute('height') || '');
    const w = Math.max(200, Math.round((vb && vb.length === 4 && vb[2] > 0 ? vb[2] : attrW) || 640));
    const h = Math.max(120, Math.round((vb && vb.length === 4 && vb[3] > 0 ? vb[3] : attrH) || 400));
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = w * scale;
        canvas.height = h * scale;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(null);
          return;
        }
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob((pngBlob) => {
          URL.revokeObjectURL(url);
          resolve(pngBlob);
        }, 'image/png');
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  };

  const downloadPNG = async () => {
    setDiagErr('');
    try {
      const pngBlob = await renderDiagramPNGBlob();
      if (!pngBlob) return;
      const res = await saveBlobToDevice(pngBlob, `${diagTitle || diagEngine}.png`);
      if (res.savedPath) dialog.toast(`已保存 PNG：${res.savedPath}`, 'success');
    } catch (e: any) {
      setDiagErr(e?.message || '导出 PNG 失败');
    }
  };

  const sharePNGToZone = async () => {
    if (!onShareImageBlob) return;
    setDiagErr('');
    try {
      const pngBlob = await renderDiagramPNGBlob();
      if (!pngBlob) return;
      const title = (diagTitle || diagEngine || '图解作品').trim();
      const file = new File([pngBlob], `${title}.png`, { type: 'image/png' });
      const previewUrl = URL.createObjectURL(pngBlob);
      onShareImageBlob(file, previewUrl, title);
    } catch (e: any) {
      setDiagErr(e?.message || '准备共享图像失败');
    }
  };

  const saveReplaceDocDiagram = async () => {
    if (!diagReplaceSource || !onReplaceInDoc || diagReplaceBusy) return;
    setDiagErr('');
    setDiagReplaceBusy(true);
    try {
      const ok = await onReplaceInDoc(diagReplaceSource, diagEngine, diagCode);
      if (ok) {
        setDiagReplaceSource(null);
      }
    } finally {
      setDiagReplaceBusy(false);
    }
  };

  useEffect(() => {
    if (
      (activeTab as string) === 'custom' ||
      (activeTab === 'calculator' && !workbenchTools.calculator) ||
      (activeTab === 'planner' && !workbenchTools.planner) ||
      (activeTab === 'scheduler' && !workbenchTools.scheduler) ||
      (activeTab === 'infovault' && !workbenchTools.infovault) ||
      (activeTab === 'resume' && !workbenchTools.resume) ||
      (activeTab === 'quiz' && !workbenchTools.quiz) ||
      (activeTab === 'memory' && !workbenchTools.memory) ||
      (activeTab === 'teaching' && (IS_PORTABLE_EDITION || !workbenchTools.teaching)) ||
      (activeTab === 'collab' && (IS_PORTABLE_EDITION || !workbenchTools.collab))
    ) {
      onTabChange('toolbox');
    }
  }, [
    activeTab,
    workbenchTools.calculator,
    workbenchTools.planner,
    workbenchTools.scheduler,
    workbenchTools.infovault,
    workbenchTools.resume,
    workbenchTools.quiz,
    workbenchTools.memory,
    workbenchTools.teaching,
    workbenchTools.collab,
    onTabChange,
  ]);

  return (
    <div className="tool-workbench">
      {activeTab !== 'toolbox' && (
        <div className="wb-active-topbar">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onTabChange('toolbox')}
            aria-label={tx('返回工作台', 'Back to Workbench')}
          >
            <ArrowLeft size={14} /> {tx('工作台', 'Workbench')}
          </button>
          <span className="wb-active-title">{getCanonicalToolName(activeTab, lang)}</span>
        </div>
      )}

      <div className="tool-body">
        {activeTab === 'doc_convert' && (
          <>
            <div
              className="msg-bubble"
              style={{
                alignSelf: 'stretch',
                borderColor: convDragOver ? 'var(--accent)' : undefined,
              }}
              onDragOver={(e) => {
                if (convDir !== 'import') return;
                if (Array.from(e.dataTransfer.types).includes('Files')) {
                  e.preventDefault();
                  e.stopPropagation();
                  setConvDragOver(true);
                }
              }}
              onDragLeave={() => setConvDragOver(false)}
              onDrop={(e) => {
                if (convDir !== 'import') return;
                const file = e.dataTransfer.files?.[0];
                if (file) {
                  e.preventDefault();
                  e.stopPropagation();
                  setConvDragOver(false);
                  void handleFileUpload(file);
                }
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className={`btn btn-sm ${convDir === 'import' ? 'btn-primary' : ''}`}
                    onClick={() => { setConvDir('import'); setConvRes(null); setConvErr(''); }}
                  >
                    <FileUp size={13} /> {tx('导入转换', 'Import & Convert')}
                  </button>
                  <button
                    className={`btn btn-sm ${convDir === 'export_pdf' ? 'btn-primary' : ''}`}
                    onClick={() => { setConvDir('export_pdf'); setConvRes(null); setConvErr(''); }}
                  >
                    <FileDown size={13} /> {tx('导出 PDF', 'Export PDF')}
                  </button>
                </div>

                {convDir === 'import' && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <CustomSelect className="select" style={{ width: 'auto', minWidth: 148 }} sheetTitle={tx('选择识别模式', 'Recognition Mode')} value={convMode} onChange={(e) => setConvMode(e.target.value)}>
                      <option value="auto">{tx('智能混合', 'Auto Hybrid')}</option>
                      <option value="formula">{tx('纯公式识别', 'Formulas Only')}</option>
                      <option value="fast_ocr">{tx('纯文字 OCR', 'Fast Text OCR')}</option>
                      <option value="fast">{tx('PDF 原生提取', 'PDF Native Extract')}</option>
                      <option value="ocr_all">{tx('PDF 深度 OCR', 'PDF Deep OCR')}</option>
                    </CustomSelect>
                    <input
                      className="input"
                      style={{ width: 150 }}
                      value={pageRange}
                      onChange={(e) => setPageRange(e.target.value)}
                      placeholder={tx('页码区间 如 1-5,8', 'Pages e.g. 1-5,8')}
                      title={tx('仅 PDF 生效，支持如 1-3,5 或 4-', 'PDF page range, e.g. 1-3,5')}
                    />
                  </div>
                )}
              </div>

              {convDir === 'import' ? (
                <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={convBusy}
                    onClick={async () => {
                      const picked = await pickDesktopFileAsFile();
                      if (picked === 'fallback') {
                        const inp = document.getElementById('logos-doc-convert-file-input') as HTMLInputElement | null;
                        inp?.click();
                      } else if (picked) {
                        void handleFileUpload(picked);
                      }
                    }}
                  >
                    <FileUp size={15} /> {tx('选择图像 / PDF / Word / PPT / Excel', 'Select Image / PDF / Office')}
                  </button>
                  <input
                    id="logos-doc-convert-file-input"
                    type="file"
                    hidden
                    accept=".png,.jpg,.jpeg,.webp,.bmp,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileUpload(f);
                      e.target.value = '';
                    }}
                  />

                  {window.LogosAndroidBridge?.takePhoto && (
                    <button className="btn" onClick={() => window.LogosAndroidBridge?.takePhoto?.()}>
                      <Camera size={15} /> {tx('拍照识题', 'Camera OCR')}
                    </button>
                  )}

                  {convFile && (
                    <>
                      <button
                        type="button"
                        className="btn"
                        onClick={() =>
                          dispatchOpenFilePreview({
                            filename: convFile.filename,
                            file: convFile.localFile,
                            scope: convFile.rel_path ? 'uploads' : undefined,
                            relPath: convFile.rel_path,
                            url: convFile.rel_path ? api.getCloudStorageDownloadUrl('uploads', convFile.rel_path, false) : undefined,
                          })
                        }
                      >
                        <Eye size={14} /> {tx('预览源文件', 'Preview Source')}
                      </button>
                      <button className="btn" disabled={convBusy} onClick={runConvert}>
                        <Play size={14} /> {convBusy ? tx('识别转换中...', 'Converting...') : `${tx('重新转换:', 'Re-convert:')} ${convFile.filename}`}
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      className="input"
                      style={{ flex: 1, minWidth: 160 }}
                      value={pdfTitle}
                      onChange={(e) => setPdfTitle(e.target.value)}
                      placeholder={tx('PDF 文档标题', 'PDF Title')}
                    />
                    <input
                      className="input"
                      style={{ width: 140 }}
                      value={pdfAuthor}
                      onChange={(e) => setPdfAuthor(e.target.value)}
                      placeholder={tx('作者', 'Author')}
                    />
                    {hasActiveDoc && activeDocContent && (
                      <button
                        className="btn btn-sm"
                        onClick={() => {
                          setPdfTitle(activeDocTitle || 'Logos Document');
                          setPdfMarkdown(activeDocContent);
                        }}
                      >
                        {tx('载入当前知识库文档', 'Load Active Doc')}
                      </button>
                    )}
                    <button className="btn btn-primary" disabled={convBusy} onClick={runExportPDF}>
                      <FileDown size={14} /> {convBusy ? tx('正在排版生成 PDF...', 'Generating PDF...') : tx('导出为 PDF', 'Export PDF')}
                    </button>
                  </div>
                  <textarea
                    className="textarea mono"
                    rows={8}
                    value={pdfMarkdown}
                    onChange={(e) => setPdfMarkdown(e.target.value)}
                    placeholder={tx('输入 Markdown + LaTeX + 图形代码块内容，一键导出 A4 排版 PDF...', 'Enter Markdown + LaTeX + diagram blocks to export formatted A4 PDF...')}
                  />
                </div>
              )}

              {convErr && <div style={{ color: 'var(--danger)', marginTop: 10, fontSize: 13 }}>{convErr}</div>}
            </div>

            {convBusy && (
              <div className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
                    {uploadProgress !== null
                      ? `正在流式上传文件 (${uploadProgress}%)...`
                      : convJob
                        ? `${convJob.stage || '正在云端分片解析'}${convJob.total_pages > 0 ? ` · 第 ${convJob.processed_pages}/${convJob.total_pages} 页` : ''} (${convJob.progress}%)`
                        : '正在处理中，请稍候...'}
                  </span>
                  {convJob?.status === 'running' && (
                    <button type="button" className="btn btn-sm" onClick={() => void cancelConvert()}>
                      <X size={13} /> 取消任务
                    </button>
                  )}
                </div>
                <div style={{ width: '100%', height: 6, borderRadius: 999, background: 'var(--border)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.max(4, Math.min(100, uploadProgress !== null ? uploadProgress : (convJob?.progress ?? 12)))}%`,
                      height: '100%',
                      background: 'var(--accent)',
                      transition: 'width 0.25s ease',
                    }}
                  />
                </div>
              </div>
            )}

            {convRes && (
              <div className="diagram-card" style={{ margin: 0 }}>
                <div className="diagram-card-head" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <span>
                    {convRes.summary} · {convRes.duration_ms}ms
                    {Array.isArray(convRes.data?.extracted_figures) && convRes.data.extracted_figures.length > 0
                      ? (() => {
                          const totalFigs = convRes.data!.extracted_figures.length;
                          const converted = typeof convRes.data?.diagram_converted_count === 'number' ? convRes.data.diagram_converted_count : 0;
                          const preserved = typeof convRes.data?.preserved_image_count === 'number' ? convRes.data.preserved_image_count : Math.max(0, totalFigs - converted);
                          return tx(
                            ` · 图像 ${totalFigs} 张（转绘图 ${converted} / 原样保留 ${preserved}）`,
                            ` · ${totalFigs} figures (${converted} converted / ${preserved} kept original)`,
                          );
                        })()
                      : ''}
                  </span>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {convRes.data?.pdf_url ? (
                      <>
                        <button
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            dispatchOpenFilePreview({
                              filename: `${pdfTitle || 'logos_export'}.pdf`,
                              url: resolveArtifactUrl(convRes.data!.pdf_url),
                              mimeType: 'application/pdf',
                              exportPdfMeta: {
                                pdf_url: convRes.data!.pdf_url,
                                pdf_path: convRes.data!.pdf_path,
                                filename: `${pdfTitle || 'logos_export'}.pdf`,
                              },
                            })
                          }
                        >
                          <Eye size={13} /> {tx('在程序内查看', 'Preview in App')}
                        </button>
                        <button
                          className="btn btn-sm"
                          onClick={() =>
                            handlePDFExportDelivery({
                              pdf_url: convRes.data!.pdf_url,
                              pdf_path: convRes.data!.pdf_path,
                              filename: `${pdfTitle || 'logos_export'}.pdf`,
                            })
                          }
                        >
                          <FolderOpen size={13} /> {tx('保存到本地', 'Save Locally')}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            onCreateDocFromTool(
                              (convFile?.filename || tx('转换文档', 'Converted Document')).replace(/\.[^.]+$/, ''),
                              convRes.markdown_snippet || '',
                            )
                          }
                        >
                          <PlusCircle size={13} /> {tx('存为知识库文档', 'Save as KB Doc')}
                        </button>
                        {hasActiveDoc && (
                          <button
                            className="btn btn-sm"
                            onClick={() => onInsertToDoc('\n\n' + (convRes.markdown_snippet || ''))}
                          >
                            {tx('插入当前文档', 'Insert into Doc')}
                          </button>
                        )}
                        <button
                          className="btn btn-sm"
                          onClick={() =>
                            onSendToAssistant(
                              tx(
                                `请帮我校验并整理以下通过文档转换器提取的 Markdown+LaTeX 内容：\n\n${convRes.markdown_snippet || ''}`,
                                `Please review and organize the following Markdown+LaTeX content extracted by Doc Converter:\n\n${convRes.markdown_snippet || ''}`,
                              ),
                            )
                          }
                        >
                          <MessageSquarePlus size={13} /> {tx('发给助手整理', 'Send to Assistant')}
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {!convRes.data?.pdf_url && (
                  <div style={{ padding: 16 }}>
                    <MarkdownLatexView content={convRes.markdown_snippet || ''} theme={theme} />
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {activeTab === 'meta_search' && (
          <>
            <form onSubmit={runSearch} className="msg-bubble" style={{ alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 220 }}
                  placeholder={tx('输入关键词进行多引擎检索...', 'Enter keywords for multi-engine search...')}
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                />
                <CustomSelect
                  className="select"
                  style={{ width: 'auto', minWidth: 165 }}
                  sheetTitle={tx('选择搜索引擎组合', 'Select Engine Combination')}
                  value={searchPresets.some((p) => p.id === searchPreset) ? searchPreset : searchPresets[0]?.id || 'all'}
                  onChange={(e) => setSearchPreset(e.target.value)}
                >
                  {searchPresets.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {localizeMetaSearchLabel(pr.name)} ({pr.engines.length})
                    </option>
                  ))}
                </CustomSelect>
                <button className="btn btn-primary" type="submit" disabled={searchBusy}>
                  <Search size={15} /> {searchBusy ? tx('检索中...', 'Searching...') : tx('聚合搜索', 'Search')}
                </button>
              </div>
              {searchErr && <div style={{ color: 'var(--danger)', fontSize: 13 }}>{searchErr}</div>}
            </form>

            {searchRes && (
              <>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {(searchRes.data?.engines || []).map((st: any) => (
                    <span
                      key={st.engine}
                      className={`badge ${st.error ? 'badge-warn' : 'badge-ok'}`}
                      title={st.error || tx('{{count}} 条 · {{ms}}ms', '{{count}} items · {{ms}}ms', { count: st.count, ms: st.duration_ms })}
                    >
                      {st.engine}: {st.error ? tx('跳过', 'Skipped') : `${st.count}${tx('条', '')} (${st.duration_ms}ms)`}
                    </span>
                  ))}
                  <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                    {hasActiveDoc && (
                      <button
                        className="btn btn-sm"
                        onClick={() => onInsertToDoc('\n\n' + (searchRes.markdown_snippet || ''))}
                      >
                        {tx('插入引用至笔记', 'Insert Citations')}
                      </button>
                    )}
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        onSendToAssistant(
                          `请基于以下聚合搜索引擎结果，给出结构化总结与参考来源：\n\n${searchRes.markdown_snippet || ''}`,
                        )
                      }
                    >
                      <Sparkles size={13} /> {tx('让助手深度总结', 'Summarize with AI')}
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {(searchRes.data?.results || []).map((r: any, idx: number) => (
                    <div key={idx} className="msg-bubble" style={{ alignSelf: 'stretch' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <a href={r.url} target="_blank" rel="noreferrer" style={{ fontWeight: 600, fontSize: 14, color: 'var(--accent)' }}>
                          {idx + 1}. {r.title}
                        </a>
                        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                          {(r.engines || []).map((eng: string) => (
                            <span key={eng} className="badge">{eng}</span>
                          ))}
                        </div>
                      </div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {r.url}
                      </div>
                      {r.snippet && (
                        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 6, lineHeight: 1.55 }}>
                          {r.snippet}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {activeTab === 'diagram_render' && (
          <>
            <div
              className="msg-bubble"
              style={{
                alignSelf: 'stretch',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                borderColor: diagDragOver ? 'var(--accent)' : undefined,
              }}
              onDragOver={(e) => {
                if (diagMode !== 'from_image') return;
                if (Array.from(e.dataTransfer.types).includes('Files')) {
                  e.preventDefault();
                  e.stopPropagation();
                  setDiagDragOver(true);
                }
              }}
              onDragLeave={() => setDiagDragOver(false)}
              onDrop={(e) => {
                if (diagMode !== 'from_image') return;
                const file = e.dataTransfer.files?.[0];
                if (file) {
                  e.preventDefault();
                  e.stopPropagation();
                  setDiagDragOver(false);
                  void handleDiagImageUpload(file);
                }
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    className={`btn btn-sm ${diagMode === 'visual' ? 'btn-primary' : ''}`}
                    onClick={() => setDiagMode('visual')}
                  >
                    <PenTool size={13} /> {tx('可视化', 'Visual')}
                  </button>
                  <button
                    className={`btn btn-sm ${diagMode === 'code' ? 'btn-primary' : ''}`}
                    onClick={() => setDiagMode('code')}
                  >
                    <Code2 size={13} /> {tx('源码', 'Code')}
                  </button>
                  <button
                    className={`btn btn-sm ${diagMode === 'from_image' ? 'btn-primary' : ''}`}
                    onClick={() => setDiagMode('from_image')}
                  >
                    <ImageIcon size={13} /> {tx('图片转码', 'From Image')}
                  </button>
                </div>

                {diagReplaceSource && onReplaceInDoc ? (
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className="diag-source-pill">
                      <FileText size={12} />
                      <span>{diagReplaceSource.docTitle}</span>
                      <button
                        type="button"
                        onClick={() => setDiagReplaceSource(null)}
                        title={tx('解除原图关联', 'Unlink source diagram')}
                      >
                        <X size={11} />
                      </button>
                    </span>
                    <button
                      className="btn btn-sm btn-primary"
                      disabled={diagReplaceBusy}
                      onClick={() => void saveReplaceDocDiagram()}
                    >
                      <Save size={13} /> {diagReplaceBusy ? tx('保存中...', 'Saving...') : tx('保存替换原图', 'Replace in Doc')}
                    </button>
                  </div>
                ) : diagMode === 'from_image' && diagImgSummary ? (
                  <span className="badge badge-ok" style={{ fontSize: 11 }}>{diagImgSummary}</span>
                ) : null}
              </div>

              {diagMode === 'from_image' && (
                <div className="diag-img-dropzone">
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={diagImgBusy}
                      onClick={async () => {
                        const picked = await pickDesktopFileAsFile();
                        if (picked === 'fallback') {
                          const inp = document.getElementById('logos-diag-img-file-input') as HTMLInputElement | null;
                          inp?.click();
                        } else if (picked) {
                          void handleDiagImageUpload(picked);
                        }
                      }}
                    >
                      <FileUp size={13} /> {tx('选择图片', 'Choose Image')}
                    </button>
                    <input
                      id="logos-diag-img-file-input"
                      type="file"
                      hidden
                      accept=".png,.jpg,.jpeg,.webp,.bmp"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleDiagImageUpload(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      className="btn btn-sm"
                      disabled={diagImgBusy}
                      onClick={() => void handleDiagClipboardPaste()}
                      title={tx('粘贴图片 (Ctrl+V)', 'Paste image (Ctrl+V)')}
                    >
                      <ClipboardPaste size={13} /> {tx('粘贴', 'Paste')}
                    </button>
                    {window.LogosAndroidBridge?.takePhoto && (
                      <button className="btn btn-sm" onClick={() => window.LogosAndroidBridge?.takePhoto?.()}>
                        <Camera size={13} /> {tx('拍照', 'Camera')}
                      </button>
                    )}
                    <CustomSelect
                      className="select"
                      style={{ width: 'auto', minWidth: 156 }}
                      sheetTitle={tx('选择目标图形引擎', 'Select Target Engine')}
                      value={diagImgTarget}
                      onChange={(e) => setDiagImgTarget(e.target.value)}
                    >
                      <option value="auto">{tx('自动识别', 'Auto Detect')}</option>
                      <option value="d2">{tx('D2Go · 方框图', 'D2Go · Block Diagram')}</option>
                      <option value="mermaid">{tx('Mermaid · 流程图', 'Mermaid · Flowchart')}</option>
                      <option value="mathplot">{tx('MathPlot2D · 2D函数', 'MathPlot2D · 2D Plot')}</option>
                      <option value="geometry">{tx('Geometry · 几何作图', 'Geometry · Construction')}</option>
                      <option value="mechanics">{tx('Mechanics · 电学-力学图', 'Mechanics · Circuit/Mech')}</option>
                      <option value="chemistry">{tx('Chemistry · 化学实验装置', 'Chemistry · Apparatus')}</option>
                      <option value="geology">{tx('Geology · 地质学绘图', 'Geology · Profile')}</option>
                      <option value="block">{tx('Block · 控制学方框图', 'Block · Control Block')}</option>
                      <option value="sfg">{tx('SFG · 信号流图', 'SFG · Signal Flow')}</option>
                      <option value="draw">{tx('Draw · 自定义绘图', 'Draw · Freehand')}</option>
                    </CustomSelect>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--text-muted)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={diagImgUseLLM}
                        onChange={(e) => setDiagImgUseLLM(e.target.checked)}
                      />
                      {tx('AI 识图', 'AI Vision')}
                    </label>
                    {diagImgUseLLM && (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        <ModelRoutePicker
                          compact
                          ownerKey={cloudUser?.id || 'guest'}
                          featureKey="diagram_vision"
                          value={diagModelRoute}
                          onChange={setDiagModelRoute}
                        />
                        <input
                          className="input mono"
                          style={{ width: 150, padding: '4px 8px', fontSize: 11.5 }}
                          value={diagImgVisionModel}
                          onChange={(e) => {
                            setDiagImgVisionModel(e.target.value);
                            localStorage.setItem('logos_diag_vision_model', e.target.value);
                          }}
                          placeholder={tx('或覆盖视觉模型ID', 'Override vision model ID')}
                        />
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      className="input"
                      style={{ flex: 1, minWidth: 180 }}
                      value={diagImgHints}
                      onChange={(e) => setDiagImgHints(e.target.value)}
                      placeholder={tx('补充说明（可选）', 'Additional notes (optional)')}
                    />
                    {diagImgFile && (
                      <button className="btn btn-sm btn-primary" disabled={diagImgBusy} onClick={() => void rerunDiagImage()}>
                        <Play size={13} /> {diagImgBusy ? tx('识别中...', 'Recognizing...') : tx('重新识别', 'Recognize Again')}
                      </button>
                    )}
                  </div>

                  {diagImgFile?.previewUrl && (
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                      <img
                        src={diagImgFile.previewUrl}
                        alt={diagImgFile.filename}
                        style={{ maxHeight: 110, maxWidth: '100%', borderRadius: 6, border: '1px solid var(--border)', background: '#fff' }}
                      />
                      <span className="mono" style={{ fontSize: 12, color: diagErr ? 'var(--danger)' : 'var(--text-muted)' }}>
                        {diagImgBusy ? tx('识别中...', 'Recognizing...') : diagErr || diagImgFile.filename}
                      </span>
                      {diagImgSummary && !diagImgBusy && (
                        <button
                          className="btn btn-sm btn-primary"
                          onClick={() => setDiagMode('visual')}
                        >
                          <PenTool size={13} /> {tx('可视化编辑', 'Visual Edit')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <div className="diag-engine-dropdown" ref={engineMenuRef}>
                  <button
                    type="button"
                    className="select diag-engine-trigger"
                    aria-haspopup="listbox"
                    aria-expanded={engineMenuOpen}
                    onClick={() => setEngineMenuOpen((v) => !v)}
                  >
                    <span>{getDiagramEngineLabel(diagEngine)}</span>
                    <ChevronDown size={14} style={{ flexShrink: 0, color: 'var(--text-muted)' }} />
                  </button>
                  {engineMenuOpen && (
                    <div className="doc-ctx-menu diag-engine-menu" role="listbox">
                      {getDiagramEngineGroups().map((grp, gIdx) => (
                        <React.Fragment key={gIdx}>
                          {gIdx > 0 && <div className="doc-ctx-sep" />}
                          {grp.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              role="option"
                              aria-selected={diagEngine === opt.value}
                              className={`doc-ctx-item ${diagEngine === opt.value ? 'active' : ''}`}
                              onClick={() => {
                                const nextEng = opt.value;
                                setEngineMenuOpen(false);
                                setDiagErr('');
                                setDiagCtrlNote('');
                                const firstPreset = DIAGRAM_PRESETS.find((p) => p.engine === nextEng);
                                if (firstPreset && (diagMode === 'visual' || nextEng !== diagEngine)) {
                                  setDiagCode(firstPreset.code, nextEng);
                                  setDiagTitle(firstPreset.label.replace(/\s*\([^)]*\)$/, '').trim());
                                } else {
                                  setDiagEngine(nextEng);
                                }
                              }}
                            >
                              <span className="doc-ctx-item-left">{opt.label}</span>
                            </button>
                          ))}
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 160 }}
                  value={diagTitle}
                  onChange={(e) => setDiagTitle(e.target.value)}
                  placeholder={tx('标题', 'Title')}
                />
                {(diagEngine === 'block' || diagEngine === 'sfg') && (
                  <>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setDiagErr('');
                        if (diagEngine === 'block') {
                          const r = convertBlockToSFG(diagCode);
                          setDiagCode(r.code, 'sfg');
                          setDiagCtrlNote(tx('信号流图 · {{n}} 节点 / {{e}} 支路', 'Signal Flow Graph · {{n}} nodes / {{e}} branches', { n: r.model.nodes.length, e: r.model.edges.length }));
                        } else {
                          const r = convertSFGToBlock(diagCode);
                          setDiagCode(r.code, 'block');
                          setDiagCtrlNote(tx('控制方框图 · {{n}} 元素', 'Control Block Diagram · {{n}} blocks', { n: r.model.nodes.length }));
                        }
                      }}
                    >
                      <ArrowLeftRight size={13} /> {diagEngine === 'block' ? tx('转为信号流图', 'Convert to SFG') : tx('转为方框图', 'Convert to Block')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setDiagErr('');
                        const sr = simplifyControlDiagram(diagEngine as 'block' | 'sfg', diagCode);
                        setDiagCode(sr.simplifiedCode, diagEngine);
                        const fpList = sr.forwardPaths.map((p, i) => `$P_{${i + 1}}=${p.gain}$ ($\\Delta_{${i + 1}}=${p.cofactor}$)`).join('; ') || tx('无', 'None');
                        const loopList = sr.loops.map((l, i) => `$L_{${i + 1}}=${l.gain}$`).join('; ') || tx('无', 'None');
                        setDiagCtrlNote(
                          `$$T(s) = ${sr.transferFunction}$$\n- **${tx('前向通路', 'Forward Paths')} (${sr.forwardPaths.length}):** ${fpList}\n- **${tx('特征回路', 'Feedback Loops')} (${sr.loops.length}):** ${loopList}, $\\Delta = ${sr.delta}$`,
                        );
                      }}
                    >
                      <Sparkles size={13} /> {tx('化简·梅森求解', 'Simplify · Mason')}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => {
                    setDiagErr('');
                    setDiagCtrlNote('');
                    setDiagTitle('');
                    setDiagImgFile(null);
                    setDiagImgSummary('');
                    if (diagEngine === 'geology' || diagEngine === 'draw') {
                      setDiagCode('canvas 680 420');
                    } else {
                      setDiagCode('');
                    }
                  }}
                  title={tx('清空当前绘图源码与画布内容', 'Clear diagram code and canvas')}
                >
                  <Trash2 size={13} /> {tx('清空画布', 'Clear')}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => diagPreviewCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}
                >
                  <ArrowDown size={13} /> {tx('即时预览', 'Live Preview')}
                </button>
              </div>
              {diagCtrlNote && (
                <div
                  className="sde-ctrl-note"
                  style={{ fontSize: 12.5, padding: '8px 12px', borderRadius: 8, background: 'var(--accent-dim)', border: '1px solid var(--border-strong)' }}
                >
                  <MarkdownLatexView content={diagCtrlNote} theme={theme} />
                </div>
              )}

              {diagMode === 'visual' ? (
                <ScientificDiagramEditor
                  engine={diagEngine}
                  code={diagCode}
                  theme={theme}
                  onChangeCode={(nextCode) => setDiagCode(nextCode)}
                  onSwitchEngineCode={(nextEng, nextCode, nextTitle) => {
                    setDiagErr('');
                    setDiagCode(nextCode, nextEng);
                    if (nextTitle) setDiagTitle(nextTitle);
                  }}
                  canUndo={canUndoDiag}
                  canRedo={canRedoDiag}
                  onUndo={undoDiag}
                  onRedo={redoDiag}
                  onClearAll={() => {
                    setDiagTitle('');
                    setDiagCtrlNote('');
                  }}
                />
              ) : (
                <textarea
                  className="textarea mono"
                  rows={10}
                  value={diagCode}
                  onChange={(e) => {
                    setDiagCode(e.target.value);
                  }}
                />
              )}
              {diagErr && <div style={{ color: 'var(--danger)', fontSize: 13 }}>{diagErr}</div>}
            </div>

            <div ref={diagPreviewCardRef} className="diagram-card" style={{ margin: 0 }}>
              <div className="diagram-card-head" style={{ flexWrap: 'wrap', gap: 6 }}>
                <span>{tx('即时预览', 'Live Preview')} · {diagEngine.toUpperCase()}</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button className="btn btn-sm" onClick={() => void downloadSVG()}>
                    <Download size={13} /> {tx('导出 SVG', 'Export SVG')}
                  </button>
                  <button className="btn btn-sm" onClick={() => void downloadPNG()}>
                    <ImageIcon size={13} /> {tx('导出 PNG', 'Export PNG')}
                  </button>
                  {onShareImageBlob && (
                    <button
                      className="btn btn-sm"
                      onClick={() => void sharePNGToZone()}
                      title={tx('发布该图像到共享区', 'Share diagram to Shared Zone')}
                    >
                      <Share2 size={13} /> {tx('共享图像', 'Share Image')}
                    </button>
                  )}
                  {diagReplaceSource && onReplaceInDoc && (
                    <button
                      className="btn btn-sm btn-primary"
                      disabled={diagReplaceBusy}
                      onClick={() => void saveReplaceDocDiagram()}
                    >
                      <Save size={13} /> {diagReplaceBusy ? tx('保存中...', 'Saving...') : tx('保存替换原图', 'Replace in Doc')}
                    </button>
                  )}
                  {hasActiveDoc && (
                    <button
                      className={`btn btn-sm ${diagReplaceSource ? '' : 'btn-primary'}`}
                      onClick={() => onInsertToDoc(`\n\n\`\`\`${diagEngine}\n${diagCode}\n\`\`\`\n`)}
                    >
                      <PlusCircle size={13} /> {tx('插入当前文档', 'Insert into Doc')}
                    </button>
                  )}
                </div>
              </div>
              <div ref={diagPreviewRef} className="diagram-workbench-scroll">
                <MarkdownLatexView content={`\`\`\`${diagEngine}\n${diagCode}\n\`\`\``} theme={theme} />
              </div>
            </div>
          </>
        )}

        {activeTab === 'toolbox' && (
          <ToolboxPanel
            cloudUser={cloudUser}
            catalog={toolboxCatalog}
            localStatus={localToolboxStatus}
            loading={toolboxLoading}
            onRefresh={() => void onRefreshToolbox?.()}
            onInstall={async (id) => {
              if (onInstallTool) await onInstallTool(id);
            }}
            onUninstall={async (id, clearData) => {
              if (onUninstallTool) await onUninstallTool(id, clearData);
            }}
            onOpenTool={(tab) => onTabChange(tab)}
            onOpenDocs={onOpenToolDocs}
            onRequireAuth={onRequireAuth}
          />
        )}

        {workbenchTools.calculator && (visitedTools.calculator || activeTab === 'calculator') && (
          <ToolboxPluginMount
            toolId="calculator"
            catalog={toolboxCatalog}
            keepMounted
            active={activeTab === 'calculator'}
            onRefreshCatalog={onRefreshToolbox}
            pluginProps={{
              ownerKey,
              theme,
              hasActiveDoc,
              onInsertToDoc,
              onSendToAssistant,
              onPlotInDiagram: (engine: string, code: string, title?: string) => {
                setDiagCode(code, engine);
                if (title) setDiagTitle(title);
                setDiagMode('code');
                onTabChange('diagram_render');
              },
              prefill: prefillTool?.toolId === 'calculator' ? prefillTool.input : undefined,
            }}
          />
        )}

        {workbenchTools.planner && (visitedTools.planner || activeTab === 'planner') && (
          <ToolboxPluginMount
            toolId="planner"
            catalog={toolboxCatalog}
            keepMounted
            active={activeTab === 'planner'}
            onRefreshCatalog={onRefreshToolbox}
            pluginProps={{
              ownerKey,
              cloudUser,
              docs,
              books,
              allowArchivedTools,
              schedulerInstalled: workbenchTools.scheduler,
              onLoadDocContent,
              onCreateDocFromTool,
              onUpdateKBDoc,
              onOpenKBDoc,
              onOpenToolbox: () => onTabChange('toolbox'),
              onOpenScheduler: () => onTabChange('scheduler'),
              onSendToAssistant,
              prefill: prefillTool?.toolId === 'planner' ? prefillTool.input : undefined,
            }}
          />
        )}

        {workbenchTools.infovault && (visitedTools.infovault || activeTab === 'infovault') && (
          <ToolboxPluginMount
            toolId="infovault"
            catalog={toolboxCatalog}
            keepMounted
            active={activeTab === 'infovault'}
            onRefreshCatalog={onRefreshToolbox}
            pluginProps={{
              ownerKey,
              cloudUser,
              isMobileDevice,
              onSendToAssistant,
              onCreateDocFromTool,
              onOpenResume: workbenchTools.resume ? () => onTabChange('resume') : undefined,
            }}
          />
        )}

        {workbenchTools.scheduler && (
          <ToolboxPluginMount
            toolId="scheduler"
            catalog={toolboxCatalog}
            keepMounted
            active={activeTab === 'scheduler'}
            onRefreshCatalog={onRefreshToolbox}
            pluginProps={{
              ownerKey,
              cloudUser,
              docs,
              books,
              allowArchivedTools,
              plannerInstalled: workbenchTools.planner,
              onOpenKBDoc,
              onSendToAssistant,
              prefill: prefillTool?.toolId === 'scheduler' ? prefillTool.input : undefined,
            }}
          />
        )}

        {workbenchTools.quiz && (visitedTools.quiz || activeTab === 'quiz') && (
          <ToolboxPluginMount
            toolId="quiz"
            catalog={toolboxCatalog}
            keepMounted
            active={activeTab === 'quiz'}
            onRefreshCatalog={onRefreshToolbox}
            pluginProps={{
              ownerKey: cloudUser?.id || 'guest',
              theme,
              initialMarkdown: quizImportMd,
              initialImportNonce: quizImportNonce,
              docs: allowArchivedTools ? docs : docs.filter((d) => !isDocEffectivelyArchived(d, books)),
              books: allowArchivedTools ? books : books.filter((b) => !b.archived),
              activeDoc: activeDoc && (allowArchivedTools || !isDocEffectivelyArchived(activeDoc, books)) ? activeDoc : null,
              allowArchivedTools,
              onLoadDocContent,
              onSaveQuizResultDoc,
              onSendToAssistant,
              teachingSession: teachingQuizSession,
              onReturnToTeaching: () => onTabChange('teaching'),
              onTeachingQuizGraded: async (cbPayload: any, sess: TeachingQuizContextMeta) => {
                try {
                  const res = await api.submitTeachingQuizCallback(sess.courseId, cbPayload);
                  setTeachingQuizSession(null);
                  setTeachingAnalyzeTrigger((prev) => ({
                    courseId: sess.courseId,
                    lessonId: sess.lessonId,
                    prompt: res.ai_prompt,
                    seq: (prev?.seq || 0) + 1,
                  }));
                  onTabChange('teaching');
                } catch (e: any) {
                  console.warn('submitTeachingQuizCallback failed:', e);
                }
              },
            }}
          />
        )}

        {workbenchTools.resume && (visitedTools.resume || activeTab === 'resume') && (
          <ToolboxPluginMount
            toolId="resume"
            catalog={toolboxCatalog}
            keepMounted
            active={activeTab === 'resume'}
            onRefreshCatalog={onRefreshToolbox}
            pluginProps={{
              ownerKey,
              cloudUser,
              docs,
              books,
              allowArchivedTools,
              onLoadDocContent,
              onCreateDocFromTool,
              onUpdateKBDoc,
              onOpenKBDoc,
              onSendToAssistant,
              aiCommand: resumeAiCmd,
            }}
          />
        )}

        {workbenchTools.sage_quotes && (visitedTools.sage_quotes || activeTab === 'sage_quotes') && (
          <ToolboxPluginMount
            toolId="sage_quotes"
            catalog={toolboxCatalog}
            keepMounted
            active={activeTab === 'sage_quotes'}
            onRefreshCatalog={onRefreshToolbox}
            pluginProps={{
              ownerKey,
              cloudUser,
              docs,
              onLoadDocContent,
              onCreateDocFromTool,
              onUpdateKBDoc,
              onOpenKBDoc,
              prefill: prefillTool?.toolId === 'sage_quotes' ? prefillTool.input : undefined,
            }}
          />
        )}

        {workbenchTools.recorder && (visitedTools.recorder || activeTab === 'recorder') && (
          <ToolboxPluginMount
            toolId="recorder"
            catalog={toolboxCatalog}
            keepMounted
            active={activeTab === 'recorder'}
            onRefreshCatalog={onRefreshToolbox}
            pluginProps={{
              ownerKey,
              onInsertToDoc,
              onCreateDocFromTool,
              onSendToAssistant,
            }}
          />
        )}

        {workbenchTools.memory && (visitedTools.memory || activeTab === 'memory') && (
          <ToolboxPluginMount
            toolId="memory"
            catalog={toolboxCatalog}
            keepMounted
            active={activeTab === 'memory'}
            onRefreshCatalog={onRefreshToolbox}
            pluginProps={{
              ownerKey,
              isMobileDevice,
              docs,
              books,
              allowArchivedTools,
              onLoadDocContent,
              aiCommand: memoryAiCmd,
              onSendToAssistant,
            }}
          />
        )}

        {!IS_PORTABLE_EDITION && workbenchTools.teaching && (
          <ToolboxPluginMount
            toolId="teaching"
            catalog={toolboxCatalog}
            keepMounted
            active={activeTab === 'teaching'}
            onRefreshCatalog={onRefreshToolbox}
            pluginProps={{
              cloudUser,
              theme,
              docs: allowArchivedTools ? docs : docs.filter((d) => !isDocEffectivelyArchived(d, books)),
              books: allowArchivedTools ? books : books.filter((b) => !b.archived),
              prefillFriendId: teachingFriendPrefill,
              onConsumePrefillFriend: () => setTeachingFriendPrefill(''),
              onRequireAuth: () => onRequireAuth?.(),
              onOpenFriends,
              onOpenKBDoc,
              onKBRefresh,
              autoAnalyzeTrigger: teachingAnalyzeTrigger,
              onLaunchTeachingQuiz: (launch: any, courseTitle: string) => {
                if (!workbenchTools.quiz) return;
                setQuizImportMd(launch.markdown);
                setQuizImportNonce((n) => n + 1);
                setTeachingQuizSession({
                  courseId: launch.course_id,
                  courseTitle,
                  lessonId: launch.lesson_id,
                  lessonTitle: launch.lesson_title,
                  quizDocId: launch.quiz_doc_id,
                  quizTitle: launch.title,
                  mode: launch.mode,
                });
                onTabChange('quiz');
              },
              onOpenQuizDoc: (docId: string, ctx?: any) => {
                if (!workbenchTools.quiz) return;
                const fetchQuizContent = async (): Promise<{ title: string; content: string }> => {
                  if (ctx?.courseId) {
                    try {
                      const cd = await api.getTeachingCourseDoc(ctx.courseId, docId);
                      return { title: cd.title, content: cd.content_md };
                    } catch {
                      // fallback to legacy external KB doc if created prior to v1.9.0
                    }
                  }
                  const d = await api.getCloudDoc(docId);
                  return { title: d.title, content: d.content };
                };
                void fetchQuizContent()
                  .then((qDoc) => {
                    setQuizImportMd(qDoc.content);
                    setQuizImportNonce((n) => n + 1);
                    setTeachingQuizSession(
                      ctx
                        ? {
                            courseId: ctx.courseId,
                            courseTitle: ctx.courseTitle,
                            lessonId: ctx.lessonId,
                            lessonTitle: ctx.lessonTitle,
                            quizDocId: docId,
                            quizTitle: ctx.quizTitle || qDoc.title,
                            mode: 'per_question',
                          }
                        : null,
                    );
                    onTabChange('quiz');
                  })
                  .catch(() => {});
              },
            }}
          />
        )}

        {!IS_PORTABLE_EDITION && workbenchTools.collab && (visitedTools.collab || activeTab === 'collab') && (
          <ToolboxPluginMount
            toolId="collab"
            catalog={toolboxCatalog}
            keepMounted
            active={activeTab === 'collab'}
            onRefreshCatalog={onRefreshToolbox}
            pluginProps={{
              cloudUser,
              theme,
              docs: allowArchivedTools ? docs : docs.filter((d) => !isDocEffectivelyArchived(d, books)),
              books: allowArchivedTools ? books : books.filter((b) => !b.archived),
              prefillFriendId: collabFriendPrefill,
              onConsumePrefillFriend: () => setCollabFriendPrefill(''),
              onRequireAuth: () => onRequireAuth?.(),
              onOpenFriends,
              onKBRefresh,
            }}
          />
        )}

        {activeTab === 'history' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{tx('工具调用历史', 'Tool Execution History')}</span>
              <button className="btn btn-sm" onClick={loadHistory}>{tx('刷新', 'Refresh')}</button>
            </div>
            {history.length === 0 ? (
              <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-muted)' }}>{tx('暂无调用记录', 'No tool history yet')}</div>
            ) : (
              history.map((h) => (
                <div key={h.id} className="msg-bubble" style={{ alignSelf: 'stretch' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className={`badge ${h.caller === 'assistant' ? 'badge-warn' : 'badge-ok'}`}>
                        {h.caller === 'assistant' ? tx('🤖 助手调用', '🤖 Assistant') : tx('👤 用户调用', '👤 User')}
                      </span>
                      <strong>{h.tool_id}</strong>
                      <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>{h.duration_ms}ms</span>
                      {h.created_at && (
                        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }} title={h.created_at}>
                          {formatChinaDateTime(h.created_at)}
                        </span>
                      )}
                    </div>
                    {h.tool_id !== 'web_download' && (
                      <button
                        className="btn btn-sm"
                        onClick={() => {
                          if (h.tool_id === 'doc_convert') onTabChange('doc_convert');
                          if (h.tool_id === 'meta_search') {
                            setSearchQ(h.input?.query || '');
                            setSearchRes(h.output);
                            onTabChange('meta_search');
                          }
                          if (h.tool_id === 'diagram_render' || h.tool_id === 'image_to_diagram') {
                            setDiagEngine(h.output?.data?.engine || h.input?.engine || 'sfg');
                            setDiagCode(h.output?.data?.code || h.input?.code || '');
                            if (h.tool_id === 'image_to_diagram') {
                              setDiagMode('from_image');
                            }
                            onTabChange('diagram_render');
                          }
                          if (h.tool_id === 'quiz_engine') {
                            setQuizImportMd(h.input?.markdown_content || '');
                            onTabChange('quiz');
                          }
                        }}
                      >
                        {tx('在工具台打开', 'Open in Workbench')}
                      </button>
                    )}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 6 }}>
                    {h.output?.summary || h.status}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <PasswordModal
        open={!!toolPwdModal}
        mode="unlock"
        targetType={toolPwdModal?.lock.target_type || 'vault'}
        targetId={toolPwdModal?.lock.target_id || ''}
        scope={toolPwdModal?.lock.scope || ''}
        relPath={toolPwdModal?.lock.rel_path || ''}
        title={toolPwdModal?.lock.title || toolPwdModal?.lock.rel_path || ''}
        storage={toolPwdModal?.lock.storage || 'cloud'}
        onClose={() => setToolPwdModal(null)}
        onSuccess={async () => {
          const retry = toolPwdModal?.retry;
          setToolPwdModal(null);
          if (retry) await retry();
        }}
      />
    </div>
  );
};
