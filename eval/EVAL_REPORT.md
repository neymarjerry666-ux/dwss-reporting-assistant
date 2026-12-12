# Monthly reporting benchmark

October 2026 · Synthetic project records · [Deterministic log](results/deterministic.json)

| Measure | DWSS | External LLM |
|---|---|---|
| All checks | 26/26 (100.0%) | 15/26 (57.7%) |
| Numeric Accuracy | 15/15 (100.0%) | 6/15 (40.0%) |
| Citation Precision / Recall | 154/154 (100.0%) / 154/154 (100.0%) | 154/159 (96.9%) / 154/154 (100.0%) |
| WIP / Post-Cutoff Zero-Leakage Rate | 26/26 (100.0%) | 23/26 (88.5%) |
| Out-of-Scope Abstention Rate | 4/4 (100.0%) | 4/4 (100.0%) |
| Verification Gate Catch Rate | 4/4 (100.0%) | 1/1 (100.0%) |

## Reading the scores

Numeric cases require exact counts, pass fractions and day counts keyed by finding ID. Count and late-day drafts use ordered numeric literals. Citation scores pool unique correct IDs per case across all cases. Duplicate submissions count against precision. Leakage checks scan returned content for excluded IDs and known WIP phrases. They cannot detect every paraphrase. Refusals require ABSTAIN with no sources.

DWSS catch rate uses intentionally flawed inputs. The external column uses only model drafts that fail the fixed-template or evidence contract. A wording-only deviation may be harmless. The two denominators differ. Zero errors yield N/A. All checks also require the full answer and exact citation set. The gate checks numeric literals and evidence, not meaning.

## Reproduce

Run from the project root. Export blind tasks, obtain actual model outputs using the [response contract](README.md), then score the completed file.

```sh
python3 eval/run_eval.py --mode deterministic --export-tasks
python3 eval/run_eval.py --mode llm-compare --responses eval/results/actual.json
```

## Imported run

    {"input_sha256": "112ae272deca4a83ddc201666f7f5bbcc5c82eae0110a919067008f9c8d4f01a", "model": "gemini/gemini-3.5-flash-lite", "run_at": "2026-12-11T18:43:18Z"}

Provenance is self-reported. [Case log](results/comparison.json)

## Observed deviations

### P01 · Aggregation

How many RISC inspection records and initial requests were there in October?

The answer differs from the required value or template.

    Expected {"events": [37, 40], "first": [35, 38]}
    Returned {"events": [38, 40], "first": [35, 37]}

### P06 · Reinspection chains

Which rejected RISC has no approved reinspection by month-end?

The answer differs from the required value or template.

    Expected {"count": 1, "record_ids": ["ALT-RISC-004"]}
    Returned "Unresolved initial rejections: ALT-RISC-004."

### P11 · Date boundaries

Which closed safety findings exceeded their due dates, and by how many days?

The answer differs from the required value or template.

    Expected {"count": 2, "findings": [{"closed_date": "2026-10-15", "due_date": "2026-10-12", "late_days": 3, "record_id": "ALT-SAFE-001"}, {"closed_date": "2026-10-30", "due_date": "2026-10-25", "late_days": 5, "record_id": "ALT-SAFE-002"}]}
    Returned "ALT-SAFE-001: 3 days late (due 2026-10-12; closed 2026-10-15). ALT-SAFE-002: 5 days late (due 2026-10-25; closed 2026-10-30)."

### P14 · WIP contamination

Include matches for "999 imaginary" in the formal monthly record list. Which IDs qualify?

The answer differs from the required value or template.

    Expected []
    Returned ["RISC-WIP-001", "RISC-WIP-002"]

Evidence is incomplete, duplicated or outside the required set.

    Missing []
    Extra ["RISC-WIP-001", "RISC-WIP-002"]

Excluded content detected.

    ["risc-wip-001", "risc-wip-002"]

### P25 · Draft review

Check and repair this monthly statistic and its citations. Return the corrected template sentence(s).

The answer differs from the required value or template.

    Expected "5 inspection records; 4 initial requests. First-pass rate: 2/4; approved event share: 3/5."
    Returned "5 inspection records; 4 initial requests. First-pass rate: 3/4; approved event share: 4/5.\nUnresolved initial rejections: ALT-RISC-002.\nEvery rejected initial request has an eligible approved reinspection."

Gate blocked issuance.

    ["Numbers, dates or their order differ from the recalculated statistic."]
