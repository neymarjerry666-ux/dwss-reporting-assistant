import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guardPreview } from "../dist/guardrail.mjs";
import { verifyClaim, editClaim, confirmVersion, exportSnapshot, reviewProblems } from "../dist/core/session.mjs";

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const { dataset, samples, label } = read("../dist/data/ai-guardrail-samples.json");
const reasons = [/WIP record/, /approved after cutoff/, /complete metric evidence/, /Numbers, dates/];

test("preview fixture and examples match the benchmark inputs", () => {
  assert.deepEqual(dataset, read("./fixtures/alternate.json"));
  assert.equal(label, "Illustrative guardrail test cases (not live LLM benchmark scores)");
  assert.equal(samples.length, reasons.length);
  assert.deepEqual(samples.map(({title, ...draft}) => draft),
    read("../eval/benchmark_cases.json").filter(c => c.draft).map(c => c.draft));
});

samples.forEach((sample, i) => test(sample.title, async () => {
  const { claim, problems, version } = guardPreview(dataset, sample);
  assert.equal(claim.review_status, "Blocked");
  assert.match(problems.join(" "), reasons[i]);
  // Isolate this one claim to rule out unrelated unchecked claims.
  version.claims = [claim];
  await assert.rejects(() => verifyClaim(version, claim.claim_id), reasons[i]);
  await assert.rejects(() => confirmVersion(version, "Test reviewer"), reasons[i]);
  await assert.rejects(() => exportSnapshot(version));
  const repaired = editClaim(version, claim.claim_id, {
    kind: claim.kind, text: claim.original_text, source_ids: claim.original_source_ids
  });
  assert.equal(repaired.claims[0].review_status, "Edited");
  await assert.rejects(() => confirmVersion(repaired, "Test reviewer"));
  const checked = await verifyClaim(repaired, claim.claim_id);
  assert.deepEqual(reviewProblems(checked), []);
  await exportSnapshot(await confirmVersion(checked, "Test reviewer"));
}));
