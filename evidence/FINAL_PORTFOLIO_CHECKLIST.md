# DWSS Reporting Assistant 发布前验收清单

2026-12-03（香港时间） · DWSS-2.0 · 全部使用虚构工程记录

> **后续状态注记（2026-12-18）**：本文档保留为 2026-12-03 发布前本地验收历史留痕。文末列出的 3 项手动事项（`gemini/gemini-3.5-flash-lite` 26 题盲测、Power BI Desktop 16∶9 看板对账与嵌图、GitHub Pages 上线与 macOS Word 书签抽检）均已完成并归档，最新验收状态见 [README.md](../README.md)、[VERIFICATION_SUMMARY.md](../docs/VERIFICATION_SUMMARY.md) 及 [P4 作品集记录](p4/summary.md)。

**本地验收通过，尚未上线。** 当前独立仓库位于 `main`，尚无提交或远端。GitHub Actions、线上 HTTPS 地址和二维码均待验证。外部模型结果仍为 **Pending actual LLM run**。

## 自动验收

在项目根目录运行 `npm run verify`。本机为 Node 26.13.1、npm 11.20.0、Python 3.9.6。下列九步按 `&&` 串联，遇到非零退出码立即停止。本次执行到最后一步，**总退出码为 0**。见[完整日志](p5/verify.log)和[命令定义](../package.json)。

| 检查 | 本次结果 | 退出码 |
|---|---|---:|
| Node 全量回归 | 131/131 通过，失败、跳过和取消均为 0 | 0 |
| Python Oracle | 基准与第二套数据的预期答案均一致 | 0 |
| SQLite 独立复算 | 两套快照的计数、复检与安全日期指标均一致 | 0 |
| 数据质量巡检与 CSV | 基准 78/81、第二套 12/16 条入账，另测截止后关闭。三组均零偏差，P2 四份下载逐字节一致 | 0 |
| Word OOXML 与 SHA-256 | P1 确认会话与 Word 样本 16/16 通过。11 条陈述、237 处内部链接、78 个唯一数字书签 | 0 |
| 静态资源与密钥特征 | 扫描 19 个文件，31 处相对引用指向 17 个存在的目标文件 | 0 |
| Python 评分测试 | 4/4 通过 | 0 |
| 确定性评测 | 26/26 题通过，含 4/4 份预设违规草稿被拦截。只读核验，保留现有评测报告 | 0 |
| 公开内容禁词 | 40 个文件（含本清单、P1 Word 样本）及 4 份重新生成的 Word 导出通过 | 0 |

**单元与回归测试合计 135 项。** 26 道评测题和 16 项 Word 检查分别计数。Node 提示未指定 localStorage 文件，未影响退出码。另用相同禁词规则检查两页作品集 PDF 的提取文字和元数据，以及 P5 新下载的 Word XML，均通过。PDF 抽查在本地单独执行。

## Pages 与浏览器

- [x] [静态扫描](../scripts/check-static.py)覆盖 HTML、样式、模块和数据加载。未发现外部 CDN、硬编码 localhost、回环地址或常见 API Key 特征。页内锚点、空图标 `data:,` 和下载时生成的 Blob URL 均无需远端资源。Word 库内的 XML 命名空间、注释和报错文档网址无需联网。升级该库时须复核并更新校验和。
- [x] [Pages 工作流](../.github/workflows/pages.yml)已通过本地 YAML 解析及关键步骤核对。推送到 `main` 或在该分支手动触发后，先执行完整验收，再仅上传 `dist/`。部署任务依赖验收成功，使用 `github-pages` 环境和部署所需写权限。证据、测试数据和评测日志不进入站点包。
- [x] [Chrome 158 本地记录](p5/browser.log)覆盖项目子路径 `/dwss-reporting-assistant/`。加载基准数据、查看巡检、下载模板和四份 CSV、问询 Q4 与 Q3、生成草稿、拦截四份样例、退出预览、确认并下载 Word 与会话 JSON 均通过。无外部请求、越出子路径的请求、缺失资源或页面及控制台错误。
- [x] 浏览器新导出的四份 CSV 与 P2 下载逐字节一致，新 Word 与会话的 16 项核验全部通过。可选复现命令为 `node scripts/browser-p5.cjs`，需本机 Chrome 与 Playwright，会重拍 P5 两图。下载保存在 Git 忽略的 `.runtime/p5/`。

浏览器确认由自动化测试完成。Word 桌面版的实际排版与点击跳转仍待人工抽检。当前导出页已移除沿用旧版的手工验收结论。

## 历史原型零改动

