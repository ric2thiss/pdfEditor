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
  function draw() {
    const { x, y, w, h } = crop;
    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
    $("toleranceRow").hidden = !$("clearBg").checked;
    if ($("clearBg").checked)
      removeBackground(ctx, w, h, +$("tolerance").value);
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
  $("clearBg").onchange = $("tolerance").oninput = draw;
  $("uncrop").onclick = () => {
    crop = full;
    resize(true);
    draw();
  };
  function point(e) {
    const rect = canvas.getBoundingClientRect();
    return [
      Math.round(
        crop.w * Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      ),
      Math.round(
        crop.h * Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
      ),
    ];
  }
  function rect(e) {
    const [x, y] = point(e);
    return {
      x: Math.min(x, start[0]),
      y: Math.min(y, start[1]),
      w: Math.abs(x - start[0]),
      h: Math.abs(y - start[1]),
    };
  }
  let snapshot;
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    start = point(e);
    snapshot = ctx.getImageData(0, 0, crop.w, crop.h);
  };
  canvas.onpointermove = (e) => {
    if (!start || !e.isPrimary) return;
    const { x, y, w, h } = rect(e);
    ctx.putImageData(snapshot, 0, 0);
    ctx.fillStyle = "#0008";
    ctx.beginPath();
    ctx.rect(0, 0, crop.w, crop.h);
    ctx.rect(x, y, w, h);
    ctx.fill("evenodd");
  };
  canvas.onpointercancel = () => {
    start = snapshot = null;
    draw();
  };
  canvas.onpointerup = (e) => {
    if (!start || !e.isPrimary) return;
    const r = rect(e);
    if (r.w >= 2 && r.h >= 2) {
      crop = { ...r, x: crop.x + r.x, y: crop.y + r.y };
      resize(true);
    }
    canvas.onpointercancel();
  };
  $("photoForm").onsubmit = (e) => {
    e.preventDefault();
    draw();
    const w = +$("iw").value,
      h = +$("ih").value;
    save({
      ...o,
      source,
      crop,
      clearBg: $("clearBg").checked,
      tolerance: +$("tolerance").value,
      src: canvas.toDataURL(),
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
