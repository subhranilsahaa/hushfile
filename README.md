# Hushfile

Share the file, not your details.

## Local setup
Open **Start Hushfile.cmd** on Windows and keep its window open. Stop with Ctrl+C. With dependencies installed and dist built, no internet is required.

On another machine use Node 24, npm ci, npm run check, then npm run preview. Visit http://127.0.0.1:4197/. Workers and WASM require HTTP. For static hosting serve dist/ on its own origin with application/wasm, no analytics or injected scripts. No deployment performed.

Choose up to 20 files, 50 MB each. A opens the picker, Delete removes the selection and Escape closes details. Review each row, select Show values, then clean. Download saves a single exported copy directly. With multiple copies, Download all creates a ZIP. Select a file to download it individually. Rename suggestions are optional. Appearance and the suggestion dismissal flag are the only preferences stored locally. Reload to discard the queue.

## Format matrix

All exports are Partial. Review before sharing. Wording, styling, annotations, watermarks, file structure, uninspected content and external records can still identify a source. Universal watermark preservation and anonymity cannot be guaranteed.

| Input | Behavior and evidence |
|---|---|
| DOCX | Clears selected properties, rebuilds ZIP with local 1980-01-01 dates and no archive comments. Handles common thumbnail links. Retains properties on field or binding detection. Mammoth recovered visible text from a generated sample. No Word rendering comparison. |
| DOC | Compound stream inspection only. Synthetic stream test. Fast saves cannot be verified. Save as DOCX in Word. |
| PDF | Removes Info and accessible Metadata links and prunes unreachable objects. Synthetic incremental revision test and PDF.js text and raster comparison on a simple page. May affect PDF/A. Embedded image streams, advanced forms, tagged files and OCR lack comprehensive checks. |
| JPEG, PNG, WebP | Segment edits with decoded pixel tests. Selected JPEG and WebP TIFF fields. JPEG artist removal and orientation tested. Compressed text, IPTC, PNG EXIF, thumbnails and ambiguous fields can remain. |
| XLSX, PPTX | Generated workbook and slide tests check properties and content. No full Office compatibility suite. |
| ODT, ODS, ODP, EPUB | Selected XML fields. Synthetic archive tests only. |
| SVG | Selected metadata elements. No preview. This is not an SVG sanitizer. |

## Architecture and limits

Vite, React, TypeScript and Tailwind. Serial workers inspect bytes, build a candidate and repeat the parser before export. Related formats share handlers. Verification covers targeted fields only. Findings may be grouped or truncated. Archive entry count, declared size and path checks, XML restrictions and timeouts reduce resource use. Avoid hostile files and large batches. ZIP downloads use memory.

PDF choice was a design comparison. A qpdf WASM rewrite could compact documents but would still need metadata policy. pdf-lib gives direct dictionary access and writer metadata controls. A normal save can retain orphan objects, so the code follows catalog references and prunes before saving. No qpdf benchmark was run.

The bundled Content Authenticity SDK reads PDF, DOCX and standalone images with remote manifest and OCSP fetching disabled. Credentialed images are unchanged by default. Choose Review credentials or select a queue row. In file details, choose Remove embedded C2PA manifest, confirm for that file, then select Clean files. A copy loses its embedded provenance. External records and watermarks may remain. Eligible layouts include a single PDF catalog C2PA_Manifest associated file with a matching flat attachment name tree, a DOCX META-INF/content_credential.c2pa part with its content type override, and standalone PNG caBX, WebP C2PA, single-segment JPEG APP11 and simple SVG c2pa:manifest stores are eligible. A separate SDK read must confirm absence after cleaning. Malformed, ambiguous, fragmented or unsupported stores are skipped. Trust is unknown. Document, nested and other signature checks use markers which can miss signatures or reject innocent files. Legacy DOC, nested credential removal, replacement and signing are unsupported. Save a separate DOCX copy in Word for inspection. Conversion can change layout or provenance. The JSON draft is unsigned. Keep signed originals. Audio, video, encryption and active objects cause skips where detected.

## Checks
- npm run check runs Biome correctness checks, TypeScript, Vitest and Vite.
- npx playwright test uses installed Microsoft Edge. Stop the preview first. Covers desktop and 360px mobile, local requests, signed PDF, DOCX and image copies, mixed queue, rename controls and ZIP output.
- Full WCAG, Lighthouse, comprehensive credential validation and production signing remain outstanding. This is a local prototype.




## Hidden watermarks

For DOCX and PDF, cleaning defaults to removing labeled watermark properties and PDF XMP metadata, plus PDF Watermark annotations explicitly flagged Hidden. Clear **Remove detected hidden watermarks** in file details to retain recognized marks. Word properties with possible field dependencies are retained. Visible and print-only annotations stay. This does not detect invisible encodings in images, typography, text or page content. Legacy DOC remains inspection only. Content Credentials require separate consent.

## Optional content cleanup

Select a PDF, DOCX or PNG in the queue and enable **Reduce hidden patterns in content** in its details before cleaning. This setting starts off for each file. It changes the exported copy and can affect colors, text selection, line wrapping and pagination. Review it alongside the original.

- PNG cleanup clears the least significant bit of 8-bit color samples in supported non-interlaced grayscale, RGB and alpha variants, preserving alpha. The same operation applies to supported PNGs in Word media. Animated, indexed and color-key transparency PNGs are skipped.
- DOCX cleanup targets small direct run adjustments in the body, headers, footers and notes. It resets tracking up to two twentieths of a point, baseline shifts up to half a point and width changes within one percentage point of 100%. It removes zero-width spaces and embedded BOM characters between ASCII letters or digits and replaces certain typographic spaces there with ordinary spaces.
- PDF cleanup covers simple page streams with small character spacing, word spacing, baseline, scale and kerning adjustments. It also clears the lowest color bit of supported 8-bit DeviceRGB image streams. Compressed JPEG data, masks, nested forms and complex or unsupported content streams may remain unchanged.

The cleaner applies fixed transformations, then repeats the checks on exported bytes. A change count does not prove a watermark was present. Font outlines, more significant bits, lossy image encodings, other languages and arbitrary watermark schemes are outside this coverage. This option does not promise anonymity or complete removal.


## Interface checks

Choose System, Light or Dark in Settings. On screens narrower than 768px, selecting a row opens a bottom sheet. The queue accepts additional files while scanning and removing a pending file cancels its work. Files that cannot be exported stay out of the ZIP.

The browser suite includes keyboard checks, targeted axe checks and synthetic credential fixtures. To capture the seven interface states in both themes at 375, 768 and 1440 pixels, set the environment variable CAPTURE_UI to 1 and run npx playwright test visual.spec.ts. Images are saved locally under qa-captures/.
