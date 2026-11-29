# Project Specification: Offline Local Image Metadata Editor

## 1. Code Style & Readability Rules (Strict)
- **Keep It Beginner-Friendly:** Write plain, straightforward JavaScript. Avoid clever one-liners, dense ternary chains, complex regexes, or advanced functional programming tricks.
- **Small, Single-Purpose Functions:** Break logic into short functions (around 15–30 lines each) with clear, descriptive names (e.g., `renderEditableFields()`, `exportMetadataToTxt()`, `toggleDarkMode()`).
- **Clear Comments:** Add plain-English comments above each section and function explaining *what* it does and *why*, especially around binary/byte operations for PNG and WebP.
- **No Over-Engineering:** Do not introduce classes, state-management abstractions, custom event buses, or unnecessary helper wrappers. Use simple variables, `if/else` statements, and `for` loops.
- **Readable HTML & CSS:** Use clear, descriptive class and ID names (`#darkModeBtn`, `#exportTxtBtn`) and avoid overly nested CSS selectors.

---

## 2. Architecture & Technical Constraints
- **100% Offline & Zero-Server (`file://` protocol):** Must run by double-clicking `index.html` directly in any browser without a local server, Node.js, or bundlers.
- **Classic Scripts Only:** Use standard `<script src="...">` tags loaded at the bottom of `index.html`. **Never** use `type="module"`, `import`/`export`, or `fetch()` on local relative paths (which trigger CORS errors on `file://`).
- **Lossless Image Saving:** Never draw images onto `<canvas>` (`toBlob`/`toDataURL`) to save them, as it strips metadata and degrades image quality. Manipulate raw binary `ArrayBuffer` / `Uint8Array` chunks directly.
- **File Separation:**
  - `index.html` — Semantic HTML structure
  - `css/style.css` — Responsive layout and CSS variables for Light/Dark themes
  - `lib/piexif.js` & `lib/exif-reader.js` — Local third-party libraries
  - `js/metadata-read.js` — Metadata reading, tag categorization, and `.txt` export formatting
  - `js/metadata-write.js` — Binary chunk parsing, EXIF/PNG/WebP writing, metadata removal, and GPS clearing
  - `js/app.js` — DOM events, dynamic form generation, theme toggle, image preview, and downloads

---

## 3. Core Features to Implement

### A. Smart Metadata Viewing & Editing
- **Read All Metadata:** Parse all readable tags from **JPEG, PNG, and WebP** files using `ExifReader`.
- **Smart Form Grouping (Avoid Clutter):**
  - **Editable Fields:** Display human-editable text, date, and location tags as form inputs (e.g., Author/Artist, Description/Title, Copyright, Rights/License, Credit, Source, Date Taken, Camera Make, Camera Model, Lens, Software, User Comment, Keywords, GPS Latitude/Longitude).
  - **Read-Only Hardware & File Info:** Display technical properties (`Dimensions`, `Color Space`, `Bit Depth`, `ISO`, `ExposureTime`, `FNumber`, `FocalLength`) in a clean read-only section.
  - **Filter Out Editor Noise:** Separate internal Adobe Camera Raw / Lightroom slider parameters (e.g., `ParametricShadows`, `HueAdjustmentRed`, `ToneCurvePV2012`, `ColorGrade*`, `PointColors`) and binary blobs (`MakerNote`, `Thumbnail`) into a collapsible "Raw / Development Settings" section so they never clutter the main edit form.
- **Helpful Controls:**
  - **"Set to Now"** button next to date fields (formats current timestamp as `YYYY:MM:DD HH:MM:SS`).
  - **"Add Custom Tag"** button to add common metadata fields even if the image started with none.
  - **"Clear GPS Only"** button alongside **"Remove All Metadata"**.

### B. Safe Non-Destructive Saving (Copy Only)
- **Never Overwrite Original:** Saving or stripping metadata must always generate a new in-memory `Blob` and download it as a copy (`edited_<original_filename>` or `clean_<original_filename>`).
- **Format-Specific Integrity:**
  - **JPEG:** Read/write/remove EXIF via `piexif.js`.
  - **PNG:** Strip old `tEXt`/`iTXt`/`zTXt`/`eXIf` chunks and inject updated `tEXt` chunks with valid CRC32 checksums before `IEND`.
  - **WebP:** Strip old `EXIF`/`XMP ` chunks, append the updated `EXIF` chunk, and ensure the `VP8X` extended header flag is set so Windows Explorer and macOS Finder recognize the new metadata natively.

### C. Cleanly Formatted `.txt` Metadata Export
- Add an **"Export Metadata (.txt)"** button that downloads `<original_filename>_metadata.txt`.
- **Formatting Rules for the `.txt` File:**
  - **Grouped Sections:** Organize into clear headers: `=== FILE INFO ===`, `=== AUTHOR & COPYRIGHT ===`, `=== CAMERA & EXPOSURE ===`, `=== GPS LOCATION ===`, `=== EDIT HISTORY ===`, and `=== OTHER TAGS ===` (with Adobe Camera Raw slider parameters placed at the bottom under `=== RAW / DEVELOPMENT SETTINGS ===`).
  - **Skip Empty Values:** Omit any tag with an empty or whitespace-only value.
  - **Aligned Labels:** Pad key names with spaces so values line up cleanly in monospace text editors.
  - **Multi-Line & History Formatting:** Indent multi-line text (like license notices) cleanly on new lines under the key, and split semicolon-separated `History` or `Look` strings into indented bullet lines (`  - ...`) instead of one long horizontal line.
  - **Readable GPS:** Format GPS coordinates cleanly (e.g., `50° 19' 47.30" N (50.329806)`).

### D. Light & Dark Mode Toggle
- Add a **Light / Dark Mode toggle button** in the header.
- Implement theming using CSS custom properties (`:root` and `[data-theme="dark"]`) in `css/style.css`.
- Save the chosen theme in `localStorage` (with fallback to `prefers-color-scheme`).

### E. Usability & Drag-and-Drop
- Support both clicking **"Choose Image"** and **dragging & dropping** a JPG, PNG, or WebP file onto the upload area.
- Display a clear status notification banner whenever an image is saved, stripped, or exported to `.txt`.