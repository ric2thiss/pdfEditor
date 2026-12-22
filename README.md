# Paperik

A browser-based PDF editor built with Vite, PDF.js and pdf-lib. Files are processed locally. Appearance preferences and explicitly saved projects persist in the current browser.

## Run

Use Node 22.16 or later. Run `npm ci` and `npm run dev`. Run `npm test` with Chrome installed for the production build and browser smoke test.

## Vercel

Import this repository and select the Vite preset. Use `npm run build` and output directory `dist`. No environment variables or backend are required. Use HTTPS for file sharing and editing on phones.

## Projects and shortcuts

Open a PDF and use Add page (N) to insert a blank page after the current one. Use Save to keep an editable project in this browser's IndexedDB, including the source PDF and uploaded images. Home lists saved projects. Save again to update the current project. Clearing site data or closing a private browsing session can remove projects. Download a separate PDF for a portable copy.

- Use Ctrl on Windows or Linux and Command on Mac. Press + or - with that modifier to zoom, 0 to fit, S to save, C to copy, V to paste, D to duplicate, Z to undo and Shift+Z to redo. Modified scrolling also zooms.
- Shift-click added elements or use Multi-select. Use Ctrl/Cmd+G to group, drag any member to move the group, and press Ctrl/Cmd+Shift+G to ungroup. Delete removes the selection. Escape deselects.
- Draw with the pen or drag to create a shape. Custom shape closes a freehand outline. Choose Done to move or group drawings.
- Beside the page counter, choose Single (1), Show all (2) or Custom (3) to scroll through a range such as 1, 3-5. Filtering does not remove pages from export. Organize (G) shows a grid of page previews. Drag a thumbnail or its grip to reorder pages, or focus the grip and use the arrow keys. Use the controls below each page to insert a matching blank page, duplicate, rotate clockwise or delete. One page must remain. Choose Done or open a thumbnail to apply the changes together. Undo reverses the batch. The paper size button changes one page or the whole document.
- Drag to crop uploaded images and press Enter to apply. Reopen Edit to reset the crop or adjust background removal, which works best with solid backgrounds.

## Splitting PDFs

Choose Split PDF (4). Enter page numbers or ranges like 1, 3-5. Download one PDF in document order, or choose one PDF per page in a ZIP. Custom view preselects its visible pages. Splitting does not modify the open project.

## Editable copies and compression

Use Save, then Download editable .paperik. Reopen the file through the file picker or drop it on Home. A project contains the original PDF, uploaded images and edit data, including material removed from the visible document. Share an exported PDF instead when recipients do not need the source project. Undo history is session-only.

Compress compares the current PDF export with a light, balanced or strong compression pass. Supported RGB images may be downsampled and JPEG encoded. Text stays searchable. When a result is larger the original bytes are kept.

## Merging PDFs

Use Insert from PDF (7) to preview one or more unlocked PDFs. Select thumbnails to insert just those pages after the current page, in the order shown.

With a PDF open, choose Merge PDF (J) to append another unlocked PDF. Organize opens automatically. Drag pages into position and choose Done. Save keeps the editable project in this browser. Download exports the combined PDF.

## Scanned PDFs

Open a scanned PDF, choose OCR (0), then recognize the current page or all pages. Click a highlighted line to review the English text and correct spelling. Use Save to keep the recognized lines editable, or Download to export the PDF. Unchanged scan areas stay as images. Corrected lines use searchable text over a background patch, so the original pixels remain in the source image. This is not secure redaction.

Recognition runs locally in a Tesseract.js worker. The English model and recognition engine load from the app only when requested. Clear, upright printed text works best. Check recognition and alignment, especially with handwriting, colored backgrounds and dense layouts.

## Editing

Click supported text to show font, size, color and editing controls. Select a photo for Crop, Resize and Remove background. Layers (6) lists editable elements from front to back. Position changes their stacking order. Lock (9) protects the selection until you unlock it. In Multi-select, tap to toggle an element and drag a selected element to move the whole selection, grouped or ungrouped. Drag layer grips to reorder, use the pencil to rename, and use the eye to hide or show. Hidden elements stay in editable projects and are omitted from the visible PDF. Layer order, names, visibility and locks persist in editable projects. Original PDF content forms the base. Reformatting or repositioning supported original content in the stack converts it to an editable overlay.

Select a photo or shape to drag its corners or turn the rotation handle. Hold Shift to snap to 15-degree steps. Crop opens an adjustable frame with eight handles. Drag the frame to reposition it, then press Enter to apply. Cropping an embedded photo creates an editable raster copy.

- Choose a PDF or open the sample. Hold horizontal text for about half a second and release to edit, or continue dragging to move it.
- Add text, a drawn signature or an image. Drag to position. Tap an item to change its size, edit text, change the font or color, or delete it. Size controls image width for images and signatures.
- New text is saved as searchable PDF text. Paperik reuses a compatible page font or selects an embedded font. Choose Arimo, Tinos, Cousine, Lora, Nunito, Lato, Montserrat, Open Sans, Roboto, Playfair Display, Merriweather, Oswald or Raleway for portable formatting. The full fonts and their licenses are in public/fonts, sourced from the corresponding @expo-google-fonts packages.
- Use Select to highlight and copy text on the current page, then Done to return to editing. After reopening a downloaded PDF, hold a line to edit its wording.
- Download saves a new copy. The envelope opens the device share sheet when file sharing is available. Otherwise it downloads the file and offers to open an email draft for manual attachment.

## Limits

- Select an uploaded image and choose Resize, or click an embedded photo to resize it proportionally. Embedded image resizing supports direct axis-aligned image XObjects. Inline images, nested forms and skewed placements may not be selectable.

- Adding, duplicating, deleting or reordering pages rebuilds the exported page collection. Document-level features such as bookmarks and interactive forms may not carry over.

- Supported existing text is rewritten directly in the PDF page content. Replacements stay searchable and use the original font resource, size, color and baseline. Longer lines can overlap nearby content because the page does not reflow. This editor is not a secure redaction tool.
- Direct rewriting requires a horizontal text run that can be matched to its PDF drawing instructions. Complex encodings, inline images, nested forms, and separately positioned fragments can prevent matching. If a replacement needs characters the original font lacks, the editor tries a bundled font. For unmatched text it offers a visual correction over the original. The underlying text can remain searchable and the cover may be visible on textured backgrounds. This is not redaction. For scanned pages without a text layer, use OCR.
- Multiline additions reopen as separate PDF lines. The font picker applies before download. Reopened text uses its saved font, size and color. Drawings, signatures and images export as raster images. Previously rasterized text cannot be recovered.
- Signatures are drawings. Editing may invalidate an existing digital signature. Use unlocked PDFs. Large documents and images are subject to browser memory limits.
