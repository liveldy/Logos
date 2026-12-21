package share

import (
	"database/sql"
	"strings"
	"sync"
)

const OfficialDocsCollectionTitle = "Logos 官方文档"

var officialDocsOnceMu sync.Mutex

// EnsureOfficialDocsCollection guarantees a public approved "Logos 官方文档"
// collection exists in Shared Zone so Toolbox documentation links resolve cleanly.
// Existing approved collections remain untouched to preserve administrator edits.
func (m *Manager) EnsureOfficialDocsCollection() (string, error) {
	if m == nil || m.store == nil || m.store.DB == nil {
		return "", nil
	}
	officialDocsOnceMu.Lock()
	defer officialDocsOnceMu.Unlock()

	var existingID string
	err := m.store.DB.QueryRow(`
		SELECT id FROM share_items
		WHERE kind = 'collection' AND status = 'approved' AND title = ?
		ORDER BY updated_at DESC LIMIT 1`,
		OfficialDocsCollectionTitle,
	).Scan(&existingID)
	if err == nil && strings.TrimSpace(existingID) != "" {
		if existing, gErr := m.GetItem(existingID, "", true); gErr == nil && existing != nil && existing.CollectionMeta != nil {
			changed := false
			for bi := range existing.CollectionMeta.Books {
				for ci := range existing.CollectionMeta.Books[bi].Chapters {
					ch := &existing.CollectionMeta.Books[bi].Chapters[ci]
					switch ch.Path {
					case "calculator-guide.md":
						if !strings.Contains(ch.Content, "## 7. 完整内置函数") {
							ch.Content = bt(rawDocCalculatorGuide)
							changed = true
						}
					case "resume-spec.md":
						if strings.Contains(ch.Content, "支持滚轮/滑块放缩") || strings.Contains(ch.Content, "包裹单一") {
							ch.Content = bt(rawDocResumeSpec)
							changed = true
						}
					}
				}
			}
			if changed {
				_, _ = m.UpdateOwnedItemWithOptions(existingID, existing.AuthorID, UpdateOwnedShareInput{
					CollectionMeta: existing.CollectionMeta,
				}, CreateOptions{AutoApprove: true, IsAdmin: true})
			}
		}
		return existingID, nil
	}
	if err != nil && err != sql.ErrNoRows {
		return "", err
	}

	authorID := "u_logos_official"
	authorName := "Logos Official"
	var admID, admName string
	if uErr := m.store.DB.QueryRow(`
		SELECT id, COALESCE(NULLIF(display_name,''), NULLIF(username,''), 'Logos Admin')
		FROM users
		WHERE LOWER(role) IN ('top_admin','admin') OR is_top_admin = 1 OR is_admin = 1
		ORDER BY is_top_admin DESC, created_at ASC LIMIT 1`,
	).Scan(&admID, &admName); uErr == nil && strings.TrimSpace(admID) != "" {
		authorID = admID
		authorName = admName
	}

	item, createErr := m.CreateCollectionWithOptions(
		authorID,
		authorName,
		CreateCollectionInput{
			Title:       OfficialDocsCollectionTitle,
			Author:      authorName,
			Description: "知明 Logos 官方文档规范合集：涵盖 Logos Markdown 语法、科学绘图、计划表 (.plan.md)、简历 (.resume.md)、互动测验、词汇记忆与科学计算器完整使用规范。",
			Tags:        []string{"官方文档", "语法规范", "使用指南"},
			Books:       officialDocsBooks(),
		},
		CreateOptions{
			AutoApprove: true,
			IsAdmin:     true,
		},
	)
	if createErr != nil {
		return "", createErr
	}
	return item.ID, nil
}

func bt(raw string) string {
	return strings.ReplaceAll(raw, "__BT__", "`")
}

