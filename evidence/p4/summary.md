# P4 · English portfolio acceptance record

19 December 2026 · Synthetic project records · Four-page slate-navy A4 editorial dossier

## Browser and print

[HTML source](../../portfolio/DWSS_Portfolio_Case_Study_EN.html) · [Stylesheet](../../portfolio/portfolio.css) · [Vector QR](../../portfolio/qr-demo.svg) · [Print PDF](DWSS_Portfolio_Case_Study_EN.pdf)

Headless Chrome printed the redesigned four-page slate-navy editorial layout (`Optima` display headings, `SF Pro Text` 10 pt body copy, `SF Mono` technical IDs) to exactly four portrait A4 pages (`594.96 × 841.92 pt`, `overflowPx: 0` across all four sheets). Each page focuses on one primary visual with generous whitespace: Page 1 pairs a 2× full-workspace hero capture (`ui-workspace-hero.png`) with three top-level verified metrics and a scannable live demo QR; Page 2 presents the three-stage review workflow, enlarged word-level diff (`ui-review-diff.png`), and Word citation chain (`C09 → [SAFE-003] → src_74 → Annex B`); Page 3 showcases the 4K Power BI Desktop 16:9 dashboard (`../p2/powerbi-dashboard.png`, palette-unified to `#243B5A` slate-navy with all verified figures intact) across full printable width above a three-tier escalation guide; Page 4 compares deterministic DWSS rules against scored `gemini/gemini-3.5-flash-lite` 26-task blind benchmark results with two observed failure spotlights (`P14`, `P25`), role summary, and honest scope limits.

| Sheet | Browser capture (2×) | PDF rendered at 200 dpi |
|---|---|---|
| 01 · Overview and live workspace | [Screen 1](browser-1.png) | [Print 1](print-1.png) |
| 02 · Review workflow and Word traceability | [Screen 2](browser-2.png) | [Print 2](print-2.png) |
| 03 · Power BI dashboard and triage | [Screen 3](browser-3.png) | [Print 3](print-3.png) |
| 04 · Empirical benchmark and project scope | [Screen 4](browser-4.png) | [Print 4](print-4.png) |

## Verification

- `npm run verify` — passed 131 Node tests, 4 Python scoring tests, independent Python/SQLite reconciliation, P2 byte-for-byte CSV audit, 16/16 Word OOXML & SHA-256 checks, static asset scan, 26/26 deterministic benchmark check, and `npm run check:clean` (covering `portfolio/` HTML, CSS, and SVG).
- PDF geometry and cleanliness check — confirmed exactly 4 portrait A4 pages (`594.96 × 841.92 pt`), 2 clickable hyperlink annotations on Page 1, 0 prohibited terms, and 0 placeholder strings in extracted PDF text and metadata.
- Visual inspection of all four 200 dpi rendered pages confirmed crisp single-line headings, edge-to-edge full-width visual frames, legible unzoomed Power BI KPIs, consistent slate-navy palette, and zero clipping or page-break overflow.

## Evidence and completed checks

[P1 confirmed example](../p1/summary.md) · [P2 audit and export schema](../p2/summary.md) · [P2 Power BI capture](../p2/powerbi-dashboard.png) · [P3 checks](../p3/summary.md) · [Benchmark](../../eval/EVAL_REPORT.md) · [Field definitions](../../data/field-map.md)

- Verified: live GitHub Pages URL & QR, manual click-through bookmark navigation in Microsoft Word on macOS (desktop screenshot not attached), scored 26-task external LLM benchmark (`gemini/gemini-3.5-flash-lite`), and Power BI Desktop PBIX refresh, DAX reconciliation, and unified 16:9 capture.
- Remaining placeholders: none. Scope boundaries remain unchanged: synthetic records only; no production DWSS API connection, authenticated identity, or formal sign-off is claimed.
