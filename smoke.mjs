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
  await p.locator("#writing").waitFor({ state: "hidden" });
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
  await p.selectOption("#typeface", "Tinos");
  await p.fill("#points", "18");
  await p.selectOption("#spacing", "1.5");
  await p.fill("#value", "New title\nLine two");
  await p.click("#form .primary");
  await p.locator("#writing").waitFor({ state: "hidden" });
  assert.equal(await p.inputValue("#family"), "Tinos");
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
  await p.waitForSelector("#photoDialog[open]");
  const preview = await p.locator("#preview").boundingBox();
  await p.locator(".cropPoint.nw").hover();
  await p.mouse.down();
  await p.mouse.move(preview.x + 150, preview.y + 120);
  await p.mouse.up();
  const crop = await p.locator("#cropFrame").boundingBox();
  await p.mouse.move(crop.x + 50, crop.y + 45);
  await p.mouse.down();
  await p.mouse.move(crop.x + 15, crop.y + 25);
  await p.mouse.up();
  assert((await p.locator("#cropFrame").boundingBox()).x < crop.x);
  await p.check("#clearBg");
  await p.fill("#iw", "120");
  await p.keyboard.press("Enter");
  await p.waitForFunction(
    () => document.querySelectorAll(".item").length === 5,
  );
  await p.click("#edit");
  assert(await p.isChecked("#clearBg"));
  assert.equal(+(await p.inputValue("#iw")), 120);
  assert((await p.locator("#cropFrame").boundingBox()).width < preview.width);
  await p.click("#uncrop");
  assert.equal(await p.locator("#preview").evaluate((c) => c.width), 1000);
  await p.keyboard.press("Escape");
  async function transformSelected() {
    const selected = p
      .locator(".selected")
      .filter({ has: p.locator(".gripPoint") });
    const before = await selected.boundingBox();
    await selected.locator(".se").hover();
    await p.mouse.down();
    await p.mouse.move(
      before.x + before.width + 25,
      before.y + before.height + 20,
      { steps: 4 },
    );
    await p.mouse.up();
    const bigger = await selected.boundingBox();
    assert(bigger.width > before.width);
    await selected.locator(".rotate").hover();
    await p.mouse.down();
    await p.mouse.move(
      bigger.x + bigger.width + 20,
      bigger.y + bigger.height / 2,
      { steps: 5 },
    );
    await p.mouse.up();
    assert(
      await selected.evaluate((el) => el.style.transform === "rotate(90deg)"),
    );
  }
  await transformSelected();
  await p.click("#undo");
  await p.click("#undo");
  await p.click("#sheet");
  await p.selectOption("#preset", "Long bond");
  await p.click("#paperForm .primary");
  const resized = p.waitForEvent("download");
  await p.click("#download");
  const output = await PDFDocument.load(
    await readFile(await (await resized).path()),
  );
  assert.deepEqual(output.getPage(0).getSize(), { width: 612, height: 936 });
  await p.click("#undo");
  await p.click("#undo");
  await p.screenshot({ type: "png", path: "edit.local" });
  await p.keyboard.press("Control+s");
  await p.fill("#projectName", "Agreement draft");
  await p.click("#saveForm .primary");
  await p.waitForSelector("#saveDialog", { state: "hidden" });
  await p.click("#returnHome");
  await p.click("#drafts button:first-child");
  await p.waitForSelector(".item");
  assert.equal(await p.locator(".item").count(), 4);
  assert(
    await p.evaluate(() =>
      [...document.fonts].some(
        (f) => f.family === "Lora" && f.status === "loaded",
      ),
    ),
  );
  await p.click("#selectText");
  await p
    .locator(".hit .selectable")
    .first()
    .evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    });
  await p.keyboard.press("Control+c");
  await p.click("#paste");
  assert((await p.inputValue("#value")).length > 0);
  await p.keyboard.press("Escape");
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
  await p.waitForFunction(() =>
    document.querySelector("#warning").textContent.includes("cannot encode"),
  );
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

  await p.reload();
  await p.setViewportSize({ width: 1100, height: 850 });
  const testDoc = await PDFDocument.create();
  testDoc.addPage([600, 800]);
  testDoc.addPage([600, 800]);
  await p.setInputFiles("#pdf", {
    name: "pages.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await testDoc.save()),
  });
  await p.waitForSelector("#page");
  await p.keyboard.press("Control+=");
  assert.equal(await p.textContent("#zoom"), "125%");
  await p.keyboard.press("Control+0");
  await p.click("#shapes");
  for (const [index, tool] of ["Rectangle", "Custom shape"].entries()) {
    await p.selectOption("#tool", tool);
    const board = await p.locator("#board").boundingBox();
    const x = board.x + 80 + index * 180,
      y = board.y + 120;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 80, y + 30);
    await p.mouse.move(x + 50, y + 90);
    await p.mouse.up();
  }
  await p.click("#doneDraw");
  const shapes = p.locator(".item");
  assert.equal(await shapes.count(), 2);
  await shapes.first().click();
  await transformSelected();
  await p.click("#undo");
  await p.click("#undo");
  await shapes.first().click();
  await p.click("#multi");
  await shapes.last().click();
  assert.equal(await p.locator(".item.selected").count(), 2);
  const firstBefore = await shapes.first().boundingBox(),
    secondBefore = await shapes.last().boundingBox();
  await shapes.first().hover();
  await p.mouse.down();
  await p.mouse.move(
    firstBefore.x + firstBefore.width / 2 + 32,
    firstBefore.y + firstBefore.height / 2 + 25,
    { steps: 5 },
  );
  await p.mouse.up();
  assert.equal(await p.locator(".item.selected").count(), 2);
  assert(
    Math.abs((await shapes.first().boundingBox()).x - firstBefore.x - 32) < 2,
  );
  assert(
    Math.abs((await shapes.last().boundingBox()).x - secondBefore.x - 32) < 2,
  );
  await p.keyboard.press("Control+g");
  assert.equal(await p.textContent("#group"), "Ungroup");
  const box = await shapes.last().boundingBox();
  await shapes.first().hover();
  await p.mouse.down();
  await p.mouse.move(box.x, box.y + 60, { steps: 5 });
  await p.mouse.up();
  assert((await shapes.last().boundingBox()).x > box.x);
  await p.keyboard.press("Control+c");
  await p.click("#pagesBtn");
  await p.locator("#grid canvas").nth(1).waitFor();
  await p.locator("#grid .openPage").last().click();
  await p.waitForFunction(
    () => document.querySelector("#number").textContent === "2 / 2",
  );
  await p.keyboard.press("Control+v");
  assert.equal(await shapes.count(), 2);
  await p.click("#group");
  assert.equal(await p.textContent("#group"), "Group");
  await p.keyboard.press("Delete");
  assert.equal(await shapes.count(), 0);
  await p.keyboard.press("Control+z");
  assert.equal(await shapes.count(), 2);
  await p.keyboard.press("Control+s");
  await p.click("#saveForm .primary");
  await p.waitForSelector("#saveDialog", { state: "hidden" });
  await p.click("#returnHome");
  await p.locator("#drafts button").filter({ hasText: "pages" }).click();
  await p.waitForSelector(".item");
  assert.equal(await shapes.count(), 2);
  await p.click("#returnHome");
  assert.equal(await p.locator("#newDoc").count(), 0);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.tap("#apps");
  await p.screenshot({ type: "png", path: "apps.local" });
  await p.setViewportSize({ width: 1100, height: 850 });
  assert.equal(await p.locator("#appLinks a svg").count(), 3);
  assert.equal(
    await p.getAttribute("#photoApp", "href"),
    "https://editmyphoto-ric.vercel.app/",
  );
  assert.equal(
    await p.getAttribute("#signatureApp", "href"),
    "https://editmysignature-ric.vercel.app/",
  );
  assert.equal(
    await p.getAttribute("#designerApp", "href"),
    "https://designmypdf-ric.vercel.app/",
  );
  await p.keyboard.press("Escape");
  await p.click("#sample");
  await p.waitForSelector(".hit");
  await p.hover("#insertPage");
  assert.match(await p.textContent("#toolHint"), /blank page.*N/);
  await p.keyboard.press("n");
  const countIs = (label) =>
    p.waitForFunction(
      (label) => document.querySelector("#number").textContent === label,
      label,
    );
  await countIs("2 / 2");
  await p.click("#insertPage");
  await countIs("3 / 3");
  await p.keyboard.press("2");
  await p.waitForSelector(".pageSlot");
  assert.equal(await p.locator(".pageSlot").count(), 3);
  await p.locator("#workspace").evaluate((el) => (el.scrollTop = 0));
  await countIs("1 / 3");
  await p.click("#customView");
  await p.fill("#pageRange", "4");
  await p.click("#rangeForm .primary");
  assert(await p.isVisible("#rangeDialog"));
  await p.fill("#pageRange", "1, 3");
  await p.click("#rangeForm .primary");
  await p.waitForFunction(
    () => document.querySelectorAll(".pageSlot").length === 2,
  );
  await p.click("#next");
  await countIs("3 / 3");
  await p.keyboard.press("t");
  await p.fill("#value", "Page three");
  await p.click("#form .primary");
  await p.waitForSelector(".item");
  await p.click("#prev");
  await countIs("1 / 3");
  await p
    .locator("#workspace")
    .evaluate(
      (el) =>
        (el.scrollTop =
          el.querySelector(".pageSlot").offsetHeight - el.clientHeight + 170),
    );
  await p.waitForSelector(".pageSlot > canvas");
  await p.screenshot({ type: "png", path: "scroll.local" });
  await p.click("#customView");
  await p.fill("#pageRange", "2-3");
  await p.click("#rangeForm .primary");
  await countIs("2 / 3");
  await p.click("#singleView");
  await p.waitForFunction(() => !document.querySelector(".pageSlot"));
  await p.reload();
  await p.click("#sample");
  await p.waitForSelector(".hit");

  await p.click("#pagesBtn");
  await p.waitForSelector("#grid canvas");
  assert(await p.isDisabled(".deletePage"));
  await p.click("#closePages");
  await p.click("#returnHome");
  await p.click("#sample");
  await p.waitForSelector(".hit");
  await p.locator(".hit").nth(3).hover();
  await p.mouse.down();
  await p.waitForTimeout(500);
  await p.mouse.up();
  await p.fill("#value", "Prepared for Taylor");
  await p.click("#form .primary");
  await p.click("#add");
  await p.fill("#value", "Original");
  await p.click("#form .primary");
  await p.waitForSelector("#writing", { state: "hidden" });
  await p.click("#pagesBtn");
  const cards = p.locator(".pageCard");
  await cards.first().locator(".duplicatePage").click();
  await cards.nth(1).locator(".rotatePage").click();
  await cards.nth(1).locator(".addPage").click();
  await cards.last().locator(".duplicatePage").click();
  assert.equal(await cards.count(), 4);
  await cards.last().locator(".deletePage").click();
  assert.equal(await cards.count(), 3);
  await p.locator("#grid canvas").nth(2).waitFor();
  await p.screenshot({ type: "png", path: "overview.local" });
  await cards
    .nth(1)
    .locator(".openPage")
    .dragTo(cards.first().locator(".openPage"));
  await p.click("#closePages");
  const atPage = (label) =>
    p.waitForFunction(
      (label) => document.querySelector("#number").textContent === label,
      label,
    );
  await atPage("3 / 3");
  assert.equal(await shapes.count(), 0);
  await p.click("#undo");
  await atPage("1 / 1");
  await p.click("#redo");
  await atPage("2 / 3");
  await p.click("#prev");
  await atPage("1 / 3");
  assert.equal(await shapes.count(), 2);
  await shapes.last().click();
  await p.click("#edit");
  await p.fill("#value", "Duplicate");
  await p.click("#form .primary");
  await p.waitForSelector("#writing", { state: "hidden" });
  await p.click("#save");
  await p.fill("#projectName", "Arranged");
  await p.click("#saveForm .primary");
  await p.waitForSelector("#saveDialog", { state: "hidden" });
  await p.click("#returnHome");
  await p.locator("#drafts button").filter({ hasText: "Arranged" }).click();
  await atPage("1 / 3");
  const downloadPages = p.waitForEvent("download");
  await p.click("#download");
  const exported = await readFile(await (await downloadPages).path());
  const arranged = await PDFDocument.load(exported);
  assert.deepEqual(
    arranged
      .getPages()
      .map((page) => [
        page.getWidth(),
        page.getHeight(),
        page.getRotation().angle,
      ]),
    [
      [595, 842, 90],
      [595, 842, 0],
      [842, 595, 0],
    ],
  );
  const rendered = await getDocument({
    useSystemFonts: true,
    data: new Uint8Array(exported),
  }).promise;
  try {
    for (const [i, word] of ["Duplicate", "Original", ""].entries()) {
      const page = await rendered.getPage(i + 1);
      const strings = (await page.getTextContent()).items.map((t) => t.str);
      if (!word) assert.equal(strings.length, 0);
      else {
        assert(strings.includes(word));
        assert(strings.includes("Prepared for Taylor"));
      }
    }
  } finally {
    await rendered.destroy();
  }

  await p.setViewportSize({ width: 390, height: 844 });
  await p.tap("#pagesBtn");
  await p.locator("#grid canvas").nth(2).waitFor();
  await cards.first().locator(".deletePage").tap();
  await cards.first().locator(".deletePage").tap();
  assert(await cards.first().locator(".deletePage").isDisabled());
  await p.tap("#closePages");
  await atPage("1 / 1");
  assert.equal(await shapes.count(), 0);
  await p.tap("#add");
  await p.fill("#value", "New page");
  await p.tap("#form .primary");
  await p.waitForSelector(".item");
  const onlyBlank = p.waitForEvent("download");
  await p.tap("#download");
  const lastPDF = await PDFDocument.load(
    await readFile(await (await onlyBlank).path()),
  );
  assert.equal(lastPDF.getPageCount(), 1);
  assert.deepEqual(lastPDF.getPage(0).getSize(), { width: 842, height: 595 });

  await p.reload();
  await p.setViewportSize({ width: 1100, height: 850 });
  await p.click("#sample");
  await atPage("1 / 1");
  await p.click("#add");
  await p.fill("#value", "Keep this edit");
  await p.click("#form .primary");
  await p.waitForSelector(".item");
  await p.setInputFiles("#mergeFile", {
    name: "bad.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("invalid"),
  });
  await p.getByText(/Could not merge/).waitFor();
  await atPage("1 / 1");
  const incoming = await PDFDocument.create();
  incoming.addPage([420, 600]).drawText("Imported A");
  incoming.addPage([720, 410]).drawText("Imported B");
  const picker = p.waitForEvent("filechooser");
  await p.click("#merge");
  await (
    await picker
  ).setFiles({
    name: "incoming.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await incoming.save()),
  });
  await p.locator("#grid canvas").nth(2).waitFor();
  await p.click("#closePages");
  await atPage("2 / 3");
  await p.click("#undo");
  await atPage("1 / 1");
  await p.click("#redo");
  await atPage("1 / 3");
  await p.click("#pagesBtn");
  await p.locator("#grid canvas").nth(2).waitFor();
  await cards
    .last()
    .locator(".openPage")
    .dragTo(cards.first().locator(".openPage"));
  await p.click("#closePages");
  await atPage("2 / 3");
  await p.click("#save");
  await p.fill("#projectName", "Combined");
  await p.click("#saveForm .primary");
  await p.click("#returnHome");
  await p.locator("#drafts button").filter({ hasText: "Combined" }).click();
  await atPage("2 / 3");
  await p.waitForSelector(".item");
  const mergedDownload = p.waitForEvent("download");
  await p.click("#download");
  const mergedData = await readFile(await (await mergedDownload).path());
  const merged = await getDocument({
    data: new Uint8Array(mergedData),
    useSystemFonts: true,
  }).promise;
  try {
    assert.equal(merged.numPages, 3);
    for (const [i, expected] of [
      "Imported B",
      "Keep this edit",
      "Imported A",
    ].entries()) {
      const page = await merged.getPage(i + 1);
      assert.equal(page.view[2], [720, 595, 420][i]);
      assert(
        (await page.getTextContent()).items.some((t) => t.str === expected),
      );
    }
  } finally {
    await merged.destroy();
  }

  await p.click("#split");
  await p.fill("#splitRange", "0,4");
  assert(await p.isDisabled("#splitSave"));
  await p.fill("#splitRange", "3, 2-3");
  const extract = p.waitForEvent("download");
  await p.click("#splitSave");
  const subset = await getDocument({
    data: new Uint8Array(await readFile(await (await extract).path())),
    useSystemFonts: true,
  }).promise;
  assert.equal(subset.numPages, 2);
  for (const [i, label] of ["Keep this edit", "Imported A"].entries()) {
    const page = await subset.getPage(i + 1);
    assert((await page.getTextContent()).items.some((t) => t.str === label));
  }
  await subset.destroy();
  await p.keyboard.press("4");
  await p.selectOption("#splitMode", "zip");
  const zipDownload = p.waitForEvent("download");
  await p.click("#splitSave");
  const { unzipSync } = await import("fflate");
  const files = unzipSync(
    new Uint8Array(await readFile(await (await zipDownload).path())),
  );
  assert.equal(Object.keys(files).length, 3);
  for (const [i, w] of [720, 595, 420].entries()) {
    const part = await PDFDocument.load(files["page-" + (i + 1) + ".pdf"]);
    assert.equal(part.getPageCount(), 1);
    assert.equal(part.getPage(0).getWidth(), w);
  }
  await atPage("2 / 3");

  await p.reload();
  const photoDoc = await PDFDocument.create();
  const photoPage = photoDoc.addPage([600, 800]);
  const jpg = await photoDoc.embedJpg(
    await p.screenshot({ type: "jpeg", quality: 100 }),
  );
  photoPage.drawImage(jpg, { x: 40, y: 220, width: 400, height: 300 });
  photoPage.drawText("Photo test", { x: 40, y: 740, size: 20 });
  await p.setInputFiles("#pdf", {
    name: "photo.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await photoDoc.save()),
  });
  await p.click(".embedded");
  await p.click("#resize");
  await p.fill("#resizeWidth", "200");
  await p.click("#resizeForm .primary");
  await p.click("#add");
  assert.equal(await p.inputValue("#typeface"), "pdf");
  await p.selectOption("#typeface", "Montserrat");
  await p.fill("#value", "Portable");
  await p.click("#form .primary");
  await p.waitForSelector(".item");
  await p.click("#save");
  const portable = p.waitForEvent("download");
  await p.click("#portable");
  const project = await portable;
  assert.equal(project.suggestedFilename(), "photo.paperik");
  await p.reload();
  await p.setInputFiles("#pdf", {
    name: "photo.paperik",
    mimeType: "application/octet-stream",
    buffer: await readFile(await project.path()),
  });
  await p.click(".embedded");
  await p.click("#resize");
  assert.equal(await p.inputValue("#resizeWidth"), "200");
  await p.keyboard.press("Escape");
  await p.click(".item");
  await p.click("#edit");
  assert.equal(await p.inputValue("#typeface"), "Montserrat");
  await p.fill("#value", "Continued");
  await p.click("#form .primary");
  await p.click("#compress");
  for (const level of ["light", "medium", "high"]) {
    await p.selectOption("#quality", level);
    await p.waitForSelector("#compressed:enabled");
  }
  const lengthOf = async (id) =>
    Number((await p.textContent(id)).replace(/[^0-9]/g, ""));
  assert((await lengthOf("#afterSize")) < (await lengthOf("#beforeSize")));
  const compact = p.waitForEvent("download");
  await p.click("#compressed");
  const compactBytes = await readFile(await (await compact).path());
  assert.equal(compactBytes.length, await lengthOf("#afterSize"));
  const check = await getDocument({
    data: new Uint8Array(compactBytes),
    useSystemFonts: true,
  }).promise;
  const pg = await check.getPage(1);
  assert((await pg.getTextContent()).items.some((i) => i.str === "Continued"));
  const operations = await pg.getOperatorList();
  assert(operations.fnArray.includes(OPS.paintImageXObject));
  assert(
    operations.fnArray.some(
      (op, i) => op === OPS.transform && operations.argsArray[i][0] === 0.5,
    ),
  );
  await check.destroy();
  await p.click(".embedded");
  await transformSelected();
  await p.click("#edit");
  await p.waitForSelector("#cropFrame");
  await p.locator(".cropPoint.nw").hover();
  await p.mouse.down();
  const cropBox = await p.locator("#cropStage").boundingBox();
  await p.mouse.move(cropBox.x + 30, cropBox.y + 35);
  await p.mouse.up();
  await p.keyboard.press("Enter");
  await p.waitForSelector(".selected img");

  const rotatedDownload = p.waitForEvent("download");
  await p.click("#download");
  const rotatedFile = await getDocument({
    data: new Uint8Array(await readFile(await (await rotatedDownload).path())),
    useSystemFonts: true,
  }).promise;
  try {
    const ops = await (await rotatedFile.getPage(1)).getOperatorList();
    assert(
      ops.fnArray.some(
        (op, i) =>
          op === OPS.transform &&
          Math.abs(ops.argsArray[i][0]) < 0.0001 &&
          Math.abs(ops.argsArray[i][1] + 1) < 0.0001,
      ),
    );
  } finally {
    await rotatedFile.destroy();
  }

  await p.click("#background");
  assert(await p.isChecked("#clearBg"));
  await p.keyboard.press("Escape");
  await p.reload();
  await p.click("#sample");
  await atPage("1 / 1");
  await p
    .locator(".hit")
    .filter({ hasText: "Prepared for Alex Morgan" })
    .click();
  assert(await p.isVisible("#family"));
  await p.selectOption("#family", "Lato");
  await p.waitForSelector(".item.selected");
  await p.fill("#size", "23");
  await p.locator("#size").blur();
  await p.click("#add");
  await p.fill("#value", "Top layer");
  await p.click("#form .primary");
  await p.waitForSelector("#writing", { state: "hidden" });
  const orderText = () =>
    p.locator(".item:not(.nativeItem) .selectable").allTextContents();
  for (const [command, index] of [
    ["back", 0],
    ["up", 1],
    ["down", 0],
    ["front", 1],
    ["back", 0],
  ]) {
    await p.selectOption("#arrange", command);
    assert.equal((await orderText())[index], "Top layer");
  }
  await p.click("#lock");
  assert(await p.isDisabled("#remove"));
  const locked = p.locator(".item.locked");
  const pre = await locked.boundingBox();
  await locked.hover();
  await p.mouse.down();
  await p.mouse.move(pre.x + 140, pre.y + 80, { steps: 4 });
  await p.mouse.up();
  await p.keyboard.press("Delete");
  assert.equal((await locked.boundingBox()).x, pre.x);
  await p.click("#save");
  await p.fill("#projectName", "Locked layer test");
  await p.click("#saveForm .primary");
  await p.click("#returnHome");
  await p
    .locator("#drafts button")
    .filter({ hasText: "Locked layer test" })
    .click();
  await locked.waitFor();
  await p.click("#layers");
  await p.locator("#layerList button").filter({ hasText: "Top layer" }).click();
  await p.click("#lock");
  assert(await p.isEnabled("#remove"));
  const sampleInput = {
    name: "first.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await incoming.save()),
  };
  await p.setInputFiles("#imports", [
    sampleInput,
    { ...sampleInput, name: "second.pdf" },
  ]);
  await p.waitForSelector("#importGrid canvas");
  await p.locator("#importGrid button").nth(3).click();
  await p.click("#confirmImport");
  await atPage("2 / 2");
  const subsetEvent = p.waitForEvent("download");
  await p.click("#download");
  const pickedFile = await getDocument({
    data: new Uint8Array(await readFile(await (await subsetEvent).path())),
    useSystemFonts: true,
  }).promise;
  assert.equal(pickedFile.numPages, 2);
  const topText = (
    await (await pickedFile.getPage(1)).getTextContent()
  ).items.map((t) => t.str);
  assert(
    topText.includes("Top layer") &&
      topText.includes("Prepared for Alex Morgan"),
    JSON.stringify(topText),
  );
  assert(
    topText.indexOf("Top layer") < topText.indexOf("Prepared for Alex Morgan"),
  );
  const importedText = (
    await (await pickedFile.getPage(2)).getTextContent()
  ).items.map((t) => t.str);
  assert(importedText.includes("Imported B"));
  assert(!importedText.includes("Imported A"));
  await pickedFile.destroy();

  await p.click("#prev");
  await atPage("1 / 2");
  await p.click("#layers");
  const rows = p.locator(".layerRow");
  await rows.first().locator(".renameLayer").click();
  const nameInput = p.locator("#layerList input");
  await nameInput.fill("Headline");
  await nameInput.press("Enter");
  assert((await rows.first().textContent()).includes("Headline"));
  await rows
    .first()
    .locator(".layerGrip")
    .dragTo(rows.nth(1).locator(".layerGrip"));
  await p.waitForFunction(() =>
    document.querySelectorAll(".layerName")[1].textContent.includes("Headline"),
  );
  await rows.nth(1).locator(".visibility").click();
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".item:not(.nativeItem)").count(), 1);
  const visibleDownload = p.waitForEvent("download");
  await p.click("#download");
  const visiblePdf = await getDocument({
    data: new Uint8Array(await readFile(await (await visibleDownload).path())),
    useSystemFonts: true,
  }).promise;
  const visibleText = (
    await (await visiblePdf.getPage(1)).getTextContent()
  ).items.map((t) => t.str);
  assert(!visibleText.includes("Prepared for Alex Morgan"));
  assert(visibleText.includes("Top layer"));
  await visiblePdf.destroy();
  await p.click("#save");
  await p.fill("#projectName", "Layer visibility");
  await p.click("#saveForm .primary");
  await p.click("#returnHome");
  await p
    .locator("#drafts button")
    .filter({ hasText: "Layer visibility" })
    .click();
  await atPage("1 / 2");
  await p.click("#layers");
  assert.equal(
    await rows.nth(1).locator(".layerName").textContent(),
    "Headline",
  );
  assert.equal(
    await rows.nth(1).locator(".visibility").getAttribute("aria-label"),
    "Show layer",
  );
  await rows.nth(1).locator(".visibility").click();
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".item:not(.nativeItem)").count(), 2);
  await p.reload();
  const nested = await PDFDocument.create(),
    nestedPage = nested.addPage([450, 600]);
  nestedPage.drawText("Spellling mistake", { x: 50, y: 480, size: 17 });
  const outer = await PDFDocument.create();
  outer.addPage([450, 600]).drawPage(await outer.embedPage(nestedPage));
  await p.setInputFiles("#pdf", {
    name: "nested.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await outer.save()),
  });
  await p.locator(".hit").first().click();
  assert.equal(await p.inputValue("#value"), "Spellling mistake");
  await p.fill("#value", "Spelling mistake");
  await p.click("#form .primary");
  await p.waitForSelector(".item");
  const correctedDownload = p.waitForEvent("download");
  await p.click("#download");
  const corrected = await getDocument({
    data: new Uint8Array(
      await readFile(await (await correctedDownload).path()),
    ),
    useSystemFonts: true,
  }).promise;
  assert(
    (await (await corrected.getPage(1)).getTextContent()).items.some(
      (t) => t.str === "Spelling mistake",
    ),
  );
  await corrected.destroy();

  await p.reload();
  const latin = await PDFDocument.create();
  latin.addPage([440, 600]).drawText("Omego", { x: 50, y: 470, size: 16 });
  await p.setInputFiles("#pdf", {
    name: "latin.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await latin.save()),
  });
  await p.locator(".hit").first().click();
  await p.click("#edit");
  await p.fill("#value", "Omega \u03a9");
  await p.click("#form .primary");
  await p.waitForSelector("#writing", { state: "hidden" });
  const fallbackDownload = p.waitForEvent("download");
  await p.click("#download");
  const fallback = await getDocument({
    data: new Uint8Array(await readFile(await (await fallbackDownload).path())),
    useSystemFonts: true,
  }).promise;
  const words = (await (await fallback.getPage(1)).getTextContent()).items.map(
    (t) => t.str,
  );
  assert(
    words.includes("Omega \u03a9") && !words.includes("Omego"),
    JSON.stringify(words),
  );
  await fallback.destroy();

  await p.reload();
  const scan = await PDFDocument.create();
  for (const title of ["Project aggreement", "Delivery instructions"]) {
    const png = await p.evaluate((title) => {
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 1500;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 1200, 1500);
      ctx.fillStyle = "black";
      ctx.font = "56px Arial";
      ctx.fillText(title, 100, 200);
      ctx.font = "36px Arial";
      ctx.fillText("Prepared for Taylor Smith", 100, 320);
      ctx.fillText("Keep this line unchanged.", 100, 400);
      return canvas.toDataURL();
    }, title);
    const image = await scan.embedPng(png);
    scan
      .addPage([600, 750])
      .drawImage(image, { x: 0, y: 0, width: 600, height: 750 });
  }
  await p.setInputFiles("#pdf", {
    name: "scanned.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await scan.save()),
  });
  await atPage("1 / 2");
  assert.equal(await p.locator(".hit").count(), 0);
  await p.click("#ocr");
  await p.evaluate(() => {
    document.querySelector("#ocrStart").click();
    document.querySelector("#ocrCancel").click();
  });
  await p.waitForSelector("#ocrDialog", { state: "hidden" });
  assert.equal(await p.locator(".ocrLine").count(), 0);
  await p.click("#ocr");
  await p.click("#ocrStart");
  await p.waitForSelector(".ocrLine", { timeout: 60000 });
  await p.click("#next");
  await atPage("2 / 2");
  assert.equal(await p.locator(".ocrLine").count(), 0);
  await p.click("#prev");
  await atPage("1 / 2");
  await p.click("#undo");
  assert.equal(await p.locator(".ocrLine").count(), 0);
  await p.click("#ocr");
  await p.selectOption("#ocrScope", "all");
  await p.click("#ocrStart");
  await p.waitForSelector(".ocrLine", { timeout: 60000 });
  const recognized = p.locator(".ocrLine").filter({ hasText: "Project" });
  await recognized.click();
  assert.match(await p.inputValue("#value"), /Project/i);
  await p.fill("#value", "Project agreement");
  await p.click("#form .primary");
  await p.waitForSelector(".item.selected");
  await p.click("#undo");
  await recognized.waitFor();
  await p.click("#redo");
  await p.waitForSelector(".item.selected, .item");
  await p.click("#save");
  await p.fill("#projectName", "Scanned draft");
  await p.click("#saveForm .primary");
  await p.click("#returnHome");
  await p
    .locator("#drafts button")
    .filter({ hasText: "Scanned draft" })
    .click();
  await atPage("1 / 2");
  await p.click("#next");
  await atPage("2 / 2");
  await p.locator(".ocrLine").filter({ hasText: "Delivery" }).waitFor();
  const scanDownload = p.waitForEvent("download");
  await p.click("#download");
  const scannedData = await readFile(await (await scanDownload).path());
  const checkedScan = await getDocument({ data: new Uint8Array(scannedData) })
    .promise;
  assert.equal(checkedScan.numPages, 2);
  assert(
    (await (await checkedScan.getPage(1)).getTextContent()).items.some(
      (t) => t.str === "Project agreement",
    ),
  );
  await checkedScan.destroy();
  await p.reload();
  await p.setInputFiles("#pdf", {
    name: "result.pdf",
    mimeType: "application/pdf",
    buffer: scannedData,
  });
  await p.waitForSelector(".hit");
  await p.screenshot({ path: "ocr.local", type: "png" });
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
