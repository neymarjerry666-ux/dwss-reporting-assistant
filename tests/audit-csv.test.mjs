import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auditDataset } from "../dist/core/audit.mjs";
import {
  parseCSV,
  preflightCSV,
  columns,
  encodeCSV,
  powerBIPack,
} from "../dist/core/csv-import.mjs";
import { queryData } from "../dist/core/query.mjs";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const base = JSON.parse(read("../dist/data/demo.json")),
  alt = JSON.parse(read("fixtures/alternate.json"));
const sample = read("../dist/data/sample-dwss-template.csv");
const flat = (d) =>
  d.records.map((r) => ({
    ...r,
    work_front_name: d.meta.work_fronts[r.work_front],
  }));
const rows = flat(base),
  r = rows[0],
  s = rows.find((r) => r.module === "Safety");
const check = (t) => preflightCSV(t, base.meta);
const batch = (...items) => check(encodeCSV(columns, items));
for (const [d, expected, counts, lag] of [
  [base, [81, 78, 3, 0, 3, 0], { WIP_UNPUBLISHED: 3 }, 18 / 78],
  [
    alt,
    [16, 12, 4, 2, 3, 0],
    { WIP_UNPUBLISHED: 2, POST_CUTOFF_APPROVAL: 2, OUT_OF_PERIOD_DATE: 1 },
    45 / 14,
  ],
]) {
  test(d.meta.dataset_id + " exact audit", () => {
    const { summary: s, issues } = auditDataset(d);
    assert.deepEqual(
      [s.total, s.eligible, s.excluded, ...Object.values(s.severity)],
      expected,
    );
    const tally = {};
    for (const i of issues) tally[i.rule_code] = (tally[i.rule_code] || 0) + 1;
    assert.deepEqual(tally, counts);
    assert.equal(s.avg_approval_lag_days, lag);
  });
  test(d.meta.dataset_id + " round trip Q1–Q8", () => {
    const { dataset, issues } = preflightCSV(
      d === base ? sample : encodeCSV(columns, flat(d)),
      d.meta,
    );
    assert.deepEqual(issues, []);
    assert.deepEqual(dataset.records, d.records);
    for (let i = 1; i <= 8; i++)
      assert.deepEqual(queryData(dataset, "Q" + i), queryData(d, "Q" + i));
  });
}
test("overlapping exclusions", () =>
  assert.equal(
    auditDataset(alt).records.find((x) => x.record_id === "ALT-RISC-008")
      .exclusion_reason,
    "POST_CUTOFF_APPROVAL|OUT_OF_PERIOD_DATE",
  ));
test("future closure stays open in BI and source stays closed", () => {
  const d = batch({
    ...s,
    closed_date: "2026-11-01",
    business_status: "Closed",
    description: "Future closure",
  }).dataset;
  const a = auditDataset(d);
  assert.equal(a.issues[0].rule_code, "POST_ASOF_CLOSURE");
  assert.equal(a.records[0].business_status, "Open");
  assert.equal(a.records[0].is_eligible_snapshot, true);
  assert.equal(d.records[0].business_status, "Closed");
  assert.doesNotMatch(
    powerBIPack(d)["dwss_records_clean.csv"],
    /Future closure|2026-11-01/,
  );
});
test("UTC approval rolls forward locally", () =>
  assert.equal(
    auditDataset(batch({ ...r, approved_at: r.date + "T16:00:00Z" }).dataset)
      .summary.avg_approval_lag_days,
    1,
  ));
test("cutoff inclusive", () =>
  assert.equal(
    auditDataset(
      batch({ ...r, approved_at: base.meta.snapshot_cutoff }).dataset,
    ).summary.eligible,
    1,
  ));
test("empty denominators", () =>
  assert.equal(auditDataset(batch().dataset).kpi.risc_first_pass_pct, null));
test("BOM, CRLF, embedded LF, quotes, trailing empty cell", () =>
  assert.deepEqual(parseCSV('\uFEFF"a,\nb","""c"""\r\nx,'), [
    { line: 1, cells: ["a,\nb", '"c"'] },
    { line: 3, cells: ["x", ""] },
  ]));
for (const t of ['ab"cd', '"unclosed', '"x"y', "a\rb"])
  test("syntax " + JSON.stringify(t), () =>
    assert.equal(check(t).issues[0].code, "CSV_SYNTAX"),
  );
test("duplicate header", () =>
  assert.equal(
    check(sample.replace("work_front_name", "work_front")).issues[0].code,
    "CSV_HEADER",
  ));
test("row width", () =>
  assert.ok(check(sample + "x,y").issues.some((e) => e.code === "CSV_WIDTH")));
test("multiple errors after multiline row", () => {
  const a = batch(
    { ...r, description: "x\ny" },
    { ...r, approved_by_role: "" },
    { ...r, record_id: "B", approved_at: "2026-09-30T00:00:00Z" },
  );
  assert.equal(a.dataset, null);
  assert.deepEqual(
    a.issues.map((e) => [e.line, e.rule_code]),
    [
      [4, "DUPLICATE_RECORD_ID"],
      [4, "MISSING_OR_INVALID_FIELD"],
      [5, "CHAIN_OR_DATE_ANOMALY"],
    ],
  );
});
for (const [record, code] of [
  [{ ...r, date: "2026-02-30" }, "DATE"],
  [{ ...r, revision: "1e2" }, "REVISION"],
  [{ ...r, inspection_result: "Pass" }, "INSPECTION_RESULT"],
  [{ ...r, reinspection_of: "absent" }, "REINSPECTION_TARGET"],
  [{ ...s, closed_date: "2026-09-01" }, "CLOSURE_ORDER"],
  [{ ...s, business_status: "Closed", closed_date: null }, "CLOSURE_STATE"],
  [{ ...r, weather: "sun" }, "MODULE_FIELD"],
  [{ ...r, work_front_name: "" }, "FRONT_NAME"],
])
  test(code, () =>
    assert.ok(
      batch(record).issues.some((e) => e.line === 2 && e.code === code),
    ),
  );
test("WIP parent", () =>
  assert.ok(
    batch(
      {
        ...r,
        publication_status: "WIP",
        approved_at: null,
        approved_by_role: null,
        inspection_result: "Rejected",
      },
      { ...r, record_id: "child", reinspection_of: r.record_id },
    ).issues.some(
      (e) =>
        e.code === "REINSPECTION_PUBLICATION" &&
        e.rule_code === "CHAIN_OR_DATE_ANOMALY",
    ),
  ));
test("byte limit counts UTF-8", () =>
  assert.equal(check("港".repeat(3500000)).issues[0].code, "CSV_SIZE"));
test("10,000 logical records plus header", () => {
  assert.equal(parseCSV("x\n".repeat(10001)).length, 10001);
  assert.equal(check("x\n".repeat(10002)).issues[0].code, "CSV_LIMIT");
});
test("four BOM files", () => {
  const files = Object.values(powerBIPack(base));
  assert.equal(files.length, 4);
  for (const t of files) assert.equal(t.charCodeAt(0), 0xfeff);
});
for (const prefix of ["=", "+", "@", "-", " \t="])
  test("escape " + prefix, () => {
    const description = prefix + 'foo,"bar"';
    const t = powerBIPack({ ...base, records: [{ ...r, description }] })[
      "dwss_records_clean.csv"
    ];
    assert.equal(parseCSV(t)[1].cells[9], "'" + description);
  });
