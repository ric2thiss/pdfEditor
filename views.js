export function parsePages(value, order) {
  const ids = new Set();
  for (const part of value.split(",")) {
    const match = part.trim().match(/^(\d+)(?:\s*[-\u2013]\s*(\d+))?$/);
    const first = Number(match?.[1]),
      last = Number(match?.[2] || first);
    if (!match || first < 1 || last > order.length || last < first) {
      return null;
    }
    for (let i = first; i <= last; i++) ids.add(order[i - 1].id);
  }
  return ids;
}
const $ = (id) => document.getElementById(id);

export function pageViews({ sequence, current, go, size, preview, locked }) {
  const workspace = $("workspace"),
    frame = $("frame");
  let mode = "single",
    custom = new Set(),
    slots = new Map(),
    active,
    timer,
    previousOrder;
  const visible = () =>
    mode === "custom" ? sequence().filter((p) => custom.has(p.id)) : sequence();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) {
          target.version++;
          if (!target.contains(frame)) target.replaceChildren();
        } else if (!target.contains(frame)) load(target);
      }
    },
    { root: workspace, rootMargin: "500px" },
  );
  async function load(slot) {
    const version = ++slot.version;
    try {
      const canvas = await preview(slot.descriptor);
      if (version === slot.version && !slot.contains(frame))
        slot.replaceChildren(canvas);
    } catch {
      if (version === slot.version && !slot.contains(frame))
        slot.textContent = "Click to open page";
    }
  }
  function clear() {
    observer.disconnect();
    workspace.replaceChildren(frame);
    slots.clear();
    active = null;
  }
  function update(ratio, refresh = false) {
    const id = current(),
      order = sequence();
    if (mode === "custom" && !custom.has(id)) custom.add(id);
    const pages = visible();
    if (previousOrder !== order || refresh) clear();
    previousOrder = order;
    for (const name of ["single", "all", "custom"])
      $(name + "View").setAttribute("aria-pressed", String(mode === name));
    const index = pages.findIndex((p) => p.id === id);
    $("prev").disabled = index <= 0;
    $("next").disabled = index === pages.length - 1;
    if (mode === "single") {
      if (slots.size) clear();
      return;
    }
    if (!slots.has(id) && slots.size) clear();
    if (!slots.size) {
      order.forEach((p, i) => {
        if (mode === "custom" && !custom.has(p.id)) return;
        const slot = document.createElement("div");
        slot.className = "pageSlot";
        slot.descriptor = p;
        slot.version = 0;
        slot.dataset.label = "Page " + (i + 1);
        slot.onclick = () => {
          if (p.id !== current()) go(p.id, true);
        };
        slots.set(p.id, slot);
        workspace.append(slot);
        observer.observe(slot);
      });
    }
    for (const [key, slot] of slots) {
      const { w, h } = size(slot.descriptor);
      const zoom = Math.min(1.35, (workspace.clientWidth - 32) / w) * ratio;
      slot.style.width = w * zoom + "px";
      slot.style.height = h * zoom + "px";
      if (key === id) {
        slot.style.width = frame.style.width;
        slot.style.height = frame.style.height;
      }
    }
    const target = slots.get(id);
    if (active !== target) {
      const old = active;
      active = target;
      target.version++;
      target.replaceChildren(frame);
      if (old) {
        observer.unobserve(old);
        observer.observe(old);
      }
    }
  }
  function jump() {
    clearTimeout(timer);
    workspace.scrollTo(0, active ? active.offsetTop - 28 : 0);
  }
  function choose(next) {
    if (locked()) return;
    mode = next;
    clear();
    const pages = visible();
    const id = pages.some((p) => p.id === current()) ? current() : pages[0].id;
    go(id, false);
  }
  $("singleView").onclick = () => choose("single");
  $("allView").onclick = () => choose("all");
  $("customView").onclick = () => {
    $("pageRange").value =
      mode === "custom"
        ? sequence()
            .flatMap((p, i) => (custom.has(p.id) ? [i + 1] : []))
            .join(", ")
        : "";
    $("rangeHelp").textContent =
      "Enter page numbers or ranges from 1 to " + sequence().length + ".";
    $("rangeDialog").showModal();
    $("pageRange").focus();
  };
  $("rangeForm").onsubmit = (e) => {
    e.preventDefault();
    const ids = parsePages($("pageRange").value, sequence());
    if (!ids) {
      $("rangeHelp").textContent =
        "Use numbers from 1 to " + sequence().length + " and ascending ranges.";
      $("pageRange").focus();
      return;
    }
    custom = ids;
    $("rangeDialog").close();
    choose("custom");
  };
  workspace.addEventListener("scroll", () => {
    clearTimeout(timer);
    if (mode === "single") return;
    timer = setTimeout(() => {
      if (locked() || !active) return;
      const middle = workspace.scrollTop + workspace.clientHeight / 2;
      const slot = [...slots.values()].find(
        (el) =>
          el.offsetTop <= middle && el.offsetTop + el.offsetHeight >= middle,
      );
      if (slot && slot !== active) go(slot.descriptor.id, true);
    }, 140);
  });
  function step(delta) {
    const pages = visible(),
      i = pages.findIndex((p) => p.id === current());
    if (pages[i + delta]) go(pages[i + delta].id, false);
  }
  return {
    customPages: () => (mode === "custom" ? visible() : null),
    update,
    jump,
    step,
    continuous: () => mode !== "single",
  };
}
