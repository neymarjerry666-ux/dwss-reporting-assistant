# Verification summary

Local checks on 3 December 2026 used synthetic construction records for the month ending 31 October 2026. Run `npm run verify` from the project root to reproduce the automated checks offline.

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

A separate check of the [case study](../evidence/p4/DWSS_Portfolio_Case_Study_EN.pdf) confirmed two portrait A4 pages and no prohibited terms in extracted text or metadata. Both rendered pages were inspected for clipping. [Page 1](../evidence/p4/print-1.png) · [Page 2](../evidence/p4/print-2.png)

## Pending checks

- Refresh the model in Power BI Desktop, check the DAX results against the CSVs and capture the dashboard.
- Follow a citation in desktop Word and capture the destination.
- Publish the demo and verify the URL and printed QR code.
- Collect and score actual external model responses using the [benchmark protocol](../eval/README.md). No external model scores are available.
