# Choithram AI Review — Academic Document Intelligence

An AI-powered academic document review workspace built for **Choithram School, Manik Bagh, Indore**. Review lesson plans, HOD reports, question papers, worksheets, circulars, meeting minutes, and Excel snapshot matrices (`ECM/F/IC/02`) with interactive annotations, bilingual English/Hindi reports, and branded exports.

## Supported Input Formats
- **PDF (`.pdf`)** — Rendered with PDF.js, real text-coordinate highlights, low-text scanned PDF detection with multimodal Gemini vision analysis, and annotated PDF export via `pdf-lib`.
- **Word (`.docx`)** — Extracted via Mammoth.js, interactive preview, and corrected `.docx` export.
- **Excel & Spreadsheets (`.xlsx`, `.xls`, `.csv`)** — Parsed with SheetJS into multi-sheet interactive grids with cell-level highlighting (`cellRef`) and reviewed `.xlsx` export with an appended **AI Review Audit Log** sheet.
- **Images & Scans (`.png`, `.jpg`, `.jpeg`, `.webp`)** — Analyzed directly via Gemini multimodal vision.
- **Plain Text / Markdown (`.txt`, `.md`)** — Direct text review and comparison.

## Key Capabilities
1. **Main Dashboard**: Upload dropzone, KPI metrics, Recharts review analytics, recent review activity, and one-click sample Choithram Snapshot PDF preview.
2. **Three-Panel Interactive Workspace**: Page thumbnails / spreadsheet sheet switcher, multi-format document viewer with zoom/fit/search/fullscreen/compare mode, and interactive suggestion panel with Accept/Reject/Edit/Resolve, bulk actions, Undo/Redo, and grounded **Document Assistant** chat.
3. **23 Custom Review Parameters & Profiles**: Enable/disable criteria across Language, Formatting & Layout, Academic Quality, and Compliance with custom rules, weights, mandatory sections, and reusable profiles.
4. **Branded Bilingual Reports (English & Hindi)**: Live A4 template editor with official Choithram logo, custom header/footer upload, signatories block, **PDF Report**, **Word (.docx) Report**, **Annotated PDF / Reviewed XLSX**, and print-ready Devanagari PDF (`Noto Sans Devanagari`).
5. **Document Comparison**: Upload original and revised documents for direct line diff and AI revision compliance audit.
6. **Batch Review**: Process multiple documents sequentially with consolidated CSV summary export.

## Setup & Configuration

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Environment variables** (configure in `.env` or your hosting Secrets panel):
   - `GEMINI_API_KEY` — Required server-side Gemini API key (never exposed to the frontend).
   - `GEMINI_MODEL` — Optional model identifier (defaults to `gemini-helium`).

3. **Run in development**:
   ```bash
   npm run dev
   ```
   Starts the Express backend + Vite middleware on `http://localhost:3000`.

4. **Build for production**:
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

## Security & Privacy Notes
- All Gemini calls run strictly server-side with `store: false` (stateless processing).
- Uploaded document content is treated as untrusted data to protect against prompt injection.
- Document contents are never logged on the server and remain in ephemeral browser memory rather than permanent `localStorage`.
- Only non-sensitive settings, review profiles, and review history metadata are saved locally.
