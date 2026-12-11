// Optional local acceptance with Playwright and Chrome. Loopback only.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

async function run() {
  const prefix = "/dwss-reporting-assistant/";
  const dir = ".runtime/p5";
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome" });
  const errors = [], loaded = new Set();
  const types = {".mjs": "text/javascript", ".js": "text/javascript", ".html": "text/html",
    ".json": "application/json", ".csv": "text/csv", ".css": "text/css"};
  const server = require("node:http").createServer((req, res) => {
    const file = req.url.slice(prefix.length) || "index.html";
    if (!req.url.startsWith(prefix) || !/^[\w./-]+$/.test(file) || file.includes("..") ||
        !types[path.extname(file)] || !fs.existsSync("dist/" + file)) {
      errors.push(req.url);
      return res.writeHead(404).end();
    }
    loaded.add(file);
    res.writeHead(200, {"Content-Type": types[path.extname(file)]});
    res.end(fs.readFileSync("dist/" + file));
  });
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const base = "http://127.0.0.1:" + server.address().port + prefix;
    const page = await browser.newPage({ viewport: {width: 1440, height: 900}, serviceWorkers: "block" });
    const $ = selector => page.locator(selector);
    const workspace = name => $('[data-workspace="' + name + '"]').click();
    page.setDefaultTimeout(8000);
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
    page.on("websocket", socket => errors.push(socket.url()));
    await page.route("**/*", route => {
      const url = route.request().url();
      if (url.startsWith(base)) return route.continue();
      errors.push(url);
      return route.abort();
    });
    async function save(selector, name) {
      const [download] = await Promise.all([page.waitForEvent("download"), $(selector).click()]);
      await download.saveAs(path.join(dir, name));
    }

    console.log("Local Pages subpath simulation, Chrome", browser.version());
    await page.goto(base);
    await $("#records-body tr").first().waitFor();
    await workspace("quality");
    assert.equal(await $("#qa-body tr").count(), 3);
    console.log("Quality:", (await $("#qa-cards").innerText()).replaceAll("\n", " "));
    await save("a[download]", "template.csv");
    assert.deepEqual(fs.readFileSync(dir + "/template.csv"), fs.readFileSync("dist/data/sample-dwss-template.csv"));
    const names = ["records_clean", "quality_issues", "kpi_summary", "workfront_summary"];
    const downloads = names.map(key => page.waitForEvent("download", {
      predicate: d => d.suggestedFilename() === "dwss_" + key + ".csv"
    }));
    await $("#bi-pack").click();
    for (const d of await Promise.all(downloads)) {
      const file = d.suggestedFilename();
      await d.saveAs(path.join(dir, file));
      assert.deepEqual(fs.readFileSync(path.join(dir, file)), fs.readFileSync("evidence/p2/" + file));
      console.log("Exact saved CSV match:", file);
    }

    await workspace("records");
    for (const [n, expected] of [[4, /SAFE-003.*5/], [3, /RISC-038/]]) {
      await $(".examples summary").click();
      await $("#examples button").nth(n - 1).click();
      await $(".examples summary").click();
      assert.match(await $("#answer h3").innerText(), new RegExp("^Q" + n));
      const answer = await $(".answer-text").innerText();
      assert.match(answer, expected);
      console.log("Q" + n, answer);
      await $("#answer").scrollIntoViewIfNeeded();
      await page.screenshot({path: "evidence/p5/Q" + n + ".png"});
    }

    await workspace("review");
    await $("#generate").click();
    const marks = page.getByRole("button", {name: /^Mark C/});
    await marks.first().waitFor();
    for (const name of await marks.allTextContents()) {
      const mark = page.getByRole("button", {name});
      await mark.click();
      await mark.waitFor({state:"detached"});
    }
    await workspace("export");
    await $("#reviewer").fill("Automated browser test");
    await $("#acknowledge").check();
    assert(await $("#confirm").isEnabled());
    await workspace("review");
    await $("#guard-load").click();
    await $("#guard").waitFor();
    for (let i = 0; i < 4; i++) {
      await $("#guard-select").selectOption({index: i});
      assert.equal(await $("#guard-result h3").innerText(), "Blocked");
      assert(await $("#confirm").isDisabled() && await $("#word").isDisabled());
    }
    console.log("4/4 guardrail samples blocked confirmation and Word export.");
    await page.getByText("Return to workspace").click();
    await workspace("export");
    await $("#confirm").click();
    await save("#word", "demo.docx");
    await save("#confirmed-json", "session.json");
    console.log(execFileSync("python3", ["scripts/verify-export.py", dir + "/demo.docx", dir + "/session.json"], {encoding: "utf8"}));
    console.log("Served from dist:", [...loaded].sort().join(", "));
    assert.deepEqual(errors, []);
    console.log("PASS: no external or out-of-prefix requests, missing assets, page or console errors.");
  } finally {
    server.close();
    await browser.close();
  }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
