import { publishedSnapshot, validDate } from "./data.mjs";
export const questions = [
  "How many RISC inspection records and initial requests were there in October?",
  "Which RISC inspections were rejected?",
  "Which rejected RISC has no approved reinspection by month-end?",
  "Which closed safety findings exceeded their due dates, and by how many days?",
  "Which safety findings remained open at month-end?",
  "What happened on 14 October, and which work front was affected?",
  "What work was recorded on WF1 this month?",
  "Show Published records for WF2 between 10 October and 20 October.",
];
const ids = (rows) => rows.map((r) => r.record_id).sort();
const sorted = (rows) =>
  [...rows].sort((a, b) =>
    a.record_id < b.record_id ? -1 : a.record_id > b.record_id ? 1 : 0,
  );
export const dayDifference = (end, start) =>
  Math.round(
    (Date.parse(end + "T00:00:00Z") - Date.parse(start + "T00:00:00Z")) /
      86400000,
  );
export function queryData(data, key, params = {}) {
  const records = publishedSnapshot(data),
    risc = records.filter((r) => r.module === "RISC"),
    safe = records.filter((r) => r.module === "Safety");
  const initial = risc.filter((r) => r.reinspection_of === null),
    asOf = data.meta.as_of;
  const scope = `Published; business date ${data.meta.period_from}..${asOf}; approved_at ≤ ${data.meta.snapshot_cutoff}`;
  let result, sources, formula, text;
  if (key === "Q1") {
    result = {
      inspection_records: risc.length,
      initial_requests: initial.length,
      inspection_record_source_ids: ids(risc),
      initial_request_source_ids: ids(initial),
      initial_approved: initial.filter(
        (r) => r.inspection_result === "Approved",
      ).length,
      all_approved: risc.filter((r) => r.inspection_result === "Approved")
        .length,
    };
    sources = risc;
    formula =
      "COUNT(RISC); COUNT(RISC WHERE reinspection_of = null). First-pass rate and event pass share use separate denominators.";
    text = `${result.inspection_records} inspection records; ${result.initial_requests} initial requests. First-pass rate: ${initial.length ? result.initial_approved + "/" + initial.length : "N/A (no initial requests)"}; approved event share: ${risc.length ? result.all_approved + "/" + risc.length : "N/A (no inspection events)"}.`;
  } else if (key === "Q2") {
    sources = risc.filter((r) => r.inspection_result === "Rejected");
    result = { record_ids: ids(sources), count: sources.length };
    formula = "RISC WHERE inspection_result = Rejected";
    text = result.count
      ? `Rejected inspections: ${result.record_ids.join(", ")}.`
      : "No rejected inspections found in this snapshot.";
  } else if (key === "Q3") {
    const resolved = new Set(
      risc
        .filter(
          (r) =>
            r.inspection_result === "Approved" && r.reinspection_of !== null,
        )
        .map((r) => r.reinspection_of),
    );
    const unresolved = initial.filter(
      (r) => r.inspection_result === "Rejected" && !resolved.has(r.record_id),
    );
    sources = risc;
    result = { record_ids: ids(unresolved), count: unresolved.length };
    formula =
      "Initial rejected RISC with no eligible Approved reinspection referencing its ID; evidence includes every eligible RISC searched.";
    text = result.count
      ? `Unresolved initial rejections: ${result.record_ids.join(", ")}.`
      : "Every rejected initial request has an eligible approved reinspection.";
  } else if (key === "Q4") {
    const late = sorted(
      safe.filter(
        (r) =>
          r.closed_date !== null &&
          r.closed_date <= asOf &&
          r.closed_date > r.due_date,
      ),
    );
    sources = safe;
    result = {
      findings: late.map((r) => ({
        record_id: r.record_id,
        due_date: r.due_date,
        closed_date: r.closed_date,
        late_days: dayDifference(r.closed_date, r.due_date),
      })),
      count: late.length,
    };
    formula =
      "closed_date ≤ as_of AND closed_date > due_date; late days = calendar days(closed_date − due_date). All eligible Safety findings searched.";
    text = late.length
      ? result.findings
          .map(
            (r) =>
              `${r.record_id}: ${r.late_days} days late (due ${r.due_date}; closed ${r.closed_date}).`,
          )
          .join(" ")
      : "No findings closed late by the cutoff.";
  } else if (key === "Q5") {
    const open = sorted(
      safe.filter((r) => r.closed_date === null || r.closed_date > asOf),
    );
    sources = safe;
    result = {
      findings: open.map((r) => ({
        record_id: r.record_id,
        due_date: r.due_date,
        overdue: r.due_date < asOf,
        overdue_days: Math.max(0, dayDifference(asOf, r.due_date)),
      })),
      count: open.length,
    };
    formula =
      "closed_date is null OR > as_of. Overdue only if due_date < as_of; days = calendar days(as_of − due_date).";
    text = open.length
      ? result.findings
          .map(
            (r) =>
              `${r.record_id}: open at month-end; ${r.overdue ? `${r.overdue_days} days overdue` : "not overdue"} (due ${r.due_date}).`,
          )
          .join(" ")
      : "No findings remained open at month-end.";
  } else if (key === "Q6") {
    const date = params.date || `${asOf.slice(0, 7)}-14`;
    if (!validDate(date)) throw new Error("Enter a real event date.");
    sources = records.filter((r) => r.date === date);
    result = {
      date,
      records: sorted(sources).map((r) => ({
        record_id: r.record_id,
        work_front: r.work_front,
        description: r.description,
        issues: r.issues || [],
      })),
    };
    formula = `Eligible records WHERE date = ${date}; no inferred causal links.`;
    text = sources.length
      ? result.records
          .map(
            (r) =>
              `${r.record_id} · ${r.work_front}: ${r.description} ${r.issues.join(" ")}`,
          )
          .join("\n")
      : "No eligible records on that date.";
  } else if (key === "Q7") {
    const front = params.work_front || "WF1";
    if (!Object.hasOwn(data.meta.work_fronts, front))
      throw new Error("That work front is not declared in this dataset.");
    sources = records.filter((r) => r.work_front === front);
    result = {
      work_front: front,
      record_count: sources.length,
      records: sorted(sources).map((r) => ({
        record_id: r.record_id,
        module: r.module,
        date: r.date,
        description: r.description,
        works_completed: r.works_completed || [],
      })),
    };
    formula = `Eligible records WHERE work_front = ${front}. Daily works provide activity evidence; inspection counts are not physical progress.`;
    text = sources.length
      ? result.records
          .map(
            (r) =>
              `${r.record_id} · ${r.date} · ${r.module}: ${r.works_completed.length ? r.works_completed.join(" ") : r.description}`,
          )
          .join("\n")
      : "No eligible records for this work front.";
  } else if (key === "Q8") {
    const front = params.work_front || "WF2",
      from = params.from || `${asOf.slice(0, 7)}-10`,
      to = params.to || `${asOf.slice(0, 7)}-20`;
    if (!validDate(from) || !validDate(to) || from > to)
      throw new Error("Enter an ordered pair of real dates.");
    if (!Object.hasOwn(data.meta.work_fronts, front))
      throw new Error("Unknown work front.");
    sources = records.filter(
      (r) => r.work_front === front && r.date >= from && r.date <= to,
    );
    result = {
      work_front: front,
      from,
      to,
      count: sources.length,
      record_ids: ids(sources),
    };
    formula = `Eligible records WHERE work_front = ${front} AND ${from} ≤ date ≤ ${to} (inclusive).`;
    text = sources.length
      ? `${sources.length} records: ${result.record_ids.join(", ")}.`
      : "No eligible records match that work front and date range.";
  } else throw new Error("Unknown supported query.");
  if (!sources.length && ["Q1", "Q3", "Q4", "Q5"].includes(key))
    text =
      "No eligible " +
      (key === "Q1" || key === "Q3" ? "RISC inspections" : "Safety findings") +
      " in this snapshot. " +
      (key === "Q1" ? text : "");
  return {
    supported: true,
    question_id: key,
    params,
    result,
    source_ids: ids(sources),
    scope,
    formula,
    text,
    method: "Rule-based",
  };
}
const months = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
function parseDate(token, data) {
  const clean = token.trim().replace(/[?,.]$/, "");
  if (validDate(clean)) return clean;
  const match = clean.match(/^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/i);
  if (!match) return null;
  const month = months.indexOf(match[2].toLowerCase());
  if (month < 0) return null;
  const date = `${match[3] || data.meta.as_of.slice(0, 4)}-${String(month + 1).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  return validDate(date) ? date : null;
}
export function ask(data, question) {
  const q = String(question)
    .trim()
    .replace(/[.?]+$/, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
  const scopeMonth = months[Number(data.meta.as_of.slice(5, 7)) - 1];
  let key,
    params = {};
  const count = q.match(
    /^how many risc (?:inspection records(?: and initial requests)?|records|inspections)(?: were there)?(?: (?:in ([a-z]+)(?: (\d{4}))?|this month))?$/,
  );
  const event = q.match(
    /^what happened on ([^,]+?)(?:,? and which work front was affected)?$/,
  );
  const work = q.match(/^what work was recorded on (wf\d+)(?: this month)?$/);
  const range = q.match(
    /^show published records for (wf\d+) between (.+?) and (.+)$/,
  );
  if (count) {
    if (
      (count[1] && count[1] !== scopeMonth) ||
      (count[2] && count[2] !== data.meta.as_of.slice(0, 4))
    )
      return {
        supported: false,
        text: "Change the report month to query this period.",
      };
    key = "Q1";
  } else if (/^which risc inspections were rejected$/.test(q)) key = "Q2";
  else if (
    /^(which rejected risc has no approved reinspection by month-end|which rejected risc inspections are unresolved)$/.test(
      q,
    )
  )
    key = "Q3";
  else if (
    /^which closed safety findings exceeded their due dates(?:,? and by how many days)?$/.test(
      q,
    )
  )
    key = "Q4";
  else if (
    /^which safety findings (?:remained|were) open at month-end$/.test(q)
  )
    key = "Q5";
  else if (event) {
    key = "Q6";
    params.date = parseDate(event[1], data);
  } else if (work) {
    key = "Q7";
    params.work_front = work[1].toUpperCase();
  } else if (range) {
    key = "Q8";
    params = {
      work_front: range[1].toUpperCase(),
      from: parseDate(range[2], data),
      to: parseDate(range[3], data),
    };
  }
  if (key === "Q6" || key === "Q8") {
    const dates = key === "Q6" ? [params.date] : [params.from, params.to];
    if (
      dates.some(
        (date) =>
          !date || date < data.meta.period_from || date > data.meta.as_of,
      )
    )
      return {
        supported: false,
        text: "Use real dates within the selected reporting period.",
      };
  }
  if (!key)
    return {
      supported: false,
      text: "This rule-based prototype supports the eight question types listed below. For other wording, use Published keyword search; it is not general language understanding.",
    };
  try {
    return queryData(data, key, params);
  } catch (error) {
    return { supported: false, text: error.message };
  }
}
export function keywordSearch(data, term) {
  const needle = String(term).trim().toLowerCase();
  return needle
    ? publishedSnapshot(data).filter((r) =>
        JSON.stringify(r).toLowerCase().includes(needle),
      )
    : [];
}
