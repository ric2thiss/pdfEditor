const $ = (id) => document.getElementById(id);

// Flood only pixels connected to a matching corner, preserving enclosed details.
function removeBackground(ctx, w, h, tolerance) {
  const pixels = ctx.getImageData(0, 0, w, h),
    d = pixels.data;
  const queue = new Int32Array(w * h);
  for (const start of [0, w - 1, w * (h - 1), w * h - 1]) {
    let head = 0,
      tail = 0;
    const [r, g, b] = d.subarray(start * 4, start * 4 + 3);
    function visit(i) {
      const j = i * 4;
      if (
        !d[j + 3] ||
        Math.max(
          Math.abs(d[j] - r),
          Math.abs(d[j + 1] - g),
          Math.abs(d[j + 2] - b),
        ) > tolerance
      )
        return;
      d[j + 3] = 0;
      queue[tail++] = i;
    }
    visit(start);
    while (head < tail) {
      const i = queue[head++];
      if (i % w) visit(i - 1);
      if (i % w < w - 1) visit(i + 1);
      if (i >= w) visit(i - w);
      if (i < w * (h - 1)) visit(i + w);
    }
  }
  ctx.putImageData(pixels, 0, 0);
}

export async function editImage(o, save) {
  const source = o.source || o.src,
    img = new Image();
  img.src = source;
  await img.decode();
  const dialog = $("photoDialog"),
    canvas = $("preview"),
    ctx = canvas.getContext("2d", { willReadFrequently: true });
  const full = { x: 0, y: 0, w: img.width, h: img.height };
  let crop = o.crop || full,
    start;
  $("clearBg").checked = !!o.clearBg;
  $("tolerance").value = o.tolerance ?? 35;
  $("iw").value = o.w;
  $("ih").value = o.h;
  const frame = $("cropFrame"),
    stage = $("cropStage");
  frame.replaceChildren();
  for (const side of ["nw", "n", "ne", "e", "se", "s", "sw", "w"]) {
    const handle = document.createElement("span");
    handle.className = "cropPoint " + side;
    handle.dataset.side = side;
    frame.append(handle);
  }
  canvas.width = full.w;
  canvas.height = full.h;
  function draw(dragging = false) {
    const { x, y, w, h } = crop;
    let result;
    if (!dragging) {
      result = document.createElement("canvas");
      result.width = w;
      result.height = h;
      const out = result.getContext("2d", { willReadFrequently: true });
      out.drawImage(img, x, y, w, h, 0, 0, w, h);
      $("toleranceRow").hidden = !$("clearBg").checked;
      if ($("clearBg").checked)
        removeBackground(out, w, h, +$("tolerance").value);
    }
    ctx.clearRect(0, 0, full.w, full.h);
    ctx.drawImage(img, 0, 0);
    ctx.fillStyle = "#061820a6";
    ctx.fillRect(0, 0, full.w, full.h);
    ctx.clearRect(x, y, w, h);
    if (result) ctx.drawImage(result, x, y);
    else ctx.drawImage(img, x, y, w, h, x, y, w, h);
    Object.assign(frame.style, {
      left: (100 * x) / full.w + "%",
      top: (100 * y) / full.h + "%",
      width: (100 * w) / full.w + "%",
      height: (100 * h) / full.h + "%",
    });
    return result;
  }
  function resize(byWidth) {
    let w = byWidth ? +$("iw").value : (+$("ih").value * crop.w) / crop.h;
    if (!w) return;
    w = Math.min(w, o.maxWidth, (o.maxHeight * crop.w) / crop.h);
    $("iw").value = w;
    $("ih").value = (w * crop.h) / crop.w;
  }
  $("iw").onchange = () => resize(true);
  $("ih").onchange = () => resize(false);
  $("clearBg").onchange = $("tolerance").oninput = () => draw();
  $("uncrop").onclick = () => {
    crop = full;
    resize(true);
    draw();
  };
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  stage.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    stage.setPointerCapture(e.pointerId);
    const r = canvas.getBoundingClientRect();
    const side = e.target.dataset.side || "move";
    start = { x: e.clientX, y: e.clientY, side, r, box: crop };
  };
  stage.onpointermove = (e) => {
    if (!start || !e.isPrimary) return;
    const { r, box, side } = start;
    const dx = Math.round(((e.clientX - start.x) * full.w) / r.width),
      dy = Math.round(((e.clientY - start.y) * full.h) / r.height);
    let { x, y, w, h } = box;
    if (side === "move") {
      x = clamp(x + dx, 0, full.w - w);
      y = clamp(y + dy, 0, full.h - h);
    } else {
      let right = x + w,
        bottom = y + h;
      const minW = Math.min(w, Math.ceil((32 * full.w) / r.width)),
        minH = Math.min(h, Math.ceil((32 * full.h) / r.height));
      if (side.includes("w")) x = clamp(x + dx, 0, right - minW);
      if (side.includes("n")) y = clamp(y + dy, 0, bottom - minH);
      if (side.includes("e")) right = clamp(right + dx, x + minW, full.w);
      if (side.includes("s")) bottom = clamp(bottom + dy, y + minH, full.h);
      w = right - x;
      h = bottom - y;
    }
    crop = { x, y, w, h };
    resize(true);
    draw(true);
  };
  stage.onpointerup = () => {
    start = null;
    draw();
  };
  stage.onpointercancel = () => {
    if (start) {
      crop = start.box;
      start = null;
      resize(true);
      draw();
    }
  };
  $("photoForm").onsubmit = (e) => {
    e.preventDefault();
    const result = draw();
    const w = +$("iw").value,
      h = +$("ih").value;
    save({
      ...o,
      source,
      crop,
      clearBg: $("clearBg").checked,
      tolerance: +$("tolerance").value,
      src: result.toDataURL(),
      w,
      h,
      x: o.x + (o.w - w) / 2,
      y: o.y + (o.h - h) / 2,
    });
    dialog.close();
  };
  dialog.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      document.activeElement.blur();
      $("photoForm").requestSubmit();
    }
  };
  draw();
  dialog.showModal();
}
