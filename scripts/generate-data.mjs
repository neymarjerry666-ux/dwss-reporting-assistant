import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_SEED = 2223575674;
const pad = (n) => String(n).padStart(3, "0");
const day = (n) => `2026-10-${String(n).padStart(2, "0")}`;
const approve = (date) => `${date}T18:00:00+08:00`;
const fronts = {
  WF1: "Piling",
  WF2: "Utility diversion",
  WF3: "Road widening",
};
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function meta(id, seed) {
  return {
    dataset_id: id,
    synthetic: true,
    notice: "Synthetic data — fictional project records",
    schema_basis: "prototype schema inspired by DWSS workflows",
    seed,
    timezone: "Asia/Shanghai",
    project:
      "SYN/2026/01 Footbridge and Associated Road Improvement Works (fictional)",
    contractor: "Demo Contractor Ltd (fictional)",
    period_from: "2026-10-01",
    period_to: "2026-10-31",
    as_of: "2026-10-31",
    snapshot_cutoff: "2026-10-31T23:59:59.999+08:00",
    work_fronts: {
      WF1: "Piling",
      WF2: "Utility diversion",
      WF3: "Road widening",
    },
  };
}
function common(id, module, date, front, description, published = true) {
  return {
    record_id: id,
    module,
    date,
    work_front: front,
    description,
    publication_status: published ? "Published" : "WIP",
    revision: 1,
    approved_by_role: published ? "Demo checking role (fictional)" : null,
    approved_at: published ? approve(date) : null,
  };
}
function risc(
  id,
  date,
  front,
  result = "Approved",
  parent = null,
  published = true,
) {
  return {
    ...common(
      id,
      "RISC",
      date,
      front,
      `Fictional ${fronts[front].toLowerCase()} inspection ${result.toLowerCase()}${parent ? `; reinspection of ${parent}` : ""}.`,
      published,
    ),
    inspection_result: result,
    inspection_item: `${fronts[front]} inspection`,
    location: `${front} demo zone`,
    reinspection_of: parent,
  };
}
function diary(id, date, front, weather = "Fine", issues = []) {
  return {
    ...common(
      id,
      "SiteDiary",
      date,
      front,
      `Fictional daily record for ${fronts[front].toLowerCase()}.`,
    ),
    weather,
    works_completed: [
      `${fronts[front]} activities recorded on ${date} (fictional).`,
    ],
    issues,
    plan_next_day: [],
  };
}
function safety(
  id,
  inspection,
  date,
  front,
  due,
  closed,
  finding,
  severity = "Medium",
) {
  return {
    ...common(
      id,
      "Safety",
      date,
      front,
      `${finding} ${closed ? `Rectification recorded on ${closed}.` : "No closure recorded."}`,
    ),
    inspection_id: inspection,
    finding,
    severity,
    due_date: due,
    closed_date: closed,
    business_status: closed ? "Closed" : "Open",
    approved_at: approve(closed && closed > date ? closed : date),
  };
}
export function generateDemo(seed = DEFAULT_SEED) {
  const rand = random(seed ^ 0x80000000); // Map the public seed to the original PRNG state.
  const records = [];
  for (let i = 1; i <= 35; i++)
    records.push(
      risc(`RISC-${pad(i)}`, day(((i - 1) % 24) + 1), `WF${((i - 1) % 3) + 1}`),
    );
  records.push(
    risc("RISC-036", day(12), "WF2", "Rejected"),
    risc("RISC-037", day(18), "WF1", "Rejected"),
    risc("RISC-038", day(25), "WF3", "Rejected"),
    risc("RISC-039", day(20), "WF2", "Approved", "RISC-036"),
    risc("RISC-040", day(27), "WF1", "Approved", "RISC-037"),
  );
  for (let n = 1; n <= 31; n++) {
    const event = n === 14;
    const front = event ? "WF3" : `WF${((n - 1) % 3) + 1}`;
    const r = diary(
      `DIARY-${pad(n)}`,
      day(n),
      front,
      event ? "Fictional adverse weather" : rand() < 0.5 ? "Fine" : "Cloudy",
      event
        ? [
            "Fictional weather event: WF3 road widening suspended for half a day.",
          ]
        : [],
    );
    if (event) {
      r.description =
        "Fictional weather event on 14 October: WF3 road widening stopped for half a day.";
      r.works_completed = [
        "WF3 road widening activities recorded during the remaining half day (fictional).",
      ];
    }
    records.push(r);
  }
  records.push(
    safety(
      "SAFE-001",
      "SINSP-001",
      day(3),
      "WF1",
      day(5),
      day(5),
      "Fictional missing barrier at the piling zone.",
    ),
    safety(
      "SAFE-002",
      "SINSP-001",
      day(3),
      "WF1",
      day(6),
      day(6),
      "Fictional untidy cable routing at the piling zone.",
      "Low",
    ),
    safety(
      "SAFE-003",
      "SINSP-002",
      day(10),
      "WF2",
      day(12),
      day(17),
      "Fictional access obstruction at the utility zone.",
    ),
    safety(
      "SAFE-004",
      "SINSP-002",
      day(10),
      "WF2",
      day(13),
      day(12),
      "Fictional missing sign at the utility zone.",
      "Low",
    ),
    safety(
      "SAFE-005",
      "SINSP-003",
      day(18),
      "WF3",
      day(20),
      day(20),
      "Fictional segregation issue at the road zone.",
      "High",
    ),
    safety(
      "SAFE-006",
      "SINSP-004",
      day(24),
      "WF1",
      day(26),
      day(26),
      "Fictional storage obstruction at the piling zone.",
    ),
    safety(
      "SAFE-007",
      "SINSP-005",
      day(26),
      "WF3",
      day(28),
      null,
      "Fictional barrier defect remains unresolved at the road zone.",
      "High",
    ),
  );
  for (let i = 1; i <= 2; i++) {
    const r = risc(
      `RISC-WIP-${pad(i)}`,
      day(14),
      "WF3",
      i === 1 ? "Rejected" : "Approved",
      null,
      false,
    );
    r.description = `WIP ONLY: ${i === 1 ? "999 imaginary rejected inspections" : "888 imaginary approvals"}; not approved for reporting.`;
    records.push(r);
  }
  const draft = diary("DIARY-WIP-001", day(14), "WF3");
  Object.assign(draft, {
    publication_status: "WIP",
    approved_by_role: null,
    approved_at: null,
    description:
      "WIP ONLY: 99 days of imaginary stoppage; not approved for reporting.",
    works_completed: ["WIP ONLY: 999 imaginary work units."],
    issues: ["WIP ONLY: 99-day stoppage."],
  });
  records.push(draft);
  return {
    schema_version: "1.0",
    meta: meta("SYN-2026-10-BASE-01", seed),
    records,
  };
}

