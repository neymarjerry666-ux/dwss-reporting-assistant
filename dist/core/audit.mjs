import { publishedSnapshot, validateDataset } from "./data.mjs";
import { dayDifference } from "./query.mjs";

export const rules = {
  WIP_UNPUBLISHED: [
    "Medium",
    "Unpublished record",
    "Publish before cutoff or defer to the next report.",
    "Site Agent",
  ],
  POST_CUTOFF_APPROVAL: [
    "High",
    "Approval after cutoff",
    "Investigate the approval delay.",
    "Site Agent",
  ],
  OUT_OF_PERIOD_DATE: [
    "Medium",
    "Business date outside period",
    "Check the date and reporting period.",
    "Site Agent",
  ],
  POST_ASOF_CLOSURE: [
    "Info",
    "Closure after report date",
    "Keep the finding open in this snapshot.",
    "Site Safety Officer",
  ],
  MISSING_OR_INVALID_FIELD: [
    "High",
    "Invalid field",
    "Correct the field against the template.",
    "Digital Engineer",
  ],
  DUPLICATE_RECORD_ID: [
    "High",
    "Duplicate ID",
    "Resolve the duplicate before import.",
    "Digital Engineer",
  ],
  CHAIN_OR_DATE_ANOMALY: [
    "High",
    "Inconsistent chronology or link",
    "Verify dates, status and linked records.",
    "Site Agent",
  ],
};
export const issueColumns =
  "issue_id rule_code severity record_id module work_front field message recommended_action escalation_role".split(
    " ",
  );
