import { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Play,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
  FolderOpen,
  Trash2,
} from 'lucide-react';
import {
  ActiveDocument,
  BatchItem,
  DocumentCategory,
  ReportLanguage,
  ReviewProfile,
} from '../types';
import { DOCUMENT_CATEGORIES } from '../data/defaults';
import {
  detectFileKind,
  formatBytes,
  parseUploadedFile,
  sheetsToSummaryString,
} from '../utils/documentParser';

interface BatchViewProps {
  profiles: ReviewProfile[];
  defaultProfileId: string;
  reportLanguage: ReportLanguage;
  initialFiles: { files: File[]; category: DocumentCategory } | null;
  onClearInitialFiles: () => void;
  onBatchCompleteDoc: (doc: ActiveDocument) => void;
  onOpenDocInWorkspace: (doc: ActiveDocument) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function BatchView({
  profiles,
  defaultProfileId,
  reportLanguage,
  initialFiles,
  onClearInitialFiles,
  onBatchCompleteDoc,
  onOpenDocInWorkspace,
  onNotify,
}: BatchViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<BatchItem[]>([]);
  const [profileId, setProfileId] = useState(defaultProfileId);
  const [defaultCat, setDefaultCat] = useState<DocumentCategory>('Lesson Plan');
  const [running, setRunning] = useState(false);

  const enqueueFiles = (files: File[], cat: DocumentCategory) => {
    const added: BatchItem[] = [];
    for (const file of files) {
      const kind = detectFileKind(file.name, file.type);
      if (!kind) continue;
      added.push({
        id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        fileName: file.name,
        fileKind: kind,
        fileSize: file.size,
        category: cat,
        status: 'queued',
        progress: 0,
      });
    }
    if (added.length > 0) setItems((prev) => [...prev, ...added]);
  };

  useEffect(() => {
    if (initialFiles && initialFiles.files.length > 0) {
      enqueueFiles(initialFiles.files, initialFiles.category);
      onClearInitialFiles();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFiles]);

  const runBatch = async () => {
    const queued = items.filter((i) => i.status === 'queued' || i.status === 'failed');
    if (queued.length === 0 || running) return;
    setRunning(true);
    const profile = profiles.find((p) => p.id === profileId) || profiles[0];

    for (const item of queued) {
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, status: 'extracting', progress: 25, error: undefined } : x))
      );
      try {
        const parsed = await parseUploadedFile(item.file, item.category);
        setItems((prev) =>
          prev.map((x) => (x.id === item.id ? { ...x, status: 'analyzing', progress: 60 } : x))
        );

        const resp = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: parsed.fileName,
            fileKind: parsed.fileKind,
            pageCount: parsed.pageCount,
            metadata: parsed.metadata,
            pagesText: parsed.pagesText,
            sheetsSummary: parsed.sheets ? sheetsToSummaryString(parsed.sheets) : undefined,
            pageImages: parsed.pageImagesBase64?.slice(0, 3),
            enabledParameters: profile.parameters
              .filter((p) => p.enabled)
              .map(({ id, label, group, weight, requiresVisual }) => ({
                id,
                label,
                group,
                weight,
                requiresVisual,
              })),
            customRules: profile.customRules
              .filter((r) => r.enabled)
              .map(({ title, description, severity }) => ({ title, description, severity })),
            mandatorySections: profile.mandatorySections,
            expectedFormatting: profile.expectedFormatting,
            reportLanguage,
            isScannedPdf: parsed.isScannedPdf,
          }),
        });

        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'Analysis failed.');

        const finishedDoc: ActiveDocument = { ...parsed, report: data };
        const critCount = (data.issues || []).filter(
          (i: { severity: string }) => i.severity === 'critical'
        ).length;

        setItems((prev) =>
          prev.map((x) =>
            x.id === item.id
              ? {
                  ...x,
                  status: 'completed',
                  progress: 100,
                  score: data.overallScore,
                  issueCount: data.issues?.length || 0,
                  criticalCount: critCount,
                  document: finishedDoc,
                }
              : x
          )
        );
        onBatchCompleteDoc(finishedDoc);
        // Polite delay between batch calls to reduce API rate-limit pressure
        await new Promise((r) => setTimeout(r, 400));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Batch item failed.';
        setItems((prev) =>
          prev.map((x) => (x.id === item.id ? { ...x, status: 'failed', error: msg } : x))
        );
      }
    }

    setRunning(false);
    onNotify('Batch processing finished.', 'success');
  };

  const exportConsolidatedCsv = () => {
    const completed = items.filter((i) => i.status === 'completed' && i.document?.report);
    if (completed.length === 0) return;
    const rows = [
      ['File Name', 'Type', 'Category', 'Score', 'Issues', 'Critical', 'Status', 'Report ID'],
      ...completed.map((i) => [
        `"${i.fileName.replace(/"/g, '""')}"`,
        i.fileKind,
        i.category,
        String(i.score ?? ''),
        String(i.issueCount ?? 0),
        String(i.criticalCount ?? 0),
        i.document!.report!.reviewStatus,
        i.document!.report!.reportId,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Choithram_Batch_Review_Summary.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const completedCount = items.filter((i) => i.status === 'completed').length;
  const failedCount = items.filter((i) => i.status === 'failed').length;

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F294A] dark:text-white">
            Batch Document Review
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Process multiple PDFs, Word documents, Excel sheets, or scanned images sequentially with consolidated score reporting.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={completedCount === 0}
            onClick={exportConsolidatedCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            Export Summary CSV
          </button>
          <button
            type="button"
            disabled={running || items.filter((i) => i.status === 'queued' || i.status === 'failed').length === 0}
            onClick={runBatch}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163a66] disabled:opacity-50 dark:bg-blue-600"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Start Batch Review
          </button>
        </div>
      </div>

      {/* Controls & Drop */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={defaultCat}
            onChange={(e) => setDefaultCat(e.target.value as DocumentCategory)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {DOCUMENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={profileId}
            onChange={(e) => setProfileId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.webp,.txt,.md"
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              if (files.length > 0) enqueueFiles(files, defaultCat);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Upload className="h-3.5 w-3.5" />
            Add Files
          </button>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          Total: {items.length} · Completed: {completedCount} · Failed: {failedCount}
        </div>
      </div>

      {/* Queue List */}
      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {items.map((item) => (
          <div key={item.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                {item.fileName}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {item.category} · {item.fileKind.toUpperCase()} · {formatBytes(item.fileSize)}
                {item.status === 'completed' && ` · Score ${item.score}/100 · ${item.issueCount} issue(s)`}
              </div>
              {(item.status === 'extracting' || item.status === 'analyzing') && (
                <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
              )}
              {item.error && (
                <div className="mt-1 flex items-center gap-1 text-xs text-red-600 dark:text-red-400">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {item.error}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {item.status === 'completed' && (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              )}
              {(item.status === 'extracting' || item.status === 'analyzing') && (
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              )}
              {item.document && (
                <button
                  type="button"
                  onClick={() => onOpenDocInWorkspace(item.document!)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Open
                </button>
              )}
              <button
                type="button"
                disabled={running}
                onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                className="text-slate-400 hover:text-red-600 disabled:opacity-30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
        {items.length === 0 && (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No files added yet. Click &ldquo;Add Files&rdquo; to queue multiple documents for sequential review.
          </div>
        )}
      </div>
    </div>
  );
}
