import { auditDataset, rules } from "./core/audit.mjs";
import { preflightCSV, powerBIPack } from "./core/csv-import.mjs";
import { DATA_LIMIT } from "./core/files.mjs";

export function qualityWorkspace({
  $,
  el,
  button,
  action,
  evidence,
  download,
  applyData,
  notify,
}) {
  let current, issues;
  const filters = ["severity", "rule_code", "module"];
  const options = [
    ["High", "Medium", "Info"],
    Object.keys(rules),
    ["RISC", "SiteDiary", "Safety"],
  ];
  filters.forEach((key, i) => {
    const select = $("qa-" + key);
    for (const v of options[i]) select.add(new Option(v, v));
    select.onchange = renderIssues;
  });
  function paginate(id, items, render, page = 0) {
    const offset = page * 50,
      end = Math.min(offset + 50, items.length);
    $(id).replaceChildren(...items.slice(offset, end).map(render));
    const bar = $(id + "-pages");
    bar.replaceChildren(
      el(
        "span",
        items.length
          ? offset + 1 + "–" + end + " of " + items.length
          : "No matching flags",
      ),
    );
    for (const [step, label] of [
      [-1, "Previous"],
      [1, "Next"],
    ]) {
      if (step < 0 ? offset > 0 : end < items.length)
        bar.append(
          button(label, () => paginate(id, items, render, page + step)),
        );
    }
    $(id).closest(".table-wrap, .error-list").scrollTop = 0;
  }
  function renderIssues() {
    const matched = issues.filter((r) =>
      filters.every((k) => !$("qa-" + k).value || $("qa-" + k).value === r[k]),
    );
    paginate("qa-body", matched, (r) => {
      const tr = el("tr"),
        id = el("td"),
        rank = el("td"),
        rule = el("td"),
        response = el("td");
      id.append(
        button(
          r.record_id,
          () =>
            evidence([r.record_id], {
              raw: true,
              title: r.message,
              formula: r.recommended_action + " · " + r.escalation_role,
            }),
          "record-link",
        ),
        el("div", r.module + " · " + r.work_front, "muted"),
      );
      rank.append(el("b", r.severity, "qa-rank " + r.severity));
      rule.append(el("strong", r.message), el("div", r.rule_code, "qa-code"));
      response.append(
        el("div", r.recommended_action),
        el("b", r.escalation_role, "muted"),
      );
      tr.append(id, rank, rule, response);
      return tr;
    });
  }
  function clearReport() {
    for (const id of ["csv-result", "csv-errors", "csv-errors-pages"])
      $(id).replaceChildren();
  }
  $("csv-file").onchange = () =>
    action(async () => {
      const file = $("csv-file").files[0];
      $("csv-file").value = "";
      if (!file) return;
      clearReport();
      if (file.size > DATA_LIMIT)
        throw new Error("CSV exceeds 10 MiB. Dataset unchanged.");
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      const result = preflightCSV(text, current.meta);
      if (result.dataset) {
        await applyData(result.dataset, "CSV preflight passed.");
        $("csv-result").textContent =
          file.name +
          " · " +
          result.dataset.records.length +
          " records imported.";
      } else {
        const msg =
          file.name +
          " · " +
          result.issues.length +
          " blocking errors. Dataset unchanged.";
        notify(msg, true);
        $("csv-result").textContent = msg;
        paginate("csv-errors", result.issues, (r) => {
          const item = el("div");
          item.append(
            el("b", "Line " + r.line + " · " + r.record_id + " · " + r.field),
            el("div", r.rule_code + " / " + r.code, "qa-code"),
            el("span", r.message),
          );
          return item;
        });
      }
    });
  function exportFiles(name) {
    for (const [key, text] of Object.entries(powerBIPack(current)))
      if (!name || key === name)
        download(new Blob([text], { type: "text/csv;charset=utf-8" }), key);
    notify(
      "CSV download requested. Allow multiple downloads or select individual files.",
    );
  }
  $("bi-pack").onclick = () => action(() => exportFiles());
  for (const [key, label] of Object.entries({
    records_clean: "Records",
    quality_issues: "Exceptions",
    kpi_summary: "Snapshot KPIs",
    workfront_summary: "Work fronts",
  }))
    $("bi-files").append(
      button(label, () => exportFiles("dwss_" + key + ".csv"), "chip"),
    );
  const fmt = (n, suffix = "") => (n === null ? "—" : n.toFixed(2) + suffix);
  return (data) => {
    if (current === data) return;
    current = data;
    clearReport();
    const audit = auditDataset(data),
      s = audit.summary;
    issues = audit.issues;
    for (const k of filters) $("qa-" + k).value = "";
    $("qa-cards").replaceChildren(
      ...[
        [
          "Data Eligibility Rate",
          fmt(s.eligible_rate_pct, "%"),
          s.eligible + " of " + s.total + " records",
        ],
        ["Excluded Records", s.excluded, "WIP / late / outside period"],
        [
          "High-Severity QA Flags",
          s.severity.High,
          s.severity.Medium + " Medium · " + s.severity.Info + " Info",
        ],
        [
          "Avg Approval Lag (Days)",
          fmt(s.avg_approval_lag_days),
          s.approved + " approvals · UTC+8",
        ],
      ].map(([label, n, note]) => {
        const card = el("div", "", "metric");
        card.append(el("span", label), el("b", String(n)), el("p", note));
        return card;
      }),
    );
    $("qa-modules").replaceChildren(
      ...Object.entries(s.modules).map(([key, m]) => {
        const block = el("div"),
          meter = el("meter");
        meter.max = m.total || 1;
        meter.value = m.eligible;
        meter.setAttribute("aria-label", key + " eligible records");
        block.append(
          el("strong", key),
          meter,
          el(
            "div",
            m.eligible +
              "/" +
              m.total +
              " eligible · " +
              m.approved +
              " approved · " +
              fmt(m.avg_approval_lag_days) +
              " d avg",
            "muted",
          ),
        );
        return block;
      }),
    );
    renderIssues();
  };
}
