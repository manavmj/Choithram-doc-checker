import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import { ActiveDocument, DocumentCategory, FileKind, PageTextData, SheetData } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function detectFileKind(fileName: string, mimeType = ''): FileKind | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') return 'pdf';
  if (
    lower.endsWith('.docx') ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.csv') ||
    mimeType.includes('spreadsheet') ||
    mimeType === 'application/vnd.ms-excel' ||
    mimeType === 'text/csv'
  ) {
    return 'excel';
  }
  if (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp') ||
    mimeType.startsWith('image/')
  ) {
    return 'image';
  }
  if (lower.endsWith('.txt') || lower.endsWith('.md') || mimeType.startsWith('text/')) {
    return 'text';
  }
  return null;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function columnIndexToLetter(index: number): string {
  let result = '';
  let n = index;
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export function sheetsToSummaryString(sheets: SheetData[]): string {
  const parts: string[] = [];
  for (const sheet of sheets) {
    parts.push(`--- Sheet: ${sheet.name} (${sheet.rows.length} rows) ---`);
    const maxRows = Math.min(sheet.rows.length, 200);
    for (let r = 0; r < maxRows; r++) {
      const row = sheet.rows[r] || [];
      const nonEmptyCells: string[] = [];
      for (let c = 0; c < Math.min(row.length, 40); c++) {
        const val = String(row[c] ?? '').trim();
        if (val) {
          nonEmptyCells.push(`[${sheet.name}!${columnIndexToLetter(c)}${r + 1}] ${val}`);
        }
      }
      if (nonEmptyCells.length > 0) {
        parts.push(nonEmptyCells.join(' | '));
      } else {
        parts.push(`[Row ${r + 1}: EMPTY]`);
      }
    }
    if (sheet.rows.length > maxRows) {
      parts.push(`... (${sheet.rows.length - maxRows} additional rows truncated for AI payload)`);
    }
  }
  return parts.join('\n').slice(0, 110000);
}

export async function renderPdfPagesToImages(
  data: Uint8Array,
  maxPages = 5,
  scale = 1.25
): Promise<{ pageNumber: number; mimeType: 'image/jpeg'; data: string }[]> {
  const loadingTask = pdfjsLib.getDocument({ data: data.slice() });
  const pdf = await loadingTask.promise;
  const count = Math.min(pdf.numPages, maxPages);
  const images: { pageNumber: number; mimeType: 'image/jpeg'; data: string }[] = [];

  for (let p = 1; p <= count; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) continue;
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    await page.render({ canvasContext: context, viewport, canvas }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const base64 = dataUrl.split(',')[1] || '';
    if (base64) {
      images.push({ pageNumber: p, mimeType: 'image/jpeg', data: base64 });
    }
  }
  await loadingTask.destroy();
  return images;
}

export async function parseDocumentFromUrl(
  url: string,
  baseDoc: ActiveDocument
): Promise<ActiveDocument> {
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error('Could not load sample PDF binary.');
  }
  const buffer = await resp.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  const bytes = new Uint8Array(buffer);
  const pageImagesBase64 = await renderPdfPagesToImages(bytes, 4, 1.35);

  // Extract real text from the PDF pages if not already populated
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  const pdf = await loadingTask.promise;
  const pagesText: PageTextData[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const textContent = await page.getTextContent();
    const pageStr = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    pagesText.push({
      pageNumber: p,
      text: pageStr || baseDoc.pagesText[p - 1]?.text || '',
      hasLowText: pageStr.length < 40,
    });
  }
  await loadingTask.destroy();

  return {
    ...baseDoc,
    fileArrayBufferBase64: base64,
    pageImagesBase64,
    pagesText: pagesText.some((p) => p.text.length > 60) ? pagesText : baseDoc.pagesText,
  };
}

