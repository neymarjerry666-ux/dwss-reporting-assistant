# 合成数据字段映射与口径

版本 B-0.1；schema_version 1.0。声明：**prototype schema inspired by DWSS workflows**。读取官方标准不等于实现接口或满足其完整要求；下表是原型适配说明，不是合规证书。

## 实际读取的原文

[DEVB Data Standardisation Report for DWSS v1.2，December 2025](https://www.devb.gov.hk/filemanager/en/content_29/Data_Standardisation_Report_for_DWSS.pdf)，2026-11-13 在线读取。此文件当前未在课程目录发现。本次读取相关正文及字段表，没有声称逐页审阅全部 173 页，未改动上级课程文件。

以下页码为**文档印刷页码**，括号为 **PDF 阅读器从 1 开始的页码**；两者相差 3。记录精确章节便于复查。原文仅提供设计参照，所有项目、机构、记录和审批角色均虚构。

| 原文字段或概念 | 原型字段 | 用途与适配差异 | 实际来源位置 |
| --- | --- | --- | --- |
| Dataset ID；期间起止列 | meta.dataset_id、period_from、period_to | 标识具体合成数据集及业务期间；原文日期紧凑写法改为 YYYY-MM-DD | §4.3.18，p43（PDF46）；§4.4.5，p54（PDF57） |
| RISC 表单唯一编号及源编号 | record_id | 简化为本数据集唯一 ID；不实现原文完整编号组成或双编号回查 | §4.3.18，p43（PDF46） |
| Inspection Result | inspection_result | 将本原型允许的两类业务结果写为 Approved/Rejected；未实现原文全部数字编码 | §4.3.17–18，p43–44（PDF46–47） |
| Location；检查实际日期列 | location、date | RISC 地点与实际事件日期；未实现全部提交、签收及计划日期列 | §4.3.18，p44（PDF47） |
| RISC 版本号列 | revision | 记录修订号。复检是独立事件，另用 reinspection_of 关联，不把复检等同表单修订 | §4.3.18，p44（PDF47）；关联字段为自拟 |
| 日志唯一编号和版本号列 | SiteDiary.record_id、revision | 简化记录身份；字段命名与原文不同 | §4.4.5，p54（PDF57） |
| 日志原始记录与资源字段表 | weather、works_completed、issues、plan_next_day | 本原型自拟叙述字段；不是逐字段对接该资源字段表，空数组表示未提供内容 | §4.4.5 / 表4-18，p54–55（PDF57–58），仅为模块参照 |
| 整改约定日期和完成日期概念 | due_date、closed_date | 自拟逐 finding 日期；仅用于原型逾期计算 | §2.4.8，p10（PDF13）；§4.5.8 / 表4-24，p66（PDF69） |
| 安全巡查记录汇总粒度 | inspection_id、record_id | 一次巡查可含多条 finding；本原型按 finding 存行并另计巡查数，不能把7个问题说成7次巡查 | §4.5.8，p66（PDF69），finding 拆分为自拟 |
| 原表单流程状态 | publication_status | 本原型自拟 Published/WIP 报告门槛，不是官方流程状态的等价编码 | 原文§4.3.16，p43（PDF46）；门槛来自团队指南 |
| 无直接一一映射 | approved_by_role、approved_at | 虚构审批角色与快照可用时间；不是原文各签署时间的替代实现或真实签章 | 自拟原型控制字段 |
| 无直接一一映射 | work_front、description、reinspection_of、finding、severity、business_status | 检索、复检链及问题状态；具体枚举由原型定义 | 自拟，依制作指南第3节 |
| 无直接一一映射 | schema_version、meta.synthetic、seed、timezone、as_of、snapshot_cutoff、notice、schema_basis、project、contractor、work_fronts | 声明虚构、复现、期间和数据边界；非官方数据传输协议 | 自拟，依制作指南第3节 |

原文的安全整改概念存在需区分的表述：§2.4.8 说明完成日晚于约定日；§4.5.8 又使用超过三天的阈值。本原型**固定执行团队指南的任意正日数逾期口径**，没有将该指标命名为官方表4-24 的合规统计，也未尝试消解原文差异。基准例逾期5天，两种阈值不会改变该例，但第二套的3天用例会暴露口径区别。

## 实施约束

- 公共字段：record_id、module、date、work_front、description、publication_status、revision、approved_by_role、approved_at。三个 module 值固定为 RISC / SiteDiary / Safety；与官方模块缩写不作等价认证。
- RISC：inspection_result、inspection_item、location、reinspection_of；首次为 null，复检必须指向同地点、同项目工作面、同项目检查项的初次拒绝记录，且检查及审批先后有效。
- SiteDiary：weather 非空；works_completed、issues、plan_next_day 为文字数组。无下月或次日计划依据时不生成计划，基准 plan_next_day 均为空。
- Safety：inspection_id、finding、severity（Low/Medium/High）、due_date、closed_date、business_status（Open/Closed）；一行一个问题。同次巡查的日期和工作面一致，此为原型简化约束。
- Published 需要有效且含时区的批准时间和虚构角色；WIP 批准字段显式为 null。有效结构允许截止后批准记录存在，但正式取数排除它。
- 合法日期按真实日历校验；审批不早于业务日期，整改完成和到期日不早于问题发现日；关闭状态与日期一致。只有一个修订快照/ID，不在本版实现多修订去重或历史事件重建。
- 1.0 版时区固定 Asia/Shanghai；通用导入不固定81条或固定模块数量，最多10000条，可接受空集。业务日期超出月份可作为边界测试输入，正式快照会排除。

## 固定快照与计算

本阶段两套数据的 as_of 都为 2026-10-31；cutoff 为 2026-10-31T23:59:59.999+08:00。formal snapshot 同时要求 Published、业务日期在 period_from..as_of 内、approved_at 不晚于 cutoff。浏览器今天日期不参与计算。

| 指标 | 明确口径 |
| --- | --- |
| RISC检查事件 | 正式快照中 RISC 行数，包含复检 |
| 首次请求 | 进一步要求 reinspection_of=null |
| 初次拒绝未解决 | 正式首次拒绝中，没有正式 Approved 复检指向其 ID；WIP、月底后批准和跨月未来复检不解除月底未解决状态 |
| 逾期后关闭 | closed_date 非空且不晚于 as_of，并且 closed_date>due_date；日历日相减 |
| 月底仍未关闭 | closed_date 为空或晚于 as_of；其中 due_date<as_of 才算月末逾期，到期当天不算逾期 |
| 通过率 | 首次通过率35/38与检查事件通过占比37/40分列，不用含糊的“合格率” |

这里只能说明结构和日期一致，不能自动证明自然语言描述真实或足以支持未来报告。固定测试情节由断言检查；其他导入内容仍需人工核对。