function issue(n, r, rule_code, field, detail) {
  const [severity, message, recommended_action, role] = rules[rule_code];
  return {
    issue_id: "QA-" + n,
    rule_code,
    severity,
    record_id: r?.record_id ?? "",
    module: r?.module ?? "",
    work_front: r?.work_front ?? "",
    field,
    message: detail || message,
    recommended_action,
    escalation_role:
      rule_code === "CHAIN_OR_DATE_ANOMALY" && r?.module === "Safety"
        ? "Site Safety Officer"
        : role,
  };
}
export function validationIssues(data, lines = [], extra = []) {
  const errors = [...extra, ...validateDataset(data).errors];
  const fields = {
    WIP_APPROVAL: "approved_at / approved_by_role",
    DUE_ORDER: "due_date",
    CLOSURE_ORDER: "closed_date",
    CLOSURE_STATE: "business_status",
    INSPECTION_GROUP: "inspection_id",
  };
  return errors
    .map(({ code, path, message, line }, i) => {
      const [, index, key] = /^records\[(\d+)\](?:\.(.+))?$/.exec(path) || [];
      const r = data.records?.[index];
      const chain =
        /^(REINSPECTION_|APPROVAL_ORDER|DUE_ORDER|CLOSURE_ORDER|INSPECTION_GROUP)/.test(
          code,
        ) ||
        (code === "CLOSURE_STATE" &&
          ["Open", "Closed"].includes(r?.business_status));
      const rule =
        code === "DUPLICATE_ID"
          ? "DUPLICATE_RECORD_ID"
          : chain
            ? "CHAIN_OR_DATE_ANOMALY"
            : "MISSING_OR_INVALID_FIELD";
      return {
        ...issue(i + 1, r, rule, key || fields[code] || path, message),
        line: line ?? lines[index] ?? 1,
        code,
      };
    })
    .sort((a, b) => a.line - b.line);
}
const percent = (n, d) => (d ? (100 * n) / d : null);
function metrics(rows) {
  const total = rows.length,
    eligible = rows.filter((r) => r.is_eligible_snapshot).length;
  const approved = rows.filter((r) => r.approval_lag_days !== null);
  return {
    total,
    eligible,
    excluded: total - eligible,
    eligible_rate_pct: percent(eligible, total),
    approved: approved.length,
    avg_approval_lag_days: approved.length
      ? approved.reduce((n, r) => n + r.approval_lag_days, 0) / approved.length
      : null,
  };
}
export function auditDataset(data) {
  const { as_of, period_from, snapshot_cutoff, work_fronts } = data.meta;
  const snapshot = new Map(
    publishedSnapshot(data).map((r) => [r.record_id, r]),
  );
  const issues = [],
    severity = { High: 0, Medium: 0, Info: 0 };
  const fronts = new Map(
    Object.entries(work_fronts).map(([work_front, work_front_name]) => [
      work_front,
      {
        work_front,
        work_front_name,
        diary_records: 0,
        risc_rejections: 0,
        safety_findings: 0,
      },
    ]),
  );
  const records = data.records.map((r) => {
    const reasons = [];
    function flag(code, field) {
      const item = issue(issues.length + 1, r, code, field);
      issues.push(item);
      severity[item.severity]++;
      if (item.severity !== "Info") reasons.push(code);
    }
    if (r.publication_status === "WIP")
      flag("WIP_UNPUBLISHED", "publication_status");
    else if (Date.parse(r.approved_at) > Date.parse(snapshot_cutoff))
      flag("POST_CUTOFF_APPROVAL", "approved_at");
    if (r.date < period_from || r.date > as_of)
      flag("OUT_OF_PERIOD_DATE", "date");
    const future = r.module === "Safety" && r.closed_date > as_of;
    if (future) flag("POST_ASOF_CLOSURE", "closed_date");
    const s = snapshot.get(r.record_id),
      f = fronts.get(r.work_front);
    if (s?.module === "SiteDiary") f.diary_records++;
    if (s?.module === "RISC" && s.inspection_result === "Rejected")
      f.risc_rejections++;
    const safety = s?.module === "Safety";
    if (safety) f.safety_findings++;
    return {
      ...(s || r),
      ...(future
        ? { closed_date: null, business_status: "Open", description: r.finding }
        : {}),
      work_front_name: f.work_front_name,
      is_eligible_snapshot: !!s,
      exclusion_reason: reasons.join("|"),
      approval_lag_days: r.approved_at
        ? dayDifference(
            new Date(Date.parse(r.approved_at) + 28800000)
              .toISOString()
              .slice(0, 10),
            r.date,
          )
        : null,
      safety_late_days:
        safety && s.closed_date
          ? Math.max(0, dayDifference(s.closed_date, s.due_date))
          : null,
      safety_open_overdue_days:
        safety && !s.closed_date
          ? Math.max(0, dayDifference(as_of, s.due_date))
          : null,
      is_initial_risc: r.module === "RISC" && r.reinspection_of === null,
    };
  });
  const summary = {
    ...metrics(records),
    severity,
    modules: Object.fromEntries(
      ["RISC", "SiteDiary", "Safety"].map((m) => [
        m,
        metrics(records.filter((r) => r.module === m)),
      ]),
    ),
  };
  const risc = records.filter(
      (r) => r.is_eligible_snapshot && r.module === "RISC",
    ),
    initial = risc.filter((r) => r.is_initial_risc);
  const passed = (r) => r.inspection_result === "Approved";
  const resolved = new Set(risc.filter(passed).map((r) => r.reinspection_of));
  const kpi = {
    as_of,
    risc_first_pass_pct: percent(initial.filter(passed).length, initial.length),
    risc_event_pass_pct: percent(risc.filter(passed).length, risc.length),
    unresolved_rejections: initial.filter(
      (r) => !passed(r) && !resolved.has(r.record_id),
    ).length,
    safety_closed_late: records.filter((r) => r.safety_late_days > 0).length,
    safety_open_overdue: records.filter((r) => r.safety_open_overdue_days > 0)
      .length,
    eligible_rate_pct: summary.eligible_rate_pct,
  };
  return { records, issues, summary, kpi, workfronts: [...fronts.values()] };
}