func officialDocsBooks() []ShareCollectionBook {
	return []ShareCollectionBook{
		{
			Title:       "核心排版与绘图规范",
			Author:      "Logos Official",
			Description: "知明 Logos Markdown 扩展语法、KaTeX 数学公式、代码块与全部科学绘图引擎语法。",
			Chapters: []ShareChapter{
				{
					Title:   "Logos Markdown 完整语法与文档规范",
					Path:    "logos-markdown.md",
					Content: bt(rawDocLogosMarkdown),
					Tags:    []string{"Markdown", "规范"},
				},
				{
					Title:   "Logos 科学绘图语法指南",
					Path:    "diagram-syntax.md",
					Content: bt(rawDocDiagramSyntax),
					Tags:    []string{"科学绘图", "DSL"},
				},
			},
		},
		{
			Title:       "工作台工具与扩展文档规范",
			Author:      "Logos Official",
			Description: "各工作台专有文档后缀格式、清单规则、测验标记与计算器联动说明。",
			Chapters: []ShareChapter{
				{
					Title:   "计划表 (.plan.md) 规范与语法指南",
					Path:    "planner-spec.plan.md",
					Content: bt(rawDocPlannerSpec),
					Tags:    []string{"计划表", ".plan.md"},
				},
				{
					Title:   "简历文档 (.resume.md) 规范与版式指南",
					Path:    "resume-spec.md",
					Content: bt(rawDocResumeSpec),
					Tags:    []string{"简历", ".resume.md"},
				},
				{
					Title:   "互动测验 Markdown 出题规范",
					Path:    "quiz-spec.md",
					Content: bt(rawDocQuizSpec),
					Tags:    []string{"互动测验", "出题规范"},
				},
				{
					Title:   "词汇记忆多列词表规范与曲线说明",
					Path:    "memory-spec.md",
					Content: bt(rawDocMemorySpec),
					Tags:    []string{"词汇记忆", "记忆曲线"},
				},
				{
					Title:   "科学计算器、符号 CAS 与绘图联动指南",
					Path:    "calculator-guide.md",
					Content: bt(rawDocCalculatorGuide),
					Tags:    []string{"科学计算器", "CAS", "科学绘图"},
				},
			},
		},
	}
}

const rawDocLogosMarkdown = `# Logos Markdown 完整语法与文档规范

> 适用范围：知明 Logos 知识库正文、双分栏/预览、工作台、共享区文档与评论、AI 对话与 PDF 导出。

## 1. 基础扩展行内与内部链接

基于 CommonMark + GFM（单换行 __BT__<br>__BT__、表格、删除线 __BT__~~text~~__BT__、任务列表 __BT__- [ ]__BT__ / __BT__- [x]__BT__、多级围栏嵌套）：

| 语法 | 说明 |
| :--- | :--- |
| __BT__==高亮文本==__BT__ | 行内荧光高亮（__BT__<mark>__BT__），首尾勿紧贴空白 |
| __BT__^[汉字|pīn yīn]__BT__ | 行内注音标标注（Ruby 假名/拼音注释） |
| __BT__[[目标文档]]__BT__ | 知识库双向内部链接（WikiLink），点击跳转到对应笔记 |
| __BT__![alt](url)__BT__ | 支持外链、__BT__logos-vault://...__BT__、__BT__/artifacts/...__BT__、__BT__data:image/...__BT__ |
| __BT__<img src="..." width="480" />__BT__ | 固定像素宽度图像，点击可大图预览 |

## 2. 数学公式（KaTeX）

- **行内公式**：__BT__$E = mc^2$__BT__ 或 __BT__\(E = mc^2\)__BT__（字面美元符写 __BT__\$__BT__）
- **块级公式**：__BT__$$ ... $$__BT__ 或 __BT__\[ ... \]__BT__，支持多行矩阵、__BT__\begin{cases}__BT__、积分与方程组

## 3. 常规代码块（语言、标题与交互）

对于常规编程语言（如 __BT__c__BT__、__BT__cpp__BT__、__BT__java__BT__、__BT__python__BT__、__BT__go__BT__、__BT__rust__BT__、__BT__ts__BT__、__BT__sql__BT__ 等，不含 Logos 绘图保留关键字），支持语言标注与 __BT__title="..."__BT__：

__BT____BT____BT____BT__markdown
__BT____BT____BT__java title="hello world"
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, Logos!");
    }
}
__BT____BT____BT__
__BT____BT____BT____BT__

渲染视图右上角自带 **切换自动换行** 与 **复制代码** 按钮，PDF 导出时同步保留语言与标题头。

## 4. 文档分类与安全归属

- **常规文档**：__BT__.md__BT__
- **计划表衍生格式**：__BT__.plan.md__BT__（与普通 Markdown 混排）
- **简历专用格式**：__BT__.resume.md__BT__（纯结构化简历块，不含杂项正文）
- **层级容器**：__BT__合集 (Collection)__BT__ 可容纳多本 __BT__书籍 (Book)__BT__ 与多篇独立 __BT__文档 (Document)__BT__；设密后的合集、书籍或文档及其下属条目不可共享。
`

