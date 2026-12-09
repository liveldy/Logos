# 知明Logos Markdown 图像、公式与科学绘图语法规范

> **版本提示**：完整的定型版规范已统一整理至 [LOGOS_MARKDOWN.md](LOGOS_MARKDOWN.md)（v1.7.7 正式定型版，补充了常规代码 `title=`、全语言高亮及全部 16 种绘图与构造语法）；以下内容作为早期图例范例参考保留。

Logos 的 Markdown 渲染引擎（`MarkdownLatexView`）在标准 GitHub Flavored Markdown（GFM）与换行（`breaks: true`）基础上，集成了 **KaTeX 数学公式**、**双向知识库链接（WikiLink）**、**图片资源路径解析**，以及 **15 种内嵌绘图与可视化引擎**。所有绘图代码块均支持**浅色 / 深色双主题自适应**与**高清晰度纯矢量 SVG / PNG 导出**。

---

## 一、基础图像、公式与内部链接

### 1. 标准图像与产物路径

- **外部链接或 Data URI 图像**：

~~~markdown
![示例图像](https://example.com/diagram.png)
![内嵌图](data:image/png;base64,iVBORw0KGgoAAAANSUhEUg...)
~~~

- **服务端工具生成产物（`/artifacts/...`）**：
  当由工具生成图像或上传底图产生相对路径时，渲染器会自动解析为当前服务端地址：

~~~markdown
![分析图](/artifacts/example/chart.png)
<img src="/artifacts/example/chart.png" width="480" alt="自定义宽度图像" />
~~~

### 2. 知识库内部双向链接（WikiLink）

~~~markdown
参见 [[控制理论笔记]] 或 [[Logos 共享区 API 文档]]。
~~~

### 3. 数学公式（KaTeX）

| 类型 | 语法写法 | 说明 |
| --- | --- | --- |
| 行内公式 | `$E = mc^2$` 或 `\(E = mc^2\)` | 同一段落内书写，`$` 与公式内容之间避免额外换行 |
| 块级居中公式 | `$$ \int_a^b f(x)\,dx $$` 或 `\[ ... \]` | 独立成块显示，适合多行矩阵、积分、方程组 |

### 4. 绘图标签中的通用排版写法

在 Logos 原生矢量引擎（`sfg`、`block`、`mechanics`、`circuit`、`chemistry`、`geology`、`geometry`、`plot3d`、`vectorfield`、`draw`）及 `d2` 中，图内标签无需写 HTML，即可使用以下轻量数学/排版写法：

- **下标 / 上标**：`R_1`、`G_{12}`、`x^2`、`Ca^{2+}`
- **常见希腊字母与符号**：`\alpha`..`\omega`、`\Gamma`..`\Omega`、`\theta`、`\Delta`、`\infty`、`\cdot`、`\times`、`\pm`、`\leq`、`\geq`、`\neq`、`\approx`、`\rightarrow`、`\rightleftharpoons`
- **分式与粗斜体**：`\frac{a}{b}`、`G(s)`、`V_{\text{out}}`

---

## 二、通用标准图表与函数引擎（JSON / 图表语言）

在 Markdown 中使用三个反引号加**引擎标识**即可嵌入并实时渲染（文档中以 `lang` 标明语言标识，实际书写请使用标准三反引号围栏）：

### 1. `mermaid` —— 流程图 / 时序图 / 状态图 / 类图

- 除标准 Mermaid 语法外，支持顶部与底部注释指令及节点内联公式：
  - `%% title: 图表标题`
  - `%% caption: 底部图注`（同义别名 `%% footer:`）
  - 节点标签内部支持 `$LaTeX$`、`**粗体**`、`*斜体*`、`` `代码` ``，含英文圆括号的未加引号节点标签会自动转义。

```mermaid
%% title: 文档处理与公式识别流水线
%% caption: 图 1 Mermaid 支持标题、图注及节点内联公式
flowchart LR
    A["输入图片 / PDF ($I_0$)"] --> B{"解析引擎"}
    B -->|OCR| C["输出 **Markdown + LaTeX**"]
    B -->|OMML| C
```

### 2. `d2` —— 方框图与系统架构图（服务端引擎）

- 元数据指令：`# title: 标题`、`# caption: 图注`（或 `caption:` / `footer:`）
- 布局方向：`direction: right`（水平从左到右）或 `direction: down`（默认从上到下）

```d2
direction: right
r: 参考输入 R(s)
c: PID 控制器
p: 被控对象 G(s)
y: 输出响应 Y(s)
r -> c -> p -> y
y -> c: 单位负反馈 H(s) = 1
```

### 3. `mathplot` —— 2D 交互式函数图像（`function-plot`）

支持两种输入格式：

1. **极简表达式**：直接在代码块内写 `y = sin(x) * exp(-0.2*x)` 或 `x^2 - 2`。
2. **JSON 配置**：支持 `caption` / `footer`、`xDomain`、`yDomain`、`grid`、`data`（每条曲线含 `fn`、`color` 等）与 `points`（标注散点 `[{ x, y, label, color }]` 或 `[x, y, "label"]`）。

```mathplot
{
  "caption": "图 2 二阶欠阻尼包络与峰值点标注",
  "xDomain": [-0.5, 8],
  "yDomain": [-1.2, 1.2],
  "data": [
    { "fn": "exp(-0.25*x) * cos(4*x)", "color": "#0284c7" },
    { "fn": "exp(-0.25*x)", "color": "#94a3b8" }
  ],
  "points": [
    { "x": 0, "y": 1, "label": "P_0(0,1)", "color": "#ef4444" }
  ]
}
```

### 4. `vega-lite` —— 统计与科研数据图表

采用标准 Vega-Lite JSON 规范，额外支持顶层 `"caption"` 或 `"footer"` 渲染底部说明，并自动透明底色以融入亮/暗主题。

```vega-lite
{
  "title": "控制器性能指标对比",
  "caption": "数据来源：基准阶跃响应实验",
  "data": {
    "values": [
      { "method": "PID", "score": 78 },
      { "method": "LQR", "score": 91 },
      { "method": "MPC", "score": 96 }
    ]
  },
  "mark": { "type": "bar", "cornerRadiusTopLeft": 4, "cornerRadiusTopRight": 4 },
  "encoding": {
    "x": { "field": "method", "type": "nominal", "title": "控制算法" },
    "y": { "field": "score", "type": "quantitative", "title": "综合评分" }
  }
}
```

### 5. `wavedrom` —— 数字逻辑与总线时序图

采用标准 WaveDrom JSON（`"signal": [...]`），额外支持顶层 `"title"` 与 `"caption"` / `"footer"`。

```wavedrom
{
  "title": "SPI 主从通信时序示意",
  "caption": "在 SCLK 上升沿采样 MOSI 数据",
  "signal": [
    { "name": "SCLK", "wave": "p......" },
    { "name": "CS_N", "wave": "10...1." },
    { "name": "MOSI", "wave": "x.345.x", "data": ["CMD", "ADDR", "DATA"] }
  ]
}
```

---

## 三、Logos 原生即时矢量科学绘图 DSL

所有 Logos 原生即时矢量引擎共享以下通用头部指令：

- `# ...` 或 `// ...`：注释行
- `title: 图像顶部标题`
- `caption: 图像底部说明`（同义别名：`footer: ...`）

---

### 1. `sfg` —— 控制工程信号流图

- **显式节点顺序**（可选）：`nodes: R(s), x1, x2, Y(s)`
- **支路定义**：`起点 -> 终点 : 增益表达式 | 路径方位`
  - 默认增益为 `1`
  - 路径方位：`auto`（自动）| `line`（贴近直线）| `top`（上方前向弧线）| `bottom`（下方反馈弧线）

```sfg
title: 梅森公式双回路信号流图
caption: 前向通道 G_1G_2 与负反馈环 -G_1H_1
nodes: R(s), x1, x2, Y(s)
R(s) -> x1: 1
x1 -> x2: G_1 | line
x2 -> Y(s): G_2 | line
x1 -> Y(s): G_3 | top
Y(s) -> x1: -H_1 | bottom
```

---

### 2. `block` —— 控制工程方框图

- **节点定义**：`节点ID: 类型 标签 @(列,行)`
  - 类型支持：`box`（默认方框）、`sum`（圆形求和比较点）、`dot`（分支点小黑点）、`io`（输入输出端点）
  - `@(col,row)`：网格坐标（可带小数，如 `@(2.5,1)`）
- **连线定义**：`起点ID -> 终点ID : 支路标注 | 符号`
  - 当终点为 `sum` 时，可用 `| +` 或 `| -` 在比较点边缘自动标注极性

```block
title: 经典单回路负反馈控制系统
r: io R(s) @(0,0)
sum1: sum @(1,0)
c: box G_c(s) @(2.2,0)
p: box G_p(s) @(3.6,0)
d1: dot @(4.5,0)
y: io Y(s) @(5.4,0)
h: box H(s) @(3.0,1.2)

r -> sum1 | +
sum1 -> c
c -> p
p -> d1
d1 -> y
d1 -> h
h -> sum1 | -
```

---

### 3. `mechanics` 与 `circuit` —— 力学结构与电路原理图

`mechanics` 与 `circuit` 共用高精度机电渲染内核，单行语句遵循统一语法：

~~~dsl
命令 参数... [: 显示标签] [| flag1,flag2,...]
~~~

#### （1）力学与通用几何原语

| 命令 | 语法形式 | 可用 Flags | 说明 |
| --- | --- | --- | --- |
| `ceiling` / `ground` | `ceiling (x1,y1) -> (x2,y2)` | — | 天花板或地面固定线带斜剖面线 |
| `spring` | `spring (x1,y1) -> (x2,y2) : k` | `body=L`, `pos=0..1`, `ldist=N` | 弹簧元件 |
| `damper` | `damper (x1,y1) -> (x2,y2) : c` | `body=L`, `pos=0..1`, `ldist=N` | 黏滞阻尼器 |
| `mass` / `box` / `rect` / `network` | `mass (cx,cy) w h : m` | `round`, `dashed`, `ldist=N` | 中心在 `(cx,cy)` 的矩形质量块/子网络 |
| `circle` | `circle (cx,cy) r : label` | `fill`, `dashed`, `ldist=N` | 滑轮或圆形构件 |
| `arrow` / `force` / `disp` | `force (x1,y1) -> (x2,y2) : F` | `both`, `dashed`, `left`, `ldist=N` | 作用力矢量或位移标尺（`disp` 含基线短杠） |

#### （2）电子电路元件与参考方向原语

| 命令 | 语法形式 | 可用 Flags | 说明 |
| --- | --- | --- | --- |
| `wire` / `line` | `wire (x1,y1) -> (x2,y2)` | `thick`, `dashed` | 导线连接线 |
| `polyline` | `polyline (x1,y1) -> (x2,y2) -> (x3,y3)` | `arrow`, `dashed` | 多段折线导线 |
| `resistor` / `rbox` / `resistor_box` | `resistor (x1,y1) -> (x2,y2) : R` | `box` / `rect`（锯齿转矩形框）, `body=`, `pos=`, `ldist=` | 电阻元件 |
| `inductor` | `inductor (x1,y1) -> (x2,y2) : L` | `body=`, `pos=`, `ldist=` | 电感线圈 |
| `capacitor` | `capacitor (x1,y1) -> (x2,y2) : C` | `body=`, `pos=`, `ldist=` | 电容器 |
| `diode` | `diode (x1,y1) -> (x2,y2) : D` | `body=`, `pos=`, `ldist=` | 二极管 |
| `switch` | `switch (x1,y1) -> (x2,y2) : S` | `closed`, `body=`, `pos=` | 开关（默认断开，加 `closed` 闭合） |
| `voltage` / `ac_source` | `voltage (cx,cy) : U_s` | `ldist=` | 独立直流电压源 / 交流正弦源 |
| `current` / `csource` | `current (cx,cy) : I_s` | `down`, `left`, `right`, `ldist=` | 独立电流源（默认向上） |
| `dep_source` / `controlled` | `dep_source (cx,cy) : \mu u_1` | `current`, `ldist=` | 菱形受控电压源 / 加 `current` 受控电流源 |
| `meter` | `meter (cx,cy) : A` | — | 电表圆表盘（默认 `V`） |
| `opamp` | `opamp (cx,cy) : U_1` | — | 集成运算放大器模块 |
| `node` / `earth` / `label` | `node (x,y) : A` / `earth (x,y)` | `ldist=` | 电路实心节点 / 接地符号 / 纯文字注释 |
| `terminal` / `port` / `open_node` | `terminal (x,y) : A \| left` | `top`, `bottom`, `left`, `right`, `tl`, `bl`, `br`, `ldist=` | 空心端钮符号 |
| `iarrow` / `current_arrow` | `iarrow (x1,y1) -> (x2,y2) : i_R` | `top`, `bottom`, `ldist=` | 支路电流参考方向箭头 |
| `vbar` / `uarrow` / `dimarrow` | `vbar (x1,y1) -> (x2,y2) : u` | `ldist=` | 端电压 / 尺寸双向标尺 |
| `polarity` | `polarity (x1,y1) -> (x2,y2) : u_C` | `ldist=` | 电压正负极性（起点 `+`、终点 `−`） |

```circuit
title: 二阶 RLC 串联电路
ac_source (60,115) : U_s
wire (60,100) -> (60,55)
rbox (60,55) -> (150,55) : R
inductor (150,55) -> (245,55) : L
capacitor (245,55) -> (245,175) : C
wire (60,130) -> (60,175)
wire (60,175) -> (245,175)
node (150,175)
earth (150,175)
```

---

### 4. `geometry` —— 欧氏几何与解析平面作图

支持命名点引用与匿名 `(x,y)` 混用：

- **背景网格**：`grid w h` 或 `axes w h`
- **点**：`point 点名 (x,y) : 显示标签`
- **线段 / 直线 / 向量**：`segment A -- B : 标签`、`line A -- B`、`vector A -> B : \vec{v}`（结尾可加 `| dashed` 画虚线）
- **三角形与多边形**：`triangle A B C`、`polygon P1 P2 P3 P4 ...`
- **圆**：`circle (cx,cy) r : O`（可加 `| dashed`）
- **角标弧**：`angle 边点1 顶点 边点2 : \theta`

```geometry
title: 三角形高线与几何角度示意
grid 300 220
point A (50,185) : A
point B (250,185) : B
point C (125,55) : C
point H (125,185) : H
triangle A B C
segment C -> H : h | dashed
circle (140,140) 36 : O
angle B A C : \alpha
```

---

### 5. `chemistry` —— 化学实验装置与反应流程图

支持 **24 种规范实验器材**：

- **通用语法**：`器材 (cx,cy) [w h] [: 标签] [| flags...]`（两点连接件：`器材 (x1,y1) -> (x2,y2)`；多点玻璃导管：`tube (x1,y1), (x2,y2), ...`）
- **器材清单**：
  - 容器：`beaker`（烧杯）、`flask`（锥形瓶）、`round_flask`（圆底烧瓶，支持 `sidearm` 蒸馏支管）、`grad_cyl`（量筒）、`test_tube`（试管）、`burette`（滴定管，支持 `drop` 液滴）、`funnel`（漏斗，默认滤纸 `filter`，加 `sep` 为分液漏斗）、`gas_jar`（集气瓶，支持 `gas`、`lid`）、`water_bath`（水槽）、`petri`（培养皿）、`crucible`（坩埚，支持 `lid`）
  - 支架与加热测量：`stand`（铁架台）、`clamp (x1,y1) -> (x2,y2)`（铁夹）、`tripod`（三脚架，支持 `gauze` 石棉网）、`burner`（酒精灯，支持 `flame` / `noflame` / `bunsen` 本生灯）、`condenser (x1,y1) -> (x2,y2)`（直形冷凝管）、`thermometer`（温度计，可用 `temp=80` 控温柱高度）、`balance`（托盘天平）
  - 导管流向与化学方程式：`tube`（玻璃导管，支持 `dashed`）、`valve (x,y) [| closed]`（止水夹/活塞）、`gas_arrow (x1,y1) -> (x2,y2) [| accent]`、`bubble (x,y)`、`drop (x,y)`、`chem_eq (x,y) : 方程式`
- **常用样式 Flags**：
  - `liquid=0..92`（液面占比）、`color=blue|clear|purple|pink|amber|green|red|yellow|#hex`
  - `boil`（加热气泡）、`solid`（底部固体颗粒）、`stir`（玻璃棒）、`stopper`（橡胶塞）、`lid`（盖/玻璃片）、`invert`（倒置 180°）、`tilt=-80..80`（倾斜角度）
- **化学方程式专用写法**：`chem_eq` 自动解析化学式下标与离子电荷，支持 `\ce{...}`、`->`、`<=>`、`==[\Delta]==`、`\xrightarrow{MnO2}`、`\uparrow` / `↑`、`\downarrow` / `↓`。

```chemistry
title: 实验室酸碱中和滴定示意
stand (85,165) 84 200
clamp (85,100) -> (140,100)
burette (140,115) 26 130 : NaOH | liquid=70,color=clear,drop
flask (140,242) 66 84 : 酚酞 + HCl | liquid=45,color=pink
chem_eq (260,120) : HCl + NaOH -> NaCl + H2O
```

---

### 6. `geology` —— 地质学绘图与剖面规范（v1.3.1）

> **v1.3.1 规范变更**：Logos 已彻底移除内置预设绘制地图（如旧版构造略图/世界板块图/地形底图等，切换地质预览也不再展示预设绘制底图），**底图仅支持用户自行导入图片底图**，并在编辑器中提供显式**清空画布**与**移除已导入底图**功能。

#### （1）画布与用户底图指令

| 命令 | 语法格式 | 说明 |
| --- | --- | --- |
| `canvas` / `size` | `canvas W H \| bg=#hex` | 设置画布宽高（默认 `680 420`） |
| `map_image` | `map_image (x,y) W H : <图片来源> \| opacity=0.92` | 导入用户自己的地图或卫星底图（支持 `data:image/...`、`/artifacts/...` 或图片 URL） |

#### （2）地层区块、岩性花纹与构造线

| 命令 | 语法格式 | 主要参数 / 可选值 |
| --- | --- | --- |
| `strata_rect` | `strata_rect (x,y) W H : 地层名称 \| litho=...,color=#hex` | 矩形地层/剖面块 |
| `map_poly` | `map_poly (x1,y1), (x2,y2), ... : 岩体 \| litho=...,color=#hex` | 多边形地质填图分区 |
| `geoline` | `geoline <kind> (x1,y1), (x2,y2), ... : 名称 \| color=#hex,sw=2.4,dashed,sense=left\|right` | `<kind>`：`fault`、`normal_fault`（正断层）、`reverse_fault`（逆断层）、`thrust`（逆冲断层）、`strike_slip`（走滑断层）、`anticline`（背斜轴）、`syncline`（向斜轴）、`section_line`（剖面线 `A—A'`） |
| `map_marker` | `map_marker <kind> (x,y) : 标签 \| strike=35,dip=24,size=1,color=#hex` | `<kind>`：`strike_dip`（产状）、`strike_vert`（直立）、`strike_horiz`（水平）、`overturned`（倒转）、`well`、`oil_well`、`dry_well`、`volcano`、`earthquake`、`beachball`（震源球）、`mine`、`fossil`、`sample`、`spring` |
| 辅助要素 | `compass (x,y) r : N`、`scalebar (x,y) w : 5 km`、`legend (x,y) w h : 图例 \| items=...`、`label (x,y) : 文本 \| fs=13,bold` | 指北针、比例尺、图例框与文字标注 |

**内置岩性花纹 `litho` 枚举**：`sandstone`（砂岩）、`shale`（页岩）、`limestone`（灰岩）、`dolomite`（白云岩）、`conglomerate`（砾岩）、`granite`（花岗岩）、`basalt`（玄武岩）、`metamorphic`（变质岩）、`coal`（煤层）、`loess`（黄土）、`evaporite` / `salt`（蒸发岩）、`alluvium`（冲积层）、`water`（水体）。

```geology
title: 沉积地层与正断层剖面示意
canvas 620 340
strata_rect (70,70) 440 50 : 第四系冲积层 (Q) | litho=alluvium,color=#fef9c3
strata_rect (70,120) 440 60 : 白垩系砂岩 (K) | litho=sandstone,color=#fde68a
strata_rect (70,180) 440 70 : 奥陶系灰岩 (O) | litho=limestone,color=#bae6fd
geoline normal_fault (270,58), (320,265) : F_1 正断层 | color=#dc2626,sw=2.5
map_marker strike_dip (165,150) : S_1 | strike=35,dip=24
compass (560,65) 20 : N
scalebar (80,295) 100 : 100 m
```

---

### 7. `plot3d` 与 `vectorfield` —— 3D 曲面与 2D 向量场（兼容 `mathplot_py`）

- 数学表达式支持函数：`sin`, `cos`, `tan`, `exp`, `sqrt`, `abs`, `log`, `ln`, `atan`, `pow`；常量：`pi`, `e`；幂运算符：`^` 或 `**`。
- `plot3d`：传入 JSON，`expr` 定义 `z = f(x, y)`，可用 `points` 在曲面上标注三维散点及投影垂线。
- `vectorfield`：传入 JSON，`u` 与 `v` 分别定义二维向量场分量 `(u(x,y), v(x,y))`。
- `mathplot_py` 代码块同样使用相同 JSON（含 `"kind": "3d"` 走曲面渲染，否则走二维向量场）。

```plot3d
{
  "kind": "3d",
  "title": "z = sin(sqrt(x^2 + y^2))",
  "caption": "三维曲面与峰值标定点",
  "expr": "sin(sqrt(x**2 + y**2))",
  "xlim": [-5, 5],
  "ylim": [-5, 5],
  "points": [
    { "x": 0, "y": 0, "z": 0, "label": "O(0,0,0)", "color": "#0284c7" },
    { "x": 1.57, "y": 0, "label": "峰值 M_1", "color": "#ef4444" }
  ]
}
```

```vectorfield
{
  "kind": "vector_field",
  "title": "旋转向量场 F = (-y, x)",
  "u": "-y",
  "v": "x",
  "xlim": [-3, 3],
  "ylim": [-3, 3]
}
```

---

### 8. `draw` —— 自由矢量画板 DSL

适用于自由草图、示意图、箭头连线与框图线稿，支持可视化拖拽画板双向同步：

- **画布定义**：`canvas W H | bg=#hex`（默认 `640 400`，别名 `size W H`）
- **矢量图元指令**：
  - 线段 / 箭头：`line (x1,y1) -> (x2,y2)`（别名 `dashed_line`）、`arrow (x1,y1) -> (x2,y2)`
  - 自由画笔 / 折线 / 多边形：`pen (x1,y1), (x2,y2), ...`（别名 `freehand`）、`polyline ...`（可加 `| arrow`）、`polygon ...`
  - 基础形状：`rect (x,y) w h`（别名 `round_rect`）、`diamond (x,y) w h`、`triangle (x,y) w h | dir=up|down|left|right`、`ellipse (cx,cy) rx ry`、`circle (cx,cy) r`、`star (cx,cy) r | pts=5`
  - 文字标注：`text (x,y) : 文字内容 | color=#hex,fs=15,bold,opacity=1`
- **通用样式 Flags**：`stroke=#hex`（别名 `color=`）、`fill=#hex|none`、`sw=线宽`、`dashed`、`round=圆角半径`、`both`（双向箭头）、`arrow`、`opacity=0.05..1`

```draw
title: 前后端数据同步草图
canvas 540 200
rect (30,55) 140 72 : 客户端 (Web/App) | stroke=#0284c7,fill=#e0f2fe,sw=2,round=10
rect (340,55) 160 72 : 服务端 + Holos 云端 | stroke=#0f766e,fill=#ccfbf1,sw=2,round=10
arrow (170,91) -> (340,91) : REST + SSE 实时同步 | stroke=#0284c7,sw=2.2,both
```

---

## 四、使用建议

1. 在知明Logos「工作台 → 科学绘图」中选择任意引擎并可视化编辑后，可一键复制或直接覆盖回当前 Markdown 文档。
2. 编写 `mechanics` / `circuit` / `chemistry` / `geology` / `draw` 时，建议按「先底图或框架、再元件、最后连接与文字标注」的顺序分行书写，保证图层遮挡自然清晰。
3. 地质学模板在 `v1.3.1` 起不再包含任何内置预设地图底图；需要叠加区域地理轮廓或地形图时，请在地质画板中点击「导入图片/卫星底图」插入本地图像并自动生成 `map_image` 语句。
