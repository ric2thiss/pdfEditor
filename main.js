import { handles, spin, contain } from "./transform.js";
import "./shortcuts.js";
import { editImage } from "./image.js";
import {
  PDFName,
  PDFNumber,
  rgb,
  rectangle,
  clip,
  endPath,
  pushGraphicsState,
  popGraphicsState,
} from "pdf-lib";
import { choices, loadFace, canReuse, textWriter } from "./added.js";
import { imageHits, indexText, replacement, rewrite } from "./native.js";
let source,
  revision = 0,
  previewKey;
import "@fontsource-variable/inter/index.css";
import "./style.css";
import {
  createIcons,
  Settings2,
  Mail,
  Download,
  Upload,
  FileText,
  ArrowUpRight,
  LockKeyhole,
  Undo2,
  Redo2,
  Type,
  Signature,
  Image as Picture,
  Trash2,
} from "lucide";
import * as reader from "pdfjs-dist/legacy/build/pdf.mjs";
import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { PDFDocument, degrees, StandardFonts } from "pdf-lib";
reader.GlobalWorkerOptions.workerSrc = worker;
createIcons({
  icons: {
    Settings2,
    Mail,
    Download,
    Upload,
    FileText,
    ArrowUpRight,
    LockKeyhole,
    Undo2,
    Redo2,
    Type,
    Signature,
    Image: Picture,
    Trash2,
  },
});
const $ = (id) => document.getElementById(id);
const click = (id, fn) => ($(id).onclick = fn);
let timer;
function toast(message) {
  clearTimeout(timer);
  $("notice").textContent = message;
  $("notice").hidden = false;
  timer = setTimeout(() => ($("notice").hidden = true), 4200);
}
const system = matchMedia("(prefers-color-scheme: dark)");
let mode = localStorage.mode || "auto",
  accent = localStorage.accent || "";
function theme() {
  const root = document.documentElement;
  root.classList.toggle(
    "dark",
    mode === "dark" || (mode === "auto" && system.matches),
  );
  root.style.setProperty("--accent", accent || "#85cec9");
  const [r, g, b] =
    accent
      .slice(1)
      .match(/../g)
      ?.map((v) => parseInt(v, 16)) || [];
  root.style.setProperty(
    "--contrast",
    !accent
      ? "#08393e"
      : r * 0.299 + g * 0.587 + b * 0.114 > 145
        ? "black"
        : "white",
  );
  $("mode").value = mode;
  $("accent").value = accent || "#85cec9";
  localStorage.mode = mode;
  localStorage.accent = accent;
}
theme();
system.onchange = theme;
click("settings", () => $("prefs").showModal());
$("mode").onchange = (e) => {
  mode = e.target.value;
  theme();
};
$("accent").oninput = (e) => {
  accent = e.target.value;
  theme();
};
click("reset", () => {
  accent = "";
  mode = "auto";
  theme();
});

import { organize } from "./organize.js";
let initialOrder = [];
// Stable page IDs keep edits attached when their displayed page numbers change.
const order = () => items.find((i) => i.order)?.order || initialOrder;
const entry = (id) => order().find((p) => p.id === id);
const pageIndex = () => order().findIndex((p) => p.id === n);
const angle = () => entry(n)?.angle || 0;
function localDelta(x, y) {
  switch (angle()) {
    case 90:
      return [y, -x];
    case 180:
      return [-x, -y];
    case 270:
      return [-y, x];
    default:
      return [x, y];
  }
}
let savedItems, projectId;
let bytes,
  doc,
  n = 1,
  scale = 1,
  ratio = 1,
  items = [],
  past = [],
  future = [],
  selected,
  pending,
  busy = false;
const pages = new Map(),
  workspace = $("workspace"),
  layer = $("layer");
const current = () => pages.get(n);
const families = [
  "Arial",
  "Times New Roman",
  "Courier New",
  "Georgia",
  "Verdana",
];
const surface = (w, h) =>
  Object.assign(document.createElement("canvas"), {
    width: Math.ceil(w),
    height: Math.ceil(h),
  });