const rawDocDiagramSyntax = `# Logos 科学绘图语法指南

> 在三反引号后紧跟 Logos 绘图引擎标识即可实时渲染高清矢量图表；知识库、共享区与 PDF 导出均保持 SVG 实例级样式隔离与主题自适应。

## 1. 二维交互式函数图像 __BT__mathplot__BT__

支持极简表达式 __BT__y = sin(x) * exp(-0.2*x)__BT__ 或标准 JSON（推荐与科学计算器联动时使用 JSON）：

__BT____BT____BT__mathplot
{
  "title": "阻尼振荡包络",
  "caption": "f(x) = exp(-0.25*x) * cos(4*x)",
  "xDomain": [-0.5, 8],
  "yDomain": [-1.2, 1.2],
  "grid": true,
  "data": [
    { "fn": "exp(-0.25*x) * cos(4*x)", "color": "#0284c7" },
    { "fn": "exp(-0.25*x)", "color": "#94a3b8" }
  ],
  "points": [
    { "x": 0, "y": 1, "label": "P_0(0,1)", "color": "#ef4444" }
  ]
}
__BT____BT____BT__

## 2. 三维曲面与二维向量场 __BT__plot3d__BT__ / __BT__vectorfield__BT__

__BT__plot3d__BT__ 与 __BT__vectorfield__BT__ 使用标准 JSON 格式（支持 __BT__sin, cos, tan, exp, sqrt, abs, log, ln, atan, pow__BT__ 及 __BT__^ / **__BT__）：

__BT____BT____BT__plot3d
{
  "kind": "3d",
  "title": "z = sin(sqrt(x^2 + y^2))",
  "caption": "三维涟漪曲面",
  "expr": "sin(sqrt(x^2 + y^2))",
  "xlim": [-5, 5],
  "ylim": [-5, 5]
}
__BT____BT____BT__

__BT____BT____BT__vectorfield
{
  "kind": "vector_field",
  "title": "旋转向量场 F = (-y, x)",
  "u": "-y",
  "v": "x",
  "xlim": [-3, 3],
  "ylim": [-3, 3]
}
__BT____BT____BT__

## 3. 架构图与通用图表

- __BT__d2__BT__：服务端编译架构/系统框图（支持 __BT__direction: right__BT__、__BT__# title:__BT__）
- __BT__mermaid__BT__：流程图、时序图、状态图、甘特图（支持 __BT__%% title:__BT__ 与 __BT__$LaTeX$__BT__）
- __BT__vega-lite__BT__ / __BT__wavedrom__BT__：统计图表与数字逻辑波形 JSON

## 4. 工程、物理、化学与地质专用 DSL

- __BT__sfg__BT__ / __BT__block__BT__：控制理论信号流图（__BT__A -> B: G | top__BT__）与控制方框图
- __BT__circuit__BT__ / __BT__mechanics__BT__：电路原理图（__BT__resistor__BT__、__BT__inductor__BT__、__BT__capacitor__BT__、__BT__opamp__BT__、__BT__ac_source__BT__）与力学示意
- __BT__geometry__BT__：欧氏几何作图（__BT__point__BT__、__BT__segment__BT__、__BT__triangle__BT__、__BT__circle__BT__、__BT__angle__BT__）
- __BT__chemistry__BT__：化学实验装置与反应方程式 __BT__chem_eq__BT__
- __BT__geology__BT__：地质剖面图与地层图例（__BT__strata_rect__BT__、__BT__map_poly__BT__、__BT__geoline__BT__、__BT__legend__BT__）
- __BT__draw__BT__：自由矢量画板 DSL
`

const rawDocPlannerSpec = `# 计划表 (.plan.md) 规范与语法指南

> 计划表使用独立扩展名 __BT__.plan.md__BT__，同时完全兼容 Logos 常规 Markdown 标题、表格、公式与正文说明，适合个人日程与学习科研长期规划。

## 1. 任务条目核心语法

在 __BT__.plan.md__BT__ 文档中，使用标准复选框行声明结构化计划项，通过 __BT__| @键 值__BT__ 附加元数据：

__BT____BT____BT__markdown
## 本周核心计划

- [ ] **完成控制理论第三章推导与仿真** | @date 2026-12-20 | @time 09:30 | @end 11:30 | @priority high | @repeat weekly | @note 整理频域波特图 | @id pl_ctrl03
- [x] **校对实验数据集结构** | @date 2026-12-18 | @time 14:00 | @priority normal | @id pl_data01
__BT____BT____BT__

## 2. 支持字段说明

| 标签 | 含义与取值 | 示例 |
| :--- | :--- | :--- |
| __BT__- [ ]__BT__ / __BT__- [x]__BT__ | 待办 / 已完成状态；也可用 __BT__[-]__BT__ 表示进行中 | __BT__- [ ] **写周报**__BT__ |
| __BT__@date__BT__ | 计划日期（__BT__YYYY-MM-DD__BT__） | __BT__@date 2026-12-25__BT__ |
| __BT__@time__BT__ / __BT__@end__BT__ | 开始时间与结束时间（__BT__HH:MM__BT__） | __BT__@time 09:00 \| @end 10:30__BT__ |
| __BT__@priority__BT__ | 优先级：__BT__low__BT__ / __BT__normal__BT__ / __BT__high__BT__ / __BT__urgent__BT__ | __BT__@priority high__BT__ |
| __BT__@repeat__BT__ | 重复周期：__BT__once__BT__ / __BT__daily__BT__ / __BT__weekdays__BT__ / __BT__weekly__BT__ / __BT__monthly__BT__ | __BT__@repeat daily__BT__ |
| __BT__@note__BT__ | 备注说明 | __BT__@note 带齐实验记录本__BT__ |
| __BT__@bind__BT__ | 已绑定的「定时任务」ID（实现准点弹窗、响铃或自动唤醒助手） | __BT__@bind sched_xxx__BT__ |
| __BT__@id__BT__ | 计划项唯一标识（自动生成，不建议手改） | __BT__@id pl_xxx__BT__ |

## 3. 与助手 & 定时任务联动

- 安装「定时任务」工具后，可一键将任意计划项绑定为系统级后台定时提醒或自动助手工作流；
- 可直接让 Logos 助手读取或生成 __BT__.plan.md__BT__，批量拆解学习计划并排期。
`

