import { defineConfig } from "vite";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const resolve = createRequire(import.meta.url).resolve;
// Tesseract requests these filenames from its worker. Keep them same-origin
// and out of the initial bundle in development and production.
const assets = new Map([
  ["worker.min.js", "tesseract.js/dist/worker.min.js"],
  ["worker.min.js.LICENSE.txt", "tesseract.js/dist/worker.min.js.LICENSE.txt"],
  [
    "tesseract-core-lstm.wasm.js",
    "tesseract.js-core/tesseract-core-lstm.wasm.js",
  ],
  [
    "eng.traineddata.gz",
    "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  ],
]);
export default defineConfig({
  plugins: [
    {
      name: "local-ocr",
      configureServer(server) {
        server.middlewares.use("/ocr", (req, res, next) => {
          const file = req.url.split("?")[0].slice(1);
          if (!assets.has(file)) return next();
          res.setHeader(
            "Content-Type",
            file.endsWith(".js")
              ? "application/javascript"
              : "application/octet-stream",
          );
          res.end(readFileSync(resolve(assets.get(file))));
        });
      },
      generateBundle() {
        for (const [file, source] of assets)
          this.emitFile({
            type: "asset",
            fileName: "ocr/" + file,
            source: readFileSync(resolve(source)),
          });
      },
    },
  ],
});