const snapshotState = () => ({ items, bytes, source, doc });
function checkpoint() {
  past.push(snapshotState());
  future = [];
  items = items.slice();
}
function change(obj) {
  if (selecting) $("selectText").click();
  checkpoint();
  const index = items.findIndex((i) => i.id === obj.id);
  if (index < 0) items.push(obj);
  else items[index] = obj;
  selected = obj;
  paint();
}
function history(from, to) {
  if (!from.length || busy) return;
  const previous = order(),
    index = pageIndex();
  to.push(snapshotState());
  ({ items, bytes, source, doc } = from.pop());
  if (previous !== order()) {
    navigate(entry(n) ? n : order()[Math.min(index, order().length - 1)].id);
    return;
  }
  selected = null;
  layout(true);
  views.jump();
}
click("undo", () => history(past, future));
click("redo", () => history(future, past));
click("home", () => {
  if (
    !doc ||
    busy ||
    (items !== savedItems &&
      !confirm("Close this PDF? Unsaved edits will be lost."))
  )
    return;
  window.onbeforeunload = null;
  location.reload();
});
window.onbeforeunload = (e) => {
  if (items !== savedItems && doc) {
    e.preventDefault();
    e.returnValue = true;
  }
};
click("choose", () => $("pdf").click());
$("pdf").onchange = (e) => {
  openFile(e.target.files[0]);
  e.target.value = "";
};
window.ondragover = (e) => {
  e.preventDefault();
  $("drop").classList.add("hover");
};
window.ondragleave = () => $("drop").classList.remove("hover");
window.ondrop = (e) => {
  e.preventDefault();
  $("drop").classList.remove("hover");
  if (!doc) openFile(e.dataTransfer.files[0]);
};
click("sample", async () => {
  const pdf = await PDFDocument.create(),
    p = pdf.addPage([595, 842]);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  for (const [text, y, size] of [
    ["STUDIO   /   NORTH", 764, 14],
    ["Project agreement", 670, 36],
    ["Prepared for Alex Morgan", 622, 16],
    ["Scope of work", 534, 18],
    ["Design a visual identity and prepare a digital brand guide.", 499, 14],
    ["Delivery date", 421, 18],
    ["September 30, 2027", 386, 14],
    ["Approved by", 266, 18],
    ["Signature", 148, 12],
  ]) {
    p.drawText(text, {
      x: 60,
      y,
      size,
      font: [36, 18].includes(size)
        ? bold
        : await pdf.embedFont(StandardFonts.Helvetica),
    });
  }
  for (const y of [734, 172])
    p.drawLine({ start: { x: 60, y }, end: { x: 535, y }, thickness: 0.6 });
  openFile(new File([await pdf.save()], "Sample agreement.pdf"));
});
async function openFile(file, draft) {
  if (!file || busy) return;
  busy = true;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
    if (!draft && /\.paperik$/i.test(file.name)) {
      const length = new DataView(bytes.buffer).getUint32(0);
      const project = JSON.parse(
        new TextDecoder().decode(bytes.subarray(4, 4 + length)),
      );
      if (project.format !== "Paperik-1" || !Array.isArray(project.items))
        throw Error("Invalid project");
      for (const o of project.items) {
        if (
          o.native ||
          o.members ||
          (o.choice && o.choice !== "pdf" && !choices.includes(o.choice))
        )
          throw Error("Invalid item");
        for (const src of [o.source, o.src])
          if (src && !/^data:image\/png;base64,/.test(src))
            throw Error("Invalid image");
      }
      draft = project;
      bytes = bytes.slice(4 + length);
    }
    source = await PDFDocument.load(bytes.slice());
    doc = await reader.getDocument({
      data: bytes.slice(),
      fontExtraProperties: true,
      useSystemFonts: true,
      isEvalSupported: false,
    }).promise;
    $("filename").textContent = draft ? draft.name + ".pdf" : file.name;
    $("start").hidden = document.querySelector("footer").hidden = true;
    $("exports").hidden = $("editor").hidden = false;

    initialOrder = Array.from({ length: doc.numPages }, (_, i) => ({
      id: i + 1,
      src: i + 1,
      angle: 0,
    }));
    if (draft) {
      items = draft.items;
      await Promise.all(
        choices
          .filter((name) => draft.items.some((o) => o.choice === name))
          .map(loadFace),
      );
      for (const num of new Set(draft.items.map((o) => o.n).filter(Boolean)))
        await render(
          num,
          true,
          draft.items.some((o) => o.n === num && o.nativeId),
        );
      items = draft.items.map(({ nativeId, ...o }) => {
        if (!nativeId) return o;
        const hit = pages.get(o.n).hits.find((h) => h.id === nativeId);
        if (!hit?.native) throw Error("Unavailable font");
        return {
          ...o,
          native: hit.native,
          ...(!o.choice || o.choice === "pdf" ? { font: hit.font } : {}),
        };
      });
      projectId = draft.id;
    }
    await render(draft?.n || 1);
    savedItems = items;
    toast(
      current().hits.some((h) => h.text)
        ? "Click text to format it. Hold to edit or move."
        : "Scanned page? Choose OCR to recognize and edit printed text.",
    );
  } catch (error) {
    console.error(error);
    items = [];
    projectId = null;
    doc = null;
    pages.clear();
    $("start").hidden = document.querySelector("footer").hidden = false;
    $("exports").hidden = $("editor").hidden = true;
    $("filename").textContent = "";
    toast("Unable to open this PDF. Try an unlocked, valid PDF.");
  } finally {
    busy = false;
  }
}
async function render(num, indexOnly = false, needsFonts = false) {
  const descriptor = entry(num);
  let page;
  if (descriptor.src) page = await doc.getPage(descriptor.src);
  else {
    const blank = await PDFDocument.create();
    blank.addPage(descriptor.blank);
    const temp = await reader.getDocument({ data: await blank.save() }).promise;
    page = await temp.getPage(1);
    const view = page.getViewport({ scale: 1 });
    pages.set(num, { view, hits: [], common: null });
    await temp.destroy();
    if (indexOnly) return;
    const canvas = surface(1, 1);
    canvas.getContext("2d").fillStyle = "white";
    canvas.getContext("2d").fillRect(0, 0, canvas.width, canvas.height);
    return showPage(num, canvas);
  }
  const view = page.getViewport({ scale: 1 });
  const resolution = Math.min(
    2.5,
    Math.sqrt(10000000 / (view.width * view.height)),
  );
  const viewport = page.getViewport({ scale: resolution });
  const canvas = surface(viewport.width, viewport.height);
  if (!indexOnly || needsFonts) await page.render({ canvas, viewport }).promise;
  if (!pages.has(num)) {
    const content = await page.getTextContent(),
      hits = [];
    const mapping = await indexText(
      source.getPage(descriptor.src - 1),
      page,
      content,
    ).catch((e) => {
      console.warn(e);
      return new Map();
    });
    for (const t of content.items) {
      if (!t.str?.trim()) continue;
      const [a, b, c, d, x, y] = reader.Util.transform(
        view.transform,
        t.transform,
      );
      if (a <= 0 || Math.abs(b) > 0.1 || Math.abs(c) > 0.1) continue;
      const size = Math.abs(d),
        style = content.styles[t.fontName];
      if (!size || !t.width) continue;
      const f = page.commonObjs.has(t.fontName)
        ? page.commonObjs.get(t.fontName)
        : null;
      const name = f?.name || style.fontFamily;
      const base = /mono|courier/i.test(name + style.fontFamily)
        ? families[2]
        : /times|georgia/i.test(name) || style.fontFamily === "serif"
          ? families[1]
          : families[0];
      const face =
        f?.loadedName &&
        Array.from(document.fonts).some(
          (font) => font.family.replace(/"/g, "") === f.loadedName,
        )
          ? f.loadedName
          : null;
      const font = face ? '"' + face + '", ' + base : base;
      const weight = !face && /bold/i.test(name) ? "bold " : "";
      const italic = !face && /italic|oblique/i.test(name) ? "italic " : "";
      const top = y - size * (style.ascent || 0.8);
      hits.push({
        id: num + "-" + hits.length,
        n,
        text: t.str,
        native: mapping.get(t),
        fragments: mapping.get(t) ? undefined : mapping.fragments?.get(t),
        horizontal: a,
        x,
        y: top,
        w: t.width * view.scale,
        h: size,
        size,
        font,
        base,
        weight,
        italic,
        ink: "#111111",
        baseline: y - top,
      });
    }
    const counts = new Map();
    for (const h of hits)
      counts.set(
        h.font + "-" + h.size,
        (counts.get(h.font + "-" + h.size) || 0) + h.text.length,
      );
    const ranked = hits
      .slice()
      .sort(
        (a, b) =>
          counts.get(b.font + "-" + b.size) - counts.get(a.font + "-" + a.size),
      );
    const common = ranked.find((h) => h.native?.run.resource) || ranked[0];
    try {
      hits.push(...imageHits(source.getPage(descriptor.src - 1), view, num));
    } catch {
      /* Unsupported content streams remain visible. */
    }
    pages.set(num, { view, hits, common });
  }
  if (indexOnly) return;
  showPage(num, canvas);
}
import { parsePages, pageViews } from "./views.js";
let keepScroll = false;
function slotSize(p) {
  const paper = paperFor(p.id);
  if (paper) return paper;
  const page = p.src ? source.getPage(p.src - 1) : null;
  const view = pages.get(p.id)?.view;
  let w, h;
  if (view) {
    w = view.width;
    h = view.height;
  } else if (page) {
    const box = page.getCropBox(),
      unit =
        page.node.lookupMaybe(PDFName.of("UserUnit"), PDFNumber)?.asNumber() ||
        1;
    w = box.width * unit;
    h = box.height * unit;
    if (page.getRotation().angle % 180) [w, h] = [h, w];
  } else [w, h] = p.blank;
  return p.angle % 180 ? { w: h, h: w } : { w, h };
}
async function previewPage(p) {
  let temp;
  try {
    const edited = items.some((i) => i.n === p.id) || paperFor(p.id) || !p.src;
    if (edited)
      temp = await reader.getDocument({
        data: await buildPDF([p]),
        useSystemFonts: true,
        isEvalSupported: false,
      }).promise;
    const page = await (temp || doc).getPage(temp ? 1 : p.src);
    const rotation = (page.rotate + (temp ? 0 : p.angle)) % 360;
    const base = page.getViewport({ scale: 1, rotation });
    const viewport = page.getViewport({
      scale: Math.min(2, 1600 / Math.max(base.width, base.height)),
      rotation,
    });
    const canvas = surface(viewport.width, viewport.height);
    await page.render({ canvas, viewport }).promise;
    return canvas;
  } finally {
    await temp?.destroy();
  }
}
const views = pageViews({
  sequence: order,
  current: () => n,
  go: navigate,
  size: slotSize,
  preview: previewPage,
  locked: () => busy || !!document.querySelector("dialog[open]"),
});
function showPage(num, canvas) {
  n = num;
  selected = null;
  if (!views.continuous()) ratio = 1;
  previewKey = "";
  revision++;
  canvas.id = "paper";
  $("paper").replaceWith(canvas);
  $("number").textContent = pageIndex() + 1 + " / " + order().length;
  $("prev").disabled = pageIndex() === 0;
  $("next").disabled = pageIndex() === order().length - 1;
  layout();
  if (!keepScroll) views.jump();
}
async function navigate(num, preserve = false) {
  if (busy) return;
  keepScroll = preserve;
  stopDrawing();
  setMulti(false);
  busy = true;
  try {
    await render(num);
  } catch {
    toast("Unable to display this page.");
  } finally {
    keepScroll = false;
    busy = false;
  }
}
click("prev", () => views.step(-1));
click("next", () => views.step(1));
function layout(refresh = false) {
  if (!current()) return;
  const { view } = current();
  const { w, h } = dimensions();
  const anchor =
    views.continuous() &&
    $("frame").parentElement.classList.contains("pageSlot") &&
    !busy &&
    !refresh
      ? ($("frame").getBoundingClientRect().top -
          workspace.getBoundingClientRect().top) /
        $("frame").offsetHeight
      : null;
  const zoom = Math.min(1.35, (workspace.clientWidth - 32) / w) * ratio;
  const sideways = angle() % 180 !== 0;
  scale =
    zoom *
    Math.min((sideways ? h : w) / view.width, (sideways ? w : h) / view.height);
  $("page").style.transform = "rotate(" + angle() + "deg)";
  $("sheet").textContent =
    presetName(w, h) + " · " + inches(w) + " × " + inches(h) + " in ▾";
  Object.assign($("frame").style, {
    width: w * zoom + "px",
    height: h * zoom + "px",
  });
  $("page").style.left = (w * zoom - view.width * scale) / 2 + "px";
  $("page").style.top = (h * zoom - view.height * scale) / 2 + "px";
  Object.assign($("page").style, {
    width: view.width * scale + "px",
    height: view.height * scale + "px",
  });
  views.update(ratio, refresh === true);
  if (anchor !== null)
    workspace.scrollTop +=
      $("frame").getBoundingClientRect().top -
      workspace.getBoundingClientRect().top -
      anchor * $("frame").offsetHeight;
  $("zoom").textContent = ratio === 1 ? "Fit" : Math.round(ratio * 100) + "%";
  paint();
}
window.onresize = layout;
click("minus", () => {
  ratio = Math.max(0.5, ratio - 0.25);
  layout();
});
click("plus", () => {
  ratio = Math.min(5, ratio + 0.25);
  layout();
});
click("zoom", () => {
  ratio = 1;
  layout();
});
function textCanvas(obj) {
  const font = obj.italic + obj.weight + obj.size + "px " + obj.font;
  const lines = obj.text.split("\n");
  const measure = surface(1, 1).getContext("2d");
  measure.font = font;
  const width =
    Math.max(...lines.map((line) => measure.measureText(line).width), 1) +
    obj.size * 0.14;
  const height = obj.size * (obj.spacing ?? 1.25) * lines.length;
  const res = Math.min(4, 8000 / Math.max(width, height));
  const canvas = surface(width * res, height * res),
    ctx = canvas.getContext("2d");
  ctx.scale(res, res);
  ctx.font = font;
  ctx.fillStyle = obj.ink;
  lines.forEach((line, i) =>
    ctx.fillText(line, 0, obj.baseline + i * obj.size * (obj.spacing ?? 1.25)),
  );
  return { canvas, w: width, h: height };
}
function fit(obj) {
  if (obj.ocr && obj.original) return obj;
  if (obj.rotation && !obj.text) return contain(obj, pages.get(obj.n).view);
  if (obj.original)
    return {
      ...obj,
      w:
        obj.text === current().hits.find((h) => h.id === obj.id).text
          ? obj.w
          : textCanvas(obj).w,
    };
  const { width, height } = pages.get(obj.n).view;
  if (obj.text) {
    const { w, h } = textCanvas(obj);
    obj = { ...obj, w, h };
  }
  if (obj.w > width || obj.h > height) {
    const k = Math.min(width / obj.w, height / obj.h);
    obj = {
      ...obj,
      w: obj.w * k,
      h: obj.h * k,
      size: obj.size * k,
      baseline: obj.baseline * k,
    };
  }
  return {
    ...obj,
    x: Math.max(0, Math.min(width - obj.w, obj.x)),
    y: Math.max(0, Math.min(height - obj.h, obj.y)),
  };
}
function position(el, o) {
  Object.assign(el.style, {
    transform: o.rotation ? "rotate(" + o.rotation + "deg)" : "",
    left: o.x * scale + "px",
    top: o.y * scale + "px",
    width: o.w * scale + "px",
    height: o.h * scale + "px",
  });
}

let selecting = false;
click("selectText", () => {
  stopDrawing();
  setMulti(false);
  selecting = !selecting;
  selected = null;
  $("page").classList.toggle("selecting", selecting);
  $("selectText").textContent = selecting ? "Done" : "Select";
  $("selectText").setAttribute("aria-pressed", String(selecting));
  window.getSelection()?.removeAllRanges();
  paint();
});
const selectionMeasure = surface(1, 1).getContext("2d");
function textLayer(el, o) {
  const span = document.createElement("span");
  span.textContent = o.text;
  span.className = "selectable";
  const font = o.italic + o.weight + o.size * scale + "px " + o.font;
  selectionMeasure.font = font;
  const width = selectionMeasure.measureText(o.text).width;
  Object.assign(span.style, {
    font,
    lineHeight: o.text.includes("\n") ? String(o.spacing ?? 1.25) : "1",
    transform:
      width && !o.text.includes("\n")
        ? "scaleX(" + (o.w * scale) / width + ")"
        : "none",
  });
  el.append(span);
}
function attachHandles(el, o) {
  handles(el, o, {
    view: current().view,
    scale,
    localDelta,
    position,
    commit: change,
  });
}
function paint() {
  layer.replaceChildren();
  $("undo").disabled = !past.length;
  $("redo").disabled = !future.length;
  const local = items.filter((i) => i.n === n);
  function box(o, cls) {
    const el = document.createElement("div");
    el.className = cls;
    position(el, o);
    layer.append(el);
    return el;
  }
  function embeddedBox(o) {
    const el = box(o, "embedded");
    if (!selecting) {
      el.onclick = (e) => {
        if (e.target === el) {
          if ((multi || e.shiftKey) && !o.locked) {
            addOriginalToSelection(o);
            return;
          }
          selected = o;
          paint();
        }
      };
      if (selected?.id === o.id) {
        el.classList.add("selected");
        if (!o.locked) attachHandles(el, o);
      }
    }
  }
  for (const h of current().hits) {
    const modified = local.find((i) => i.id === h.id);
    if (modified) continue;
    if (h.embedded) {
      embeddedBox(h);
      continue;
    }
    const hit = box(h, "hit");
    if (selected?.id === h.id) hit.classList.add("selected");
    textLayer(hit, h);
    if (!selecting) bind(hit, h, true);
  }
  for (const o of local) {
    if (o.deleted || o.hidden) continue;
    if (o.embedded) {
      embeddedBox(o);
      continue;
    }
    const el = box(o, o.ocr && o.original ? "ocrLine hit" : "item");
    if (!o.original)
      el.append(
        o.text
          ? textCanvas(o).canvas
          : Object.assign(new Image(), { src: o.src }),
      );
    if (o.locked) el.classList.add("locked");
    if (o.original) el.classList.add("nativeItem");
    if (o.text) textLayer(el, o);
    if (!selecting) bind(el, o, !!o.ocr && o.original);
    el.dataset.id = o.id;
    if (members().includes(o)) {
      el.classList.add("selected");
      if (!o.locked && !o.text && members().length === 1) attachHandles(el, o);
    }
  }
  controls();
  refresh(local.filter((o) => o.original && (!o.ocr || o.hidden || o.deleted)));
}
function controls() {
  $("properties").hidden = !selected;
  if (!selected) return;
  const locked = members().some((o) => o.locked);
  $("lock").textContent = locked ? "Unlock" : "Lock";
  $("arrange").value = "";
  $("background").hidden = members().length !== 1 || !!selected.text || locked;
  for (const child of $("properties").children)
    child.disabled = locked && child.id !== "lock";
  for (const id of ["copy", "duplicate", "remove"])
    $(id).hidden = !!selected.embedded;
  $("edit").textContent = selected.text ? "Edit" : "Crop";
  const many = members().length > 1;
  $("group").hidden = !many;
  $("group").textContent = grouped() ? "Ungroup" : "Group";
  $("edit").hidden = many;
  $("resize").hidden = many || !!selected.text;
  if (many) {
    for (const id of ["family", "ink", "size"]) $(id).hidden = true;
    return;
  }
  for (const id of ["family", "ink"]) $(id).hidden = !selected.text;
  for (const id of ["family", "ink", "size"])
    $(id).hidden = !!selected.embedded || (!selected.text && id !== "size");
  $("resize").hidden = !!selected.text;
  $("size").min = selected.text ? 1 : 0.01;
  $("size").step = "any";
  $("size").max = selected.text ? 500 : Math.ceil(current().view.width);
  $("size").value = Math.round(selected.text ? selected.size : selected.w);
  if (selected.text) {
    $("family").replaceChildren(
      ...(canReuse(selected.native, selected.text)
        ? [new Option("PDF · " + selected.native.label, "pdf")]
        : []),
      ...choices.map((f) => new Option(f, f)),
    );
    $("family").value = selected.choice || "pdf";
    $("ink").value = selected.ink;
  }
}

async function refresh(edits) {
  const key = JSON.stringify(
    edits.map((o) => [
      o.id,
      o.x,
      o.y,
      o.w,
      o.rotation,
      o.text,
      o.deleted,
      o.hidden,
    ]),
  );
  if (key === previewKey || (!edits.length && !previewKey)) return;
  previewKey = key;
  const token = ++revision,
    num = entry(n).src,
    { view, hits } = current();
  let temp;
  try {
    let pdf = doc;
    if (edits.length) {
      const output = await PDFDocument.load(bytes.slice());
      rewritePage(output.getPage(num - 1), view, hits, edits);
      temp = await reader.getDocument({
        data: await output.save(),
        useSystemFonts: true,
        isEvalSupported: false,
      }).promise;
      pdf = temp;
    }
    if (token !== revision) return;
    const page = await pdf.getPage(num),
      viewport = page.getViewport({
        scale: Math.min(2.5, Math.sqrt(10000000 / (view.width * view.height))),
      });
    const canvas = surface(viewport.width, viewport.height);
    await page.render({ canvas, viewport }).promise;
    if (token === revision) {
      canvas.id = "paper";
      $("paper").replaceWith(canvas);
    }
  } catch (e) {
    console.error(e);
    if (token === revision) {
      previewKey = null;
      toast("Could not preview this change. Undo and try again.");
    }
  } finally {
    await temp?.destroy();
  }
}
function bind(el, o, existing) {
  el.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    if (o.locked) {
      selectMembers(peers(o));
      return;
    }
    const toggle = !existing && !o.original && (e.shiftKey || multi);
    const moving = existing ? [] : members().includes(o) ? members() : peers(o);
    if (moving.some((item) => item.locked)) {
      selectMembers(peers(o));
      return;
    }
    let movedItems;
    el.setPointerCapture(e.pointerId);
    const x = e.clientX,
      y = e.clientY;
    let ready = !existing,
      moved = false,
      cancel = false,
      target = o;
    const hold = setTimeout(
      () => {
        ready = true;
        el.classList.add("selected");
      },
      existing ? 420 : 0,
    );
    el.onpointermove = (ev) => {
      const [dx, dy] = localDelta(ev.clientX - x, ev.clientY - y);
      if (Math.hypot(dx, dy) < 5 && !moved) return;
      if (!ready) {
        cancel = true;
        clearTimeout(hold);
        return;
      }
      moved = true;
      if (moving.length > 1) {
        movedItems = offset(moving, dx / scale, dy / scale);
        for (const item of movedItems)
          position(
            layer.querySelector('[data-id="' + CSS.escape(item.id) + '"]'),
            item,
          );
        return;
      }
      target = fit({ ...o, x: o.x + dx / scale, y: o.y + dy / scale });
      if ((existing || o.original) && !el.querySelector("canvas"))
        el.append(textCanvas(o).canvas);
      position(el, target);
    };
    el.onpointercancel = () => {
      clearTimeout(hold);
      paint();
    };
    el.onpointerup = () => {
      clearTimeout(hold);
      if (
        (existing || o.original) &&
        !moved &&
        !cancel &&
        (multi || e.shiftKey)
      ) {
        addOriginalToSelection({ ...o, original: true });
        return;
      }
      if (toggle && !moved) {
        toggleMember(o);
        return;
      }
      if (existing && !o.native && !cancel && !moved) {
        write({ ...o, original: true });
        return;
      }
      if (existing && !ready && !cancel && o.native) {
        selected = { ...o, original: true };
        paint();
        return;
      }
      if (cancel || !ready) {
        toast("Hold text briefly, then release to edit or drag to move.");
        return;
      }
      if (existing && !o.native && moved) {
        paint();
        moveUnmapped(o, target);
        return;
      }
      const base = existing ? { ...o, original: true } : o;
      if (movedItems) {
        replaceMembers(movedItems);
        return;
      }
      if (moved) {
        change(fit({ ...base, x: target.x, y: target.y }));
      } else if (existing) {
        el.classList.remove("selected");
        write(base);
      } else {
        selectMembers(peers(o));
      }
    };
  };
}
layer.onpointerdown = (e) => {
  if (e.target === layer) {
    selected = null;
    paint();
  }
};
function center() {
  const rect = layer.getBoundingClientRect(),
    frame = workspace.getBoundingClientRect();
  const [dx, dy] = localDelta(
    frame.left + frame.width / 2 - rect.left - rect.width / 2,
    frame.top + frame.height / 2 - rect.top - rect.height / 2,
  );
  return {
    x: current().view.width / 2 + dx / scale,
    y: current().view.height / 2 + dy / scale,
  };
}
function write(o) {
  pending = o;
  $("format").hidden = false;
  $("typeface").replaceChildren(
    ...(o.native?.run.resource
      ? [new Option("PDF · " + o.native.label, "pdf")]
      : []),
    ...choices.map((f) => new Option(f, f)),
  );
  $("typeface").value =
    o.choice ||
    (o.native?.run.resource
      ? "pdf"
      : choices[Math.max(0, families.indexOf(o.base))]);
  $("points").value = o.size;
  $("points").disabled = false;
  $("spacing").value = o.spacing ?? 1.25;
  $("color").value = o.ink;
  $("warning").hidden = !o.original;
  if (o.original)
    $("warning").textContent = o.ocr
      ? "Check the recognized text before applying. The correction covers the scanned line."
      : o.native
        ? "Original font · " +
          o.native.label +
          " · " +
          o.size.toFixed(1) +
          " pt"
        : o.fragments
          ? "This line uses several text fragments. Your correction will use the selected font."
          : "Visual correction only. The old text will be covered and may still be searchable. Do not use this to redact information.";
  erase.hidden = !o.text;
  $("value").value = o.text;
  $("writing").querySelector("h2").textContent = o.text
    ? "Edit text"
    : "Add text";
  $("writing").showModal();
  $("value").focus();
  $("value").select();
}
click("add", () => {
  const h = current().common,
    size = h?.size || 16;
  write({
    ...h,
    ...center(),
    n,
    id: crypto.randomUUID(),
    size,
    baseline: h?.baseline || size * 0.82,
    text: "",
    font: h?.font || "Arial",
    base: h?.base || "Arial",
    weight: h?.weight || "",
    italic: h?.italic || "",
    ink: "#111111",
  });
});
$("form").onsubmit = async (e) => {
  e.preventDefault();
  if (!$("value").value.trim()) return;
  let o = { ...pending, text: $("value").value };
  let restyle =
    o.original &&
    ($("typeface").value !== "pdf" ||
      +$("points").value !== o.size ||
      $("color").value !== o.ink ||
      +$("spacing").value !== (o.spacing ?? 1.25));
  if (restyle) o = { ...o, original: false };
  if (!o.original) {
    const choice = $("typeface").value,
      size = +$("points").value,
      h = current().hits.find((h) => h.native === o.native) || current().common;
    o = {
      ...o,
      choice,
      size,
      baseline: (o.baseline * size) / o.size,
      ink: $("color").value,
      spacing: +$("spacing").value,
    };
    if (choice === "pdf")
      o = { ...o, font: h.font, italic: h.italic, weight: h.weight };
    else {
      try {
        await loadFace(choice);
      } catch {
        $("warning").hidden = false;
        $("warning").textContent = "Unable to load font.";
        return;
      }
      o = { ...o, font: choice, weight: "", italic: "" };
    }
  }
  if (o.original) {
    try {
      replacement(
        current().hits.find((h) => h.id === o.id),
        o,
      );
    } catch (e) {
      const choice = fallbackFont(o);
      try {
        const { default: fontkit } = await import("@pdf-lib/fontkit");
        const face = fontkit.create(await loadFace(choice));
        if (
          Array.from(o.text).some(
            (c) => c !== "\n" && !face.hasGlyphForCodePoint(c.codePointAt(0)),
          )
        )
          throw e;
      } catch {
        $("warning").textContent = e.message;
        return;
      }
      restyle = true;
      o = {
        ...o,
        original: false,
        choice,
        font: choice,
        italic: "",
        weight: "",
      };
      toast("Using " + choice + " for characters missing from the PDF font.");
    }
  }

  if (
    !o.original &&
    (!o.choice || o.choice === "pdf") &&
    !canReuse(o.native, o.text)
  ) {
    const choice = choices[Math.max(0, families.indexOf(o.base))];
    try {
      await loadFace(choice);
    } catch {
      $("warning").hidden = false;
      $("warning").textContent = "Unable to load the font. Try again.";
      return;
    }
    o = { ...o, choice, font: choice, weight: "", italic: "" };
    if (o.native)
      toast("Document font unavailable for this text. Using " + choice + ".");
  }
  if (!pending.text) {
    const { w, h } = textCanvas(o);
    o.x -= w / 2;
    o.y -= h / 2;
  }
  if (restyle) liftText(pending, o);
  else change(fit(o));
  $("writing").close();
};
click("edit", () => (selected.text ? write(selected) : openImage(selected)));
click("erase", () => {
  selected = pending;
  writing.close();
  remove.click();
});
click("remove", () => {
  const removeSet = members();
  checkpoint();
  items = items.filter((o) => !removeSet.some((v) => v.id === o.id));
  if (selected.original) items.push(suppressed(selected));
  selected = null;
  paint();
});
$("family").onchange = async (e) => {
  const target = selected;
  const choice = e.target.value,
    h =
      current().hits.find(
        (h) => h.id === selected.id || h.native === selected.native,
      ) || current().common;

  if (choice !== "pdf") {
    try {
      await loadFace(choice);
    } catch {
      toast("Could not load font.");
      controls();
      return;
    }
  }
  if (target !== selected || choice !== $("family").value) return;
  formatSelected({
    ...selected,
    choice,
    font: choice === "pdf" ? h?.font || "Arial" : choice,
    weight: choice === "pdf" ? h?.weight || "" : "",
    italic: choice === "pdf" ? h?.italic || "" : "",
  });
};
$("ink").onchange = (e) => formatSelected({ ...selected, ink: e.target.value });
$("size").onchange = (e) => {
  const v = Math.max(+e.target.min, Math.min(+e.target.max, +e.target.value));
  const o = selected;
  formatSelected(
    o.text
      ? { ...o, size: v, baseline: (o.baseline * v) / o.size }
      : { ...o, w: v, h: (o.h * v) / o.w },
  );
};
async function insert(src, width, onReady = change) {
  const im = new Image();
  im.src = src;
  await im.decode();
  const k = Math.min(1, 2200 / Math.max(im.width, im.height));
  const c = surface(im.width * k, im.height * k);
  c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
  const { x, y } = center(),
    h = (width * c.height) / c.width;
  return onReady(
    fit({
      src: c.toDataURL(),
      id: crypto.randomUUID(),
      n,
      x: x - width / 2,
      y: y - h / 2,
      w: width,
      h,
    }),
  );
}
click("picture", () => $("photo").click());
$("photo").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    await insert(url, 190, openImage);
  } catch {
    toast("Try a PNG or JPEG image.");
  } finally {
    URL.revokeObjectURL(url);
    e.target.value = "";
  }
};
const pad = $("pad"),
  pen = pad.getContext("2d");
