import { useState } from 'react';
import {
  Sparkles,
  FileBarChart2,
  Download,
  Undo2,
  Redo2,
  Save,
  Check,
  X,
  Pencil,
  CheckCircle2,
  Loader2,
  Send,
  MessageSquare,
  ListChecks,
  Upload,
  FileSpreadsheet,
  FileText,
  AlertCircle,
} from 'lucide-react';
import {
  ActiveDocument,
  BrandingConfig,
  ChatMessage,
  CorrectionStatus,
  IssueHighlightGroup,
  ReportLanguage,
  ReviewIssue,
} from '../types';
import { DocumentViewer } from './DocumentViewer';
import {
  exportAnnotatedPdf,
  exportCorrectedDocx,
  exportCorrectedExcel,
} from '../utils/exportUtils';
import { sheetsToSummaryString } from '../utils/documentParser';
import { EMPTY_STATE_NO_ISSUES_MESSAGE } from '../data/defaults';

interface WorkspaceViewProps {
  doc: ActiveDocument | null;
  recentDocs: ActiveDocument[];
  branding: BrandingConfig;
  isAnalyzing: boolean;
  analysisError: string | null;
  reportLanguage: ReportLanguage;
  onRunAnalysis: () => void;
  onSelectDoc: (doc: ActiveDocument) => void;
  onUpdateIssues: (issues: ReviewIssue[]) => void;
  onSaveReview: () => void;
  onOpenReport: () => void;
  onGoUpload: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const ASSISTANT_STARTER_PROMPTS = [
  'Summarize this document.',
  'What are the major mistakes?',
  'What sections are missing?',
  'Does this document follow the school template?',
  'What corrections are required on page 1?',
];

export function WorkspaceView({
  doc,
  recentDocs,
  branding: _branding,
  isAnalyzing,
  analysisError,
  reportLanguage,
  onRunAnalysis,
  onSelectDoc,
  onUpdateIssues,
  onSaveReview,
  onOpenReport,
  onGoUpload,
  onNotify,
}: WorkspaceViewProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const [activeIssueId, setActiveIssueId] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [rightTab, setRightTab] = useState<'issues' | 'assistant'>('issues');
  const [filterGroup, setFilterGroup] = useState<'all' | IssueHighlightGroup>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingIssueId, setEditingIssueId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [thumbnails, setThumbnails] = useState<{ pageNumber: number; dataUrl: string }[]>([]);

  // Undo / Redo stacks for review suggestion edits
  const [undoStack, setUndoStack] = useState<ReviewIssue[][]>([]);
  const [redoStack, setRedoStack] = useState<ReviewIssue[][]>([]);

  // Document Assistant state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  if (!doc) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-[#0F294A] dark:bg-slate-800 dark:text-blue-400">
          <FileText className="h-7 w-7" />
        </div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          No document open in workspace
        </h2>
        <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
          Upload a PDF, Word document, Excel sheet, or scanned image to inspect annotations and review AI suggestions side by side.
        </p>
        <button
          type="button"
          onClick={onGoUpload}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#0F294A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163a66] dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Upload className="h-4 w-4" />
          Upload Document
        </button>
      </div>
    );
  }

  const issues = doc.report?.issues || [];
  const filteredIssues =
    filterGroup === 'all' ? issues : issues.filter((i) => i.highlightGroup === filterGroup);

  const commitIssues = (next: ReviewIssue[]) => {
    setUndoStack((prev) => [...prev.slice(-19), issues]);
    setRedoStack([]);
    onUpdateIssues(next);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, issues]);
    onUpdateIssues(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, issues]);
    onUpdateIssues(next);
  };

  const setIssueStatus = (id: string, status: CorrectionStatus) => {
    commitIssues(issues.map((i) => (i.id === id ? { ...i, status } : i)));
  };

  const bulkUpdateStatus = (status: CorrectionStatus) => {
    if (selectedIds.length === 0) return;
    commitIssues(
      issues.map((i) => (selectedIds.includes(i.id) ? { ...i, status } : i))
    );
    setSelectedIds([]);
    onNotify(`Marked ${selectedIds.length} selected issue(s) as ${status}.`, 'success');
  };

  const handleSaveEdit = (id: string) => {
    commitIssues(
      issues.map((i) =>
        i.id === id
          ? { ...i, editedCorrection: editDraft, status: 'accepted' as const }
          : i
      )
    );
    setEditingIssueId(null);
    setEditDraft('');
  };

  const handleSelectIssue = (issue: ReviewIssue) => {
    setActiveIssueId(issue.id);
    if (issue.sheetName && doc.sheets) {
      const idx = doc.sheets.findIndex((s) => s.name === issue.sheetName);
      if (idx !== -1) setCurrentPage(idx + 1);
    } else {
      setCurrentPage(Math.max(1, Math.min(doc.pageCount, issue.pageNumber)));
    }
    setRightTab('issues');
  };

  const handleExportSource = async () => {
    if (!doc.report) {
      onNotify('Run AI review first before exporting annotated files.', 'info');
      return;
    }
    try {
      if (doc.fileKind === 'pdf') {
        await exportAnnotatedPdf(doc, doc.report);
        onNotify('Annotated PDF downloaded with appendix ledger.', 'success');
      } else if (doc.fileKind === 'excel') {
        exportCorrectedExcel(doc, doc.report.issues);
        onNotify('Reviewed Excel workbook downloaded with AI Audit Log sheet.', 'success');
      } else {
        await exportCorrectedDocx(doc, doc.report.issues);
        onNotify('Corrected Word (.docx) document downloaded.', 'success');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  const sendAssistantQuestion = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || chatLoading) return;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: q,
      timestamp: new Date().toISOString(),
    };
    const nextMessages = [...chatMessages, userMsg];
    setChatMessages(nextMessages);
    setChatInput('');
    setChatLoading(true);

    try {
      const resp = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          documentTitle: doc.metadata.documentTitle,
          fileKind: doc.fileKind,
          pagesText: doc.pagesText.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
          sheetsSummary: doc.sheets ? sheetsToSummaryString(doc.sheets) : undefined,
          issuesSummary: issues
            .map(
              (i) =>
                `[${i.id}, Pg ${i.pageNumber}${i.cellRef ? `, Cell ${i.cellRef}` : ''}, ${i.severity}] ${i.category}: ${i.originalText} -> ${i.suggestedCorrection} (${i.explanation})`
            )
            .join('\n'),
          history: nextMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          language: reportLanguage,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Assistant request failed.');
      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          references: data.references || [],
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: err instanceof Error ? err.message : 'Unable to answer right now.',
          timestamp: new Date().toISOString(),
          error: true,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const pageCountLabel =
    doc.fileKind === 'excel' ? doc.sheets?.length || 1 : doc.pageCount;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Workspace Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate font-display text-sm font-bold text-[#0F294A] dark:text-white">
              {doc.metadata.documentTitle}
            </h1>
            {doc.isSample && (
              <span className="shrink-0 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                Sample Document
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <span>{doc.metadata.category}</span>
            <span aria-hidden="true">·</span>
            <span className="uppercase">{doc.fileKind}</span>
            {doc.report && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Score {doc.report.overallScore}/100
                </span>
                <span aria-hidden="true">·</span>
                <span>{issues.length} issue(s)</span>
                <span aria-hidden="true">·</span>
                <span>{doc.report.reviewStatus}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            title="Undo"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            title="Redo"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!doc.report}
            onClick={onSaveReview}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Save className="h-3.5 w-3.5" />
            Save
          </button>
          <button
            type="button"
            disabled={!doc.report}
            onClick={handleExportSource}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            {doc.fileKind === 'pdf'
              ? 'Annotated PDF'
              : doc.fileKind === 'excel'
                ? 'Export XLSX'
                : 'Corrected DOCX'}
          </button>
          <button
            type="button"
            disabled={!doc.report}
            onClick={onOpenReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileBarChart2 className="h-3.5 w-3.5" />
            Full Report
          </button>
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onRunAnalysis}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163a66] disabled:opacity-60 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {isAnalyzing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {doc.report ? 'Re-Analyze' : 'Analyze with AI'}
          </button>
        </div>
      </div>

      {analysisError && (
        <div className="flex items-center gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{analysisError}</span>
        </div>
      )}

      {/* Three-Panel Workspace Body */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[190px_minmax(0,1fr)_370px]">
        {/* LEFT PANEL: Thumbnails / Sheets / Session files */}
        <aside className="hidden min-h-0 flex-col border-r border-slate-200 bg-white overflow-y-auto p-3 dark:border-slate-800 dark:bg-slate-900 lg:flex">
          <div className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {doc.fileKind === 'excel' ? 'Sheets' : 'Pages'} ({pageCountLabel})
          </div>

          <div className="space-y-2">
            {doc.fileKind === 'excel' && doc.sheets ? (
              doc.sheets.map((s, idx) => {
                const count = issues.filter((i) => !i.sheetName || i.sheetName === s.name).length;
                return (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => setCurrentPage(idx + 1)}
                    className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                      currentPage === idx + 1
                        ? 'border-blue-600 bg-blue-50 text-[#0F294A] dark:border-blue-400 dark:bg-blue-950/50 dark:text-blue-200'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{s.name}</div>
                      <div className="text-[10px] text-slate-500 tabular-nums">
                        {s.rows.length} rows · {count} note(s)
                      </div>
                    </div>
                  </button>
                );
              })
            ) : (
              Array.from({ length: doc.pageCount }).map((_, idx) => {
                const pNum = idx + 1;
                const thumb = thumbnails.find((t) => t.pageNumber === pNum);
                const pageIssCount = issues.filter((i) => i.pageNumber === pNum).length;
                return (
                  <button
                    key={pNum}
                    type="button"
                    onClick={() => setCurrentPage(pNum)}
                    className={`w-full rounded-lg border p-1.5 text-left transition-colors ${
                      currentPage === pNum
                        ? 'border-blue-600 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/40'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800'
                    }`}
                  >
                    {thumb ? (
                      <img
                        src={thumb.dataUrl}
                        alt={`Page ${pNum}`}
                        className="mb-1 w-full rounded border border-slate-200 bg-white dark:border-slate-700"
                      />
                    ) : (
                      <div className="mb-1 flex h-20 items-center justify-center rounded border border-slate-200 bg-slate-50 text-xs font-mono text-slate-400 dark:border-slate-700 dark:bg-slate-800">
                        Pg {pNum}
                      </div>
                    )}
                    <div className="flex items-center justify-between px-0.5 text-[10px] tabular-nums">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Page {pNum}
                      </span>
                      {pageIssCount > 0 && (
                        <span className="font-semibold text-red-600 dark:text-red-400">
                          {pageIssCount}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {recentDocs.length > 1 && (
            <div className="mt-5 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Session Files
              </div>
              <div className="space-y-1">
                {recentDocs.map((rd) => (
                  <button
                    key={rd.id}
                    type="button"
                    onClick={() => {
                      onSelectDoc(rd);
                      setCurrentPage(1);
                      setActiveIssueId(null);
                    }}
                    className={`w-full truncate rounded-md px-2 py-1.5 text-left text-[11px] ${
                      rd.id === doc.id
                        ? 'bg-slate-100 font-semibold text-[#0F294A] dark:bg-slate-800 dark:text-blue-300'
                        : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    {rd.metadata.documentTitle}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* CENTER PANEL: Interactive Document Viewer */}
        <main className="flex min-h-[420px] min-w-0 flex-1 flex-col">
          <DocumentViewer
            doc={doc}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            issues={issues}
            activeIssueId={activeIssueId}
            onSelectIssue={handleSelectIssue}
            compareMode={compareMode}
            onToggleCompareMode={() => setCompareMode((v) => !v)}
            onThumbnailsReady={setThumbnails}
          />
        </main>

        {/* RIGHT PANEL: Suggestions + Document Assistant */}
        <aside className="flex min-h-[400px] min-w-0 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {/* Tab Switcher */}
          <div className="flex shrink-0 border-b border-slate-200 p-2 dark:border-slate-800">
            <div className="grid w-full grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setRightTab('issues')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  rightTab === 'issues'
                    ? 'bg-white text-[#0F294A] shadow-sm dark:bg-slate-950 dark:text-blue-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <ListChecks className="h-3.5 w-3.5" />
                Suggestions ({issues.length})
              </button>
              <button
                type="button"
                onClick={() => setRightTab('assistant')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  rightTab === 'assistant'
                    ? 'bg-white text-[#0F294A] shadow-sm dark:bg-slate-950 dark:text-blue-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Assistant
              </button>
            </div>
          </div>

          {/* ISSUES TAB */}
          {rightTab === 'issues' && (
            <div className="flex min-h-0 flex-1 flex-col">
              {/* Filter pills (interactive buttons) */}
              <div className="shrink-0 space-y-2 border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
                <div className="flex flex-wrap gap-1">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'critical', label: 'Critical' },
                    { id: 'grammar', label: 'Grammar' },
                    { id: 'formatting', label: 'Format' },
                    { id: 'content', label: 'Content' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilterGroup(f.id as 'all' | IssueHighlightGroup)}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        filterGroup === f.id
                          ? 'bg-[#0F294A] text-white dark:bg-blue-600'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {selectedIds.length > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-blue-50 px-2.5 py-1.5 text-[11px] dark:bg-blue-950/50">
                    <span className="font-medium text-[#0F294A] dark:text-blue-200 tabular-nums">
                      {selectedIds.length} selected
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => bulkUpdateStatus('accepted')}
                        className="rounded bg-emerald-700 px-2 py-0.5 font-medium text-white hover:bg-emerald-800"
                      >
                        Accept all
                      </button>
                      <button
                        type="button"
                        onClick={() => bulkUpdateStatus('rejected')}
                        className="rounded bg-slate-600 px-2 py-0.5 font-medium text-white hover:bg-slate-700"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Issues list */}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                {isAnalyzing && (
                  <div className="flex flex-col items-center justify-center p-10 text-center">
                    <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
                    <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Analyzing document with Gemini…
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Evaluating language, completeness, formatting cues, and compliance rules.
                    </p>
                  </div>
                )}

                {!isAnalyzing && !doc.report && (
                  <div className="flex flex-col items-center justify-center p-8 text-center">
                    <Sparkles className="h-7 w-7 text-slate-400" />
                    <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Ready to analyze
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Click &ldquo;Analyze with AI&rdquo; in the top bar to generate structured findings and interactive annotations.
                    </p>
                  </div>
                )}

                {!isAnalyzing && doc.report && filteredIssues.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-600 dark:text-slate-400">
                    {issues.length === 0
                      ? EMPTY_STATE_NO_ISSUES_MESSAGE
                      : 'No issues match the selected filter.'}
                  </div>
                )}

                {!isAnalyzing &&
                  filteredIssues.map((issue) => {
                    const isActive = activeIssueId === issue.id;
                    const isChecked = selectedIds.includes(issue.id);
                    const isEditing = editingIssueId === issue.id;

                    return (
                      <div
                        key={issue.id}
                        className={`p-3.5 transition-colors ${
                          isActive
                            ? 'bg-blue-50/70 dark:bg-blue-950/30'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, issue.id]
                                  : prev.filter((id) => id !== issue.id)
                              );
                            }}
                            className="mt-1 h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <div
                            className="min-w-0 flex-1 cursor-pointer"
                            onClick={() => handleSelectIssue(issue)}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {issue.category}
                              </span>
                              <span
                                className={`font-semibold uppercase ${
                                  issue.severity === 'critical'
                                    ? 'text-red-700 dark:text-red-400'
                                    : issue.severity === 'major'
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-blue-700 dark:text-blue-400'
                                }`}
                              >
                                {issue.severity}
                              </span>
                            </div>

                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                              <span>{issue.id}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {issue.cellRef ? `Cell ${issue.cellRef}` : `Page ${issue.pageNumber}`}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {issue.issueType === 'objective_error'
                                  ? 'Objective error'
                                  : issue.issueType === 'missing_information'
                                    ? 'Missing info'
                                    : 'Recommendation'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">{issue.status}</span>
                            </div>

                            {issue.originalText && (
                              <div className="mt-2 rounded bg-red-50 px-2 py-1 text-xs text-red-900 dark:bg-red-950/40 dark:text-red-200">
                                <span className="font-semibold">Original: </span>
                                {issue.originalText}
                              </div>
                            )}

                            {isEditing ? (
                              <div className="mt-2 space-y-1.5" onClick={(e) => e.stopPropagation()}>
                                <textarea
                                  rows={2}
                                  value={editDraft}
                                  onChange={(e) => setEditDraft(e.target.value)}
                                  className="w-full rounded-md border border-blue-400 bg-white p-1.5 text-xs text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
                                />
                                <div className="flex gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveEdit(issue.id)}
                                    className="rounded bg-[#0F294A] px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-blue-600"
                                  >
                                    Save & Accept
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingIssueId(null)}
                                    className="rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-300"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-1.5 rounded bg-emerald-50 px-2 py-1 text-xs text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                                <span className="font-semibold">Suggested: </span>
                                {issue.editedCorrection || issue.suggestedCorrection}
                              </div>
                            )}

                            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                              {issue.explanation}
                            </p>
                            {issue.explanationHi && (reportLanguage === 'hi' || reportLanguage === 'both') && (
                              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                                {issue.explanationHi}
                              </p>
                            )}

                            {issue.verificationStatus === 'unmapped' && (
                              <p className="mt-1 text-[10px] text-amber-700 dark:text-amber-400">
                                Text location could not be mapped to exact PDF coordinates.
                              </p>
                            )}

                            {/* Action buttons */}
                            <div
                              className="mt-2.5 flex flex-wrap items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => setIssueStatus(issue.id, 'accepted')}
                                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                                  issue.status === 'accepted'
                                    ? 'bg-emerald-700 text-white'
                                    : 'border border-slate-200 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-emerald-950/50'
                                }`}
                              >
                                <Check className="h-3 w-3" />
                                Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => setIssueStatus(issue.id, 'rejected')}
                                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                                  issue.status === 'rejected'
                                    ? 'bg-slate-700 text-white'
                                    : 'border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                                }`}
                              >
                                <X className="h-3 w-3" />
                                Reject
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingIssueId(issue.id);
                                  setEditDraft(issue.editedCorrection || issue.suggestedCorrection);
                                }}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setIssueStatus(issue.id, 'resolved')}
                                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                                  issue.status === 'resolved'
                                    ? 'bg-blue-600 text-white'
                                    : 'border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-blue-950/50'
                                }`}
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Resolve
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* DOCUMENT ASSISTANT TAB */}
          {rightTab === 'assistant' && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 overflow-y-auto p-3 space-y-3">
                {chatMessages.length === 0 && (
                  <div className="space-y-3 py-2">
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      Ask grounded questions about{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {doc.metadata.documentTitle}
                      </strong>
                      . Answers cite page or cell references and never invent missing facts.
                    </p>
                    <div className="space-y-1.5">
                      {ASSISTANT_STARTER_PROMPTS.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => sendAssistantQuestion(p)}
                          className="block w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:border-blue-400 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:border-blue-500"
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg p-3 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'ml-6 bg-[#0F294A] text-white dark:bg-blue-600'
                        : msg.error
                          ? 'mr-4 border border-red-200 bg-red-50 text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200'
                          : 'mr-4 border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100'
                    }`}
                  >
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                    {msg.references && msg.references.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-200/70 pt-1.5 text-[10px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                        {msg.references.map((ref) => (
                          <span key={ref} className="font-mono">
                            {ref}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {chatLoading && (
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Checking document content…
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendAssistantQuestion(chatInput);
                }}
                className="flex shrink-0 items-center gap-2 border-t border-slate-200 p-2.5 dark:border-slate-800"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask about this document..."
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || chatLoading}
                  aria-label="Send question"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F294A] text-white hover:bg-[#163a66] disabled:opacity-40 dark:bg-blue-600"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
