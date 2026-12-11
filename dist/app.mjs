import { guardPreview } from "./guardrail.mjs";
import { encodeCSV } from "./core/csv-import.mjs";
import { qualityWorkspace } from "./quality.mjs";
import { readJsonFile, sessionText, SESSION_LIMIT } from "./core/files.mjs";
import { publishedSnapshot, validateDataset } from "./core/data.mjs";
import { wordDiff } from "./core/diff.mjs";
import {
  dayDifference,
  questions,
  ask,
  keywordSearch,
  queryData,
} from "./core/query.mjs";
import { sections, claimProblems } from "./core/report.mjs";
import {
  newVersion,
  editClaim,
  verifyClaim,
  uncheckClaim,
  removeClaim,
  confirmVersion,
  reviseVersion,
  createSession,
  currentVersion,
  putVersion,
  replaceDataset,
  validateSession,
  reviewProblems,
  exportSnapshot,
} from "./core/session.mjs";
import { createReportDocument } from "./core/word.mjs";
const $ = (id) => document.getElementById(id),
  STORE = "dwss.workspace.v2";
const el = (tag, text = "", className = "") => {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (className) e.className = className;
  return e;
};
let state,
  baseline,
  workspace = "records",
  lastAnswer = null,
  busy = false,
  editId = null;
