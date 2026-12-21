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
  await p.goto(server.resolvedUrls.local[0]);
  await p.screenshot({ type: "png", path: "start.local" });
  await p.click("#sample");
  await p.waitForSelector(".hit");
  const hit = p.locator(".hit").nth(2);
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
  const before = await added.boundingBox();
  await added.hover();
  await p.mouse.down();
  await p.mouse.move(before.x + 90, before.y + 80, { steps: 6 });
  await p.mouse.up();
  assert((await added.boundingBox()).x > before.x);
  await p.click("#undo");
  await p.click("#redo");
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
    () => document.querySelectorAll(".item").length === 4,
  );
  await p.click("#undo");
  await p.screenshot({ type: "png", path: "edit.local" });
  const download = p.waitForEvent("download");
  await p.click("#download");
  const data = await readFile(await (await download).path());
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
  await p.tap("#settings");
  await p.selectOption("#mode", "dark");
  assert(await p.locator("html.dark").count());
  console.log("passed");
} finally {
  await browser.close();
  await server.close();
}
