# Logos Markdown 语法规范（v1.7.7 定型版）

> 适用范围：知明Logos 知识库正文、双分栏/预览、工作台、共享区文档与评论、好友/AI 对话消息、测验题干选项及 PDF 导出。

---

## 1. 基础文本、扩展行内与链接资源

基于 CommonMark + GFM（启用单换行转 `<br>`、表格、删除线 `~~text~~`、任务列表 `- [ ]` / `- [x]`、多级围栏嵌套 ```` ```` ```` / `~~~`），额外支持：

| 语法 | 效果与说明 |
| :--- | :--- |
| `==高亮文本==` | 行内高亮标记（`<mark>`），起始与结尾不能紧贴空白 |
| `[[目标文档]]` | 知识库双向内部链接（WikiLink），点击跳转对应笔记 |
| `![alt](url)` / `![alt](/artifacts/...)` | 外链、`data:image/...` 与服务端 `/artifacts/...` 相对路径自动解析 |
| `<img src="/artifacts/..." width="480" />` | 指定像素宽度，点击可预览文件 |
| 常规链接（`.pdf/.docx/.png/...`） | 在 Logos 内置预览窗口直接打开 |

---

## 2. 数学公式（KaTeX）

| 类型 | 写法 | 说明 |
| :--- | :--- | :--- |
| 行内公式 | `$E = mc^2$` 或 `\(E = mc^2\)` | 不可跨行，反斜杠转义字面量 `\$` |
| 块级公式 | `$$ ... $$` 或 `\[ ... \]` | 独立居中块，支持多行矩阵、积分、方程组 |

**矢量图标签通用排版**：Logos 原生矢量引擎（`sfg`、`block`、`mechanics`、`circuit`、`chemistry`、`geology`、`geometry`、`plot3d`、`vectorfield`、`mathplot_py`、`draw`）及 `d2`、JSON `title`/`caption` 字段内无需编写 HTML，支持直接书写轻量数学记号（可用 `$...$` 包裹或直接书写）：
- 上下标：`R_1`、`G_{12}`、`x^2`、`Ca^{2+}`
- 希腊字母与符号：`\alpha`..`\omega`、`\Gamma`..`\Omega`、`\Delta`、`\infty`、`\cdot`、`\times`、`\pm`、`\leq`、`\geq`、`\neq`、`\approx`、`\rightarrow`、`\leftrightarrow`、`\rightleftharpoons`
- 分式与修饰：`\frac{a}{b}`、`\text{out}`、`**粗体**`、`*斜体*`、`` `代码` ``

---

## 3. 常规代码块（语言标注 · 标题 · 高亮 · 交互）

仅针对**非 Logos 绘图引擎**的常规编程语言（如 `c`、`cpp`、`java`、`python`、`go`、`rust`、`javascript`/`js`、`typescript`/`ts`、`tsx`、`bash`/`sh`、`powershell`/`pwsh`、`sql`、`json`、`yaml`、`toml`、`xml`/`html`/`css`、`kotlin`、`swift`、`php`、`ruby`、`matlab`、`r`、`latex`、`dockerfile`、`diff` 等，`highlight.js` 全量内置 190+ 语言与常用别名）：

- **语法格式**：在围栏首行指定语言标识，并可选附加 `title="..."`（亦支持单引号 `title='...'` 或无空格单词）：

````markdown
```java title="hello world"
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, Logos!");
    }
}
```
````

- **渲染与交互能力**：
  - 顶部栏自动显示语言标签（如 `JAVA`）与可选 `title` 文本；
  - 代码体自动执行亮/暗双主题适配的语法高亮；
  - 右上角提供两个图标按钮：**切换自动换行**（横向滚动 ↔ 自动折行）与 **复制代码**；
  - 导出 PDF 时同步保留语言标签与 `title` 标题框；
  - 文档内需展示嵌套代码块示例时，使用 **4 个及以上反引号**（```` ````markdown ````）或波浪线（`~~~markdown`）。

---

## 4. 科学绘图与图表引擎（16 种）

在三反引号后紧接以下**保留引擎标识**（不可作为常规代码 `title=` 渲染）。所有绘图引擎均支持亮/暗主题自适应、实例级 SVG 作用域隔离（跨知识库/共享区/多图零冲突）与纯矢量 SVG/PNG 导出。

### 4.1 通用标准引擎（5 种）

