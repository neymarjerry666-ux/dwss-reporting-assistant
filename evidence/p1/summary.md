# Stage P1 交接摘要（依据 P1 实测产物补齐）

2026-12-03 · 独立升级版工作区 `07_求职作品集升级版/dwss-reporting-assistant/` · 本地静态原型 · 仅限虚构工程记录。本摘要依据 P1 已留存的 `verify.log`、`browser.json`、`word.json`、`demo.docx`、`session.json`、13 张多分辨率截图及现有源码据实整理，原课程归档目录 `05_原型工程/` 保持未改动。

## 核心改动与模块约定

- **独立化与代码整理**：建立零外部依赖 `package.json`（`dwss-reporting-assistant@2.0.0`，Node `>=20`）、`.github/workflows/ci.yml` 与标准格式化的 `dist/app.mjs`、`dist/core/*.mjs`；本地静态服务 `scripts/serve.mjs` 默认端口改为 `8080`。
- **去课程代号与历史兼容**：对外版本标识更新为 `APP_VERSION = "DWSS-2.0"`、规范化标识为 `CANONICALIZATION = "DWSS-C14N-1"`、Word 导出元数据清理为通用工作区名称；`session.mjs` 保留对历史归档确认快照（`tests/fixtures/C-0.1-review-session.json`、`D-1.0-session.json`）的校验兼容，同时新修订版本均写入当前版本标识。
- **公开禁词门禁**：新增 `scripts/check-public-clean.mjs`（`npm run check:clean`），扫描公开静态资源、文档、已导出 `.docx` 及内存重新生成的 Word XML（含拆分 runs 与元数据），防止任何禁词泄露。
- **桌面表格修复与审核交互增强**：
  - 调整 `dist/styles.css` 布局，消除桌面端记录台账首列裁切；
  - 新增 `dist/core/diff.mjs`（导出 `wordDiff(original, revised)`），在审核区为修订陈述渲染红绿词级 Diff 对比；
  - 在审核陈述卡片增加可点击内联来源芯片（如 `[SAFE-003]`），打开 Safety 来源弹窗时高亮展示状态标签（`Actual (closed)` / `Open as of YYYY-MM-DD`）、`due_date`、`closed_date`、`as_of` 与实际逾期/超期日历天数。

## 实测验证结果

- **自动化回归测试（[verify.log](verify.log)）**：92 项测试全部通过（0 失败、0 跳过），覆盖既有 85 项基线测试与 P1 新增的 7 项测试（`tests/p1.test.mjs`：Diff 还原、历史指纹保留、公开禁词与 Word XML 门禁）。
- **独立双轨复算（[verify.log](verify.log)）**：`python3 scripts/build-expected.py --check` 与 `python3 scripts/audit-counts.py` 均零偏差通过。
- **Word 导出与结构核验（[word.json](word.json)）**：实测确认快照 `V-86e0a248-4669-4f53-9a91-e2a7a49158c0` 导出 [demo.docx](demo.docx)（16,948 字节，11 条陈述、237 处文内链接、78 个唯一数字书签），16/16 项 OOXML 与 SHA-256 一致性检查全部通过；`npm run check:clean` 扫描 16 个公开文件及 5 份重新生成的 Word XML 全部通过。
- **浏览器多分辨率验收（[browser.json](browser.json)，Chrome 158.0.8127.89）**：
  - `1440×900`：记录表 `width = 1036 / scroll = 1036 / fit = true`，0 控制台报错；
  - `1366×768`：记录表 `width = 962 / scroll = 962 / fit = true`，0 控制台报错；
  - `390×844`：记录表 `width = 314 / scroll = 314 / fit = true`，0 控制台报错；
  - 均核验 `SAFE-003`（`Actual (closed)` / `5 calendar days late`，`2026-10-12` → `2026-10-17`）与 `SAFE-007`（`Open as of 2026-10-31` / `3 calendar days overdue`，`due 2026-10-28`）高亮摘要卡片。

## 留存截图与产物清单（`evidence/p1/`）

- 桌面 1440×900：[1440x900-records.png](1440x900-records.png)、[1440x900-review.png](1440x900-review.png)、[1440x900-SAFE-003.png](1440x900-SAFE-003.png)、[1440x900-SAFE-007.png](1440x900-SAFE-007.png)
- 桌面 1366×768：[1366x768-records.png](1366x768-records.png)、[1366x768-review.png](1366x768-review.png)、[1366x768-SAFE-003.png](1366x768-SAFE-003.png)、[1366x768-SAFE-007.png](1366x768-SAFE-007.png)
- 手机 390×844：[390x844-records.png](390x844-records.png)、[390x844-review.png](390x844-review.png)、[390x844-diff.png](390x844-diff.png)、[390x844-SAFE-003.png](390x844-SAFE-003.png)、[390x844-SAFE-007.png](390x844-SAFE-007.png)
- 导出与日志：[demo.docx](demo.docx)、[session.json](session.json)、[word.json](word.json)、[browser.json](browser.json)、[verify.log](verify.log)

## 已知边界

- `word.json` 仅验证 OOXML 内部结构与快照指纹，Word 桌面端外观渲染与实际跳转仍需人工打开抽检。
