import {
  PDFDocument,
  PDFRawStream,
  PDFName,
  decodePDFRawStream,
} from "pdf-lib";
const levels = { light: [2400, 0.9], medium: [1600, 0.73], high: [960, 0.48] };
export async function compressPDF(data, level) {
  const [limit, quality] = levels[level];
  const pdf = await PDFDocument.load(data.slice(), { updateMetadata: false });
  for (const [ref, obj] of pdf.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const get = (k) => obj.dict.lookup(PDFName.of(k));
    if (
      String(get("Subtype")) !== "/Image" ||
      String(get("ColorSpace")) !== "/DeviceRGB" ||
      get("BitsPerComponent")?.asNumber() !== 8 ||
      get("Decode") ||
      get("Mask") ||
      get("DecodeParms")
    )
      continue;
    const w = get("Width").asNumber(),
      h = get("Height").asNumber();
    if (w * h < 4096 || w * h > 40000000) continue;
    let bitmap;
    try {
      const scale = get("SMask") ? 1 : Math.min(1, limit / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext("2d");
      if (String(get("Filter")) === "/DCTDecode") {
        bitmap = await createImageBitmap(
          new Blob([obj.contents], { type: "image/jpeg" }),
          { imageOrientation: "none" },
        );
      } else {
        const rgb = decodePDFRawStream(obj).decode();
        if (rgb.length !== w * h * 3) continue;
        const image = new ImageData(w, h);
        for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) {
          image.data[j] = rgb[i];
          image.data[j + 1] = rgb[i + 1];
          image.data[j + 2] = rgb[i + 2];
          image.data[j + 3] = 255;
        }
        bitmap = await createImageBitmap(image);
      }
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (!blob || blob.size >= obj.contents.length) continue;
      const dict = obj.dict.clone();
      for (const [key, value] of Object.entries({
        Width: canvas.width,
        Height: canvas.height,
        Filter: "DCTDecode",
        Length: blob.size,
      }))
        dict.set(PDFName.of(key), pdf.context.obj(value));
      pdf.context.assign(
        ref,
        PDFRawStream.of(dict, new Uint8Array(await blob.arrayBuffer())),
      );
    } catch {
      /* Leave unsupported image encodings intact. */
    } finally {
      bitmap?.close();
    }
  }
  const output = await pdf.save({ useObjectStreams: true });
  return output.length < data.length ? output : data;
}
