import { useState } from 'react';
import {
  Printer,
  Download,
  FileText,
  ArrowLeft,
  Languages,
  Loader2,
  CheckCircle2,
  AlertCircle,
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
import {
  ActiveDocument,
  BrandingConfig,
  ReportLanguage,
  ReviewReportData,
  ReviewStatus,
} from '../types';
import { formatDate } from '../utils/documentParser';
import {
  exportAnnotatedPdf,
  exportBrandedPdfReport,
  exportBrandedWordReport,
  exportCorrectedDocx,
  exportCorrectedExcel,
} from '../utils/exportUtils';
import { EMPTY_STATE_NO_ISSUES_MESSAGE } from '../data/defaults';

interface ReportViewProps {
  doc: ActiveDocument | null;
  branding: BrandingConfig;
  onUpdateReport: (report: ReviewReportData) => void;
  onBackToWorkspace: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function ReportView({
  doc,
  branding,
  onUpdateReport,
  onBackToWorkspace,
  onNotify,
}: ReportViewProps) {
  const [translating, setTranslating] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);

  if (!doc || !doc.report) {
    return (
      <div className="mx-auto max-w-xl p-10 text-center">
        <FileText className="mx-auto h-10 w-10 text-slate-400" />
        <h2 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-white">
          No review report generated yet
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Open a document in the Workspace and run AI analysis to generate a Choithram-branded review report.
        </p>
        <button
          type="button"
          onClick={onBackToWorkspace}
          className="mt-4 rounded-lg bg-[#0F294A] px-4 py-2 text-sm font-semibold text-white dark:bg-blue-600"
        >
          Go to Workspace
        </button>
      </div>
    );
  }

  const report = doc.report;
  const lang = report.reportLanguage;
  const showHi = lang === 'hi' || lang === 'both';
  const showEn = lang === 'en' || lang === 'both';

  const criticalCount = report.issues.filter((i) => i.severity === 'critical').length;
  const grammarCount = report.issues.filter((i) => i.highlightGroup === 'grammar').length;
  const formatCount = report.issues.filter((i) => i.highlightGroup === 'formatting').length;
  const contentCount = report.issues.filter((i) => i.highlightGroup === 'content').length;

  const chartData = report.categoryScores
    .filter((c) => c.evaluated && c.score !== null)
    .map((c) => ({
      name: c.category.length > 18 ? c.category.slice(0, 17) + '…' : c.category,
      score: c.score ?? 0,
    }));

  const handleLanguageChange = async (nextLang: ReportLanguage) => {
    const needsHindi = (nextLang === 'hi' || nextLang === 'both') && !report.executiveSummaryHi;
    if (needsHindi) {
      setTranslating(true);
      try {
        const resp = await fetch('/api/translate-report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            executiveSummary: report.executiveSummary,
            recommendations: report.recommendations,
            issues: report.issues.map((i) => ({
              id: i.id,
              category: i.category,
              explanation: i.explanation,
            })),
          }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || 'Translation failed.');
        const map = new Map<string, { categoryHi: string; explanationHi: string }>();
        for (const t of data.issueTranslations || []) {
          map.set(t.id, t);
        }
        onUpdateReport({
          ...report,
          reportLanguage: nextLang,
          executiveSummaryHi: data.executiveSummaryHi,
          recommendationsHi: data.recommendationsHi,
          issues: report.issues.map((iss) => ({
            ...iss,
            explanationHi: map.get(iss.id)?.explanationHi || iss.explanationHi,
          })),
        });
        onNotify('Hindi report translation generated.', 'success');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Translation failed.', 'error');
      } finally {
        setTranslating(false);
      }
    } else {
      onUpdateReport({ ...report, reportLanguage: nextLang });
    }
  };

  const handlePdfDownload = async () => {
    setExporting('pdf');
    try {
      const res = await exportBrandedPdfReport(report, branding, doc);
      if (res.usedPrintFallbackNotice) {
        onNotify(res.usedPrintFallbackNotice, 'info');
      } else {
        onNotify('Branded PDF report downloaded.', 'success');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'PDF export failed.', 'error');
    } finally {
      setExporting(null);
    }
  };

  const handleWordDownload = async () => {
    setExporting('word');
    try {
      await exportBrandedWordReport(report, branding, doc);
      onNotify('Branded Word (.docx) report downloaded.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Word export failed.', 'error');
    } finally {
      setExporting(null);
    }
  };

  const handleCorrectedExport = async () => {
    setExporting('corrected');
    try {
      if (doc.fileKind === 'pdf') {
        await exportAnnotatedPdf(doc, report);
        onNotify('Annotated PDF downloaded.', 'success');
      } else if (doc.fileKind === 'excel') {
        exportCorrectedExcel(doc, report.issues);
        onNotify('Reviewed Excel file downloaded.', 'success');
      } else {
        await exportCorrectedDocx(doc, report.issues);
        onNotify('Corrected DOCX downloaded.', 'success');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1040px] space-y-5 px-4 py-6 sm:px-6">
      {/* Action Toolbar (Hidden when printing) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Workspace
          </button>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <Languages className="ml-1.5 h-3.5 w-3.5 text-slate-500" />
            {[
              { id: 'en' as ReportLanguage, label: 'EN' },
              { id: 'hi' as ReportLanguage, label: 'हिंदी' },
              { id: 'both' as ReportLanguage, label: 'Both' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={translating}
                onClick={() => handleLanguageChange(opt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  lang === opt.id
                    ? 'bg-white text-[#0F294A] shadow-sm dark:bg-slate-950 dark:text-blue-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
            {translating && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin text-blue-600" />}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
          <button
            type="button"
            disabled={exporting === 'corrected'}
            onClick={handleCorrectedExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            {doc.fileKind === 'pdf'
              ? 'Annotated PDF'
              : doc.fileKind === 'excel'
                ? 'Reviewed XLSX'
                : 'Corrected DOCX'}
          </button>
          <button
            type="button"
            disabled={exporting === 'word'}
            onClick={handleWordDownload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {exporting === 'word' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            Word Report
          </button>
          <button
            type="button"
            disabled={exporting === 'pdf'}
            onClick={handlePdfDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#163a66] whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {exporting === 'pdf' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            PDF Report
          </button>
        </div>
      </div>

      {/* Branded Printable A4 Sheet */}
      <article className="print-report-sheet overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {/* School Header */}
        <header className="bg-[#0F294A] px-6 py-5 text-white">
          {branding.customHeaderImage ? (
            <img
              src={branding.customHeaderImage}
              alt="Custom School Header"
              className="mb-3 max-h-20 w-full object-contain bg-white rounded p-1"
            />
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {branding.logoUrl && (
                <img
                  src={branding.logoUrl}
                  alt={branding.schoolName}
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 shrink-0 rounded-full bg-white p-0.5 object-contain"
                />
              )}
              <div>
                <h1 className="font-display text-xl font-bold tracking-tight">
                  {branding.schoolName}
                </h1>
                <p className="text-xs text-blue-100">
                  {branding.headerSubtitle}
                </p>
                <p className="mt-0.5 text-[11px] text-blue-200/90">
                  {branding.motto} · {branding.campusName}
                </p>
              </div>
            </div>
            <div className="text-right text-xs tabular-nums">
              <div className="font-mono font-semibold text-white">{report.reportId}</div>
              <div className="text-blue-100">Review Date: {formatDate(report.reviewDate)}</div>
              <div className="text-blue-200/90">
                Format: {branding.letterheadDocRef} · Rev. {branding.revNoDate}
              </div>
            </div>
          </div>
        </header>

        <div className="space-y-6 p-6 sm:p-8">
          {/* Document Summary Strip */}
          <div className="print-avoid-break flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                {report.documentType}
                {report.isDemoData ? ' · Pre-loaded Sample Audit' : ''}
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#0F294A] dark:text-white">
                {report.documentTitle}
              </h2>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                <span>Dept: {doc.metadata.department || 'Not specified'}</span>
                <span>Teacher: {doc.metadata.teacherName || 'Not specified'}</span>
                <span>Class: {doc.metadata.classLevel || 'Not specified'}</span>
                <span>Session: {doc.metadata.academicSession || '2026–27'}</span>
                <span>Reviewer: {doc.metadata.reviewerName || 'Academic Review Desk'}</span>
              </div>
            </div>

            <div className="flex items-center gap-5 shrink-0">
              <div className="text-right">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Overall Quality Score
                </div>
                <div className="font-display text-4xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                  {report.overallScore}
                  <span className="text-base font-medium text-slate-400">/100</span>
                </div>
              </div>
              <div className="no-print">
                <label className="mb-1 block text-[10px] font-medium text-slate-500">
                  Final Status
                </label>
                <select
                  value={report.reviewStatus}
                  onChange={(e) =>
                    onUpdateReport({
                      ...report,
                      reviewStatus: e.target.value as ReviewStatus,
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="Pending">Pending</option>
                  <option value="In Review">In Review</option>
                  <option value="Approved">Approved</option>
                  <option value="Revision Required">Revision Required</option>
                </select>
              </div>
              <div className="hidden print:block rounded border border-slate-300 px-3 py-1.5 text-xs font-bold text-[#0F294A]">
                {report.reviewStatus}
              </div>
            </div>
          </div>

          {/* Issue Counts Grid */}
          <div className="print-avoid-break grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: 'Total Issues', val: report.issues.length, cls: 'text-[#0F294A] dark:text-white' },
              { label: 'Critical', val: criticalCount, cls: 'text-red-700 dark:text-red-400' },
              { label: 'Grammar & Spelling', val: grammarCount, cls: 'text-amber-700 dark:text-amber-400' },
              { label: 'Formatting', val: formatCount, cls: 'text-blue-700 dark:text-blue-400' },
              { label: 'Content / Missing', val: contentCount + report.missingSections.length, cls: 'text-sky-700 dark:text-sky-400' },
            ].map((k) => (
              <div
                key={k.label}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{k.label}</div>
                <div className={`mt-1 font-display text-2xl font-bold tabular-nums ${k.cls}`}>
                  {k.val}
                </div>
              </div>
            ))}
          </div>

          {/* Executive Summary */}
          <section className="print-avoid-break space-y-2">
            <h3 className="font-display text-sm font-bold text-[#0F294A] dark:text-blue-300">
              Executive Summary {showHi ? '/ कार्यकारी सारांश' : ''}
            </h3>
            {showEn && (
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {report.executiveSummary}
              </p>
            )}
            {showHi && report.executiveSummaryHi && (
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {report.executiveSummaryHi}
              </p>
            )}
          </section>

          {/* Category Scores Chart + Table */}
          <section className="print-avoid-break grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <h3 className="mb-3 font-display text-sm font-bold text-[#0F294A] dark:text-blue-300">
                Category-wise Scores
              </h3>
              <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2">Parameter</th>
                      <th className="px-3 py-2 text-right">Issues</th>
                      <th className="px-3 py-2 text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.categoryScores.map((cs, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 text-slate-800 dark:text-slate-200">
                          {showEn && cs.category}
                          {showHi && cs.categoryHi ? (
                            <span className={showEn ? 'ml-1 text-slate-500' : ''}>
                              {showEn ? `(${cs.categoryHi})` : cs.categoryHi}
                            </span>
                          ) : null}
                          {cs.note && (
                            <div className="text-[10px] text-slate-500">{cs.note}</div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {cs.evaluated ? cs.issueCount : '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                          {cs.evaluated && cs.score !== null ? (
                            <span
                              className={
                                cs.score >= 80
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : cs.score >= 65
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-red-700 dark:text-red-400'
                              }
                            >
                              {cs.score}/100
                            </span>
                          ) : (
                            <span className="font-sans font-normal text-slate-400">
                              Not evaluated
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="no-print lg:col-span-6">
              <h3 className="mb-3 font-display text-sm font-bold text-[#0F294A] dark:text-blue-300">
                Score Breakdown Chart
              </h3>
              <div className="h-[220px] rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ left: 8, right: 16 }}>
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" width={115} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F294A',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="score" radius={[0, 5, 5, 0]} barSize={18}>
                      {chartData.map((entry, idx) => (
                        <Cell
                          key={idx}
                          fill={entry.score >= 80 ? '#16A34A' : entry.score >= 65 ? '#D97706' : '#DC2626'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Missing Sections */}
          {report.missingSections.length > 0 && (
            <section className="print-avoid-break rounded-lg border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/50 dark:bg-amber-950/30">
              <h3 className="flex items-center gap-1.5 font-display text-xs font-bold text-amber-900 dark:text-amber-300">
                <AlertCircle className="h-4 w-4" />
                Missing Sections / Required Items
              </h3>
              <ul className="mt-2 list-disc pl-5 space-y-1 text-xs text-amber-900 dark:text-amber-200">
                {report.missingSections.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Detailed Corrections Table */}
          <section className="space-y-3">
            <h3 className="font-display text-sm font-bold text-[#0F294A] dark:text-blue-300">
              Detailed Corrections & Findings ({report.issues.length})
            </h3>

            {report.issues.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                {EMPTY_STATE_NO_ISSUES_MESSAGE}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full min-w-[700px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2.5">Ref / Page</th>
                      <th className="px-3 py-2.5">Category</th>
                      <th className="px-3 py-2.5">Original Text</th>
                      <th className="px-3 py-2.5">Suggested Correction</th>
                      <th className="px-3 py-2.5">Explanation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.issues.map((iss) => (
                      <tr key={iss.id} className="print-avoid-break align-top">
                        <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                          <div className="font-mono font-semibold text-slate-900 dark:text-white">
                            {iss.id}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Pg {iss.pageNumber}
                            {iss.cellRef ? ` · ${iss.cellRef}` : ''}
                          </div>
                          <div className="mt-0.5 text-[10px] capitalize text-slate-500">
                            {iss.status}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {iss.category}
                          </div>
                          <div
                            className={`text-[10px] font-semibold uppercase ${
                              iss.severity === 'critical'
                                ? 'text-red-700 dark:text-red-400'
                                : iss.severity === 'major'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-blue-700 dark:text-blue-400'
                            }`}
                          >
                            {iss.severity}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-red-900 dark:text-red-300">
                          {iss.originalText || '(Missing section)'}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-emerald-900 dark:text-emerald-300">
                          {iss.editedCorrection || iss.suggestedCorrection}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                          {showEn && <div>{iss.explanation}</div>}
                          {showHi && iss.explanationHi && (
                            <div className={showEn ? 'mt-1 text-slate-500 dark:text-slate-400' : ''}>
                              {iss.explanationHi}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Recommendations & Limitations */}
          <section className="print-avoid-break grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <h3 className="mb-2 font-display text-sm font-bold text-[#0F294A] dark:text-blue-300">
                Recommendations {showHi ? '/ सुझाव' : ''}
              </h3>
              <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {showEn && report.recommendations.map((r, i) => <li key={`en-${i}`}>{r}</li>)}
                {showHi &&
                  report.recommendationsHi?.map((r, i) => <li key={`hi-${i}`}>{r}</li>)}
              </ul>
            </div>
            <div>
              <h3 className="mb-2 font-display text-sm font-bold text-[#0F294A] dark:text-blue-300">
                Audit Scope & Limitations
              </h3>
              <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {report.limitations.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
                <li>
                  AI-assisted review highlights verifiable issues based on selected parameters and does not guarantee a completely error-free document.
                </li>
              </ul>
            </div>
          </section>

          {/* Reviewer Comments */}
          <section className="print-avoid-break">
            <label className="mb-1.5 block font-display text-sm font-bold text-[#0F294A] dark:text-blue-300">
              Reviewer Comments
            </label>
            <textarea
              rows={2}
              value={report.reviewerComments}
              onChange={(e) =>
                onUpdateReport({ ...report, reviewerComments: e.target.value })
              }
              placeholder="Add Principal, Director, or HOD remarks prior to signing off..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </section>

          {/* Signatures Block matching Choithram Snapshot layout */}
          <section className="print-avoid-break grid grid-cols-2 gap-6 border-t border-slate-200 pt-10 sm:grid-cols-4 dark:border-slate-800">
            {branding.signatories.map((sig) => (
              <div key={sig} className="text-center">
                <div className="mb-2 h-8 border-b border-slate-400 dark:border-slate-600" />
                <div className="text-[11px] font-bold tracking-wide text-[#0F294A] dark:text-slate-200">
                  {sig}
                </div>
              </div>
            ))}
          </section>

          {/* Branded Footer */}
          <footer className="border-t border-slate-200 pt-3 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {branding.customFooterImage ? (
              <img
                src={branding.customFooterImage}
                alt="Custom Footer"
                className="mx-auto mb-2 max-h-12 object-contain"
              />
            ) : null}
            <div>
              {branding.footerText} · Report {report.reportId} · Model: {report.modelUsed}
            </div>
          </footer>
        </div>
      </article>
    </div>
  );
}
