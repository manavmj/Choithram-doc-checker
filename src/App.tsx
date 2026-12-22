import { useEffect, useState } from 'react';
import { Menu, Sun, Moon, Upload, X, CheckCircle2, AlertCircle, Info } from 'lucide-react';
import {
  ActiveDocument,
  AppSettings,
  DocumentCategory,
  NavSection,
  ReportLanguage,
  ReviewHistoryEntry,
  ReviewIssue,
  ReviewProfile,
  ReviewReportData,
} from './types';
import {
  DEFAULT_PROFILES,
  DEFAULT_SETTINGS,
  INITIAL_HISTORY,
  SAMPLE_SNAPSHOT_DOCUMENT,
} from './data/defaults';
import { parseDocumentFromUrl, sheetsToSummaryString } from './utils/documentParser';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { UploadView } from './components/UploadView';
import { WorkspaceView } from './components/WorkspaceView';
import { ReportView } from './components/ReportView';
import { ParametersView } from './components/ParametersView';
import { TemplatesView } from './components/TemplatesView';
import { HistoryView } from './components/HistoryView';
import { ComparisonView } from './components/ComparisonView';
import { BatchView } from './components/BatchView';
import { SettingsView } from './components/SettingsView';

const STORAGE_SETTINGS_KEY = 'choithram_review_settings_v1';
const STORAGE_PROFILES_KEY = 'choithram_review_profiles_v1';
const STORAGE_HISTORY_KEY = 'choithram_review_history_v1';

interface ToastState {
  message: string;
  type: 'success' | 'error' | 'info';
}

