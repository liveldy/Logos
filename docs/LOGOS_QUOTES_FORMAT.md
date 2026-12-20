# Logos 语录文档格式规范（`.quotes.md`）

`.quotes.md` 是**智者知明**工具与知识库共用的独立 Markdown 衍生结构化格式，文件整体遵循行式指令协议，不使用常规 Markdown 代码块包裹。

## 文件结构

```text
@quotes title="智者知明 · 箴言集" subtitle="沉思与格言" theme="slate" interval="8"

@quote id="q1" author="Marcus Aurelius" source="沉思录" tags="哲学,自律"
text: 你有权主宰自己的心灵，而非外界的纷扰。领悟这一点，你便拥有了力量。
note: 晨读摘录，常怀定力。
audio: vault://uploads/quotes/marcus_q1.mp3
image: vault://uploads/quotes/stone_light.jpg
@end
```

## 文档头指令 `@quotes`

| 属性 | 必填 | 说明 |
| --- | --- | --- |
| `title` | 否 | 语录集标题 |
| `subtitle` | 否 | 副标题 |
| `theme` | 否 | 配色主题：`slate`、`midnight`、`cobalt`、`emerald`（默认 `slate`） |
| `interval` | 否 | 自动播放轮播间隔秒数（`3`–`60`，默认 `8`） |

## 语录条目 `@quote ... @end`

头部可选属性：`id`、`author`（作者/出处人物）、`source`（著作/来源）、`tags`（逗号分隔标签）。

内部键值行（仅 `text` 为必填，其余可选；多行文本可直接使用多个 `text:` 或换行缩进续行）：

- `text:` 语录正文
- `note:` 批注 / 感悟（可选）
- `audio:` 音频链接（可选，支持资源仓相对链接 `vault://uploads/...`、`vault://artifacts/...` 或 `http(s)://` 外链）
- `image:` 配图链接（可选，支持资源仓相对链接 `vault://uploads/...`、`vault://artifacts/...` 或 `http(s)://` 外链）

## 校验与解析规则

1. 解析器仅按 `@quotes` / `@quote` / `@end` 指令协议读取，不按普通 Markdown 散文或代码围栏渲染。
2. 合法资源路径仅允许 `vault://`、`/api/auth/storage/download`、`/uploads/`、`/artifacts/`、`http://`、`https://`、`data:image/*`、`data:audio/*`。
3. 语录集保存后扩展名固定为 `.quotes.md`。
