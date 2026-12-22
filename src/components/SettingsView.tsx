import { useState } from 'react';
import { Sun, Moon, Trash2, ShieldCheck } from 'lucide-react';
import {
  AppSettings,
  DocumentCategory,
  ReportLanguage,
  ReviewProfile,
} from '../types';
import { DOCUMENT_CATEGORIES } from '../data/defaults';

interface SettingsViewProps {
  settings: AppSettings;
  profiles: ReviewProfile[];
  onUpdateSettings: (next: AppSettings) => void;
  onClearHistory: () => void;
  onDeleteAllSessionFiles: () => void;
  onOpenTemplates: () => void;
}

export function SettingsView({
  settings,
  profiles,
  onUpdateSettings,
  onClearHistory,
  onDeleteAllSessionFiles,
  onOpenTemplates,
}: SettingsViewProps) {
  const [confirmHistory, setConfirmHistory] = useState(false);
  const [confirmFiles, setConfirmFiles] = useState(false);

  return (
    <div className="mx-auto w-full max-w-[900px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F294A] dark:text-white">
          Settings & Privacy
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Manage appearance, language preferences, defaults, branding, and local retention controls.
        </p>
      </div>

      {/* Appearance & Defaults */}
      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Appearance</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Switch between light and dark workspace themes.
            </div>
          </div>
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                settings.theme === 'light'
                  ? 'bg-white text-[#0F294A] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                settings.theme === 'dark'
                  ? 'bg-slate-950 text-blue-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Default Report Language
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Applies to newly generated AI review reports.
            </div>
          </div>
          <select
            value={settings.reportLanguage}
            onChange={(e) =>
              onUpdateSettings({ ...settings, reportLanguage: e.target.value as ReportLanguage })
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="en">English</option>
            <option value="hi">Hindi (हिंदी)</option>
            <option value="both">English & Hindi (Bilingual)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Default Review Profile
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Pre-selected on upload and batch processing.
            </div>
          </div>
          <select
            value={settings.defaultProfileId}
            onChange={(e) =>
              onUpdateSettings({ ...settings, defaultProfileId: e.target.value })
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Default Document Category
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Initial category on the upload screen.
            </div>
          </div>
          <select
            value={settings.defaultCategory}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                defaultCategory: e.target.value as DocumentCategory,
              })
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {DOCUMENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Maximum File Size Limit (MB)
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Validated client-side before upload parsing.
            </div>
          </div>
          <input
            type="number"
            min={1}
            max={100}
            value={settings.maxFileSizeMB}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                maxFileSizeMB: Math.max(1, Math.min(100, Number(e.target.value) || 25)),
              })
            }
            className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-2 text-right font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              School Branding & Report Template
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Customize Choithram logo, headers, footers, and signatory block.
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenTemplates}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            Open Template Studio
          </button>
        </div>
      </div>

      {/* Security & Retention Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0F294A] dark:text-blue-400" />
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Privacy & Data Retention
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Only non-sensitive settings, custom review profiles, and review history metadata are saved in local browser storage. Uploaded document contents stay strictly in ephemeral session memory and are never logged on the server. All Gemini API calls run server-side with stateless requests (<code className="font-mono">store: false</code>).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              if (confirmHistory) {
                onClearHistory();
                setConfirmHistory(false);
              } else {
                setConfirmHistory(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
              confirmHistory
                ? 'border-red-600 bg-red-600 text-white'
                : 'border-slate-300 text-slate-700 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:text-slate-200'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {confirmHistory ? 'Click Again to Clear History' : 'Clear Review History'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirmFiles) {
                onDeleteAllSessionFiles();
                setConfirmFiles(false);
              } else {
                setConfirmFiles(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
              confirmFiles
                ? 'border-red-600 bg-red-600 text-white'
                : 'border-slate-300 text-slate-700 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:text-slate-200'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {confirmFiles ? 'Click Again to Delete Files' : 'Delete Uploaded Session Files'}
          </button>
        </div>
      </div>
    </div>
  );
}
