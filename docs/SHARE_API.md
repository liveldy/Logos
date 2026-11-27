# 知明Logos 共享区 API 上传与访问接口文档（v1.3.1）

> **服务基址**
> - **线上正式域名**：`https://logos.lmliheng.work`
> - **共享区网页入口**：`https://logos.lmliheng.work/?tab=share`
> - **单个共享项容量上限**：`32 MB`（`33,554,432` bytes）

本文档说明如何通过 HTTP API 向 **知明Logos 共享区** 自动化上传 **文档（Markdown + LaTeX）**、**书籍（多章节结构化打包）** 与 **图像（PNG/JPG/GIF/WebP/SVG/BMP）**，以及如何通过公共 API 读取与下载共享资源。

> **重要特性**：经由专用上传接口 `POST /api/share/upload` 鉴权发布的内容**直接跳过人工审核队列**，状态立即置为 `approved`（公开与游客立即可访问），并同步至 Holos「全局监视」已发布列表。

---

## 一、接口速查

| 用途 | 方法与路径 | 鉴权要求 | 说明 |
| :--- | :--- | :--- | :--- |
| **API 直传免审发布** | `POST /api/share/upload` | Share API Token | 支持 `multipart/form-data` 与 `application/json`，直接生效无需审核 |
| **普通用户提交共享** | `POST /api/share/items` | 用户 Bearer JWT | 进入 `pending` 待审核队列，需经 Holos 管理员审核后公开 |
| **列表检索共享项** | `GET /api/share/items` | 公开 / 游客可访 | 支持按 `kind`、`q`、`limit` 筛选已审核公开内容 |
| **获取单项详情与正文** | `GET /api/share/items/{id}` | 公开 / 游客可访 | 返回元数据及文档正文 `content` 或书籍目录 `book_meta` |
| **下载原件 / 打包 ZIP** | `GET /api/share/items/{id}/download` | 公开 / 游客可访 | 文档导出 `.md`、书籍打包 `.zip`、图像返回原图 |
| **直链查看图像** | `GET /api/share/items/{id}/file` | 公开 / 游客可访 | 返回图像二进制与 MIME 类型 |
| **转存至个人云端知识库** | `POST /api/share/items/{id}/import` | 用户 Bearer JWT | 自动校验用户 64MB 云端空间并转存引用附件 |

---

## 二、API 上传鉴权方式

调用 `POST /api/share/upload` 时，任选以下一种请求头传入管理员分发的 `LOGOS_SHARE_API_TOKEN`（服务端同时兼容信任内部服务传入 `X-Holos-Callback-Token`）：

```http
Authorization: Bearer <SHARE_API_TOKEN>
```
或
```http
X-Share-API-Token: <SHARE_API_TOKEN>
```
或
```http
X-API-Key: <SHARE_API_TOKEN>
```

---

## 三、`POST /api/share/upload` 请求规范

支持两种请求格式：**`application/json`**（适合文档正文、书籍多章节、Base64 图像）与 **`multipart/form-data`**（适合直接上传本地 `.md`/`.txt` 文档或图片文件）。

### 方式 A：`application/json` 上传文档 / 书籍 / 图像

#### 1. 上传 Markdown + LaTeX 文档（`kind: "doc"`）
```json
{
  "kind": "doc",
  "title": "傅里叶变换与线性系统笔记",
  "author_name": "知明Logos 教研组",
  "author_id": "api_publisher",
  "description": "涵盖连续与离散傅里叶变换公式推导及信号流图示例。",
  "tags": ["信号与系统", "数学", "Markdown"],
  "content": "# 傅里叶变换\n\n$$X(j\\omega) = \\int_{-\\infty}^{\\infty} x(t) e^{-j\\omega t}\\,dt$$"
}
```
> 注：也支持传入 `content_base64`（UTF-8 编码的 Base64 字符串）替代 `content`。

#### 2. 上传结构化书籍（`kind: "book"`）
```json
{
  "kind": "book",
  "title": "自动控制原理讲义",
  "author_name": "控制科学组",
  "cover": "slate-cobalt",
  "description": "按章节组织的控制理论与系统稳定性分析讲义",
  "tags": ["自动控制", "讲义"],
  "chapters": [
    {
      "title": "第一章 数学模型与传递函数",
      "group_name": "第一篇 基础理论",
      "content": "# 传递函数\n\n..."
    },
    {
      "title": "第二章 梅森增益公式",
      "group_name": "第一篇 基础理论",
      "content": "# 信号流图\n\n..."
    }
  ]
}
```

#### 3. 上传图像（`kind: "image"`）
```json
{
  "kind": "image",
  "title": "闭环系统信号流图",
  "author_name": "绘图工作台",
  "description": "无边框矢量导出图像",
  "tags": ["SFG", "控制工程"],
  "filename": "sfg_loop.png",
  "mime_type": "image/png",
  "image_base64": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg..."
}
```

---

### 方式 B：`multipart/form-data` 上传文件

