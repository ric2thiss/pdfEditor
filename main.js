import { choices, loadFace, canReuse, textWriter } from "./added.js";
import { indexText, replacement, rewrite } from "./native.js";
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
  root.style.setProperty("--accent", accent || "var(--fg)");
  const [r, g, b] =
    accent
      .slice(1)
      .match(/../g)
      ?.map((v) => parseInt(v, 16)) || [];
  root.style.setProperty(
    "--contrast",
    !accent
      ? "var(--panel)"
      : r * 0.299 + g * 0.587 + b * 0.114 > 145
        ? "black"
        : "white",
  );
  $("mode").value = mode;
  $("accent").value =
    accent || (root.classList.contains("dark") ? "#ffffff" : "#171717");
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
function checkpoint() {
  past.push(items);
  future = [];
  items = items.slice();
}
function change(obj) {
  if (selecting) $("selectText").click();
  checkpoint();
  items = items.filter((i) => i.id !== obj.id).concat(obj);
  selected = obj;
  paint();
}
function history(from, to) {
  if (!from.length) return;
  to.push(items);
  items = from.pop();
  selected = null;
  paint();
}
click("undo", () => history(past, future));
click("redo", () => history(future, past));
click("home", () => {
  if (
    !doc ||
    busy ||
    (items.length && !confirm("Close this PDF? Unsaved edits will be lost."))
  )
    return;
  window.onbeforeunload = null;
  location.reload();
});
window.onbeforeunload = (e) => {
  if (items.length) {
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
async function openFile(file) {
  if (!file || busy) return;
  busy = true;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
    source = await PDFDocument.load(bytes.slice());
    doc = await reader.getDocument({
      data: bytes.slice(),
      fontExtraProperties: true,
      useSystemFonts: true,
      isEvalSupported: false,
    }).promise;
    $("filename").textContent = file.name;
    $("start").hidden = document.querySelector("footer").hidden = true;
    $("exports").hidden = $("editor").hidden = false;
    await render(1);
    toast("Press and hold existing text to edit or move it.");
  } catch (error) {
    console.error(error);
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
async function render(num) {
  const page = await doc.getPage(num),
    view = page.getViewport({ scale: 1 });
  const resolution = Math.min(
    2.5,
    Math.sqrt(10000000 / (view.width * view.height)),
  );
  const viewport = page.getViewport({ scale: resolution });
  const canvas = surface(viewport.width, viewport.height);
  await page.render({ canvas, viewport }).promise;
  if (!pages.has(num)) {
    const content = await page.getTextContent(),
      hits = [];
    const mapping = await indexText(
      source.getPage(num - 1),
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
    pages.set(num, { view, hits, common });
  }
  n = num;
  selected = null;
  ratio = 1;
  previewKey = "";
  revision++;
  canvas.id = "paper";
  $("paper").replaceWith(canvas);
  $("number").textContent = n + " / " + doc.numPages;
  $("prev").disabled = n === 1;
  $("next").disabled = n === doc.numPages;
  layout();
  workspace.scrollTo(0, 0);
}
async function navigate(num) {
  if (busy) return;
  busy = true;
  try {
    await render(num);
  } catch {
    toast("Unable to display this page.");
  } finally {
    busy = false;
  }
}
click("prev", () => navigate(n - 1));
click("next", () => navigate(n + 1));
function layout() {
  if (!current()) return;
  const { view } = current();
  scale = Math.min(1.35, (workspace.clientWidth - 32) / view.width) * ratio;
  Object.assign($("page").style, {
    width: view.width * scale + "px",
    height: view.height * scale + "px",
  });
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
  const height = obj.size * 1.25 * lines.length;
  const res = Math.min(4, 8000 / Math.max(width, height));
  const canvas = surface(width * res, height * res),
    ctx = canvas.getContext("2d");
  ctx.scale(res, res);
  ctx.font = font;
  ctx.fillStyle = obj.ink;
  lines.forEach((line, i) =>
    ctx.fillText(line, 0, obj.baseline + i * obj.size * 1.25),
  );
  return { canvas, w: width, h: height };
}
function fit(obj) {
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
    left: o.x * scale + "px",
    top: o.y * scale + "px",
    width: o.w * scale + "px",
    height: o.h * scale + "px",
  });
}

let selecting = false;
click("selectText", () => {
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
    lineHeight: o.text.includes("\n") ? "1.25" : "1",
    transform:
      width && !o.text.includes("\n")
        ? "scaleX(" + (o.w * scale) / width + ")"
        : "none",
  });
  el.append(span);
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
  for (const h of current().hits) {
    const modified = local.find((i) => i.id === h.id);
    if (modified) continue;
    const hit = box(h, "hit");
    textLayer(hit, h);
    if (!selecting) bind(hit, h, true);
  }
  for (const o of local) {
    if (o.deleted) continue;
    const el = box(o, "item");
    if (!o.original)
      el.append(
        o.text
          ? textCanvas(o).canvas
          : Object.assign(new Image(), { src: o.src }),
      );
    if (o.text) textLayer(el, o);
    if (!selecting) bind(el, o, false);
    if (o.id === selected?.id) el.classList.add("selected");
  }
  controls();
  refresh(local.filter((o) => o.original));
}
function controls() {
  $("properties").hidden = !selected;
  if (!selected) return;
  for (const id of ["family", "ink", "edit"]) $(id).hidden = !selected.text;
  for (const id of ["family", "ink", "size"])
    $(id).hidden = !!selected.original || (!selected.text && id !== "size");
  $("size").max = selected.text ? 120 : Math.ceil(current().view.width);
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
    edits.map((o) => [o.id, o.x, o.y, o.text, o.deleted]),
  );
  if (key === previewKey || (!edits.length && !previewKey)) return;
  previewKey = key;
  const token = ++revision,
    num = n,
    { view, hits } = current();
  let temp;
  try {
    let pdf = doc;
    if (edits.length) {
      const output = await PDFDocument.load(bytes.slice());
      rewrite(output.getPage(num - 1), hits, edits);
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
      const dx = ev.clientX - x,
        dy = ev.clientY - y;
      if (Math.hypot(dx, dy) < 5 && !moved) return;
      if (!ready) {
        cancel = true;
        clearTimeout(hold);
        return;
      }
      moved = true;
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
      if (cancel || !ready) {
        toast("Hold text briefly, then release to edit or drag to move.");
        return;
      }
      if (existing && !o.native) {
        paint();
        toast("This text cannot be safely edited in its original font.");
        return;
      }
      const base = existing ? { ...o, original: true } : o;
      if (moved) {
        change(fit({ ...base, x: target.x, y: target.y }));
      } else if (existing) {
        el.classList.remove("selected");
        write(base);
      } else {
        selected = o;
        paint();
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
  return {
    x: (frame.left + frame.width / 2 - rect.left) / scale,
    y: (frame.top + frame.height / 2 - rect.top) / scale,
  };
}
function write(o) {
  pending = o;
  $("warning").hidden = !o.original;
  if (o.original)
    $("warning").textContent =
      "Original font · " + o.native.label + " · " + o.size.toFixed(1) + " pt";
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
  if (o.original) {
    try {
      replacement(
        current().hits.find((h) => h.id === o.id),
        o,
      );
    } catch (e) {
      $("warning").textContent = e.message;
      return;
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
  change(fit(o));
  $("writing").close();
};
click("edit", () => write(selected));
click("erase", () => {
  selected = pending;
  writing.close();
  remove.click();
});
click("remove", () => {
  checkpoint();
  items = items.filter((o) => o.id !== selected.id);
  if (selected.original) items.push({ ...selected, deleted: true });
  selected = null;
  paint();
});
$("family").onchange = async (e) => {
  const target = selected;
  const choice = e.target.value,
    h = current().hits.find((h) => h.id === selected.id) || current().common;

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
  change(
    fit({
      ...selected,
      choice,
      font: choice === "pdf" ? h?.font || "Arial" : choice,
      weight: choice === "pdf" ? h?.weight || "" : "",
      italic: choice === "pdf" ? h?.italic || "" : "",
    }),
  );
};
$("ink").onchange = (e) => change({ ...selected, ink: e.target.value });
$("size").onchange = (e) => {
  const v = Math.max(4, Math.min(+e.target.max, +e.target.value));
  const o = selected;
  change(
    fit(
      o.text
        ? { ...o, size: v, baseline: (o.baseline * v) / o.size }
        : { ...o, w: v, h: (o.h * v) / o.w },
    ),
  );
};
async function insert(src, width) {
  const im = new Image();
  im.src = src;
  await im.decode();
  const k = Math.min(1, 2200 / Math.max(im.width, im.height));
  const c = surface(im.width * k, im.height * k);
  c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
  const { x, y } = center(),
    h = (width * c.height) / c.width;
  change(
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
    await insert(url, 190);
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
async function exportFile(share) {
  if (busy) return;
  busy = true;
  try {
    const output = await PDFDocument.load(bytes.slice());
    const writeText = textWriter(output);
    for (const [num, { view, hits }] of pages) {
      const page = output.getPage(num - 1),
        local = items.filter((i) => i.n === num);
      function location(o) {
        const [x, y] = view.convertToPdfPoint(o.x, o.y + o.h);
        return {
          x,
          y,
          width: o.w / view.scale,
          height: o.h / view.scale,
          rotate: degrees(view.rotation),
        };
      }

      rewrite(
        page,
        hits,
        local.filter((i) => i.original),
      );
      for (const o of local.filter((i) => !i.original && !i.deleted)) {
        if (o.text) await writeText(page, view, o);
        else page.drawImage(await output.embedPng(o.src), location(o));
      }
    }
    const file = new File(
      [await output.save()],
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
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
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
click("download", () => exportFile(false));
click("mail", () => exportFile(true));
