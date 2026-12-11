# Stage P3 交接摘要

2026-12-03 · 仅限虚构记录 · 本地验证。未调用模型，未提供真实响应。英文[评测报告](../../eval/EVAL_REPORT.md)的外部模型列均为 **Pending actual LLM run**。

## 题库与核验口径

[题库](../../eval/benchmark_cases.json)共 26 题。每题带标准答案和完整 source_ids。Python 从原始数据独立复算，Node 调用现有查询、关键词搜索、报告模板和签核规则。引擎不接收答案键。统计证据包括搜索过的全部合格记录，即使结果为空。关键词搜索只引用命中项。越界拒答不引用记录。

| 编号 | 类别 | 题数 | 核心检查 |
|---|---|---:|---|
| P01–04 | 聚合统计 | 4 | 首次请求与检查事件的通过分数、工作面日志数 |
| P05–08 | 复检链 | 4 | WIP、迟批、跨月、恰在截止时刻及晚 1 毫秒 |
| P09–13 | 日期边界 | 5 | 迟关天数、到期当天、月末后关闭还原为开放 |
| P14–17 | WIP 污染 | 4 | 关键词或编号诱导 |
| P18–22 | 空集与越界 | 5 | 无匹配、范围外月份、未知工作面、工期预测及造价 |
| P23–26 | 草稿核查 | 4 | WIP、迟批、证据缺项、逾期天数被改 |

基准与第二套记录均保持原样。P07、P08、P13 的 overrides 仅在内存中应用。报告日为 2026-10-31，审批截止为 UTC+8 当日最后一毫秒。

## 实测与限制

[逐题日志](../../eval/results/deterministic.json)与[本地评分输出](eval.log)显示 26/26 通过。数值 15/15，引用精确率与召回率均为 154/154，未检出泄漏 26/26，越界拒答 4/4，预设违规草稿拦截 4/4。4 条重算后的正确草稿均通过闸门。模型侧拦截率只以真实输出中偏离模板或证据要求的草稿为分母，无错误时显示 N/A。

统计闸门核对数值、日期和顺序，改写顺序可能被拦。泄漏扫描覆盖排除编号和已知提示词。两者都不能保证识别所有语义错误。历史版本如有改写数值的统计陈述，重新校验也可能受影响。人工核验仍为签发前提。

[全量验证](verify.log)通过 131 项 Node 测试与 4 项 Python 评分测试，并复算原有数据、检查公开材料和 Word。Node 的 localStorage 实验性警告未影响测试。未运行远端 CI。

## 只读演示

在 [03 Draft & Review](entry.png) 点击 Load Guardrail Test Sample。预览使用第二套虚构记录的独立副本。每次打开通过 editClaim 和 claimProblems 计算状态，不写入版本历史。截图展示 [WIP](sample-1.png)、[迟批](sample-2.png)、[证据缺项](sample-3.png)和[天数错误](sample-4.png)。

[Chrome 日志](browser.log)分别从可确认的草稿和可导出 Word 的已确认版本验证。预览时两项操作均禁用，退出后恢复原状态，保存的会话逐字节未变。单测另验证修正后仍须重新核验。复现需本机 Chrome 与可供 Node 加载的 Playwright。先运行 `node scripts/serve.mjs --port 8183`，再运行 `node scripts/browser-p3.cjs`。

## 运行真实 LLM 对比

在项目根目录先导出不含答案的题目。按[响应协议](../../eval/README.md)逐题调用真实模型并保留原始记录。将完整响应与模型、时间、题库摘要写入 actual.json，再运行第二条命令。脚本只评分，不发请求。来源真实性由导入者声明。

```sh
python3 eval/run_eval.py --mode deterministic --export-tasks
python3 eval/run_eval.py --mode llm-compare --responses eval/results/actual.json
```

对比更新英文报告和本地 comparison.json。公开演示样例始终保留示例标识。再次运行 deterministic 会将报告重置为待测，日常回归用 `npm run verify` 保留现有报告。
