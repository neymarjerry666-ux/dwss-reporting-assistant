// Shared, browser-safe schema and cutoff rules. No fixture counts or expected answers here.
const object = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const nonempty = (x) =>
  typeof x === "string" && x.trim().length > 0 && x.length <= 4000;
export function validDate(x) {
  if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const d = new Date(x + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === x;
}
export function validTimestamp(x) {
  if (
    typeof x !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(
      x,
    ) ||
    !validDate(x.slice(0, 10))
  )
    return false;
  const h = Number(x.slice(11, 13)),
    m = Number(x.slice(14, 16)),
    s = Number(x.slice(17, 19));
  const zone = x.match(/([+-])(\d{2}):(\d{2})$/);
  return (
    h < 24 &&
    m < 60 &&
    s < 60 &&
    (!zone ||
      (Number(zone[2]) <= 14 &&
        Number(zone[3]) < 60 &&
        (Number(zone[2]) !== 14 || Number(zone[3]) === 0))) &&
    Number.isFinite(Date.parse(x))
  );
}
const localDate = (x) =>
  new Date(Date.parse(x) + 8 * 3600000).toISOString().slice(0, 10);
export function validateDataset(data) {
  const errors = [];
  const error = (code, path, message) => errors.push({ code, path, message });
  if (!object(data)) {
    error("ROOT", "$", "Expected an object");
    return { valid: false, errors };
  }
  if (data.schema_version !== "1.0")
    error("SCHEMA", "schema_version", "Only prototype schema 1.0 is supported");
  const m = data.meta;
  if (!object(m)) error("META", "meta", "Metadata object is required");
  else {
    if (m.synthetic !== true)
      error(
        "SYNTHETIC",
        "meta.synthetic",
        "Only explicitly synthetic datasets are accepted",
      );
    for (const key of [
      "dataset_id",
      "notice",
      "schema_basis",
      "project",
      "contractor",
    ])
      if (!nonempty(m[key]))
        error("FIELD", `meta.${key}`, "Nonempty text required");
    if (!Number.isSafeInteger(m.seed) || m.seed < 0 || m.seed > 4294967295)
      error("SEED", "meta.seed", "Expected a uint32 generation seed");
    if (m.timezone !== "Asia/Shanghai")
      error(
        "TIMEZONE",
        "meta.timezone",
        "Schema 1.0 uses Asia/Shanghai (+08:00)",
      );
    for (const key of ["period_from", "period_to", "as_of"])
      if (!validDate(m[key]))
        error("DATE", `meta.${key}`, "Expected a real YYYY-MM-DD date");
    if (
      validDate(m.period_from) &&
      validDate(m.period_to) &&
      validDate(m.as_of) &&
      !(m.period_from <= m.as_of && m.as_of <= m.period_to)
    )
      error("PERIOD", "meta.as_of", "As-of date must be within the period");
    if (m.snapshot_cutoff !== `${m.as_of}T23:59:59.999+08:00`)
      error(
        "CUTOFF",
        "meta.snapshot_cutoff",
        "Cutoff must be the end of the as-of day in +08:00",
      );
    if (
      !object(m.work_fronts) ||
      Object.keys(m.work_fronts).length === 0 ||
      Object.entries(m.work_fronts).some(
        ([k, v]) => !nonempty(k) || !nonempty(v),
      )
    )
      error("FRONTS", "meta.work_fronts", "Named work fronts required");
  }
  if (!Array.isArray(data.records) || data.records.length > 10000) {
    error("RECORDS", "records", "Expected an array of at most 10000 records");
    return { valid: false, errors };
  }
  const byId = new Map();
  const inspections = new Map();
  data.records.forEach((r, i) => {
    const p = `records[${i}]`;
    if (!object(r)) {
      error("RECORD", p, "Expected a record object");
      return;
    }
    for (const key of ["record_id", "work_front", "description"])
      if (!nonempty(r[key]))
        error("FIELD", `${p}.${key}`, "Nonempty text required");
    if (nonempty(r.record_id)) {
      if (byId.has(r.record_id))
        error("DUPLICATE_ID", `${p}.record_id`, "Record ID must be unique");
      else byId.set(r.record_id, r);
    }
    if (!["RISC", "SiteDiary", "Safety"].includes(r.module))
      error("MODULE", `${p}.module`, "Unknown module");
    if (!validDate(r.date)) error("DATE", `${p}.date`, "Invalid business date");
    if (!["Published", "WIP"].includes(r.publication_status))
      error(
        "PUBLICATION",
        `${p}.publication_status`,
        "Unknown publication status",
      );
    if (!Number.isSafeInteger(r.revision) || r.revision < 1)
      error("REVISION", `${p}.revision`, "Positive integer required");
    if (object(m?.work_fronts) && !Object.hasOwn(m.work_fronts, r.work_front))
      error(
        "WORK_FRONT",
        `${p}.work_front`,
        "Work front not declared in metadata",
      );
    if (r.publication_status === "Published") {
      if (!nonempty(r.approved_by_role))
        error(
          "APPROVER",
          `${p}.approved_by_role`,
          "Fictional approving role required",
        );
      if (!validTimestamp(r.approved_at))
        error(
          "APPROVAL_TIME",
          `${p}.approved_at`,
          "Timezone-aware valid approval timestamp required",
        );
      else if (validDate(r.date) && localDate(r.approved_at) < r.date)
        error(
          "APPROVAL_ORDER",
          `${p}.approved_at`,
          "Approval precedes the business date",
        );
    } else if (
      r.publication_status === "WIP" &&
      (r.approved_at !== null || r.approved_by_role !== null)
    )
      error("WIP_APPROVAL", p, "WIP approval fields must explicitly be null");
    if (r.module === "RISC") {
      for (const key of ["inspection_item", "location"])
        if (!nonempty(r[key]))
          error("FIELD", `${p}.${key}`, "Nonempty text required");
      if (!["Approved", "Rejected"].includes(r.inspection_result))
        error(
          "INSPECTION_RESULT",
          `${p}.inspection_result`,
          "Unknown business inspection result",
        );
      if (r.reinspection_of !== null && !nonempty(r.reinspection_of))
        error(
          "REINSPECTION",
          `${p}.reinspection_of`,
          "Explicit null or a record ID required",
        );
    }
    if (r.module === "SiteDiary") {
      if (!nonempty(r.weather))
        error("FIELD", `${p}.weather`, "Weather text required");
      for (const key of ["works_completed", "issues", "plan_next_day"])
        if (!Array.isArray(r[key]) || r[key].some((x) => !nonempty(x)))
          error(
            "ARRAY",
            `${p}.${key}`,
            "Text array required; [] explicitly means no entry supplied",
          );
    }
    if (r.module === "Safety") {
      for (const key of ["inspection_id", "finding"])
        if (!nonempty(r[key]))
          error("FIELD", `${p}.${key}`, "Nonempty text required");
      if (!["Low", "Medium", "High"].includes(r.severity))
        error("SEVERITY", `${p}.severity`, "Unknown prototype severity");
      if (!validDate(r.due_date))
        error("DATE", `${p}.due_date`, "Invalid due date");
      if (r.closed_date !== null && !validDate(r.closed_date))
        error(
          "DATE",
          `${p}.closed_date`,
          "Explicit null or real closure date required",
        );
      if (validDate(r.date) && validDate(r.due_date) && r.due_date < r.date)
        error("DUE_ORDER", p, "Due date precedes finding date");
      if (
        validDate(r.date) &&
        validDate(r.closed_date) &&
        r.closed_date < r.date
      )
        error("CLOSURE_ORDER", p, "Closure precedes finding date");
      if (
        !["Open", "Closed"].includes(r.business_status) ||
        (r.business_status === "Open" && r.closed_date !== null) ||
        (r.business_status === "Closed" && !validDate(r.closed_date))
      )
        error(
          "CLOSURE_STATE",
          p,
          "Business status must agree with closure date",
        );
      if (nonempty(r.inspection_id)) {
        const other = inspections.get(r.inspection_id);
        if (
          other &&
          (other.date !== r.date || other.work_front !== r.work_front)
        )
          error(
            "INSPECTION_GROUP",
            p,
            "Findings from one prototype inspection must share date and front",
          );
        else inspections.set(r.inspection_id, r);
      }
    }
  });
  data.records.forEach((r, i) => {
    if (!object(r) || r.module !== "RISC" || !nonempty(r.reinspection_of))
      return;
    const parent = byId.get(r.reinspection_of);
    const p = `records[${i}].reinspection_of`;
    if (
      !parent ||
      parent === r ||
      parent.module !== "RISC" ||
      parent.reinspection_of !== null ||
      parent.inspection_result !== "Rejected"
    ) {
      error(
        "REINSPECTION_TARGET",
        p,
        "Must reference an existing initial rejected RISC",
      );
      return;
    }
    if (!(validDate(parent.date) && validDate(r.date) && parent.date < r.date))
      error(
        "REINSPECTION_ORDER",
        p,
        "Reinspection date must be later than the initial inspection",
      );
    if (
      parent.work_front !== r.work_front ||
      parent.location !== r.location ||
      parent.inspection_item !== r.inspection_item
    )
      error(
        "REINSPECTION_CONTEXT",
        p,
        "Reinspection must concern the same front, location and item",
      );
    if (parent.publication_status !== "Published")
      error(
        "REINSPECTION_PUBLICATION",
        p,
        "Reinspection cannot refer to a WIP initial request",
      );
    if (
      validTimestamp(parent.approved_at) &&
      validTimestamp(r.approved_at) &&
      Date.parse(r.approved_at) < Date.parse(parent.approved_at)
    )
      error(
        "REINSPECTION_APPROVAL",
        p,
        "Reinspection approval precedes parent approval",
      );
  });
  return { valid: errors.length === 0, errors };
}
export function publishedSnapshot(data) {
  const check = validateDataset(data);
  if (!check.valid)
    throw new Error(
      `Invalid dataset: ${check.errors.map((e) => `${e.path}: ${e.code}`).join("; ")}`,
    );
  const { period_from, as_of, snapshot_cutoff } = data.meta;
  return data.records
    .filter(
      (r) =>
        r.publication_status === "Published" &&
        r.date >= period_from &&
        r.date <= as_of &&
        Date.parse(r.approved_at) <= Date.parse(snapshot_cutoff),
    )
    .map((record) => {
      // The register may contain a later closure. Only expose the finding as known at as_of.
      if (record.module === "Safety" && record.closed_date > as_of) {
        return {
          ...record,
          closed_date: null,
          business_status: "Open",
          description: record.finding,
        };
      }
      return record;
    });
}