function notify(text, error = false) {
  $("notice").textContent = text;
  $("notice").classList.toggle("errors", error);
}
async function action(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (error) {
    notify(error.message, true);
  } finally {
    busy = false;
    updateConfirmButton();
  }
}
function button(text, fn, className = "secondary small") {
  const b = el("button", text, className);
  b.type = "button";
  b.addEventListener("click", () => action(fn));
  return b;
}
function save(next) {
  const serialized = sessionText(next);
  state = next;
  try {
    localStorage.setItem(STORE, serialized);
    $("storage-warning").hidden = true;
  } catch {
    $("storage-warning").hidden = false;
    $("storage-warning").textContent =
      "Browser storage is unavailable or full. Keep this tab open and download a session JSON backup; refresh may lose unsaved progress.";
  }
}
function download(blob, name) {
  const url = URL.createObjectURL(blob),
    a = el("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function jsonDownload(name = "review-session.json") {
  download(new Blob([sessionText(state)], { type: "application/json" }), name);
  notify(
    "Session JSON download requested. It contains synthetic data, report versions and review events.",
  );
}
function chooseWorkspace(name) {
  workspace = name;
  $("overview").hidden = name === "quality";
  for (const key of ["records", "quality", "review", "export"])
    $(`${key}-workspace`).hidden = key !== name;
  for (const b of document.querySelectorAll("[data-workspace]")) {
    if (b.dataset.workspace === name) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  $("workspace-title").textContent = {
    records: "Records & Ask",
    quality: "Data Quality & BI",
    review: "Draft & Review",
    export: "Confirm & Export",
  }[name];
  location.hash = name;
}
function filteredRecords() {
  return state.dataset.records.filter(
    (r) =>
      ($("show-wip").checked || r.publication_status === "Published") &&
      (!$("module-filter").value || r.module === $("module-filter").value) &&
      (!$("front-filter").value || r.work_front === $("front-filter").value),
  );
}
function recordDetails(id, records, asOf) {
  const r = records.find((r) => r.record_id === id),
    box = $("record-detail");
  box.replaceChildren();
  const summary = $("safety-summary");
  summary.replaceChildren();
  if (r?.module === "Safety") {
    const closed = r.closed_date && r.closed_date <= asOf;
    const end = closed ? r.closed_date : asOf;
    const days = Math.max(0, dayDifference(end, r.due_date));
    const dates = el("div", "", "safety-dates");
    for (const [key, value] of Object.entries({
      due_date: r.due_date,
      closed_date: closed ? end : "Open",
      as_of: asOf,
    })) {
      const cell = el("div");
      cell.append(el("span", key), el("b", value));
      dates.append(cell);
    }
    summary.append(
      el("b", id + " · " + (closed ? "Actual (closed)" : "Open as of " + asOf)),
      el(
        "strong",
        days +
          " calendar day" +
          (days === 1 ? "" : "s") +
          (closed ? " late" : " overdue"),
        days ? "late" : "",
      ),
      dates,
    );
    $("evidence-dialog").scrollTop = 0;
  }
  if (!r) {
    box.append(el("p", "Record not found."));
    return;
  }
  box.append(el("h3", id));
  const dl = el("dl");
  for (const [key, value] of Object.entries(r)) {
    dl.append(
      el("dt", key),
      el(
        "dd",
        Array.isArray(value)
          ? value.join("\n") || "No entries supplied"
          : String(value),
      ),
    );
  }
  box.append(dl);
}
function evidence(
  source_ids,
  {
    title = "Source evidence",
    scope = "",
    formula = "",
    data = state.dataset,
    raw = false,
  } = {},
) {
  const records = raw ? data.records : publishedSnapshot(data);
  $("evidence-title").textContent = title;
  $("evidence-scope").textContent =
    scope ||
    `Dataset ${data.meta.dataset_id} · ${source_ids.length} source record${source_ids.length === 1 ? "" : "s"}`;
  $("evidence-formula").textContent =
    formula ||
    "Record links resolve locally. Review the contents to judge whether they support the claim.";
  $("evidence-ids").replaceChildren(
    ...source_ids.map((id) =>
      button(id, () => recordDetails(id, records, data.meta.as_of)),
    ),
  );
  $("record-detail").replaceChildren();
  $("safety-summary").replaceChildren();
  if (source_ids[0]) recordDetails(source_ids[0], records, data.meta.as_of);
  else
    $("record-detail").append(
      el("p", "No matching evidence records in this snapshot."),
    );
  $("evidence-dialog").showModal();
  $("evidence-dialog").scrollTop = 0;
}
function renderRecords() {
  const eligible = new Set(
    publishedSnapshot(state.dataset).map((r) => r.record_id),
  );
  const rows = filteredRecords();
  $("record-count").textContent =
    `${rows.length} register rows shown · ${eligible.size} records eligible for answers and reports`;
  $("records-body").replaceChildren(
    ...rows.map((r) => {
      const tr = el("tr"),
        id = el("td");
      id.append(
        button(
          r.record_id,
          () =>
            evidence([r.record_id], {
              title: "Raw register record",
              raw: true,
              formula: eligible.has(r.record_id)
                ? "Eligible for the selected Published snapshot."
                : "Excluded from answers and reports: WIP, outside business period or approved after cutoff.",
            }),
          "record-link",
        ),
        el("span", r.module, "record-module"),
      );
      const status = el("td");
      status.append(
        el(
          "span",
          r.publication_status,
          `pill ${r.publication_status === "WIP" ? "wip" : ""}`,
        ),
      );
      tr.append(
        id,
        el("td", r.date),
        el("td", r.work_front),
        status,
        el("td", r.description),
      );
      return tr;
    }),
  );
  if (!rows.length) {
    const tr = el("tr"),
      td = el("td", "No register records match these filters.");
    td.colSpan = 5;
    tr.append(td);
    $("records-body").append(tr);
  }
}
function renderAnswer(answer) {
  const box = $("answer");
  box.replaceChildren();
  if (!answer) {
    box.append(
      el(
        "p",
        "Choose a supported question. Answers are calculated from the current dataset.",
        "muted",
      ),
    );
    return;
  }
  box.append(
    el(
      "h3",
      answer.supported
        ? `${answer.question_id} · Published answer`
        : "Supported scope",
    ),
    el("p", answer.text, "answer-text"),
  );
  if (answer.supported) {
    box.append(
      el("p", answer.scope, "answer-meta"),
      button(`View query evidence (${answer.source_ids.length})`, () =>
        evidence(answer.source_ids, {
          title: `${answer.question_id} calculation evidence`,
          scope: answer.scope,
          formula: answer.formula,
        }),
      ),
    );
  } else
    box.append(
      el(
        "p",
        "Try one of the eight examples or use Published keyword search.",
        "fine",
      ),
    );
}
function updateVersion(v, message) {
  save(putVersion(state, v));
  editId = null;
  $("acknowledge").checked = false;
  renderAll();
  notify(message);
}
function renderReview() {
  const v = currentVersion(state),
    select = $("version-select");
  select.replaceChildren();
  select.append(new Option("Select a saved version", ""));
  for (const item of [...state.versions].reverse())
    select.append(
      new Option(
        `${item.status} · ${item.version_id.slice(0, 14)} · ${item.dataset.meta.dataset_id}`,
        item.version_id,
      ),
    );
  select.value = v?.version_id || "";
  $("version-status").textContent = v
    ? `${v.status} · ${v.status === "Confirmed" ? `Reviewer: ${v.reviewer} · ` : ""}${v.version_id}`
    : "No draft selected";
  $("revise").disabled = !v;
  $("claims").replaceChildren();
  $("review-progress").replaceChildren();
  if (!v) {
    $("claims").append(
      el(
        "p",
        "Generate a draft from this dataset to begin individual claim review.",
        "muted",
      ),
    );
    return;
  }
  const verified = v.claims.filter(
    (c) => c.review_status === "Verified",
  ).length;
  $("review-progress").append(
    el(
      "p",
      `${verified} / ${v.claims.length} claims verified · ${v.claims.filter((c) => c.edited).length} edited · ${v.status === "Confirmed" ? "Read-only confirmed snapshot" : "Edits require review again"}`,
      "muted",
    ),
  );
  const track = el("div", "", "progress"),
    bar = el("div");
  bar.style.width = `${v.claims.length ? (100 * verified) / v.claims.length : 0}%`;
  track.append(bar);
  $("review-progress").append(track);
  for (const section of sections) {
    $("claims").append(el("h2", section, "section-title"));
    const claims = v.claims.filter((c) => c.section === section);
    if (!claims.length)
      $("claims").append(
        el("p", "No included claims in this section.", "muted"),
      );
    for (const c of claims) {
      const article = el("article", "", "claim");
      article.dataset.claim = c.claim_id;
      const header = el("div", "", "claim-header");
      header.append(
        el("b", c.claim_id),
        el("span", c.kind),
        el("span", c.generation_method),
        el("span", c.review_status, `pill ${c.review_status.toLowerCase()}`),
      );
      article.append(header, el("p", c.text));
      const chips = el("div", "", "chips");
      for (const id of c.source_ids.slice(0, 8)) {
        chips.append(
          button(
            "[" + id + "]",
            () =>
              evidence([id], {
                title: c.claim_id + " · Source record",
                data: v.dataset,
              }),
            "chip",
          ),
        );
      }
      if (c.source_ids.length > 8)
        chips.append(
          button(
            "+" + (c.source_ids.length - 8) + " more",
            () =>
              evidence(c.source_ids, { data: v.dataset, formula: c.formula }),
            "chip",
          ),
        );
      article.append(chips);
      const actions = el("div", "", "claim-actions");
      actions.append(
        button(`Evidence ${c.claim_id} (${c.source_ids.length})`, () =>
          evidence(c.source_ids, {
            title: `${c.claim_id} · ${c.kind} evidence`,
            data: v.dataset,
            formula:
              c.formula ||
              "Review the record text to judge support. Existing IDs alone do not verify a claim.",
          }),
        ),
      );
      if (v.status === "Draft") {
        const verify = button(
          c.review_status === "Verified"
            ? `Reopen ${c.claim_id}`
            : `Mark ${c.claim_id} verified`,
          async () => {
            const updated =
              c.review_status === "Verified"
                ? uncheckClaim(v, c.claim_id)
                : await verifyClaim(v, c.claim_id);
            updateVersion(
              updated,
              `${c.claim_id}: ${c.review_status === "Verified" ? "review reopened" : "review acknowledgement recorded"}.`,
            );
          },
          c.review_status === "Verified" ? "secondary small" : "small",
        );
        verify.disabled =
          claimProblems(v.dataset, c, {
            legacyOrder:
              v.app_version === "C-0.1" || v.legacy_template_order === true,
          }).length > 0;
        actions.append(
          verify,
          button(`Edit ${c.claim_id}`, () => {
            editId = c.claim_id;
            renderReview();
            $(`edit-text-${c.claim_id}`).focus();
          }),
          button(`Remove ${c.claim_id}`, () =>
            updateVersion(
              removeClaim(v, c.claim_id),
              `${c.claim_id} removed; original retained in review events.`,
            ),
          ),
        );
      }
      article.append(actions);
      const problems = claimProblems(v.dataset, c, {
        legacyOrder:
          v.app_version === "C-0.1" || v.legacy_template_order === true,
      });
      if (problems.length)
        article.append(el("p", problems.join("\n"), "errors"));
      const original = el("details"),
        summary = el("summary", "Original text and sources");
      original.append(summary);
      if (c.edited) {
        summary.textContent = "Compare revisions";
        const changes = wordDiff(c.original_text, c.text);
        for (const [label, tag] of [
          ["Original", "del"],
          ["Revised", "ins"],
        ]) {
          const line = el("p", "", "diff-line");
          line.append(el("b", label));
          for (const part of changes) {
            if (part.type === "same") line.append(part.text);
            if (part.type === tag) line.append(el(tag, part.text));
          }
          original.append(line);
        }
      } else original.append(el("p", c.original_text));
      original.append(
        el(
          "p",
          `Original kind: ${c.original_kind}. Sources: ${c.original_source_ids.join(", ") || "None"}`,
        ),
      );
      article.append(original);
      if (editId === c.claim_id && v.status === "Draft")
        article.append(editForm(v, c));
      $("claims").append(article);
    }
  }
}
function editForm(v, c) {
  const form = el("form", "", "edit-form");
  function field(label, id, type, value) {
    const l = el("label", label);
    l.htmlFor = id;
    const input = el(type);
    input.id = id;
    input.value = value;
    form.append(l, input);
    return input;
  }
  const text = field(
    "Claim text",
    `edit-text-${c.claim_id}`,
    "textarea",
    c.text,
  );
  text.rows = 4;
  text.maxLength = 12000;
  const sources = field(
    "Source IDs (comma separated)",
    `edit-sources-${c.claim_id}`,
    "textarea",
    c.source_ids.join(", "),
  );
  sources.rows = 3;
  const kindLabel = el("label", "Claim kind");
  kindLabel.htmlFor = `edit-kind-${c.claim_id}`;
  const kind = el("select");
  kind.id = kindLabel.htmlFor;
  for (const name of ["Fact", "Statistic", "Recommendation"])
    kind.append(new Option(name, name));
  kind.value = c.kind;
  form.append(
    kindLabel,
    kind,
    el(
      "p",
      "Changing text or evidence resets verification. Unsupported factual wording must be corrected, removed or explicitly reclassified as a recommendation.",
      "fine",
    ),
  );
  const saveButton = el("button", "Save edit");
  saveButton.type = "submit";
  form.append(
    saveButton,
    button("Cancel edit", () => {
      editId = null;
      renderReview();
    }),
  );
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    action(() =>
      updateVersion(
        editClaim(v, c.claim_id, {
          text: text.value,
          source_ids: sources.value
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          kind: kind.value,
        }),
        `${c.claim_id} edited; it must be checked again.`,
      ),
    );
  });
  return form;
}
function updateConfirmButton() {
  const v = state && currentVersion(state);
  $("confirm").disabled =
    busy || $("guard").open ||
    !v ||
    v.status !== "Draft" ||
    reviewProblems(v).length > 0 ||
    !$("reviewer").value.trim() ||
    !$("acknowledge").checked;
}
function renderExport() {
  const v = currentVersion(state);
  $("confirmation-summary").replaceChildren();
  $("blockers").replaceChildren();
  $("confirmed-preview").replaceChildren();
  $("fingerprint").textContent = "No confirmed fingerprint yet.";
  if (v?.status === "Confirmed") $("acknowledge").checked = true;
  $("reviewer").disabled = v?.status === "Confirmed";
  $("reviewer").value = v?.reviewer || "";
  $("acknowledge").disabled = v?.status === "Confirmed";
  $("word").disabled = $("guard").open || v?.status !== "Confirmed";
  $("confirmed-json").disabled = v?.status !== "Confirmed";
  if (!v) {
    $("confirmation-summary").append(
      el("p", "Generate and individually review a draft first."),
    );
    updateConfirmButton();
    return;
  }
  const blockers = reviewProblems(v);
  $("confirmation-summary").append(
    el("p", `${v.version_id} · ${v.status}`),
    el(
      "p",
      `${v.claims.filter((c) => c.review_status !== "Verified").length} unchecked · ${v.claims.filter((c) => claimProblems(v.dataset, c, { legacyOrder: v.app_version === "C-0.1" || v.legacy_template_order === true }).length).length} blocked · ${v.claims.filter((c) => c.edited).length} edited included claims`,
    ),
  );
  if (blockers.length) {
    const list = el("ul");
    for (const problem of blockers) list.append(el("li", problem));
    $("blockers").append(el("h3", "Resolve before confirmation"), list);
  }
  if (v.status === "Confirmed") {
    const { snapshot, fingerprint } = v.confirmation;
    $("fingerprint").textContent = `SHA-256 · ${fingerprint}`;
    for (const section of sections) {
      $("confirmed-preview").append(el("h3", section));
      for (const c of snapshot.claims.filter((c) => c.section === section))
        $("confirmed-preview").append(
          el("p", `${c.claim_id} · ${c.kind}: ${c.text}`),
        );
    }
    if (v.claims.some((c) => c.edited))
      for (const c of v.claims.filter((c) => c.edited))
        $("confirmation-summary").append(
          el(
            "p",
            `${c.claim_id}: edited text retained with its original and change events.`,
            "fine",
          ),
        );
  } else
    $("confirmed-preview").append(
      el("p", "Only the fixed confirmed snapshot is shown here.", "muted"),
    );
  updateConfirmButton();
}
const renderQuality = qualityWorkspace({
  $,
  el,
  button,
  action,
  evidence,
  download,
  applyData,
  notify,
});
function renderAll() {
  renderQuality(state.dataset);
  const data = state.dataset,
    rows = publishedSnapshot(data);
  $("keyword-results").replaceChildren();
  $("project-name").textContent = data.meta.project;
  $("dataset-id").textContent = data.meta.dataset_id;
  $("cutoff").textContent = `Approval cutoff: ${data.meta.snapshot_cutoff}`;
  $("report-month").value = data.meta.as_of.slice(0, 7);
  const q1 = queryData(data, "Q1").result,
    q5 = queryData(data, "Q5").result;
  const cards = [
    [
      "ELIGIBLE PUBLISHED",
      rows.length,
      `${data.records.filter((r) => r.publication_status === "WIP").length} WIP excluded`,
    ],
    [
      "RISC INSPECTIONS",
      q1.inspection_records,
      `${q1.initial_requests} initial requests`,
    ],
    [
      "DAILY RECORDS",
      rows.filter((r) => r.module === "SiteDiary").length,
      "Current cutoff snapshot",
    ],
    [
      "OPEN SAFETY FINDINGS",
      q5.count,
      `${q5.findings.filter((r) => r.overdue).length} overdue at month-end`,
    ],
  ];
  $("overview").replaceChildren(
    ...cards.map(([label, value, note]) => {
      const card = el("div", "", "metric");
      card.append(el("span", label), el("b", String(value)), el("p", note));
      return card;
    }),
  );
  const oldFront = $("front-filter").value;
  $("front-filter").replaceChildren(
    new Option("All fronts", ""),
    ...Object.keys(data.meta.work_fronts).map((f) => new Option(f, f)),
  );
  if (Object.hasOwn(data.meta.work_fronts, oldFront))
    $("front-filter").value = oldFront;
  renderExamples();
  renderRecords();
  renderAnswer(lastAnswer);
  renderReview();
  renderExport();
}
async function applyData(data, message) {
  save(replaceDataset(state, data));
  lastAnswer = null;
  editId = null;
  $("keyword-results").replaceChildren();
  $("acknowledge").checked = false;
  renderAll();
  notify(
    message +
      " Previous versions are preserved; their review is not carried over.",
  );
}
for (const b of document.querySelectorAll("[data-workspace]"))
  b.addEventListener("click", () => chooseWorkspace(b.dataset.workspace));
