# Logos

> **知识库（书籍 + Markdown + LaTeX）— AI 助手 — 共享工作台（文档转换 · 聚合搜索 · 即时绘图 · 测验工具）三位一体**  
> 支持 **Windows 桌面端（含图形化安装包）**、**Android 移动端** 与 **Web 云端服务**，采用 **高并发 Go 服务端**。

---

## 核心特性

### 1. 云端 / 本地双态书籍知识库与人机共权
- **本地 & 云端双模式创建与同步**：书籍与文档支持在 **💻 本地 Vault** 或 **☁️ 云端账户空间** 中创建，支持在编辑器中直接打开本地路径（文件资源管理器定位），并可一键上传云端或保存至本地。
- **账户认证与配额**：云端服务支持**账密注册登录**与**邮密验证码注册登录**，每位用户默认拥有 **64 MB 云端存储配额**。
- **AI 权限审批（Human-in-the-Loop）**：AI 助手申请创建、修改、删除书籍或文档时进入待审批队列，展示 Diff 与实时预览，经用户确认后执行。

### 2. 人机共享工作台（Unified Dual-Mode Tools）
用户工作台与 AI 助手共享同一套工具引擎：
1. **文档转换器 (`doc_convert`)**：集成 **Pix2Text / RapidOCR / RapidLaTeXOCR / PyMuPDF4LLM / python-docx + OMML2LaTeX + MarkItDown**，将图片、PDF、Word 文档免费转换为 Markdown + LaTeX；AI 接收截图时自动调用本工具识图；同时支持导出高质量排版 PDF，导出后自动打开文件所在目录。
2. **聚合搜索引擎 (`meta_search`)**：高并发 Go 扇出聚合 **SearXNG、Bing、百度、搜狗、Wikipedia、GitHub、OpenAlex、arXiv** 并进行 RRF 融合排序。
3. **即时科学/工程绘图 (`diagram_render`)**：无需外部编译器，毫秒级即时生成可缩放矢量图像与交互函数图，涵盖控制信号流图 (`sfg`)、控制方框图 (`block`)、力学与电路-力学混合图 (`mechanics`)、电路原理图 (`circuit`)、欧氏几何作图 (`geometry`)、3D 曲面 (`plot3d`)、二维向量场 (`vectorfield`)、2D 交互函数 (`mathplot`)、架构图 (`d2`)、流程图 (`mermaid`)、时序图 (`wavedrom`) 等。
4. **测验工具 (`quiz_engine`)**：完全通过 Markdown + LaTeX 文本编排 `[单选]`、`[多选]`、`[判断]`、`[填空]`、`[论述]` 试题；交卷后自动核对客观题与解析，且**论述题支持 AI 实时对比参考答案与解析给出评分与批改点评**。

---

## 本地运行与构建

- **启动本地 Go 服务端**：`.\scripts\start_server.ps1`（默认 `0.0.0.0:8780`）
- **初始化 Python 转换依赖**：`.\worker\setup_worker.ps1`
- **全量构建所有端产物**：`.\scripts\build_all.ps1`

构建产物位于 `dist/`：
- `dist/LogosServer.exe` — 高并发 Go 服务端
- `dist/LogosDesktop.exe` — Windows 原生桌面客户端（嵌入多尺寸程序图标，支持左右拖动分栏与会话重命名）
- `dist/Logos-Setup-1.0.0.exe` — Windows NSIS 安装包（安装界面与程序带独立图标，可选桌面及开始菜单图标）
- `dist/Logos-v1.0.0.apk` — Android 移动端安装包