| 引擎标识 | 用途 | 扩展指令 / 说明 |
| :--- | :--- | :--- |
| `mermaid` | 流程图 / 时序图 / 状态图 / 甘特图等 | 首行可用 `%% title:`、`%% caption:`（别名 `%% footer:`）；节点标签支持 `$LaTeX$`、`**粗体**`、`*斜体*`、`` `代码` ``，未加引号节点含英文圆括号自动转义 |
| `d2` | 架构图 / 系统方框图（服务端渲染） | 支持 `direction: right \| down`、`# title:`、`# caption:` |
| `mathplot` | 2D 交互式函数图像（`function-plot`） | 支持极简表达式（如 `y = sin(x)*exp(-0.2*x)`）或 JSON（`xDomain`、`yDomain`、`grid`、`data`、`points`、`caption`/`footer`） |
| `vega-lite` | 统计图表（Vega-Lite JSON） | 顶层支持 `"title"`、`"caption"` / `"footer"`，自适应容器宽度 |
| `wavedrom` | 数字逻辑波形与总线时序（WaveJSON） | `"signal": [...]`，顶层支持 `"title"`、`"caption"` / `"footer"` |

**示例**：

```mathplot
{
  "caption": "阻尼振荡包络",
  "xDomain": [-0.5, 8],
  "yDomain": [-1.2, 1.2],
  "data": [
    { "fn": "exp(-0.25*x) * cos(4*x)", "color": "#0284c7" },
    { "fn": "exp(-0.25*x)", "color": "#94a3b8" }
  ],
  "points": [{ "x": 0, "y": 1, "label": "P_0(0,1)", "color": "#ef4444" }]
}
```

### 4.2 控制工程与物理电路矢量 DSL（4 种）

通用头部：`# ...` / `// ...`（注释）、`title: 标题`、`caption: 图注`（别名 `footer:`）。

#### (1) `sfg` —— 信号流图
- 节点顺序（可选）：`nodes: R(s), x1, x2, Y(s)`
- 支路：`起点 -> 终点 : 增益 | auto|line|top|bottom`（默认增益 `1`）

```sfg
title: 双回路信号流图
nodes: R(s), x1, x2, Y(s)
R(s) -> x1: 1
x1 -> x2: G_1 | line
x2 -> Y(s): G_2 | line
x1 -> Y(s): G_3 | top
Y(s) -> x1: -H_1 | bottom
```

#### (2) `block` —— 控制方框图
- 节点：`ID: box|sum|dot|io 标签 @(列,行)`（默认 `box`）
- 连线：`起点 -> 终点 : 标注 | +|-`（进入 `sum` 时自动标注加减极性）

#### (3) `mechanics` & `circuit` —— 力学与电路原理图
单行语法：`命令 参数... [: 标签] [| flag1,flag2,...]`

- **力学原语**：`ceiling`/`ground (x1,y1) -> (x2,y2)`、`spring`/`damper (x1,y1) -> (x2,y2) : k`、`mass`/`box`/`rect`/`network (cx,cy) w h : m`（`round`, `dashed`）、`circle (cx,cy) r : lbl`（`fill`, `dashed`）、`arrow`/`force`/`disp (x1,y1) -> (x2,y2) : F`（`both`, `left`, `dashed`）。
- **电路原语**：`wire`/`line`（`thick`, `dashed`）、`polyline (p1) -> (p2) -> ...`（`arrow`, `dashed`）、`resistor`/`rbox`/`resistor_box`（加 `box`/`rect` 用矩形电阻）、`inductor`、`capacitor`、`diode`、`switch`（`closed`）、`voltage`/`ac_source`、`current`/`csource`（`down|left|right`）、`dep_source`（`current`）、`meter`、`opamp`、`node`/`earth`/`label`、`terminal`/`port`/`open_node`、`iarrow`/`current_arrow`、`vbar`/`uarrow`/`dimarrow`、`polarity`。
- **位置调节 Flags**：`body=L`、`pos=0..1`、`ldist=N`、`top|bottom|left|right|tl|bl|br`。

```circuit
title: 二阶 RLC 串联回路
ac_source (60,115) : U_s
wire (60,100) -> (60,55)
rbox (60,55) -> (150,55) : R
inductor (150,55) -> (245,55) : L
capacitor (245,55) -> (245,175) : C
wire (60,130) -> (60,175)
wire (60,175) -> (245,175)
earth (150,175)
```

### 4.3 化学与地质矢量 DSL（2 种）

