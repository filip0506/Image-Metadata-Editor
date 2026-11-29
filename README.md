<!-- SPDX-License-Identifier: Apache-2.0 -->
# Image Metadata Editor

A browser-based application for viewing, editing, exporting, and selectively removing metadata from JPEG, PNG, and WebP images.

The application reads supported image files locally with ExifReader and piexifjs, then generates a new downloaded copy when metadata is saved or removed. It runs directly from the file system and does not require a server, package installation, or build step.

## Features

- **Metadata viewing:** Reads available tags from JPEG, PNG, and WebP files and separates editable values, read-only technical values, and Adobe Camera Raw or Lightroom development settings.

- **Metadata editing:** Provides fields for title, description, author, copyright, rights, credit, source, date, camera make and model, lens, software, keywords, comments, and GPS coordinates. It also supports custom tags and a Set to Now date helper.

- **Lossless saving:** Downloads edited or metadata-cleaned copies without overwriting the original file. JPEG handling uses piexifjs; PNG handling parses and writes raw chunks; WebP handling parses and writes RIFF chunks.

- **GPS-only clearing:** Removes GPS metadata while preserving other metadata in JPEG, PNG, and WebP files.

- **Metadata export:** Downloads a plain-text report with grouped, aligned labels and formatted GPS and edit-history values.

- **Image selection:** Supports file-picker selection and drag-and-drop upload for JPEG, PNG, and WebP files.

- **Interface:** Includes image preview, status notifications, responsive layout, and persistent light/dark theme selection.

- **Architecture:** Uses separate read/export and write modules loaded by classic `<script>` tags, preserving compatibility with `file://` URLs.

- **Deployment:** Runs by opening `index.html`; no framework, server, bundler, or external API is required.

## Technologies

- HTML5
- CSS with custom properties
- Vanilla JavaScript
- ExifReader through `lib/exif-reader.js`
- piexifjs 1.0.4 through `lib/piexif.js`
- Browser `File`, `Blob`, `ArrayBuffer`, `DataView`, `TextEncoder`, `TextDecoder`, and `localStorage` APIs

## Project Structure

```text
Image-Metadata-Editor/
├── index.html
├── README.md
├── README_TEMPLATE.md
├── SPEC.md
├── LICENSE
├── Third-Party Notices.md
├── css/
│   └── style.css
├── js/
│   ├── app.js
│   ├── metadata-read.js
│   └── metadata-write.js
├── lib/
│   ├── exif-reader.js
│   └── piexif.js
└── test/
    └── validation-samples/
```

`index.html` contains the application structure and loads the libraries and scripts in order.

`css/style.css` provides the responsive layout and light/dark theme variables.

`js/app.js` handles file selection, drag-and-drop, dynamic fields, theme selection, previews, downloads, and status messages.

`js/metadata-read.js` reads metadata, categorizes tags, and formats text exports.

`js/metadata-write.js` performs JPEG, PNG, and WebP binary output, full metadata removal, and GPS-only clearing.

`lib/exif-reader.js` and `lib/piexif.js` are local third-party libraries. The application loads both with classic script tags.

`test/validation-samples/` contains local JPEG, PNG, WebP, GIF, BMP, and TGA sample files used for manual validation. The application accepts JPEG, PNG, and WebP uploads.

## Getting Started

### 1. Download the project

Download or clone the repository and keep the directory structure unchanged. Local stylesheet and script paths depend on `css`, `js`, and `lib` remaining beside `index.html`.

### 2. Launch the application

Open `index.html` in a modern browser. No build or dependency installation is required. If your browser restricts local file access, serve the project directory with a local static web server.

> [!NOTE]
> Browser behavior can vary for local file downloads and some metadata formats. Verify saved copies before relying on them.

### 3. Use the application

1. Choose a JPEG, PNG, or WebP file or drop it onto the upload area.
2. Review the editable fields and read-only metadata sections.
3. Change values, add custom tags, or use Set to Now.
4. Save an edited copy, clear GPS only, remove all metadata, or export a text report.
5. Download files with the browser's normal download behavior.

Edited and stripped files use generated copy names such as `edited_<filename>` or `clean_<filename>`. Exported reports use `<filename>_metadata.txt`.

## Privacy

Selected files are processed in the browser. The implementation does not upload images or metadata to an external API or server.

Saving or clearing metadata creates a browser download copy. The original file is not overwritten by this application.

## Testing

The repository includes local validation samples in `test/validation-samples/`, including JPEG, PNG, and WebP images. There is no automated test runner or package manifest in the repository.

Validation is performed by opening `index.html`, selecting representative files, checking displayed metadata, and using the save, GPS-clear, and export actions. The sample set also includes unsupported formats, but the editor's accepted upload types are JPEG, PNG, and WebP.

Passing manual checks does not guarantee identical metadata handling across every browser or image encoder.

## Known Limitations

- The upload interface accepts JPEG, PNG, and WebP files.
- Metadata support varies by image contents and ExifReader or piexifjs parsing behavior.
- Some proprietary, binary, malformed, or application-specific tags may be read-only or unavailable.
- PNG GPS clearing uses XMP and `eXIf` handling and may not remove every proprietary metadata representation.
- WebP output depends on valid source dimensions and chunk structure.
- No automated test suite or cross-browser compatibility matrix is included.

## AI-Assisted Development

AI coding tools contributed to the implementation and documentation. Code and generated image copies should be reviewed and verified before use.

## License

The original project code and documentation are licensed under the Apache License 2.0. See [LICENSE](LICENSE).

## Third-Party Components

**piexifjs 1.0.4:** MIT licensed; its copyright and license notice are included at the start of `lib/piexif.js`.

**ExifReader:** MPL-2.0 licensed and distributed locally in `lib/exif-reader.js`.

See [Third-Party Notices.md](Third-Party%20Notices.md) for component, copyright, source, and license details.
