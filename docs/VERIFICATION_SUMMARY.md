# Verification summary

Local automated checks on 3 December 2026 (re-verified through 18 December 2026) used synthetic construction records for the month ending 31 October 2026. Run `npm run verify` from the project root to reproduce the automated checks offline.

## Tests and benchmark

All 135 regression and scoring tests passed (131 Node.js and 4 Python). Independent Python and SQLite calculations found no discrepancies in either dataset.

The [deterministic benchmark](../eval/EVAL_REPORT.md) passed 26 of 26 cases, including 15 exact numeric answers and four refusals. The review gate blocked all four intentionally flawed drafts. These results describe the rule-based workflow. Five separate [collector tests](../eval/test_collect_llm_responses.py) passed with mock responses and no network calls.

## CSV reconciliation

Python independently checked the baseline, alternate and later-closure cases. All four saved baseline downloads matched the verified exports byte for byte. The first row of each file lists its columns.

[Records](../evidence/p2/dwss_records_clean.csv) · [Quality flags](../evidence/p2/dwss_quality_issues.csv) · [Snapshot KPIs](../evidence/p2/dwss_kpi_summary.csv) · [Work fronts](../evidence/p2/dwss_workfront_summary.csv)

| Dataset | Eligible / total | Excluded IDs | High / Medium / Info flags | Mean approval lag |
|---|---:|---:|---:|---:|
| Baseline | 78 / 81 | 3 | 0 / 3 / 0 | 0.23 days |
| Alternate | 12 / 16 | 4 | 2 / 3 / 0 | 3.21 days |

The baseline safety table should show SAFE-003, closed five days late, and SAFE-007, still open three days overdue. In the alternate dataset one ID triggered two flags.

## Word export

The [confirmed sample](../evidence/p1/demo.docx) passed [16 of 16 checks](../evidence/p1/word.json) against the saved session, including the SHA-256 fingerprint and OOXML links. Its 11 claims contain 237 citations pointing to 78 source bookmarks. The sample reviewer was automated. The fingerprint cannot establish reviewer identity or legal sign-off.

## Public files and print

The static site check found 31 relative references to 17 distinct targets across 19 files. It passed the path and credential-pattern checks. The public-content scan covered documentation, scripts, site assets, CSVs and saved and regenerated Word XML.

A separate check of the [case study](../evidence/p4/DWSS_Portfolio_Case_Study_EN.pdf) confirmed four portrait A4 pages and no prohibited terms in extracted text or metadata. All four rendered pages were inspected for clipping and visual spacing. [Page 1](../evidence/p4/print-1.png) · [Page 2](../evidence/p4/print-2.png) · [Page 3](../evidence/p4/print-3.png) · [Page 4](../evidence/p4/print-4.png)

## Post-release and manual verification

- **Live deployment and QR** — GitHub Pages (`https://neymarjerry666-ux.github.io/dwss-reporting-assistant/`) passed Actions verification and deployment; both the live URL and the vector QR printed in Page 1 of the case study PDF were checked.
- **Desktop Word navigation** — Manual click-through from Claim `C09` `[SAFE-003]` to its Annex B source entry was verified in Microsoft Word on macOS; 300 dpi Word-rendered excerpts of both the body paragraph and Annex B target entry are archived at [word-c09-body.png](../evidence/p4/word-c09-body.png) and [word-safe003-annex.png](../evidence/p4/word-safe003-annex.png) and embedded on Page 2 of the case study PDF.
- **Power BI Desktop validation** — The model was refreshed in Power BI Desktop against the four reconciled baseline CSVs and checked in both full-dataset and `Road widening` slicer states (`78/81` eligible, `96.30%`, `92.11%` RISC first-pass, `1` unresolved rejection, `1` late closure, `0.23` mean approval lag, `31` diary entries, `3` Medium WIP flags). The final 16:9 capture (palette-aligned to slate-navy `#243B5A` with all data and text intact) is archived at [powerbi-dashboard.png](../evidence/p2/powerbi-dashboard.png) and embedded full-width on Page 3 of the case study PDF.
- **External LLM benchmark** — Scored 26 synthetic reporting tasks against `gemini/gemini-3.5-flash-lite` (`temperature = 0`, JSON mode, `2026-12-11T18:43:18Z`): `15/26 (57.7%)` overall, `6/15 (40.0%)` numeric tasks passing exact checks, `154/159 (96.9%)` citation precision (`100.0%` recall), `23/26 (88.5%)` with no detected WIP/post-cutoff leakage, `4/4 (100.0%)` abstention, and `1/1 (100.0%)` verification gate catch rate (across the 11 failed model tasks: 3 format-only misses in `P06`, `P11`, `P12`, and 8 substantive count, cutoff-logic, or unpublished-record errors). See the [benchmark report](../eval/EVAL_REPORT.md).
- **Scope boundaries** — Synthetic demonstration records only; no production DWSS API integration, authenticated reviewer identity, formal certification, or legal sign-off is claimed.