let drawing = false,
  signed = false;
function clearPad() {
  pen.clearRect(0, 0, 900, 360);
  signed = false;
}
click("sign", () => {
  clearPad();
  $("signature").showModal();
});
click("clear", clearPad);
function point(e) {
  const r = pad.getBoundingClientRect();
  return [
    ((e.clientX - r.left) * 900) / r.width,
    ((e.clientY - r.top) * 360) / r.height,
  ];
}
pad.onpointerdown = (e) => {
  pad.setPointerCapture(e.pointerId);
  drawing = true;
  pen.beginPath();
  pen.lineWidth = 5;
  pen.lineCap = "round";
  pen.moveTo(...point(e));
};
pad.onpointermove = (e) => {
  if (drawing) {
    pen.lineTo(...point(e));
    pen.stroke();
    signed = true;
  }
};
pad.onpointerup = pad.onpointercancel = () => (drawing = false);
click("use", () => {
  if (signed) {
    $("signature").close();
    insert(pad.toDataURL(), 165);
  }
});
async function buildPDF(sequence = order()) {
  const structural =
    sequence.length !== doc.numPages || sequence.some((p, i) => p.id !== i + 1);
  const output = structural
    ? await PDFDocument.create()
    : await PDFDocument.load(bytes.slice());
  if (structural) {
    // Copy duplicate pages separately so resources and drawing streams stay independent.
    const originals = sequence.filter((p) => typeof p.id === "number");
    const copied = await output.copyPages(
      source,
      originals.map((p) => p.src - 1),
    );
    let index = 0;
    for (const p of sequence) {
      if (!p.src) output.addPage(p.blank);
      else if (typeof p.id === "number") output.addPage(copied[index++]);
      else output.addPage((await output.copyPages(source, [p.src - 1]))[0]);
    }
  }
  const writeText = textWriter(output);
  for (const [index, { id: num }] of sequence.entries()) {
    const local = items.filter((i) => i.n === num);
    if (!local.some((o) => !o.ocr || !o.original || o.deleted || o.hidden))
      continue;
    const { view, hits } = pages.get(num),
      page = output.getPage(index);
    function location(o) {
      const [dx, dy] = spin(-o.w / 2, o.h / 2, o.rotation);
      const [x, y] = view.convertToPdfPoint(
        o.x + o.w / 2 + dx,
        o.y + o.h / 2 + dy,
      );
      return {
        x,
        y,
        width: o.w / view.scale,
        height: o.h / view.scale,
        rotate: degrees(view.rotation - (o.rotation || 0)),
      };
    }

    rewritePage(
      page,
      view,
      hits,
      local.filter((i) => i.original),
    );
    for (const o of local.filter(
      (i) => !i.original && !i.deleted && !i.hidden,
    )) {
      if (o.text) await writeText(page, view, o);
      else page.drawImage(await output.embedPng(o.src), location(o));
    }
  }
  output.getPages().forEach((page, i) => {
    const { id, angle } = sequence[i];
    if (angle)
      page.setRotation(degrees((page.getRotation().angle + angle) % 360));
    const target = paperFor(id);
    if (target) resizePage(page, target);
  });
  return output.save();
}
async function exportFile(share) {
  if (busy) return;
  busy = true;
  try {
    const file = new File(
      [await buildPDF()],
      $("filename").textContent.replace(/\.pdf$/i, "") + "-edited.pdf",
      { type: "application/pdf" },
    );
    if (share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: file.name });
        return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }
    downloadFile(file);
    if (share) $("send").showModal();
    else toast("Edited PDF ready.");
  } catch (e) {
    console.error(e);
    toast(
      e instanceof RangeError
        ? e.message
        : "Export failed. Check whether the PDF is protected.",
    );
  } finally {
    busy = false;
  }
}
function downloadFile(file) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
click("download", () => exportFile(false));
click("mail", () => exportFile(true));
const presets = {
  "Short bond / Letter": [612, 792],
  "Long bond": [612, 936],
  Legal: [612, 1008],
  A4: [(210 * 72) / 25.4, (297 * 72) / 25.4],
  A3: [(297 * 72) / 25.4, (420 * 72) / 25.4],
  A5: [(148 * 72) / 25.4, (210 * 72) / 25.4],
};
const paperFor = (num) =>
  items.find((i) => i.sheet === num) || items.find((i) => i.sheet === "all");
