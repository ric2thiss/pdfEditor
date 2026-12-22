import {
  PDFArray,
  PDFName,
  PDFObjectParser,
  PDFNumber,
  PDFString,
  PDFHexString,
  decodePDFRawStream,
} from "pdf-lib";
import { Util, OPS, AnnotationMode } from "pdfjs-dist/legacy/build/pdf.mjs";

// Read PDF operands with pdf-lib, leaving non-text operators byte-for-byte intact.
function streams(page) {
  const contents = page.node.Contents();
  return contents instanceof PDFArray
    ? contents.asArray()
    : contents
      ? [page.node.get(PDFName.of("Contents"))]
      : [];
}
export function imageHits(page, view, num) {
  const images = [];
  scan(page, images, view);
  return images.map((h, i) => ({
    ...h,
    n: num,
    id: num + "-image-" + i,
    embedded: true,
    original: true,
  }));
}
function scan(page, images, view) {
  let matrix = [1, 0, 0, 1, 0, 0];
  const transforms = [],
    args = [];
  const ctx = page.doc.context,
    runs = [];
  let resource;
  const resources = [];
  for (const [index, ref] of streams(page).entries()) {
    const data = decodePDFRawStream(ctx.lookup(ref)).decode();
    const parser = PDFObjectParser.forBytes(data, ctx),
      cursor = parser.bytes;
    let operand, start, previous;
    while (!cursor.done()) {
      parser.skipWhitespaceAndComments();
      if (cursor.done()) break;
      const pos = cursor.offset();
      const c = String.fromCharCode(cursor.peek());
      if (/[+\-.0-9/(<\[]/.test(c)) {
        previous = operand;
        start = pos;
        operand = parser.parseObject();
        if (images) args.push(operand);
      } else {
        let op = "";
        while (
          !cursor.done() &&
          !/[\x00\t\r\n\f ()<>\[\]{}/%]/.test(
            String.fromCharCode(cursor.peek()),
          )
        )
          op += String.fromCharCode(cursor.next());
        if (!op || op === "BI") throw Error("Unsupported content syntax");
        if (op === "q") resources.push(resource);
        if (op === "Q") resource = resources.pop();
        if (op === "Tf")
          resource = previous instanceof PDFName ? previous : undefined;
        if (["Tj", "TJ", "'", '"'].includes(op)) {
          const parts =
            operand instanceof PDFArray ? operand.asArray() : [operand];
          const raw = [];
          for (const part of parts) {
            if (part instanceof PDFNumber) continue;
            if (!(part instanceof PDFString || part instanceof PDFHexString))
              throw Error("Invalid text operand");
            for (const b of part.asBytes()) raw.push(b);
          }
          const prev = runs.at(-1);
          const adjacent =
            prev?.index === index &&
            data
              .subarray(prev.end, start)
              .every((b) => [0, 9, 10, 12, 13, 32].includes(b));
          runs.push({
            resource,
            adjacent,
            index,
            start,
            end: cursor.offset(),
            op,
            raw,
          });
        }
        if (images) {
          if (op === "q") transforms.push(matrix);
          if (op === "Q") matrix = transforms.pop() || matrix;
          if (op === "cm" && args.length === 6)
            matrix = Util.transform(
              matrix,
              args.map((v) => v.asNumber()),
            );
          if (op === "Do" && operand instanceof PDFName) {
            const obj = page.node
              .Resources()
              ?.lookup(PDFName.of("XObject"))
              ?.lookup(operand);
            if (obj?.dict?.get(PDFName.of("Subtype")) === PDFName.of("Image")) {
              const [a, b, c, d, e, f] = Util.transform(view.transform, matrix);
              if (
                (Math.abs(b) + Math.abs(c) < 0.01 ||
                  Math.abs(a) + Math.abs(d) < 0.01) &&
                Math.abs(a * d - b * c) > 1
              ) {
                images.push({
                  x: e + Math.min(0, a) + Math.min(0, c),
                  y: f + Math.min(0, b) + Math.min(0, d),
                  w: Math.abs(a) + Math.abs(c),
                  h: Math.abs(b) + Math.abs(d),
                  run: {
                    index,
                    start,
                    end: cursor.offset(),
                    name: operand.toString(),
                    matrix: [a, b, c, d, e, f],
                  },
                });
              }
            }
          }
          args.length = 0;
        }
        operand = null;
      }
      if (cursor.offset() <= pos) throw Error("Invalid PDF content");
    }
  }
  return runs;
}
const compact = (s) => s.normalize("NFKC").replace(/\s/g, "");
const hex = (v, len) =>
  Number(v)
    .toString(16)
    .padStart(len * 2, "0");
function mapFont(font, len) {
  const map = new Map();
  // A subset's Unicode table may map codes with no embedded outline.
  const subset = /^[A-Z]{6}\+/.test(font.name);
  for (const [code, u] of Object.entries(font.toUnicode?._map || {})) {
    if (typeof u !== "string" || +code >= 256 ** len || !u) continue;
    if (subset && font.toFontChar?.[code] === undefined) continue;
    if (!map.has(u)) map.set(u, hex(code, len));
  }
  return map;
}
export async function indexText(source, page, content) {
  const runs = scan(source);
  const list = await page.getOperatorList({
    annotationMode: AnnotationMode.DISABLE,
  });
  const stack = [],
    maps = new Map(),
    all = [];
  let state = { rise: 0, scale: 1 },
    depth = 0,
    i = 0,
    total = 0;
  for (const [j, op] of list.fnArray.entries()) {
    const args = list.argsArray[j];
    if (op === OPS.paintFormXObjectBegin) {
      depth++;
      stack.push({ ...state });
    }
    if (op === OPS.paintFormXObjectEnd) {
      depth--;
      state = stack.pop();
    }
    if (op === OPS.save) stack.push({ ...state });
    if (op === OPS.restore) state = stack.pop() || state;
    if (op === OPS.setFont) [state.name, state.size] = args;
    if (op === OPS.setTextRise) state.rise = args[0];
    if (op === OPS.setHScale) state.scale = args[0] / 100;
    if (op !== OPS.showText) continue;
    const glyphs = args[0].filter((g) => typeof g === "object" && g);
    const str = glyphs.map((g) => g.unicode).join("");
    const run = depth ? null : runs[i++];
    const begin = total;
    total += compact(str).length;
    if (!total || begin === total) continue;
    const entry = { begin, end: total, str, name: state.name };
    all.push(entry);
    if (!run || !["Tj", "TJ"].includes(run.op) || !state.size || !state.scale)
      continue;
    const font = page.commonObjs.get(state.name);
    const len = run.raw.length / glyphs.length;
    if (![1, 2].includes(len) || font.vertical || font.isType3Font) continue;
    const key = state.name + "/" + len;
    if (!maps.has(key)) maps.set(key, mapFont(font, len));
    const map = maps.get(key);
    let valid = true;
    for (const [k, g] of glyphs.entries()) {
      const code =
        len === 1 ? run.raw[k] : run.raw[k * 2] * 256 + run.raw[k * 2 + 1];
      if (code !== g.originalCharCode) {
        valid = false;
        break;
      }
      map.set(g.unicode, hex(code, len));
    }
    if (valid)
      entry.native = {
        ...state,
        run,
        len,
        map,
        label: font.name,
        parts: args[0],
      };
  }
  const result = new Map();
  result.fragments = new Map();
  if (i !== runs.length) return result;
  // Require exact alignment between extracted text and drawing instructions.
  let offset = 0,
    j = 0;
  for (const t of content.items) {
    if (!t.str) continue;
    const s = compact(t.str);
    if (!s) continue;
    const start = offset;
    offset += s.length;
    while (all[j]?.end <= start) j++;
    const group = [];
    for (let k = j; all[k]?.begin < offset; k++) group.push(all[k]);
    if (
      group[0]?.begin !== start ||
      group.at(-1)?.end !== offset ||
      group.some((g) => !g.native || g.name !== t.fontName)
    )
      continue;
    if (compact(group.map((g) => g.str).join("")) !== s) continue;
    // A line may span several separately positioned operators. Keep their
    // positions intact and remove only the matched operands on replacement.
    result.fragments.set(
      t,
      group.map((g) => g.native.run),
    );
    // Don't merge separately positioned or styled runs into a single replacement.
    const first = group[0].native;
    if (group.length === 1) result.set(t, first);
    else if (
      group.every(
        (g, k) =>
          g.native.map === first.map &&
          (!k ||
            (g.native.run.adjacent &&
              runs.indexOf(g.native.run) ===
                runs.indexOf(group[k - 1].native.run) + 1)),
      )
    ) {
      result.set(t, {
        ...first,
        run: { ...first.run, end: group.at(-1).native.run.end },
        parts: group.flatMap((g) => g.native.parts),
      });
    }
  }
  return result;
}
const decimal = (x) => String(+x.toFixed(5));
export function replacement(hit, edit) {
  const { map, parts, size, rise, len } = hit.native;
  const dx = ((edit.x - hit.x) * 1000) / hit.horizontal;
  const dy = ((hit.y - edit.y) * size) / hit.size;
  if (edit.deleted) return "[] TJ";
  if (/[\r\n]/.test(edit.text))
    throw Error("Edit one line at a time to keep the original layout.");
  let body = "";
  if (hit.text === edit.text)
    body = parts
      .map((g) =>
        typeof g === "number"
          ? decimal(g)
          : "<" + hex(g.originalCharCode, len) + ">",
      )
      .join(" ");
  else {
    const chars = Array.from(edit.text),
      old = Array.from(hit.text);
    const adjustments = new Map();
    let count = 0;
    for (const p of parts) {
      if (typeof p === "number")
        adjustments.set(count, (adjustments.get(count) || 0) + p);
      else count += Array.from(p.unicode).length;
    }
    for (const [k, c] of chars.entries()) {
      const code = map.get(c);
      if (!code)
        throw Error(
          "The original font cannot encode “" +
            c +
            "”. Choose another character.",
        );
      if (adjustments.has(k) && chars[k - 1] === old[k - 1] && c === old[k])
        body += " " + decimal(adjustments.get(k)) + " ";
      body += "<" + code + ">";
    }
  }
  body = body.replaceAll("><", "");
  const show =
    "[" +
    (dx ? decimal(-dx) + " " : "") +
    body +
    (dx ? " " + decimal(dx) : "") +
    "] TJ";
  return dy
    ? decimal(rise + dy) + " Ts " + show + " " + decimal(rise) + " Ts"
    : show;
}
function imagePlacement(h, o) {
  if (o.deleted) return "";
  const m = h.run.matrix,
    k = o.w / h.w,
    angle = ((o.rotation || 0) * Math.PI) / 180;
  const c = k * Math.cos(angle),
    s = k * Math.sin(angle);
  const x = h.x + h.w / 2,
    y = h.y + h.h / 2;
  const transform = [
    c,
    s,
    -s,
    c,
    o.x + o.w / 2 - c * x + s * y,
    o.y + o.h / 2 - s * x - c * y,
  ];
  const local = Util.transform(
    Util.inverseTransform(m),
    Util.transform(transform, m),
  );
  return "q " + local.map(decimal).join(" ") + " cm " + h.run.name + " Do Q";
}
export function rewrite(page, hits, edits) {
  const ctx = page.doc.context,
    refs = streams(page),
    changes = new Map();
  for (const o of edits) {
    const h = hits.find((h) => h.id === o.id);
    if (!h.embedded && !h.native) {
      for (const run of h.fragments || []) {
        if (!changes.has(run.index)) changes.set(run.index, []);
        changes.get(run.index).push({ ...run, value: "[] TJ" });
      }
      continue;
    }
    const run = h.embedded ? h.run : h.native.run;
    if (!changes.has(run.index)) changes.set(run.index, []);
    const value = h.embedded ? imagePlacement(h, o) : replacement(h, o);
    changes.get(run.index).push({ ...run, value });
  }
  for (const [index, list] of changes) {
    const ref = refs[index],
      stream = ctx.lookup(ref);
    const data = decodePDFRawStream(stream).decode();
    let pos = 0;
    const chunks = [];
    for (const { start, end, value } of list.sort(
      (a, b) => a.start - b.start,
    )) {
      chunks.push(
        data.subarray(pos, start),
        new TextEncoder().encode(" " + value + " "),
      );
      pos = end;
    }
    chunks.push(data.subarray(pos));
    const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.length;
    }
    const updated = ctx.flateStream(out);
    const shared = page.doc
      .getPages()
      .some((p) => p !== page && streams(p).includes(ref));
    if (shared || refs.indexOf(ref) !== refs.lastIndexOf(ref)) {
      refs[index] = ctx.register(updated);
      page.node.set(PDFName.of("Contents"), ctx.obj(refs));
    } else ctx.assign(ref, updated);
  }
}