const rawDocResumeSpec = `# 简历文档 (.resume.md) 规范与版式指南

> 简历文档采用独立后缀 __BT__.resume.md__BT__，属于纯结构化简历格式，整个文件仅用于描述简历栏位与内容，非简历围栏的无关文本将被自动忽略。

## 1. 基本结构

__BT__.resume.md__BT__ 文档使用单个 __BT__resume__BT__ 围栏代码段存放结构化 JSON，由核心元信息与分区模块（__BT__sections__BT__）组成：

__BT____BT____BT____BT__markdown
__BT____BT____BT__resume
{
  "meta": {
    "template": "classic_grid",
    "theme": "charcoal",
    "pageTitle": "个人简历"
  },
  "profile": {
    "name": "Gemini",
    "role": "AI 智能体 · 全栈工程与科研协作专家",
    "phone": "(+1) Gemini-AI",
    "email": "gemini@deepmind.example",
    "location": "Google DeepMind Research",
    "avatar": "logos-vault://private/avatar.png"
  },
  "sections": [ ... ]
}
__BT____BT____BT__
__BT____BT____BT____BT__

## 2. 内置精选版式（__BT__meta.template__BT__）

1. __BT__classic_grid__BT__：经典全框方格表版式（支持单元格合并指令 __BT__{rowspan=4;align=center}__BT__、__BT__{colspan=4}__BT__ 及嵌入式照片单元）
2. __BT__minimal_clean__BT__：极简居中横线双栏头部版式
3. __BT__split_modern__BT__：现代灰底分栏抬眉版式
4. __BT__academic_navy__BT__：深海蓝学术/考研成绩表版式
5. __BT__elegant_blue__BT__：清爽天蓝高信息密度版式

## 3. 单元格高级合并指令与图片资源

- **多指令合并写法**：在方格表单元格前使用大括号与**英文分号 ; 分隔**，如：
  - __BT__{rowspan=4;align=center}{{avatar}}__BT__：右侧证件照纵向跨 4 行并居中对齐
  - __BT__{colspan=4}南方理工大学__BT__：横向跨 4 列显示
- **图片资源**：__BT__profile.avatar__BT__ 与内嵌画像支持 __BT__https://...__BT__ 外链、相对/服务端资源路径，以及 Logos 资源仓链接（__BT__logos-vault://...__BT__）。
- **固定 A4 排版与浏览**：简历预览与 PDF 导出锁定标准 A4 物理比例与边框像素网格；桌面端支持鼠标滚轮自由放缩、按住画布拖动平移，移动端支持双指捏合缩放，并提供「适应 / 1:1 / 归位」快捷视图重置。
`