const presetName = (w, h) =>
  Object.keys(presets).find(
    (key) =>
      Math.abs(presets[key][0] - w) < 1 && Math.abs(presets[key][1] - h) < 1,
  ) || "Custom";
const inches = (v) => +(v / 72).toFixed(4);
$("preset").replaceChildren(
  ...[...Object.keys(presets), "Custom"].map((k) => new Option(k, k)),
);
function dimensions() {
  const { width, height } = current().view;
  return (
    paperFor(n) ||
    (angle() % 180 ? { w: height, h: width } : { w: width, h: height })
  );
}
click("sheet", () => {
  const { w, h } = dimensions();
  $("dimensions").textContent = "Current page · " + $("sheet").textContent;
  $("preset").value = presetName(w, h);
  $("pw").value = inches(w);
  $("ph").value = inches(h);
  $("paperDialog").showModal();
});
$("preset").onchange = () => {
  const pair = presets[$("preset").value];
  if (pair) {
    $("pw").value = inches(pair[0]);
    $("ph").value = inches(pair[1]);
  }
};
$("pw").oninput = $("ph").oninput = () => {
  $("preset").value = "Custom";
};
$("paperForm").onsubmit = (e) => {
  e.preventDefault();
  const sheet = $("scope").value === "all" ? "all" : n;
  const [w, h] = presets[$("preset").value] || [
    +$("pw").value * 72,
    +$("ph").value * 72,
  ];
  checkpoint();
  items = items.filter(
    (i) => !i.sheet || (sheet !== "all" && i.sheet !== sheet),
  );
  items.push({ sheet, w, h });
  $("paperDialog").close();
  layout(true);
  views.jump();
};

