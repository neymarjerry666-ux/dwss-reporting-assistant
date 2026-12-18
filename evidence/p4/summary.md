# P4 · English portfolio acceptance record

18 December 2026 · Synthetic project records · Finalized slate-navy A4 dossier

## Browser and print

[HTML source](../../portfolio/DWSS_Portfolio_Case_Study_EN.html) · [Stylesheet](../../portfolio/portfolio.css) · [Vector QR](../../portfolio/qr-demo.svg) · [Print PDF](DWSS_Portfolio_Case_Study_EN.pdf)

Headless Chrome printed the redesigned Swiss architectural slate-navy layout (`Optima` display headings, `SF Pro Text` body/tables, `SF Mono` identifiers) to exactly two portrait A4 pages (`594.96 × 841.92 pt`, zero vertical overflow on both sheets). Page 1 embeds fresh 2× captures of the redesigned web workspace (`ui-register.png`, `ui-review-diff.png`), a horizontal six-stage pipeline, the Word citation chain (`C09 → [SAFE-003] → src_74 → Annex B`), and a lossless vector QR code verified to open `https://neymarjerry666-ux.github.io/dwss-reporting-assistant/`. Page 2 embeds the verified 4K Power BI Desktop 16:9 dashboard capture (`../p2/powerbi-dashboard.png`, `3840 × 2160`) in the `122 × 68.6 mm` showcase frame flush with the seven-rule escalation rail and pairs deterministic DWSS results against scored `gemini/gemini-3.5-flash-lite` 26-task blind benchmark figures.

| Sheet | Browser capture | PDF rendered at 200 dpi |
|---|---|---|
| Governance, UI evidence and traceability | [Screen 1](browser-1.png) | [Print 1](print-1.png) |
| Audit controls, BI handoff and benchmark | [Screen 2](browser-2.png) | [Print 2](print-2.png) |

Color discipline audit confirmed zero unauthorized green or teal values across `portfolio/portfolio.css`, `portfolio/DWSS_Portfolio_Case_Study_EN.html`, and `portfolio/qr-demo.svg` (only `#166534`, `#ecfdf5`, and `#bbf7d0` appear, strictly bound to pass badges and 100% benchmark pass cells).

## Verification

- `npm run verify` — passed 131 Node tests, 4 Python scoring tests, independent Python/SQLite reconciliation, P2 byte-for-byte CSV audit, 16/16 Word OOXML & SHA-256 checks, static asset scan, 26/26 deterministic benchmark check, and `npm run check:clean` (covering `portfolio/` HTML, CSS, and SVG).
- PDF geometry, text cleanliness, and QR scan check — confirmed exactly 2 A4 pages, 0 prohibited terms in extracted PDF text and metadata, and exact QR URL decoding directly from rendered `print-1.png`.
- Visual inspection of both 200 dpi rendered pages confirmed clean margins, flush grid alignment, legible UI plates, and zero clipping or page-break leaks.

## Evidence and completed checks

[P1 confirmed example](../p1/summary.md) · [P2 audit and export schema](../p2/summary.md) · [P2 Power BI capture](../p2/powerbi-dashboard.png) · [P3 checks](../p3/summary.md) · [Benchmark](../../eval/EVAL_REPORT.md) · [Field definitions](../../data/field-map.md)

- Verified: live GitHub Pages URL & QR, manual click-through bookmark navigation in Microsoft Word on macOS (desktop screenshot not attached), scored 26-task external LLM benchmark (`gemini/gemini-3.5-flash-lite`), and Power BI Desktop PBIX refresh, DAX reconciliation, and embedded 16:9 dashboard capture.
- Remaining placeholders: none. Scope boundaries remain unchanged: synthetic records only; no production DWSS API connection, authenticated identity, or formal sign-off is claimed.