const NAV_LABELS: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  upload: 'Upload Document',
  workspace: 'Document Workspace',
  recent: 'Recent Files',
  history: 'Review History',
  report: 'Review Report',
  parameters: 'Review Parameters',
  templates: 'Report Templates',
  comparison: 'Compare Versions',
  batch: 'Batch Review',
  settings: 'Settings',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJson<Partial<AppSettings>>(STORAGE_SETTINGS_KEY, {}),
    branding: {
      ...DEFAULT_SETTINGS.branding,
      ...(loadJson<Partial<AppSettings>>(STORAGE_SETTINGS_KEY, {}).branding || {}),
    },
  }));

  const [profiles, setProfiles] = useState<ReviewProfile[]>(() =>
    loadJson<ReviewProfile[]>(STORAGE_PROFILES_KEY, DEFAULT_PROFILES)
  );

  const [history, setHistory] = useState<ReviewHistoryEntry[]>(() =>
    loadJson<ReviewHistoryEntry[]>(STORAGE_HISTORY_KEY, INITIAL_HISTORY)
  );

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Ephemeral session documents (not permanently persisted to localStorage)
  const [recentDocs, setRecentDocs] = useState<ActiveDocument[]>([SAMPLE_SNAPSHOT_DOCUMENT]);
  const [activeDocId, setActiveDocId] = useState<string | null>(SAMPLE_SNAPSHOT_DOCUMENT.id);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(settings.defaultProfileId);
  const [selectedReportLang, setSelectedReportLang] = useState<ReportLanguage>(
    settings.reportLanguage
  );
  const [activeTemplateText, setActiveTemplateText] = useState<string | undefined>(undefined);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [pendingQuickFiles, setPendingQuickFiles] = useState<File[]>([]);
  const [batchInitialFiles, setBatchInitialFiles] = useState<{
    files: File[];
    category: DocumentCategory;
  } | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);

  const activeDoc = recentDocs.find((d) => d.id === activeDocId) || null;

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Persist non-sensitive settings, profiles, and history metadata only
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(profiles));
    } catch {
      // ignore quota errors
    }
  }, [profiles]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history));
    } catch {
      // ignore quota errors
    }
  }, [history]);

  // Hydrate toast auto-dismiss
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const notify = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
  };

  const upsertHistoryFromDoc = (doc: ActiveDocument) => {
    if (!doc.report) return;
    const rep = doc.report;
    const entry: ReviewHistoryEntry = {
      id: `hist-${doc.id}`,
      documentName: doc.fileName,
      fileKind: doc.fileKind,
      reviewDate: rep.reviewDate,
      category: doc.metadata.category,
      score: rep.overallScore,
      issueCount: rep.issues.length,
      criticalCount: rep.issues.filter((i) => i.severity === 'critical').length,
      status: rep.reviewStatus,
      reviewerComments: rep.reviewerComments,
      version: 'v1.0',
      department: doc.metadata.department,
      teacherName: doc.metadata.teacherName,
      reportId: rep.reportId,
      isDemoData: rep.isDemoData,
    };
    setHistory((prev) => {
      const idx = prev.findIndex((h) => h.id === entry.id || h.reportId === entry.reportId);
      if (idx !== -1) {
        const clone = [...prev];
        clone[idx] = entry;
        return clone;
      }
      return [entry, ...prev];
    });
  };

  const runAnalysisForDoc = async (
    targetDoc: ActiveDocument,
    profileId: string,
    language: ReportLanguage,
    templateText?: string
  ) => {
    setIsAnalyzing(true);
    setAnalysisError(null);

    try {
      let hydratedDoc = targetDoc;
      // If re-analyzing the sample PDF URL without rendered snapshots, load real PDF binary & images first
      if (targetDoc.fileUrl && !targetDoc.fileArrayBufferBase64 && targetDoc.fileKind === 'pdf') {
        hydratedDoc = await parseDocumentFromUrl(targetDoc.fileUrl, targetDoc);
        setRecentDocs((prev) =>
          prev.map((d) => (d.id === hydratedDoc.id ? hydratedDoc : d))
        );
      }

      const profile = profiles.find((p) => p.id === profileId) || profiles[0];
      const resp = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: hydratedDoc.fileName,
          fileKind: hydratedDoc.fileKind,
          pageCount: hydratedDoc.pageCount,
          metadata: hydratedDoc.metadata,
          pagesText: hydratedDoc.pagesText,
          sheetsSummary: hydratedDoc.sheets
            ? sheetsToSummaryString(hydratedDoc.sheets)
            : undefined,
          pageImages: hydratedDoc.pageImagesBase64?.slice(0, 4),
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
          templateText: templateText || activeTemplateText,
          reportLanguage: language,
          isScannedPdf: hydratedDoc.isScannedPdf,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Document analysis failed.');
      }

      const updated: ActiveDocument = {
        ...hydratedDoc,
        isSample: false,
        report: data as ReviewReportData,
      };
      setRecentDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setActiveDocId(updated.id);
      upsertHistoryFromDoc(updated);
      notify(
        `Analysis complete — Score ${data.overallScore}/100 with ${data.issues?.length || 0} finding(s).`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to analyze document.';
      setAnalysisError(msg);
      notify(msg, 'error');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDocumentReady = (
    doc: ActiveDocument,
    profileId: string,
    language: ReportLanguage,
    templateText?: string,
    autoAnalyze = true
  ) => {
    setRecentDocs((prev) => [doc, ...prev.filter((d) => d.id !== doc.id)].slice(0, 12));
    setActiveDocId(doc.id);
    setSelectedProfileId(profileId);
    setSelectedReportLang(language);
    setActiveTemplateText(templateText);
    setAnalysisError(null);
    setActiveNav('workspace');

    if (autoAnalyze) {
      runAnalysisForDoc(doc, profileId, language, templateText);
    }
  };

  const handleUpdateIssues = (nextIssues: ReviewIssue[]) => {
    if (!activeDoc || !activeDoc.report) return;
    const updated: ActiveDocument = {
      ...activeDoc,
      report: { ...activeDoc.report, issues: nextIssues },
    };
    setRecentDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  const handleUpdateReport = (nextReport: ReviewReportData) => {
    if (!activeDoc) return;
    const updated: ActiveDocument = { ...activeDoc, report: nextReport };
    setRecentDocs((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    upsertHistoryFromDoc(updated);
  };

  const handleOpenHistoryEntry = (entry: ReviewHistoryEntry) => {
    const match = recentDocs.find(
      (d) => d.report?.reportId === entry.reportId || d.fileName === entry.documentName
    );
    if (match) {
      setActiveDocId(match.id);
      setActiveNav('workspace');
    } else if (entry.reportId === SAMPLE_SNAPSHOT_DOCUMENT.report?.reportId) {
      setRecentDocs((prev) => [
        SAMPLE_SNAPSHOT_DOCUMENT,
        ...prev.filter((d) => d.id !== SAMPLE_SNAPSHOT_DOCUMENT.id),
      ]);
      setActiveDocId(SAMPLE_SNAPSHOT_DOCUMENT.id);
      setActiveNav('workspace');
    } else {
      notify(
        'Original file content is not retained permanently for privacy. Re-upload this file to inspect it again in the Workspace.',
        'info'
      );
    }
  };

  const isFullHeightWorkspace = activeNav === 'workspace';

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Collapsible Left Sidebar */}
      <div className="no-print h-full">
        <Sidebar
          activeNav={activeNav}
          onSelectNav={setActiveNav}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          branding={settings.branding}
          recentDocs={recentDocs}
          history={history}
          activeDocId={activeDoc?.id}
          onOpenRecentDoc={(doc) => {
            setActiveDocId(doc.id);
            setActiveNav('workspace');
          }}
          onOpenHistoryEntry={handleOpenHistoryEntry}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
      </div>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar (Clean breadcrumb + actions) */}
        <header className="no-print flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-500 sm:inline whitespace-nowrap shrink-0 dark:text-slate-400">
                Choithram AI Review
              </span>
              <span className="hidden text-slate-300 sm:inline dark:text-slate-600">/</span>
              <span className="truncate font-display font-semibold text-[#0F294A] dark:text-white">
                {NAV_LABELS[activeNav]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))
              }
              aria-label="Toggle light or dark mode"
              title="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('upload')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#163a66] whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Upload Document</span>
              <span className="sm:hidden">Upload</span>
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <div
          className={
            isFullHeightWorkspace
              ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
              : 'min-h-0 flex-1 overflow-y-auto'
          }
        >
          {activeNav === 'dashboard' && (
            <DashboardView
              branding={settings.branding}
              history={history}
              onNavigate={setActiveNav}
              onQuickFileDrop={(files) => {
                setPendingQuickFiles(files);
                setActiveNav('upload');
              }}
              onOpenSampleSnapshot={() => {
                setRecentDocs((prev) => [
                  SAMPLE_SNAPSHOT_DOCUMENT,
                  ...prev.filter((d) => d.id !== SAMPLE_SNAPSHOT_DOCUMENT.id),
                ]);
                setActiveDocId(SAMPLE_SNAPSHOT_DOCUMENT.id);
                setActiveNav('workspace');
              }}
              onOpenHistoryEntry={handleOpenHistoryEntry}
            />
          )}

          {activeNav === 'upload' && (
            <UploadView
              profiles={profiles}
              defaultProfileId={settings.defaultProfileId}
              defaultCategory={settings.defaultCategory}
              defaultLanguage={settings.reportLanguage}
              maxFileSizeMB={settings.maxFileSizeMB}
              pendingQuickFiles={pendingQuickFiles}
              onClearPendingQuickFiles={() => setPendingQuickFiles([])}
              onDocumentReady={handleDocumentReady}
              onSendMultipleToBatch={(files, category) => {
                setBatchInitialFiles({ files, category });
                setActiveNav('batch');
              }}
            />
          )}

          {activeNav === 'workspace' && (
            <WorkspaceView
              doc={activeDoc}
              recentDocs={recentDocs}
              branding={settings.branding}
              isAnalyzing={isAnalyzing}
              analysisError={analysisError}
              reportLanguage={selectedReportLang}
              onRunAnalysis={() => {
                if (activeDoc) {
                  runAnalysisForDoc(
                    activeDoc,
                    selectedProfileId,
                    selectedReportLang,
                    activeTemplateText
                  );
                }
              }}
              onSelectDoc={(doc) => {
                setActiveDocId(doc.id);
                setAnalysisError(null);
              }}
              onUpdateIssues={handleUpdateIssues}
              onSaveReview={() => {
                if (activeDoc && activeDoc.report) {
                  upsertHistoryFromDoc(activeDoc);
                  notify('Review metadata saved locally.', 'success');
                }
              }}
              onOpenReport={() => setActiveNav('report')}
              onGoUpload={() => setActiveNav('upload')}
              onNotify={notify}
            />
          )}

          {activeNav === 'report' && (
            <ReportView
              doc={activeDoc}
              branding={settings.branding}
              onUpdateReport={handleUpdateReport}
              onBackToWorkspace={() => setActiveNav('workspace')}
              onNotify={notify}
            />
          )}

          {activeNav === 'parameters' && (
            <ParametersView
              profiles={profiles}
              onSaveProfiles={setProfiles}
              onNotify={notify}
            />
          )}

          {activeNav === 'templates' && (
            <TemplatesView
              branding={settings.branding}
              onUpdateBranding={(branding) => setSettings((s) => ({ ...s, branding }))}
              onNotify={notify}
            />
          )}

          {(activeNav === 'history' || activeNav === 'recent') && (
            <HistoryView
              mode={activeNav}
              history={history}
              recentDocs={recentDocs}
              onOpenHistoryEntry={handleOpenHistoryEntry}
              onOpenRecentDoc={(doc) => {
                setActiveDocId(doc.id);
                setActiveNav('workspace');
              }}
              onDeleteHistoryEntry={(id) => {
                setHistory((prev) => prev.filter((h) => h.id !== id));
                notify('History record deleted.', 'info');
              }}
              onDeleteRecentDoc={(id) => {
                setRecentDocs((prev) => {
                  const next = prev.filter((d) => d.id !== id);
                  if (activeDocId === id) setActiveDocId(next[0]?.id || null);
                  return next;
                });
                notify('Session file removed.', 'info');
              }}
            />
          )}

          {activeNav === 'comparison' && <ComparisonView onNotify={notify} />}

          {activeNav === 'batch' && (
            <BatchView
              profiles={profiles}
              defaultProfileId={settings.defaultProfileId}
              reportLanguage={settings.reportLanguage}
              initialFiles={batchInitialFiles}
              onClearInitialFiles={() => setBatchInitialFiles(null)}
              onBatchCompleteDoc={(doc) => {
                setRecentDocs((prev) => [doc, ...prev.filter((d) => d.id !== doc.id)].slice(0, 15));
                upsertHistoryFromDoc(doc);
              }}
              onOpenDocInWorkspace={(doc) => {
                setRecentDocs((prev) => [doc, ...prev.filter((d) => d.id !== doc.id)]);
                setActiveDocId(doc.id);
                setActiveNav('workspace');
              }}
              onNotify={notify}
            />
          )}

          {activeNav === 'settings' && (
            <SettingsView
              settings={settings}
              profiles={profiles}
              onUpdateSettings={setSettings}
              onClearHistory={() => {
                setHistory([]);
                notify('Review history cleared.', 'info');
              }}
              onDeleteAllSessionFiles={() => {
                setRecentDocs([]);
                setActiveDocId(null);
                notify('All uploaded session files deleted from memory.', 'info');
              }}
              onOpenTemplates={() => setActiveNav('templates')}
            />
          )}
        </div>
      </div>

      {/* Subtle Toast Notifications */}
      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-5 right-5 z-50 flex max-w-md items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg transition-all ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-white text-emerald-900 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-200'
              : toast.type === 'error'
                ? 'border-red-200 bg-white text-red-900 dark:border-red-800 dark:bg-slate-900 dark:text-red-200'
                : 'border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : toast.type === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          ) : (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          )}
          <span className="flex-1 leading-relaxed">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