function resizePage(page, target) {
  let { w, h } = target;
  if (page.getRotation().angle % 180) [w, h] = [h, w];
  const unit =
    page.node.lookupMaybe(PDFName.of("UserUnit"), PDFNumber)?.asNumber() || 1;
  w /= unit;
  h /= unit;
  const { x, y, width, height } = page.getCropBox();
  const k = Math.min(w / width, h / height);
  // Keep annotations in the same coordinate system as the scaled content.
  page.scaleContent(k, k);
  page.scaleAnnotations(k, k);
  // Keep content outside the original crop from appearing in the new margins.
  const context = page.doc.context;
  const stream = (ops) => context.register(context.contentStream(ops));
  page.node.wrapContentStreams(
    stream([
      pushGraphicsState(),
      rectangle(x * k, y * k, width * k, height * k),
      clip(),
      endPath(),
    ]),
    stream([popGraphicsState()]),
  );
  const left = x * k - (w - width * k) / 2,
    bottom = y * k - (h - height * k) / 2;
  page.setMediaBox(left, bottom, w, h);
  page.setCropBox(left, bottom, w, h);
}

async function openImage(o, background = false, lift = false) {
  const { width, height } = current().view;
  if (!o.embedded)
    return editImage(
      {
        ...o,
        clearBg: background || o.clearBg,
        maxWidth: width,
        maxHeight: height,
      },
      (result) => change(fit(result)),
    );
  // Render just this XObject, without overlapping text or the page background.
  const hit = current().hits.find((h) => h.id === o.id);
  const num = n;
  let temp;
  try {
    const isolated = await PDFDocument.create();
    const [copy] = await isolated.copyPages(source, [entry(n).src - 1]);
    const page = isolated.addPage([hit.w, hit.h]);
    page.node.set(PDFName.of("Resources"), copy.node.Resources());
    const [a, b, c, d, e, f] = hit.run.matrix;
    const matrix = [a, -b, c, -d, e - hit.x, hit.h - f + hit.y];
    const stream = isolated.context.flateStream(
      "q " + matrix.join(" ") + " cm " + hit.run.name + " Do Q",
    );
    page.node.set(PDFName.of("Contents"), isolated.context.register(stream));
    temp = await reader.getDocument({ data: await isolated.save() }).promise;
    const imagePage = await temp.getPage(1);
    const viewport = imagePage.getViewport({
      scale: Math.min(4, 2200 / Math.max(hit.w, hit.h)),
    });
    const canvas = surface(viewport.width, viewport.height);
    await imagePage.render({ canvas, viewport, background: "rgba(0,0,0,0)" })
      .promise;
    if (num !== n) return;
    const image = {
      id: crypto.randomUUID(),
      n,
      x: o.x,
      y: o.y,
      w: o.w,
      h: o.h,
      rotation: o.rotation,
      src: canvas.toDataURL(),
      clearBg: background,
      maxWidth: width,
      maxHeight: height,
    };
    if (lift) return image;
    await editImage(image, (result) => {
      checkpoint();
      selected = fit(result);
      items = items
        .filter((i) => i.id !== o.id)
        .concat({ ...o, deleted: true }, selected);
      paint();
    });
  } catch {
    toast("Could not open this embedded image for cropping.");
  } finally {
    await temp?.destroy();
  }
}

let multi = false,
  clipboard = [];
const members = () => selected?.members || (selected ? [selected] : []);
const peers = (o) =>
  o.group ? items.filter((i) => i.group === o.group && !i.hidden) : [o];
const grouped = () =>
  !!selected?.group && members().every((i) => i.group === selected.group);
