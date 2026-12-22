import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Search,
  Columns2,
  FileSpreadsheet,
  AlertTriangle,
} from 'lucide-react';
import { ActiveDocument, ReviewIssue } from '../types';
import {
  base64ToUint8Array,
  columnIndexToLetter,
  sanitizeHtmlForPreview,
} from '../utils/documentParser';

interface HighlightBox {
  issueId: string;
  group: ReviewIssue['highlightGroup'];
  left: number; // percent
  top: number;
  width: number;
  height: number;
}

interface DocumentViewerProps {
  doc: ActiveDocument;
  currentPage: number;
  onPageChange: (page: number) => void;
  issues: ReviewIssue[];
  activeIssueId: string | null;
  onSelectIssue: (issue: ReviewIssue) => void;
  compareMode: boolean;
  onToggleCompareMode: () => void;
  onThumbnailsReady?: (thumbs: { pageNumber: number; dataUrl: string }[]) => void;
}

function getHighlightClass(group: ReviewIssue['highlightGroup'], isActive: boolean): string {
  const base =
    group === 'critical'
      ? 'highlight-critical'
      : group === 'grammar'
        ? 'highlight-grammar'
        : group === 'formatting'
          ? 'highlight-formatting'
          : 'highlight-content';
  return `${base} ${isActive ? 'highlight-active' : ''}`;
}

