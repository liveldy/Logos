# Logos 表格文档格式规范（`.sheet.md`）

`.sheet.md` 是知明 Logos 的独立 Markdown 衍生电子表格格式，全文件采用行式指令协议编写，不使用常规 Markdown 散文或代码围栏包裹。

## 文件结构

```text
@sheet title="项目预算表" active="s1"

@tab id="s1" name="收支明细" cols="6" rows="12" colWidths="160,110,110,110,110,140"
@cell A1 b=1 bg="#f1f5f9" | 项目名称
@cell B1 b=1 align=right bg="#f1f5f9" | 数量
@cell C1 b=1 align=right bg="#f1f5f9" | 单价
@cell D1 b=1 align=right bg="#f1f5f9" | 小计
@cell A2 | 云服务器
@cell B2 align=right | 2
@cell C2 align=right | 480
@cell D2 align=right | =B2*C2
@cell A3 b=1 | 合计
@cell D3 b=1 align=right bg="#eff6ff" | =SUM(D2:D2)
@end
```

## 指令说明

- `@sheet title="..." active="tabId"`：工作簿头信息与默认激活工作表。
- `@tab id="..." name="..." cols="N" rows="M" colWidths="120,100,..."`：定义一个工作表（以 `@end` 结束）。
- `@cell <地址> [属性...] | <原始文本或公式>`：
  - 支持属性：`b=1`（加粗）、`i=1`（斜体）、`align=left|center|right`、`fg="#hex"`（文字色）、`bg="#hex"`（背景色）。
  - 公式以 `=` 开头，支持：`SUM`、`AVERAGE`/`AVG`、`MIN`、`MAX`、`COUNT`、`IF`、`ROUND`、`ABS`、单元格引用（`A1`、`B12`）、区间（`A1:C10`）及四则运算（`+ - * / ^ ( )`）。
  - 仅存储非空或带样式单元格，文件体积轻量且适合版本对比与 AI 读写。

## 交互能力

在知识库中打开 `.sheet.md` 时，「可视化」模式将加载独立电子表格编辑器，支持公式栏、多工作表、单元格格式、行列增删、列宽拖拽、排序、筛选、撤销/重做及 CSV 导入导出；「源码」模式可直接查看/编辑协议文本，「预览」模式显示计算后的渲染表格。