function selectMembers(list) {
  selected = list.length > 1 ? { ...list[0], members: list } : list[0];
  paint();
}
async function addOriginalToSelection(o) {
  const before = items;
  try {
    const copy = await editableOverlay(o);
    if (!copy || before !== items || n !== o.n) return;
    const old = members().filter((i) => !i.original);
    checkpoint();
    items = items.filter((i) => i.id !== o.id).concat(suppressed(o), copy);
    selectMembers([...old, copy]);
  } catch {
    toast("Could not add this element to the selection.");
  }
}
function toggleMember(o) {
  const batch = peers(o),
    old = members().filter((i) => !i.original);
  selectMembers(
    old.includes(o) ? old.filter((i) => !batch.includes(i)) : old.concat(batch),
  );
}
function replaceMembers(list) {
  checkpoint();
  const byId = new Map(list.map((i) => [i.id, i]));
  items = items.map((i) => byId.get(i.id) || i);
  selectMembers(list);
}
function offset(list, dx, dy) {
  const { width, height } = current().view;
  for (const i of list) {
    dx = Math.max(-i.x, Math.min(dx, width - i.x - i.w));
    dy = Math.max(-i.y, Math.min(dy, height - i.y - i.h));
  }
  return list.map((i) => ({ ...i, x: i.x + dx, y: i.y + dy }));
}
function setMulti(value) {
  multi = value;
  $("multi").setAttribute("aria-pressed", String(value));
}
click("multi", () => {
  stopDrawing();
  if (selecting) $("selectText").click();
  setMulti(!multi);
  if (multi && selected?.original && !selected.locked)
    addOriginalToSelection(selected);
  if (multi) toast("Tap to select, then drag the selection or choose Group.");
});
function groupSelection(ungroup) {
  if (members().length < 2 || members().some((o) => o.locked)) return;
  const group = ungroup ? undefined : crypto.randomUUID();
  setMulti(false);
  replaceMembers(members().map((i) => ({ ...i, group })));
}
click("group", () => groupSelection(grouped()));
function copyElements() {
  if (!selected) return;
  copiedText = "";
  clipboard = members().slice();
  $("paste").disabled = false;
  const text = clipboard
    .filter((i) => i.text)
    .map((i) => i.text)
    .join("\n");
  if (text) navigator.clipboard?.writeText(text).catch(() => {});
  toast("Copied. Paste on this page or another page.");
}
async function pasteElements(list) {
  if (!list.length) return;
  const num = n,
    groups = new Map(),
    copies = [];
  for (const o of list) {
    if (o.group && !groups.has(o.group))
      groups.set(o.group, crypto.randomUUID());
    let copy = {
      ...o,
      n: num,
      id: crypto.randomUUID(),
      original: false,
      group: groups.get(o.group),
    };
    if (o.text && o.n !== num) {
      copy.native = null;
      if (!o.choice || o.choice === "pdf") {
        const choice = choices[Math.max(0, families.indexOf(o.base))];
        try {
          await loadFace(choice);
        } catch {
          toast("Unable to load font.");
          return;
        }
        copy = { ...copy, font: choice, choice, italic: "", weight: "" };
      }
    }
    if (n !== num) return;
    copies.push(fit(copy));
  }
  if (selecting) $("selectText").click();
  const result = offset(copies, 16, 16);
  checkpoint();
  items.push(...result);
  selectMembers(result);
}
click("copy", copyElements);
let copiedText = "";
document.addEventListener("copy", () => {
  const selection = window.getSelection();
  if (
    selecting &&
    selection.toString() &&
    layer.contains(selection.anchorNode)
  ) {
    copiedText = selection.toString();
    $("paste").disabled = false;
  }
});
click("paste", () => {
  if (copiedText) {
    if (selecting) $("selectText").click();
    $("add").click();
    $("value").value = copiedText;
    return;
  }
  pasteElements(clipboard);
});
click("duplicate", () => pasteElements(members()));
window.addEventListener("keydown", (e) => {
  if (
    !current() ||
    document.querySelector("dialog[open]") ||
    e.target.matches("input,textarea,select") ||
    e.altKey
  )
    return;
  const key = e.key.toLowerCase(),
    mod = e.ctrlKey || e.metaKey;
  if (!mod && key === "escape") {
    setMulti(false);
    stopDrawing();
    selected = null;
    paint();
    return;
  }
  if (
    (selected?.embedded || members().some((o) => o.locked)) &&
    ["c", "d", "delete", "backspace"].includes(key)
  )
    return;

  if (!mod && selected && ["delete", "backspace"].includes(key)) {
    e.preventDefault();
    $("remove").click();
    return;
  }
  if (!mod) return;
  if (key === "c" && (!selected || window.getSelection()?.toString())) return;
  const action = {
    "+": "plus",
    "=": "plus",
    "-": "minus",
    0: "zoom",
    s: "save",
    c: "copy",
    v: "paste",
    d: "duplicate",
    z: e.shiftKey ? "redo" : "undo",
    y: "redo",
  }[key];
  if (key === "g" && members().length > 1) {
    e.preventDefault();
    groupSelection(e.shiftKey);
    return;
  }
  if (!action || (["copy", "duplicate"].includes(action) && !selected)) return;
  e.preventDefault();
  $(action).click();
});
workspace.addEventListener(
  "wheel",
  (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    $(e.deltaY < 0 ? "plus" : "minus").click();
  },
  { passive: false },
);

click("pagesBtn", async () => {
  if (busy) return;
  stopDrawing();
  const result = await organize(
    order(),
    n,
    async () =>
      reader.getDocument({
        data: items.length ? await buildPDF() : bytes.slice(),
        useSystemFonts: true,
        isEvalSupported: false,
      }).promise,
  );
  if (!result) return;
  const { list, active, changed } = result;
  if (changed) {
    const next = [];
    for (const p of list) {
      const { id, from, angle } = p;
      const cached = pages.get(from);
      const groups = new Map();
      if (id !== from && cached) {
        const remap = (h) => ({
          ...h,
          id: id + h.id.slice(String(from).length),
          n: id,
        });
        pages.set(id, {
          ...cached,
          hits: cached.hits.map(remap),
          common: cached.common && remap(cached.common),
        });
      }
      for (const o of items.filter((o) => o.n === from)) {
        if (id === from) {
          next.push(o);
          continue;
        }
        if (o.group && !groups.has(o.group))
          groups.set(o.group, crypto.randomUUID());
        next.push({
          ...o,
          n: id,
          id: o.original
            ? id + o.id.slice(String(from).length)
            : crypto.randomUUID(),
          group: groups.get(o.group),
        });
      }
      const size = entry(from) && paperFor(from);
      if (size) {
        const swap = (angle - (entry(from)?.angle || 0)) % 180;
        next.push({
          sheet: id,
          w: swap ? size.h : size.w,
          h: swap ? size.w : size.h,
        });
      }
    }
    checkpoint();
    items = [
      {
        order: list.map(({ id, src, angle, blank }) => ({
          id,
          src,
          angle,
          blank,
        })),
      },
      ...next,
    ];
  }
  if (changed || active !== n) await navigate(active);
});
import { drawingBoard } from "./drawing.js";
const stopDrawing = drawingBoard(
  $,
  () => current().view,
  localDelta,
  (shape) => {
    change({ ...shape, shape: $("tool").value, id: crypto.randomUUID(), n });
    selected = null;
    paint();
  },
  () => {
    if (selecting) $("selectText").click();
    selected = null;
    setMulti(false);
    paint();
  },
);
import { listDrafts, saveDraft, getDraft, deleteDraft } from "./drafts.js";
click("returnHome", () => $("home").click());

