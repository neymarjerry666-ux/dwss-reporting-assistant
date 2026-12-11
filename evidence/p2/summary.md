# Stage P2 交接摘要

2026-12-03 · 本地静态原型 · 仅限虚构工程记录。改动范围为升级版工作区。交接时未找到 P1 摘要，改查 P1 的 verify.log、browser.json 及现有源码。字段以 data/field-map.md 为准。

## 实测结果

报告日为 2026-10-31，审批截止为该日 UTC+8 的最后一毫秒。

| 数据集 | 总数 | 入账 | 排除 | 合格率 | High | Medium | Info | 平均审批滞后（天） |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 基准 | 81 | 78 | 3 | 96.30% | 0 | 3 | 0 | 18/78 ≈ 0.23 |
| 第二套 | 16 | 12 | 4 | 75.00% | 2 | 3 | 0 | 45/14 ≈ 3.21 |

| 规则 | 基准 | 第二套 | 浏览器脏 CSV 预检 |
|---|---:|---:|---:|
| WIP_UNPUBLISHED | 3 | 2 | — |
| POST_CUTOFF_APPROVAL | 0 | 2 | — |
| OUT_OF_PERIOD_DATE | 0 | 1 | — |
| POST_ASOF_CLOSURE | 0 | 0 | — |
| MISSING_OR_INVALID_FIELD | 0 | 0 | 1 |
| DUPLICATE_RECORD_ID | 0 | 0 | 1 |
| CHAIN_OR_DATE_ANOMALY | 0 | 0 | 1 |

ALT-RISC-008 同时迟批和跨期，排除数只计一次。平均滞后以全部有审批时间的记录为分母，含迟批与跨期，按 UTC+8 日历日差计算。分模块列出审批字段齐备数、快照入账数和平均滞后。空分母返回 null，界面显示横线，CSV 留空。

复检必须关联已发布的首次拒绝记录，WIP 复检也执行这一约束。截止后关闭触发 Info，不单独排除。额外构造的未来关闭用例已独立复算。原始证据保留实际状态，报表与 BI 明细按报告日隐藏未来关闭日期与描述。Safety 天数仅计算入账记录，适用但未逾期为 0，不适用留空。

## 接口与导入约定

- `dist/core/audit.mjs` 导出 `rules`、`issueColumns`、`validationIssues(data, lines=[], extra=[])` 和 `auditDataset(data)`。前者映射结构校验错误，附加物理起始行 line 和细分 code。后者接受已通过校验的数据集，返回 records、issues、summary、kpi、workfronts。
- `dist/core/csv-import.mjs` 导出 `columns`、`parseCSV(text, width=Infinity)`、`preflightCSV(text, period)`、`encodeCSV(keys, rows)` 和 `powerBIPack(data)`。解析返回 line/cells，预检返回 dataset/issues，失败时 dataset 为 null。导出包为文件名到带 BOM 文本的映射。
- `dist/quality.mjs` 导出 `qualityWorkspace(helpers)`，返回数据集渲染函数。筛选与分页只影响屏幕列表。

模板含完整基准集。24 列可重排，必须各出现一次。CSV 沿用当前报告期间，生成独立 ID、虚构项目声明与 meta.source_format。日志数组用竖线分隔，单项内容不能含竖线。限制为 10 MiB 和 10,000 条逻辑记录。仅表头代表空集。结构可解析时汇总逐行错误，破损引号等无法可靠分行的语法错误在首处停止。有效批次直接替换当前数据集，旧版本保留。预检错误不混入当前数据集的 KPI 或下载包。

## 验收与复现

- [完整验证](verify.log) 运行 `npm run verify`。本机 Node 26.13.1、Python 3.9.6。[单测](tests.log) 共 126 项通过，P2 新增 34 项。两套 CSV 往返后 Q1–Q8 整体结果逐项相同。CI 配置 Node 20 / 22 与 Python 3.12，本次未触发远端 CI。
- [独立复算](audit.log) 运行 `python3 scripts/verify-audit.py evidence/p2`。Python 从原始 JSON 计算异常、总体及分模块指标、六个衍生列、快照 KPI 和工作面统计。两套数据及未来关闭变体均零偏差。四份基准下载逐字节一致。
- [禁词检查](clean.log) 运行 `npm run check:clean`，覆盖公开资源、P2 文本交付物和 Word XML。
- [Chrome 验收](browser.log) 需本机 Chrome 与可供 Node 加载的 Playwright。先运行 `node scripts/serve.mjs --port 8182`，再运行 `node scripts/browser-p2.cjs`。该可选脚本会更新本目录的截图与 CSV。浏览器下载模板后回传 81 条。脏样例第 4 行重复 ID 且缺审批角色，第 5 行审批早于业务日期，HTML 字符串仅以文本显示，当前数据集未变。筛选至一条后仍下载全量数据。已验证文件内容，未在 Power BI Desktop 中加载模型。
- 截图包括 [模板导入](clean.png)、[脏数据](dirty.png)、[下载](export.png)、[第二套](alternate.png)、[原始证据](evidence.png) 与 [手机宽度](mobile.png)。

## Power BI CSV 列名

以下顺序取自浏览器下载的表头。使用 record_id 关联异常，work_front 关联工作面。明细包含全部记录，正式统计筛选 is_eligible_snapshot=true。百分比采用 0–100。多条排除原因用竖线分隔。导出使用 UTF-8 BOM、CRLF 和双引号转义，公式前缀（含前导空白）加单引号作为文本。

### [dwss_kpi_summary.csv](dwss_kpi_summary.csv)

`as_of`, `risc_first_pass_pct`, `risc_event_pass_pct`, `unresolved_rejections`, `safety_closed_late`, `safety_open_overdue`, `eligible_rate_pct`

### [dwss_quality_issues.csv](dwss_quality_issues.csv)

`issue_id`, `rule_code`, `severity`, `record_id`, `module`, `work_front`, `field`, `message`, `recommended_action`, `escalation_role`

### [dwss_records_clean.csv](dwss_records_clean.csv)

`record_id`, `module`, `date`, `work_front`, `work_front_name`, `publication_status`, `revision`, `approved_by_role`, `approved_at`, `description`, `inspection_item`, `location`, `inspection_result`, `reinspection_of`, `weather`, `works_completed`, `issues`, `plan_next_day`, `inspection_id`, `finding`, `severity`, `due_date`, `closed_date`, `business_status`, `is_eligible_snapshot`, `exclusion_reason`, `approval_lag_days`, `safety_late_days`, `safety_open_overdue_days`, `is_initial_risc`

### [dwss_workfront_summary.csv](dwss_workfront_summary.csv)

`work_front`, `work_front_name`, `diary_records`, `risc_rejections`, `safety_findings`
