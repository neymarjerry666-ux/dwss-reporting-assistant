// Optional acceptance harness. Requires local Chrome, Playwright and the static server.
const { chromium } = require("playwright"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const dir = "evidence/p2/",
  template = "sample-dwss-template.csv";
async function run() {
  const { columns, encodeCSV } = await import("../dist/core/csv-import.mjs");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    console.log("Chrome", browser.version());
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    const $ = (s) => page.locator(s),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(9000);
    async function shot(name) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.screenshot({ path: dir + name + ".png", fullPage: true });
    }
    await page.goto("http://127.0.0.1:8182");
    await $("#records-body tr").first().waitFor();
    await $("[data-workspace=quality]").click();
    const dl = page.waitForEvent("download");
    await $("a[download]").click();
    await (await dl).saveAs(dir + template);
    assert.deepEqual(
      fs.readFileSync(dir + template),
      fs.readFileSync("dist/data/" + template),
    );
    await $("#csv-file").setInputFiles(dir + template);
    await page.getByText(/81 records imported/).waitFor();
    const id = await $("#dataset-id").innerText();
    assert.match(id, /SYN-CSV/);
    assert.equal(await $("#qa-body tr").count(), 3);
    console.log(
      "Template downloaded and imported:",
      await $("#qa-cards").innerText(),
    );
    await shot("clean");
    const row = {
      ...require("../dist/data/demo.json").records[0],
      work_front_name: "Piling",
    };
    const dirty = encodeCSV(columns, [
      { ...row, description: "Two\nlines" },
      { ...row, approved_by_role: "" },
      {
        ...row,
        record_id: "<img src=x onerror=alert(1)>",
        approved_at: "2026-09-30T00:00:00Z",
      },
    ]);
    fs.writeFileSync(dir + "dirty.csv", dirty);
    await $("#csv-file").setInputFiles(dir + "dirty.csv");
    await $("#csv-errors b").first().waitFor();
    assert.equal(await $("#dataset-id").innerText(), id);
    assert.equal(await $("#csv-errors img").count(), 0);
    const report = await $("#csv-errors").innerText();
    assert.match(
      report,
      /Line 4.*DUPLICATE_RECORD_ID.*Line 4.*APPROVER.*Line 5.*APPROVAL_ORDER/s,
    );
    console.log("Rejected atomically, HTML rendered as text:", report);
    await shot("dirty");
    await $("#qa-module").selectOption("SiteDiary");
    assert.equal(await $("#qa-body tr").count(), 1);
    const names = [
      "records_clean",
      "quality_issues",
      "kpi_summary",
      "workfront_summary",
    ].map((x) => "dwss_" + x + ".csv");
    const downloads = Promise.all(
      names.map((n) =>
        page.waitForEvent("download", {
          predicate: (d) => d.suggestedFilename() === n,
        }),
      ),
    );
    await $("#bi-pack").click();
    for (const d of await downloads) {
      const name = d.suggestedFilename();
      await d.saveAs(dir + name);
      const b = fs.readFileSync(dir + name);
      assert.equal(b.subarray(0, 3).toString("hex"), "efbbbf");
      console.log("Downloaded", name, b.length, "bytes, BOM verified");
    }
    await shot("export");
    await $("#data-file").setInputFiles("tests/fixtures/alternate.json");
    await page.getByText("75.00%", { exact: true }).waitFor();
    assert.equal(await $("#qa-body tr").count(), 5);
    console.log("Alternate:", await $("#qa-cards").innerText());
    await shot("alternate");
    await $("#qa-severity").selectOption("High");
    await $("#qa-rule_code").selectOption("POST_CUTOFF_APPROVAL");
    await $("#qa-module").selectOption("RISC");
    assert.equal(await $("#qa-body tr").count(), 2);
    await $("#qa-body button").first().click();
    await $("#evidence-dialog").waitFor();
    assert.match(await $("#record-detail").innerText(), /ALT-RISC-007/);
    await page.screenshot({ path: dir + "evidence.png" });
    await $("#close-evidence").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await shot("mobile");
    assert.deepEqual(errors, []);
    console.log(
      "Combined filters, raw evidence and mobile width passed. No page errors.",
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
