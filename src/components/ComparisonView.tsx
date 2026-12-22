import { useState } from 'react';
import { Upload, GitCompare, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { diffLines } from 'diff';
import { ComparisonResult } from '../types';
import { extractPlainTextForComparison } from '../utils/documentParser';

interface ComparisonViewProps {
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function ComparisonView({ onNotify }: ComparisonViewProps) {
  const [originalTitle, setOriginalTitle] = useState('Original Version');
  const [revisedTitle, setRevisedTitle] = useState('Revised Version');
  const [originalText, setOriginalText] = useState('');
  const [revisedText, setRevisedText] = useState('');
  const [previousIssues, setPreviousIssues] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ComparisonResult | null>(null);

  const handleFile = async (file: File, side: 'original' | 'revised') => {
    try {
      const extracted = await extractPlainTextForComparison(file);
      if (side === 'original') {
        setOriginalTitle(extracted.title);
        setOriginalText(extracted.text);
      } else {
        setRevisedTitle(extracted.title);
        setRevisedText(extracted.text);
      }
      onNotify(`Loaded ${file.name} for comparison.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to extract file text.', 'error');
    }
  };

  const runAiComparison = async () => {
    if (!originalText.trim() || !revisedText.trim()) {
      onNotify('Upload or paste both Original and Revised versions first.', 'info');
      return;
    }
    setLoading(true);
    try {
      const resp = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalTitle,
          revisedTitle,
          originalText,
          revisedText,
          previousIssues: previousIssues
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Comparison failed.');
      setResult(data);
      onNotify('Version comparison completed.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Comparison failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const lineDiffs =
    originalText && revisedText ? diffLines(originalText.slice(0, 12000), revisedText.slice(0, 12000)) : [];

  return (
    <div className="mx-auto w-full max-w-[1240px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F294A] dark:text-white">
          Document Version Comparison
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Upload an original and revised version (PDF, DOCX, Excel, CSV, or TXT) to inspect added, deleted, and corrected content side by side.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {[
          {
            label: 'Original Version',
            side: 'original' as const,
            title: originalTitle,
            setTitle: setOriginalTitle,
            text: originalText,
            setText: setOriginalText,
          },
          {
            label: 'Revised Version',
            side: 'revised' as const,
            title: revisedTitle,
            setTitle: setRevisedTitle,
            text: revisedText,
            setText: setRevisedText,
          },
        ].map((pane) => (
          <div
            key={pane.side}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {pane.label}
              </h2>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5" />
                Upload File
                <input
                  type="file"
                  accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f, pane.side);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <input
              type="text"
              value={pane.title}
              onChange={(e) => pane.setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <textarea
              rows={8}
              value={pane.text}
              onChange={(e) => pane.setText(e.target.value)}
              placeholder={`Paste or upload ${pane.label.toLowerCase()} text...`}
              className="w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs leading-relaxed dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Optional Previous Review Feedback (one per line)
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <textarea
            rows={2}
            value={previousIssues}
            onChange={(e) => setPreviousIssues(e.target.value)}
            placeholder="e.g., Fix spelling of 'participeted' on row 1&#10;Add serial number 10 for ALUMNI NETWORK"
            className="flex-1 rounded-lg border border-slate-300 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button
            type="button"
            disabled={loading || !originalText.trim() || !revisedText.trim()}
            onClick={runAiComparison}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0F294A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163a66] disabled:opacity-50 sm:self-end dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitCompare className="h-4 w-4" />}
            Compare with AI
          </button>
        </div>
      </div>

      {/* AI Structured Comparison Result */}
      {result && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F294A] dark:text-white">
                Revision Compliance Summary
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{result.summary}</p>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-500">Compliance Score</div>
              <div className="font-display text-3xl font-bold tabular-nums text-[#0F294A] dark:text-blue-400">
                {result.complianceScore}/100
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Corrected Errors ({result.correctedErrors.length})
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-emerald-900 dark:text-emerald-200">
                {result.correctedErrors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
                {result.correctedErrors.length === 0 && <li>No prior errors explicitly marked resolved.</li>}
              </ul>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/50 dark:bg-amber-950/30">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                <AlertCircle className="h-4 w-4" />
                Unresolved Issues ({result.unresolvedIssues.length})
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-900 dark:text-amber-200">
                {result.unresolvedIssues.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
                {result.unresolvedIssues.length === 0 && <li>No unresolved issues flagged.</li>}
              </ul>
            </div>
          </div>

          {result.changes.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Section</th>
                    <th className="px-3 py-2">Original</th>
                    <th className="px-3 py-2">Revised</th>
                    <th className="px-3 py-2">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {result.changes.map((c) => (
                    <tr key={c.id} className="align-top">
                      <td className="px-3 py-2 font-semibold uppercase whitespace-nowrap">
                        <span
                          className={
                            c.changeType === 'added'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : c.changeType === 'deleted'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-blue-700 dark:text-blue-400'
                          }
                        >
                          {c.changeType}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{c.section}</td>
                      <td className="px-3 py-2 text-red-900 dark:text-red-300">{c.originalText || '—'}</td>
                      <td className="px-3 py-2 text-emerald-900 dark:text-emerald-300">{c.revisedText || '—'}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{c.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Deterministic Inline Line Diff */}
      {lineDiffs.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-3 font-display text-sm font-bold text-slate-900 dark:text-white">
            Direct Text Diff Preview
          </h3>
          <pre className="max-h-[320px] overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap dark:border-slate-800 dark:bg-slate-950">
            {lineDiffs.map((part, idx) => (
              <span
                key={idx}
                className={
                  part.added
                    ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
                    : part.removed
                      ? 'bg-red-100 text-red-900 line-through dark:bg-red-950 dark:text-red-300'
                      : 'text-slate-700 dark:text-slate-300'
                }
              >
                {part.value}
              </span>
            ))}
          </pre>
        </div>
      )}
    </div>
  );
}
