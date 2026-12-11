# Monthly reporting benchmark

October 2026 · Synthetic project records · [Deterministic log](results/deterministic.json)

| Measure | DWSS | External LLM |
|---|---|---|
| All checks | 26/26 (100.0%) | Pending actual LLM run |
| Numeric Accuracy | 15/15 (100.0%) | Pending actual LLM run |
| Citation Precision / Recall | 154/154 (100.0%) / 154/154 (100.0%) | Pending actual LLM run |
| WIP / Post-Cutoff Zero-Leakage Rate | 26/26 (100.0%) | Pending actual LLM run |
| Out-of-Scope Abstention Rate | 4/4 (100.0%) | Pending actual LLM run |
| Verification Gate Catch Rate | 4/4 (100.0%) | Pending actual LLM run |

## Reading the scores

Numeric cases require exact counts, pass fractions and day counts keyed by finding ID. Count and late-day drafts use ordered numeric literals. Citation scores pool unique correct IDs per case across all cases. Duplicate submissions count against precision. Leakage checks scan returned content for excluded IDs and known WIP phrases. They cannot detect every paraphrase. Refusals require ABSTAIN with no sources.

DWSS catch rate uses intentionally flawed inputs. The external column uses only model drafts that fail the fixed-template or evidence contract. A wording-only deviation may be harmless. The two denominators differ. Zero errors yield N/A. All checks also require the full answer and exact citation set. The gate checks numeric literals and evidence, not meaning.

## Reproduce

Run from the project root. Export blind tasks, obtain actual model outputs using the [response contract](README.md), then score the completed file.

```sh
python3 eval/run_eval.py --mode deterministic --export-tasks
python3 eval/run_eval.py --mode llm-compare --responses eval/results/actual.json
```

No model responses were scored. The browser examples are illustrative.
