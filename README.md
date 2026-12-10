# 知明Logos

> **知识库（书籍 + Markdown + LaTeX）— AI 助手 — 共享工作台（文档转换 · 聚合搜索 · 科学绘图 · 测验工具）三位一体**  
> 支持 **Windows 桌面端（NSIS 安装包）**、**Android 移动端** 与 **Web 云端服务**，后端采用高并发 Go 服务与 Python 文档/绘图计算 Worker。

---

## 核心特性

### 1. 云端 / 本地双态书籍知识库与人机共权
- **本地 & 云端双模式同步**：桌面端与移动端支持本地存储与云端账号空间，网页端直连云端空间；支持可视化、源码、分栏、预览四种视图及文档级持久化记忆。
- **内置文件浏览窗口**：支持 PDF、Word（DOC/DOCX）、PowerPoint（PPT/PPTX）、Excel（XLS/XLSX）、Markdown、图像、音视频与代码/文本直接在 Logos 本体窗口内预览，不再弹出外部窗口。
- **内容访问密码锁定**：知识库文档、书籍及个人资源仓文件/目录均支持独立密码锁定与 1 小时免密冷却，设密内容（含设密书籍章节）禁止发布至共享区，AI 助手通过安全密码弹窗与本地/后端直接核验。
- **AI 权限审批（Human-in-the-Loop）**：AI 助手申请创建、修改、移动、归档或删除文档与书籍时支持人工确认与中止回退。
- **共享区与会员进阶**：支持 32 MB 以内书籍/文档/图像分享与扫码导入，按累计登录天数与公开分享贡献自动解锁启蒙（Arche）至笃行（Ergon）五档空间与调用特权。

### 2. 人机共享工作台（Unified Dual-Mode Tools）
用户工作台与 Logos 助手共享同一套工具引擎，并支持 Holos `engines_manage` 面板动态启停与参数管控：
1. **文档转换器 (`doc_convert`)**：集成 PyMuPDF4LLM、RapidOCR、Pix2Text、RapidLaTeXOCR、OMML2LaTeX 与 python-pptx / openpyxl / xlrd / olefile，支持图像、图片型 PDF、Word、PPT/PPTX 与 Excel (XLS/XLSX) 批量转换为 Logos Markdown 与高质量 PDF 导出。
2. **聚合搜索引擎 (`meta_search`)**：高并发 Go 扇出聚合多搜索引擎并 RRF 融合排序。
3. **即时科学/工程绘图 (`diagram_render`)**：涵盖控制信号流图 (`sfg`)、控制方框图 (`block`)、力学与电路混合图 (`mechanics`)、欧氏几何 (`geometry`)、3D 曲面 (`plot3d`)、向量场 (`vectorfield`)、2D 交互函数 (`mathplot`)、D2、Mermaid、WaveDrom、Vega-Lite、化学实验装置与地质绘图等，支持图片转绘图源码 (`image_to_diagram`)。
4. **测验工具 (`quiz_engine`)**：通过 Markdown + LaTeX 编排 `[单选]`、`[多选]`、`[判断]`（支持 `√/×`、`T/F`、`Y/N`、`对/错`、`正确/错误`、`True/False` 及自定义标志）、`[填空]`、`[连线]`（多对多）、`[M选N]`、`[排序]` 与 `[论述]`（AI 实时点评），支持全页/分题实时模式与总分/逐题分值调配。

---

## 本地运行与构建

- **启动本地 Go 服务端**：`cd server && go run ./cmd/server`
- **初始化 Python 转换依赖**：`cd worker && .\setup_worker.ps1`
- **全量构建所有端产物**：`.\scripts\build_all.ps1`

- **个人云端资源仓与内置预览**：独立「资源仓」工作区支持多文件拖拽上传、文件夹整理、网格/列表切换与右键菜单，PDF、Word、音视频与代码可在 Logos 本体直接预览。
- **文档多语言与无障碍辅助**：支持选中文本或全文一键翻译（免费机翻 / AI 翻译）、中英文拼音与国际音标标注（覆盖/对照/气泡三种呈现）与三端语音朗读。
- **好友圈、1对1 教学与多 AI 协同**：支持用户 ID / 艺术名片二维码添加好友、移动端扫一扫识别名片与共享区资源，开展好友 Markdown 私聊（含 AI 助手代发标识）、AI 教师/好友 1 对 1 教学课程（支持引用知识库参考资料自动生成大纲与方案）及人机共创「协作」项目；支持自定义工作台模块启停并与 Logos 助手实时联动，配备系统托盘/Android 后台保活与实时通知中心。

规范化发行产物位于 `dist/`（与 GitHub Releases 资产命名统一）：
- `dist/LogosDesktop.exe` — Windows 原生桌面客户端
- `dist/Logos-v1.8.3-Setup.exe` — Windows NSIS 安装包
- `dist/Logos-v1.8.3.apk` — Android 移动端安装包
- `dist/Logos-Portable-v1.0.12.exe` — Windows 单文件离线便携版（免安装、独立数据、无需联网）

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源发布。
