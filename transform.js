import { RotateCw, createElement } from "lucide";

export function spin(x, y, degrees = 0) {
  const t = (degrees * Math.PI) / 180,
    c = Math.cos(t),
    s = Math.sin(t);
  return [x * c - y * s, x * s + y * c];
}
export function contain(o, { width, height }) {
  const [c, s] = spin(1, 0, o.rotation).map(Math.abs);
  const bw = o.w * c + o.h * s,
    bh = o.w * s + o.h * c;
  const k = Math.min(1, width / bw, height / bh);
  const cx = Math.max(
    (bw * k) / 2,
    Math.min(width - (bw * k) / 2, o.x + o.w / 2),
  );
  const cy = Math.max(
    (bh * k) / 2,
    Math.min(height - (bh * k) / 2, o.y + o.h / 2),
  );
  return {
    ...o,
    w: o.w * k,
    h: o.h * k,
    x: cx - (o.w * k) / 2,
    y: cy - (o.h * k) / 2,
  };
}
export function handles(el, o, { view, scale, localDelta, position, commit }) {
  el.classList.add("selected");
  const label = document.createElement("span");
  label.className = "transformValue";
  label.hidden = true;
  el.append(label);
  for (const [corner, x, y] of [
    ["nw", -1, -1],
    ["ne", 1, -1],
    ["sw", -1, 1],
    ["se", 1, 1],
    ["rotate", 0, 0],
  ]) {
    const grip = document.createElement("span");
    grip.className = "gripPoint " + corner;
    grip.title = x
      ? "Drag to resize"
      : "Drag to rotate. Hold Shift for 15 degree steps.";
    if (!x) grip.append(createElement(RotateCw));
    el.append(grip);
    if (!x) {
      const r = grip.getBoundingClientRect(),
        page = el.parentElement.getBoundingClientRect();
      if (
        r.top < page.top ||
        r.left < page.left ||
        r.bottom > page.bottom ||
        r.right > page.right
      )
        grip.style.top = "20px";
    }
    grip.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      const box = el.getBoundingClientRect();
      const angle = (ev) =>
        (Math.atan2(
          ev.clientY - box.top - box.height / 2,
          ev.clientX - box.left - box.width / 2,
        ) *
          180) /
        Math.PI;
      const start = angle(e),
        cx = o.x + o.w / 2,
        cy = o.y + o.h / 2;
      const [vx, vy] = spin(x * o.w, y * o.h, o.rotation);
      let result;
      grip.onpointermove = (ev) => {
        if (!ev.isPrimary) return;
        if (!x) {
          let rotation = (o.rotation || 0) + angle(ev) - start;
          rotation = ev.shiftKey
            ? Math.round(rotation / 15) * 15
            : Math.round(rotation);
          rotation = ((rotation % 360) + 360) % 360;
          result = contain({ ...o, rotation }, view);
          label.textContent = rotation + "°";
        } else {
          const [dx, dy] = localDelta(
            ev.clientX - e.clientX,
            ev.clientY - e.clientY,
          );
          const k = Math.max(
            Math.min(1, 8 / Math.min(o.w, o.h)),
            1 + (dx * vx + dy * vy) / scale / (vx * vx + vy * vy),
          );
          const w = o.w * k,
            h = o.h * k;
          result = contain(
            {
              ...o,
              w,
              h,
              x: cx + (vx * (k - 1)) / 2 - w / 2,
              y: cy + (vy * (k - 1)) / 2 - h / 2,
            },
            view,
          );
          label.textContent =
            Math.round(result.w) + " × " + Math.round(result.h);
        }
        label.hidden = false;
        position(el, result);
      };
      function finish() {
        grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
        label.hidden = true;
      }
      grip.onpointercancel = () => {
        finish();
        position(el, o);
      };
      grip.onpointerup = () => {
        finish();
        if (result) commit(result);
      };
    };
  }
}
