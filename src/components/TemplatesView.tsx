import React from 'react';
import { Upload, RotateCcw } from 'lucide-react';
import { BrandingConfig } from '../types';
import { DEFAULT_BRANDING } from '../data/defaults';

interface TemplatesViewProps {
  branding: BrandingConfig;
  onUpdateBranding: (branding: BrandingConfig) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function TemplatesView({ branding, onUpdateBranding, onNotify }: TemplatesViewProps) {
  const handleAssetUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoUrl' | 'customHeaderImage' | 'customFooterImage'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateBranding({ ...branding, [field]: reader.result });
        onNotify('Branding asset updated.', 'success');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="mx-auto w-full max-w-[1240px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F294A] dark:text-white">
            Report Template & Branding Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configure official Choithram School logos, headers, footers, document control numbers, and signatories with live A4 preview.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            onUpdateBranding(DEFAULT_BRANDING);
            onNotify('Reset to default Choithram School branding.', 'info');
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Defaults
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Controls */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              School Name
            </label>
            <input
              type="text"
              value={branding.schoolName}
              onChange={(e) => onUpdateBranding({ ...branding, schoolName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Header Subtitle
            </label>
            <input
              type="text"
              value={branding.headerSubtitle}
              onChange={(e) => onUpdateBranding({ ...branding, headerSubtitle: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Doc Ref No.
              </label>
              <input
                type="text"
                value={branding.letterheadDocRef}
                onChange={(e) => onUpdateBranding({ ...branding, letterheadDocRef: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Rev. No. & Date
              </label>
              <input
                type="text"
                value={branding.revNoDate}
                onChange={(e) => onUpdateBranding({ ...branding, revNoDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Motto (Hindi / Sanskrit / English)
            </label>
            <input
              type="text"
              value={branding.motto}
              onChange={(e) => onUpdateBranding({ ...branding, motto: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Footer Text
            </label>
            <input
              type="text"
              value={branding.footerText}
              onChange={(e) => onUpdateBranding({ ...branding, footerText: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Signatories (comma separated)
            </label>
            <input
              type="text"
              value={branding.signatories.join(', ')}
              onChange={(e) =>
                onUpdateBranding({
                  ...branding,
                  signatories: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Upload Branding Assets
            </div>
            {[
              { label: 'Upload Official Logo', field: 'logoUrl' as const },
              { label: 'Upload Header Banner', field: 'customHeaderImage' as const },
              { label: 'Upload Footer Banner', field: 'customFooterImage' as const },
            ].map((item) => (
              <label
                key={item.field}
                className="flex cursor-pointer items-center justify-between rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <span>{item.label}</span>
                <Upload className="h-3.5 w-3.5 text-slate-400" />
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => handleAssetUpload(e, item.field)}
                />
              </label>
            ))}
          </div>
        </div>

        {/* Live A4 Preview */}
        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm dark:border-slate-700">
            <div className="bg-[#0F294A] px-6 py-4 text-white">
              {branding.customHeaderImage && (
                <img
                  src={branding.customHeaderImage}
                  alt="Header Preview"
                  className="mb-2 max-h-16 w-full rounded bg-white object-contain p-1"
                />
              )}
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {branding.logoUrl && (
                    <img
                      src={branding.logoUrl}
                      alt={branding.schoolName}
                      referrerPolicy="no-referrer"
                      className="h-12 w-12 rounded-full bg-white p-0.5 object-contain"
                    />
                  )}
                  <div>
                    <div className="font-display text-lg font-bold">{branding.schoolName}</div>
                    <div className="text-[11px] text-blue-100">{branding.headerSubtitle}</div>
                    <div className="text-[10px] text-blue-200">{branding.motto}</div>
                  </div>
                </div>
                <div className="text-right font-mono text-[10px] text-blue-100">
                  <div>{branding.letterheadDocRef}</div>
                  <div>Rev. {branding.revNoDate}</div>
                  <div>CSR-2026-PREVIEW</div>
                </div>
              </div>
            </div>

            <div className="space-y-5 p-6 text-slate-800">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-[11px] font-semibold text-blue-600">
                    Live Report Layout Preview
                  </div>
                  <div className="font-display text-lg font-bold text-[#0F294A]">
                    Sample Academic Document Title
                  </div>
                </div>
                <div className="text-right font-display text-2xl font-bold tabular-nums text-[#0F294A]">
                  86<span className="text-xs text-slate-400">/100</span>
                </div>
              </div>

              <div className="space-y-2 text-xs leading-relaxed text-slate-600">
                <div className="font-bold text-[#0F294A]">Executive Summary</div>
                <p>
                  This preview reflects the exact header, footer, logo, reference identifiers, and signatory layout applied to printed PDF and Word (.docx) review reports.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 overflow-hidden text-[11px]">
                <div className="grid grid-cols-3 bg-slate-100 px-3 py-2 font-semibold text-[#0F294A]">
                  <span>Parameter</span>
                  <span>Status</span>
                  <span className="text-right">Score</span>
                </div>
                <div className="grid grid-cols-3 border-t border-slate-200 px-3 py-2">
                  <span>Grammar & Spelling</span>
                  <span>Evaluated</span>
                  <span className="text-right font-mono tabular-nums">90/100</span>
                </div>
                <div className="grid grid-cols-3 border-t border-slate-200 px-3 py-2">
                  <span>Template Compliance</span>
                  <span>Evaluated</span>
                  <span className="text-right font-mono tabular-nums">82/100</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-6 sm:grid-cols-4">
                {branding.signatories.map((sig) => (
                  <div key={sig} className="text-center">
                    <div className="mb-1.5 h-6 border-b border-slate-400" />
                    <div className="text-[10px] font-bold text-[#0F294A]">{sig}</div>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-200 pt-2.5 text-center text-[10px] text-slate-500">
                {branding.customFooterImage && (
                  <img
                    src={branding.customFooterImage}
                    alt="Footer Preview"
                    className="mx-auto mb-1.5 max-h-10 object-contain"
                  />
                )}
                {branding.footerText} · Page 1 of 1
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
