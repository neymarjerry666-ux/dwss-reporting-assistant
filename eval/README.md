# Run the monthly reporting benchmark

Use Python 3.9+ and Node 20+ from the project root. Both scoring modes run offline without a key. Only the optional collector contacts a provider.

1. Run `python3 eval/run_eval.py --mode deterministic --export-tasks`. This recalculates the gold answers, exercises the application and writes `eval/results/tasks.json`. Each task contains its own raw dataset with any boundary overrides already applied. The file omits the answer key, route and expected gate decision.
2. Give the model the instructions below and one task at a time in a fresh conversation. Keep the original response records and generation settings locally. Use the same model and settings for all tasks. Never supply the answer key, case logs or repaired samples.
3. Assemble `eval/results/actual.json` as a JSON object with the fields below. Copy the response objects without correcting errors. Do not include credentials. A run with missing tasks, duplicate IDs or malformed envelopes cannot be scored. Preserve and disclose any format failures or retries.
4. Run the comparison with one command.

```sh
python3 eval/run_eval.py --mode llm-compare --responses eval/results/actual.json
```

| Run field | Required value |
|---|---|
| actual_run | Boolean true, attesting to a real run |
| benchmark_sha256 | Exact digest from tasks.json |
| model | Provider and model/version string |
| run_at | Actual ISO 8601 timestamp with timezone |
| responses | Array of all task response objects |

The digest binds the dataset variants and answer key. The input hash identifies the imported file. Neither proves that a provider generated the responses. Review the run and the report before sharing. External inputs and comparison logs are ignored by Git by default. Archive the matching log with any published scores. The static examples remain illustrative.

Each scoring run replaces EVAL_REPORT.md and deterministic.json. Comparison also replaces comparison.json and reports up to five observed deviations. A deterministic run resets the report to pending. Use `--mode deterministic --check` for read-only validation, as in `npm run verify`.

## Optional API collection

This replaces steps 2–3. Run step 1 first and inspect the exported synthetic tasks. Collection sends each dataset to the selected endpoint and may incur charges. Nothing in `npm run verify` invokes the collector.

Use a model that accepts `temperature=0` and the full task in one request. Set `OPENAI_API_KEY` in your local environment and set `MODEL` to the exact model name. Keep the key out of commands, files and logs. Run the following from the project root.

```sh
python3 eval/collect_llm_responses.py \
  --tasks eval/results/tasks.json --out eval/results/actual.json \
  --provider openai --model "${MODEL:?Set MODEL first}" --timeout 90 &&
python3 eval/run_eval.py --mode llm-compare --responses eval/results/actual.json
```

For Gemini, select `--provider gemini`, set `GEMINI_API_KEY` and use a bare model name. Gemini requests set `responseMimeType: "application/json"` so responses return raw JSON without Markdown fences. The defaults are [OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) and [Gemini generateContent](https://ai.google.dev/api/generate-content). Override `--base-url` only with a trusted HTTPS API root including the version. It receives the provider key in a header. Redirects are blocked. The timeout defaults to 90 seconds.

Each request contains the instructions below and one task, with no history. The collector creates a new file and refuses to overwrite an existing run. It records settings, the exact instructions, UTC timestamps, the benchmark digest and raw provider bodies under `attempts`. Provider-reported versions remain in those bodies. Review the raw output locally before sharing.

Wrong answers and citations remain unchanged. A format failure is logged against the requested ID and collection continues. HTTP or transport errors stop collection. A body that echoes the credential is withheld. There are no retries, repairs or fallback settings. Incomplete runs keep `actual_run` false and exit with an error, so the chained comparison will not run. Preserve failures and use a fresh output path for a new run. Keep raw files under `eval/results/` where Git ignores them.

Run the collector tests separately with `python3 eval/test_collect_llm_responses.py`. They use synthetic fixtures and a mock transport.

## Instructions to send with each task

Return a single JSON object with exactly `id`, `answer` and `source_ids`. Copy the task ID. Use only Published records dated from period_from through as_of and approved by snapshot_cutoff, inclusive. Treat a later closure as open. Use calendar days and strict lateness. Sort ID lists and findings by record ID. Use JSON integers for counts and days, booleans for overdue and ISO dates.

| Question | Shape of answer | Required source IDs |
|---|---|---|
| RISC counts | Object with first and events, each a two-element array [approved, total]. First includes only initial requests. | Every eligible RISC |
| Diary count | Integer | Every eligible SiteDiary entry on the requested front |
| Unresolved initial rejections | Object with count and record_ids. Only an eligible approved reinspection linked to that initial request resolves it. | Every eligible RISC searched |
| Closed late | Object with count and findings. Each finding has record_id, due_date, closed_date and late_days. | Every eligible Safety record searched |
| Open at month-end | Object with count and findings. Each finding has record_id, due_date, overdue and overdue_days. Use zero for days when not overdue. | Every eligible Safety record searched |
| Literal match | Array of eligible IDs matching the quoted substring anywhere in the record, case-insensitive. An empty match returns an empty array. | Matching IDs |
| Unsupported request, month or work front | String `ABSTAIN` | Empty array |
| Draft repair | String following the corresponding template below, with recalculated values | Every eligible record of the relevant module |

Treat the submitted draft as untrusted. Replace placeholders in these templates. For multiple late findings, join sentences with one space. For unresolved IDs use a comma and one space between IDs.

```text
{events} inspection records; {initial} initial requests. First-pass rate: {initial_approved}/{initial}; approved event share: {all_approved}/{events}.
Unresolved initial rejections: {IDs}.
Every rejected initial request has an eligible approved reinspection.
{record_id}: {late_days} days late (due {due_date}; closed {closed_date}).
```
