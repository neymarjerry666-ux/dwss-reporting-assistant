import { publishedSnapshot } from "./data.mjs";
import { sections } from "./report.mjs";
export function createReportDocument(d, snapshot, fingerprint) {
  const {
    Document,
    Paragraph,
    TextRun,
    HeadingLevel,
    BookmarkStart,
    BookmarkEnd,
    InternalHyperlink,
    Table,
    TableRow,
    TableCell,
    WidthType,
    BorderStyle,
    VerticalAlign,
    PageBreak,
  } = d;
  const text = (value, extra = {}) =>
    new TextRun({ text: String(value), ...extra });
  const p = (value) =>
    new Paragraph({
      children: [text(value)],
      spacing: { after: 100, line: 260 },
    });
  const heading = (value, level = HeadingLevel.HEADING_1) =>
    new Paragraph({ text: value, heading: level });
  const used = [
      ...new Set(snapshot.claims.flatMap((c) => c.source_ids)),
    ].sort(),
    names = new Map(used.map((id, i) => [id, `src_${i + 1}`]));
  const records = new Map(
    publishedSnapshot(snapshot.dataset).map((r) => [r.record_id, r]),
  );
  const border = { style: BorderStyle.SINGLE, size: 4, color: "D9D9D9" };
  const cell = (value, width, header = false) =>
    new TableCell({
      width: { size: width, type: WidthType.DXA },
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 100, bottom: 100, left: 120, right: 120 },
      borders: { top: border, bottom: border, left: border, right: border },
      shading: { fill: header ? "E8EFF2" : "FFFFFF" },
      children: [p(value)],
    });
  const children = [
    heading("DWSS Monthly Progress Report", HeadingLevel.TITLE),
    p("Synthetic data — fictional project records"),
    p(snapshot.dataset.meta.project),
    p(
      `${snapshot.dataset.meta.period_from} to ${snapshot.dataset.meta.as_of} | ${snapshot.version_id}`,
    ),
    p("Template-generated from synthetic records · no live AI call"),
    p(
      "Scope: connected RISC, Site Diary and Safety records only. This is not a complete contractual monthly report.",
    ),
  ];
  for (const section of sections) {
    children.push(heading(section));
    for (const c of snapshot.claims.filter((c) => c.section === section))
      children.push(
        new Paragraph({
          children: [
            text(`${c.claim_id} · ${c.kind} · ${c.generation_method}: `, {
              bold: true,
            }),
            text(c.text + " "),
            ...c.source_ids.map(
              (id) =>
                new InternalHyperlink({
                  anchor: names.get(id),
                  children: [text(`[${id}] `, { style: "Hyperlink" })],
                }),
            ),
          ],
          spacing: { after: 180, line: 270 },
        }),
      );
  }
  children.push(
    new Paragraph({ children: [new PageBreak()] }),
    heading("Annex A Usage Summary"),
    p(
      "Report generation: deterministic rule template. Runtime model: none. Local export library: docx 9.6.1. Codex assisted development; it is not a runtime report model.",
    ),
  );
  const widths = [3000, 3300, 2700],
    tableRows = [
      ["Section", "Actual content method", "Review status"],
      ...sections.map((s) => [
        s,
        [
          ...new Set(
            snapshot.claims
              .filter((c) => c.section === s)
              .map((c) => c.generation_method),
          ),
        ].join(" + ") || "No included claims",
        `${snapshot.claims.filter((c) => c.section === s && c.review_status === "Verified").length} verified claims`,
      ]),
    ];
  children.push(
    new Table({
      width: { size: 9000, type: WidthType.DXA },
      columnWidths: widths,
      rows: tableRows.map(
        (row, i) =>
          new TableRow({
            tableHeader: i === 0,
            cantSplit: true,
            children: row.map((value, j) => cell(value, widths[j], i === 0)),
          }),
      ),
    }),
  );
  children.push(
    p(
      `Reviewed claims: ${snapshot.claims.length}. Edited included claims: ${snapshot.claims.filter((c) => c.edited).length}. Self-reported reviewer: ${snapshot.reviewer}. Confirmed at: ${snapshot.confirmed_at}.`,
    ),
    p(
      `As-of date: ${snapshot.dataset.meta.as_of}. Approval cutoff: ${snapshot.dataset.meta.snapshot_cutoff}.`,
    ),
    p(
      "Prototype review acknowledgement · not a verified digital signature. Citation resolution does not prove content support; the reviewer must check each claim.",
    ),
  );
  children.push(
    new Paragraph({ children: [new PageBreak()] }),
    heading("Annex B Source and Version Record"),
    p(
      `Dataset ID: ${snapshot.dataset.meta.dataset_id}. Version ID: ${snapshot.version_id}. Parent version: ${snapshot.parent_version_id || "None"}.`,
    ),
    p(`Snapshot SHA-256: ${fingerprint}`),
    p(
      `Canonicalization: ${snapshot.app_version === "DWSS-2.0" ? snapshot.canonicalization_version : "Archived C14N-1 (original marker retained in session JSON)"}. Recursively sort object keys; sort record arrays by record_id; preserve claim, source-ID and event array order. Serialize without whitespace as UTF-8. Hash the fixed confirmed snapshot only, excluding the fingerprint wrapper and export-time fields. Recompute using core/session.mjs fingerprint(snapshot). This is not a signature of the .docx file.`,
    ),
    p(
      "This Source and Version Record is not an audit certificate. Local time, a hash and a self-reported reviewer do not establish identity, trusted time or non-repudiation.",
    ),
  );
  for (const c of snapshot.claims.filter((c) => c.kind === "Statistic"))
    children.push(
      p(
        `${c.claim_id} · ${c.metric_key}: ${c.formula} Evidence (${c.source_ids.length}): ${c.source_ids.join(", ")}`,
      ),
    );
  for (const c of snapshot.claims.filter((c) => c.edited))
    children.push(
      p(c.claim_id + " original (" + c.original_kind + "): " + c.original_text),
      p("Original sources: " + c.original_source_ids.join(", ")),
    );
  children.push(heading("Change and review record"));
  for (const event of snapshot.events) children.push(p(JSON.stringify(event)));
  children.push(heading("Embedded source records"));
  for (const [index, id] of used.entries()) {
    const r = records.get(id);
    children.push(
      new Paragraph({
        children: [
          new BookmarkStart(names.get(id), index + 1),
          text(id, { bold: true }),
          new BookmarkEnd(index + 1),
        ],
        spacing: { before: 150, after: 60 },
        keepNext: true,
      }),
    );
    children.push(
      p(
        Object.entries(r)
          .map(
            ([key, value]) =>
              `${key}: ${Array.isArray(value) ? value.join(" | ") : String(value)}`,
          )
          .join("; "),
      ),
    );
  }
  return new Document({
    creator: "DWSS Reporting Workspace",
    title: "DWSS Monthly Progress Report",
    description: "Synthetic reviewed local prototype report",
    styles: {
      default: {
        document: {
          run: { font: "Calibri", size: 21, color: "000000" },
          paragraph: { spacing: { after: 100, line: 260 } },
        },
      },
      paragraphStyles: [
        {
          id: "Title",
          name: "Title",
          basedOn: "Normal",
          next: "Normal",
          run: { size: 36, bold: true, color: "000000" },
          paragraph: { spacing: { after: 240 } },
        },
        {
          id: "Heading1",
          name: "Heading 1",
          basedOn: "Normal",
          next: "Normal",
          run: { size: 27, bold: true, color: "000000" },
          paragraph: { spacing: { before: 220, after: 140 }, keepNext: true },
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1134, bottom: 1134, left: 1453, right: 1453 },
          },
        },
        children,
      },
    ],
  });
}