| 表单字段 | 必填 | 说明 |
| :--- | :--- | :--- |
| `file` | 二选一 | 上传 `.md` / `.markdown` / `.txt` / `.tex`（自动识别为文档）或 `.png`/`.jpg`/`.webp`/`.svg`（自动识别为图像） |
| `content` | 二选一 | 不传 `file` 时可直接提交文本正文 |
| `chapters` | 发布书籍时必填 | JSON 数组字符串 `[{"title":"...", "group_name":"...", "content":"..."}]` |
| `kind` | 可选 | `doc` / `book` / `image`；未传时根据扩展名或字段自动推断 |
| `title` | 可选 | 标题；若上传 Markdown 文件且未填 `title`，自动取文件名或首个 `# ` 标题 |
| `author_name` | 可选 | 展示作者名称（默认 `API 发布者`） |
| `description` | 可选 | 摘要说明 |
| `tags` | 可选 | 逗号分隔标签，如 `"API,文档,规范"` |

---

## 四、成功响应与错误码

### 成功响应（`201 Created`）
```json
{
  "ok": true,
  "auto_approved": true,
  "share_url": "https://logos.lmliheng.work/?share=shr_1a2b3c4d5e6f7a8b",
  "download_url": "https://logos.lmliheng.work/api/share/items/shr_1a2b3c4d5e6f7a8b/download",
  "item": {
    "id": "shr_1a2b3c4d5e6f7a8b",
    "kind": "doc",
    "title": "知明Logos 共享区 API 上传文档",
    "author_name": "知明Logos 官方",
    "status": "approved",
    "reviewed_by": "API 直传免审",
    "size_bytes": 4210,
    "mime_type": "text/markdown; charset=utf-8",
    "created_at": "2026-11-27T19:05:00+08:00"
  }
}
```

### 常见错误码
- `400 Bad Request`：缺少必填正文/章节或不支持的格式。
- `401 Unauthorized`：未提供或提供了无效的 API Token。
- `413 Payload Too Large`：内容与附带资源体积合计超出 `32 MB` 上限。

---

## 五、调用示例

### 1. `curl` 上传本地 Markdown 文件
```bash
curl -X POST "https://logos.lmliheng.work/api/share/upload" \
  -H "Authorization: Bearer <SHARE_API_TOKEN>" \
  -F "kind=doc" \
  -F "title=物理实验数据处理指南" \
  -F "author_name=教研组" \
  -F "tags=实验,数据处理" \
  -F "description=误差分析与最小二乘法拟合示例" \
  -F "file=@./guide.md"
```

### 2. Python 脚本 JSON 上传示例
```python
import json
import urllib.request

payload = {
    "kind": "doc",
    "title": "线性代数核心公式",
    "author_name": "Logos API",
    "description": "矩阵分解与特征值速查",
    "tags": ["线性代数", "公式"],
    "content": "# 奇异值分解\n\n$$A = U \\Sigma V^T$$\n",
}

req = urllib.request.Request(
    "https://logos.lmliheng.work/api/share/upload",
    data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
    headers={
        "Content-Type": "application/json; charset=utf-8",
        "X-Share-API-Token": "<SHARE_API_TOKEN>",
    },
    method="POST",
)
with urllib.request.urlopen(req, timeout=30) as resp:
    print(json.loads(resp.read().decode("utf-8")))
```

---

## 六、Holos 全局监视管理与编辑回调接口（配套规范）

当 **知明Logos** 通过 `POST /api/v1/program/connect` 与 **Holos 全局监视** 握手后，Holos 管理员不仅能审核、驳回或删除共享项，还可在控制台直接查看并**修改共享区文档正文、书籍章节与元信息**。

Logos 服务端在 `POST /api/holos/actions`（及 `/api/holos/shares*` REST 接口，均需校验请求头 `X-Holos-Callback-Token`）提供以下回调动作：

| 接口 / `action_id` | 功能说明 | 关键参数 / 返回字段 |
| :--- | :--- | :--- |
| `POST /api/holos/actions`<br>`action_id: "get_share"` | 读取共享项完整内容与元信息 | 请求传入 `item_id`；返回 `{ ok: true, item: { ..., content, book_meta } }` |
| `POST /api/holos/actions`<br>`action_id: "edit_share"` | 编辑文档正文、书籍章节与元信息 | `item_id` + `extra`（`title`、`author_name`、`description`、`tags`、`cover`、`status`、`review_note`、`content`、`chapters`） |
| `POST /api/holos/actions`<br>`action_id: "approve_share" / "approve_all"` | 审核通过单个或全部待审项 | 更新为 `approved` 并触发 SSE 实时广播 |
| `POST /api/holos/actions`<br>`action_id: "reject_share"` | 驳回或下架（支持 `input_value` 原因） | 更新为 `rejected` 并记录 `review_note` |
| `GET /api/holos/shares` | 列出全部共享项（含待审与已驳回） | 支持 `?kind=...&status=...&q=...&limit=...` |
| `GET /api/holos/shares/{id}` | 获取单项完整元信息与正文 | 返回 `{ ok: true, item }` |
| `PUT /api/holos/shares/{id}` | 直接通过 REST PUT 更新元信息或正文 | 请求体支持 `HolosShareEditInput` 字段，实时触发同步 |