const rawDocQuizSpec = `# 互动测验 Markdown 出题规范

> 将规范格式的正文放入知识库或由 Logos 助手生成，即可直接在工作台「互动测验」导入开展交互答题、自动判分与 AI 错题解析。

## 1. 试卷头部元数据

可选在文首通过引用块指定总分或判断题符号风格：

__BT____BT____BT__markdown
> 总分: 100
> 判断标志: 对/错
__BT____BT____BT__

## 2. 多题型标准写法

通过题干首行的 __BT__[题型 | 分值]__BT__ 标签明确题型：

__BT____BT____BT__markdown
### 1. [单选 | 10分] 下列哪个工具用于 2D 交互式函数图像渲染？
A. wavedrom
B. mathplot
C. sfg
D. circuit
> 答案: B
> 解析: mathplot 基于 function-plot 渲染二维交互函数曲线与标注点。

### 2. [多选 | 15分] 以下哪些属于 Logos 合集（Collection）支持的功能？
A. 容纳多本书籍与独立文档
B. 设置访问密码并向下级联生效
C. 发布至共享区并导出合集 PDF
D. 自动突破权限加密共享
> 答案: A, B, C

### 3. [判断 | 10分] 计划表衍生文档使用 .plan.md 扩展名，支持与标准 Markdown 混用。
> 答案: 对

### 4. [填空 | 15分] 简历工具生成的专用文档扩展名为 ____，预览和导出锁定为固定 ____ 布局。
> 答案: .resume.md ; A4

### 5. [连线 | 20分] 将引擎标识与对应绘图类型连线：
- mermaid :: 流程图与时序图
- geology :: 地质剖面与地层岩性
- chemistry :: 化学实验装置与方程式
> 答案: 1-1, 2-2, 3-3

### 6. [排序 | 15分] 按软件发布流程先后排序：
- 本地单元测试与构建
- 跨平台产物打包
- 提交仓库与发布 Release
> 答案: 1, 2, 3

### 7. [简答 | 15分] 简述控制工程信号流图 __BT__sfg__BT__ 与方框图 __BT__block__BT__ 的区别。
> 答案: sfg 以节点与有向加权支路表示方程传递，block 则显式绘制方框环节与求和点。
__BT____BT____BT__
`

const rawDocMemorySpec = `# 词汇记忆多列词表规范与曲线说明

> 「词汇记忆」支持多列自由词表导入、艾宾浩斯遗忘曲线计划选词、三种默写/选择练习模式、桌面全屏专注、移动专用 26 键及牛津/柯林斯双词典即时查询。

## 1. 多列词表数据格式

至少需要 **2 列**（**最后一列固定为目标记忆词汇列**，前面 1 至多列均作为提示信息列，如汉译、音标、词性、例句）。支持：

1. **标准 Markdown 表格**（推荐直接放在知识库中导入）：

__BT____BT____BT__markdown
| 音标 | 词性 | 中文释义 | 单词 |
| :--- | :--- | :--- | :--- |
| /əˈbʌndənt/ | adj. | 丰富的；充裕的 | abundant |
| /kəˈhɪərənt/ | adj. | 连贯的；一致的 | coherent |
| /ɪˈfemərəl/ | adj. | 短暂的；瞬息的 | ephemeral |
__BT____BT____BT__

2. **纯文本分隔符**（制表符 Tab、__BT__ | __BT__、英文逗号 __BT__,__BT__ 或中文分隔）：每行一条记录，最后一列为目标拼写词。

## 2. 选词方式与练习模式

- **选词策略**：
  - **随机选词**：从词表随机抽样巩固。
  - **计划选词**：设定每日目标词数并启用遗忘曲线间隔（按复习阶段自动安排今日新词与复习词）。
- **记忆模式**：
  - **词汇默写**：仅展示信息列，盲打字母完成拼写。首次拼错不计为错词，会在当前字母位闪烁提示；再次打错计为错词。
  - **词汇复写**：展示提示词形供对照输入。
  - **汉译选择**：给出单词从四个随机释义选项中速选。
- **专有交互与账号同步**：桌面端专注模式全屏放大适配；移动端内置 26 个字母专用键盘不呼出系统键盘；词表与学习曲线状态自动随账号跨端云同步。
`

