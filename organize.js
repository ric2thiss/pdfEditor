import {
  createElement,
  Copy,
  RotateCw,
  Trash2,
  Plus,
  GripVertical,
} from "lucide";

const $ = (id) => document.getElementById(id);
export function organize(sequence, current, load) {
  return new Promise((resolve) => {
    const dialog = $("overview"),
      grid = $("grid");
    const list = sequence.map((p, i) => ({
      ...p,
      from: p.id,
      preview: i + 1,
      base: p.angle,
    }));
    let active = current,
      changed = false,
      closed = false,
      pdf,
      drag,
      frame;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries)
          if (isIntersecting) {
            observer.unobserve(target);
            thumb(target).catch(() => {
              target.textContent = "Preview unavailable";
            });
          }
      },
      { root: dialog, rootMargin: "300px" },
    );
    grid.textContent = "Preparing pages...";
    dialog.onclose = () => {
      closed = true;
      observer.disconnect();
      cancelAnimationFrame(frame);
      pdf?.destroy();
      grid.replaceChildren();
      resolve({ list, active, changed });
    };
    $("closePages").onclick = () => dialog.close();
    dialog.showModal();
    load()
      .then((result) => {
        if (closed) {
          result.destroy();
          return;
        }
        pdf = result;
        grid.replaceChildren();
        list.forEach(addCard);
        update();
      })
      .catch((e) => {
        if (!closed) grid.textContent = e.message;
      });
    async function thumb(target) {
      const p = target.parentElement.page;
      const canvas = document.createElement("canvas");
      if (p.preview) {
        const page = await pdf.getPage(p.preview);
        if (closed) return;
        const view = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(420 / view.width, 480 / view.height),
        });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, viewport }).promise;
      } else {
        const [w, h] = p.blank;
        canvas.width = Math.round((400 * w) / Math.max(w, h));
        canvas.height = Math.round((400 * h) / Math.max(w, h));
        canvas.getContext("2d").fillStyle = "white";
        canvas.getContext("2d").fillRect(0, 0, canvas.width, canvas.height);
      }
      if (!closed) target.prepend(canvas);
    }
    function update() {
      [...grid.children].forEach((card, index) => {
        const p = card.page;
        card.querySelector(".pageLabel").textContent = "Page " + (index + 1);
        card.firstChild.setAttribute("aria-current", String(p.id === active));
        card.firstChild.style.setProperty("--angle", p.angle - p.base + "deg");
        card.querySelector(".deletePage").disabled = list.length === 1;
      });
      $("pageCount").textContent = list.length;
    }
    function insert(after, p) {
      if (closed || !list.includes(after)) return;
      const index = list.indexOf(after) + 1;
      list.splice(index, 0, p);
      const card = addCard(p);
      grid.children[index - 1].after(card);
      changed = true;
      active = p.id;
      update();
      card.scrollIntoView({ block: "nearest" });
    }
    function addCard(p) {
      const card = document.createElement("article"),
        open = document.createElement("button"),
        label = document.createElement("span"),
        actions = document.createElement("nav");
      card.page = p;
      card.className = "pageCard";
      open.className = "openPage";
      label.className = "pageLabel";
      open.append(label);
      card.append(open, actions);
      grid.append(card);
      observer.observe(open);
      open.onclick = () => {
        active = p.id;
        dialog.close();
      };
      function action(name, title, icon, fn) {
        const button = document.createElement("button");
        button.className = name;
        button.title = title;
        button.setAttribute("aria-label", title);
        button.append(createElement(icon));
        button.onclick = fn;
        actions.append(button);
        return button;
      }
      const grip = action(
        "grip",
        "Drag to move or use arrow keys",
        GripVertical,
        null,
      );
      action("addPage", "Add blank page after", Plus, async () => {
        let size = p.blank;
        if (p.preview) {
          const page = await pdf.getPage(p.preview);
          const { width, height } = page.getViewport({ scale: 1 });
          size = [width, height];
        }
        const id = crypto.randomUUID();
        insert(p, {
          id,
          from: id,
          angle: 0,
          base: 0,
          blank: (p.angle - p.base) % 180 ? [size[1], size[0]] : size,
        });
      });
      action("duplicatePage", "Duplicate page", Copy, () =>
        insert(p, { ...p, id: crypto.randomUUID() }),
      );
      action("rotatePage", "Rotate clockwise", RotateCw, () => {
        p.angle = (p.angle + 90) % 360;
        changed = true;
        update();
      });
      action("deletePage", "Delete page", Trash2, () => {
        if (list.length === 1) return;
        const i = list.indexOf(p);
        list.splice(i, 1);
        card.remove();
        observer.unobserve(open);
        if (active === p.id) active = list[Math.min(i, list.length - 1)].id;
        changed = true;
        update();
      });
      grip.onkeydown = (e) => {
        const step = {
          ArrowLeft: -1,
          ArrowRight: 1,
          ArrowUp: -1,
          ArrowDown: 1,
        }[e.key];
        if (step) {
          e.preventDefault();
          move(card, grid.children[list.indexOf(p) + step]);
          grip.focus();
        }
      };
      for (const el of [grip, open]) {
        el.onpointerdown = (e) => {
          if (!e.isPrimary || e.button !== 0) return;
          el.setPointerCapture(e.pointerId);
          drag = { x: e.clientX, y: e.clientY, card };
        };
        el.onpointermove = (e) => {
          if (!drag || !e.isPrimary) return;
          if (
            !drag.started &&
            Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6
          )
            return;
          drag.x = e.clientX;
          drag.y = e.clientY;
          if (!drag.started) {
            drag.started = true;
            card.classList.add("dragging");
            track();
          }
          highlight();
        };
        el.onpointercancel = () => finish(false);
        el.onpointerup = (e) => {
          if (!drag || !e.isPrimary) return;
          if (drag.started) {
            el.addEventListener("click", suppress, true);
            setTimeout(
              () => el.removeEventListener("click", suppress, true),
              300,
            );
          }
          finish(true);
        };
      }
      return card;
    }
    function suppress(e) {
      e.stopImmediatePropagation();
      e.currentTarget.removeEventListener("click", suppress, true);
    }
    function track() {
      const r = dialog.getBoundingClientRect();
      const speed = drag.y < r.top + 90 ? -12 : drag.y > r.bottom - 40 ? 12 : 0;
      if (speed) {
        dialog.scrollTop += speed;
        highlight();
      }
      frame = requestAnimationFrame(track);
    }
    function highlight() {
      drag.target?.classList.remove("dropTarget");
      drag.target = document
        .elementFromPoint(drag.x, drag.y)
        ?.closest(".pageCard");
      if (drag.target !== drag.card) drag.target?.classList.add("dropTarget");
    }
    function finish(drop) {
      if (!drag) return;
      cancelAnimationFrame(frame);
      const { card, target } = drag;
      drag = null;
      card.classList.remove("dragging");
      target?.classList.remove("dropTarget");
      if (drop) move(card, target);
    }
    function move(card, target) {
      if (!target || target === card) return;
      const from = list.indexOf(card.page),
        to = list.indexOf(target.page);
      list.splice(from, 1);
      list.splice(to, 0, card.page);
      if (from < to) target.after(card);
      else target.before(card);
      changed = true;
      update();
    }
  });
}
