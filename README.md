# Paperink

A browser-based PDF editor built with Vite, PDF.js and pdf-lib. Files are processed locally. Only appearance preferences persist across reloads.

## Run

Use Node 22.16 or later. Run `npm ci` and `npm run dev`. Run `npm test` with Chrome installed for the production build and browser smoke test.

## Vercel

Import this repository and select the Vite preset. Use `npm run build` and output directory `dist`. No environment variables or backend are required. Use HTTPS for file sharing and editing on phones.

## Editing

- Choose a PDF or open the sample. Hold horizontal text for about half a second and release to edit, or continue dragging to move it.
- Add text, a drawn signature or an image. Drag to position. Tap an item to change its size, edit text, change the font or color, or delete it. Size controls image width for images and signatures.
- New text is saved as searchable PDF text. Paperink reuses a compatible page font or selects an embedded font. Choose Arimo, Tinos, Cousine, Lora or Nunito for portable formatting. The full fonts and their licenses are in public/fonts, sourced from the corresponding @expo-google-fonts packages.
- Use Select to highlight and copy text on the current page, then Done to return to editing. After reopening a downloaded PDF, hold a line to edit its wording.
- Download saves a new copy. The envelope opens the device share sheet when file sharing is available. Otherwise it downloads the file and offers to open an email draft for manual attachment.

## Limits

- Supported existing text is rewritten directly in the PDF page content. Replacements stay searchable and use the original font resource, size, color and baseline. Longer lines can overlap nearby content because the page does not reflow. This editor is not a secure redaction tool.
- Editing requires a horizontal text run that can be matched to its PDF drawing instructions. Complex encodings, inline images, nested forms, and separately positioned fragments can prevent matching. Missing font characters are flagged instead of substituting a different typeface. Scanned pages, outlines and rotated text can still receive overlays but have no supported editable text layer. There is no OCR.
- Multiline additions reopen as separate PDF lines. The font picker applies before download. Reopened text uses its saved font, size and color. Only signatures and images export as images. Previously rasterized text cannot be recovered.
- Signatures are drawings. Editing may invalidate an existing digital signature. Use unlocked PDFs. Large documents and images are subject to browser memory limits.
