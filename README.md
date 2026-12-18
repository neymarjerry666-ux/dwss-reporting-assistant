# DWSS Reporting Assistant

A static, local-first prototype for reviewing monthly construction reports. It answers a specific question for a site team. Which published records supported a claim at the reporting cutoff? The sample covers inspections, site diaries and safety findings on a fictional Hong Kong project.

[Four-page case study (PDF)](evidence/p4/DWSS_Portfolio_Case_Study_EN.pdf) · [Print source](portfolio/DWSS_Portfolio_Case_Study_EN.html) · [Executive brief](docs/ONE_PAGE_EXECUTIVE_BRIEF.md)

**Live demo** — [neymarjerry666-ux.github.io/dwss-reporting-assistant](https://neymarjerry666-ux.github.io/dwss-reporting-assistant/) (GitHub Pages verified; scannable QR included in the four-page case study PDF).

## Workflow

```mermaid
flowchart TD
  A[CSV or JSON] --> B[Validate batch and audit records]
  B --> C[Published, in period, approved by cutoff]
  B --> D[Four CSV files for Power BI]
  C --> E[Rule queries and template draft]
  E --> F[Verify every claim against sources]
  F -->|edit resets review| E
  F -->|confirm| G[Locked version and SHA-256 fingerprint]
  G --> H[Bookmarked Word report and matching session JSON]
```

- Inspect source records, search by keyword and run eight rule-based queries.
- Check seven classes of data quality exceptions. Invalid imports leave the active dataset unchanged.
- Inspect revisions word by word. Follow citations to sources and distinguish late closures from findings open at cutoff.
- Try four intentionally flawed drafts in a read-only preview. The sample cannot be confirmed or exported.
- Export all records, flags, work-front counts and snapshot KPIs. Screen filters do not restrict the CSV pack.

## Run locally

Use Node.js 20+ and Python 3.9+ with SQLite. No package installation or API key is required. The Word library and its license are in `dist/vendor`.

```sh
npm run serve
```

Visit [the local workspace](http://127.0.0.1:8080/). Only `dist/` is served. Open the portfolio HTML directly from the checkout with its sibling evidence directory intact. Use synthetic records only. Save session JSON before replacing a dataset or clearing browser storage.

## Verify from the project root

```sh
npm run verify
```

This runs Node regressions, independent Python and SQLite checks, audit reconciliation against the four saved CSVs, Word structure and fingerprint checks against the saved review session, static path and credential-pattern checks, scoring tests, the deterministic benchmark and the public-content scan. It preserves the saved reports. Run `npm test` or `npm run check:clean` for focused checks.

To check another Word download, run `python3 scripts/verify-export.py report.docx session.json`. An optional third argument saves the check results to a new JSON file.

## Publish

Use this directory as the repository root. In Settings → Pages, select GitHub Actions as the source. A push to `main` or a manual run on `main` starts the [Pages workflow](.github/workflows/pages.yml). Only `dist/` is uploaded after verification passes. Check the deployed URL and QR before sharing. See the [verification summary](docs/VERIFICATION_SUMMARY.md) for local evidence and outstanding steps.

## Evidence and limits

| Read | What it covers |
|---|---|
| [Operator SOP](docs/USER_GUIDE_AND_ESCALATION_SOP.md) | Intake, review and proposed escalation |
| [Field map](data/field-map.md) · [BI build guide](docs/POWER_BI_BUILD_GUIDE.md) | Schema adaptations, relationships, six card measures and a safety table filter |
| [Word checks](evidence/p1/word.json) · [CSV checks](docs/VERIFICATION_SUMMARY.md#csv-reconciliation) | Confirmed sample and independent export checks |
| [Benchmark](eval/EVAL_REPORT.md) · [Scoring protocol](eval/README.md) | Deterministic results and external comparison procedure |
| [Print and public-content checks](docs/VERIFICATION_SUMMARY.md#public-files-and-print) | Page proofs and scan coverage |

The schema adapts selected DWSS v1.2 concepts. The browser has no official interface, production integration or live model. The optional [API collector](eval/README.md#optional-api-collection) runs separately. The saved sample uses an automated reviewer. Confirmation records a self-reported acknowledgement. A fingerprint cannot verify identity or replace professional judgement or a legal signature.

Completed post-release checks include a 26-case blind external model benchmark ([`gemini/gemini-3.5-flash-lite`](eval/EVAL_REPORT.md): 15/26 vs. DWSS 26/26), Power BI Desktop refresh and DAX reconciliation ([16:9 dashboard capture](evidence/p2/powerbi-dashboard.png)), and manual bookmark click-through verification in Microsoft Word on macOS (desktop screenshot not attached). Historical test fixtures retain their original integrity markers.
