# Logos 格式化文档格式规范（`.fdoc.md`）

`.fdoc.md` 是**格式化文档**工具与知识库共用的独立 Markdown 衍生结构化格式（原 `.resume.md` 仍保留向后兼容读取，新建与另存统一使用 `.fdoc.md`）。

## 文件结构

全文件直接以指令协议编写，不使用常规 Markdown 代码围栏包裹：

```text
@doc type="resume"
template: classic_grid
theme: charcoal
title: 个人简历
page: A4
font_size: 9.8pt
header_style: grid_title
table_border: solid
@end

@profile
name: 示例姓名
role: 角色 / 副标题 / 函件号
phone: 联系电话 / 编号
email: 电子邮箱 / 颁发日期
location: 地址 / 部门 / 机构
website: 链接 / 发票号 / 有效期
avatar: vault://uploads/photo.jpg
summary: 摘要或说明（多行以 <br> 分隔）
@end
```

## 支持的文档类型（`type`）

| 类型 | 预设 ID | 页面规格 | 说明 |
| --- | --- | --- | --- |
| `resume` | `classic_grid` / `editorial_center` / `slate_band` / `academic_navy` / `clean_azure` | `A4` | 五套固定排版简历 |
| `invoice` | `commercial_invoice` | `A4` | 商业结算发票（含明细表与税额汇总） |
| `certificate` | `honor_certificate` | `A4-landscape` | 横版荣誉证书与奖状 |
| `id_card` | `id_badge_card` | `card` | 证件与身份凭证卡片 |
| `letter` | `formal_letter` | `A4` | 正式证明与通知函 |

## 正文指令

- `@split cols="50%,50%"` / `@left` / `@right` / `@end`：双栏布局容器
- `@table title="..." cols="..." border="solid|light|clean"` / `@header ...` / `| ... |` / `@end`：结构化表格（单元格支持 `{colspan=2 rowspan=2 align=right bold muted bg="#eff6ff"}`）
- `@section title="..." en_title="..." layout="cards|timeline|grid|table|text"` / `@item` / `@card` / `@end`：章节区块
- `@image src="vault://uploads/..." width="..." height="..." align="center" caption="..."`：图像区块
- `@stamp text="核验签章" sub="LOGOS 2026" color="#1e3a5f" align="right"`：签章印记
- `@divider`：分割线
- `@spacer height="16px"`：垂直留白

## 助手协同接口

- `resume_list_presets`：返回全部 9 套格式化文档预设与 `@doc` 协议说明
- `resume_build_and_preview`：解析并推送结构化 `@doc` 代码到工作台实时固定比例预览
- `resume_save_kb`：保存纯净 `.fdoc.md` 格式化文档至知识库（拒绝混入非协议正文）
- `resume_export_pdf`：导出严格对齐页面比例的 PDF 文件
