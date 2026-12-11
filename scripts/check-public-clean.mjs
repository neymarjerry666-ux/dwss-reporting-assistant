import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { runInThisContext } from "node:vm";
import { createReportDocument } from "../dist/core/word.mjs";
import { validateSession, exportSnapshot } from "../dist/core/session.mjs";

const banned = /reco\s*76\d\d|7609|7613|ai-beanie|bim\s*\/\s*ifc|\b(?:bim|ifc)\b/i;
const keyPattern = /\bsk-[\w-]{16,}|\bAIza[\w-]{30,}|Bearer\s+[\w.-]{16,}/i;
export function checkText(label, text) {
  if (keyPattern.test(text)) throw new Error(label + ": possible credential");
  const hit = banned.exec(text);
  if (hit) throw new Error(label + ": prohibited text " + hit[0]);
}

// Check raw XML, decoded attributes and paragraph text across split Word runs.
export function checkWord(label, bytes) {
  const xml = execFileSync(
    "python3",
    [
      "-c",
      `
import io, sys, zipfile, xml.etree.ElementTree as ET
sys.stdout.reconfigure(encoding='utf-8')
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:
    z.getinfo("word/document.xml")
    for name in z.namelist():
        if not name.endswith((".xml", ".rels")): continue
        data = z.read(name)
        root = ET.fromstring(data)
        print(data.decode("utf-8"))
        for node in root.iter():
            print(*node.attrib.values(), node.text or "")
            if node.tag.endswith("}p"):
                print("".join(node.itertext()))
`,
    ],
    { input: bytes, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  checkText(label, xml);
  console.log("Word XML clean:", label);
}
function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = dir + "/" + entry.name;
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}
async function run() {
  process.chdir(fileURLToPath(new URL("../", import.meta.url)));
  const files = ["README.md", ...walk("dist")];
  files.push(...[...walk("data")].filter(f => f.endsWith(".md")));
  files.push(...[...walk("evidence")].filter(f => /\.(md|csv)$/i.test(f)));
  files.push("eval/benchmark_cases.json");
  // Inspect source as text only. Keep private run artifacts and the rule definitions out.
  for (const dir of ["eval", "scripts"]) {
    for (const f of walk(dir)) {
      if (f.startsWith("eval/results/") || f === "scripts/check-public-clean.mjs") continue;
      if (/\.(md|py|[cm]?js|sh)$/i.test(f)) files.push(f);
    }
  }
  for (const dir of ["docs", "portfolio"])
    if (existsSync(dir)) files.push(...walk(dir));
  for (const dir of ["evidence", "output", "tests"])
    if (existsSync(dir)) {
      files.push(...[...walk(dir)].filter((f) => /\.docx$/i.test(f)));
    }
  for (const path of files) {
    checkText("Filename", path);
    const bytes = readFileSync(path);
    if (/\.docx$/i.test(path)) checkWord(path, bytes);
    else checkText(path, bytes.toString("utf8"));
  }
  // Exercise the current exporter even if a saved Word sample is stale.
  const docx = runInThisContext(
    readFileSync("dist/vendor/docx.iife.js", "utf8") + "\n;docx",
  );
  for (const path of [
    "evidence/p1/session.json",
    "tests/fixtures/C-0.1-review-session.json",
    "tests/fixtures/D-1.0-session.json",
  ]) {
    const session = await validateSession(
      JSON.parse(readFileSync(path, "utf8")),
    );
    const versions = session.versions.filter((v) => v.status === "Confirmed");
    if (!versions.length) throw new Error("Missing confirmed sample: " + path);
    for (const v of versions) {
      const { snapshot, fingerprint } = await exportSnapshot(v);
      const report = createReportDocument(docx, snapshot, fingerprint);
      checkWord(
        path + " / " + v.version_id,
        await docx.Packer.toBuffer(report),
      );
    }
  }
  console.log(
    "Public scan passed:",
    files.length,
    "files plus regenerated Word exports.",
  );
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await run();