const rawDocCalculatorGuide = `# 科学计算器、符号 CAS 与绘图联动指南

> 知明 Logos 科学计算器采用 **单页统一 LaTeX 数学工作台** 设计：将高精度求值、物理单位与 CODATA 常数、微积分与方程 CAS、自定义维度矩阵线性代数、统计回归、进制转换与金融复利全部融合在同一表达式引擎中，并将结果与分步推导统一放在页面最底部输出、与「科学绘图」直接联通。

## 1. 界面布局与「设置」面板

- **单页统一、实时 LaTeX**：顶部为模式/单位/工具抽屉栏，中间为 CAS/矩阵算符条、实时公式预览、输入区、6 列科学键盘与绘图/历史联动面板，**「分步计算过程」与「最终计算结果」统一展示在计算器最底部全宽输出区**。
- **角度制切换**：顶部支持 __BT__RAD__BT__（弧度）/ __BT__DEG__BT__（角度）/ __BT__GRAD__BT__（百分度）切换，三角函数与反三角函数按所选角度制自动换算。
- **「设置」弹窗**：点击顶部 **「设置」** 可开关：
  - **显示中文标识**（默认关闭）：为 __BT__RAD/DEG/GRAD__BT__、微积分与矩阵算符、物理常数及按键标注中文名称。
  - **显示计算过程**（默认关闭）：勾选后在底部输出区逐步展示详细推导步骤与 LaTeX 公式（支持一键「插入文档」写入全部步骤）。
  - **精度与单位输出策略**：支持开启/关闭 BigNumber 高精度模式、调整 12~64 位有效数字，以及「常用单位自动 / 国际标准单位 (SI) / 保持原始单位」。

## 2. 内置运算符、多语句与转换语法

| 符号 / 写法 | 说明与示例 |
| :--- | :--- |
| __BT__+__BT__ / __BT__-__BT__ / __BT__*__BT__ / __BT__/__BT__ | 四则运算（亦兼容 __BT__×__BT__、__BT__÷__BT__、__BT__−__BT__、__BT__√__BT__ 及隐式乘法如 __BT__2pi__BT__） |
| __BT__^__BT__ / __BT__**__BT__ | 幂次运算（如 __BT__2^10__BT__、__BT__x**(1/2)__BT__） |
| __BT__!__BT__ | 阶乘符号（如 __BT__6! = 720__BT__） |
| __BT__%__BT__ | 百分比字面值（如 __BT__15% = 0.15__BT__，或用于金融函数利率） |
| __BT__;__BT__ / 换行 / __BT__=__BT__ | 分号或换行分隔多语句赋值（如 __BT__a = 3; b = 4; sqrt(a^2 + b^2)__BT__）；方程中 __BT__=__BT__ 表示等式 |
| __BT__-> 单位__BT__ / __BT__in 单位__BT__ | 显式指定目标输出单位或进制（如 __BT__120 km/h -> m/s__BT__、__BT__25 degC -> K__BT__、__BT__255 -> hex__BT__） |
| __BT__MC__BT__ / __BT__MR__BT__ / __BT__M+__BT__ / __BT__ans__BT__ | 清除记忆 M、读取记忆值、结果累加到 M，或在算式中通过 __BT__ans__BT__ 引用上轮数值 |

## 3. 数学常量与 CODATA 物理常数

- **数学常量与符号**：__BT__pi__BT__ / __BT__π__BT__（圆周率）、__BT__e__BT__ / __BT__E__BT__（自然常数）、__BT__i__BT__ / __BT__I__BT__（虚数单位）、__BT__phi__BT__（黄金比例）、__BT__oo__BT__ / __BT__inf__BT__（正无穷 $\infty$）、__BT__ans__BT__（上轮结果）
- **CODATA 物理常数**（直接输入字母或简写参与量纲运算）：

| 符号（及别名） | 物理意义 | 标准参考值 |
| :--- | :--- | :--- |
| __BT__c__BT__ / __BT__c_0__BT__ | 真空光速 | __BT__299792458 m/s__BT__ |
| __BT__h__BT__ | 普朗克常数 | __BT__6.62607015e-34 J*s__BT__ |
| __BT__hbar__BT__ | 约化普朗克常数 $\hbar$ | __BT__1.054571817e-34 J*s__BT__ |
| __BT__G__BT__ | 万有引力常数 | __BT__6.67430e-11 m^3/(kg*s^2)__BT__ |
| __BT__g_0__BT__ | 标准重力加速度 | __BT__9.80665 m/s^2__BT__ |
| __BT__k_B__BT__ / __BT__kB__BT__ | 玻尔兹曼常数 | __BT__1.380649e-23 J/K__BT__ |
| __BT__N_A__BT__ / __BT__NA__BT__ | 阿伏伽德罗常数 | __BT__6.02214076e23 mol^-1__BT__ |
| __BT__R__BT__ | 摩尔气体常数 | __BT__8.314462618 J/(mol*K)__BT__ |
| __BT__e_q__BT__ / __BT__q_e__BT__ | 元电荷 | __BT__1.602176634e-19 C__BT__ |
| __BT__m_e__BT__ / __BT__me__BT__ | 电子静质量 | __BT__9.1093837015e-31 kg__BT__ |
| __BT__m_p__BT__ / __BT__mp__BT__ | 质子静质量 | __BT__1.67262192369e-27 kg__BT__ |
| __BT__eps_0__BT__ / __BT__epsilon_0__BT__ | 真空介电常数 $\varepsilon_0$ | __BT__8.8541878128e-12 F/m__BT__ |
| __BT__mu_0__BT__ | 真空磁导率 $\mu_0$ | __BT__1.25663706212e-6 N/A^2__BT__ |
| __BT__sigma_sb__BT__ | 斯特藩-玻尔兹曼常数（在线 SymPy） | __BT__5.670374419e-8 W/(m^2*K^4)__BT__ |

## 4. 内置初等、三角/双曲、数论与特殊函数

- **幂指对数**：__BT__sqrt(x)__BT__（平方根）、__BT__cbrt(x)__BT__（立方根）、__BT__exp(x)__BT__（$e^x$）、__BT__ln(x)__BT__ / __BT__log(x)__BT__（自然对数）、__BT__log10(x)__BT__（常用对数）、__BT__log2(x)__BT__（二进制对数）
- **三角与反三角**：__BT__sin(x)__BT__、__BT__cos(x)__BT__、__BT__tan(x)__BT__、__BT__cot(x)__BT__、__BT__sec(x)__BT__、__BT__csc(x)__BT__、__BT__asin(x)__BT__、__BT__acos(x)__BT__、__BT__atan(x)__BT__、__BT__atan2(y, x)__BT__
- **双曲与反双曲**：__BT__sinh(x)__BT__、__BT__cosh(x)__BT__、__BT__tanh(x)__BT__、__BT__asinh(x)__BT__、__BT__acosh(x)__BT__、__BT__atanh(x)__BT__
- **取整与符号**：__BT__abs(x)__BT__ / __BT__Abs(x)__BT__、__BT__sign(x)__BT__（符号函数）、__BT__floor(x)__BT__（向下取整）、__BT__ceil(x)__BT__ / __BT__ceiling(x)__BT__（向上取整）
- **组合、数论与广义函数**：__BT__factorial(n)__BT__（阶乘）、__BT__gamma(x)__BT__（$\Gamma$ 函数）、__BT__binomial(n, k)__BT__ / __BT__nCr(n, r)__BT__（组合数）、__BT__nPr(n, r)__BT__（排列数）、__BT__gcd(a, b)__BT__（最大公约数）、__BT__lcm(a, b)__BT__（最小公倍数）、__BT__Heaviside(t)__BT__（单位阶跃函数，在线）、__BT__DiracDelta(t)__BT__（单位冲激 $\delta$ 函数，在线）

## 5. 微积分、方程求解与符号变换（CAS）

| 函数语法 | 用途与说明 | 示例 |
| :--- | :--- | :--- |
| __BT__diff(f, x [, order, point])__BT__ | 求一阶或高阶导数（可选在 __BT__point__BT__ 处求值） | __BT__diff(x^2 * sin(x), x, 2)__BT__ |
| __BT__integrate(f, x [, a, b])__BT__ / __BT__int(...)__BT__ | 不定积分（含 $+C$）或定积分 $[a, b]$ | __BT__integrate(sin(x), x, 0, pi)__BT__ |
| __BT__limit(f, x, pt [, dir])__BT__ / __BT__lim(...)__BT__ | 求极限（方向可选 __BT__+__BT__ / __BT__-__BT__ / __BT__+-__BT__） | __BT__limit(sin(x)/x, x, 0)__BT__ |
| __BT__sum(expr, k, a, b)__BT__ | 离散级数求和 $\sum_{k=a}^{b}$ | __BT__sum(k^2, k, 1, 10)__BT__ |
| __BT__prod(expr, k, a, b)__BT__ | 连乘积 $\prod_{k=a}^{b}$ | __BT__prod(k, k, 1, 6)__BT__ |
| __BT__taylor(f, x [, pt, order])__BT__ | 在指定点展开泰勒多项式 | __BT__taylor(exp(x), x, 0, 5)__BT__ |
| __BT__solve(eq, x)__BT__ | 代数方程或分号分隔方程组求根 | __BT__solve(x^2 - 5*x + 6 = 0, x)__BT__ |
| __BT__dsolve(ode, y(x))__BT__ / __BT__ode(...)__BT__ | 常微分方程通解（支持 __BT__y'(x)__BT__、__BT__y''(x)__BT__，在线 SymPy） | __BT__dsolve(y''(x) + 4*y(x) = cos(2*x), y(x))__BT__ |
| __BT__laplace(f, t)__BT__ / __BT__inv_laplace(F, s)__BT__ / __BT__ilaplace(...)__BT__ | 拉普拉斯正变换与逆变换 | __BT__laplace(t * exp(-2*t), t)__BT__ |
| __BT__simplify(e)__BT__ / __BT__factor(e)__BT__ / __BT__expand(e)__BT__ / __BT__apart(e, x)__BT__ / __BT__trigsimp(e)__BT__ | 代数化简、因式分解、展开、部分分式分解与三角化简 | __BT__apart(1/(x^2 - 1), x)__BT__ |

## 6. 矩阵、统计回归、进制转换与金融函数

- **矩阵线性代数**（支持在工具栏「矩阵输入」自由设置 **1×1 ~ 12×12 任意自定义行数与列数**，标准写法为二维数组 __BT__[[a,b],[c,d]]__BT__）：
  - __BT__det(A)__BT__（行列式）、__BT__inv(A)__BT__（逆矩阵）、__BT__transpose(A)__BT__ / __BT__t(A)__BT__（转置 $A^{\mathsf{T}}$）、__BT__rank(A)__BT__（秩）、__BT__trace(A)__BT__ / __BT__tr(A)__BT__（迹）
  - __BT__rref(A)__BT__（行最简阶梯形）、__BT__eigen(A)__BT__ / __BT__eig(A)__BT__（特征值与特征向量）、__BT__lu(A)__BT__（LU 分解，在线）、__BT__qr(A)__BT__（QR 分解，在线）、__BT__linsolve(A, b)__BT__（求解线性方程组 $Ax=b$）
- **统计与线性回归**：__BT__mean(X)__BT__（均值）、__BT__median(X)__BT__（中位数）、__BT__std(X)__BT__（样本标准差）、__BT__var(X)__BT__（样本方差）、__BT__stats(X)__BT__（分布汇总与柱状图预览）、__BT__linreg(X, Y)__BT__（最小二乘回归方程、$R^2$ 与拟合散点图）
- **进制转换**：__BT__hex(n)__BT__（十六进制）、__BT__bin(n)__BT__（二进制）、__BT__oct(n)__BT__（八进制）、__BT__dec(n)__BT__（十进制），亦支持 __BT__表达式 -> hex / bin / oct / dec__BT__
- **金融复利与贷款**：__BT__fv(P, r, years [, n])__BT__（复利终值）、__BT__pv(FV, r, years [, n])__BT__（现值折现）、__BT__emi(P, r, years)__BT__（等额本息月供与总利息）

## 7. 完整内置函数与物理单位速查

| 物理量纲 | 支持的单位标识 |
| :--- | :--- |
| **长度** | __BT__m__BT__, __BT__meter__BT__, __BT__km__BT__, __BT__cm__BT__, __BT__mm__BT__, __BT__um__BT__, __BT__nm__BT__, __BT__inch__BT__, __BT__ft__BT__, __BT__yard__BT__, __BT__mile__BT__ |
| **质量** | __BT__kg__BT__, __BT__g__BT__, __BT__mg__BT__, __BT__tonne__BT__, __BT__lb__BT__, __BT__oz__BT__ |
| **时间** | __BT__s__BT__, __BT__sec__BT__, __BT__ms__BT__, __BT__us__BT__, __BT__min__BT__, __BT__minute__BT__, __BT__hour__BT__, __BT__h__BT__, __BT__day__BT__, __BT__week__BT__ |
| **速度** | __BT__m/s__BT__, __BT__km/h__BT__, __BT__mph__BT__, __BT__knot__BT__ |
| **温度** | __BT__degC__BT__（摄氏度）, __BT__degF__BT__（华氏度）, __BT__K__BT__（开尔文） |
| **能量与功** | __BT__J__BT__, __BT__kJ__BT__, __BT__MJ__BT__, __BT__cal__BT__, __BT__kcal__BT__, __BT__Wh__BT__, __BT__kWh__BT__, __BT__eV__BT__, __BT__keV__BT__, __BT__MeV__BT__, __BT__GeV__BT__ |
| **功率与力** | 功率：__BT__W__BT__, __BT__kW__BT__, __BT__MW__BT__, __BT__hp__BT__；力：__BT__N__BT__, __BT__kN__BT__, __BT__mN__BT__, __BT__lbf__BT__, __BT__dyn__BT__ |
| **压强与容积** | 压强：__BT__Pa__BT__, __BT__kPa__BT__, __BT__MPa__BT__, __BT__bar__BT__, __BT__atm__BT__, __BT__psi__BT__, __BT__mmHg__BT__；容积：__BT__L__BT__, __BT__mL__BT__ |
| **电学、频率与角度** | 电学：__BT__V__BT__, __BT__mV__BT__, __BT__kV__BT__, __BT__A__BT__, __BT__mA__BT__, __BT__ohm__BT__, __BT__F__BT__；频率：__BT__Hz__BT__, __BT__kHz__BT__, __BT__MHz__BT__, __BT__GHz__BT__；角度：__BT__rad__BT__, __BT__deg__BT__ |
| **数据存储** | __BT__bit__BT__, __BT__byte__BT__, __BT__B__BT__, __BT__KB__BT__, __BT__MB__BT__, __BT__GB__BT__, __BT__TB__BT__ |

## 8. 一键联动「科学绘图」

- 输入含单自变量 __BT__x__BT__（如 __BT__sin(x) * exp(-0.15*x)__BT__）、双变量 __BT__x, y__BT__，或微积分（__BT__diff__BT__ / __BT__integrate__BT__ / __BT__taylor__BT__）/ 统计回归（__BT__stats__BT__ / __BT__linreg__BT__）表达式时，自动生成标准 __BT__mathplot__BT__ / __BT__plot3d__BT__ / __BT__vega-lite__BT__ 预览图并支持一键发送至「科学绘图」工作台。
`
