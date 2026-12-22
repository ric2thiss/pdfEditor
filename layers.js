import { createElement, GripVertical, Eye, EyeOff, Pencil } from "lucide";

export function layerRows(list, stack, { select, update, reorder }) {
  const scroll = list.scrollTop;
  list.replaceChildren();
  function icon(symbol, title, cls) {
    const b = document.createElement("button");
    b.className = cls;
    b.title = title;
    b.setAttribute("aria-label", title);
    b.append(createElement(symbol));
    return b;
  }
  for (const [index, o] of stack.entries()) {
    const row = document.createElement("div");
    row.className = "layerRow";
    row.dataset.index = index;
    row.classList.toggle("mutedLayer", !!o.hidden);
    const grip = icon(
      GripVertical,
      "Drag or use arrow keys to reorder",
      "layerGrip",
    );
    grip.disabled = !!o.locked;
    const label = document.createElement("button");
    label.className = "layerName";
    const caption = o.layerName || o.text || o.shape || "Image";
    label.textContent =
      (o.locked ? "Locked · " : "") + (o.original ? "PDF · " : "") + caption;
    label.disabled = !!o.hidden;
    label.onclick = () => select(o);
    const visibility = icon(
      o.hidden ? EyeOff : Eye,
      o.hidden ? "Show layer" : "Hide layer",
      "visibility",
    );
    visibility.onclick = () => update(o, { hidden: !o.hidden });
    const rename = icon(Pencil, "Rename layer", "renameLayer");
    function edit() {
      const input = document.createElement("input");
      input.value = caption;
      input.maxLength = 96;
      input.setAttribute("aria-label", "Layer name");
      label.replaceWith(input);
      input.onkeydown = (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          input.onblur = null;
          input.replaceWith(label);
        }
        if (e.key === "Enter") {
          e.preventDefault();
          input.blur();
        }
      };
      input.onblur = () => {
        const name = input.value.trim();
        input.replaceWith(label);
        if (name !== caption) update(o, { layerName: name });
      };
      input.focus();
      input.select();
    }
    rename.onclick = edit;
    row.append(grip, label, rename, visibility);
    list.append(row);
    grip.onkeydown = (e) => {
      if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault();
      const dest = index + (e.key === "ArrowUp" ? -1 : 1);
      if (stack[dest]) reorder(index, dest);
    };
    grip.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      let y = e.clientY,
        target,
        frame;
      const bounds = list.getBoundingClientRect();
      function track() {
        if (y < bounds.top + 24) list.scrollTop -= 9;
        if (y > bounds.bottom - 24) list.scrollTop += 9;
        const next = document
          .elementFromPoint(
            bounds.left + bounds.width / 2,
            Math.max(bounds.top + 4, Math.min(bounds.bottom - 4, y)),
          )
          ?.closest(".layerRow");
        if (next && next !== target) {
          target?.classList.remove("dropAbove", "dropBelow");
          target = next;
          if (target !== row)
            target.classList.add(
              index < Number(target.dataset.index) ? "dropBelow" : "dropAbove",
            );
        }
        frame = requestAnimationFrame(track);
      }
      function finish(commit) {
        cancelAnimationFrame(frame);
        row.classList.remove("dragLayer");
        target?.classList.remove("dropAbove", "dropBelow");
        if (commit && target && target !== row)
          reorder(index, Number(target.dataset.index));
      }
      row.classList.add("dragLayer");
      track();
      grip.onpointermove = (ev) => {
        y = ev.clientY;
      };
      grip.onpointercancel = () => finish(false);
      grip.onpointerup = (ev) => {
        cancelAnimationFrame(frame);
        y = ev.clientY;
        track();
        finish(true);
      };
    };
  }
  list.scrollTop = scroll;
  if (!stack.length) list.textContent = "No editable elements on this page.";
}
