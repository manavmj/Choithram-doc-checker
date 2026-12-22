import { useMemo, useState } from 'react';
import { Search, Trash2, FolderOpen, FileText, FileSpreadsheet, FileImage } from 'lucide-react';
import {
  ActiveDocument,
  DocumentCategory,
  ReviewHistoryEntry,
  ReviewStatus,
} from '../types';
import { DOCUMENT_CATEGORIES } from '../data/defaults';
import { formatBytes, formatDate } from '../utils/documentParser';

interface HistoryViewProps {
  mode: 'history' | 'recent';
  history: ReviewHistoryEntry[];
  recentDocs: ActiveDocument[];
  onOpenHistoryEntry: (entry: ReviewHistoryEntry) => void;
  onOpenRecentDoc: (doc: ActiveDocument) => void;
  onDeleteHistoryEntry: (id: string) => void;
  onDeleteRecentDoc: (id: string) => void;
}

export function HistoryView({
  mode,
  history,
  recentDocs,
  onOpenHistoryEntry,
  onOpenRecentDoc,
  onDeleteHistoryEntry,
  onDeleteRecentDoc,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReviewStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | DocumentCategory>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((h) => {
      if (statusFilter !== 'all' && h.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && h.category !== categoryFilter) return false;
      if (q) {
        return (
          h.documentName.toLowerCase().includes(q) ||
          h.reportId.toLowerCase().includes(q) ||
          (h.department || '').toLowerCase().includes(q) ||
          (h.teacherName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [history, search, statusFilter, categoryFilter]);

  if (mode === 'recent') {
    return (
      <div className="mx-auto w-full max-w-[1160px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F294A] dark:text-white">
            Recent Files
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Active documents loaded in this browser session. Uploaded document binaries are cleared automatically when you close or reset the session.
          </p>
        </div>

        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {recentDocs.map((doc) => {
            const Icon =
              doc.fileKind === 'excel'
                ? FileSpreadsheet
                : doc.fileKind === 'image'
                  ? FileImage
                  : FileText;
            return (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Icon className="h-5 w-5 shrink-0 text-[#0F294A] dark:text-blue-400" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {doc.metadata.documentTitle}
                      {doc.isSample ? (
                        <span className="ml-2 text-xs font-normal text-blue-600 dark:text-blue-400">
                          Sample
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{doc.fileName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{doc.fileKind}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(doc.fileSize)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDate(doc.uploadedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{doc.report?.reviewStatus || 'Pending'}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenRecentDoc(doc)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163a66] dark:bg-blue-600"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Open Workspace
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmDeleteId === doc.id) {
                        onDeleteRecentDoc(doc.id);
                        setConfirmDeleteId(null);
                      } else {
                        setConfirmDeleteId(doc.id);
                      }
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                      confirmDeleteId === doc.id
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-slate-300 text-slate-600 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {confirmDeleteId === doc.id ? 'Confirm Delete' : <Trash2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            );
          })}
          {recentDocs.length === 0 && (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No active files in this session.
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1240px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F294A] dark:text-white">
          Review History
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Search, filter, reopen, or remove saved review metadata. Document content is not permanently stored in local browser storage by default.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search document name, ID, department, or teacher..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | DocumentCategory)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="all">All Categories</option>
          {DOCUMENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ReviewStatus)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="all">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="In Review">In Review</option>
          <option value="Approved">Approved</option>
          <option value="Revision Required">Revision Required</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Document & Version</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Review Date</th>
                <th className="px-4 py-3 text-right">Score</th>
                <th className="px-4 py-3 text-right">Issues</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredHistory.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-5 py-3">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {entry.documentName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {entry.reportId} · {entry.version} · {entry.fileKind.toUpperCase()}
                      {entry.isDemoData ? ' · Demo record' : ''}
                    </div>
                    {entry.reviewerComments && (
                      <div className="mt-0.5 max-w-md truncate text-[11px] text-slate-500">
                        {entry.reviewerComments}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{entry.category}</td>
                  <td className="px-4 py-3 tabular-nums text-slate-500 dark:text-slate-400">
                    {formatDate(entry.reviewDate)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {entry.score}/100
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {entry.issueCount}
                    {entry.criticalCount > 0 && (
                      <span className="ml-1 text-red-600 dark:text-red-400">
                        ({entry.criticalCount} crit.)
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium whitespace-nowrap">
                    <span
                      className={
                        entry.status === 'Approved'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : entry.status === 'Revision Required'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-blue-700 dark:text-blue-400'
                      }
                    >
                      {entry.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenHistoryEntry(entry)}
                        className="font-semibold text-[#0F294A] hover:underline dark:text-blue-400"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirmDeleteId === entry.id) {
                            onDeleteHistoryEntry(entry.id);
                            setConfirmDeleteId(null);
                          } else {
                            setConfirmDeleteId(entry.id);
                          }
                        }}
                        className={
                          confirmDeleteId === entry.id
                            ? 'rounded bg-red-600 px-2 py-0.5 font-semibold text-white'
                            : 'text-slate-400 hover:text-red-600'
                        }
                      >
                        {confirmDeleteId === entry.id ? 'Confirm' : <Trash2 className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredHistory.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No matching review records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
