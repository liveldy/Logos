# Logos 手写文档格式规范（`.lhw` v1）

**文件后缀**：`.lhw`（**Logos HandWriting**，独立于 `.md` 体系，不隶属 Markdown 文档格式）  
**MIME / 编码**：`application/vnd.logos.handwriting+json; charset=utf-8`（UTF-8 JSON）

## 1. 顶层结构

```json
{
  "format": "logos-handwriting",
  "version": 1,
  "id": "hw_xxx",
  "title": "未命名手写文档",
  "page": {
    "preset": "A4",
    "width": 794,
    "height": 1123,
    "paper": "grid"
  },
  "pages": [
    {
      "id": "p_1",
      "strokes": [
        {
          "id": "s_1",
          "tool": "pen",
          "color": "#0f172a",
          "width": 4,
          "opacity": 1,
          "points": [[120.5, 240.0, 0.55], [122.1, 242.4, 0.62]]
        }
      ]
    }
  ],
  "meta": {
    "created_at": "2026-12-20T15:00:00.000Z",
    "updated_at": "2026-12-20T15:05:00.000Z",
    "stroke_count": 1
  }
}
```

## 2. 字段约束

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `format` | string | 固定为 `"logos-handwriting"` |
| `version` | integer | 当前规范版本号 `1` |
| `page.preset` | string | `"A4"`（默认 `794×1123` 逻辑像素）或 `"custom"` |
| `page.width` / `page.height` | number | 单页逻辑坐标宽高，正数 |
| `page.paper` | string | 纸张底纹：`"blank"` \| `"ruled"` \| `"grid"` \| `"dot"` |
| `pages` | array | 至少包含 1 页；每页含唯一 `id` 与有序 `strokes` |
| `strokes[].tool` | string | `"pen"`（钢笔）\| `"highlighter"`（荧光笔） |
| `strokes[].color` | string | 十六进制颜色字符串（如 `#0f172a`） |
| `strokes[].width` | number | 逻辑笔画粗细（建议 `1–36`） |
| `strokes[].opacity` | number | 不透明度 `0–1`（钢笔 `1`，荧光笔 `0.28`） |
| `strokes[].points` | `[x, y, pressure][]` | 相对页面左上角的逻辑坐标与压感（`0–1`，缺失默认 `0.5`） |
| `meta.stroke_count` | integer | 文档全页总笔画数缓存 |

## 3. 加载、编辑与容错

1. 加载时校验 `format === "logos-handwriting"` 与 `pages` 数组；损坏或空内容自动回退为空白 A4 单页，不阻塞应用。
2. 橡皮擦按笔画级命中删除，保留完整撤销/重做历史。
3. 导出为 `.lhw` 时保留全部矢量笔画与压感信息，跨设备缩放无失真。

## 4. 转换为 Markdown 文档（`.md`）

1. 将每个非空页面渲染为**白底纯墨迹高对比 PNG**（去除底纹网格线，提升识别率）。
2. 调用 `POST /api/tools/handwriting/recognize`（`mode: "document"`），优先通过多模态视觉模型智能排版为包含标题、段落、列表、表格、行内公式（`$...$`）、块级公式（`$$...$$`）、代码块（` ```lang `）与手绘简图（` ```mermaid ` / ` ```d2 ` / ` ```svg `）的 Logos Markdown；若未配置视觉模型，自动回退到本地 ONNX OCR。
3. 多页结果以 `---` 分隔合并，在知识库生成独立的 `.md` 文档，不覆盖原 `.lhw` 文件。
