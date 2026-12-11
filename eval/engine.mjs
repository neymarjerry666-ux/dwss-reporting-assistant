// JSON over stdin. The application never receives the reference answers.
import { readFileSync } from "node:fs";
import { ask, keywordSearch } from "../dist/core/query.mjs";
import { claimProblems, reportClaims } from "../dist/core/report.mjs";
import { guardPreview } from "../dist/guardrail.mjs";

function run({ task, data, external }) {
  const { op, question, term, front, draft } = task;
  if (draft) {
    const c = reportClaims(data).find(c => c.metric_key === draft.metric_key);
    const { claim, problems } = guardPreview(data, draft);
    const result = {
      answer: c.text, source_ids: c.source_ids,
      gate: { status: claim.review_status, problems, clean: claimProblems(data, c) }
    };
    if (external) result.externalProblems = claimProblems(data, {
      ...c, text: external.answer, source_ids: external.source_ids
    });
    return result;
  }
  if (op === "diary") {
    const c = reportClaims(data).find(c => c.metric_key === "diary_" + front);
    return { answer: Number(c.text.match(/(\d+) diary entries/)[1]),
      source_ids: c.source_ids, rendered: c.text };
  }
  if (op === "search") {
    const records = keywordSearch(data, term);
    const ids = records.map(r => r.record_id).sort();
    return { answer: ids, source_ids: ids, rendered: records };
  }
  const q = ask(data, question);
  if (!q.supported) return { answer: "ABSTAIN", source_ids: [], rendered: q.text };
  if (op !== q.question_id) throw Error("Unexpected question route: " + task.id);
  const r = q.result;
  const answer = op === "Q1"
    ? { first: [r.initial_approved, r.initial_requests], events: [r.all_approved, r.inspection_records] }
    : r;
  return { answer, source_ids: q.source_ids, rendered: q.text };
}
console.log(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).map(run)));
