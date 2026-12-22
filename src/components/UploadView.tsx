import React, { useRef, useState } from 'react';
import {
  Upload,
  X,
  FileText,
  FileSpreadsheet,
  FileImage,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import {
  ActiveDocument,
  DocumentCategory,
  DocumentMetadata,
  ReportLanguage,
  ReviewProfile,
} from '../types';
import { DOCUMENT_CATEGORIES } from '../data/defaults';
import { detectFileKind, formatBytes, parseUploadedFile } from '../utils/documentParser';

interface UploadViewProps {
  profiles: ReviewProfile[];
  defaultProfileId: string;
  defaultCategory: DocumentCategory;
  defaultLanguage: ReportLanguage;
  maxFileSizeMB: number;
  pendingQuickFiles: File[];
  onClearPendingQuickFiles: () => void;
  onDocumentReady: (
    doc: ActiveDocument,
    profileId: string,
    language: ReportLanguage,
    templateText?: string,
    autoAnalyze?: boolean
  ) => void;
  onSendMultipleToBatch: (files: File[], category: DocumentCategory) => void;
}

interface QueuedFile {
  id: string;
  file: File;
  progress: number;
  status: 'ready' | 'parsing' | 'parsed' | 'error';
  error?: string;
  parsedDoc?: ActiveDocument;
}

export function UploadView({
  profiles,
  defaultProfileId,
  defaultCategory,
  defaultLanguage,
  maxFileSizeMB,
  pendingQuickFiles,
  onClearPendingQuickFiles,
  onDocumentReady,
  onSendMultipleToBatch,
}: UploadViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const templateInputRef = useRef<HTMLInputElement>(null);

  const [dragging, setDragging] = useState(false);
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [profileId, setProfileId] = useState(defaultProfileId);
  const [language, setLanguage] = useState<ReportLanguage>(defaultLanguage);
  const [templateName, setTemplateName] = useState<string>('');
  const [templateText, setTemplateText] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [metadata, setMetadata] = useState<DocumentMetadata>({
    documentTitle: '',
    category: defaultCategory,
    subject: '',
    classLevel: '',
    teacherName: '',
    department: '',
    academicSession: '2026–27',
    reviewerName: '',
  });

  // Load any files dropped from the Dashboard quick dropzone
  React.useEffect(() => {
    if (pendingQuickFiles.length > 0) {
      addFiles(pendingQuickFiles);
      onClearPendingQuickFiles();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuickFiles]);

  const addFiles = async (files: File[]) => {
    setErrorBanner(null);
    const maxBytes = maxFileSizeMB * 1024 * 1024;
    const validItems: QueuedFile[] = [];
    const errors: string[] = [];

    for (const file of files) {
      const kind = detectFileKind(file.name, file.type);
      if (!kind) {
        errors.push(`"${file.name}" is not a supported format (use PDF, DOCX, XLSX, XLS, CSV, PNG, JPG, WEBP, or TXT).`);
        continue;
      }
      if (file.size > maxBytes) {
        errors.push(`"${file.name}" exceeds the ${maxFileSizeMB} MB limit (${formatBytes(file.size)}).`);
        continue;
      }
      validItems.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        progress: 0,
        status: 'parsing',
      });
    }

    if (errors.length > 0) {
      setErrorBanner(errors.join(' '));
    }
    if (validItems.length === 0) return;

    setQueue((prev) => [...prev, ...validItems]);

    for (const item of validItems) {
      try {
        const parsed = await parseUploadedFile(item.file, metadata.category, (pct) => {
          setQueue((prev) =>
            prev.map((q) => (q.id === item.id ? { ...q, progress: pct } : q))
          );
        });
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? { ...q, status: 'parsed', progress: 100, parsedDoc: parsed }
              : q
          )
        );
        // Pre-fill title if empty and first file
        setMetadata((prev) =>
          prev.documentTitle ? prev : { ...prev, documentTitle: parsed.metadata.documentTitle }
        );
        // Auto-select Snapshot profile if Excel spreadsheet uploaded
        if (parsed.fileKind === 'excel') {
          const snapProfile = profiles.find((p) => p.id === 'profile-snapshot-excel');
          if (snapProfile) setProfileId(snapProfile.id);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to parse document.';
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'error', error: msg } : q))
        );
      }
    }
  };

  const handleTemplateUpload = async (file: File) => {
    try {
      const parsed = await parseUploadedFile(file, metadata.category);
      const joined = parsed.pagesText.map((p) => p.text).join('\n\n').slice(0, 15000);
      setTemplateName(file.name);
      setTemplateText(joined);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to read template file.');
    }
  };

  const removeFile = (id: string) => {
    setQueue((prev) => prev.filter((q) => q.id !== id));
  };

  const primaryParsed = queue.find((q) => q.status === 'parsed' && q.parsedDoc)?.parsedDoc;

  const handleStartReview = (autoAnalyze: boolean) => {
    if (!primaryParsed) return;
    setIsSubmitting(true);
    const mergedDoc: ActiveDocument = {
      ...primaryParsed,
      metadata: {
        ...primaryParsed.metadata,
        ...metadata,
        documentTitle: metadata.documentTitle.trim() || primaryParsed.metadata.documentTitle,
        templateRef: templateName || primaryParsed.metadata.templateRef,
      },
    };
    onDocumentReady(mergedDoc, profileId, language, templateText || undefined, autoAnalyze);
  };

  const parsedCount = queue.filter((q) => q.status === 'parsed').length;

  return (
    <div className="mx-auto w-full max-w-[1160px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F294A] dark:text-white">
          Upload Document for Review
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Supports PDF, Word (.docx), Excel / Spreadsheets (.xlsx, .xls, .csv), Images/Scans (PNG, JPG, WEBP), and plain text.
        </p>
      </div>

      {errorBanner && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1">{errorBanner}</div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-red-700 hover:text-red-900 dark:text-red-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Dropzone + File Queue */}
        <div className="space-y-4 lg:col-span-7">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const files = Array.from(e.dataTransfer.files);
              if (files.length > 0) addFiles(files);
            }}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
            }}
            className={`flex min-h-[210px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-8 text-center transition-colors ${
              dragging
                ? 'border-blue-600 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/40'
                : 'border-slate-300 bg-white hover:border-[#0F294A] hover:bg-blue-50/30 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.webp,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                if (files.length > 0) addFiles(files);
                e.target.value = '';
              }}
            />
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-[#0F294A] dark:bg-slate-800 dark:text-blue-400">
              <Upload className="h-5 w-5" />
            </div>
            <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Drag & drop academic documents here
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              or click to select one or multiple files · Max {maxFileSizeMB} MB per file
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>PDF</span>
              <span aria-hidden="true">·</span>
              <span>DOCX</span>
              <span aria-hidden="true">·</span>
              <span>XLSX / XLS / CSV</span>
              <span aria-hidden="true">·</span>
              <span>PNG / JPG / WEBP</span>
              <span aria-hidden="true">·</span>
              <span>TXT</span>
            </div>
          </div>

          {/* File queue */}
          {queue.length > 0 && (
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {queue.map((item) => {
                const doc = item.parsedDoc;
                const Icon =
                  doc?.fileKind === 'excel'
                    ? FileSpreadsheet
                    : doc?.fileKind === 'image'
                      ? FileImage
                      : FileText;
                return (
                  <div key={item.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#0F294A] dark:text-blue-400" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                            {item.file.name}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            <span>{formatBytes(item.file.size)}</span>
                            {doc && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="uppercase">{doc.fileKind}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {doc.fileKind === 'excel'
                                    ? `${doc.sheets?.length || 1} sheet(s)`
                                    : `${doc.pageCount} page(s)`}
                                </span>
                              </>
                            )}
                            {doc?.isScannedPdf && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-amber-700 dark:text-amber-400">
                                  Low text / Scanned — Multimodal analysis enabled
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.status === 'parsing' && (
                          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                        )}
                        {item.status === 'parsed' && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        )}
                        <button
                          type="button"
                          onClick={() => removeFile(item.id)}
                          aria-label="Remove file"
                          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {item.status === 'parsing' && (
                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all duration-200"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                    )}

                    {item.status === 'error' && (
                      <p className="mt-2 text-xs text-red-600 dark:text-red-400">{item.error}</p>
                    )}

                    {doc && doc.pagesText[0]?.text && (
                      <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Preview excerpt:{' '}
                        </span>
                        {doc.pagesText[0].text.slice(0, 220)}
                        {doc.pagesText[0].text.length > 220 ? '…' : ''}
                      </div>
                    )}
                  </div>
                );
              })}

              {parsedCount > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-4 py-3 dark:bg-slate-950/60">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {parsedCount} files queued. Analyze the first document or run all in Batch Review.
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onSendMultipleToBatch(
                        queue.map((q) => q.file),
                        metadata.category
                      )
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    Send All to Batch Review
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Optional School Template Upload */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Optional School Template Reference
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Upload an official Choithram format to check structural compliance against it.
                </p>
              </div>
              <input
                ref={templateInputRef}
                type="file"
                accept=".pdf,.docx,.xlsx,.xls,.csv,.txt"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleTemplateUpload(f);
                  e.target.value = '';
                }}
              />
              {templateName ? (
                <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                  <span className="max-w-[200px] truncate font-medium">{templateName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setTemplateName('');
                      setTemplateText('');
                    }}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => templateInputRef.current?.click()}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Attach Template
                </button>
              )}
            </div>
          </div>

          {/* Privacy / External AI Processing notice */}
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-xs text-slate-700 dark:border-blue-900/40 dark:bg-blue-950/30 dark:text-slate-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <div>
              <span className="font-semibold text-[#0F294A] dark:text-blue-300">
                External AI processing notice:
              </span>{' '}
              Extracted document content and optional rendered page snapshots are sent over server-side API calls to Google Gemini with stateless storage disabled (<code className="font-mono text-[11px]">store: false</code>). Document content is not permanently stored in browser storage by default and is treated strictly as untrusted data.
            </div>
          </div>
        </div>

        {/* Right: Metadata & Analysis Configuration */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Document Details & Review Setup
          </h2>

          <div className="mt-4 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Document Category
              </label>
              <select
                value={metadata.category}
                onChange={(e) => {
                  const cat = e.target.value as DocumentCategory;
                  setMetadata((prev) => ({ ...prev, category: cat }));
                  const matching = profiles.find((p) => p.targetCategory === cat);
                  if (matching) setProfileId(matching.id);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {DOCUMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Review Profile
              </label>
              <select
                value={profileId}
                onChange={(e) => setProfileId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Report Language
              </label>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {[
                  { id: 'en' as ReportLanguage, label: 'English' },
                  { id: 'hi' as ReportLanguage, label: 'Hindi' },
                  { id: 'both' as ReportLanguage, label: 'Bilingual' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLanguage(opt.id)}
                    className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      language === opt.id
                        ? 'bg-white text-[#0F294A] shadow-sm dark:bg-slate-950 dark:text-blue-300'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Document Title
              </label>
              <input
                type="text"
                value={metadata.documentTitle}
                onChange={(e) => setMetadata((prev) => ({ ...prev, documentTitle: e.target.value }))}
                placeholder="e.g., Grade 8 Science Lesson Plan — Optics"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Subject
                </label>
                <input
                  type="text"
                  value={metadata.subject}
                  onChange={(e) => setMetadata((prev) => ({ ...prev, subject: e.target.value }))}
                  placeholder="Optional"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Class / Grade
                </label>
                <input
                  type="text"
                  value={metadata.classLevel}
                  onChange={(e) => setMetadata((prev) => ({ ...prev, classLevel: e.target.value }))}
                  placeholder="e.g., VIII A"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Teacher / Author
                </label>
                <input
                  type="text"
                  value={metadata.teacherName}
                  onChange={(e) => setMetadata((prev) => ({ ...prev, teacherName: e.target.value }))}
                  placeholder="Optional"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Department
                </label>
                <input
                  type="text"
                  value={metadata.department}
                  onChange={(e) => setMetadata((prev) => ({ ...prev, department: e.target.value }))}
                  placeholder="e.g., Science"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Academic Session
                </label>
                <input
                  type="text"
                  value={metadata.academicSession}
                  onChange={(e) => setMetadata((prev) => ({ ...prev, academicSession: e.target.value }))}
                  placeholder="2026–27"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Reviewer Name
                </label>
                <input
                  type="text"
                  value={metadata.reviewerName}
                  onChange={(e) => setMetadata((prev) => ({ ...prev, reviewerName: e.target.value }))}
                  placeholder="Principal / HOD"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              disabled={!primaryParsed || isSubmitting}
              onClick={() => handleStartReview(true)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F294A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#163a66] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Analyze with AI
            </button>
            <button
              type="button"
              disabled={!primaryParsed || isSubmitting}
              onClick={() => handleStartReview(false)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Open in Workspace First
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