document.querySelector(".brand").addEventListener("click", (e) => {
  e.preventDefault();
  chooseWorkspace("records");
});
for (const label of document.querySelectorAll("label.file-button"))
  label.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      $(label.htmlFor).click();
    }
  });
for (const id of ["show-wip", "module-filter", "front-filter"])
  $(id).addEventListener("change", renderRecords);
$("close-evidence").addEventListener("click", () =>
  $("evidence-dialog").close(),
);
$("ask-form").addEventListener("submit", (e) => {
  e.preventDefault();
  action(() => {
    lastAnswer = ask(state.dataset, $("question").value);
    renderAnswer(lastAnswer);
  });
});
function renderExamples() {
  const month = new Date(
    state.dataset.meta.as_of + "T00:00:00Z",
  ).toLocaleString("en", { month: "long", timeZone: "UTC" });
  $("examples").replaceChildren();
  questions
    .map((q) => q.replaceAll("October", month))
    .forEach((q, i) =>
      $("examples").append(
        button(`${i + 1}. ${q}`, () => {
          $("question").value = q;
          lastAnswer = ask(state.dataset, q);
          renderAnswer(lastAnswer);
        }),
      ),
    );
}
$("keyword-form").addEventListener("submit", (e) => {
  e.preventDefault();
  action(() => {
    const rows = keywordSearch(state.dataset, $("keyword").value);
    $("keyword-results").replaceChildren(
      el("p", `${rows.length} eligible Published matches`, "answer-meta"),
      ...rows.map((r) =>
        button(`${r.record_id} · ${r.description}`, () =>
          evidence([r.record_id]),
        ),
      ),
    );
  });
});
$("load-baseline").addEventListener("click", () =>
  action(() => applyData(baseline, "Baseline dataset loaded.")),
);
$("data-file").addEventListener("change", () =>
  action(async () => {
    try {
      const data = await readJsonFile($("data-file").files[0]);
      if (data !== undefined)
        await applyData(data, "Validated synthetic dataset imported locally.");
    } finally {
      $("data-file").value = "";
    }
  }),
);
$("session-file").addEventListener("change", () =>
  action(async () => {
    try {
      const data = await readJsonFile(
        $("session-file").files[0],
        SESSION_LIMIT,
      );
      if (data !== undefined) {
        const restored = await validateSession(data);
        save(restored);
        lastAnswer = null;
        editId = null;
        $("acknowledge").checked = false;
        renderAll();
        notify(
          "Session restored. Confirmations were checked; legacy C drafts require fresh review.",
        );
      }
    } finally {
      $("session-file").value = "";
    }
  }),
);
$("backup").addEventListener("click", () =>
  action(() => jsonDownload("review-session-backup.json")),
);
$("report-month").addEventListener("change", () =>
  action(async () => {
    const month = $("report-month").value;
    if (!/^\d{4}-\d{2}$/.test(month))
      throw new Error("Select a valid report month.");
    const data = structuredClone(state.dataset);
    const last = new Date(
      Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0),
    )
      .toISOString()
      .slice(0, 10);
    Object.assign(data.meta, {
      period_from: month + "-01",
      period_to: last,
      as_of: last,
      snapshot_cutoff: last + "T23:59:59.999+08:00",
    });
    await applyData(data, "Report period changed.");
  }),
);
$("generate").addEventListener("click", () =>
  action(() => {
    const started = performance.now(),
      old = currentVersion(state);
    updateVersion(
      newVersion(state.dataset, old?.version_id || null),
      `New template draft generated in ${(performance.now() - started).toFixed(1)} ms (generation only; excludes review). All claims require fresh review.`,
    );
  }),
);
$("revise").addEventListener("click", () =>
  action(() => {
    const v = currentVersion(state);
    if (v)
      updateVersion(
        reviseVersion(v),
        "Revision created. The prior version is preserved; all included claims require review again.",
      );
  }),
);
$("version-select").addEventListener("change", () =>
  action(() => {
    const v = state.versions.find(
      (v) => v.version_id === $("version-select").value,
    );
    save({
      ...state,
      current_version_id: v?.version_id || null,
      dataset: structuredClone(v?.dataset || state.dataset),
    });
    lastAnswer = null;
    editId = null;
    $("acknowledge").checked = false;
    renderAll();
    notify(
      v ? `Selected ${v.version_id} (${v.status}).` : "No version selected.",
    );
  }),
);
for (const id of ["reviewer", "acknowledge"])
  $(id).addEventListener("input", updateConfirmButton);
