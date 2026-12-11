// Optional local Chrome + Playwright acceptance. Uses a fresh browser context.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const dir = "evidence/p3/";
async function run() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    console.log("Chrome", browser.version());
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    const $ = selector => page.locator(selector);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(8000);
    await page.route("**/*", route => {
      if (new URL(route.request().url()).hostname === "127.0.0.1") return route.continue();
      errors.push("External request");
      return route.abort();
    });
    await page.goto("http://127.0.0.1:8183/#review");
    await $("#generate").click();
    const marks = page.getByRole("button", {name: /^Mark C/});
    await marks.first().waitFor();
    for (const name of await marks.allTextContents()) {
      const mark = page.getByRole("button", {name});
      await mark.click();
      await mark.waitFor({state:"detached"});
    }
    const workspace = key => $('[data-workspace="'+key+'"]').click();
    await workspace("export");
    await $("#reviewer").fill("Browser test");
    await $("#acknowledge").check();
    assert(await $("#confirm").isEnabled());
    const saved = () => page.evaluate(() => localStorage.getItem("dwss.workspace.v2"));
    const reasons = ["WIP record","approved after cutoff","complete metric evidence","Numbers, dates"];
    for (const button of ["confirm", "word"]) {
      const before = await saved();
      assert(before);
      await workspace("review");
      if (button === "confirm") await page.screenshot({path:dir+"entry.png"});
      await $("#guard-load").click();
      await $("#guard").waitFor();
      assert.equal(await $("#guard-result h3").innerText(), "Blocked");
      for (const [i, reason] of reasons.entries()) {
        await $("#guard-select").selectOption({index:i});
        assert.equal(await $("#guard-result h3").innerText(), "Blocked");
        const details = await $("#guard-result ul").innerText();
        assert(details.includes(reason));
        assert(await $("#confirm").isDisabled() && await $("#word").isDisabled());
        console.log(button, i+1, "Blocked; confirm and Word disabled.", details);
        if (button === "confirm") await page.screenshot({path:dir+"sample-"+(i+1)+".png"});
      }
      await page.getByText("Return to workspace").click();
      await workspace("export");
      await page.waitForSelector("#"+button+":enabled");
      assert.equal(await saved(), before);
      console.log("Session unchanged and", button, "restored.");
      if (button === "confirm") {
        await $("#confirm").click();
        await page.waitForSelector("#word:enabled");
      }
    }
    assert.deepEqual(errors, []);
    console.log("PASS · no external requests or page errors.");
  } finally { await browser.close(); }
}
run().catch(e => { console.error(e); process.exitCode=1; });
