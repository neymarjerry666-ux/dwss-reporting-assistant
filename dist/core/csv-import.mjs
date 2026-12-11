import { DATA_LIMIT } from "./files.mjs";
import { auditDataset, issueColumns, validationIssues } from "./audit.mjs";

const common =
  "record_id module date work_front work_front_name publication_status revision approved_by_role approved_at description".split(
    " ",
  );
const arrays = ["works_completed", "issues", "plan_next_day"];
const groups = new Map([
  [
    "RISC",
    ["inspection_item", "location", "inspection_result", "reinspection_of"],
  ],
  ["SiteDiary", ["weather", ...arrays]],
  [
    "Safety",
    [
      "inspection_id",
      "finding",
      "severity",
      "due_date",
      "closed_date",
      "business_status",
    ],
  ],
]);
export const columns = common.concat(...groups.values());
const nullable = [
  "approved_by_role",
  "approved_at",
  "reinspection_of",
  "closed_date",
];

// Track physical starts even when a quoted cell spans multiple lines.
export function parseCSV(text, width = Infinity) {
  let line = 1,
    start = 1,
    i = 0;
  const rows = [];
  function fail(message, code = "CSV_SYNTAX") {
    throw Object.assign(new Error(message), { line: start, code });
  }
  if (new TextEncoder().encode(text).length > DATA_LIMIT)
    fail("Maximum file size is 10 MiB", "CSV_SIZE");
  text = text.replace(/^\uFEFF/, "");
  while (i < text.length) {
    start = line;
    if (rows.length > 10000) fail("Maximum is 10,000 data rows", "CSV_LIMIT");
    const cells = [];
    for (;;) {
      let value;
      if (text[i] === '"') {
        const begin = ++i;
        for (;;) {
          if (i === text.length) fail("Unclosed quoted cell");
          if (text[i] === '"') {
            if (text[i + 1] !== '"') break;
            i++;
          } else if (text[i] === "\n") line++;
          i++;
        }
        value = text.slice(begin, i++).replaceAll('""', '"');
      } else {
        const begin = i;
        while (i < text.length && !['"', ",", "\r", "\n"].includes(text[i]))
          i++;
        value = text.slice(begin, i);
      }
      // Retain one extra field to detect over-wide rows without unbounded allocations.
      if (cells.length <= width) cells.push(value);
      if (i === text.length) break;
      if (text[i] === ",") {
        i++;
        continue;
      }
      if (text[i] === "\r") i++;
      if (text[i++] !== "\n") fail("Expected comma or line ending");
      line++;
      break;
    }
    rows.push({ line: start, cells });
  }
  return rows;
}

export function preflightCSV(text, period) {
  const work_fronts = Object.create(null);
  const source_format = "CSV import (prototype schema)";
  const data = {
    schema_version: "1.0",
    meta: {
      dataset_id: "SYN-CSV-" + crypto.randomUUID(),
      source_format,
      synthetic: true,
      notice: "Synthetic data — fictional records only",
      schema_basis: "prototype schema inspired by DWSS workflows",
      seed: 0,
      project: "CSV demonstration project (fictional)",
      contractor: "Demo contractor (fictional)",
      timezone: "Asia/Shanghai",
      work_fronts,
      period_from: period.period_from,
      period_to: period.period_to,
      as_of: period.as_of,
      snapshot_cutoff: period.snapshot_cutoff,
    },
    records: [],
  };
  const errors = [],
    lines = [];
  function stop(code, message, line = 1) {
    return {
      dataset: null,
      issues: validationIssues(
        data,
        [],
        [{ code, message, line, path: "CSV" }],
      ).filter((e) => e.code === code),
    };
  }
  let rows;
  try {
    rows = parseCSV(text, columns.length);
  } catch (e) {
    if (!e.code) throw e;
    return stop(e.code, e.message, e.line);
  }
  const header = rows.shift()?.cells;
  if (
    header?.length !== columns.length ||
    columns.some((k) => !header.includes(k))
  )
    return stop("CSV_HEADER", "Expected each of the 24 template columns once.");
  for (const { line, cells } of rows) {
    const index = data.records.length;
    const error = (code, key, message) =>
      errors.push({
        code,
        path: "records[" + index + "]." + key,
        message,
        line,
      });
    if (cells.length !== header.length)
      error("CSV_WIDTH", "CSV", "Expected 24 fields.");
    const values = Object.fromEntries(
      header.map((key, i) => [key, cells[i] ?? ""]),
    );
    const { work_front, work_front_name, module } = values;
    if (
      !work_front_name.trim() ||
      work_front_name.length > 4000 ||
      (Object.hasOwn(work_fronts, work_front) &&
        work_fronts[work_front] !== work_front_name)
    )
      error(
        "FRONT_NAME",
        "work_front_name",
        "Supply one consistent name per front.",
      );
    else if (work_front.trim() && work_front.length <= 4000)
      work_fronts[work_front] = work_front_name;
    const r = {};
    for (const key of columns) {
      const v = values[key];
      if (key === "work_front_name") continue;
      if (!common.includes(key) && !groups.get(module)?.includes(key)) {
        if (v)
          error(
            "MODULE_FIELD",
            key,
            "This column must be blank for this module.",
          );
        continue;
      }
      r[key] = arrays.includes(key)
        ? v
          ? v.split("|")
          : []
        : nullable.includes(key) && !v
          ? null
          : v;
    }
    r.revision = /^\d+$/.test(r.revision) ? Number(r.revision) : null;
    lines.push(line);
    data.records.push(r);
  }
  if (!rows.length) data.meta.work_fronts = { ...period.work_fronts };
  const issues = validationIssues(data, lines, errors);
  return { dataset: issues.length ? null : data, issues };
}

export function encodeCSV(keys, rows) {
  function quote(value) {
    let s = Array.isArray(value) ? value.join("|") : String(value ?? "");
    if (/^[\s\u0000-\u001f]*[=+@-]/u.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  }
  return (
    "\uFEFF" +
    [
      keys.map(quote).join(","),
      ...rows.map((r) => keys.map((k) => quote(r[k])).join(",")),
    ].join("\r\n") +
    "\r\n"
  );
}
export function powerBIPack(data) {
  const { records, issues, kpi, workfronts } = auditDataset(data);
  return {
    "dwss_records_clean.csv": encodeCSV(
      [
        ...columns,
        "is_eligible_snapshot",
        "exclusion_reason",
        "approval_lag_days",
        "safety_late_days",
        "safety_open_overdue_days",
        "is_initial_risc",
      ],
      records,
    ),
    "dwss_quality_issues.csv": encodeCSV(issueColumns, issues),
    "dwss_kpi_summary.csv": encodeCSV(Object.keys(kpi), [kpi]),
    "dwss_workfront_summary.csv": encodeCSV(
      Object.keys(workfronts[0]),
      workfronts,
    ),
  };
}