import { pickPages } from "./import-pages.js";
click("importPages", () => {
  if (!busy) $("imports").click();
});
$("imports").onchange = async (e) => {
  const files = Array.from(e.target.files);
  e.target.value = "";
  if (!files.length || busy) return;
  const chosen = await pickPages(files, pageIndex() + 1);
  if (chosen.size) await appendPages(chosen, true);
};
click("merge", () => {
  if (!busy) $("mergeFile").click();
});
$("mergeFile").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file || busy || !doc) return;
  await appendPages(new Map([[file, null]]), false);
};
async function appendPages(inputs, insert) {
  busy = true;
  const editor = $("editor");
  editor.inert = true;
  toast("Merging PDF...");
  let pendingDoc, first;
  try {
    // Append pristine source pages. The separate edit layer remains editable.
    const combined = await PDFDocument.load(bytes.slice());
    first = combined.getPageCount() + 1;
    const added = [];
    for (const [file, indices] of inputs) {
      const upload = await PDFDocument.load(
        file instanceof File ? await file.arrayBuffer() : file,
      );
      if (!upload.getPageCount()) throw Error("Empty PDF");
      for (const page of await combined.copyPages(
        upload,
        indices || upload.getPageIndices(),
      )) {
        combined.addPage(page);
        added.push(page);
      }
    }
    const data = await combined.save();
    const nextSource = await PDFDocument.load(data.slice());
    pendingDoc = await reader.getDocument({
      data: data.slice(),
      fontExtraProperties: true,
      useSystemFonts: true,
      isEvalSupported: false,
    }).promise;
    await pendingDoc.getPage(first);
    const imported = added.map((_, i) => ({
      id: first + i,
      src: first + i,
      angle: 0,
    }));
    const list = order().slice();
    list.splice(insert ? pageIndex() + 1 : list.length, 0, ...imported);
    checkpoint();
    // A new merge after Undo may reuse page numbers from the discarded redo branch.
    for (const p of imported) pages.delete(p.id);
    const globalSize = items.find((i) => i.sheet === "all");
    if (globalSize) {
      for (const p of order())
        if (!items.some((i) => i.sheet === p.id))
          items.push({ ...globalSize, sheet: p.id });
    }
    items = items.filter((i) => !i.order && i.sheet !== "all");
    items.push({ order: list });
    bytes = data;
    source = nextSource;
    doc = pendingDoc;
    pendingDoc = null;
    $("notice").hidden = true;
  } catch {
    await pendingDoc?.destroy();
    toast("Could not merge this file. Choose a valid, unlocked PDF.");
    return;
  } finally {
    busy = false;
    editor.inert = false;
  }
  await navigate(first);
  if (!insert) $("pagesBtn").click();
  else toast("Selected pages inserted.");
}
click("insertPage", () => {
  if (!current() || busy) return;
  const { w, h } = dimensions(),
    id = crypto.randomUUID(),
    list = order().slice();
  list.splice(pageIndex() + 1, 0, { id, blank: [w, h], angle: 0 });
  checkpoint();
  items = items.filter((i) => !i.order);
  items.push({ order: list });
  if (paperFor(id)) items.push({ sheet: id, w, h });
  navigate(id);
});
click("save", () => {
  if (busy) return;
  $("projectName").value = $("filename").textContent.replace(/\.pdf$/i, "");
  $("saveError").textContent = "";
  $("saveDialog").showModal();
  $("projectName").select();
});
$("saveForm").onsubmit = async (e) => {
  e.preventDefault();
  if (busy) return;
  const name = $("projectName")
    .value.trim()
    .replace(/\.pdf$/i, "");
  if (!name) {
    $("saveError").textContent = "Enter a project name.";
    return;
  }
  busy = true;
  const id = projectId || crypto.randomUUID(),
    snapshot = items;
  try {
    // PDF.js fonts and PDF object references must be rebuilt from the source PDF.
    const stored = snapshot.map(({ native, ...o }) => {
      const nativeId = native
        ? pages.get(o.n).hits.find((h) => h.native === native)?.id
        : null;
      return { ...o, nativeId };
    });
    if (e.submitter?.id === "portable") {
      const meta = new TextEncoder().encode(
        JSON.stringify({ format: "Paperik-1", name, n, items: stored }),
      );
      const header = new ArrayBuffer(4);
      new DataView(header).setUint32(0, meta.length);
      downloadFile(
        new File([header, meta, bytes], name + ".paperik", {
          type: "application/octet-stream",
        }),
      );
      savedItems = snapshot;
      $("saveDialog").close();
      toast("Editable Paperik copy ready.");
      return;
    }
    await saveDraft({ id, name, bytes, n, items: stored });
    projectId = id;
    savedItems = snapshot;
    $("filename").textContent = name + ".pdf";
    $("saveDialog").close();
    toast("Saved on this device. Reopen from Home.");
  } catch {
    $("saveError").textContent =
      "Could not save locally. Check browser storage or download a PDF.";
  } finally {
    busy = false;
  }
};
async function showDrafts() {
  try {
    const drafts = await listDrafts();
    $("library").hidden = !drafts.length;
    $("drafts").replaceChildren();
    for (const { name, id, updated } of drafts.sort(
      (a, b) => b.updated - a.updated,
    )) {
      const row = document.createElement("div"),
        open = document.createElement("button"),
        remove = document.createElement("button");
      open.textContent = name;
      const date = document.createElement("small");
      date.textContent = new Date(updated).toLocaleString();
      open.append(date);
      open.onclick = async () => {
        try {
          const draft = await getDraft(id);
          await openFile(
            new File([draft.bytes], draft.name + ".pdf", {
              type: "application/pdf",
            }),
            draft,
          );
        } catch {
          toast("Could not open this local project.");
        }
      };
      remove.textContent = "Delete";
      remove.onclick = async () => {
        if (
          !confirm("Delete the saved project “" + name + "” from this device?")
        )
          return;
        try {
          await deleteDraft(id);
          await showDrafts();
        } catch {
          toast("Could not delete this project.");
        }
      };
      row.append(open, remove);
      $("drafts").append(row);
    }
  } catch {
    toast("Local project storage is unavailable in this browser.");
  }
}
showDrafts();

function splitSelection() {
  const ids = parsePages($("splitRange").value, order());
  $("splitInfo").textContent = ids
    ? ids.size + " of " + order().length + " pages selected"
    : "Enter page numbers from 1 to " +
      order().length +
      " or ascending ranges.";
  $("splitSave").disabled = !ids;
  return ids;
}
click("splitAll", () => {
  $("splitRange").value = "1-" + order().length;
  splitSelection();
});
click("splitCurrent", () => {
  $("splitRange").value = pageIndex() + 1;
  splitSelection();
});
click("split", () => {
  if (busy) return;
  const custom = views.customPages();
  if (custom) {
    const ids = new Set(custom.map((p) => p.id));
    $("splitRange").value = order()
      .flatMap((p, i) => (ids.has(p.id) ? [i + 1] : []))
      .join(", ");
    splitSelection();
  } else $("splitAll").click();
  $("splitMode").value = "pdf";
  $("splitDialog").showModal();
  $("splitRange").select();
});
$("splitRange").oninput = splitSelection;
click("splitCancel", () => $("splitDialog").close());
$("splitDialog").oncancel = (e) => {
  if (busy) e.preventDefault();
};
$("splitForm").onsubmit = async (e) => {
  e.preventDefault();
  if (busy) return;
  const ids = splitSelection();
  if (!ids) return;
  busy = true;
  $("splitForm").inert = true;
  $("splitInfo").textContent = "Preparing download...";
  try {
    const name = $("filename").textContent.replace(/\.pdf$/i, "");
    const sequence = order();
    if ($("splitMode").value === "zip") {
      const { zipSync } = await import("fflate");
      const files = {};
      for (const [i, page] of sequence.entries()) {
        if (!ids.has(page.id)) continue;
        $("splitInfo").textContent = "Preparing page " + (i + 1) + "...";
        files[
          "page-" +
            String(i + 1).padStart(String(sequence.length).length, "0") +
            ".pdf"
        ] = await buildPDF([page]);
      }
      downloadFile(
        new File([zipSync(files, { level: 0 })], name + "-pages.zip", {
          type: "application/zip",
        }),
      );
    } else {
      const data = await buildPDF(sequence.filter((p) => ids.has(p.id)));
      downloadFile(
        new File([data], name + "-selection.pdf", { type: "application/pdf" }),
      );
    }
    $("splitDialog").close();
    toast("Download ready.");
  } catch (error) {
    console.error(error);
    $("splitInfo").textContent =
      error instanceof RangeError
        ? error.message
        : "Could not export these pages. Try a smaller selection.";
  } finally {
    busy = false;
    $("splitForm").inert = false;
  }
};
import { compressPDF } from "./compress.js";
click("resize", () => resizeImage(selected));
function resizeImage(o) {
  const width = $("resizeWidth"),
    height = $("resizeHeight");
  const max = Math.min(
    current().view.width - o.x,
    ((current().view.height - o.y) * o.w) / o.h,
  );
  width.max = max;
  height.max = (max * o.h) / o.w;
  width.value = o.w;
  height.value = o.h;
  width.oninput = () => (height.value = (width.value * o.h) / o.w);
  height.oninput = () => (width.value = (height.value * o.w) / o.h);
  $("resizeForm").onsubmit = (e) => {
    e.preventDefault();
    const result = { ...o, w: +width.value, h: +height.value };
    if (o.embedded) {
      checkpoint();
      items = items.filter((i) => i.id !== o.id).concat(result);
      selected = null;
      paint();
    } else change(fit(result));
    $("resizeDialog").close();
  };
  $("resizeDialog").showModal();
}
let generation = 0,
  originalFile,
  compressedFile;
const sizeLabel = (length) => length.toLocaleString() + " bytes";
click("compress", () => {
  if (busy) return;
  originalFile = items.length ? buildPDF() : Promise.resolve(bytes);
  $("compressDialog").showModal();
  compareSizes();
});
$("quality").onchange = compareSizes;
$("compressDialog").onclose = () => {
  generation++;
  originalFile = compressedFile = null;
};
async function compareSizes() {
  const version = ++generation;
  $("compressed").disabled = true;
  $("saving").textContent = "Calculating sizes...";
  $("beforeSize").textContent = $("afterSize").textContent = "...";
  try {
    const input = await originalFile;
    if (version !== generation) return;
    $("beforeSize").textContent = sizeLabel(input.length);
    const result = await compressPDF(input, $("quality").value);
    if (version !== generation) return;
    compressedFile = result;
    $("afterSize").textContent = sizeLabel(result.length);
    $("saving").textContent =
      result.length < input.length
        ? ((1 - result.length / input.length) * 100).toFixed(1) + "% smaller"
        : "No size reduction at this level. Download keeps the original quality.";
    $("compressed").disabled = false;
  } catch {
    if (version === generation)
      $("saving").textContent = "Could not compress this PDF.";
  }
}
click("compressed", () => {
  downloadFile(
    new File(
      [compressedFile],
      $("filename").textContent.replace(/\.pdf$/i, "") + "-compressed.pdf",
      { type: "application/pdf" },
    ),
  );
  $("compressDialog").close();
});
function liftText(original, formatted) {
  checkpoint();
  selected = fit({ ...formatted, id: crypto.randomUUID(), original: false });
  items = items
    .filter((i) => i.id !== original.id)
    .concat(suppressed(original), selected);
  paint();
}
function formatSelected(next) {
  if (!selected.original) return change(fit(next));
  if (!next.choice && !canReuse(next.native, next.text)) {
    toast("Choose an available font first.");
    controls();
    return;
  }
  liftText(selected, next);
}
click("background", () => openImage(selected, true));
click("lock", () => {
  const locked = !members().some((o) => o.locked);
  if (selected.original) return change({ ...selected, locked });
  replaceMembers(members().map((o) => ({ ...o, locked })));
});
const overlays = () =>
  items.filter((o) => o.n === n && !o.original && !o.deleted);
