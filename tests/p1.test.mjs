import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { wordDiff } from "../dist/core/diff.mjs";
import {
  validateSession,
  reviseVersion,
  snapshotOf,
  exportSnapshot,
  fingerprint,
} from "../dist/core/session.mjs";
import { checkText, checkWord } from "../scripts/check-public-clean.mjs";

test("Diff isolates a changed quantity", () => {
  assert.deepEqual(wordDiff("Late: 5 days", "Late: 3 days"), [
    { type: "same", text: "Late: " },
    { type: "del", text: "5" },
    { type: "ins", text: "3" },
    { type: "same", text: " days" },
  ]);
});
test("Diff preserves internal common words", () => {
  assert.ok(
    wordDiff("old date today", "new date tomorrow").some(
      (p) => p.type === "same" && p.text.includes("date"),
    ),
  );
});
test("Both sides reconstruct exactly, including empty, repeated and long text", () => {
  for (const [a, b] of [
    ["", ""],
    ["", "x"],
    ["x", ""],
    ["a a b", "a b b"],
    ["检查\n  5!", "检查 <b>4</b>"],
    ["a ".repeat(2000), "b ".repeat(2000)],
  ]) {
    const parts = wordDiff(a, b);
    const without = (type) =>
      parts
        .filter((p) => p.type !== type)
        .map((p) => p.text)
        .join("");
    assert.equal(without("ins"), a);
    assert.equal(without("del"), b);
  }
});
const archive = () =>
  JSON.parse(
    readFileSync(new URL("./fixtures/D-1.0-session.json", import.meta.url)),
  );
test("Archived locks retain their digests and new revisions use current markers", async () => {
  const old = archive(),
    result = await validateSession(old);
  assert.equal(result.app_version, "DWSS-2.0");
  for (const [i, v] of result.versions.entries()) {
    if (v.status === "Draft") {
      assert.equal(v.app_version, "DWSS-2.0");
      continue;
    }
    assert.deepEqual(await exportSnapshot(v), old.versions[i].confirmation);
    const next = snapshotOf(reviseVersion(v));
    assert.equal(next.app_version, "DWSS-2.0");
    assert.equal(next.canonicalization_version, "DWSS-C14N-1");
  }
});
test("Rehashing a legacy snapshot does not bypass review binding", async () => {
  const s = archive(),
    v = s.versions.at(-1);
  v.claims[0].text += " changed";
  v.confirmation.snapshot = snapshotOf(v);
  v.confirmation.fingerprint = await fingerprint(v.confirmation.snapshot);
  await assert.rejects(validateSession(s), /Reviewed content/);
});
test("Public gate rejects prohibited spellings", () => {
  for (const value of ["reCO 7620", "7609", "7613", "AI-BEANiE", "Bim / Ifc"])
    assert.throws(() => checkText("sample", value), /prohibited/);
});
test("Word gate inspects metadata and split text runs", () => {
  for (const [body, meta] of [
    ['<p xmlns="test"><t>76</t><t>13</t></p>', ""],
    ["<doc/>", "AI-BEANiE"],
  ]) {
    const bytes = execFileSync("python3", [
      "-c",
      `
import io, sys, zipfile
b = io.BytesIO()
with zipfile.ZipFile(b,"w",zipfile.ZIP_DEFLATED) as z:
    z.writestr("word/document.xml",sys.argv[1])
    z.writestr("docProps/core.xml","<creator>"+sys.argv[2]+"</creator>")
sys.stdout.buffer.write(b.getvalue())`,
      body,
      meta,
    ]);
    assert.throws(() => checkWord("sample", bytes), /prohibited/);
  }
});
