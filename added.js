import { degrees, drawText, PDFHexString, rgb } from "pdf-lib";

export const choices = [
  "Arimo",
  "Tinos",
  "Cousine",
  "Lora",
  "Nunito",
  "Lato",
  "Montserrat",
  "OpenSans",
  "Roboto",
  "PlayfairDisplay",
  "Merriweather",
  "Oswald",
  "Raleway",
];
const loaded = new Map();
export function loadFace(name) {
  if (!choices.includes(name)) throw Error("Unknown font");
  if (!loaded.has(name))
    loaded.set(
      name,
      (async () => {
        const response = await fetch("/fonts/" + name + ".ttf");
        if (!response.ok) throw Error("Font unavailable");
        const bytes = await response.arrayBuffer();
        const face = await new FontFace(name, bytes).load();
        document.fonts.add(face);
        return bytes;
      })().catch((e) => {
        loaded.delete(name);
        throw e;
      }),
    );
  return loaded.get(name);
}

export function canReuse(native, text) {
  return (
    !!native?.run.resource &&
    Array.from(text).every((c) => c === "\n" || native.map.has(c))
  );
}

export function textWriter(output) {
  const embedded = new Map();
  return async (page, view, o) => {
    const inherited = !o.choice || o.choice === "pdf";
    let font;
    if (inherited) {
      if (!canReuse(o.native, o.text))
        throw new RangeError(
          "Choose a font that supports all characters in your text.",
        );
    } else {
      if (!embedded.has(o.choice)) {
        const { default: fontkit } = await import("@pdf-lib/fontkit");
        output.registerFontkit(fontkit);
        // Embed the whole font so future edits can use characters absent from this line.
        const face = await output.embedFont(await loadFace(o.choice), {
          subset: false,
          features: { liga: false, clig: false },
        });
        embedded.set(o.choice, face);
      }
      font = embedded.get(o.choice);
      const supported = new Set(font.getCharacterSet());
      for (const c of o.text)
        if (c !== "\n" && !supported.has(c.codePointAt(0)))
          throw new RangeError(
            o.choice +
              " cannot display “" +
              c +
              "”. Edit the text or choose another font.",
          );
    }
    const color = rgb(
      ...o.ink
        .slice(1)
        .match(/../g)
        .map((v) => parseInt(v, 16) / 255),
    );
    for (const [i, line] of o.text.split("\n").entries()) {
      if (!line) continue;
      const [x, y] = view.convertToPdfPoint(
        o.x,
        o.y + o.baseline + i * o.size * (o.spacing ?? 1.25),
      );
      const opts = {
        x,
        y,
        size: o.size / view.scale,
        rotate: degrees(view.rotation),
        color,
      };
      if (inherited) {
        const hex = Array.from(line, (c) => o.native.map.get(c)).join("");
        page.pushOperators(
          ...drawText(PDFHexString.of(hex), {
            ...opts,
            font: o.native.run.resource,
            xSkew: degrees(0),
            ySkew: degrees(0),
          }),
        );
      } else page.drawText(line, { ...opts, font });
    }
  };
}
