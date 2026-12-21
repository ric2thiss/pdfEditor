import { preview } from "vite";
import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4399, strictPort: true },
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({
    viewport: { width: 1000, height: 800 },
    hasTouch: true,
  });
  p.setDefaultTimeout(4000);
  p.on("pageerror", console.error);
  p.on("console", (m) => {
    if (m.type() === "warning" || m.type() === "error")
      console.log(m.text().slice(0, 200));
  });
  await p.goto(process.env.TEST_URL || server.resolvedUrls.local[0]);
  await p.screenshot({ type: "png", path: "start.local" });
  await p.click("#sample");
  await p.waitForSelector(".hit");
  const hit = p.locator(".hit").nth(3);
  await hit.hover();
  await p.mouse.down();
  await p.waitForTimeout(510);
  await p.mouse.up();
  await p.fill("#value", "Prepared for Taylor");
  await p.click("#form .primary");
  await p.click("#add");
  await p.fill("#value", "Hello");
  await p.click("#form .primary");
  const added = p.locator(".selected");
  await added.waitFor();
  assert.equal(await p.inputValue("#family"), "pdf");
  const before = await added.boundingBox();
  await added.hover();
  await p.mouse.down();
  await p.mouse.move(before.x + 90, before.y + 80, { steps: 6 });
  await p.mouse.up();
  assert((await added.boundingBox()).x > before.x);
  await p.click("#undo");
  await p.click("#redo");

  await p.click("#add");
  await p.fill("#value", "New title\nLine two");
  await p.click("#form .primary");
  await p.selectOption("#family", "Lora");
  await p.waitForFunction(() =>
    [...document.fonts].some(
      (f) => f.family === "Lora" && f.status === "loaded",
    ),
  );
  await p.fill("#size", "21");
  await p.locator("#size").blur();
  await p.locator("#ink").evaluate((el) => {
    el.value = "#cc3366";
    el.dispatchEvent(new Event("change"));
  });
  await p.click("#sign");
  let r = await p.locator("#pad").boundingBox();
  await p.mouse.move(r.x + 30, r.y + 50);
  await p.mouse.down();
  await p.mouse.move(r.x + 140, r.y + 90);
  await p.mouse.up();
  await p.click("#use");
  await p.waitForSelector(".item img");
  await p.setInputFiles("#photo", {
    name: "sample.png",
    mimeType: "image/png",
    buffer: await p.screenshot(),
  });
  await p.waitForFunction(
    () => document.querySelectorAll(".item").length === 5,
  );
  await p.click("#undo");
  await p.screenshot({ type: "png", path: "edit.local" });
  const download = p.waitForEvent("download");
  await p.click("#download");
  const data = await readFile(await (await download).path());
  await checkText(
    data,
    "Project agreement",
    "Prepared for Taylor",
    "Helvetica-Bold",
    36,
  );

  await checkText(data, "Project agreement", "Hello", "Helvetica", 14);
  await checkText(data, "Project agreement", "New title", "Lora", 21);
  await checkText(data, "Project agreement", "Line two", "Lora", 21);
  assert.equal((await PDFDocument.load(data)).getPageCount(), 1);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload();
  await p.setInputFiles("#pdf", {
    name: "test.pdf",
    mimeType: "application/pdf",
    buffer: data,
  });
  await p.waitForSelector(".hit");
  await p.screenshot({ type: "png", path: "mobile.local" });

  const reopened = p.locator(".hit").nth(3);
  await reopened.hover();
  await p.mouse.down();
  await p.waitForTimeout(500);
  await p.mouse.up();
  assert.equal(await p.inputValue("#value"), "Prepared for Taylor");
  await p.fill("#value", "Missing 🪐");
  await p.click("#form .primary");
  assert.match(await p.textContent("#warning"), /cannot encode/);
  await p.click("#erase");
  const deleted = p.waitForEvent("download");
  await p.click("#download");
  const removed = await readFile(await (await deleted).path());
  await checkText(
    removed,
    "Prepared for Taylor",
    "Prepared for Alex Morgan",
    "Helvetica",
    16,
  );

  await p.tap("#selectText");
  const title = p.getByText("New title", { exact: true });
  await title.selectText();
  assert.equal(
    await p.evaluate(() => window.getSelection().toString()),
    "New title",
  );
  await p.tap("#selectText");
  const addedAgain = p.locator(".hit").filter({ hasText: "New title" });
  await addedAgain.hover();
  await p.mouse.down();
  await p.waitForTimeout(520);
  await p.mouse.up();
  assert.equal(await p.inputValue("#value"), "New title");
  await p.fill("#value", "Résumé 2027");
  await p.click("#form .primary");
  const savedAgain = p.waitForEvent("download");
  await p.click("#download");
  const edited = await readFile(await (await savedAgain).path());
  await checkText(edited, "New title", "Résumé 2027", "Lora", 21);
  await p.tap("#settings");
  await p.selectOption("#mode", "dark");
  assert(await p.locator("html.dark").count());
  if (process.env.EMBEDDED_TEST) {
    await p.reload();
    await p.setInputFiles("#pdf", {
      name: "test.pdf",
      mimeType: "application/pdf",
      buffer: await readFile(process.env.EMBEDDED_TEST),
    });
    const first = p.locator(".hit").first();
    await first.hover();
    await p.mouse.down();
    await p.waitForTimeout(500);
    await p.mouse.up();
    await p.fill("#value", "Updated heading");
    await p.click("#form .primary");
    console.log(await p.textContent("#warning"));
    const saved = p.waitForEvent("download");
    await p.click("#download");
    const result = await readFile(await (await saved).path());
    await checkText(result, "Sample heading", "Updated heading", "Georgia", 27);
    await p.waitForTimeout(500);
    await p.screenshot({ type: "png", path: "embedded-preview.local" });
  }
  console.log("passed");
} finally {
  await browser.close();
  await server.close();
}

import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
async function checkText(data, before, after, font, size) {
  const file = await getDocument({
    data: new Uint8Array(data),
    useSystemFonts: true,
    fontExtraProperties: true,
  }).promise;
  try {
    const page = await file.getPage(1);

    const ops = await page.getOperatorList();
    if (font === "Lora") {
      let color,
        found = false;
      for (const [i, op] of ops.fnArray.entries()) {
        const args = ops.argsArray[i];
        if (op === OPS.setFillRGBColor) color = args[0];
        if (
          op === OPS.showText &&
          args[0].map((g) => g.unicode || "").join("") === after
        ) {
          assert.equal(color, "#cc3366");
          found = true;
        }
      }
      assert(found);
    }
    const { items } = await page.getTextContent();
    assert(!items.some((t) => t.str.includes(before)));
    const hit = items.find((t) => t.str === after);
    assert(hit, JSON.stringify(items.map((t) => t.str)));
    assert.equal(hit.transform[0], size);
    assert(page.commonObjs.get(hit.fontName).name.includes(font));
  } finally {
    await file.destroy();
  }
}
