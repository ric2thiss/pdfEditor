import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const $ = (id) => document.getElementById(id);
export function pickPages(files, after) {
  const dialog = $("importDialog"),
    grid = $("importGrid"),
    confirm = $("confirmImport");
  const docs = [],
    entries = [];
  let closed = false,
    loading = true,
    accepted = false;
  grid.replaceChildren();
  $("importStatus").textContent = "Preparing previews...";
  confirm.disabled = true;
  const observer = new IntersectionObserver(
    (changes) => {
      for (const { target, isIntersecting } of changes) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        thumbnail(target).catch(() => {
          target.append("Preview unavailable");
        });
      }
    },
    { root: dialog, rootMargin: "240px" },
  );
  async function thumbnail(button) {
    const { doc, index } = button.entry;
    const page = await doc.getPage(index + 1);
    if (closed) return;
    const view = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: Math.min(330 / view.width, 420 / view.height),
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    if (!closed) button.prepend(canvas);
  }
  function update() {
    const count = entries.filter((e) => e.selected).length;
    confirm.disabled = loading || !count;
    confirm.textContent = count ? "Insert (" + count + ")" : "Insert";
    $("importStatus").textContent =
      "Select pages to insert after page " +
      after +
      ". Pages follow the order shown.";
  }
  async function load() {
    for (const file of files) {
      if (closed) return;
      const heading = document.createElement("h3");
      heading.textContent = file.name;
      grid.append(heading);
      try {
        const data = new Uint8Array(await file.arrayBuffer());
        const doc = await getDocument({
          data: data.slice(),
          isEvalSupported: false,
          useSystemFonts: true,
        }).promise;
        if (closed) {
          doc.destroy();
          return;
        }
        docs.push(doc);
        for (let index = 0; index < doc.numPages; index++) {
          const entry = { doc, index, data, selected: false };
          entries.push(entry);
          const button = document.createElement("button");
          button.entry = entry;
          button.textContent = "Page " + (index + 1);
          button.setAttribute("aria-pressed", "false");
          button.onclick = () => {
            entry.selected = !entry.selected;
            button.setAttribute("aria-pressed", String(entry.selected));
            update();
          };
          grid.append(button);
          observer.observe(button);
        }
      } catch {
        heading.append(" (unable to open this PDF)");
      }
    }
    loading = false;
    update();
  }
  return new Promise((resolve) => {
    dialog.onclose = () => {
      closed = true;
      observer.disconnect();
      docs.forEach((doc) => doc.destroy());
      const selection = new Map();
      if (accepted)
        for (const { selected, data, index } of entries)
          if (selected) {
            if (!selection.has(data)) selection.set(data, []);
            selection.get(data).push(index);
          }
      grid.replaceChildren();
      resolve(selection);
    };
    $("cancelImport").onclick = () => dialog.close();
    confirm.onclick = () => {
      accepted = true;
      dialog.close();
    };
    dialog.showModal();
    load();
  });
}