export function DocumentViewer({
  doc,
  currentPage,
  onPageChange,
  issues,
  activeIssueId,
  onSelectIssue,
  compareMode,
  onToggleCompareMode,
  onThumbnailsReady,
}: DocumentViewerProps) {
  const [zoom, setZoom] = useState(1);
  const [fitMode, setFitMode] = useState<'width' | 'page' | 'custom'>('width');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchMatchCount, setSearchMatchCount] = useState<number>(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfProxy, setPdfProxy] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [canvasDims, setCanvasDims] = useState({ width: 0, height: 0 });
  const [highlightBoxes, setHighlightBoxes] = useState<HighlightBox[]>([]);

  const pageIssues = useMemo(
    () => issues.filter((i) => i.pageNumber === currentPage),
    [issues, currentPage]
  );

  // Load PDF document proxy when PDF changes
  useEffect(() => {
    let active = true;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    setPdfError(null);

    if (doc.fileKind !== 'pdf') {
      setPdfProxy(null);
      return;
    }

    const load = async () => {
      try {
        if (doc.fileArrayBufferBase64) {
          loadingTask = pdfjsLib.getDocument({ data: base64ToUint8Array(doc.fileArrayBufferBase64) });
        } else if (doc.fileUrl) {
          loadingTask = pdfjsLib.getDocument({ url: doc.fileUrl });
        } else {
          setPdfError('PDF binary is unavailable in this session.');
          return;
        }
        const loadedProxy = await loadingTask.promise;
        if (!active) {
          loadingTask.destroy();
          return;
        }
        setPdfProxy(loadedProxy);

        // Generate lightweight page thumbnails
        if (onThumbnailsReady) {
          const thumbs: { pageNumber: number; dataUrl: string }[] = [];
          const count = Math.min(loadedProxy.numPages, 20);
          for (let p = 1; p <= count; p++) {
            const pg = await loadedProxy.getPage(p);
            const vp = pg.getViewport({ scale: 0.22 });
            const c = document.createElement('canvas');
            c.width = Math.floor(vp.width);
            c.height = Math.floor(vp.height);
            const ctx = c.getContext('2d');
            if (ctx) {
              await pg.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
              thumbs.push({ pageNumber: p, dataUrl: c.toDataURL('image/jpeg', 0.72) });
            }
          }
          if (active) onThumbnailsReady(thumbs);
        }
      } catch (err) {
        if (active) {
          setPdfError(err instanceof Error ? err.message : 'Unable to render PDF.');
        }
      }
    };

    load();
    return () => {
      active = false;
      if (loadingTask) loadingTask.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id, doc.fileKind, doc.fileArrayBufferBase64, doc.fileUrl]);

  // Render active PDF page + compute real text-coordinate highlight boxes
  useEffect(() => {
    if (!pdfProxy || !pdfCanvasRef.current || !scrollAreaRef.current) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderPage = async () => {
      try {
        const safePage = Math.max(1, Math.min(pdfProxy.numPages, currentPage));
        const page = await pdfProxy.getPage(safePage);
        const baseViewport = page.getViewport({ scale: 1 });
        const availW = Math.max(320, (scrollAreaRef.current?.clientWidth || 720) - 48);
        const availH = Math.max(400, (scrollAreaRef.current?.clientHeight || 640) - 48);

        let scale = zoom;
        if (fitMode === 'width') scale = availW / baseViewport.width;
        else if (fitMode === 'page') scale = Math.min(availW / baseViewport.width, availH / baseViewport.height);

        const viewport = page.getViewport({ scale });
        const canvas = pdfCanvasRef.current;
        if (!canvas || cancelled) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        setCanvasDims({ width: Math.floor(viewport.width), height: Math.floor(viewport.height) });

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderTask = page.render({ canvasContext: ctx, viewport, canvas });
        await renderTask.promise;

        // Verified text matching against PDF.js textContent items
        const textContent = await page.getTextContent();
        if (cancelled) return;

        const boxes: HighlightBox[] = [];
        const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
        const searchQ = norm(searchTerm);
        let searchCount = 0;

        const items = textContent.items
          .map((item) => {
            if (!('str' in item) || !item.str.trim()) return null;
            const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
            const h = Math.hypot(tx[2], tx[3]) || (item.height || 10) * scale;
            const w = item.width * scale;
            return {
              str: item.str,
              normStr: norm(item.str),
              left: (tx[4] / viewport.width) * 100,
              top: ((tx[5] - h) / viewport.height) * 100,
              width: Math.max(2, (w / viewport.width) * 100),
              height: Math.max(1.2, ((h * 1.2) / viewport.height) * 100),
            };
          })
          .filter(Boolean) as Array<{
          str: string;
          normStr: string;
          left: number;
          top: number;
          width: number;
          height: number;
        }>;

        if (searchQ) {
          for (const it of items) {
            if (it.normStr.includes(searchQ)) {
              searchCount++;
              boxes.push({
                issueId: `__search__${searchCount}`,
                group: 'formatting',
                left: it.left,
                top: it.top,
                width: it.width,
                height: it.height,
              });
            }
          }
        }
        setSearchMatchCount(searchCount);

        for (const issue of pageIssues) {
          if (!issue.originalText || issue.originalText.trim().length < 4) continue;
          const targetWords = norm(issue.originalText)
            .split(' ')
            .filter((w) => w.length > 2)
            .slice(0, 4);
          if (targetWords.length === 0) continue;

          // Match exact PDF item containing snippet or significant consecutive token
          const needle = norm(issue.originalText).slice(0, 24);
          let matched = false;
          for (const it of items) {
            if (it.normStr.length >= 4 && (needle.includes(it.normStr) || it.normStr.includes(needle))) {
              boxes.push({
                issueId: issue.id,
                group: issue.highlightGroup,
                left: it.left,
                top: it.top,
                width: it.width,
                height: it.height,
              });
              matched = true;
            }
          }
          if (!matched) {
            for (const it of items) {
              if (targetWords.some((w) => w.length >= 5 && it.normStr.includes(w))) {
                boxes.push({
                  issueId: issue.id,
                  group: issue.highlightGroup,
                  left: it.left,
                  top: it.top,
                  width: it.width,
                  height: it.height,
                });
                break;
              }
            }
          }
        }

        if (!cancelled) setHighlightBoxes(boxes);
      } catch (err) {
        if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
          setPdfError(err instanceof Error ? err.message : 'PDF render failed.');
        }
      }
    };

    renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfProxy, currentPage, zoom, fitMode, pageIssues, searchTerm]);

  // Search count for non-PDF text
  useEffect(() => {
    if (doc.fileKind === 'pdf') return;
    if (!searchTerm.trim()) {
      setSearchMatchCount(0);
      return;
    }
    const q = searchTerm.toLowerCase();
    const raw =
      doc.fileKind === 'excel' && doc.sheets
        ? JSON.stringify(doc.sheets[currentPage - 1]?.rows || '')
        : doc.pagesText[currentPage - 1]?.text || '';
    const count = raw.toLowerCase().split(q).length - 1;
    setSearchMatchCount(Math.max(0, count));
  }, [searchTerm, doc, currentPage]);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const handler = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  // Build highlighted text paragraphs for DOCX / Text / Compare mode
  const renderHighlightedText = (text: string, isReviewedVersion: boolean) => {
    if (!text) {
      return (
        <p className="text-sm italic text-slate-400">
          No extractable text on this page. Check visual scan analysis.
        </p>
      );
    }

    if (isReviewedVersion) {
      let updated = text;
      const accepted = issues.filter(
        (i) =>
          (i.status === 'accepted' || i.status === 'resolved') &&
          i.originalText.trim().length > 0 &&
          (i.pageNumber === currentPage || doc.fileKind === 'docx')
      );
      for (const iss of accepted) {
        const rep = iss.editedCorrection || iss.suggestedCorrection;
        if (rep && updated.includes(iss.originalText)) {
          updated = updated.replace(iss.originalText, `[[CORR_START]]${rep}[[CORR_END]]`);
        }
      }
      const segments = updated.split(/(\[\[CORR_START\]\].*?\[\[CORR_END\]\])/g);
      return (
        <div className="whitespace-pre-wrap text-[14px] leading-relaxed text-slate-800 dark:text-slate-200">
          {segments.map((seg, idx) => {
            if (seg.startsWith('[[CORR_START]]') && seg.endsWith('[[CORR_END]]')) {
              return (
                <mark
                  key={idx}
                  className="rounded bg-emerald-100 px-0.5 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-200"
                >
                  {seg.replace('[[CORR_START]]', '').replace('[[CORR_END]]', '')}
                </mark>
              );
            }
            return <React.Fragment key={idx}>{seg}</React.Fragment>;
          })}
        </div>
      );
    }

    // Highlight active/all issues with verified substring matches
    const markers: Array<{ start: number; end: number; issue: ReviewIssue }> = [];
    for (const iss of pageIssues) {
      if (!iss.originalText || iss.originalText.trim().length < 3) continue;
      const idx = text.indexOf(iss.originalText);
      if (idx !== -1) {
        markers.push({ start: idx, end: idx + iss.originalText.length, issue: iss });
      }
    }
    markers.sort((a, b) => a.start - b.start);

    const parts: React.ReactNode[] = [];
    let cursor = 0;
    for (const m of markers) {
      if (m.start < cursor) continue;
      if (m.start > cursor) {
        parts.push(<React.Fragment key={`t-${cursor}`}>{text.slice(cursor, m.start)}</React.Fragment>);
      }
      const isActive = m.issue.id === activeIssueId;
      parts.push(
        <mark
          key={m.issue.id}
          onClick={() => onSelectIssue(m.issue)}
          title={`${m.issue.category}: ${m.issue.explanation}`}
          className={`cursor-pointer rounded-sm px-0.5 text-inherit transition-all ${getHighlightClass(
            m.issue.highlightGroup,
            isActive
          )}`}
        >
          {text.slice(m.start, m.end)}
        </mark>
      );
      cursor = m.end;
    }
    if (cursor < text.length) {
      parts.push(<React.Fragment key={`t-${cursor}`}>{text.slice(cursor)}</React.Fragment>);
    }

    return (
      <div className="whitespace-pre-wrap text-[14px] leading-relaxed text-slate-800 dark:text-slate-200">
        {parts}
      </div>
    );
  };

  const activeSheet = doc.sheets?.[Math.max(0, currentPage - 1)];
  const totalPages =
    doc.fileKind === 'excel' ? Math.max(1, doc.sheets?.length || 1) : doc.pageCount;

  const findCellIssue = (rowIdx: number, colIdx: number, cellText: string): ReviewIssue | undefined => {
    const ref = `${columnIndexToLetter(colIdx)}${rowIdx + 1}`;
    const byRef = issues.find(
      (i) =>
        (!i.sheetName || i.sheetName === activeSheet?.name) &&
        i.cellRef?.toUpperCase() === ref.toUpperCase()
    );
    if (byRef) return byRef;
    if (cellText && cellText.length >= 4) {
      return issues.find(
        (i) =>
          i.originalText &&
          i.originalText.trim().length >= 4 &&
          cellText.includes(i.originalText.trim())
      );
    }
    return undefined;
  };

  return (
    <div
      ref={containerRef}
      className="flex h-full min-h-0 flex-1 flex-col bg-slate-100 dark:bg-slate-950"
    >
      {/* Viewer Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        {/* Page / Sheet navigation */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            aria-label="Previous page"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[82px] text-center font-mono text-xs font-medium tabular-nums text-slate-700 dark:text-slate-200">
            {doc.fileKind === 'excel' ? `Sheet ${currentPage}/${totalPages}` : `Page ${currentPage}/${totalPages}`}
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            aria-label="Next page"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-slate-700 dark:bg-slate-950">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search text..."
            className="w-28 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none sm:w-36 dark:text-slate-200"
          />
          {searchTerm && (
            <span className="font-mono text-[10px] text-slate-500 tabular-nums">
              {searchMatchCount}
            </span>
          )}
        </div>

        {/* Zoom & Fit & Mode Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setFitMode('custom');
              setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))));
            }}
            title="Zoom out"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="w-11 text-center font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
            {fitMode === 'width' ? 'Fit W' : fitMode === 'page' ? 'Fit P' : `${Math.round(zoom * 100)}%`}
          </span>
          <button
            type="button"
            onClick={() => {
              setFitMode('custom');
              setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))));
            }}
            title="Zoom in"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setFitMode('width')}
            className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              fitMode === 'width'
                ? 'bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Fit Width
          </button>
          <button
            type="button"
            onClick={() => setFitMode('page')}
            className={`hidden rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap sm:inline-block ${
              fitMode === 'page'
                ? 'bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Fit Page
          </button>
          <button
            type="button"
            onClick={onToggleCompareMode}
            title="Toggle Original vs Reviewed view"
            className={`ml-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
              compareMode
                ? 'bg-[#0F294A] text-white dark:bg-blue-600'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Compare</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            title="Toggle fullscreen"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Document Viewport */}
      <div ref={scrollAreaRef} className="relative flex-1 overflow-auto p-4 sm:p-6">
        {doc.isScannedPdf && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Low extractable text detected. Rendered page images are analyzed directly using Gemini multimodal vision.
            </span>
          </div>
        )}

        {/* PDF Preview */}
        {doc.fileKind === 'pdf' && !compareMode && (
          <div className="flex justify-center">
            {pdfError ? (
              <div className="rounded-xl border border-red-200 bg-white p-6 text-sm text-red-700 dark:border-red-900/50 dark:bg-slate-900 dark:text-red-300">
                {pdfError}
              </div>
            ) : (
              <div
                className="relative bg-white shadow-md"
                style={{
                  width: canvasDims.width ? `${canvasDims.width}px` : undefined,
                  height: canvasDims.height ? `${canvasDims.height}px` : undefined,
                }}
              >
                <canvas ref={pdfCanvasRef} className="block" />
                {/* Coordinate-mapped highlight overlays */}
                {highlightBoxes.map((box, i) => {
                  const isSearch = box.issueId.startsWith('__search__');
                  const iss = !isSearch ? issues.find((x) => x.id === box.issueId) : undefined;
                  const isActive = !isSearch && box.issueId === activeIssueId;
                  return (
                    <button
                      key={`${box.issueId}-${i}`}
                      type="button"
                      onClick={() => iss && onSelectIssue(iss)}
                      title={iss ? `${iss.id}: ${iss.category}` : 'Search match'}
                      style={{
                        left: `${box.left}%`,
                        top: `${box.top}%`,
                        width: `${box.width}%`,
                        height: `${box.height}%`,
                      }}
                      className={`absolute rounded-[2px] transition-opacity ${
                        isSearch
                          ? 'bg-yellow-300/45 border border-yellow-600/60 pointer-events-none'
                          : `${getHighlightClass(box.group, isActive)} cursor-pointer hover:opacity-90`
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Side-by-side Original vs Reviewed mode for PDF/DOCX/Text */}
        {compareMode && doc.fileKind !== 'excel' && (
          <div className="mx-auto grid max-w-[1120px] grid-cols-1 gap-4 xl:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 border-b border-slate-200 pb-2 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:text-slate-300">
                Original Extracted Text · Page {currentPage}
              </div>
              {renderHighlightedText(doc.pagesText[currentPage - 1]?.text || '', false)}
            </div>
            <div className="rounded-xl border border-emerald-200 bg-white p-5 shadow-sm dark:border-emerald-900/50 dark:bg-slate-900">
              <div className="mb-3 border-b border-emerald-200 pb-2 text-xs font-semibold text-emerald-700 dark:border-emerald-900/50 dark:text-emerald-400">
                Reviewed Preview (Accepted Corrections Applied)
              </div>
              {renderHighlightedText(doc.pagesText[currentPage - 1]?.text || '', true)}
            </div>
          </div>
        )}

        {/* Excel / Spreadsheet Grid Preview */}
        {doc.fileKind === 'excel' && activeSheet && (
          <div className="mx-auto max-w-full">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Sheet: {activeSheet.name}</span>
                <span className="text-slate-400">·</span>
                <span className="font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                  {activeSheet.rows.length} rows
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {doc.sheets?.map((s, idx) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => onPageChange(idx + 1)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                      idx + 1 === currentPage
                        ? 'bg-[#0F294A] text-white dark:bg-blue-600'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-auto rounded-lg border border-slate-300 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800">
                    <th className="sticky left-0 z-10 w-10 border-b border-r border-slate-300 bg-slate-100 px-2 py-1.5 text-center font-mono text-[10px] text-slate-500 dark:border-slate-700 dark:bg-slate-800">
                      #
                    </th>
                    {Array.from({
                      length: Math.max(
                        1,
                        ...activeSheet.rows.slice(0, 100).map((r) => r.length)
                      ),
                    }).map((_, cIdx) => (
                      <th
                        key={cIdx}
                        className="min-w-[120px] max-w-[260px] border-b border-r border-slate-300 px-2.5 py-1.5 text-center font-mono text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        {columnIndexToLetter(cIdx)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {activeSheet.rows.slice(0, 150).map((row, rIdx) => {
                    const maxCols = Math.max(
                      1,
                      ...activeSheet.rows.slice(0, 100).map((r) => r.length)
                    );
                    return (
                      <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="sticky left-0 z-10 border-b border-r border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-mono text-[10px] text-slate-500 tabular-nums dark:border-slate-700 dark:bg-slate-900">
                          {rIdx + 1}
                        </td>
                        {Array.from({ length: maxCols }).map((_, cIdx) => {
                          const cellVal = String(row[cIdx] ?? '');
                          const matchedIssue = findCellIssue(rIdx, cIdx, cellVal);
                          const isActive = matchedIssue?.id === activeIssueId;
                          const displayVal =
                            compareMode &&
                            matchedIssue &&
                            (matchedIssue.status === 'accepted' || matchedIssue.status === 'resolved') &&
                            matchedIssue.originalText &&
                            cellVal.includes(matchedIssue.originalText)
                              ? cellVal.replace(
                                  matchedIssue.originalText,
                                  matchedIssue.editedCorrection || matchedIssue.suggestedCorrection
                                )
                              : cellVal;
                          return (
                            <td
                              key={cIdx}
                              onClick={() => matchedIssue && onSelectIssue(matchedIssue)}
                              title={
                                matchedIssue
                                  ? `${columnIndexToLetter(cIdx)}${rIdx + 1} · ${matchedIssue.category}: ${matchedIssue.explanation}`
                                  : `${columnIndexToLetter(cIdx)}${rIdx + 1}`
                              }
                              className={`max-w-[260px] break-words border-b border-r border-slate-200 px-2.5 py-1.5 align-top text-slate-800 dark:border-slate-800 dark:text-slate-200 ${
                                matchedIssue
                                  ? `cursor-pointer ${getHighlightClass(matchedIssue.highlightGroup, isActive)}`
                                  : ''
                              } ${
                                searchTerm && cellVal.toLowerCase().includes(searchTerm.toLowerCase())
                                  ? 'bg-yellow-100/80 dark:bg-yellow-900/40'
                                  : ''
                              }`}
                            >
                              {displayVal}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* DOCX / Text Preview */}
        {(doc.fileKind === 'docx' || doc.fileKind === 'text') && !compareMode && (
          <div
            className="mx-auto max-w-[820px] rounded-xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            style={{
              transform: fitMode === 'custom' ? `scale(${zoom})` : undefined,
              transformOrigin: 'top center',
            }}
          >
            <div className="mb-6 border-b border-slate-200 pb-3 dark:border-slate-800">
              <div className="font-display text-lg font-bold text-[#0F294A] dark:text-white">
                {doc.metadata.documentTitle}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {doc.metadata.category} · Page {currentPage} of {totalPages}
              </div>
            </div>
            {doc.fileKind === 'docx' && doc.docxHtml && pageIssues.length === 0 && !searchTerm ? (
              <div
                className="prose prose-sm max-w-none text-slate-800 dark:prose-invert dark:text-slate-200 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:p-2 [&_th]:border [&_th]:border-slate-300 [&_th]:p-2"
                dangerouslySetInnerHTML={{ __html: sanitizeHtmlForPreview(doc.docxHtml) }}
              />
            ) : (
              renderHighlightedText(doc.pagesText[currentPage - 1]?.text || '', false)
            )}
          </div>
        )}

        {/* Image / Scan Preview */}
        {doc.fileKind === 'image' && !compareMode && (
          <div className="flex justify-center">
            {doc.fileArrayBufferBase64 && (
              <img
                src={`data:${doc.mimeType};base64,${doc.fileArrayBufferBase64}`}
                alt={doc.metadata.documentTitle}
                referrerPolicy="no-referrer"
                style={{
                  transform: fitMode === 'custom' ? `scale(${zoom})` : undefined,
                  transformOrigin: 'top center',
                }}
                className="max-w-full rounded-lg border border-slate-200 bg-white shadow-md dark:border-slate-700"
              />
            )}
          </div>
        )}
      </div>

      {/* Subtle Highlight Legend Footer */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 bg-white px-4 py-1.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-red-500/30 border-b-2 border-red-600" />
          Critical
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/30 border-b-2 border-amber-600" />
          Grammar & Spelling
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-blue-500/30 border-b-2 border-blue-600" />
          Formatting
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-sky-500/30 border-b-2 border-sky-600" />
          Content Recommendations
        </span>
      </div>
    </div>
  );
}