$("confirm").addEventListener("click", () =>
  action(async () => {
    if (!$("acknowledge").checked)
      throw new Error("Acknowledge content review first.");
    const v = await confirmVersion(currentVersion(state), $("reviewer").value);
    updateVersion(
      v,
      "Version confirmed and locked. This is a prototype acknowledgement, not a digital signature.",
    );
  }),
);
$("word").addEventListener("click", () =>
  action(async () => {
    const confirmation = await exportSnapshot(currentVersion(state));
    if (!globalThis.docx?.Packer)
      throw new Error("Local docx library is unavailable.");
    const blob = await globalThis.docx.Packer.toBlob(
      createReportDocument(
        globalThis.docx,
        confirmation.snapshot,
        confirmation.fingerprint,
      ),
    );
    download(
      blob,
      `DWSS-${confirmation.snapshot.dataset.meta.as_of.slice(0, 7)}-${confirmation.snapshot.version_id.slice(0, 10)}.docx`,
    );
    notify(
      "Confirmed Word download requested. Check the downloaded file; Word appearance and actual navigation remain a manual check.",
    );
  }),
);
$("confirmed-json").addEventListener("click", () =>
  action(async () => {
    await exportSnapshot(currentVersion(state));
    jsonDownload();
  }),
);
$("csv").addEventListener("click", () =>
  action(() => {
    const rows = filteredRecords(),
      columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    const csv = encodeCSV(columns, rows);
    download(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
      "synthetic-register-filtered.csv",
    );
    notify(
      "Filtered register CSV download requested. It may include WIP if Show WIP is selected.",
    );
  }),
);
$("reset").addEventListener("click", () => $("reset-dialog").showModal());
$("cancel-reset").addEventListener("click", () => $("reset-dialog").close());
$("accept-reset").addEventListener("click", () =>
  action(() => {
    save(createSession(baseline));
    lastAnswer = null;
    editId = null;
    $("reset-dialog").close();
    renderAll();
    notify("This prototype session was reset to the baseline.");
  }),
);
try {
  const response = await fetch("./data/demo.json");
  if (!response.ok) throw new Error("Could not load local demo data.");
  baseline = await response.json();
  if (!validateDataset(baseline).valid)
    throw new Error("The bundled baseline dataset is invalid.");
  state = createSession(baseline);
  try {
    const saved = localStorage.getItem(STORE);
    if (saved) {
      state = await validateSession(JSON.parse(saved));
      notify(
        "Saved session restored. Legacy C draft acknowledgements require fresh review.",
      );
    } else
      notify(
        "Baseline synthetic records loaded. Start with a supported question.",
      );
  } catch (error) {
    $("storage-warning").hidden = false;
    $("storage-warning").textContent =
      `Saved state could not be restored: ${error.message} The baseline is shown. Download backups regularly.`;
    notify("Baseline shown; previous saved state was not accepted.", true);
  }
  renderAll();
  chooseWorkspace(
    ["records", "quality", "review", "export"].includes(location.hash.slice(1))
      ? location.hash.slice(1)
      : "records",
  );
} catch (error) {
  notify(error.message, true);
  document
    .querySelectorAll("main button,main input,main textarea,main select")
    .forEach((e) => (e.disabled = true));
}


$("guard-load").addEventListener("click", () => action(async () => {
  const response = await fetch("./data/ai-guardrail-samples.json");
  if (!response.ok) throw new Error("Cannot load local guardrail samples.");
  const { label, dataset, samples } = await response.json();
  const select = $("guard-select");
  $("guard-label").textContent = label;
  select.replaceChildren(...samples.map((s) => el("option", s.title)));
  // Compute every preview before opening. Never write these drafts to the session.
  const previews = samples.map((s) => guardPreview(dataset, s));
  select.onchange = () => {
    const { claim, problems } = previews[select.selectedIndex];
    const list = el("ul");
    list.append(...problems.map((p) => el("li", p)));
    $("guard-result").replaceChildren(
      el("h3", claim.review_status), el("p", claim.text),
      el("p", "Submitted sources · " + claim.source_ids.join(", ")),
      list, el("strong", "Recalculated statistic"), el("p", claim.original_text),
      el("p", "Required sources · " + claim.original_source_ids.join(", "))
    );
  };
  select.onchange();
  $("guard").showModal();
  $("word").disabled = true;
}));
$("guard").addEventListener("close", () => {
  $("word").disabled = currentVersion(state)?.status !== "Confirmed";
  updateConfirmButton();
});
