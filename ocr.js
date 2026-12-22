import { createWorker, PSM } from "tesseract.js";
import { loadFace } from "./added.js";

export async function recognizePages(pages, signal, progress) {
  let worker;
  const results = [];
  const stop = () => worker?.terminate();
  const abort = new Promise((_, reject) =>
    signal.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    }),
  );
  let pageNo = 0;
  try {
    progress("Loading English recognition tools...", 0);
    const base = new URL("/ocr/", location.href).href;
    let rejectWorker;
    const fail = new Promise((_, reject) => {
      rejectWorker = reject;
    });
    const ready = createWorker("eng", 1, {
      workerPath: base + "worker.min.js",
      workerBlobURL: false,
      corePath: base + "tesseract-core-lstm.wasm.js",
      langPath: base,
      errorHandler: rejectWorker,
      logger: (m) => {
        if (m.status === "recognizing text" && !signal.aborted)
          progress(
            "Reading page " + pageNo + " of " + pages.length,
            (pageNo - 1 + m.progress) / pages.length,
          );
      },
    }).then((instance) => {
      worker = instance;
      if (signal.aborted) stop();
    });
    await Promise.race([ready, fail, abort]);
    signal.throwIfAborted();
    await Promise.race([
      worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO }),
      fail,
      abort,
    ]);
    await loadFace("Arimo");
    const measure = document.createElement("canvas").getContext("2d");
    measure.font = "100px Arimo";
    for (const { id, page, hits } of pages) {
      signal.throwIfAborted();
      pageNo++;
      progress(
        "Reading page " + pageNo + " of " + pages.length,
        (pageNo - 1) / pages.length,
      );
      const pdfPage = await page();
      const view = pdfPage.getViewport({ scale: 1 });
      const scale = Math.min(
        4,
        3200 / Math.max(view.width, view.height),
        Math.sqrt(8000000 / (view.width * view.height)),
      );
      const viewport = pdfPage.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await pdfPage.render({ canvas, viewport }).promise;
      signal.throwIfAborted();
      const { data } = await Promise.race([
        worker.recognize(canvas, {}, { blocks: true, text: true }),
        abort,
        fail,
      ]);
      const context = canvas.getContext("2d");
      for (const block of data.blocks || [])
        for (const paragraph of block.paragraphs)
          for (const line of paragraph.lines) {
            const text = line.text.trim();
            if (!text || line.confidence < 20) continue;
            const { x0, y0, x1, y1 } = line.bbox;
            const x = x0 / scale,
              y = y0 / scale,
              w = (x1 - x0) / scale,
              h = (y1 - y0) / scale;
            if (
              w < 1 ||
              h < 1 ||
              hits.some(
                (o) =>
                  o.text &&
                  Math.min(o.x + o.w, x + w) > Math.max(o.x, x) &&
                  Math.min(o.y + o.h, y + h) > Math.max(o.y, y),
              )
            )
              continue;
            const size = Math.max(
              h * 0.85,
              Math.min(h * 1.6, (100 * w) / measure.measureText(text).width),
            );
            const baseline = Math.min(
              h,
              Math.max(0.6 * h, ((line.baseline?.y0 || y1) - y0) / scale),
            );
            const cover = Array.from(
              context
                .getImageData(Math.max(0, x0 - 3), Math.max(0, y0 - 3), 1, 1)
                .data.slice(0, 3),
              (v) => v / 255,
            );
            results.push({
              id: id + "-ocr-" + crypto.randomUUID(),
              n: id,
              original: true,
              ocr: true,
              text,
              x,
              y,
              w,
              h,
              size,
              baseline,
              cover,
              choice: "Arimo",
              font: "Arimo",
              base: "Arial",
              weight: "",
              italic: "",
              ink:
                cover.reduce((a, b) => a + b, 0) < 1.5 ? "#ffffff" : "#111111",
            });
          }
      canvas.width = canvas.height = 1;
    }
    return results;
  } finally {
    stop();
  }
}
