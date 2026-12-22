const $ = (id) => document.getElementById(id);
const commands = {
  choose: ["Open a PDF from this device", "O"],
  sample: ["Try the editor with a sample PDF", "J"],
  apps: ["Open your other web apps", "A"],
  settings: ["Change appearance and accent color", ","],
  home: ["Return to saved projects", "H"],
  returnHome: ["Return to saved projects", "H"],
  save: ["Save an editable project locally", "Ctrl+S"],
  download: ["Download a PDF copy", "D"],
  mail: ["Share or email this PDF", "M"],
  undo: ["Undo the last edit", "Ctrl+Z"],
  redo: ["Redo the last edit", "Ctrl+Shift+Z"],
  add: ["Add a text box", "T"],
  sign: ["Draw a signature", "S"],
  picture: ["Insert and edit an image", "I"],
  shapes: ["Create a preset or custom shape", "Q"],
  ocr: ["Recognize text in scanned pages", "0"],
  compress: ["Compare PDF compression levels", "5"],
  draw: ["Toggle the drawing tools", "B"],
  multi: ["Select several objects", "V"],
  paste: ["Paste copied items or text", "Ctrl+V"],
  split: ["Download selected pages or split into single-page PDFs", "4"],
  layers: ["Select a layer, including covered elements", "6"],
  importPages: ["Preview and insert pages from other PDFs", "7"],
  background: ["Preview background removal", "8"],
  lock: ["Lock or unlock selection", "9"],
  merge: ["Append another PDF and arrange its pages", "J"],
  insertPage: ["Insert a blank page after this page", "N"],
  sheet: ["Change paper size", "P"],
  prev: ["Go to the previous visible page", "PageUp"],
  next: ["Go to the next visible page", "PageDown"],
  singleView: ["Show just the current page", "1"],
  allView: ["Scroll through all pages", "2"],
  customView: ["Choose pages and ranges to display", "3"],
  pagesBtn: ["Reorder, duplicate, rotate or remove pages", "G"],
  minus: ["Zoom out", "Ctrl+-"],
  plus: ["Zoom in", "Ctrl++"],
  zoom: ["Fit the page width", "Ctrl+0"],
  selectText: ["Select PDF text for copying", "X"],
  copy: ["Copy selected items", "Ctrl+C"],
  duplicate: ["Duplicate selected items", "Ctrl+D"],
  group: ["Group selected items", "Ctrl+G"],
  edit: ["Edit the selected item", "E"],
  remove: ["Delete selected items", "Delete"],
  doneDraw: ["Stop drawing", "Escape"],
  tool: ["Choose a drawing tool", "F"],
  stroke: ["Choose the stroke color", "K"],
  thickness: ["Set stroke width", "W"],
  fillShape: ["Toggle filled shapes", "L"],
  family: ["Change the typeface", "R"],
  size: ["Change font size or image width", "U"],
  ink: ["Choose text color", "C"],
  closePages: ["Apply page changes and return to editing", "Escape"],
  clear: ["Clear your signature", "Enter"],
  use: ["Insert your signature", "Enter"],
  signatureApp: ["Open Edit My Signature in a new tab", "S"],
  photoApp: ["Open Edit My Photo in a new tab", "P"],
  designerApp: ["Open Design My PDF in a new tab", "D"],
};
const actions = {
  addPage: "N",
  duplicatePage: "D",
  rotatePage: "R",
  deletePage: "Delete",
  grip: "Arrow keys",
};
const hint = document.createElement("div");
hint.id = "toolHint";
hint.popover = "manual";
hint.setAttribute("role", "tooltip");
document.body.append(hint);
let hovered;
function hide() {
  hovered = null;
  if (hint.matches(":popover-open")) hint.hidePopover();
}
function show(el) {
  if (!el || el === hovered) return;
  hide();
  hovered = el;
  const cardAction = Object.keys(actions).find((key) =>
    el.classList.contains(key),
  );
  const fallback =
    el.dataset.hint ||
    el.title ||
    el.getAttribute("aria-label") ||
    el.labels?.[0]?.childNodes[0]?.textContent?.trim() ||
    el.textContent.trim();
  let [info, key] = commands[el.id] || [
    fallback,
    actions[cardAction] ||
      (el.type === "checkbox"
        ? "Space"
        : el.type === "range"
          ? "Arrow keys"
          : "Enter"),
  ];
  if (el.id === "group" && el.textContent === "Ungroup") {
    info = "Ungroup selected items";
    key = "Ctrl+Shift+G";
  }
  if (el.matches(".openPage")) info = "Edit this page or drag to reorder";
  if (!info) return;
  if (el.title) {
    el.dataset.hint = el.title;
    el.removeAttribute("title");
  }
  hint.textContent = info;
  const kbd = document.createElement("kbd");
  kbd.textContent = key.replace(
    "Ctrl",
    /Mac|iPhone|iPad/.test(navigator.platform) ? "Cmd" : "Ctrl",
  );
  hint.append(kbd);
  hint.showPopover();
  const r = el.getBoundingClientRect();
  hint.style.left =
    Math.max(
      5,
      Math.min(
        innerWidth - hint.offsetWidth - 5,
        r.left + (r.width - hint.offsetWidth) / 2,
      ),
    ) + "px";
  hint.style.top =
    (r.bottom + hint.offsetHeight + 10 < innerHeight
      ? r.bottom + 6
      : r.top - hint.offsetHeight - 6) + "px";
}
document.addEventListener("pointerover", (e) => {
  if (e.pointerType === "mouse")
    show(e.target.closest("button,select,input,#appLinks a"));
});
document.addEventListener("pointerout", (e) => {
  if (hovered && !hovered.contains(e.relatedTarget)) hide();
});
for (const event of ["pointerdown", "scroll", "focusout"])
  document.addEventListener(event, hide, true);
window.addEventListener("keydown", (e) => {
  const target = hovered;
  hide();
  if (
    e.defaultPrevented ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.shiftKey ||
    e.isComposing ||
    e.target.matches("input,select,textarea")
  )
    return;
  const key = e.key.toLowerCase();
  if ($("overview").open) {
    const card = (target || e.target).closest(".pageCard");
    const name = Object.keys(actions).find(
      (k) => actions[k].toLowerCase() === key,
    );
    if (name && card) {
      e.preventDefault();
      card.querySelector("." + name).click();
    }
    return;
  }
  if (document.querySelector("dialog[open]")) return;
  const apps = $("appLinks").matches(":popover-open");
  for (const [id, [, shortcut]] of Object.entries(commands)) {
    const el = $(id);
    if (
      shortcut.toLowerCase() !== key ||
      !el.getClientRects().length ||
      el.disabled
    )
      continue;
    if (apps && !el.closest("#appLinks") && id !== "apps") continue;
    if (e.repeat && el.tagName !== "SELECT") return;
    e.preventDefault();
    if (el.matches("input,select")) {
      el.focus();
      if (el.type === "number") el.select();
      else if (el.type === "checkbox") el.click();
      else if (el.showPicker) el.showPicker();
      else el.click();
    } else el.click();
    return;
  }
});
