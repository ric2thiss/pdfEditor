export function drawingBoard($, view, localDelta, commit, clearSelection) {
  const board = document.createElement("canvas");
  board.id = "board";
  const ctx = board.getContext("2d");
  let points = [],
    resolution;
  function stop() {
    points = [];
    board.remove();
    $("drawTools").hidden = true;
    for (const id of ["draw", "shapes"])
      $(id).setAttribute("aria-pressed", "false");
  }
  $("doneDraw").onclick = stop;
  for (const id of ["draw", "shapes"])
    $(id).onclick = () => {
      if ($(id).getAttribute("aria-pressed") === "true") return stop();
      stop();
      const shapes = id === "shapes";
      for (const opt of $("tool").options)
        opt.hidden = shapes === ["Pen", "Line"].includes(opt.value);
      $("tool").value = shapes ? "Rectangle" : "Pen";
      $("fillShape").parentElement.hidden = !shapes;
      clearSelection();
      $("page").append(board);
      $("drawTools").hidden = false;
      $(id).setAttribute("aria-pressed", "true");
    };
  function point(e) {
    const r = board.getBoundingClientRect();
    const [x, y] = localDelta(
      (e.clientX - r.left) / r.width - 0.5,
      (e.clientY - r.top) / r.height - 0.5,
    );
    return [
      Math.max(0, Math.min(1, x + 0.5)) * board.width,
      Math.max(0, Math.min(1, y + 0.5)) * board.height,
    ];
  }
  function render() {
    const [x, y] = points[0],
      [a, b] = points.at(-1),
      tool = $("tool").value;
    ctx.clearRect(0, 0, board.width, board.height);
    ctx.strokeStyle = ctx.fillStyle = $("stroke").value;
    ctx.lineWidth = resolution * Number($("thickness").value);
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    switch (tool) {
      case "Ellipse":
        ctx.ellipse(
          (x + a) / 2,
          (y + b) / 2,
          Math.abs(x - a) / 2,
          Math.abs(y - b) / 2,
          0,
          0,
          2 * Math.PI,
        );
        break;
      case "Rectangle":
        ctx.rect(x, y, a - x, b - y);
        break;
      case "Diamond":
      case "Star":
      case "Hexagon": {
        const count = tool === "Star" ? 10 : tool === "Diamond" ? 4 : 6;
        for (let i = 0; i < count; i++) {
          const t = (i * Math.PI * 2) / count,
            r = tool === "Star" && i % 2 ? 0.45 : 1;
          ctx.lineTo(
            (x + a) / 2 + (Math.sin(t) * (a - x) * r) / 2,
            (y + b) / 2 - (Math.cos(t) * (b - y) * r) / 2,
          );
        }
        ctx.closePath();
        break;
      }
      case "Triangle":
        ctx.moveTo((x + a) / 2, y);
        ctx.lineTo(a, b);
        ctx.lineTo(x, b);
        ctx.closePath();
        break;
      case "Line":
        ctx.moveTo(x, y);
        ctx.lineTo(a, b);
        break;
      default:
        ctx.moveTo(x, y);
        for (const p of points) ctx.lineTo(...p);
        if (tool === "Custom shape") ctx.closePath();
    }
    if ($("fillShape").checked && !["Pen", "Line"].includes(tool)) ctx.fill();
    ctx.stroke();
  }
  board.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    board.setPointerCapture(e.pointerId);
    const { width, height } = view();
    resolution = Math.min(3, 3500 / Math.max(width, height));
    board.width = Math.ceil(width * resolution);
    board.height = Math.ceil(height * resolution);
    points = [point(e)];
  };
  board.onpointermove = (e) => {
    if (!points.length || !e.isPrimary) return;
    if (!["Pen", "Custom shape"].includes($("tool").value)) points.length = 1;
    points.push(point(e));
    render();
  };
  board.onpointercancel = () => {
    points = [];
    ctx.clearRect(0, 0, board.width, board.height);
  };
  board.onpointerup = (e) => {
    if (!points.length || !e.isPrimary) return;
    board.onpointermove(e);
    let l = board.width,
      t = board.height,
      r = 0,
      b = 0;
    for (const [x, y] of points) {
      l = Math.min(l, x);
      t = Math.min(t, y);
      r = Math.max(r, x);
      b = Math.max(b, y);
    }
    const margin = ctx.lineWidth / 2 + 1;
    l = Math.max(0, Math.floor(l - margin));
    t = Math.max(0, Math.floor(t - margin));
    const c = document.createElement("canvas");
    c.width = Math.min(board.width, Math.ceil(r + margin)) - l;
    c.height = Math.min(board.height, Math.ceil(b + margin)) - t;
    c.getContext("2d").drawImage(board, -l, -t);
    board.onpointercancel();
    commit({
      x: l / resolution,
      y: t / resolution,
      w: c.width / resolution,
      h: c.height / resolution,
      src: c.toDataURL(),
    });
  };
  return stop;
}