import { layerRows } from "./layers.js";
click("layers", () => {
  renderLayers();
  $("layerDialog").showModal();
});
function renderLayers() {
  const list = $("layerList");
  const base = current()
    .hits.map(
      (h) => items.find((i) => i.id === h.id) || { ...h, original: true },
    )
    .filter((o) => !o.deleted);
  base.push(
    ...items.filter((o) => o.n === n && o.ocr && o.original && !o.deleted),
  );
  const stack = [...base, ...overlays()].reverse();
  layerRows(list, stack, {
    select(o) {
      $("layerDialog").close();
      if (selecting) $("selectText").click();
      stopDrawing();
      setMulti(false);
      if (o.original && !o.native && !o.embedded && !o.locked) write(o);
      else selectMembers(peers(o));
    },
    update(o, patch) {
      const updated = { ...o, ...patch };
      if (
        patch.hidden &&
        o.original &&
        !o.native &&
        !o.embedded &&
        !o.fragments
      )
        updated.cover = suppressionColor(o);
      checkpoint();
      const i = items.findIndex((v) => v.id === o.id);
      if (i < 0) items.push(updated);
      else items[i] = updated;
      selected = null;
      paint();
      renderLayers();
    },
    async reorder(from, to) {
      if (list.inert) return;
      list.inert = true;
      const snapshot = items;
      try {
        const row = stack[from];
        const next = stack.slice();
        next.splice(from, 1);
        next.splice(to, 0, row);
        // Promote only the original PDF elements needed above the new layer boundary.
        const count = Math.max(
          overlays().length,
          to + 1,
          next.findLastIndex((o) => !o.original) + 1,
        );
        const raised = next.slice(0, count);
        const originals = raised.filter((o) => o.original);
        const copies = new Map();
        for (const o of originals) {
          const overlay = await editableOverlay(o);
          if (!overlay || snapshot !== items) return;
          copies.set(o, {
            ...overlay,
            hidden: o.hidden,
            locked: o.locked,
            layerName: o.layerName,
          });
        }
        const ids = new Set(raised.map((o) => o.id));
        checkpoint();
        items = items
          .filter((i) => !ids.has(i.id))
          .concat(
            originals.map(suppressed),
            raised.reverse().map((o) => copies.get(o) || o),
          );
        selected = null;
        paint();
        renderLayers();
      } catch {
        toast("Could not reorder this layer.");
      } finally {
        list.inert = false;
      }
    },
  });
}
$("arrange").onchange = async (e) => {
  const direction = e.target.value,
    original = selected;
  e.target.value = "";
  if (!direction || members().some((o) => o.locked)) return;
  let stack = overlays(),
    picked = members();
  if (original.original) {
    if (original.text && !canReuse(original.native, original.text)) {
      toast("Choose a font before moving this text to a layer.");
      return;
    }
    const lifted = original.embedded
      ? await openImage(original, false, true)
      : fit({ ...original, id: crypto.randomUUID(), original: false });
    if (!lifted || selected !== original) return;
    picked = [lifted];
    stack.unshift(lifted);
  }
  const moving = stack.filter((o) => picked.includes(o));
  const rest = stack.filter((o) => !picked.includes(o));
  let index = 0;
  if (direction === "front") index = rest.length;
  if (direction === "up") {
    const last = stack.lastIndexOf(moving.at(-1));
    index = last - moving.length + 2;
  } else if (direction === "down")
    index = Math.max(0, stack.indexOf(moving[0]) - 1);
  rest.splice(index, 0, ...moving);
  checkpoint();
  items = items.filter(
    (o) => !stack.includes(o) && (!original.original || o.id !== original.id),
  );
  if (original.original) items.push({ ...original, deleted: true });
  items.push(...rest);
  selectMembers(moving);
};

function fallbackFont(o) {
  return choices[Math.max(0, families.indexOf(o.base))];
}
async function editableOverlay(o) {
  if (o.embedded) return openImage(o, false, true);
  const copy = { ...o, id: crypto.randomUUID(), original: false };
  if (!canReuse(o.native, o.text)) {
    copy.choice = copy.font = fallbackFont(o);
    copy.italic = copy.weight = "";
    await loadFace(copy.choice);
  }
  return fit(copy);
}
async function moveUnmapped(o, target) {
  const page = n;
  try {
    const copy = await editableOverlay(o);
    if (n === page)
      liftText({ ...o, original: true }, { ...copy, x: target.x, y: target.y });
  } catch {
    toast("Could not load the replacement font.");
  }
}
function suppressionColor(o) {
  if (o.cover) return o.cover;
  const canvas = $("paper"),
    view = current().view;
  const x = Math.max(
    0,
    Math.min(
      canvas.width - 1,
      Math.floor((o.x * canvas.width) / view.width) - 2,
    ),
  );
  const y = Math.max(
    0,
    Math.min(
      canvas.height - 1,
      Math.floor(((o.y + o.h / 2) * canvas.height) / view.height),
    ),
  );
  return Array.from(
    canvas.getContext("2d").getImageData(x, y, 1, 1).data.slice(0, 3),
    (v) => v / 255,
  );
}
function suppressed(o) {
  const result = { ...o, deleted: true };
  if (!o.native && !o.embedded && !o.fragments)
    result.cover = suppressionColor(o);
  return result;
}
function rewritePage(page, view, hits, edits) {
  const masks = [],
    changes = [];
  for (const o of edits) {
    const h = o.ocr ? o : hits.find((hit) => hit.id === o.id);
    if (!h) continue;
    if (o.hidden || o.deleted) {
      if (!h.native && !h.embedded && !h.fragments) masks.push([h, o.cover]);
      else changes.push({ ...o, deleted: true });
    } else if (h.native || h.embedded) {
      if (
        h.x !== o.x ||
        h.y !== o.y ||
        o.text !== h.text ||
        h.w !== o.w ||
        o.rotation
      )
        changes.push(o);
    }
  }
  rewrite(page, hits, changes);
  for (const [h, color] of masks) {
    const [x, y] = view.convertToPdfPoint(h.x - 0.4, h.y + h.h + 0.4);
    page.drawRectangle({
      x,
      y,
      width: (h.w + 0.8) / view.scale,
      height: (h.h + 0.8) / view.scale,
      rotate: degrees(view.rotation),
      color: rgb(...(color || [1, 1, 1])),
    });
  }
}

let ocrTask;
click("ocr", () => {
  if (busy) return;
  $("ocrStatus").textContent = "";
  $("ocrBar").hidden = true;
  $("ocrDialog").showModal();
});
click("ocrCancel", () => {
  if (ocrTask) ocrTask.abort();
  else $("ocrDialog").close();
});
$("ocrDialog").oncancel = (e) => {
  if (ocrTask) {
    e.preventDefault();
    ocrTask.abort();
  }
};
click("ocrStart", async () => {
  if (busy) return;
  busy = true;
  const controller = new AbortController();
  ocrTask = controller;
  $("ocrStart").disabled = $("ocrScope").disabled = true;
  $("ocrBar").hidden = false;
  const progress = (message, value) => {
    $("ocrStatus").textContent = message;
    $("ocrBar").value = value;
  };
  try {
    const list = $("ocrScope").value === "all" ? order() : [entry(n)];
    const targets = [];
    progress("Checking pages...", 0);
    for (const p of list) {
      controller.signal.throwIfAborted();
      if (!p.src || items.some((o) => o.n === p.id && o.ocr && o.original))
        continue;
      if (!pages.has(p.id)) await render(p.id, true);
      targets.push({
        id: p.id,
        page: () => doc.getPage(p.src),
        hits: pages.get(p.id).hits,
      });
    }
    if (!targets.length) {
      progress("No new scanned pages. Click a highlighted line to edit it.", 0);
      return;
    }
    progress("Preparing recognition...", 0);
    const { recognizePages } = await import("./ocr.js");
    controller.signal.throwIfAborted();
    const lines = await recognizePages(targets, controller.signal, progress);
    controller.signal.throwIfAborted();
    if (!lines.length) {
      progress(
        "No additional English text found. Try a clearer, upright scan.",
        1,
      );
      return;
    }
    stopDrawing();
    if (selecting) $("selectText").click();
    setMulti(false);
    selected = null;
    checkpoint();
    items.push(...lines);
    paint();
    $("ocrDialog").close();
    toast(
      "Recognized " +
        lines.length +
        " lines. Click a highlighted line to edit.",
    );
  } catch (error) {
    if (controller.signal.aborted) $("ocrDialog").close();
    else {
      console.error(error);
      progress("Unable to recognize text. Try again on a single page.", 0);
    }
  } finally {
    $("ocrBar").hidden = true;
    $("ocrStart").disabled = $("ocrScope").disabled = false;
    busy = false;
    ocrTask = null;
  }
});