export async function parseUploadedFile(
  file: File,
  category: DocumentCategory,
  onProgress?: (pct: number) => void
): Promise<ActiveDocument> {
  const fileKind = detectFileKind(file.name, file.type);
  if (!fileKind) {
    throw new Error(
      `Unsupported file format (${file.name}). Please upload PDF, DOCX, Excel (.xlsx/.xls/.csv), Image (PNG/JPG/WEBP), or TXT files.`
    );
  }

  onProgress?.(15);
  const buffer = await file.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  onProgress?.(35);

  const id = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();

  let pageCount = 1;
  let pagesText: PageTextData[] = [];
  let docxHtml: string | undefined;
  let sheets: SheetData[] | undefined;
  let pageImagesBase64: { pageNumber: number; mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; data: string }[] | undefined;
  let isScannedPdf = false;

  if (fileKind === 'pdf') {
    const bytes = new Uint8Array(buffer);
    const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
    const pdf = await loadingTask.promise;
    pageCount = pdf.numPages;

    let lowTextPages = 0;
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const text = tc.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      const hasLowText = text.length < 40;
      if (hasLowText) lowTextPages++;
      pagesText.push({ pageNumber: p, text, hasLowText });
    }
    await loadingTask.destroy();

    isScannedPdf = lowTextPages > 0 && lowTextPages >= Math.ceil(pageCount / 2);
    onProgress?.(65);

    // Capture up to 4 page images for visual layout checks & scanned PDF OCR via Gemini multimodal
    try {
      pageImagesBase64 = await renderPdfPagesToImages(bytes, 4, 1.25);
    } catch {
      // Proceed with text extraction if canvas rendering fails
    }
  } else if (fileKind === 'docx') {
    onProgress?.(55);
    const [htmlRes, textRes] = await Promise.all([
      mammoth.convertToHtml({ arrayBuffer: buffer.slice(0) }),
      mammoth.extractRawText({ arrayBuffer: buffer.slice(0) }),
    ]);
    docxHtml = htmlRes.value;
    const rawText = textRes.value.trim();
    // Estimate pseudo-pages (~2200 chars per A4 page) for reference mapping
    const chunks = rawText ? chunkTextByLength(rawText, 2400) : [''];
    pageCount = Math.max(1, chunks.length);
    pagesText = chunks.map((chunk, idx) => ({
      pageNumber: idx + 1,
      text: chunk,
      hasLowText: chunk.trim().length < 20,
    }));
  } else if (fileKind === 'excel') {
    onProgress?.(55);
    const wb = XLSX.read(buffer, { type: 'array' });
    sheets = wb.SheetNames.map((name) => {
      const ws = wb.Sheets[name];
      const rows = XLSX.utils.sheet_to_json<string[]>(ws, {
        header: 1,
        defval: '',
        blankrows: true,
        raw: false,
      });
      return {
        name,
        rows: rows.map((row) => (Array.isArray(row) ? row.map((c) => String(c ?? '')) : [])),
      };
    });
    pageCount = Math.max(1, sheets.length);
    pagesText = sheets.map((s, idx) => ({
      pageNumber: idx + 1,
      text: sheetsToSummaryString([s]),
    }));
  } else if (fileKind === 'image') {
    const safeMime: 'image/png' | 'image/jpeg' | 'image/webp' =
      file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')
        ? 'image/png'
        : file.type === 'image/webp' || file.name.toLowerCase().endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg';
    pageImagesBase64 = [{ pageNumber: 1, mimeType: safeMime, data: base64 }];
    pagesText = [{ pageNumber: 1, text: '', hasLowText: true }];
    isScannedPdf = true;
  } else {
    const decoder = new TextDecoder('utf-8');
    const text = decoder.decode(buffer);
    const chunks = text ? chunkTextByLength(text, 2400) : [''];
    pageCount = Math.max(1, chunks.length);
    pagesText = chunks.map((chunk, idx) => ({
      pageNumber: idx + 1,
      text: chunk,
    }));
  }

  onProgress?.(100);

  return {
    id,
    fileName: file.name,
    fileKind,
    mimeType: file.type || 'application/octet-stream',
    fileSize: file.size,
    uploadedAt: new Date().toISOString(),
    pageCount,
    metadata: {
      documentTitle: baseTitle || file.name,
      category,
      subject: '',
      classLevel: '',
      teacherName: '',
      department: '',
      academicSession: '2026–27',
      reviewerName: '',
    },
    fileArrayBufferBase64: base64,
    docxHtml,
    sheets,
    pagesText,
    pageImagesBase64,
    isScannedPdf,
  };
}

function chunkTextByLength(text: string, targetLength: number): string[] {
  const paragraphs = text.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = '';
  for (const p of paragraphs) {
    if ((current + '\n\n' + p).length > targetLength && current.length > 0) {
      chunks.push(current.trim());
      current = p;
    } else {
      current = current ? current + '\n\n' + p : p;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export async function extractPlainTextForComparison(file: File): Promise<{
  title: string;
  text: string;
}> {
  const doc = await parseUploadedFile(file, 'Other');
  const text =
    doc.fileKind === 'excel' && doc.sheets
      ? sheetsToSummaryString(doc.sheets)
      : doc.pagesText.map((p) => `[Page ${p.pageNumber}]\n${p.text}`).join('\n\n');
  return { title: file.name, text };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function sanitizeHtmlForPreview(rawHtml: string): string {
  // Strip script/style/iframe/event-handler attributes safely before rendering Mammoth DOCX HTML
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  doc.querySelectorAll('script, iframe, object, embed, link, meta').forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      if (attr.name.toLowerCase().startsWith('on')) {
        el.removeAttribute(attr.name);
      }
      if (
        (attr.name.toLowerCase() === 'href' || attr.name.toLowerCase() === 'src') &&
        attr.value.trim().toLowerCase().startsWith('javascript:')
      ) {
        el.removeAttribute(attr.name);
      }
    });
  });
  return doc.body.innerHTML;
}