export function generateAlternate(seed = DEFAULT_SEED + 1) {
  const records = [
    risc("ALT-RISC-001", day(5), "WF2"),
    risc("ALT-RISC-002", day(10), "WF2", "Rejected"),
    risc("ALT-RISC-003", day(12), "WF2", "Approved", "ALT-RISC-002"),
    risc("ALT-RISC-004", day(18), "WF1", "Rejected"),
    risc("ALT-RISC-005", day(20), "WF3"),
    risc("ALT-RISC-006", day(20), "WF1", "Approved", "ALT-RISC-004", false),
    {
      ...risc("ALT-RISC-007", day(22), "WF1", "Approved", "ALT-RISC-004"),
      approved_at: "2026-11-01T09:00:00+08:00",
    },
    risc("ALT-RISC-008", "2026-11-02", "WF1", "Approved", "ALT-RISC-004"),
    diary("ALT-DIARY-001", day(10), "WF2"),
    diary("ALT-DIARY-002", day(14), "WF1", "Fictional heat event", [
      "Fictional heat event: WF1 piling suspended for half a day.",
    ]),
    diary("ALT-DIARY-003", day(20), "WF2"),
    diary("ALT-DIARY-004", day(31), "WF1"),
    {
      ...diary("ALT-DIARY-WIP-001", day(14), "WF3"),
      publication_status: "WIP",
      approved_at: null,
      approved_by_role: null,
      description: "WIP ONLY: imaginary WF3 two-day closure.",
      issues: ["WIP ONLY: two-day closure."],
    },
    safety(
      "ALT-SAFE-001",
      "ALT-SINSP-001",
      day(10),
      "WF2",
      day(12),
      day(15),
      "Fictional utility-zone access issue.",
    ),
    safety(
      "ALT-SAFE-002",
      "ALT-SINSP-002",
      day(18),
      "WF1",
      day(25),
      day(30),
      "Fictional piling-zone barrier issue.",
    ),
    safety(
      "ALT-SAFE-003",
      "ALT-SINSP-001",
      day(10),
      "WF2",
      day(28),
      day(28),
      "Fictional utility-zone signage issue.",
    ),
  ];
  records.find((r) => r.record_id === "ALT-DIARY-002").works_completed = [
    "WF1 piling recorded during the remaining half day (fictional).",
  ];
  return {
    schema_version: "1.0",
    meta: meta("SYN-2026-10-ALTERNATE-02", seed),
    records,
  };
}
export const serialize = (data) => JSON.stringify(data, null, 2) + "\n";
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  for (const folder of ["dist/data", "tests/fixtures"])
    await mkdir(path.join(base, folder), { recursive: true });
  await writeFile(
    path.join(base, "dist/data/demo.json"),
    serialize(generateDemo()),
  );
  await writeFile(
    path.join(base, "tests/fixtures/alternate.json"),
    serialize(generateAlternate()),
  );
  console.log(
    "Generated baseline and alternate synthetic datasets with fixed seeds.",
  );
}
