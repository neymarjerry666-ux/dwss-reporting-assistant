# P4 · English portfolio acceptance record

19 December 2026 · Synthetic project records · Four-page slate-navy A4 editorial dossier (v3)

## Browser and print

[HTML source](../../portfolio/DWSS_Portfolio_Case_Study_EN.html) · [Stylesheet](../../portfolio/portfolio.css) · [Vector QR](../../portfolio/qr-demo.svg) · [Print PDF](DWSS_Portfolio_Case_Study_EN.pdf)

Headless Chrome printed the four-page slate-navy editorial dossier (`Optima` single-line display headings locked to a uniform top anchor across all four pages, `SF Pro Text` body copy, `SF Mono` technical IDs) to exactly four portrait A4 pages (`594.96 × 841.92 pt`, `overflowPx: 0` across all four sheets):

- **Page 1 (`Overview & personal contribution`)**: Leads with a plain-English public works reporting problem, personal contribution strip (distinguishing HKU group prototype leadership from independent portfolio extension), 2× English-locale workspace hero capture ([ui-workspace-hero.png](ui-workspace-hero.png), `October 2026` date control), three core metrics (`78 of 81`, `7 QA rules`, `237 citations`), and live demo links + vector QR.
- **Page 2 (`Claim edit review & Word traceability`)**: Shows the three-stage cutoff/review/export controls, cropped Claim `C09` revision diff ([ui-review-diff.png](ui-review-diff.png)), and full-width 300 dpi Microsoft Word native excerpts tracing `[SAFE-003]` from body paragraph ([word-c09-body.png](word-c09-body.png)) to Annex B (`due_date: 2026-10-12`, `closed_date: 2026-10-17`, [word-safe003-annex.png](word-safe003-annex.png)), with clear separation between automated confirmation, 16 OOXML checks, manual Word spot-check, and SHA-256 snapshot identity boundaries.
- **Page 3 (`Power BI dashboard & month-end safety follow-up`)**: Pairs the full-width 4K Power BI Desktop dashboard ([../p2/powerbi-dashboard.png](../p2/powerbi-dashboard.png), palette-unified to `#243B5A` slate-navy with all figures intact) with a side-by-side comparison of `SAFE-003` (closed 5 days late, complete) vs. `SAFE-007` (open on 31 Oct, 3 days overdue, action required) and separate CSV byte-for-byte vs. DAX measure reconciliation.
- **Page 4 (`Testing rules on 26 synthetic tasks & scope`)**: Compares DWSS rules (`#243B5A`) against `gemini/gemini-3.5-flash-lite` (`#8FA3B8`) with explicit fractions, verified failure breakdown (`3` format-only in `P06`, `P11`, `P12` vs. `8` substantive count, cutoff-logic, or unpublished-record errors), `P11` (alternate test set) and `P14` case cards, method limits, honest AI-coding & synthetic-data disclosure, and clickable link to [EVAL_REPORT.md](../../eval/EVAL_REPORT.md).

| Sheet | Browser capture (2×) | PDF rendered at 200 dpi |
|---|---|---|
| 01 · Overview and personal contribution | [Screen 1](browser-1.png) | [Print 1](print-1.png) |
| 02 · Claim edit review and Word traceability | [Screen 2](browser-2.png) | [Print 2](print-2.png) |
| 03 · Power BI dashboard and safety follow-up | [Screen 3](browser-3.png) | [Print 3](print-3.png) |
| 04 · 26-task comparison and scope | [Screen 4](browser-4.png) | [Print 4](print-4.png) |

## Verification

- `npm run verify` — passed 131 Node tests, 4 Python scoring tests, independent Python/SQLite reconciliation, P2 byte-for-byte CSV audit, 16/16 Word OOXML & SHA-256 checks, static asset scan, 26/26 deterministic benchmark check, and `npm run check:clean` (covering `portfolio/` HTML, CSS, and SVG).
- PDF geometry and cleanliness check — confirmed exactly 4 portrait A4 pages (`594.96 × 841.92 pt`), 3 clickable hyperlink annotations (2 on Page 1, 1 on Page 4), 0 prohibited terms, and 0 placeholder strings in extracted PDF text and metadata.
- Visual inspection of all four 200 dpi rendered pages confirmed uniform masthead-to-H1 alignment, crisp single-line headings, English date control, sharp Word body/Annex B excerpts, legible Power BI KPIs, clear B&W contrast on Page 4 bars, and zero clipping or page-break overflow.

## Evidence and completed checks

[P1 confirmed example](../p1/summary.md) · [P2 audit and export schema](../p2/summary.md) · [P2 Power BI capture](../p2/powerbi-dashboard.png) · [P3 checks](../p3/summary.md) · [Benchmark](../../eval/EVAL_REPORT.md) · [Field definitions](../../data/field-map.md)

- Verified: live GitHub Pages URL & QR, manual click-through bookmark navigation in Microsoft Word on macOS (with 300 dpi body & Annex B excerpts embedded on Page 2), scored 26-task external LLM comparison (`gemini/gemini-3.5-flash-lite`), and Power BI Desktop PBIX refresh, DAX reconciliation, and unified 16:9 capture.
- Remaining placeholders: none. Scope boundaries remain unchanged: synthetic records only; no live model, production DWSS API connection, authenticated reviewer identity, or legal sign-off is claimed.