#### (1) `chemistry` —— 化学实验装置（24 种器材）
- 语法：`器材 (cx,cy) [w h] [: 标签] [| flags]`；两点连接 `器材 (x1,y1) -> (x2,y2)`；导管 `tube (x1,y1), (x2,y2), ...`
- 容器：`beaker`、`flask`、`round_flask`（`sidearm`）、`grad_cyl`、`test_tube`、`burette`（`drop`）、`funnel`（`filter|sep`）、`gas_jar`（`gas`, `lid`）、`water_bath`、`petri`、`crucible`（`lid`）
- 装置与指示：`stand`、`clamp`、`tripod`（`gauze`）、`burner`（`flame|noflame|bunsen`）、`condenser`、`thermometer`（`temp=80`）、`balance`、`tube`（`dashed`）、`valve`（`closed`）、`gas_arrow`（`accent`）、`bubble`、`drop`、`chem_eq`（支持 `\ce{...}`、`->`、`<=>`、`==[\Delta]==`、`\xrightarrow{...}`、`↑`/`↓`）
- 常用 Flags：`liquid=0..92`、`color=blue|clear|purple|pink|amber|green|red|yellow|#hex`、`boil`、`solid`、`stir`、`stopper`、`lid`、`invert`、`tilt=-80..80`

#### (2) `geology` —— 地质图件与剖面 DSL
> 地质底图仅支持用户导入图片（`map_image`），不内置预设地图底图；显式指定浅色 `canvas W H | bg=#ffffff` 时，暗色主题自动切换高对比度深色前景标注。

- 画布与底图：`canvas W H | bg=#hex`（别名 `size`）、`map_image (x,y) W H : 图片地址 | opacity=0.92`
- 分区与地层：`strata_rect (x,y) W H : 标签 | litho=...,color=#hex,stroke=#hex,opacity=0.92`、`map_poly (x1,y1), (x2,y2), ... : 标签 | litho=...,color=#hex,stroke=#hex,sw=1.5`
  - 内置 `litho` 岩性花纹：`sandstone`（砂岩）、`shale`（页岩/泥岩）、`limestone`（灰岩）、`dolomite`（白云岩）、`conglomerate`（砾岩）、`granite`（花岗岩）、`basalt`（玄武岩）、`metamorphic`（变质岩）、`coal`（煤层）、`loess`（黄土）、`evaporite` / `salt`（蒸发岩）、`alluvium`（冲积层）、`solid` / `none`（纯色）
- 构造线：`geoline <kind> (x1,y1), (x2,y2), ... : 标签 | stroke=#hex,sw=2.0,dashed,side=left|right,sense=left|right`
  - `<kind>`：`fault`、`normal_fault`、`reverse_fault`、`thrust`、`strike_slip`、`inferred`、`anticline`、`syncline`、`unconformity`、`contact`、`contour`、`section_line`、`river`
- 标点与整饰：`map_marker <kind> (x,y) : 标签 | strike=35,dip=24,size=1,color=#hex`（`strike_dip`、`strike_vert`、`strike_horiz`、`overturned`、`well`、`oil_well`、`dry_well`、`volcano`、`earthquake`、`beachball`、`mine`、`fossil`、`sample`、`spring`、`city`）、`compass (x,y) r : N`、`scalebar (x,y) w : 500 m`、`legend (x,y) w h : 图例 | items=名称:类型:颜色; ...`、`label (x,y) : 文本 | fs=12,bold,color=#hex`

### 4.4 平面几何、三维数学与自由画板（5 种）

| 引擎 | 核心语句 / 字段 | 说明 |
| :--- | :--- | :--- |
| `geometry` | `grid w h` / `axes w h`、`point A (x,y) : A`、`segment A -- B`、`line A -- B`、`vector A -> B`、`triangle A B C`、`polygon P1 P2 ...`、`circle (cx,cy) r`、`angle P1 V P2 : \theta`（支持 `\| dashed`） | 欧氏与解析平面几何 |
| `plot3d` | JSON：`{"kind":"3d","title":"...","expr":"sin(sqrt(x^2+y^2))","xlim":[-5,5],"ylim":[-5,5],"points":[...]}` | 三维显式曲面，支持三角/指数/对数与 `points` 垂线投影点 |
| `vectorfield` | JSON：`{"kind":"vector_field","title":"...","u":"-y","v":"x","xlim":[-3,3],"ylim":[-3,3]}` | 二维矢量场箭头网格 |
| `mathplot_py` | 兼容 `plot3d`（`"kind":"3d"`）与 `vectorfield` JSON | 客户端即时矢量渲染，导出 PDF 时可走服务端引擎 |
| `draw` | `canvas W H \| bg=#hex`、`line`/`arrow (x1,y1) -> (x2,y2)`、`pen`/`polyline`/`polygon (p1), (p2), ...`、`rect`/`diamond`/`triangle (x,y) w h`、`ellipse (cx,cy) rx ry`、`circle`/`star (cx,cy) r`、`text (x,y) : 文本` | 通用 Flags：`stroke=`、`fill=`、`sw=`、`dashed`、`round=`、`both`、`arrow`、`opacity=`、`dir=`、`pts=`、`fs=`、`bold` |
