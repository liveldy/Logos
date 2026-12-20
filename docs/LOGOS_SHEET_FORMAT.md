# Logos 表格文档格式规范（`.sheet.md` v2）

`.sheet.md` 是知明 Logos 的独立 Markdown 衍生电子表格格式，全文件采用行式指令协议编写，不使用常规 Markdown 散文或代码围栏包裹。

## 文件结构

```text
@sheet title="项目预算表" active="s1"

@tab id="s1" name="收支明细" cols="6" rows="14" colWidths="170,100,110,120,110,140" colHeaders="0:项目,1:数量,2:单价,3:小计" freezeRow=1 freezeCol=0
@cell A1 b=1 bg="#f1f5f9" | 项目名称
@cell B1 b=1 align=right bg="#f1f5f9" | 数量
@cell C1 b=1 align=right bg="#f1f5f9" | 单价
@cell D1 b=1 align=right bg="#f1f5f9" | 小计
@cell A2 | 示例条目 A
@cell B2 align=right fmt=number | 2
@cell C2 align=right fmt=currency | 480
@cell D2 align=right fmt=currency note="含税前金额" | =B2*C2
@cell A3 b=1 cs=1 | 合计
@cell D3 b=1 align=right bg="#eff6ff" fmt=currency | =SUM(D2:D2)
@end
```

## 工作表与单元格属性

- `@tab` 属性：`id`、`name`、`cols`、`rows`、`colWidths`、`colHeaders`（自定义表头，`0:名称,1:数量`）、`freezeRow`、`freezeCol`、`hiddenRows`、`hiddenCols`。
- `@cell <地址> [属性...] | <内容或公式>`：
  - 样式：`b=1`（加粗）、`i=1`（斜体）、`align=left|center|right`、`fg="#hex"`、`bg="#hex"`、`fmt=general|number|currency|percent`
  - 结构与批注：`cs=N`（列合并）、`rs=N`（行合并）、`note="..."`（单元格批注）
- 公式（以 `=` 开头）：`SUM`、`AVERAGE`/`AVG`、`MEDIAN`、`STDEV`、`MIN`、`MAX`、`COUNT`、`IF`、`ROUND`、`ABS`、`POWER`、`SQRT`、`UPPER`、`LOWER`、`LEN`、`CONCAT`、`TODAY`、四则运算与区间引用（`A1:D10`）。

## 可视化编辑特性

- 专用右键菜单（剪切/复制/粘贴、清空内容/格式、插删行列、隐藏/显示行列、合并/取消合并、数值格式、单元格批注、排序、自定义列标题）
- 多格选区（拖动或 `Shift+点击`）并在底部状态栏实时统计选区 `计数 / 求和 / 均值`
- 冻结首行 / 冻结首列、查找与替换、多工作表、撤销重做、CSV 导入导出与打印导出
