import { validateDataset, validTimestamp } from "./data.mjs";
import { reportClaims, claimProblems, sections } from "./report.mjs";
export const APP_VERSION = "DWSS-2.0",
  CANONICALIZATION = "DWSS-C14N-1";
const copy = (x) => structuredClone(x),
  now = () => new Date().toISOString(),
  uid = () => crypto.randomUUID();
const requireDraft = (v) => {
  if (v.status !== "Draft")
    throw new Error("Confirmed versions are read-only. Create a revision.");
};
export function newVersion(dataset, parent = null) {
  const checked = validateDataset(dataset);
  if (!checked.valid) throw new Error("Invalid dataset.");
  return {
    version_id: `V-${uid()}`,
    parent_version_id: parent,
    app_version: APP_VERSION,
    created_at: now(),
    mode: "Template-generated",
    dataset: copy(dataset),
    claims: reportClaims(dataset),
    events: [{ type: "Generated", at: now(), mode: "Template-generated" }],
    status: "Draft",
    reviewer: "",
    confirmed_at: null,
  };
}
export function editClaim(version, id, { text, source_ids, kind }) {
  requireDraft(version);
  const v = copy(version),
    c = v.claims.find((c) => c.claim_id === id);
  if (!c) throw new Error("Claim not found.");
  if (
    typeof text !== "string" ||
    text.length > 12000 ||
    !Array.isArray(source_ids) ||
    source_ids.some((s) => typeof s !== "string") ||
    !["Fact", "Statistic", "Recommendation"].includes(kind)
  )
    throw new Error("Invalid claim edit.");
  const before = { text: c.text, source_ids: [...c.source_ids], kind: c.kind };
  Object.assign(c, {
    text,
    source_ids: [...source_ids],
    kind,
    edited: true,
    generation_method: "Human-written",
    review_status: "Edited",
  });
  if (kind !== "Statistic") {
    c.metric_key = null;
    c.formula = null;
  }
  const problems = claimProblems(v.dataset, c, {
    legacyOrder: v.app_version === "C-0.1" || v.legacy_template_order === true,
  });
  if (problems.length) c.review_status = "Blocked";
  v.events.push({
    type: "Edited",
    claim_id: id,
    at: now(),
    before,
    after: { text: c.text, source_ids: [...c.source_ids], kind: c.kind },
    problems,
  });
  return v;
}
// Bind each acknowledgement to exactly what this version's reviewer saw.
async function reviewedContent(version, claim) {
  const { review_status, ...content } = claim;
  return fingerprint({
    version_id: version.version_id,
    mode: version.mode,
    dataset: version.dataset,
    claim: content,
  });
}
async function checkReviews(version) {
  for (const claim of version.claims.filter(
    (c) => c.review_status === "Verified",
  )) {
    const event = version.events.findLast(
      (e) =>
        e.claim_id === claim.claim_id &&
        ["Verified", "Edited", "Reopened", "Deleted"].includes(e.type),
    );
    if (event?.type !== "Verified" || !validTimestamp(event.at))
      throw new Error("Missing current review event for " + claim.claim_id);
    if (
      version.app_version !== "C-0.1" &&
      event.reviewed_sha256 !== (await reviewedContent(version, claim))
    )
      throw new Error(
        "Reviewed content or data changed for " +
          claim.claim_id +
          ". Review again.",
      );
  }
}
export async function verifyClaim(version, id) {
  requireDraft(version);
  const v = copy(version),
    c = v.claims.find((c) => c.claim_id === id);
  if (!c) throw new Error("Claim not found.");
  const problems = claimProblems(v.dataset, c, {
    legacyOrder: v.app_version === "C-0.1" || v.legacy_template_order === true,
  });
  if (problems.length) throw new Error(problems.join(" "));
  c.review_status = "Verified";
  v.events.push({
    type: "Verified",
    claim_id: id,
    at: now(),
    reviewed_sha256: await reviewedContent(v, c),
    acknowledgement:
      "User states they checked the content against its evidence.",
  });
  return v;
}
export function uncheckClaim(version, id) {
  requireDraft(version);
  const v = copy(version),
    c = v.claims.find((c) => c.claim_id === id);
  if (!c) throw new Error("Claim not found.");
  c.review_status = c.edited ? "Edited" : "Unchecked";
  v.events.push({ type: "Reopened", claim_id: id, at: now() });
  return v;
}
export function removeClaim(version, id) {
  requireDraft(version);
  const v = copy(version),
    c = v.claims.find((c) => c.claim_id === id);
  if (!c) throw new Error("Claim not found.");
  v.claims = v.claims.filter((c) => c.claim_id !== id);
  v.events.push({ type: "Deleted", claim_id: id, at: now(), before: c });
  return v;
}
export function reviewProblems(v) {
  const problems = [];
  if (!v.claims.length) problems.push("An empty report cannot be confirmed.");
  for (const c of v.claims) {
    for (const p of claimProblems(v.dataset, c, {
      legacyOrder:
        v.app_version === "C-0.1" || v.legacy_template_order === true,
    }))
      problems.push(`${c.claim_id}: ${p}`);
    if (c.review_status !== "Verified")
      problems.push(`${c.claim_id}: not verified by the reviewer.`);
  }
  return problems;
}
// Only record arrays are sorted by record_id. Claim/event/section array order is preserved.
export function canonical(value, key = "") {
  if (Array.isArray(value)) {
    const rows =
      key === "records"
        ? [...value].sort((a, b) =>
            a.record_id < b.record_id ? -1 : a.record_id > b.record_id ? 1 : 0,
          )
        : value;
    return "[" + rows.map((v) => canonical(v)).join(",") + "]";
  }
  if (value !== null && typeof value === "object")
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + canonical(value[k], k))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
export async function fingerprint(snapshot) {
  const bytes = new TextEncoder().encode(canonical(snapshot));
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
export function snapshotOf(version) {
  const { confirmation, ...v } = copy(version);
  // Reconstruct the exact archived marker only for locked legacy snapshots.
  const archived =
    v.status === "Confirmed" && ["C-0.1", "D-1.0"].includes(v.app_version);
  return {
    ...v,
    canonicalization_version: archived
      ? String.fromCharCode(82, 69, 67, 79, 55, 54, 48, 57) + "-C14N-1"
      : CANONICALIZATION,
  };
}
function freeze(x) {
  if (x && typeof x === "object") {
    Object.freeze(x);
    Object.values(x).forEach(freeze);
  }
  return x;
}
export async function confirmVersion(version, reviewer) {
  requireDraft(version);
  if (typeof reviewer !== "string" || !reviewer.trim() || reviewer.length > 100)
    throw new Error(
      "Enter a self-reported reviewer name or demo role (up to 100 characters).",
    );
  const problems = reviewProblems(version);
  if (problems.length) throw new Error(problems.join(" "));
  const v = copy(version);
  await checkReviews(v);
  v.reviewer = reviewer.trim();
  v.confirmed_at = now();
  v.status = "Confirmed";
  v.events.push({
    type: "Confirmed",
    at: v.confirmed_at,
    reviewer: v.reviewer,
    acknowledgement:
      "Prototype review acknowledgement; not a verified digital signature.",
  });
  const snapshot = snapshotOf(v);
  v.confirmation = { snapshot, fingerprint: await fingerprint(snapshot) };
  return freeze(v);
}
export function reviseVersion(version) {
  const v = newVersion(version.dataset, version.version_id);
  if (version.app_version === "C-0.1" || version.legacy_template_order)
    v.legacy_template_order = true;
  v.claims = copy(version.claims).map((c) => ({
    ...c,
    review_status: c.edited ? "Edited" : "Unchecked",
  }));
  v.events.push({
    type: "RevisionCreated",
    at: now(),
    from_version: version.version_id,
    note: "All claims require review again.",
  });
  return v;
}
export function createSession(dataset) {
  return {
    session_schema: "1.0",
    app_version: APP_VERSION,
    dataset: copy(dataset),
    current_version_id: null,
    versions: [],
  };
}
export const currentVersion = (s) =>
  s.versions.find((v) => v.version_id === s.current_version_id) || null;
export function putVersion(session, version) {
  if (
    session.versions.length >= 100 &&
    !session.versions.some((v) => v.version_id === version.version_id)
  )
    throw new Error(
      "This session contains 100 versions. Download a backup before resetting to start a new session.",
    );
  return {
    ...session,
    dataset: copy(version.dataset),
    current_version_id: version.version_id,
    versions: session.versions.some((v) => v.version_id === version.version_id)
      ? session.versions.map((v) =>
          v.version_id === version.version_id ? version : v,
        )
      : [...session.versions, version],
  };
}
export function replaceDataset(session, dataset) {
  const check = validateDataset(dataset);
  if (!check.valid)
    throw new Error(
      check.errors
        .slice(0, 8)
        .map((e) => `${e.path}: ${e.message}`)
        .join("\n"),
    );
  return { ...session, dataset: copy(dataset), current_version_id: null };
}
export async function validateSession(session) {
  if (
    !session ||
    session.session_schema !== "1.0" ||
    !["C-0.1", "D-1.0", APP_VERSION].includes(session.app_version) ||
    !Array.isArray(session.versions) ||
    session.versions.length > 100
  )
    throw new Error("Unsupported or malformed session.");
  if (!validateDataset(session.dataset).valid)
    throw new Error("Invalid session dataset.");
  session = copy(session);
  session.app_version = APP_VERSION;
  const versionIds = new Set();
  for (const v of session.versions) {
    if (
      !v ||
      !["C-0.1", "D-1.0", APP_VERSION].includes(v.app_version) ||
      typeof v.version_id !== "string" ||
      !v.version_id.startsWith("V-") ||
      versionIds.has(v.version_id) ||
      !validateDataset(v.dataset).valid ||
      !["Draft", "Confirmed"].includes(v.status) ||
      v.mode !== "Template-generated" ||
      !validTimestamp(v.created_at) ||
      !Array.isArray(v.claims) ||
      !Array.isArray(v.events) ||
      v.claims.length > 10000 ||
      v.events.length > 100000
    )
      throw new Error("Invalid version structure.");
    versionIds.add(v.version_id);
    const claimIds = new Set();
    for (const c of v.claims) {
      if (
        !c ||
        typeof c.claim_id !== "string" ||
        claimIds.has(c.claim_id) ||
        !sections.includes(c.section) ||
        typeof c.text !== "string" ||
        (c.edited && c.text.length > 12000) ||
        !Array.isArray(c.source_ids) ||
        c.source_ids.some((x) => typeof x !== "string") ||
        !Array.isArray(c.original_source_ids) ||
        typeof c.original_text !== "string" ||
        !["Fact", "Statistic", "Recommendation"].includes(c.kind) ||
        !["Unchecked", "Verified", "Edited", "Blocked"].includes(
          c.review_status,
        ) ||
        !["Template-generated", "Human-written"].includes(c.generation_method)
      )
        throw new Error("Invalid claim structure.");
      claimIds.add(c.claim_id);
      const problems = claimProblems(v.dataset, c, {
        legacyOrder:
          v.app_version === "C-0.1" || v.legacy_template_order === true,
      });
      if (
        problems.length &&
        !(v.status === "Draft" && c.review_status === "Blocked")
      )
        throw new Error(
          `Invalid imported evidence in ${c.claim_id}: ${problems.join(" ")}`,
        );
      if (
        typeof c.edited !== "boolean" ||
        !["Fact", "Statistic", "Recommendation"].includes(c.original_kind) ||
        c.original_source_ids.some((x) => typeof x !== "string")
      )
        throw new Error("Invalid original claim metadata.");
    }
    if (
      v.events.some(
        (e) => !e || !validTimestamp(e.at) || typeof e.type !== "string",
      )
    )
      throw new Error("Invalid review event.");
    if (v.status === "Draft" && v.app_version === "C-0.1") {
      v.app_version = APP_VERSION;
      v.legacy_template_order = true;
      for (const c of v.claims.filter((c) => c.review_status === "Verified")) {
        c.review_status = c.edited ? "Edited" : "Unchecked";
        v.events.push({
          type: "Reopened",
          claim_id: c.claim_id,
          at: now(),
          reason: "Legacy draft review had no content fingerprint.",
        });
      }
    }
    await checkReviews(v);
    if (v.status === "Draft") v.app_version = APP_VERSION;
    if (v.status === "Draft" && (v.confirmation || v.confirmed_at))
      throw new Error("Draft contains confirmation metadata.");
    if (v.status === "Confirmed") {
      const last = v.events.at(-1);
      if (
        last?.type !== "Confirmed" ||
        last.at !== v.confirmed_at ||
        last.reviewer !== v.reviewer
      )
        throw new Error("Confirmation event does not match version.");
      if (
        reviewProblems(v).length ||
        typeof v.reviewer !== "string" ||
        !v.reviewer.trim() ||
        !validTimestamp(v.confirmed_at) ||
        !v.confirmation ||
        canonical(snapshotOf(v)) !== canonical(v.confirmation.snapshot) ||
        (await fingerprint(v.confirmation.snapshot)) !==
          v.confirmation.fingerprint
      )
        throw new Error("Confirmed snapshot or fingerprint is invalid.");
      freeze(v);
    }
  }
  if (
    session.current_version_id !== null &&
    !versionIds.has(session.current_version_id)
  )
    throw new Error("Selected version does not exist.");
  const selected = currentVersion(session);
  if (selected && canonical(selected.dataset) !== canonical(session.dataset))
    throw new Error("Selected dataset differs from its report snapshot.");
  return session;
}
export async function exportSnapshot(version) {
  if (version?.status !== "Confirmed" || !version.confirmation)
    throw new Error("Confirm a fully reviewed version first.");
  await checkReviews(version);
  if (
    reviewProblems(version).length ||
    canonical(snapshotOf(version)) !==
      canonical(version.confirmation.snapshot) ||
    (await fingerprint(version.confirmation.snapshot)) !==
      version.confirmation.fingerprint
  )
    throw new Error("Confirmed snapshot integrity check failed.");
  return copy(version.confirmation);
}
