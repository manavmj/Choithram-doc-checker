import React, { useRef, useState } from 'react';
import {
  Upload,
  FileText,
  FileSpreadsheet,
  SlidersHorizontal,
  FileCheck2,
  ArrowRight,
  FolderOpen,
  GitCompare,
  Layers,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { BrandingConfig, NavSection, ReviewHistoryEntry } from '../types';
import { formatDate } from '../utils/documentParser';

interface DashboardViewProps {
  branding: BrandingConfig;
  history: ReviewHistoryEntry[];
  onNavigate: (nav: NavSection) => void;
  onQuickFileDrop: (files: File[]) => void;
  onOpenSampleSnapshot: () => void;
  onOpenHistoryEntry: (entry: ReviewHistoryEntry) => void;
}

export function DashboardView({
  branding,
  history,
  onNavigate,
  onQuickFileDrop,
  onOpenSampleSnapshot,
  onOpenHistoryEntry,
}: DashboardViewProps) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const totalReviewed = history.length;
  const pendingCount = history.filter(
    (h) => h.status === 'Pending' || h.status === 'In Review'
  ).length;
  const approvedCount = history.filter((h) => h.status === 'Approved').length;
  const revisionCount = history.filter((h) => h.status === 'Revision Required').length;

  const avgScore =
    history.length > 0
      ? Math.round(history.reduce((sum, h) => sum + h.score, 0) / history.length)
      : 0;

  const statusChartData = [
    { name: 'Approved', count: approvedCount, color: '#16A34A' },
    { name: 'In Review', count: pendingCount, color: '#2563EB' },
    { name: 'Revision Req.', count: revisionCount, color: '#DC2626' },
  ];

  // Aggregate category counts
  const categoryMap = new Map<string, { category: string; avgScore: number; count: number; total: number }>();
  for (const h of history) {
    const existing = categoryMap.get(h.category) || { category: h.category, avgScore: 0, count: 0, total: 0 };
    existing.count += 1;
    existing.total += h.score;
    existing.avgScore = Math.round(existing.total / existing.count);
    categoryMap.set(h.category, existing);
  }
  const categoryChartData = Array.from(categoryMap.values()).slice(0, 6);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) onQuickFileDrop(files);
  };

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Welcome header & dominant upload dropzone */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div>
            <div className="flex items-center gap-3">
              {branding.logoUrl && (
                <img
                  src={branding.logoUrl}
                  alt={branding.schoolName}
                  referrerPolicy="no-referrer"
                  className="h-11 w-11 shrink-0 rounded-full object-contain"
                />
              )}
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F294A] dark:text-white text-balance">
                  Academic Document Review Desk
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {branding.schoolName} · {branding.campusName}
                </p>
              </div>
            </div>
            <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
              Review lesson plans, HOD reports, question papers, worksheets, circulars, and Excel snapshot matrices in English and Hindi with interactive text mapping, structured scoring, and branded exports.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('upload')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F294A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#163a66] whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Upload className="h-4 w-4" />
              Upload Document
            </button>
            <button
              type="button"
              onClick={onOpenSampleSnapshot}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <FileSpreadsheet className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Open Sample Snapshot PDF
            </button>
          </div>
        </div>

        {/* Quick Drag-and-Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center transition-colors lg:col-span-5 ${
            dragging
              ? 'border-blue-600 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/40'
              : 'border-slate-300 bg-slate-50 hover:border-[#0F294A] hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-blue-500 dark:hover:bg-slate-800/70'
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
              if (files.length > 0) onQuickFileDrop(files);
              e.target.value = '';
            }}
          />
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#0F294A] shadow-sm dark:bg-slate-800 dark:text-blue-400">
            <Upload className="h-5 w-5" />
          </div>
          <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Drop files here or click to browse
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            PDF · DOCX · Excel (.xlsx, .xls, .csv) · Images · TXT
          </p>
          <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
            Supports scanned pages, bilingual English/Hindi text, and multi-sheet spreadsheets
          </p>
        </div>
      </section>

      {/* KPI Row — Single elevation flat hairline cards */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Documents Reviewed
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold tabular-nums text-[#0F294A] dark:text-white">
              {totalReviewed}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Avg {avgScore}/100
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Pending / In Review
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
              {pendingCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">awaiting action</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Approved Documents
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {approvedCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">ready for filing</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Revision Required
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold tabular-nums text-red-700 dark:text-red-400">
              {revisionCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">issues flagged</span>
          </div>
        </div>
      </section>

      {/* Analytics + Quick Access */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Review Status Distribution
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {totalReviewed} records
            </span>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(148,163,184,0.12)' }}
                  contentStyle={{
                    backgroundColor: '#0F294A',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={56}>
                  {statusChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Average Score by Category
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">out of 100</span>
          </div>
          <div className="h-[220px] w-full">
            {categoryChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                >
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={108}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F294A',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="avgScore" fill="#2563EB" radius={[0, 6, 6, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                Scores appear after your first document review.
              </div>
            )}
          </div>
        </div>

        {/* Quick access panel */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Quick Access
            </h2>
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {[
                { label: 'Review Parameters', sub: '23 criteria & profiles', icon: SlidersHorizontal, nav: 'parameters' as NavSection },
                { label: 'Report Templates', sub: 'Letterhead & bilingual preview', icon: FileCheck2, nav: 'templates' as NavSection },
                { label: 'Compare Versions', sub: 'Original vs. revised diff', icon: GitCompare, nav: 'comparison' as NavSection },
                { label: 'Batch Review', sub: 'Process multiple files', icon: Layers, nav: 'batch' as NavSection },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.nav}
                    type="button"
                    onClick={() => onNavigate(item.nav)}
                    className="flex w-full items-center justify-between gap-2 py-3 text-left transition-colors hover:text-blue-600 dark:hover:text-blue-400"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0 text-slate-400" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {item.label}
                        </div>
                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {item.sub}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Recent Review Activity Table */}
      <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Recent Review Activity
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Demonstration records are explicitly labeled. New reviews are saved locally as metadata only.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-semibold text-blue-600 hover:underline whitespace-nowrap shrink-0 dark:text-blue-400"
          >
            View full history
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Document</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Score</th>
                <th className="px-4 py-3 text-right">Issues</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {history.slice(0, 5).map((entry) => (
                <tr
                  key={entry.id}
                  className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-slate-900 dark:text-slate-100">
                          {entry.documentName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {entry.reportId} · {entry.fileKind.toUpperCase()}
                          {entry.isDemoData ? ' · Demo record' : ''}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {entry.category}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {formatDate(entry.reviewDate)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                    {entry.score}/100
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                    {entry.issueCount}
                    {entry.criticalCount > 0 ? (
                      <span className="ml-1 text-red-600 dark:text-red-400">
                        ({entry.criticalCount} crit.)
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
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
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenHistoryEntry(entry)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F294A] hover:text-blue-600 whitespace-nowrap dark:text-blue-400 dark:hover:text-blue-300"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Open
                    </button>
                  </td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No review records yet. Upload a document to start your first review.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