- [x] 对 `05_原型工程/` 在本次写入前和验收结束时分别递归核对，含隐藏文件和发布包。**138 个文件、24 个目录（含根目录），新增 0、删除 0、改动 0。**
- [x] 两个历史 ZIP 的大小和 SHA-256 均与该目录下 `releases/MANIFEST.json` 一致。

原型目录无独立 Git 基线。逐项比较相对路径、类型与权限、纳秒修改时间和文件内容 SHA-256。按相对路径排序，将每行 `[path, st_mode, st_mtime_ns, sha256]` 汇成紧凑 UTF-8 JSON 数组（目录哈希为 null，根路径为 `.`，保留 Unicode，无末尾换行）。前后清单的 SHA-256 相同。

```text
73554f6ba579a7bdfd4dc45a2846c2f53598d70b81bf8e55fc0ee15e8fbd9a86
```

## 真实截图与打印校样

逐个解码核对了 30 个 PNG。**应用截图 26 张、作品集浏览器截图 2 张、PDF 渲染校样 2 张。** P1 至 P4 沿用各阶段原图，P5 为本次新拍。没有 Power BI Desktop 或 Word 桌面截图。P3 展示的是预设样例。

| 来源 | 内容与原图 |
|---|---|
| P1 · 1440 × 900 | [台账](p1/1440x900-records.png) · [审核](p1/1440x900-review.png) · [SAFE-003](p1/1440x900-SAFE-003.png) · [SAFE-007](p1/1440x900-SAFE-007.png) |
| P1 · 1366 × 768 | [台账](p1/1366x768-records.png) · [审核](p1/1366x768-review.png) · [SAFE-003](p1/1366x768-SAFE-003.png) · [SAFE-007](p1/1366x768-SAFE-007.png) |
| P1 · 390 × 844 | [台账](p1/390x844-records.png) · [审核](p1/390x844-review.png) · [修订差异](p1/390x844-diff.png) · [SAFE-003](p1/390x844-SAFE-003.png) · [SAFE-007](p1/390x844-SAFE-007.png) |
| P2 · 巡检与导出 | [模板导入](p2/clean.png) · [脏数据预检](p2/dirty.png) · [导出](p2/export.png) · [第二套数据](p2/alternate.png) · [来源](p2/evidence.png) · [手机](p2/mobile.png) |
| P3 · 拦截演示 | [入口](p3/entry.png) · [未发布](p3/sample-1.png) · [迟批](p3/sample-2.png) · [证据缺项](p3/sample-3.png) · [天数错误](p3/sample-4.png) |
| P4 · 作品集网页 | [第 1 页](p4/browser-1.png) · [第 2 页](p4/browser-2.png) |
| P4 · PDF 校样 | [第 1 页](p4/print-1.png) · [第 2 页](p4/print-2.png) |
| P5 · 问询 | [Q4，SAFE-003 迟关 5 天](p5/Q4.png) · [Q3，RISC-038 无合格复检](p5/Q3.png) |

## 最后 3 件手动事项

1. [ ] **完成一轮真实 LLM 评测。** 按[评测协议](../eval/README.md)运行 `python3 eval/run_eval.py --mode deterministic --export-tasks`，逐题提交无答案任务，保留模型版本、设置、时间和原始响应。整理 `eval/results/actual.json` 后运行 `python3 eval/run_eval.py --mode llm-compare --responses eval/results/actual.json`，核对并保存 [EVAL_REPORT.md](../eval/EVAL_REPORT.md) 和对应比较日志。作品集只引用有日志支持的合成数据实测结果。此后用 `npm run verify` 回归，避免重置报告。
2. [ ] **制作 Power BI 看板。** 按[构建指南](../docs/POWER_BI_BUILD_GUIDE.md)在 Power BI Desktop 加载四份 CSV，核对关系、度量值和快照指标。导出真实的 16∶9 看板图，填入[作品集 HTML](../portfolio/DWSS_Portfolio_Case_Study_EN.html)第 2 页，再打印成两页 A4 PDF。
3. [ ] **公开仓库并验证 Pages。** 只把 `dwss-reporting-assistant/` 作为仓库根目录。检查待提交文件，排除密钥、个人会话和原始模型响应，推送 `main`。在 Settings → Pages 将 Source 设为 GitHub Actions，必要时在 Actions 手动重跑。打开部署返回的 HTTPS 地址，按上方浏览器流程复测，并用 Word 桌面版抽检书签跳转。将可点击链接和二维码回填到 [README](../README.md) 和作品集 HTML 第 1 页，重新导出[作品集 PDF](p4/DWSS_Portfolio_Case_Study_EN.pdf)。从最终 PDF 点击链接、用手机扫码，确认两者均打开同一站点，再复跑验收并推送。

简历保持原样。完成上述实测并留证后，再同步相应技能、指标和演示链接。
