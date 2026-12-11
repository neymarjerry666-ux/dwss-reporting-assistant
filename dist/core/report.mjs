import { publishedSnapshot } from "./data.mjs";
import { queryData } from "./query.mjs";
export const sections = [
  "Executive summary",
  "Recorded works progress",
  "RISC inspections",
  "Site safety",
];
const ids = (rows) => rows.map((r) => r.record_id).sort();
export function reportClaims(data, { legacyOrder = false } = {}) {
  const rows = publishedSnapshot(data);
  if (!rows.length) return [];
  const claims = [];
  const add = (
    section,
    text,
    sources,
    kind = "Fact",
    metric_key = null,
    formula = null,
  ) =>
    claims.push({
      claim_id: `C${String(claims.length + 1).padStart(2, "0")}`,
      section,
      text,
      source_ids: [...sources],
      kind,
      metric_key,
      formula,
      generation_method: "Template-generated",
      review_status: "Unchecked",
      original_text: text,
      original_source_ids: [...sources],
      original_kind: kind,
      edited: false,
    });
  add(
    sections[0],
    `The connected snapshot contains ${rows.length} Published records across ${new Set(rows.map((r) => r.module)).size} modules for ${data.meta.period_from} to ${data.meta.as_of}. This report covers only the connected modules.`,
    ids(rows),
    "Statistic",
    "coverage",
    "COUNT(eligible rows); COUNT(DISTINCT module). Published + business period + approval cutoff.",
  );
  const diaries = rows.filter((r) => r.module === "SiteDiary");
  if (!legacyOrder)
    diaries.sort(
      (a, b) =>
        a.date.localeCompare(b.date) || (a.record_id < b.record_id ? -1 : 1),
    );
  for (const front of [...new Set(diaries.map((r) => r.work_front))].sort()) {
    const group = diaries.filter((r) => r.work_front === front);
    add(
      sections[1],
      `${front} (${data.meta.work_fronts[front]}): ${group.length} diary entries. Example recorded activity: ${group[0].works_completed[0] || group[0].description}`,
      ids(group),
      "Statistic",
      `diary_${front}`,
      `COUNT(eligible SiteDiary WHERE work_front = ${front}); example from ${group[0].record_id}.`,
    );
  }
  const issues = diaries.filter((r) => r.issues.length);
  if (issues.length)
    add(
      sections[1],
      issues
        .map((r) => `${r.date} · ${r.work_front}: ${r.issues.join(" ")}`)
        .join(" "),
      ids(issues),
    );
  if (diaries.length) {
    const plans = diaries.flatMap((r) => r.plan_next_day);
    add(
      sections[1],
      plans.length
        ? `Recorded next-day entries: ${[...new Set(plans)].join(" ")} No next-month programme is inferred.`
        : "No next-day plan entries were supplied in the connected diaries. A next-month programme cannot be inferred.",
      ids(diaries),
    );
  }
  for (const [key, section, metric] of [
    ["Q1", sections[2], "risc_counts"],
    ["Q3", sections[2], "unresolved_rejections"],
    ["Q4", sections[3], "safety_closed_late"],
    ["Q5", sections[3], "safety_open"],
  ]) {
    const q = queryData(data, key);
    add(section, q.text, q.source_ids, "Statistic", metric, q.formula);
  }
  const risks = [
    ...queryData(data, "Q3").result.record_ids,
    ...queryData(data, "Q5").result.findings.map((r) => r.record_id),
  ];
  add(
    sections[3],
    "Recommendation: review unresolved inspection requests and any open safety findings before issuing the report.",
    risks,
    "Recommendation",
  );
  return claims;
}
export function claimProblems(data, claim, options) {
  const rows = publishedSnapshot(data),
    eligible = new Set(rows.map((r) => r.record_id)),
    problems = [];
  if (!claim.text?.trim()) problems.push("Text is empty.");
  if (!["Fact", "Statistic", "Recommendation"].includes(claim.kind))
    problems.push("Unknown claim kind.");
  if (!Array.isArray(claim.source_ids)) return [...problems, "Missing source list."];
  for (const id of claim.source_ids.filter((id) => !eligible.has(id))) {
    const r = data.records.find((r) => r.record_id === id);
    const reason = !r ? "missing source"
      : r.publication_status !== "Published" ? "WIP record"
      : Date.parse(r.approved_at) > Date.parse(data.meta.snapshot_cutoff)
        ? "approved after cutoff (" + r.approved_at + ")"
        : "outside the business period";
    problems.push(id + " — " + reason + ".");
  }
  if (new Set(claim.source_ids).size !== claim.source_ids.length)
    problems.push("Duplicate source IDs.");
  if (claim.kind === "Fact" && !claim.source_ids.length)
    problems.push("A fact needs eligible evidence.");
  if (claim.kind === "Statistic") {
    const metric = reportClaims(data, options).find(
      (c) =>
        c.kind === "Statistic" &&
        c.metric_key &&
        c.metric_key === claim.metric_key,
    );
    if (!metric || metric.formula !== claim.formula)
      problems.push("Metric definition does not match the current dataset.");
    else if (
      JSON.stringify([...claim.source_ids].sort()) !==
      JSON.stringify([...metric.source_ids].sort())
    )
      problems.push("The complete metric evidence set is required.");
    // Preserve ordered numeric literals, including signed quantities and dates.
    const numbers = (text) => JSON.stringify(text?.match(/[-+−]?\d+(?:\.\d+)?%?/g) || []);
    if (metric && numbers(claim.text) !== numbers(metric.text))
      problems.push("Numbers, dates or their order differ from the recalculated statistic.");
  }
  return problems;
}
