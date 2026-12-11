# P4 · English portfolio acceptance record

3 December 2026 · Local checks only · Synthetic project records

## Browser and print

[HTML source](../../portfolio/DWSS_Portfolio_Case_Study_EN.html) · [Print PDF](DWSS_Portfolio_Case_Study_EN.pdf) · [Browser and page-size log](browser.log)

Headless Chrome 158.0.8127.89 loaded both original 1440 × 900 P1 images from local files. The layout crops them to the register columns and the C09 wording change. The diagram and citation path are authored illustrations. The anchor `src_74` comes from the saved Word XML.

| Sheet | Browser capture | PDF rendered at 150 dpi |
|---|---|---|
| Governance and Word delivery | [Screen 1](browser-1.png) | [Print 1](print-1.png) |
| Audit and verification results | [Screen 2](browser-2.png) | [Print 2](print-2.png) |

Open the HTML with the evidence folder in place. Print portrait at 100%, respect the CSS A4 size and 12 mm margins, enable backgrounds and disable browser headers and footers. Chrome produced exactly two A4 pages (594.96 × 841.92 pt). Both print content boxes matched their scroll dimensions. Visual inspection of both rendered pages confirmed the diagram, screenshot details, tables and folios stayed on the intended pages.

The SOP and executive brief each printed on one A4 page using Marked and Chrome with 15 mm margins, 10.5 pt Arial body text, 1.38 line spacing and 10 pt tables. Other Markdown viewers may paginate differently.

## Local verification

- [Regression and CSV log](verify.log) — `npm run verify` passed 131 Node tests, four Python scoring tests and 26 deterministic cases. Independent checks found no discrepancies. `python3 scripts/verify-audit.py evidence/p2` matched all four baseline downloads byte for byte.
- [Word check](word.json) — all 16 checks passed against the saved P1 session. See the [README](../../README.md) for the command.
- [Final public scan](clean.log) — `node scripts/check-public-clean.mjs` covers the README, docs, portfolio source and this summary. P4 Markdown was added to the scan. A supplementary check applied the same text rule to extracted PDF text, metadata and P4 logs. Raster content was reviewed visually. The Node storage warning did not prevent completion.

## Evidence and pending items

[P1 confirmed example](../p1/summary.md) · [P2 audit and export schema](../p2/summary.md) · [P3 checks](../p3/summary.md) · [Benchmark](../../eval/EVAL_REPORT.md) · [Field definitions](../../data/field-map.md)

TBD / pending actual run for Power BI Desktop, DAX and the dashboard capture, and for Word desktop navigation and its screenshot. Demo URL and QR await publication and a scan check. External LLM results remain **Pending actual LLM run**. The escalation matrix proposes responsibilities. No live service, production approval or remote CI run is claimed.
